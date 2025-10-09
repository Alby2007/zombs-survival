// Nature Spawning System Module
// Manages spawning of trees and stones across the world in a grid pattern

import * as CONST from './constants.js';
import { debug, warn } from './logger-enhanced.js';

/**
 * Create the nature spawning system
 * @param {Object} deps - Dependencies
 * @returns {Object} Nature spawning API
 */
export function createNatureSpawningSystem(deps) {
  const {
    tileSize,
    natureNodes,
    entitiesEl,
    ecsCreateNatureNode,
    layoutNatureNodes,
    LOGGER_DEV
  } = deps;

  /**
   * Spawn trees and stones across the world in a grid pattern
   * Trees spawn in groves, stones spawn individually
   * Enforces 5-tile OOB buffer zone
   */
  function spawnNatureNodes() {
    const worldW = CONST.WORLD_COLS * tileSize;
    const worldH = CONST.WORLD_ROWS * tileSize;
    const padX = Math.round(worldW / CONST.NATURE_GRID_COLS * CONST.NATURE_PAD_PCT);
    const padY = Math.round(worldH / CONST.NATURE_GRID_ROWS * CONST.NATURE_PAD_PCT);
    const cellW = worldW / CONST.NATURE_GRID_COLS;
    const cellH = worldH / CONST.NATURE_GRID_ROWS;

    // Helpers
    const rand = (a, b) => a + Math.random() * (b - a);
    const tooClose = (x, y, minDist) => natureNodes.some(n => Math.hypot(x - n.x, y - n.y) < minDist);
    // Keep nature nodes at least 5 tiles from world boundaries (OOB buffer)
    const OOB_BUFFER = tileSize * 5;
    const isInOOBBuffer = (x, y) => (x < OOB_BUFFER || x > worldW - OOB_BUFFER || y < OOB_BUFFER || y > worldH - OOB_BUFFER);
    
    // Grid 17 exclusion zone: no nature on border lines ± 15 tiles
    // Grid 17 is bottom-left: row 5 (index 4), col 1 (index 0)
    // Minimap is 4 cols × 5 rows
    const GRID_BUFFER = tileSize * 15; // 15 tiles buffer (600px)
    const minimapCols = 4;
    const minimapRows = 5;
    const gridCellW = worldW / minimapCols;
    const gridCellH = worldH / minimapRows;
    
    // Grid 17 boundaries (col 0, row 4)
    const grid17Left = 0;
    const grid17Right = gridCellW;
    const grid17Top = 28700; // Custom top border at Y=28,700px (717.5 tiles)
    const grid17Bottom = worldH;
    
    const isNearGrid17Border = (x, y) => {
      // Check if near right border of grid 17 (vertical line at gridCellW = 8500px)
      // This line separates grid 17 from grid 18, so check on BOTH sides
      const rightBorderX = gridCellW;
      const distToRightBorder = Math.abs(x - rightBorderX);
      
      if (distToRightBorder <= GRID_BUFFER && y >= grid17Top - GRID_BUFFER && y <= grid17Bottom) {
        // Uncomment for debugging: debug(`[Grid17] Blocked at (${x}, ${y}) - near right border (dist=${distToRightBorder.toFixed(1)}px)`);
        return true; // Near right border (affects grid 17 and grid 18)
      }
      
      // Check if near top border of grid 17 (horizontal line at gridCellH * 4 = 27200px)
      // This line separates grid 17 from grid 13, so check on BOTH sides
      const topBorderY = grid17Top;
      const distToTopBorder = Math.abs(y - topBorderY);
      
      if (distToTopBorder <= GRID_BUFFER && x >= grid17Left && x <= grid17Right + GRID_BUFFER) {
        // Uncomment for debugging: debug(`[Grid17] Blocked at (${x}, ${y}) - near top border (dist=${distToTopBorder.toFixed(1)}px)`);
        return true; // Near top border (affects grid 17 and grid 13)
      }
      
      return false;
    };
    
    if (LOGGER_DEV) {
      debug(`[Nature] World: ${worldW}x${worldH}, OOB_BUFFER: ${OOB_BUFFER}, Grid17 exclusion: ${GRID_BUFFER}px from borders`);
      debug(`[Grid17] Right border at X=${gridCellW}px (${gridCellW/tileSize} tiles), exclusion zone: ${gridCellW - GRID_BUFFER} to ${gridCellW + GRID_BUFFER}`);
      debug(`[Grid17] Top border at Y=${gridCellH * 4}px (${(gridCellH * 4)/tileSize} tiles), exclusion zone: ${gridCellH * 4 - GRID_BUFFER} to ${gridCellH * 4 + GRID_BUFFER}`);
    }
    const pushNodeInCell = (type, c, r) => {
      const x0 = c * cellW + padX;
      const y0 = r * cellH + padY;
      const x1 = (c + 1) * cellW - padX;
      const y1 = (r + 1) * cellH - padY;
      const MIN_DIST = Math.max(8, Math.min(cellW, cellH) * 0.10);
      let tries = 0, x = 0, y = 0;
      do { x = Math.round(rand(x0, x1)); y = Math.round(rand(y0, y1)); tries++; } while (tries < 25 && (tooClose(x, y, MIN_DIST) || isInOOBBuffer(x, y) || isNearGrid17Border(x, y)));
      if (tries >= 25 && (isInOOBBuffer(x, y) || isNearGrid17Border(x, y))) return; // Skip if couldn't find valid position
      const el = document.createElement('div');
      el.className = `entity nature ${type}`;
      el.style.position = 'absolute';
      el.style.backgroundRepeat = 'no-repeat';
      el.style.backgroundSize = '100% 100%';
      el.style.pointerEvents = 'none';
      el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
      el.style.willChange = 'transform';
      el.style.backgroundImage = (type === 'tree')
        ? "url('assets/map/nature/entities-tree.svg')"
        : "url('assets/map/nature/entities-stone.svg')";
      const node = { type, x, y, el };
      node.eid = ecsCreateNatureNode(type, x, y, el);
      natureNodes.push(node);
      if (entitiesEl) entitiesEl.appendChild(el);
    };
    // Trees clusters
    function sampleGroveSize() { const r = Math.random() * 8; if (r < 1) return 1; if (r < 4) return 2; if (r < 7) return 3; return 4; }
    const pushTreeGroveInCell = (c, r, remainingTrees) => {
      const x0 = c * cellW + padX, y0 = r * cellH + padY;
      const x1 = (c + 1) * cellW - padX, y1 = (r + 1) * cellH - padY;
      // Find grove center that respects OOB buffer
      let cx = 0, cy = 0, tries = 0;
      do {
        cx = Math.round(rand(x0, x1));
        cy = Math.round(rand(y0, y1));
        tries++;
      } while (tries < 25 && (isInOOBBuffer(cx, cy) || isNearGrid17Border(cx, cy)));
      if (tries >= 25 && (isInOOBBuffer(cx, cy) || isNearGrid17Border(cx, cy))) return 0; // Skip entire grove if can't find valid center
      
      const desired = sampleGroveSize();
      const count = Math.max(1, Math.min(desired, remainingTrees));
      const MIN_DIST = Math.max(8, Math.min(cellW, cellH) * 0.10);
      const MIN_DIST_CLUSTER = Math.max(20, Math.round(MIN_DIST * 0.6));
      const clusterRadius = Math.max(12, Math.round(Math.min(cellW, cellH) * 0.18));
      let placed = 0;
      for (let i = 0; i < count; i++) {
        let tries = 0, ax = 0, ay = 0;
        do {
          const ang = Math.random() * Math.PI * 2;
          const rad = Math.random() * clusterRadius;
          ax = Math.round(cx + Math.cos(ang) * rad);
          ay = Math.round(cy + Math.sin(ang) * rad);
          tries++;
        } while (tries < 25 && (tooClose(ax, ay, MIN_DIST) || tooClose(ax, ay, MIN_DIST_CLUSTER) || isInOOBBuffer(ax, ay) || isNearGrid17Border(ax, ay)));
        if (tries >= 25 && (isInOOBBuffer(ax, ay) || isNearGrid17Border(ax, ay))) continue; // Skip if in restricted zone
        // Create node at (ax, ay)
        const el = document.createElement('div');
        el.className = 'entity nature tree';
        el.style.position = 'absolute';
        el.style.backgroundRepeat = 'no-repeat';
        el.style.backgroundSize = '100% 100%';
        el.style.pointerEvents = 'none';
        el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
        el.style.willChange = 'transform';
        el.style.backgroundImage = "url('assets/map/nature/entities-tree.svg')";
        const node = { type: 'tree', x: ax, y: ay, el };
        node.eid = ecsCreateNatureNode('tree', ax, ay, el);
        natureNodes.push(node);
        if (entitiesEl) entitiesEl.appendChild(el);
        placed++;
      }
      return placed;
    };

    // Clear previous nodes (but preserve OOB trees)
    const oobTrees = natureNodes.filter(n => n.isOOB);
    debug(`[Nature] Preserving ${oobTrees.length} OOB trees, clearing ${natureNodes.length - oobTrees.length} regular nodes`);
    for (const n of natureNodes) { 
      if (!n.isOOB && n.el && n.el.parentElement) {
        n.el.parentElement.removeChild(n.el); 
      }
    }
    natureNodes.length = 0;
    // Restore OOB trees
    natureNodes.push(...oobTrees);

    for (let r = 0; r < CONST.NATURE_GRID_ROWS; r++) {
      for (let c = 0; c < CONST.NATURE_GRID_COLS; c++) {
        // Trees as groves
        let placedTrees = 0;
        while (placedTrees < CONST.TREES_PER_CELL) placedTrees += pushTreeGroveInCell(c, r, CONST.TREES_PER_CELL - placedTrees);
        // Stones as individuals
        for (let i = 0; i < CONST.STONES_PER_CELL; i++) pushNodeInCell('stone', c, r);
      }
    }
    layoutNatureNodes();
    
    // Verify no nodes in buffer zone and log min/max positions
    const violators = natureNodes.filter(n => isInOOBBuffer(n.x, n.y));
    const grid17Violators = natureNodes.filter(n => !n.isOOB && isNearGrid17Border(n.x, n.y));
    const xCoords = natureNodes.map(n => n.x);
    const yCoords = natureNodes.map(n => n.y);
    const minX = Math.min(...xCoords), maxX = Math.max(...xCoords);
    const minY = Math.min(...yCoords), maxY = Math.max(...yCoords);
    debug(`[Nature] Spawned ${natureNodes.length} nodes. Range: x=[${minX}, ${maxX}], y=[${minY}, ${maxY}]`);
    if (violators.length > 0) {
      warn(`[Nature] ⚠️ WARNING: ${violators.length} nodes in OOB buffer!`, violators.slice(0, 10).map(n => `${n.type}@(${n.x},${n.y})`));
    } else {
      debug(`[Nature] ✓ All nodes respect ${OOB_BUFFER}px buffer`);
    }
    if (grid17Violators.length > 0) {
      warn(`[Grid17] ⚠️ WARNING: ${grid17Violators.length} nodes in Grid 17 border zone!`, grid17Violators.slice(0, 10).map(n => `${n.type}@(${n.x},${n.y})`));
    } else if (LOGGER_DEV) {
      debug(`[Grid17] ✓ All nodes respect Grid 17 border exclusion zone`);
    }
  }

  /**
   * Spawn border trees along Grid 17 exclusion zone
   * @param {number} buffer - Buffer distance from borders
   * @param {number} rightBorderX - X coordinate of right border
   * @param {number} topBorderY - Y coordinate of top border
   * @param {number} bottomY - Y coordinate of bottom border
   * @param {number} worldW - World width
   * @param {number} worldH - World height
   */
  function spawnGrid17BorderTrees(buffer, rightBorderX, topBorderY, bottomY, worldW, worldH, spawnTreeAt) {
    const treesSpawned = [];
    const MIN_TREE_SPACING = tileSize * 3.2; // 3.2 tiles between trees (+25% density, still walkable)
    
    // Helper to check if position is too close to existing trees
    const tooCloseToTree = (x, y) => {
      return treesSpawned.some(t => Math.hypot(x - t.x, y - t.y) < MIN_TREE_SPACING);
    };
    
    // Spawn trees along RIGHT BORDER (vertical line at rightBorderX)
    // Y range: from topBorderY to bottomY
    const rightBorderYStart = topBorderY;
    const rightBorderYEnd = bottomY;
    const rightBorderLength = rightBorderYEnd - rightBorderYStart;
    const numRightClusters = Math.floor(rightBorderLength / (MIN_TREE_SPACING * 2));
    
    if (LOGGER_DEV) debug(`[Grid17] Spawning OOB trees along RIGHT border (X≈${rightBorderX}, Y=${rightBorderYStart}-${rightBorderYEnd})`);
    
    for (let i = 0; i < numRightClusters; i++) {
      const clusterCenterY = rightBorderYStart + (i + 0.5) * (rightBorderLength / numRightClusters);
      const clusterSize = 2 + Math.floor(Math.random() * 3); // 2-4 trees
      
      for (let j = 0; j < clusterSize; j++) {
        let x, y, tries = 0;
        do {
          // Scatter around the border with randomness
          x = rightBorderX + (Math.random() - 0.5) * buffer * 1.5; // ±450px from border
          y = clusterCenterY + (Math.random() - 0.5) * MIN_TREE_SPACING * 0.8;
          tries++;
        } while (tries < 20 && tooCloseToTree(x, y));
        
        if (tries < 20) {
          spawnTreeAt(x, y, true, false); // isOOB=true, playerPlaced=false
          treesSpawned.push({ x, y });
        }
      }
    }
    
    // Spawn trees along TOP BORDER (horizontal line at topBorderY)
    // X range: from 0 to rightBorderX (don't overlap with right border)
    const topBorderXStart = 0;
    const topBorderXEnd = rightBorderX - buffer; // Leave gap at corner
    const topBorderLength = topBorderXEnd - topBorderXStart;
    const numTopClusters = Math.floor(topBorderLength / (MIN_TREE_SPACING * 2));
    
    if (LOGGER_DEV) debug(`[Grid17] Spawning OOB trees along TOP border (Y≈${topBorderY}, X=${topBorderXStart}-${topBorderXEnd})`);
    
    for (let i = 0; i < numTopClusters; i++) {
      const clusterCenterX = topBorderXStart + (i + 0.5) * (topBorderLength / numTopClusters);
      const clusterSize = 2 + Math.floor(Math.random() * 3); // 2-4 trees
      
      for (let j = 0; j < clusterSize; j++) {
        let x, y, tries = 0;
        do {
          // Scatter around the border with randomness
          x = clusterCenterX + (Math.random() - 0.5) * MIN_TREE_SPACING * 0.8;
          y = topBorderY + (Math.random() - 0.5) * buffer * 1.5; // ±450px from border
          tries++;
        } while (tries < 20 && tooCloseToTree(x, y));
        
        if (tries < 20) {
          spawnTreeAt(x, y, true, false); // isOOB=true, playerPlaced=false
          treesSpawned.push({ x, y });
        }
      }
    }
    
    if (LOGGER_DEV) debug(`[Grid17] Spawned ${treesSpawned.length} OOB border trees`);
  }

  return {
    spawnNatureNodes,
    spawnGrid17BorderTrees
  };
}
