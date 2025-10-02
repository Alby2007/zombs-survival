// Modular app entrypoint that runs the game without game.js
// Bootstraps core systems, build controller, minimal tiles, and timebar

import { getGridSizeForType } from './modules/grid-sizes.js';
import { getBuildAssetsForKind, BUILD_COSTS } from './modules/build-assets.js';
import { evaluateFootprintAt as BP_evaluateFootprintAt, adjustSnapToNeighbors as BP_adjustSnapToNeighbors } from './modules/build-placement.js';
import { Has, PositionX, PositionY, ColliderCoreR, TypeKind, ecsCreateEntity, SpriteEl, SpriteType, EntityGrid, HarvestableHits, HarvestableYieldKind, HarvestableYieldPerHit } from './modules/ecs.js';
import { initBuildController } from './modules/build-controller.js';
import { initLanding } from './modules/landing.js';
import { updateResourceUI as RU_updateResourceUI } from './modules/resource-ui.js';
import { initWorldTiles } from './modules/world-tiles.js';
import { initUILayout } from './modules/ui-layout.js';
import { initHands } from './modules/hands.js';
import { initHandheldInventory } from './modules/handheld-inventory.js';
import { initAdminTools } from './modules/admin-tools.js';
import { initHarvesting } from './modules/harvesting.js';
import { initCombat } from './modules/combat.js';
import { initTowerTargeting } from './modules/tower-targeting.js';
import { initZombieSystem } from './modules/zombie-system.js';
import { composeGoldmine, composeMage, composeBomb, composeArrow, composeCannon, composeMelee, setWallElAsset, setEntityElAssetForKind } from './modules/dom-sprites.js';
import { updateTimebar as TB_updateTimebar, updateWorldTOD as TB_updateWorldTOD } from './modules/timebar.js';
import { initSaveSystem } from './modules/save-system.js';
import { DEV as LOGGER_DEV, guardCall, guard, debug, warn } from './modules/logger.js';
import * as CONST from './modules/constants.js';
import { createCameraController } from './modules/camera.js';
import { createEventManager } from './modules/event-manager.js';
import { createFPSMonitor } from './modules/fps-monitor.js';
import { isInViewport, SpatialHash, PerformanceMonitor } from './modules/performance.js';
import { TreeLifecycleManager, TreeState } from './modules/tree-lifecycle.js';

window.addEventListener('DOMContentLoaded', () => {
  console.log('[Zombs] app.js booting (no game.js)');
  // DOM
  const gameMap = document.querySelector('.game-map');
  const tilesEl = document.getElementById('tiles');
  const entitiesEl = document.getElementById('entities') || (() => { const d = document.createElement('div'); d.id = 'entities'; d.style.position = 'absolute'; d.style.inset = '0'; d.style.zIndex = '5'; gameMap.appendChild(d); return d; })();
  const buildMenu = document.getElementById('build-menu');
  const inventory = document.getElementById('inventory');
  const modeToggle = document.getElementById('mode-toggle');
  const resourcePanel = document.getElementById('resource-panel');
  const timebar = document.getElementById('timebar');
  const timebarBg = document.getElementById('timebar-bg');
  const timebarFill = document.getElementById('timebar-fill');
  const timebarCenter = document.getElementById('timebar-center');
  const timebarNight = document.getElementById('timebar-night');
  const todOverlay = document.getElementById('tod-overlay');
  const debugHud = document.getElementById('debug-hud');
  const healthbar = document.getElementById('healthbar');
  const healthbarBg = document.getElementById('healthbar-bg');
  const healthbarFill = document.getElementById('healthbar-fill');
  const healthbarLabel = document.getElementById('healthbar-label');
  const btnDelete = document.getElementById('btn-delete');
  const btnPauseTime = document.getElementById('btn-pause-time');
  const btnGive999 = document.getElementById('btn-give-999');
  const btnPlaceTree = document.getElementById('btn-place-tree');
  const btnPlaceStone = document.getElementById('btn-place-stone');
  const btnSpawnBaseZombie = document.getElementById('btn-spawn-base-zombie');
  const btnSpawnStashZombie = document.getElementById('btn-spawn-stash-zombie');
  const btnSettings = document.getElementById('btn-settings');
  const btnClearSaves = document.getElementById('btn-clear-saves');
  const oobMask = document.getElementById('oob-mask');
  const oobTop = document.getElementById('oob-top');
  const oobRight = document.getElementById('oob-right');
  const oobBottom = document.getElementById('oob-bottom');
  const oobLeft = document.getElementById('oob-left');
  const debugBounds = document.getElementById('debug-bounds');
  const crosshair = document.getElementById('crosshair-bounds');
  const boundH = document.getElementById('bound-h');
  const boundV = document.getElementById('bound-v');
  const minimap = document.getElementById('minimap');
  const minimapDot = document.getElementById('minimap-dot');
  const playerEl = document.getElementById('player');
  
  // Initialize event manager for centralized listener tracking
  const events = createEventManager('App');
  console.log('[App] Event manager initialized');
  
  // Initialize FPS monitor (hidden by default, toggle with F key)
  const fpsMonitor = createFPSMonitor({
    sampleSize: 60,
    updateInterval: 500,
    lowFpsThreshold: 30,
    showWarnings: false,
    displayPosition: 'top-left',
  });
  console.log('[App] FPS monitor initialized (press F to toggle)');
  
  // Initialize performance profiler (toggle with P key)
  const profiler = new PerformanceMonitor();
  
  // Spatial hash for collision optimization (initialized after tileSize is set)
  let collisionHash = null;
  
  // Tree lifecycle manager for regrowth
  const treeLifecycle = new TreeLifecycleManager();
  
  // Dev flag + logger
  try { window.__DEV__ = LOGGER_DEV; } catch (e) { console.warn('[Init] Failed to set __DEV__:', e); }
  // Grid calibration indicator (created lazily)
  let gridIndicatorEl = null;
  function showGridIndicator() {
    try {
      if (!gridIndicatorEl) {
        gridIndicatorEl = document.createElement('div');
        gridIndicatorEl.id = 'grid-indicator';
        document.body.appendChild(gridIndicatorEl);
      }
      gridIndicatorEl.textContent = `Grid: ${placementGridSize}px`;
      gridIndicatorEl.style.opacity = '1';
      clearTimeout(gridIndicatorEl._t);
      gridIndicatorEl._t = setTimeout(() => { try { gridIndicatorEl.style.opacity = '0'; } catch (e) { console.warn('[GridIndicator]', e); } }, 900);
    } catch (e) { console.warn('[Init] Context menu setup:', e); }
  }
  // Disable browser context menu within the game map area (using event manager)
  try {
    if (gameMap && !gameMap._ctxMenuBlocked) {
      gameMap._ctxMenuBlocked = true;
      events.on(gameMap, 'contextmenu', (e) => { e.preventDefault(); });
    }
  } catch (e) { console.warn('[Init] Context menu setup:', e); }
  // Fallback: capture phase blocker if event originates inside .game-map
  try {
    if (!window._globalCtxMenuBlocked) {
      window._globalCtxMenuBlocked = true;
      events.on(document, 'contextmenu', (e) => {
        try {
          if (gameMap && gameMap.contains(e.target)) {
            e.preventDefault();
          }
        } catch (e) { console.warn('[Init] Context menu setup:', e); }
      }, { capture: true });
    }
  } catch (e) { console.warn('[Init] Context menu setup:', e); }
  // Hide debug overlays (purple crosshair and bounds box)
  try { if (crosshair) crosshair.style.display = 'none'; } catch (e) { console.warn('[Init] Crosshair hide:', e); }
  try { if (debugBounds) debugBounds.style.display = 'none'; } catch (e) { console.warn('[Init] DebugBounds hide:', e); }
  // Resources UI
  const valWood = document.getElementById('val-wood');
  const valStone = document.getElementById('val-stone');
  const valGold = document.getElementById('val-gold');
  const valTokens = document.getElementById('val-tokens');
  const valWave = document.getElementById('val-wave');

  // World/grid config (using constants)
  let tileSize = CONST.TILE_SIZE;
  // Placement grid size (can be calibrated independently of world tile size)
  let placementGridSize = CONST.DEFAULT_GRID_SIZE;
  let viewportCols = CONST.TARGET_COLS + CONST.VIEWPORT_BUFFER * 2;
  let viewportRows = CONST.TARGET_ROWS + CONST.VIEWPORT_BUFFER * 2;
  let tiles = [];

  // Game state
  let gameStarted = false;
  let mode = 'combat';
  let worldX = 0, worldY = 0;
  // Spawn player at bottom-left corner (10 tiles from edges on doubled map)
  let playerWorldX = 400;  // 10 tiles from left (10 * 40px)
  let playerWorldY = 30320;  // 10 tiles from bottom (768*40 - 10*40)
  const resources = { wood: 0, stone: 0, gold: 0, tokens: 0 };
  let waveLevel = 0;
  let stashPlaced = false;
  let playerHealth = 750;
  const playerMaxHealth = 750;
  const buildings = [];
  // Nature nodes (trees and stones)
  const natureNodes = []; // {type:'tree'|'stone', x:number, y:number, el:HTMLElement, eid:number, coreR:number}
  // Inventory state (slots, slot 0 = pickaxe)
  let selectedInvIndex = 0;
  let timePaused = false;
  let currentSaveName = '';
  let savedTodElapsedMs = null;

  // --- Nature (trees/stones) spawning - using constants from modules/constants.js ---

  /**
   * Create an ECS nature node entity (tree or stone)
   * @param {string} type - 'tree' or 'stone'
   * @param {number} cx - Center X coordinate
   * @param {number} cy - Center Y coordinate
   * @param {HTMLElement} el - DOM element for the node
   * @returns {number} Entity ID
   */
  function ecsCreateNatureNode(type, cx, cy, el, isBorderTree = false) {
    const eid = ecsCreateEntity();
    // Position (center)
    Has.Position.add(eid);
    PositionX.set(eid, cx); PositionY.set(eid, cy);
    // Sprite element reference
    Has.Sprite.add(eid);
    SpriteEl.set(eid, el);
    // Collider core radius set in layout
    Has.Collider.add(eid);
    // Harvestable (only if not a border tree)
    if (type === 'tree') {
      // Trees can be harvested (unless border tree)
      Has.Harvestable.add(eid);
      HarvestableHits.set(eid, isBorderTree ? Infinity : 5);
      HarvestableYieldKind.set(eid, 'wood');
      // Don't set YieldPerHit - let harvesting module use tier-based yield (2 per hit for tier 1)
      // Register with lifecycle manager
      treeLifecycle.registerTree(eid, isBorderTree);
    } else {
      // Stones are harvestable normally
      Has.Harvestable.add(eid);
      HarvestableHits.set(eid, 5);
      HarvestableYieldKind.set(eid, 'stone');
      // Don't set YieldPerHit - let harvesting module use tier-based yield (2 per hit for tier 1)
    }
    // Type
    Has.Type.add(eid);
    TypeKind.set(eid, type);
    return eid;
  }

  function layoutNatureNodes() {
    const treeSizePx = Math.max(8, Math.round(tileSize * 4));
    const stoneSizePx = Math.max(8, Math.round(tileSize * 3));
    ensureEntityGrid();
    
    // Batch DOM updates to minimize reflows
    const updates = [];
    
    for (const n of natureNodes) {
      const size = (n.type === 'tree') ? treeSizePx : stoneSizePx;
      const coreFactor = (n.type === 'tree') ? CONST.TREE_CORE_FACTOR : CONST.STONE_CORE_FACTOR;
      const coreR = Math.round(size * coreFactor * CONST.CORE_PHYSICAL_SCALE);
      const left = Math.round(n.x - size / 2);
      const top = Math.round(n.y - size / 2);
      
      updates.push({ el: n.el, size, left, top });
      n.coreR = coreR;
      ColliderCoreR.set(n.eid, coreR);
      
      if (entityGrid) {
        const sz = getGridSizeForType(n.type) || { width: 1, height: 1 };
        guardCall(entityGrid, 'updateEntityByXY', n.eid, n.x, n.y, sz);
      }
    }
    
    // Apply all DOM updates in one batch
    for (const u of updates) {
      u.el.style.width = `${u.size}px`;
      u.el.style.height = `${u.size}px`;
      u.el.style.left = `${u.left}px`;
      u.el.style.top = `${u.top}px`;
    }
    
    // Rebuild collision spatial hash
    rebuildCollisionHash();
  }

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
    console.log(`[Nature] World: ${worldW}x${worldH}, OOB_BUFFER: ${OOB_BUFFER}, Safe zone: ${OOB_BUFFER} to ${worldW - OOB_BUFFER} (x), ${OOB_BUFFER} to ${worldH - OOB_BUFFER} (y)`);
    const pushNodeInCell = (type, c, r) => {
      const x0 = c * cellW + padX;
      const y0 = r * cellH + padY;
      const x1 = (c + 1) * cellW - padX;
      const y1 = (r + 1) * cellH - padY;
      const MIN_DIST = Math.max(8, Math.min(cellW, cellH) * 0.10);
      let tries = 0, x = 0, y = 0;
      do { x = Math.round(rand(x0, x1)); y = Math.round(rand(y0, y1)); tries++; } while (tries < 25 && (tooClose(x, y, MIN_DIST) || isInOOBBuffer(x, y)));
      if (tries >= 25 && isInOOBBuffer(x, y)) return; // Skip if couldn't find valid position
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
      } while (tries < 25 && isInOOBBuffer(cx, cy));
      if (tries >= 25 && isInOOBBuffer(cx, cy)) return 0; // Skip entire grove if can't find valid center
      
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
        } while (tries < 25 && (tooClose(ax, ay, MIN_DIST) || tooClose(ax, ay, MIN_DIST_CLUSTER) || isInOOBBuffer(ax, ay)));
        if (tries >= 25 && isInOOBBuffer(ax, ay)) continue; // Skip if in OOB buffer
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
    console.log(`[Nature] Preserving ${oobTrees.length} OOB trees, clearing ${natureNodes.length - oobTrees.length} regular nodes`);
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
    const xCoords = natureNodes.map(n => n.x);
    const yCoords = natureNodes.map(n => n.y);
    const minX = Math.min(...xCoords), maxX = Math.max(...xCoords);
    const minY = Math.min(...yCoords), maxY = Math.max(...yCoords);
    console.log(`[Nature] Spawned ${natureNodes.length} nodes. Range: x=[${minX}, ${maxX}], y=[${minY}, ${maxY}]`);
    if (violators.length > 0) {
      console.warn(`[Nature] ⚠️ WARNING: ${violators.length} nodes in OOB buffer!`, violators.slice(0, 10).map(n => `${n.type}@(${n.x},${n.y})`));
    } else {
      console.log(`[Nature] ✓ All nodes respect ${OOB_BUFFER}px buffer`);
    }
  }

  // --- Save/Load State Management ---
  function snapshotGameState() {
    const buildingSnaps = buildings.map(b => ({ type: b.type, x: Math.round(b.x), y: Math.round(b.y), yawDeg: b.yawDeg || 0 }));
    const viewW_now = gameMap ? gameMap.clientWidth : 0;
    const viewH_now = gameMap ? gameMap.clientHeight : 0;
    const derivedPX = Number.isFinite(playerWorldX) ? Math.round(playerWorldX) : Math.round(worldX + viewW_now / 2);
    const derivedPY = Number.isFinite(playerWorldY) ? Math.round(playerWorldY) : Math.round(worldY + viewH_now / 2);
    // Persist ALL nature nodes with hits and player-placed status
    const natureSnap = natureNodes.map(n => ({
      type: n.type,
      x: Math.round(n.x),
      y: Math.round(n.y),
      hits: (n.eid && HarvestableHits.has(n.eid)) ? HarvestableHits.get(n.eid) : undefined,
      playerPlaced: !!n.playerPlaced,
    }));
    const snap = {
      version: 2,
      ts: Date.now(),
      resources: { ...resources },
      waveLevel,
      playerWorldX: derivedPX,
      playerWorldY: derivedPY,
      worldX,
      worldY,
      stashPlaced,
      buildings: buildingSnaps,
      nature: natureSnap,
      todElapsedMs: (t0 === null ? 0 : Math.max(0, Date.now() - t0)),
    };
    console.log('[Save] Snapshot', { px: derivedPX, py: derivedPY, buildings: buildingSnaps.length, nature: natureSnap.length });
    return snap;
  }

  function clearAllBuildings() {
    for (const b of buildings) {
      if (b && b.el && b.el.parentElement) b.el.parentElement.removeChild(b.el);
      if (b && b.eid) {
        Has.Position && Has.Position.delete(b.eid);
        Has.Sprite && Has.Sprite.delete(b.eid);
        Has.Collider && Has.Collider.delete(b.eid);
        Has.Type && Has.Type.delete(b.eid);
        PositionX.delete(b.eid); PositionY.delete(b.eid);
        SpriteEl.delete(b.eid); ColliderCoreR.delete(b.eid);
        TypeKind.delete(b.eid);
      }
    }
    buildings.length = 0;
  }

  function applySnapshot(snap) {
    if (!snap || typeof snap !== 'object') {
      console.warn('[Load] Invalid snapshot data');
      return;
    }
    // Clear dynamic world
    clearAllBuildings();
    natureNodes.length = 0;
    if (entitiesEl) {
      const fragment = document.createDocumentFragment();
      entitiesEl.appendChild(fragment);
    }
    // Clear ECS nature entities
    for (const eid of [...(Has.Type || [])]) {
      const kind = TypeKind.get(eid);
      if (kind === 'tree' || kind === 'stone') {
        Has.Position && Has.Position.delete(eid);
        Has.Sprite && Has.Sprite.delete(eid);
        Has.Collider && Has.Collider.delete(eid);
        Has.Harvestable && Has.Harvestable.delete(eid);
        Has.Type && Has.Type.delete(eid);
        PositionX.delete(eid); PositionY.delete(eid);
        SpriteEl.delete(eid); ColliderCoreR.delete(eid);
        TypeKind.delete(eid);
        HarvestableHits.delete(eid);
        HarvestableYieldKind.delete(eid);
        HarvestableYieldPerHit.delete(eid);
      }
    }
    
    // Rebuild nature from snapshot with OOB buffer validation
    if (Array.isArray(snap.nature) && snap.nature.length > 0) {
      const OOB_BUFFER = tileSize * 5;
      const worldW = CONST.WORLD_COLS * tileSize;
      const worldH = CONST.WORLD_ROWS * tileSize;
      const isInOOBBuffer = (x, y) => (x < OOB_BUFFER || x > worldW - OOB_BUFFER || y < OOB_BUFFER || y > worldH - OOB_BUFFER);
      
      for (const n of snap.nature) {
        const t = n.type || 'tree';
        const cx = typeof n.x === 'number' ? n.x : 0;
        const cy = typeof n.y === 'number' ? n.y : 0;
        // Skip nodes in OOB buffer zone
        if (isInOOBBuffer(cx, cy)) continue;
        
        spawnNatureNodeAt(t, cx, cy);
        // Restore hits if present
        if (natureNodes.length > 0 && typeof n.hits === 'number') {
          const lastNode = natureNodes[natureNodes.length - 1];
          if (lastNode.eid) HarvestableHits.set(lastNode.eid, n.hits);
        }
      }
      layoutNatureNodes();
    } else {
      // No nature in save: regenerate default
      spawnNatureNodes();
    }
    
    // Restore player/camera
    if (typeof snap.playerWorldX === 'number') playerWorldX = snap.playerWorldX;
    if (typeof snap.playerWorldY === 'number') playerWorldY = snap.playerWorldY;
    console.log('[Load] Position', { px: playerWorldX, py: playerWorldY });
    
    // Restore TOD elapsed
    if (typeof snap.todElapsedMs === 'number' && isFinite(snap.todElapsedMs) && snap.todElapsedMs >= 0) {
      savedTodElapsedMs = snap.todElapsedMs;
    } else {
      savedTodElapsedMs = null;
    }
    
    // Restore resources and wave
    resources.wood = snap.resources?.wood || 0;
    resources.stone = snap.resources?.stone || 0;
    resources.gold = snap.resources?.gold || 0;
    resources.tokens = snap.resources?.tokens || 0;
    waveLevel = snap.waveLevel || 0;
    
    // Restore buildings
    if (Array.isArray(snap.buildings)) {
      for (const b of snap.buildings) {
        const sz = getGridSizeForType(b.type);
        const footW = sz.width * tileSize;
        const footH = sz.height * tileSize;
        const snapX = Math.round((b.x || 0) - footW / 2);
        const snapY = Math.round((b.y || 0) - footH / 2);
        guardCall(BuildCtrl, 'placeAt', b.type, snapX, snapY);
      }
    }
    
    // Restore stash gating
    stashPlaced = !!snap.stashPlaced || buildings.some(b => b.type === 'stash');
    guardCall(UI, 'updateBuildMenuGating');
    
    // Update UI
    guardCall(WT, 'updateTilesPosition');
    guardCall(WT, 'updateMinimapPosition', playerWorldX, playerWorldY);
    RU_updateResourceUI({ valWood, valStone, valGold, valTokens, valWave }, resources, waveLevel);
  }

  // Placement gate: stash must be placed before other builds
  const canPlace = (kind) => {
    // Before stash is placed, only allow stash
    if (!stashPlaced) return kind === 'stash';
    // After stash is placed, disable stash and allow everything else
    return kind !== 'stash';
  };

  // Movement state
  let inputDir = { x: 0, y: 0 };
  let baseSpeedPps = 60; // pixels per second
  let lastTimestamp = null;
  const keys = { w: false, a: false, s: false, d: false };
  let lastMoveDir = { x: 0, y: 0 };
  let glideActive = false;
  let glideEndTime = 0;
  let glideStartSpeedPps = 0;
  // Glide constants imported from modules/constants.js

  // ECS occupancy grid
  let entityGrid = null;
  function ensureEntityGrid() {
    const worldW = CONST.WORLD_COLS * tileSize;
    const worldH = CONST.WORLD_ROWS * tileSize;
    if (!entityGrid || entityGrid.getCellSize() !== tileSize || entityGrid.width !== worldW || entityGrid.height !== worldH) {
      entityGrid = new EntityGrid(worldW, worldH, tileSize);
    }
    // Also ensure collision hash is initialized
    if (!collisionHash) {
      collisionHash = new SpatialHash(tileSize * 4); // 4-tile cells
    }
  }

  function computeTileSizeAndGrid() {
    const desiredRows = CONST.TARGET_ROWS + CONST.VIEWPORT_BUFFER * 2;
    const fixed = CONST.TILE_SIZE; // exact tile size parity with game.js
    if (fixed !== tileSize) { tileSize = fixed; ensureEntityGrid(); }
    viewportRows = desiredRows;
    viewportCols = CONST.TARGET_COLS + CONST.VIEWPORT_BUFFER * 2;
    // Match perfect example: 7 tiles per second
    baseSpeedPps = Math.max(10, Math.round(tileSize * 7));
    guardCall(UI, 'updateTimebarSizeAndPos');
    guardCall(UI, 'updateResourcePanelSizeAndPos');
    guardCall(UI, 'updateHealthbarBgSizeAndPos');
    guardCall(UI, 'updateHealthbarSizeAndPos');
    guardCall(UI, 'updateInventoryLayout');
    guardCall(UI, 'updateBuildMenuLayout');
    guardCall(WT, 'updateMinimapSize');
    layoutNatureNodes();
  }

  // World tiles module
  const WT = initWorldTiles({
    gameMap,
    tilesEl,
    oobMask, oobTop, oobRight, oobBottom, oobLeft,
    debugBounds, crosshair, boundH, boundV,
    minimap, minimapDot,
    WORLD_COLS: CONST.WORLD_COLS, WORLD_ROWS: CONST.WORLD_ROWS, BUFFER: CONST.VIEWPORT_BUFFER,
    tileSizeRef: () => tileSize,
    getWorldX: () => worldX,
    getWorldY: () => worldY,
    GRASS_SRC: CONST.GRASS_SRC,
    GRASS_OOB_SRC: CONST.GRASS_OOB_SRC,
  });

  // Admin tools: delete mode
  const Admin = initAdminTools({
    gameMap,
    btnDelete,
    buildings,
    Has, PositionX, PositionY, SpriteEl, ColliderCoreR, TypeKind,
    getGameStarted: () => gameStarted,
    getWorldX: () => worldX,
    getWorldY: () => worldY,
    removeFromGrid: (eid) => { ensureEntityGrid(); if (entityGrid && typeof entityGrid.removeEntity === 'function') guardCall(entityGrid, 'removeEntity', eid); },
  });
  Admin.wire();
  events.on(window, 'keyup', (e) => {
    // Don't process input if game hasn't started (landing screen is active)
    if (!gameStarted) return;

    const key = (e.key || '').toLowerCase();
    const hadInput = (keys.w || keys.a || keys.s || keys.d);
    if (key === 'w') keys.w = false;
    if (key === 'a') keys.a = false;
    if (key === 's') keys.s = false;
    if (key === 'd') keys.d = false;
    recomputeInputDir();
    const anyNow = (keys.w || keys.a || keys.s || keys.d);
    if (!anyNow && hadInput) {
      glideActive = true;
      glideEndTime = performance.now() + CONST.GLIDE_DURATION_MS;
      glideStartSpeedPps = baseSpeedPps * CONST.GLIDE_START_MULT;
    }
  });

  // Combat and Harvesting systems - forward declarations
  let Combat = null;
  let Harvesting = null;
  
  // Hands (held sprite following the mouse) - must be initialized before HandInv
  const HELD_HANDS_SRC = 'assets/ui/handheld inventory/hands/player-pickaxe-t1-2.svg';
  const Hands = initHands({ 
    playerEl, 
    gameMap, 
    tileSizeRef: () => tileSize, 
    getMode: () => mode,
    getSwingState: () => Harvesting ? Harvesting.getSwingState() : { isSwinging: false, swingPhase: 'idle', swingProgress: 0, swingBaseDeg: -90 },
  });
  Hands.setHandsAsset(HELD_HANDS_SRC);

  // Handheld inventory (slots + icons + hands asset selection)
  const HandInv = initHandheldInventory({
    inventory,
    getMode: () => mode,
    setHandsAsset: (url) => { guardCall(Hands, 'setHandsAsset', url); },
    tileSizeRef: () => tileSize,
  });
  HandInv.init();

  // Cache inventory slots for performance (avoid repeated DOM queries)
  let inventorySlots = null;
  function getInventorySlots() {
    if (!inventorySlots || inventorySlots.length === 0) {
      inventorySlots = inventory?.querySelectorAll('.inv-slot') || [];
    }
    return inventorySlots;
  }

  /**
   * Update tree visual appearance based on lifecycle state
   * @param {number} eid - Entity ID
   * @param {number} scale - Scale factor (0 to 1)
   * @param {string} state - Tree state
   */
  function updateTreeVisuals(eid, scale, state) {
    const node = natureNodes.find(n => n.eid === eid);
    if (!node || !node.el) return;
    
    const baseSize = node.size || Math.round(tileSize * 4);
    const size = Math.round(baseSize * scale);
    
    // Update size
    node.el.style.width = `${size}px`;
    node.el.style.height = `${size}px`;
    
    // Reposition (keep centered)
    const left = Math.round(node.x - size / 2);
    const top = Math.round(node.y - size / 2);
    node.el.style.left = `${left}px`;
    node.el.style.top = `${top}px`;
    
    // Update opacity and filter
    if (scale === 0) {
      node.el.style.display = 'none';
      node.el.style.opacity = '0';
      console.log(`[Tree] Hiding tree ${eid} (scale=0, state=${state})`);
    } else {
      node.el.style.display = 'block';
      node.el.style.opacity = state === TreeState.REGROWING ? '0.7' : '1.0';
      console.log(`[Tree] Showing tree ${eid} (scale=${scale.toFixed(2)}, state=${state})`);
    }
    
    // Update collision radius
    const coreR = size * CONST.TREE_CORE_FACTOR * CONST.CORE_PHYSICAL_SCALE;
    ColliderCoreR.set(eid, coreR);
    node.coreR = coreR;
    
    // Re-add to harvestable set when tree becomes alive again
    if (state === TreeState.ALIVE && !Has.Harvestable.has(eid)) {
      Has.Harvestable.add(eid);
      HarvestableHits.set(eid, 5);
      console.log(`[Tree] Tree ${eid} is now ALIVE and harvestable again`);
    }
    // Remove from harvestable set when tree is harvested (hidden)
    else if (state === TreeState.HARVESTED && Has.Harvestable.has(eid)) {
      Has.Harvestable.delete(eid);
      console.log(`[Tree] Tree ${eid} removed from harvestable set (harvested)`);
    }
  }

  /**
   * Handle tree harvest completion
   * @param {number} eid - Entity ID of harvested tree
   */
  function onTreeHarvested(eid) {
    const node = natureNodes.find(n => n.eid === eid);
    if (!node || node.type !== 'tree') {
      return; // Not a tree, ignore
    }
    
    // Check if already processed (prevent duplicate calls)
    const treeData = treeLifecycle.getTree(eid);
    if (treeData && treeData.state !== TreeState.ALIVE) {
      console.log(`[Tree] Tree ${eid} already processed (state=${treeData.state}), ignoring duplicate call`);
      return; // Already harvested, ignore duplicate call
    }
    
    console.log(`[Tree] Tree ${eid} fully harvested at position (${node.x}, ${node.y})`);
    console.log(`[Tree] Tree lifecycle data before harvest:`, treeData);
    
    // Mark tree as harvested in lifecycle system (pass current time)
    const success = treeLifecycle.harvestTree(eid, performance.now());
    console.log(`[Tree] Lifecycle harvestTree result: ${success}`);
    
    if (success) {
      console.log(`[Tree] ✓ Tree ${eid} marked as HARVESTED, will respawn in 60 seconds`);
      updateTreeVisuals(eid, 0, TreeState.HARVESTED);
      
      // Verify the tree was properly hidden
      const updatedTreeData = treeLifecycle.getTree(eid);
      console.log(`[Tree] Tree lifecycle data after harvest:`, updatedTreeData);
    } else {
      console.warn(`[Tree] ✗ Failed to harvest tree ${eid} - may be border tree`);
    }
  }

  // Now initialize Harvesting
  Harvesting = initHarvesting({
    playerWorldXRef: () => playerWorldX,
    playerWorldYRef: () => playerWorldY,
    tileSizeRef: () => tileSize,
    getMode: () => mode,
    getEquippedItem: () => {
      // Use cached slots
      const slots = getInventorySlots();
      if (!slots || slots.length === 0 || selectedInvIndex < 0 || selectedInvIndex >= slots.length) {
        return null;
      }
      // Check if pickaxe is equipped (slot 0 has pickaxe by default)
      return selectedInvIndex === 0 ? 'pickaxe' : null;
    },
    getPickaxeTier: () => {
      // Get tier from currently selected inventory slot
      return HandInv?.getSelectedTier ? HandInv.getSelectedTier() : 1;
    },
    addResource: (kind, amount) => {
      const before = resources[kind] || 0;
      resources[kind] = (resources[kind] || 0) + amount;
      const after = resources[kind];
      // Reduced logging spam
      if (after % 10 === 0 || after <= 5) {
        console.log(`[Resources] ${kind}: ${after}`);
      }
      
      // Update UI elements directly
      if (valWood && kind === 'wood') valWood.textContent = resources.wood;
      if (valStone && kind === 'stone') valStone.textContent = resources.stone;
      if (valGold && kind === 'gold') valGold.textContent = resources.gold;
      if (valTokens && kind === 'tokens') valTokens.textContent = resources.tokens;
    },
    onEntityDestroyed: (eid, kind) => {
      // Called when a harvestable entity is fully destroyed
      if (kind === 'tree') {
        onTreeHarvested(eid);
      }
    },
    onCombatSwing: (facingDeg) => {
      // Dual-use: pickaxe also deals combat damage
      const equipped = selectedInvIndex === 0 ? 'pickaxe' : null;
      if (equipped === 'pickaxe' && Combat) {
        const tier = HandInv?.getSelectedTier ? HandInv.getSelectedTier() : 1;
        guardCall(Combat, 'applyCombatAttack', 'pickaxe', tier, facingDeg);
      }
    },
  });

  // Initialize Zombie System
  const ZombieSystem = initZombieSystem({
    entitiesEl,
    tileSize,
  });
  console.log('[Zombs] Zombie system initialized');

  // Initialize Combat System
  Combat = initCombat({
    playerWorldXRef: () => playerWorldX,
    playerWorldYRef: () => playerWorldY,
    tileSizeRef: () => tileSize,
    getMode: () => mode,
    updateZombieHealthBar: (eid) => {
      guardCall(ZombieSystem, 'updateZombieHealthBar', eid);
    },
    onZombieKilled: (eid) => {
      // Remove zombie from game
      guardCall(ZombieSystem, 'removeZombie', eid);
      // Rebuild collision hash
      rebuildCollisionHash();
    },
  });
  // Initialize Tower Targeting System
  const TowerTargeting = initTowerTargeting({
    getAllZombies: () => {
      // Get all zombie entity IDs from ECS
      const zombies = [];
      if (Has.Type) {
        for (const eid of Has.Type) {
          const kind = TypeKind.get(eid);
          if (kind === 'zombie') {
            zombies.push(eid);
          }
        }
      }
      return zombies;
    },
    getZombiePosition: (eid) => {
      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      return (typeof x === 'number' && typeof y === 'number') ? { x, y } : null;
    },
    getZombieHealth: (eid) => {
      return ZombieHealth.get(eid) || 0;
    },
  });
  console.log('[Tower] Tower targeting system initialized');

  // UI Layout module
  const UI = initUILayout({
    tileSizeRef: () => tileSize,
    inventory,
    buildMenu,
    resourcePanel,
    modeToggle,
    timebar,
    timebarBg,
    timebarFill,
    timebarCenter,
    timebarNight,
    healthbar,
    healthbarFill,
    healthbarLabel,
    healthbarBg,
    getMode: () => mode,
    setMode: (m) => {
      // Update mode state and toggle UI
      mode = (m === 'build') ? 'build' : 'combat';
      if (modeToggle) modeToggle.dataset.mode = mode;
      // Switch hands art based on mode (match perfect example: build mode uses build-hands asset)
      if (mode === 'build') {
        // Use example build-hands art while placing
        if (typeof Hands !== 'undefined') guardCall(Hands, 'setHandsAsset', 'EXAMPLE%20CODE/build-hands.svg');
      } else {
        // Restore current combat item hands from selected inventory slot
        if (typeof HandInv !== 'undefined') guardCall(HandInv, 'selectSlot', selectedInvIndex);
      }
      if (typeof Hands !== 'undefined') guardCall(Hands, 'snap');
    },
    isStashPlaced: () => !!stashPlaced,
    canPlace,
  });

  // Sync UI state to initial mode so first toggle click doesn't need a corrective click
  guardCall(UI, 'applyMode', mode);

  function evaluateFootprintAt(kind, snapX, snapY, tilesW, tilesH, footW, footH) {
    const ctx = {
      WORLD_COLS: CONST.WORLD_COLS, WORLD_ROWS: CONST.WORLD_ROWS, tileSize: placementGridSize,
      PLAYER_PLACE_MAX_TILES: 12,
      STASH_PLACE_MAX_TILES: 18,
      NO_BUILD_MARGIN_TILES: 4,
      playerWorldX, playerWorldY,
      buildings, entityGrid,
      getGridSizeForType,
      Has, PositionX, PositionY, ColliderCoreR
    };
    return BP_evaluateFootprintAt(ctx, kind, snapX, snapY, tilesW, tilesH, footW, footH);
  }

  /**
   * Place a building entity in the world
   * @param {string} kind - Building type (wall, tower, stash, etc.)
   * @param {number} x - Top-left X coordinate in pixels
   * @param {number} y - Top-left Y coordinate in pixels
   * @param {number} [yawDeg=0] - Rotation in degrees
   */
  function placeEntity(kind, x, y, yawDeg = 0) {
    // Visual placeholder entity dom for now
    const sz = getGridSizeForType(kind) || { width: 1, height: 1 };
    const el = document.createElement('div');
    el.className = `entity build ${kind}`;
    el.style.position = 'absolute';
    // Quantize to whole pixels to avoid subpixel seams/distortion
    const qx = Math.round(x);
    const qy = Math.round(y);
    const qw = Math.round(sz.width * tileSize);
    const qh = Math.round(sz.height * tileSize);
    el.style.left = `${qx}px`;
    el.style.top = `${qy}px`;
    el.style.width = `${qw}px`;
    el.style.height = `${qh}px`;
    el.style.transformOrigin = '50% 50%';
    if (yawDeg) el.style.transform = `rotate(${yawDeg}deg)`;
    if (kind === 'stash') {
      // Stash uses simple background image
      const a = getBuildAssetsForKind(kind) || {};
      const url = a.primary || a.fallback || '';
      console.log(`[Build] Stash asset URL: ${url}`);
      if (url) {
        el.style.backgroundImage = `url('${url}')`;
        el.style.backgroundRepeat = 'no-repeat';
        el.style.backgroundPosition = 'center center';
        el.style.backgroundSize = 'cover';
        console.log(`[Build] Stash background set: ${el.style.backgroundImage}`);
      }
    } else if (kind === 'goldmine') {
      guard(() => composeGoldmine(el), 'compose:goldmine');
    } else if (kind === 'mage') {
      guard(() => composeMage(el), 'compose:mage');
    } else if (kind === 'bomb') {
      guard(() => composeBomb(el), 'compose:bomb');
    } else if (kind === 'arrow') {
      guard(() => composeArrow(el), 'compose:arrow');
    } else if (kind === 'cannon') {
      guard(() => composeCannon(el), 'compose:cannon');
    } else if (kind === 'melee') {
      guard(() => composeMelee(el), 'compose:melee');
    } else if (kind === 'wall') {
      const a = getBuildAssetsForKind(kind) || {};
      const url = a.primary || a.fallback || '';
      if (url) guard(() => setWallElAsset(el, url), 'compose:wall');
    } else {
      const a = getBuildAssetsForKind(kind) || {};
      const url = a.primary || a.fallback || '';
      if (url) guard(() => setEntityElAssetForKind(el, kind, url), 'compose:generic');
    }
    // Use fragment for batch DOM operations
    if (entitiesEl) {
      const fragment = document.createDocumentFragment();
      fragment.appendChild(el);
      entitiesEl.appendChild(fragment);
    }
    // ECS registration
    const cx = qx + qw/2;
    const cy = qy + qh/2;
    const eid = ecsCreateEntity();
    
    // Add Position component
    Has.Position.add(eid);
    PositionX.set(eid, cx);
    PositionY.set(eid, cy);
    
    // Add Sprite component
    Has.Sprite.add(eid);
    SpriteEl.set(eid, el);
    SpriteType.set(eid, kind);
    
    // Add Type component
    Has.Type.add(eid);
    TypeKind.set(eid, kind);
    
    // Add hard collision for all buildings EXCEPT doors (doors are passable by player only)
    if (kind !== 'door') {
      Has.Collider.add(eid);
      // Use half the building's diagonal as collision radius for tight but fair collision
      const collisionRadius = Math.sqrt(qw * qw + qh * qh) * 0.35; // 35% of diagonal for tighter fit
      ColliderCoreR.set(eid, collisionRadius);
      console.log(`[Build] Added collision to ${kind} (eid=${eid}, radius=${collisionRadius.toFixed(1)})`);
    } else {
      console.log(`[Build] Skipped collision for door (eid=${eid}) - passable by player`);
    }
    
    buildings.push({ type: kind, x: cx, y: cy, eid, el, yaw: yawDeg });
    // Register into occupancy grid so future placements can't overlap
    ensureEntityGrid();
    guardCall(entityGrid, 'updateEntityByXY', eid, cx, cy, sz);
    
    // Add to collision spatial hash if it has collision
    if (kind !== 'door' && collisionHash) {
      collisionHash.insert({ eid, x: cx, y: cy });
      console.log(`[Build] Added ${kind} to collision hash at (${cx.toFixed(1)}, ${cy.toFixed(1)})`);
    }

    // Register towers for targeting
    if (['cannon', 'arrow'].includes(kind)) {
      const headEl = el.querySelector('.tower-head, .head');
      if (headEl) {
        guardCall(TowerTargeting, 'registerTower', eid, kind, headEl);
      }
    }
  }

  // Build Controller
  const BuildCtrl = initBuildController({
    gameMap,
    buildMenu,
    tileSizeRef: () => placementGridSize,
    buildings,
    getGridSizeForType,
    getBuildAssetsForKind,
    evaluateFootprintAt,
    adjustSnapToNeighbors: (kind, snapX, snapY, tilesW, tilesH) => {
      const ctx = { tileSize: placementGridSize, buildings, getGridSizeForType };
      return BP_adjustSnapToNeighbors(ctx, kind, snapX, snapY, tilesW, tilesH);
    },
    get worldX() { return worldX; },
    get worldY() { return worldY; },
    onTowerPlaced: (building) => {
      // Register tower with targeting system when placed
      if (['cannon', 'arrow'].includes(building.type)) {
        // Find the building entity and register it for targeting
        const buildingData = buildings.find(b => b.type === building.type && b.x === building.x && b.y === building.y);
        if (buildingData && buildingData.el) {
          // Find the head sprite within the building element
          const headEl = buildingData.el.querySelector('.tower-head, .head');
          if (headEl) {
            guardCall(TowerTargeting, 'registerTower', buildingData.eid, building.type, headEl);
          }
        }
      }
    },
  });

  function setMode(next) {
    mode = next === 'build' ? 'build' : 'combat';
  }

  function showHintBanner(msg) { console.warn('[Hint]', msg); }

  // Wire build UI + map interactions
  BuildCtrl.wireBuildMenuInteractions({
    buildMenu,
    modeGetter: () => mode,
    // Route build-menu initiated mode switches through UI.applyMode
    setMode: (m) => { try { UI.applyMode(m); } catch (e) { console.warn('[Build] setMode:', e); } },
    showHintBanner,
    isStashPlaced: () => !!stashPlaced,
    canPlace,
  });

  BuildCtrl.wireMapInteractions({
    gameMap,
    getGameStarted: () => gameStarted,
    isInMenu: (target) => !!(buildMenu && target && buildMenu.contains(target)),
    onTryPlace: (kind, x, y, yawDeg = 0) => {
      let placed = false;
      try { if (typeof canPlace === 'function' && !canPlace(kind)) { console.warn('Place your Gold Stash first'); return; } } catch (e) { console.warn('[Build] canPlace check:', e); }
      if (kind === 'stash') {
        // Enforce only one Gold Stash per world
        if (stashPlaced) { console.warn('[Build] Only one Gold Stash is allowed.'); return; }
        placeEntity('stash', x, y, yawDeg);
        stashPlaced = true;
        try { UI.updateBuildMenuGating(); } catch (e) { console.warn('[Build] updateBuildMenuGating:', e); }
        placed = true;
        guardCall(UI, 'updateBuildMenuGating');
      } else {
        // Generic cost handling
        const costs = (BUILD_COSTS && BUILD_COSTS[kind]) || null;
        if (costs) {
          const canAfford = Object.entries(costs).every(([k, v]) => (resources[k] || 0) >= (v || 0));
          if (!canAfford) {
            console.warn('[Build] Not enough resources. Required:', costs);
            return;
          }
        }
        placeEntity(kind, x, y, yawDeg);
        if (costs) {
          for (const [k, v] of Object.entries(costs)) {
            resources[k] = Math.max(0, (resources[k] || 0) - (v || 0));
          }
        }
        placed = true;
        // After any successful placement, refresh gating (e.g., disable goldmine after first)
        guardCall(UI, 'updateBuildMenuGating');
      }
      RU_updateResourceUI({ valWood, valStone, valGold, valTokens, valWave }, resources, waveLevel);
      // Remove the ghost immediately after a successful placement
      if (placed) { guardCall(BuildCtrl, 'cancel'); }
    },
    onCancel: () => BuildCtrl.cancel()
  });

  // Mode toggle button (right of inventory): click to switch build/combat
  if (modeToggle && !modeToggle._wired) {
    modeToggle._wired = true;
    events.on(modeToggle, 'click', () => {
      const next = (mode === 'build') ? 'combat' : 'build';
      guardCall(UI, 'applyMode', next);
      if (next !== 'build') { guardCall(BuildCtrl, 'cancel'); }
      guardCall(UI, 'updateBuildMenuGating');
      // Resync hands immediately; if entering combat, reapply current slot's hands asset
      guardCall(Hands, 'snap');
      if (next === 'combat') { guardCall(HandInv, 'selectSlot', selectedInvIndex); }
    });
  }

  // HUD init
  RU_updateResourceUI({ valWood, valStone, valGold, valTokens, valWave }, resources, waveLevel);
  // Initial UI layout
  UI.updateTimebarSizeAndPos();
  UI.updateResourcePanelSizeAndPos();
  UI.updateHealthbarBgSizeAndPos();
  UI.updateHealthbarSizeAndPos();
  UI.updateInventoryLayout();
  UI.updateBuildMenuLayout();

  // Initialize save system
  const SaveSys = initSaveSystem({
    getGameState: () => snapshotGameState(),
    applyGameState: (snap) => applySnapshot(snap),
    populateSaveSelectCallback: (list) => {
      console.log(`[Save] ${list.length} saves available`);
    },
  });

  // Landing screen wiring: hide on Play, then enable gameplay
  const inputPlayerName = document.getElementById('input-player-name');
  const inputSaveName = document.getElementById('input-save-name');
  const selectSave = document.getElementById('select-save');
  const btnSaveGame = document.getElementById('btn-save-game');
  
  // Populate save dropdown
  guard(() => SaveSys.populateSaveSelect(selectSave), 'save:populate');

  initLanding({
    onStart: () => {
      // Determine save name
      const selectedSave = selectSave?.value;
      const newSaveName = inputSaveName?.value?.trim();
      currentSaveName = selectedSave || newSaveName || 'autosave';
      
      // Reset session state on start
      stashPlaced = false;
      buildings.length = 0;
      // More efficient DOM clearing using DocumentFragment
      if (entitiesEl) {
        const fragment = document.createDocumentFragment();
        entitiesEl.appendChild(fragment);
      }
      gameStarted = true;
      // Spawn OOB border trees for collision
      spawnOOBTrees();
      // Ensure tiles and HUD are visible and updated
      computeTileSizeAndGrid();
      
      // Load existing save or start fresh
      if (selectedSave) {
        const loaded = guard(() => SaveSys.loadGame(selectedSave), 'save:load');
        if (loaded) {
          // Recenter camera on loaded position
          Camera.centerCameraOnPlayer();
        }
      } else {
        // New game: center camera on spawn position
        Camera.centerCameraOnPlayer();
        // Spawn nature for fresh game
        spawnNatureNodes();
      }
      
      WT.buildTiles();
      WT.updateTilesPosition();
      if (playerEl) playerEl.style.display = 'block';
      if (btnSettings) btnSettings.style.display = 'block';
      RU_updateResourceUI({ valWood, valStone, valGold, valTokens, valWave }, resources, waveLevel);
      // Re-assert mode/UI sync after landing screen hides
      guardCall(UI, 'applyMode', mode);
      
      // Initialize entities transform so buildings are visible
      Camera.updateEntitiesTransform();
      
      // Start autosave
      guard(() => SaveSys.startAutosave(() => currentSaveName, 180000), 'save:autosave');
    }
  });

  // Wire settings button
  if (btnSettings && !btnSettings._wired) {
    btnSettings._wired = true;
    events.on(btnSettings, 'click', () => {
      if (!gameStarted) return;
      toggleSettingsMenu();
    });
  }

  // Settings Menu Functions
  function toggleSettingsMenu() {
    const settingsMenu = document.getElementById('settings-menu');
    if (!settingsMenu) return;

    const isVisible = settingsMenu.style.display === 'flex';
    if (isVisible) {
      closeSettingsMenu();
    } else {
      openSettingsMenu();
    }
  }

  function openSettingsMenu() {
    const settingsMenu = document.getElementById('settings-menu');
    if (!settingsMenu) return;

    settingsMenu.style.display = 'flex';
    settingsMenu.classList.add('active');
    timePaused = true; // Pause the game

    console.log('[Settings] Menu opened - game paused');

    // Update button visibility
    if (btnSettings) btnSettings.style.opacity = '0.5';
  }

  function closeSettingsMenu() {
    const settingsMenu = document.getElementById('settings-menu');
    if (!settingsMenu) return;

    settingsMenu.style.display = 'none';
    settingsMenu.classList.remove('active');
    timePaused = false; // Resume the game

    console.log('[Settings] Menu closed - game resumed');

    // Restore button opacity
    if (btnSettings) btnSettings.style.opacity = '1';
  }

  // Settings menu button handlers
  const btnSaveFromSettings = document.getElementById('btn-save-from-settings');
  const btnExitToMenu = document.getElementById('btn-exit-to-menu');
  const btnCloseSettings = document.getElementById('btn-close-settings');

  if (btnSaveFromSettings) {
    btnSaveFromSettings.addEventListener('click', () => {
      if (!gameStarted || !currentSaveName) return;

      guard(() => {
        const success = SaveSys.saveGame(currentSaveName);
        if (success) {
          // Visual feedback
          btnSaveFromSettings.style.background = 'rgba(0, 255, 0, 0.3)';
          setTimeout(() => {
            btnSaveFromSettings.style.background = '';
          }, 500);

          console.log('[Settings] Game saved successfully');
        }
      }, 'settings:save');
    });
  }

  if (btnExitToMenu) {
    btnExitToMenu.addEventListener('click', () => {
      if (confirm('Exit to main menu? Any unsaved progress will be lost.')) {
        // Reset game state
        gameStarted = false;
        stashPlaced = false;
        buildings.length = 0;
        natureNodes.length = 0;
        timePaused = false;

        // Clear DOM
        if (entitiesEl) {
          const fragment = document.createDocumentFragment();
          entitiesEl.appendChild(fragment);
        }

        // Show landing screen
        const landingScreen = document.getElementById('landing-screen');
        if (landingScreen) {
          landingScreen.style.display = 'flex';
          document.body.classList.add('landing-active');
        }

        // Reset camera
        worldX = 0;
        worldY = 0;
        playerWorldX = 400;
        playerWorldY = 30320;

        // Close settings menu
        closeSettingsMenu();

        console.log('[Settings] Exited to main menu');
      }
    });
  }

  if (btnCloseSettings) {
    btnCloseSettings.addEventListener('click', () => {
      closeSettingsMenu();
    });
  }

  // Close settings menu when clicking outside
  const settingsMenu = document.getElementById('settings-menu');
  if (settingsMenu) {
    settingsMenu.addEventListener('click', (e) => {
      if (e.target === settingsMenu) {
        closeSettingsMenu();
      }
    });
  }

  // Timebar/TOD loop
  let timebarT0 = null;
  let t0 = null;
  // Time cycle constants imported from modules/constants.js
  function updateTimebar(nowMs) {
    const ui = { timebar, timebarFill, timebarCenter, timebarNight };
    return TB_updateTimebar(ui, nowMs, timebarT0, CONST.CYCLE_MS);
  }
  function updateWorldTOD(nowMs) {
    const ui = { todOverlay, tilesEl, debugHud };
    return TB_updateWorldTOD(ui, nowMs, t0, { CYCLE_MS: CONST.CYCLE_MS, FADE_MS: CONST.FADE_MS, showTodDebug: false });
  }

  // Initialize camera controller
  const Camera = createCameraController({
    WORLD_COLS: CONST.WORLD_COLS,
    WORLD_ROWS: CONST.WORLD_ROWS,
    getWorldX: () => worldX,
    getWorldY: () => worldY,
    setWorldX: (val) => { worldX = val; },
    setWorldY: (val) => { worldY = val; },
    getPlayerWorldX: () => playerWorldX,
    getPlayerWorldY: () => playerWorldY,
    getTileSize: () => tileSize,
    getGameMap: () => gameMap,
    getEntitiesEl: () => entitiesEl,
  });

  // Player is centered via CSS (left/top 50% and translate(-50%,-50%)).
  // Do not override transform here.
  function updatePlayerDom() { /* no-op: CSS handles centering */ }

  function spawnNatureNodeAt(type, x, y) {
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
  }

  // Spawn sparse trees at exact world boundary (OOB starts right after tree line)
  // World is now sized to match visual grass edge, so trees go at world boundary
  function spawnOOBTrees() {
    const worldW = CONST.WORLD_COLS * tileSize;
    const worldH = CONST.WORLD_ROWS * tileSize;
    const spacing = tileSize * 1.5; // Trees every 1.5 tiles
    
    const beforeCount = natureNodes.length;
    
    // TOP EDGE: Trees at world boundary (y = 0)
    for (let x = 0; x < worldW; x += spacing) {
      const rx = x + (Math.random() - 0.5) * tileSize * 0.5;
      spawnTreeAt(rx, 0, true);
    }
    const topCount = natureNodes.length - beforeCount;
    
    // BOTTOM EDGE: Trees at world boundary (y = worldH)
    for (let x = 0; x < worldW; x += spacing) {
      const rx = x + (Math.random() - 0.5) * tileSize * 0.5;
      spawnTreeAt(rx, worldH, true);
    }
    const bottomCount = natureNodes.length - beforeCount - topCount;
    
    // LEFT EDGE: Trees at world boundary (x = 0)
    const leftStart = natureNodes.length;
    for (let y = 0; y < worldH; y += spacing) {
      const ry = y + (Math.random() - 0.5) * tileSize * 0.5;
      spawnTreeAt(0, ry, true);
    }
    const leftCount = natureNodes.length - leftStart;
    
    // RIGHT EDGE: Trees at world boundary (x = worldW)
    const rightStart = natureNodes.length;
    for (let y = 0; y < worldH; y += spacing) {
      const ry = y + (Math.random() - 0.5) * tileSize * 0.5;
      spawnTreeAt(worldW, ry, true);
    }
    const rightCount = natureNodes.length - rightStart;
    
    console.log(`[OOB] Spawned ${natureNodes.length - beforeCount} OOB trees at world boundary: top=${topCount}, bottom=${bottomCount}, left=${leftCount}, right=${rightCount}`);
    console.log(`[OOB] World boundary: 0 to ${worldW}px (${CONST.WORLD_COLS} tiles)`);
  }

  function spawnTreeAt(x, y, isOOB = false) {
    const el = document.createElement('div');
    // Border trees get special class
    el.className = isOOB ? 'entity nature tree tree-border' : 'entity nature tree tree-regular';
    el.style.position = 'absolute';
    el.style.backgroundImage = "url('assets/map/nature/entities-tree.svg')";
    el.style.backgroundSize = '100% 100%';
    el.style.backgroundRepeat = 'no-repeat';
    el.style.pointerEvents = 'none';
    el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
    el.style.willChange = 'transform';
    const eid = ecsCreateNatureNode('tree', x, y, el, isOOB);
    // Tree dimensions and collision core
    const sz = Math.max(1, Math.round(tileSize * 1.5));
    el.style.width = `${sz}px`;
    el.style.height = `${sz}px`;
    const coreR = sz * CONST.TREE_CORE_FACTOR * CONST.CORE_PHYSICAL_SCALE;
    ColliderCoreR.set(eid, coreR);
    natureNodes.push({ type: 'tree', x, y, el, eid, coreR, isOOB, size: sz, isBorder: isOOB });

    // Position element (centered on world coords)
    el.style.left = `${Math.round(x - sz / 2)}px`;
    el.style.top = `${Math.round(y - sz / 2)}px`;

    // Use fragment for batch DOM operations
    if (entitiesEl) {
      const fragment = document.createDocumentFragment();
      fragment.appendChild(el);
      entitiesEl.appendChild(fragment);
    }
  }

  /**
   * Rebuild spatial hash for collision detection
   */
  function rebuildCollisionHash() {
    if (!collisionHash) return;
    collisionHash.clear();
    
    // Add all colliders to spatial hash
    if (Has.Collider) {
      for (const eid of Has.Collider) {
        const ex = PositionX.get(eid);
        const ey = PositionY.get(eid);
        if (typeof ex === 'number' && typeof ey === 'number') {
          collisionHash.insert({ eid, x: ex, y: ey });
        }
      }
    }
  }

  /**
   * Resolve soft collisions against ECS colliders
   * Buildings: solid collision (0% penetration)
   * Nature: soft collision (12% penetration allowed)
   * OPTIMIZED: Uses spatial hash for nearby entity queries
   * @param {number} px - Player X position
   * @param {number} py - Player Y position
   * @returns {{x: number, y: number}} Resolved position
   */
  function resolveSoftCollisions(px, py) {
    if (!Has.Collider || Has.Collider.size === 0) return { x: px, y: py };
    
    profiler.start('collision');
    
    let x = px, y = py;
    const checkRadius = tileSize * 8; // Only check entities within 8 tiles
    
    for (let iter = 0; iter < 2; iter++) { // two passes to reduce tunneling
      // Use spatial hash to get nearby entities only
      const nearby = collisionHash ? collisionHash.query(x, y, checkRadius) : [];
      
      // Fallback to full scan if spatial hash not ready
      const toCheck = nearby.length > 0 ? nearby.map(n => n.eid) : [...Has.Collider];
      
      for (const eid of toCheck) {
        const core = ColliderCoreR.get(eid);
        const ex = PositionX.get(eid);
        const ey = PositionY.get(eid);
        const kind = TypeKind.get(eid);
        
        // Defensive checks: skip invalid entities
        if (typeof core !== 'number' || typeof ex !== 'number' || typeof ey !== 'number') continue;
        if (!kind) continue; // Skip entities without type (corrupted data)
        
        const isBuilding = kind !== 'tree' && kind !== 'stone';
        const isZombie = kind === 'zombie';
        // Doors are passable for players (will be solid for zombies/bosses later)
        const isDoor = kind === 'door';
        // Buildings & zombies: solid collision (0% penetration). Nature: soft collision (12% penetration). Doors: passable for players
        const allowPen = isDoor ? 1 : (isBuilding ? 0 : CONST.ALLOW_PEN_FRAC);
        
        const dx = x - ex;
        const dy = y - ey;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const required = Math.max(1, (core + CONST.PLAYER_CORE_R) * (1 - allowPen));
        if (dist < required) {
          const push = (required - dist);
          const ux = dx / dist, uy = dy / dist;
          x += ux * push;
          y += uy * push;
          
          // Debug: log zombie collisions
          if (isZombie && push > 0.1) {
            console.log(`[Collision] Zombie collision: dist=${dist.toFixed(1)}, required=${required.toFixed(1)}, push=${push.toFixed(1)}, core=${core}`);
          }
        }
      }
    }
    
    profiler.end('collision');
    return { x, y };
  }

  function stepMovement(now, dt) {
    if (!dt || dt === 0) return;
    let vx = 0, vy = 0;
    const anyInput = (inputDir.x !== 0 || inputDir.y !== 0);
    if (anyInput) {
      vx = inputDir.x * baseSpeedPps;
      vy = inputDir.y * baseSpeedPps;
      lastMoveDir.x = inputDir.x; lastMoveDir.y = inputDir.y;
      glideActive = false;
    } else if (glideActive) {
      const t = Math.max(0, glideEndTime - now) / CONST.GLIDE_DURATION_MS; // 1..0
      if (t <= 0) {
        glideActive = false;
      } else {
        const factor = 1 - (1 - t) * (1 - t); // easeOutQuad
        const speed = glideStartSpeedPps * factor;
        vx = lastMoveDir.x * speed;
        vy = lastMoveDir.y * speed;
      }
    }
    const dx = vx * dt;
    const dy = vy * dt;
    // Always update camera position, even if player is at boundary
    // Allow player to move slightly beyond world edge so camera can show OOB
    const worldW = CONST.WORLD_COLS * tileSize;
    const worldH = CONST.WORLD_ROWS * tileSize;
    const viewW = gameMap.clientWidth;
    const viewH = gameMap.clientHeight;
    const overscroll = Math.min(viewW, viewH) * 0.5; // 50% of smaller viewport dimension - enough to see OOB
    // Desired position before collision
    const desiredX = playerWorldX + dx;
    const desiredY = playerWorldY + dy;
    // Clamp to world bounds with overscroll
    const clampedX = Math.max(-overscroll, Math.min(worldW + overscroll, desiredX));
    const clampedY = Math.max(-overscroll, Math.min(worldH + overscroll, desiredY));
    // Resolve collisions with trees/stones
    const resolved = resolveSoftCollisions(clampedX, clampedY);
    playerWorldX = resolved.x;
    playerWorldY = resolved.y;
    // Camera follows player, can show beyond world to reveal OOB
    worldX = playerWorldX - viewW / 2;
    worldY = playerWorldY - viewH / 2;
    Camera.clampCamera();
    Camera.updateEntitiesTransform();
  }

  // Culling: track which entities are visible
  let visibleNatureNodes = new Set();
  let lastCullTime = 0;
  const CULL_INTERVAL_MS = 100; // Cull every 100ms instead of every frame
  
  function cullEntities(now) {
    if (now - lastCullTime < CULL_INTERVAL_MS) return;
    lastCullTime = now;
    
    profiler.start('culling');
    
    const viewW = gameMap.clientWidth;
    const viewH = gameMap.clientHeight;
    const margin = tileSize * 3; // 3-tile margin for smooth transitions
    
    visibleNatureNodes.clear();
    
    for (const n of natureNodes) {
      const size = n.size || tileSize * 2;
      const visible = isInViewport(n.x, n.y, size, worldX, worldY, viewW, viewH, margin);
      
      if (visible) {
        visibleNatureNodes.add(n);
        if (n.el.style.display !== 'block') {
          n.el.style.display = 'block';
        }
      } else {
        if (n.el.style.display !== 'none') {
          n.el.style.display = 'none';
        }
      }
    }
    
    profiler.end('culling');
  }

  function frame(now) {
    try {
      // Track frame timing for performance monitoring
      profiler.tickFrame(now);
      profiler.start('frame');

      // FPS monitoring
      fpsMonitor.tick(now);

      if (timebar && !timebarT0) timebarT0 = now;
      if (!t0) t0 = now;

      // Calculate dt once for this frame
      let frameDt = 0;
      if (lastTimestamp != null) {
        frameDt = Math.max(0, (now - lastTimestamp) / 1000);
      }
      lastTimestamp = now;

      profiler.start('movement');
      stepMovement(now, frameDt);
      updatePlayerDom();
      guardCall(Harvesting, 'updateSwing');
      guardCall(Hands, 'update', now);
      profiler.end('movement');

      profiler.start('tiles');
      WT.updateTilesPosition();
      profiler.end('tiles');

      profiler.start('minimap');
      WT.updateMinimapPosition(playerWorldX, playerWorldY);
      profiler.end('minimap');

      // Cull off-screen entities
      cullEntities(now);

      // Update tree lifecycle (regrowth)
      profiler.start('tree-lifecycle');
      const treeChanges = treeLifecycle.update(now);
      for (const change of treeChanges) {
        console.log(`[Tree] Lifecycle update: eid=${change.eid} state=${change.state} scale=${change.scale.toFixed(2)}`);
        updateTreeVisuals(change.eid, change.scale, change.state);
      }
      profiler.end('tree-lifecycle');

      // Update tower targeting and rotations
      profiler.start('tower-targeting');
      guardCall(TowerTargeting, 'updateTowerTargeting', now, frameDt);
      guardCall(TowerTargeting, 'updateAllTowerRotations');
      profiler.end('tower-targeting');

      // Update zombies (movement and AI)
      profiler.start('zombies');
      if (ZombieSystem && frameDt > 0) {
        const player = { x: playerWorldX, y: playerWorldY };
        // Find gold stash position (first building with type 'stash')
        const stashBuilding = buildings.find(b => b.type === 'stash');
        const goldStash = stashBuilding ? { x: stashBuilding.x, y: stashBuilding.y } : null;

        // Damage callback when zombie attacks
        const onZombieDamage = (damage) => {
          playerHealth = Math.max(0, playerHealth - damage);
          console.log(`[Player] Took ${damage} damage! Health: ${playerHealth}/${playerMaxHealth}`);

          // Update health bars
          const healthPct = (playerHealth / playerMaxHealth) * 100;
          if (healthbarFill) {
            healthbarFill.style.width = `${healthPct}%`;
          }
          // Update player health bar under sprite
          const playerHealthbarFill = document.getElementById('player-healthbar-fill');
          if (playerHealthbarFill) {
            playerHealthbarFill.style.width = `${healthPct}%`;
          }

          // Check for death
          if (playerHealth <= 0) {
            console.log('[Player] ☠️ PLAYER DIED');
            // TODO: Game over logic
          }
        };

        guardCall(ZombieSystem, 'updateZombies', frameDt, player, goldStash, now, onZombieDamage);
        guardCall(ZombieSystem, 'renderZombies', worldX, worldY);
      }
      profiler.end('zombies');

      // Debug HUD
      if (debugHud) {
        const tileX = Math.floor(playerWorldX / tileSize);
        const tileY = Math.floor(playerWorldY / tileSize);
        const visible = visibleNatureNodes.size;
        const total = natureNodes.length;
        const treeStats = treeLifecycle.getStats();
        const txt = `worldX=${worldX.toFixed(1)} worldY=${worldY.toFixed(1)} | playerX=${playerWorldX.toFixed(1)} playerY=${playerWorldY.toFixed(1)}\ntile=(${tileX},${tileY}) | tileSize=${tileSize} grid=${placementGridSize}\nworldBounds=(0,0) to (${CONST.WORLD_COLS * tileSize},${CONST.WORLD_ROWS * tileSize})\nentities: ${visible}/${total} visible | colliders: ${Has.Collider ? Has.Collider.size : 0}\ntrees: ${treeStats.alive} alive | ${treeStats.harvested} harvested | ${treeStats.regrowing} regrowing | ${treeStats.border} border`;
        if (debugHud.textContent !== txt) debugHud.textContent = txt;
        if (debugHud.style.whiteSpace !== 'pre-line') debugHud.style.whiteSpace = 'pre-line';
        if (debugHud.style.display !== 'block') debugHud.style.display = 'block';
      }

      if (!timePaused) {
        guard(true, () => updateTimebar(now), 'updateTimebar');
        guard(true, () => updateWorldTOD(now), 'updateWorldTOD');
      }

      profiler.end('frame');
      requestAnimationFrame(frame);
    } catch (error) {
      console.error('[Frame] Critical error in game loop:', error);
      // Attempt to continue after error
      requestAnimationFrame(frame);
    }
  }

  // Resize
  events.on(window, 'resize', () => {
    computeTileSizeAndGrid();
    WT.buildTiles();
    WT.updateTilesPosition();
    WT.updateMinimapSize();
    UI.updateTimebarSizeAndPos();
    UI.updateResourcePanelSizeAndPos();
    UI.updateHealthbarBgSizeAndPos();
    UI.updateHealthbarSizeAndPos();
    UI.updateInventoryLayout();
    UI.updateBuildMenuLayout();
    layoutNatureNodes();
  });

  // Boot
  computeTileSizeAndGrid();
  WT.buildTiles();
  WT.updateTilesPosition();
  Camera.updateEntitiesTransform(); // Initialize entities transform at boot
  requestAnimationFrame(frame);

  console.log('[Zombs] app.js boot complete');

  // Building sell event handler
  if (entitiesEl && !entitiesEl._buildingSellHandler) {
    entitiesEl._buildingSellHandler = true;
    events.on(entitiesEl, 'building-sell', (e) => {
      const { element: el, kind } = e.detail || {};
      if (!el) return;
      
      // Find building in buildings array by element
      const buildingIndex = buildings.findIndex(b => b.el === el);
      if (buildingIndex === -1) {
        console.warn('[Sell] Building not found in buildings array');
        return;
      }
      
      const building = buildings[buildingIndex];
      const eid = building.eid;
      
      console.log(`[Sell] Removing building ${kind} (eid=${eid})`);
      
      // Clean up ECS data
      if (eid) {
        Has.Position.delete(eid);
        PositionX.delete(eid);
        PositionY.delete(eid);
        Has.Sprite.delete(eid);
        SpriteEl.delete(eid);
        SpriteType.delete(eid);
        Has.Type.delete(eid);
        TypeKind.delete(eid);
        Has.Collider.delete(eid);
        ColliderCoreR.delete(eid);
        Has.Tower.delete(eid);

        // Clean up tower targeting data
        guardCall(TowerTargeting, 'unregisterTower', eid);
        
        // Remove from entity grid
        if (entityGrid) {
          try {
            entityGrid.removeEntity(eid);
          } catch (e) {
            console.warn('[Sell] Failed to remove from entity grid:', e);
          }
        }
        
        // Rebuild collision hash to remove this entity
        if (collisionHash) {
          rebuildCollisionHash();
          console.log('[Sell] Rebuilt collision hash');
        }
      }
      
      // Remove from buildings array
      buildings.splice(buildingIndex, 1);
      
      // Remove DOM element
      try { el.remove(); } catch {}
      
      console.log(`[Sell] ✓ Building removed. Remaining buildings: ${buildings.length}`);
    });
  }

  // Mouse events for harvesting (pickaxe swinging)
  if (gameMap && !gameMap._harvestMouse) {
    gameMap._harvestMouse = true;
    events.on(gameMap, 'mousedown', (e) => {
      if (!gameStarted) return;
      if (e.button !== 0) return; // Only left mouse button
      // Get current facing angle from hands
      const facingDeg = Hands?.getFacingAngleDeg ? Hands.getFacingAngleDeg() : -90;
      guardCall(Harvesting, 'onMouseDown', facingDeg);
      e.preventDefault();
    });
    events.on(gameMap, 'mouseup', (e) => {
      if (!gameStarted) return;
      if (e.button === 0) guardCall(Harvesting, 'onMouseUp');
    });
  }
  // Fallback: capture mouseup anywhere
  if (!window._harvestMouseUp) {
    window._harvestMouseUp = true;
    events.on(window, 'mouseup', (e) => {
      if (!gameStarted) return;
      if (e.button === 0) guardCall(Harvesting, 'onMouseUp');
    });
  }

  // Input hotkeys: Q to toggle mode, 1..9 to select build slots
  function recomputeInputDir() {
    const xi = (keys.d ? 1 : 0) + (keys.a ? -1 : 0);
    const yi = (keys.s ? 1 : 0) + (keys.w ? -1 : 0);
    inputDir.x = xi; inputDir.y = yi;
  }

  events.on(window, 'keydown', (e) => {
    // Don't process input if game hasn't started (landing screen is active)
    if (!gameStarted) return;

    const key = (e.key || '').toLowerCase();
    if (key === 'w' || key === 'a' || key === 's' || key === 'd') {
      const hadNone = !(keys.w || keys.a || keys.s || keys.d);
      if (key === 'w') keys.w = true;
      if (key === 'a') keys.a = true;
      if (key === 's') keys.s = true;
      if (key === 'd') keys.d = true;
      recomputeInputDir();
      if (!hadNone) { glideActive = false; }
      e.preventDefault(); // Prevent browser scroll/default behavior
      return;
    }
    if (key === 'q') {
      const next = (mode === 'build') ? 'combat' : 'build';
      guardCall(UI, 'applyMode', next);
      if (next !== 'build') { guardCall(BuildCtrl, 'cancel'); }
      guardCall(UI, 'updateBuildMenuGating');
      // Resync hands immediately; if entering combat, reapply current slot's hands asset
      guardCall(Hands, 'snap');
      if (next === 'combat') { guardCall(HandInv, 'selectSlot', selectedInvIndex); }
      e.preventDefault();
      return;
    }
    if (key === 'f') {
      // Toggle FPS monitor display
      const metrics = fpsMonitor.getMetrics();
      if (metrics.fps > 0) {
        // Display is currently visible, hide it
        const fpsEl = document.getElementById('fps-monitor');
        if (fpsEl && fpsEl.style.display !== 'none') {
          fpsMonitor.hide();
          console.log('[FPS] Monitor hidden');
        } else {
          fpsMonitor.show();
          console.log('[FPS] Monitor shown');
        }
      }
      e.preventDefault();
      return;
    }
    if (key === 'p') {
      // Toggle performance profiler
      if (profiler.enabled) {
        profiler.report();
        profiler.disable();
        console.log('[Profiler] Disabled');
      } else {
        profiler.enable();
        profiler.reset();
        console.log('[Profiler] Enabled - press P again to see report');
      }
      e.preventDefault();
      return;
    }
    if (key === '[' || key === ']') {
      // Grid calibration hotkeys for placement grid size
      const step = e.shiftKey ? 5 : 2;
      const delta = (key === ']') ? step : -step;
      const prev = placementGridSize | 0;
      placementGridSize = Math.max(16, Math.min(128, prev + delta));
      if (BuildCtrl && typeof BuildCtrl.refreshGhostLayout === 'function') guardCall(BuildCtrl, 'refreshGhostLayout');
      showGridIndicator();
      e.preventDefault();
      return;
    }
    if (/^[1-9]$/.test(key)) {
      if (mode !== 'build') return;
      const n = parseInt(key, 10);
      // Map to first 9 build slots excluding harvester and stash
      const all = Array.from(buildMenu.querySelectorAll('.build-slot'));
      const filtered = all.filter(el => !el.classList.contains('harvester') && !el.classList.contains('stash'));
      const idx = Math.max(0, Math.min(filtered.length - 1, n - 1));
      const slot = filtered[idx];
      if (!slot) return;
      // Determine kind from class list
      const kinds = ['wall','door','slowtrap','crafting','arrow','cannon','melee','bomb','mage','goldmine','harvester','stash'];
      let kind = '';
      for (const k of kinds) { if (slot.classList.contains(k)) { kind = k; break; } }
      if (!kind) return;
      // Gating
      if (!stashPlaced && kind !== 'stash') { console.warn('Place your Gold Stash first'); return; }
      // Highlight and begin placement
      all.forEach(el => el.classList.remove('selected'));
      slot.classList.add('selected');
      guardCall(BuildCtrl, 'beginPlacement', kind);
      e.preventDefault();
    }
    // Combat mode inventory hotkeys 1..7 to select inventory slot
    if (/^[1-7]$/.test(key)) {
      if (mode !== 'combat') return;
      const n = parseInt(key, 10) - 1; // 0..6
      guardCall(HandInv, 'selectSlot', n);
      selectedInvIndex = Math.max(0, Math.min(6, n));
      e.preventDefault();
    }
  });
  // Admin buttons
  if (btnPauseTime && !btnPauseTime._wired) {
    btnPauseTime._wired = true;
    events.on(btnPauseTime, 'click', () => { timePaused = !timePaused; btnPauseTime.classList.toggle('active', timePaused); });
  }
  if (btnGive999 && !btnGive999._wired) {
    btnGive999._wired = true;
    events.on(btnGive999, 'click', () => {
      resources.wood = 999; resources.stone = 999; resources.gold = 999; resources.tokens = 999;
      RU_updateResourceUI({ valWood, valStone, valGold, valTokens, valWave }, resources, waveLevel);
    });
  }
  function spawnNatureNodeAt(kind, wx, wy) {
    const el = document.createElement('div');
    el.className = `entity nature ${kind}`;
    el.style.position = 'absolute';
    el.style.backgroundRepeat = 'no-repeat';
    el.style.backgroundSize = '100% 100%';
    el.style.pointerEvents = 'none';
    el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
    el.style.willChange = 'transform';
    if (kind === 'tree') {
      el.style.backgroundImage = "url('assets/map/nature/entities-tree.svg')";
    } else {
      el.style.backgroundImage = "url('assets/map/nature/entities-stone.svg')";
    }
    const node = { type: kind, x: Math.round(wx), y: Math.round(wy), el };
    node.eid = ecsCreateNatureNode(kind, node.x, node.y, el);
    natureNodes.push(node);
    if (entitiesEl) entitiesEl.appendChild(el);
    layoutNatureNodes();
  }
  if (btnPlaceTree && !btnPlaceTree._wired) {
    btnPlaceTree._wired = true;
    events.on(btnPlaceTree, 'click', () => {
      const sizeTiles = 4; // tree 4x4
      const wx = playerWorldX;
      const wy = playerWorldY;
      spawnNatureNodeAt('tree', wx, wy);
    });
  }
  if (btnPlaceStone && !btnPlaceStone._wired) {
    btnPlaceStone._wired = true;
    events.on(btnPlaceStone, 'click', () => {
      const wx = playerWorldX;
      const wy = playerWorldY;
      spawnNatureNodeAt('stone', wx, wy);
    });
  }
  if (btnClearSaves && !btnClearSaves._wired) {
    btnClearSaves._wired = true;
    events.on(btnClearSaves, 'click', () => {
      if (!confirm('⚠️ Are you sure you want to delete ALL saved games?\n\nThis action CANNOT be undone!')) {
        return;
      }
      try {
        // Clear all saves from localStorage
        const SAVE_LIST_KEY = 'zc_save_list';
        const SAVE_KEY_PREFIX = 'zc_save_';
        const saveList = JSON.parse(localStorage.getItem(SAVE_LIST_KEY) || '[]');
        let cleared = 0;
        
        for (const name of saveList) {
          localStorage.removeItem(`${SAVE_KEY_PREFIX}${name}`);
          cleared++;
        }
        localStorage.removeItem(SAVE_LIST_KEY);
        
        console.log(`[Admin] ✅ Cleared ${cleared} saved game(s)`);
        alert(`✅ Successfully cleared ${cleared} saved game(s)!`);
        
        // Refresh save dropdown if available
        if (selectSave) {
          guard(() => SaveSys.populateSaveSelect(selectSave), 'save:populate');
        }
      } catch (e) {
        console.error('[Admin] Failed to clear saves:', e);
        alert(`❌ Error clearing saves: ${e.message}`);
      }
    });
  }

  // Zombie Placement System
  let zombieSpawnMode = null; // null, 'base', or 'stash'
  let zombieGhost = null;

  function createZombieGhost(zombieClass) {
    const ghost = document.createElement('div');
    ghost.className = 'zombie-ghost';
    ghost.style.position = 'absolute';
    ghost.style.width = '80px';
    ghost.style.height = '80px';
    ghost.style.pointerEvents = 'none';
    ghost.style.zIndex = '99'; // Above everything
    ghost.style.opacity = '0.7';
    ghost.style.border = '3px solid ' + (zombieClass === 'base' ? '#ffff00' : '#00ffff'); // Yellow for base, cyan for stash
    ghost.style.borderRadius = '50%';
    ghost.style.backgroundColor = 'rgba(0, 0, 0, 0.3)';
    ghost.style.backgroundImage = `url('EXAMPLE%20CODE/zombies/zombie-green-t0-base.svg')`;
    ghost.style.backgroundSize = '60px 60px';
    ghost.style.backgroundRepeat = 'no-repeat';
    ghost.style.backgroundPosition = 'center';
    ghost.style.display = 'none';
    ghost.style.boxShadow = '0 0 20px ' + (zombieClass === 'base' ? '#ffff00' : '#00ffff');
    
    // Add label
    const label = document.createElement('div');
    label.textContent = zombieClass === 'base' ? 'BASE ZOMBIE' : 'STASH ZOMBIE';
    label.style.position = 'absolute';
    label.style.bottom = '-20px';
    label.style.left = '50%';
    label.style.transform = 'translateX(-50%)';
    label.style.fontSize = '10px';
    label.style.color = '#fff';
    label.style.textShadow = '0 0 4px #000';
    label.style.whiteSpace = 'nowrap';
    ghost.appendChild(label);
    
    gameMap.appendChild(ghost);
    return ghost;
  }

  function startZombieSpawnMode(zombieClass) {
    // Exit any existing spawn mode
    if (zombieSpawnMode) {
      endZombieSpawnMode();
    }
    
    zombieSpawnMode = zombieClass;
    zombieGhost = createZombieGhost(zombieClass);
    
    // Activate button
    if (zombieClass === 'base' && btnSpawnBaseZombie) {
      btnSpawnBaseZombie.classList.add('active');
    } else if (zombieClass === 'stash' && btnSpawnStashZombie) {
      btnSpawnStashZombie.classList.add('active');
    }
    
    console.log(`[Zombie] Spawn mode activated: ${zombieClass}`);
  }

  function endZombieSpawnMode() {
    if (zombieGhost) {
      zombieGhost.remove();
      zombieGhost = null;
    }
    
    // Deactivate buttons
    if (btnSpawnBaseZombie) btnSpawnBaseZombie.classList.remove('active');
    if (btnSpawnStashZombie) btnSpawnStashZombie.classList.remove('active');
    
    if (zombieSpawnMode) {
      console.log(`[Zombie] Spawn mode deactivated: ${zombieSpawnMode}`);
    }
    zombieSpawnMode = null;
  }

  function updateZombieGhost(e) {
    if (!zombieSpawnMode || !zombieGhost) return;
    
    const rect = gameMap.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    zombieGhost.style.left = `${mouseX - 40}px`;
    zombieGhost.style.top = `${mouseY - 40}px`;
    zombieGhost.style.display = 'block';
  }

  function spawnZombieAtMouse(e) {
    if (!zombieSpawnMode || !ZombieSystem) return;
    
    const rect = gameMap.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    // Convert screen to world coordinates
    const worldSpawnX = worldX + mouseX;
    const worldSpawnY = worldY + mouseY;
    
    // Spawn zombie
    const eid = ZombieSystem.spawnZombie(worldSpawnX, worldSpawnY, zombieSpawnMode);
    console.log(`[Zombie] Spawned ${zombieSpawnMode} zombie at world (${worldSpawnX.toFixed(0)}, ${worldSpawnY.toFixed(0)}) - eid=${eid}`);
    
    // Rebuild collision hash to include the new zombie
    rebuildCollisionHash();
    console.log('[Zombie] Rebuilt collision hash');
    
    // End spawn mode
    endZombieSpawnMode();
  }

  // Wire up zombie spawn buttons
  if (btnSpawnBaseZombie) {
    btnSpawnBaseZombie.addEventListener('click', () => {
      if (zombieSpawnMode === 'base') {
        endZombieSpawnMode();
      } else {
        startZombieSpawnMode('base');
      }
    });
  }

  if (btnSpawnStashZombie) {
    btnSpawnStashZombie.addEventListener('click', () => {
      if (zombieSpawnMode === 'stash') {
        endZombieSpawnMode();
      } else {
        startZombieSpawnMode('stash');
      }
    });
  }

  // Mouse events for zombie spawning
  if (gameMap) {
    gameMap.addEventListener('mousemove', (e) => {
      if (zombieSpawnMode) {
        updateZombieGhost(e);
        e.preventDefault();
      }
    });

    gameMap.addEventListener('mousedown', (e) => {
      if (zombieSpawnMode && e.button === 0) {
        spawnZombieAtMouse(e);
        e.preventDefault();
        e.stopPropagation();
      } else if (zombieSpawnMode && e.button === 2) {
        // Right click to cancel
        endZombieSpawnMode();
        e.preventDefault();
        e.stopPropagation();
      }
    });
  }
});
