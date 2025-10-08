// Modular app entrypoint that runs the game without game.js
// Bootstraps core systems, build controller, minimal tiles, and timebar

import { getGridSizeForType } from './modules/grid-sizes.js';
import { getBuildAssetsForKind, BUILD_COSTS } from './modules/build-assets.js';
import { evaluateFootprintAt as BP_evaluateFootprintAt, adjustSnapToNeighbors as BP_adjustSnapToNeighbors } from './modules/build-placement.js';
import { Has, PositionX, PositionY, ColliderCoreR, TypeKind, ecsCreateEntity, SpriteEl, SpriteType, EntityGrid, HarvestableHits, HarvestableYieldKind, HarvestableYieldPerHit, TowerHeadEl, TowerTargetEid, TowerTargetX, TowerTargetY } from './modules/ecs.js';
import { initBuildController } from './modules/build-controller.js';
import { initBuildingLimits } from './modules/building-limits.js';
import { initLanding } from './modules/landing.js';
import { createResourceUIManager } from './modules/resource-ui-manager.js';
import { initWorldTiles } from './modules/world-tiles.js';
import { initUILayout } from './modules/ui-layout.js';
import { initHands } from './modules/hands.js';
import { initHandheldInventory } from './modules/handheld-inventory.js';
import { initAdminTools } from './modules/admin-tools.js';
import { initHarvesting } from './modules/harvesting.js';
import { initArrowProjectile } from './modules/arrow-projectile.js';
import { initBombProjectile } from './modules/bomb-projectile.js';
import { initCombat } from './modules/combat.js';
import { initWeaponArcIndicator } from './modules/weapon-arc-indicator.js';
import { initDeathRespawnSystem } from './modules/death-respawn-system.js';
import { initTowerTargeting } from './modules/tower-targeting-v2.js';
import { initTowerCombat } from './modules/tower-combat-v2.js';
import { initTowerRangeIndicator } from './modules/tower-range-indicator-v2.js';
import { initBuildingHealth } from './modules/building-health.js';
import { initBuildingUpgrade } from './modules/building-upgrade.js';
import { initResourceGeneration } from './modules/resource-generation.js';
import { BuildingTier, BuildingYaw, BuildingHealth, BuildingMaxHealth } from './modules/ecs.js';
import { getBuildingAssetPath, getBuildingTierStats } from './modules/buildings/index.js';
import { initZombieSystem, ZombieHealth, ZombieVelocityX, ZombieVelocityY } from './modules/zombie-system.js';
import { initDayNightSystem } from './modules/day-night-system.js';
import { initWaveSystem } from './modules/wave-system-v2.js';
import { composeGoldmine, composeMage, composeBomb, composeArrow, composeCannon, composeMelee, setWallElAsset, setEntityElAssetForKind } from './modules/dom-sprites.js';
import { updateTimebar as TB_updateTimebar, updateWorldTOD as TB_updateWorldTOD, getCycleState } from './modules/timebar.js';
import { initSaveSystem } from './modules/save-system.js';
import logger, { LogLevel, createLogger, DEV as LOGGER_DEV, guardCall, guard, debug, warn, error } from './modules/logger-enhanced.js';
import gameState, { createGameState } from './modules/game-state.js';
import * as CONST from './modules/constants.js';
import { createCameraController } from './modules/camera.js';
import { createEventManager } from './modules/event-manager.js';
import { createFPSMonitor } from './modules/fps-monitor.js';
import { isInViewport, SpatialHash, createPerformanceSystem } from './modules/performance-system.js';
import { TreeLifecycleManager, TreeState } from './modules/tree-lifecycle.js';
import { createAimDebugOverlay } from './modules/aim-debug-overlay.js';
import eventBus, { GameEvents } from './modules/event-bus.js';
import ecsManager, { query, iterate, invalidateECSCaches } from './modules/ecs-enhanced.js';
import { createCanvasTooltipSystem } from './modules/canvas-tooltip-system.js';

// Global error handlers to prevent crashes
window.addEventListener('error', (event) => {
  error('[Global] Uncaught error:', event.error);
  event.preventDefault(); // Prevent default browser error handling
  return true; // Continue execution
});

window.addEventListener('unhandledrejection', (event) => {
  error('[Global] Unhandled promise rejection:', event.reason);
  event.preventDefault(); // Prevent default browser error handling
});

window.addEventListener('DOMContentLoaded', () => {
  debug('[App] Booting (no game.js)');
  
  // Asset loading screen management
  const loadingScreen = document.getElementById('loading-screen');
  const loadingProgress = document.getElementById('loading-progress');
  const loadingText = document.getElementById('loading-text');
  const loadingPercent = document.getElementById('loading-percent');
  
  let progress = 0;
  const loadingSteps = [
    { percent: 20, text: 'Loading core systems...' },
    { percent: 40, text: 'Initializing world...' },
    { percent: 60, text: 'Loading sprites...' },
    { percent: 80, text: 'Preparing game...' },
    { percent: 100, text: 'Ready!' }
  ];
  
  let currentStep = 0;
  const loadingInterval = setInterval(() => {
    if (currentStep < loadingSteps.length) {
      const step = loadingSteps[currentStep];
      progress = step.percent;
      if (loadingProgress) loadingProgress.style.width = `${progress}%`;
      if (loadingPercent) loadingPercent.textContent = `${progress}%`;
      if (loadingText) loadingText.textContent = step.text;
      currentStep++;
    } else {
      clearInterval(loadingInterval);
      // Fade out loading screen
      if (loadingScreen) {
        loadingScreen.style.transition = 'opacity 0.5s ease';
        loadingScreen.style.opacity = '0';
        setTimeout(() => {
          if (loadingScreen) loadingScreen.style.display = 'none';
        }, 500);
      }
    }
  }, 400); // Each step takes 400ms (total 2 seconds)
  
  const gameMap = document.querySelector('.game-map');
  const tilesEl = document.getElementById('tiles');
  const entitiesEl = document.getElementById('entities') || (() => { const d = document.createElement('div'); d.id = 'entities'; d.style.position = 'absolute'; d.style.inset = '0'; d.style.zIndex = '5'; gameMap.appendChild(d); return d; })();
  
  // Create canvas overlay for tooltips, range indicators, etc.
  const tooltipCanvas = document.createElement('canvas');
  tooltipCanvas.id = 'tooltip-canvas';
  tooltipCanvas.style.position = 'absolute';
  tooltipCanvas.style.top = '0';
  tooltipCanvas.style.left = '0';
  tooltipCanvas.style.width = '100%';
  tooltipCanvas.style.height = '100%';
  tooltipCanvas.style.pointerEvents = 'none'; // Let clicks pass through to buildings
  tooltipCanvas.style.zIndex = '15'; // Above entities (5) but below UI
  gameMap.appendChild(tooltipCanvas);
  
  const tooltipCtx = tooltipCanvas.getContext('2d');
  
  // Resize canvas to match viewport
  function resizeTooltipCanvas() {
    const rect = gameMap.getBoundingClientRect();
    tooltipCanvas.width = rect.width;
    tooltipCanvas.height = rect.height;
  }
  resizeTooltipCanvas();
  window.addEventListener('resize', resizeTooltipCanvas);
  
  // Mouse handlers for tooltip canvas
  tooltipCanvas.addEventListener('mousemove', (e) => {
    const rect = tooltipCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    if (CanvasTooltipSystem.isVisible()) {
      // Update mouse position for hover effects
      CanvasTooltipSystem.updateMouse(x, y);
      
      // Change cursor to pointer when hovering a button
      tooltipCanvas.style.cursor = CanvasTooltipSystem.hoveredButton ? 'pointer' : 'default';
    } else {
      tooltipCanvas.style.cursor = 'default';
    }
  });
  
  tooltipCanvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return; // Only left click
    if (!CanvasTooltipSystem.isVisible()) return; // No tooltip, let click pass through
    
    const rect = tooltipCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const result = CanvasTooltipSystem.handleClick(x, y);
    
    if (result) {
      // Clicked on tooltip area
      e.stopPropagation();
      e.preventDefault();
      
      if (result.action && result.action !== 'inside-tooltip') {
        // Button clicked - execute action
        handleTooltipAction(result.action, result.kind, result.eid);
      }
      // If inside-tooltip, do nothing (keep tooltip open)
    } else {
      // Clicked outside tooltip bounds
      // Check what's underneath the canvas AND tiles
      tooltipCanvas.style.pointerEvents = 'none';
      tilesEl.style.pointerEvents = 'none'; // Also disable tiles to see buildings
      const elementBelow = document.elementFromPoint(e.clientX, e.clientY);
      tooltipCanvas.style.pointerEvents = 'auto';
      tilesEl.style.pointerEvents = 'auto';
      
      const clickedBuilding = elementBelow?.closest('.entity.build');
      
      if (clickedBuilding) {
        // Find building data from buildings array by matching element
        const buildingData = buildings.find(b => b.el === clickedBuilding);
        
        if (buildingData) {
          const { eid, type: kind, x, y } = buildingData;
          
          // Directly show the new building's tooltip
          CanvasTooltipSystem.show(x, y, kind, eid);
          debug('[Tooltip] Switched to', kind, 'eid:', eid);
        } else {
          // Building not found in array, close tooltip
          CanvasTooltipSystem.hide();
        }
      } else {
        // Clicked empty space - close tooltip
        CanvasTooltipSystem.hide();
      }
    }
  });
  
  // NOTE: Removed redundant gameMap click handler that was closing tooltips after switching
  // All tooltip logic is now handled by the tooltip canvas click handler above
  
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
  const btnExportNature = document.getElementById('btn-export-nature');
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
  debug('[App] Event manager initialized');
  
  // Initialize FPS monitor (hidden by default, toggle with F key)
  const fpsMonitor = createFPSMonitor({
    sampleSize: 60,
    updateInterval: 500,
    lowFpsThreshold: 30,
    showWarnings: false,
    displayPosition: 'top-left',
  });
  debug('[App] FPS monitor initialized (press F to toggle)');
  
  // Initialize unified performance system (toggle with P key)
  const perfSystem = createPerformanceSystem({
    budgetWarnings: false, // Disabled to reduce GC pressure
    autoReport: false
  });
  debug('[App] Performance system initialized (unified, press P to toggle)');
  
  // Spatial hash for collision optimization (initialized after tileSize is set)
  let collisionHash = null;
  
  // Tree lifecycle manager for regrowth
  const treeLifecycle = new TreeLifecycleManager();
  
  // Initialize centralized game state
  gameState.set('playerWorldX', 10 * CONST.TILE_SIZE);
  gameState.set('playerWorldY', CONST.WORLD_ROWS * CONST.TILE_SIZE - 10 * CONST.TILE_SIZE);
  gameState.set('tileSize', CONST.TILE_SIZE);
  gameState.set('placementGridSize', CONST.DEFAULT_GRID_SIZE);
  debug('[App] Game state initialized');

  // Convenience accessors (will migrate to gameState.get() over time)
  let worldX = 0, worldY = 0;
  let playerWorldX = gameState.get('playerWorldX');
  let playerWorldY = gameState.get('playerWorldY');

  // Dev flag + logger
  try { window.__DEV__ = LOGGER_DEV; } catch (e) { warn('[Init] Failed to set __DEV__:', e); }
  // Grid calibration indicator (created lazily)
  let gridIndicatorEl = null;
  function showGridIndicator() {
    try {
      if (!gridIndicatorEl) {
        gridIndicatorEl = document.createElement('div');
        gridIndicatorEl.id = 'grid-indicator';
        document.body.appendChild(gridIndicatorEl);
      }

  function onStoneHarvested(eid) {
    const index = natureNodes.findIndex(n => n.eid === eid);
    if (index === -1) return;
    const node = natureNodes[index];
    debug(`[Stone] Removing harvested stone eid=${eid} at (${node.x}, ${node.y})`);

    // Remove DOM element if still attached
    try {
      if (node.el && node.el.parentElement) node.el.parentElement.removeChild(node.el);
    } catch (err) {
      warn('[Stone] Failed to remove stone element:', err);
    }

    // Remove from nature node collections
    natureNodes.splice(index, 1);
    if (visibleNatureNodes) visibleNatureNodes.delete(node);

    // Clean up spatial data
    try { removeCollider(eid); } catch (err) { warn('[Stone] removeCollider error:', err); }
    if (entityGrid) {
      try { entityGrid.removeEntity(eid); } catch (err) { warn('[Stone] removeEntity error:', err); }
    }
  }
      gridIndicatorEl.textContent = `Grid: ${placementGridSize}px`;
      gridIndicatorEl.style.opacity = '1';
      clearTimeout(gridIndicatorEl._t);
      gridIndicatorEl._t = setTimeout(() => { try { gridIndicatorEl.style.opacity = '0'; } catch (e) { warn('[GridIndicator]', e); } }, 900);
    } catch (e) { warn('[Init] Context menu setup:', e); }
  }
  // Disable browser context menu within the game map area (using event manager)
  try {
    if (gameMap && !gameMap._ctxMenuBlocked) {
      gameMap._ctxMenuBlocked = true;
      events.on(gameMap, 'contextmenu', (e) => { e.preventDefault(); });
    }
  } catch (e) { warn('[Init] Context menu setup:', e); }
  // Fallback: capture phase blocker if event originates inside .game-map
  try {
    if (!window._globalCtxMenuBlocked) {
      window._globalCtxMenuBlocked = true;
      events.on(document, 'contextmenu', (e) => {
        try {
          if (gameMap && gameMap.contains(e.target)) {
            e.preventDefault();
          }
        } catch (e) { warn('[Init] Context menu setup:', e); }
      }, { capture: true });
    }
  } catch (e) { warn('[Init] Context menu setup:', e); }
  // Hide debug overlays (purple crosshair and bounds box)
  try { if (crosshair) crosshair.style.display = 'none'; } catch (e) { warn('[Init] Crosshair hide:', e); }
  try { if (debugBounds) debugBounds.style.display = 'none'; } catch (e) { warn('[Init] DebugBounds hide:', e); }
  // Resources UI
  const valWood = document.getElementById('val-wood');
  const valStone = document.getElementById('val-stone');
  const valGold = document.getElementById('val-gold');
  const valTokens = document.getElementById('val-tokens');
  const valWave = document.getElementById('val-wave');
  const valDays = document.getElementById('val-days');
  
  // Initialize Resource UI Manager (event-driven, replaces per-frame updates)
  const resourceUIManager = createResourceUIManager({ eventBus });
  resourceUIManager.init({
    valWood,
    valStone,
    valGold,
    valTokens,
    valWave,
    valDays,
    container: document.getElementById('resource-panel')
  });
  resourceUIManager.subscribeToEvents(eventBus);
  debug('[App] Resource UI Manager initialized (event-driven)');

  // World/grid config (using constants)
  let tileSize = gameState.get('tileSize');
  // Placement grid size (can be calibrated independently of world tile size)
  let placementGridSize = gameState.get('placementGridSize');
  let viewportCols = CONST.TARGET_COLS + CONST.VIEWPORT_BUFFER * 2;
  let viewportRows = CONST.TARGET_ROWS + CONST.VIEWPORT_BUFFER * 2;
  let tiles = [];

  // Aim debug overlay
  const aimDebugOverlay = createAimDebugOverlay({
    parent: gameMap,
    getWorldOffset: () => ({ worldX, worldY }),
    getPixelRatio: () => (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1),
  });

  let AdminRef = null;

  // Game state (now managed by gameState)
  let gameStarted = false; // Will migrate to gameState.get('gameStarted')
  let mode = gameState.get('mode'); // 'combat' | 'build'
  const resources = { 
    get wood() { return gameState.get('wood'); },
    set wood(v) { gameState.set('wood', v); },
    get stone() { return gameState.get('stone'); },
    set stone(v) { gameState.set('stone', v); },
    get gold() { return gameState.get('gold'); },
    set gold(v) { gameState.set('gold', v); },
    get tokens() { return gameState.get('tokens'); },
    set tokens(v) { gameState.set('tokens', v); }
  };
  let waveLevel = gameState.get('waveLevel');
  let stashPlaced = gameState.get('stashPlaced');
  let playerHealth = gameState.get('playerHealth');
  const playerMaxHealth = gameState.get('playerMaxHealth');
  let playerLastDamageTime = gameState.get('playerLastDamageTime');
  const PLAYER_REGEN_RATE = 2; // HP per second
  const PLAYER_REGEN_DELAY = 5000; // 5 seconds after taking damage
  const buildings = [];
  
  // Cached stash building reference (performance optimization)
  let cachedStashBuilding = null;
  function getStashBuilding() {
    // Return cached if still valid
    if (cachedStashBuilding && buildings.includes(cachedStashBuilding)) {
      return cachedStashBuilding;
    }
    // Find and cache
    cachedStashBuilding = buildings.find(b => b.type === 'stash') || null;
    return cachedStashBuilding;
  }
  // Invalidate cache when stash is placed or destroyed
  function invalidateStashCache() {
    cachedStashBuilding = null;
  }
  // Nature nodes (trees and stones)
  const natureNodes = []; // {type:'tree'|'stone', x:number, y:number, el:HTMLElement, eid:number, coreR:number}
  // Inventory state (slots, slot 0 = pickaxe)
  let selectedInvIndex = gameState.get('selectedInvIndex');
  let timePaused = gameState.get('timePaused');
  let currentSaveName = gameState.get('currentSaveName');
  let savedTodElapsedMs = gameState.get('savedTodElapsedMs');
  let timebarT0 = gameState.get('timebarT0');
  let t0 = gameState.get('t0');
  let dayLabelCache = '1';
  let movementFrozenUntil = 0; // Timestamp when movement becomes allowed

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
    
    // Invalidate query caches after creating entity with components
    invalidateECSCaches();
    
    return eid;
  }

  function layoutNatureNodes() {
    const treeSizePx = Math.max(8, Math.round(tileSize * 4));
    const stoneSizePx = Math.max(8, Math.round(tileSize * 3));
    ensureEntityGrid();
    
    // Batch DOM updates to minimize reflows
    const updates = [];
    
    for (const n of natureNodes) {
      // OOB trees keep their original size (6x), regular trees use standard size (4x for layout, but stored size takes precedence)
      const size = n.size || ((n.type === 'tree') ? treeSizePx : stoneSizePx);
      const coreFactor = (n.type === 'tree') ? CONST.TREE_CORE_FACTOR : CONST.STONE_CORE_FACTOR;
      // OOB trees have custom collision radius set at spawn time
      const coreR = n.isOOB && n.type === 'tree' 
        ? (ColliderCoreR.get(n.eid) || tileSize * 2.5)
        : Math.round(size * coreFactor * CONST.CORE_PHYSICAL_SCALE);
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
    
    // Populate Grid 17 borders with OOB trees
    spawnGrid17BorderTrees(GRID_BUFFER, gridCellW, grid17Top, grid17Bottom, worldW, worldH);
  }
  
  function spawnGrid17BorderTrees(buffer, rightBorderX, topBorderY, bottomY, worldW, worldH) {
    const treesSpawned = [];
    const MIN_TREE_SPACING = tileSize * 3.2; // 3.2 tiles between trees (+25% density, still walkable)
    const CLUSTER_SIZE = 2 + Math.floor(Math.random() * 3); // 2-4 trees per cluster
    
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
  
  // Grid 17 Exclusion Zone Zombie Spawner
  // Constants
  const GRID17_ZOMBIE_COUNT = 5;
  const GRID17_ZOMBIE_TIER = 9; // T9 (max tier)
  const GRID17_SPAWN_DISTANCE = tileSize * 25; // 25 tiles for first spawn
  const GRID17_RESPAWN_DISTANCE = tileSize * 10; // 10 tiles for respawn (closer!)
  const GRID17_RESPAWN_DELAY = 3000; // 3 second delay before respawn check
  const GRID17_ZOMBIE_SPREAD = 400; // Spread distance around player position
  const GRID17_BUFFER = tileSize * 15; // 15 tiles buffer zone
  const GRID17_TOP_BORDER_Y = 28700; // Custom top border Y position
  
  // State
  let grid17ZombieEids = new Set(); // Track spawned zombie entity IDs (using Set for O(1) operations)
  let grid17LastSpawnTime = 0;
  let grid17AllDefeated = false; // Cache defeated state to avoid polling
  
  function checkGrid17ExclusionZone() {
    if (!gameStarted) return;
    
    // Grid 17 exclusion zone parameters (must match spawnNatureNodes)
    const worldW = CONST.WORLD_COLS * tileSize;
    const worldH = CONST.WORLD_ROWS * tileSize;
    const GRID_BUFFER = tileSize * 15; // 15 tiles buffer
    const minimapCols = 4;
    const gridCellW = worldW / minimapCols;
    const grid17Top = 28700;
    const grid17Bottom = worldH;
    const rightBorderX = gridCellW;
    
    // Check if player is in exclusion zone
    const distToRightBorder = Math.abs(playerWorldX - rightBorderX);
    const distToTopBorder = Math.abs(playerWorldY - grid17Top);
    
    const inRightBorderZone = distToRightBorder <= GRID_BUFFER && 
                               playerWorldY >= grid17Top - GRID_BUFFER && 
                               playerWorldY <= grid17Bottom;
    
    const inTopBorderZone = distToTopBorder <= GRID_BUFFER && 
                            playerWorldX >= 0 && 
                            playerWorldX <= gridCellW + GRID_BUFFER;
    
    // Check respawn conditions
    const now = Date.now();
    const canRespawn = now - grid17LastSpawnTime > GRID17_RESPAWN_DELAY;
    
    // Respawn logic (using cached defeated state instead of polling)
    const shouldSpawn = (inRightBorderZone || inTopBorderZone) && 
                        (grid17ZombieEids.size === 0 || (grid17AllDefeated && canRespawn));
    
    if (shouldSpawn) {
      
      // Determine spawn distance: 25 tiles for first spawn, 10 tiles for respawn
      const isRespawn = grid17ZombieEids.size > 0;
      const spawnDist = isRespawn ? GRID17_RESPAWN_DISTANCE : GRID17_SPAWN_DISTANCE;
      
      // Spawn zombies in front of the border the player crossed (on player's side)
      let spawnPositions = [];
      
      if (inRightBorderZone) {
        // Player crossed RIGHT border from the LEFT, spawn zombies to the LEFT of border
        if (LOGGER_DEV) debug(`[Grid17] Player ${isRespawn ? 'still in' : 'entered'} RIGHT border zone at (${Math.round(playerWorldX)}, ${Math.round(playerWorldY)})`);
        const spawnX = rightBorderX - spawnDist; // 25 tiles (first) or 10 tiles (respawn)
        const spawnYMin = Math.max(grid17Top, playerWorldY - GRID17_ZOMBIE_SPREAD);
        const spawnYMax = Math.min(grid17Bottom, playerWorldY + GRID17_ZOMBIE_SPREAD);
        
        for (let i = 0; i < GRID17_ZOMBIE_COUNT; i++) {
          const spawnY = spawnYMin + (i / (GRID17_ZOMBIE_COUNT - 1)) * (spawnYMax - spawnYMin);
          spawnPositions.push({ x: spawnX, y: spawnY });
        }
      } else if (inTopBorderZone) {
        // Player crossed TOP border from ABOVE, spawn zombies ABOVE the border
        if (LOGGER_DEV) debug(`[Grid17] Player ${isRespawn ? 'still in' : 'entered'} TOP border zone at (${Math.round(playerWorldX)}, ${Math.round(playerWorldY)})`);
        const spawnY = grid17Top - spawnDist; // 25 tiles (first) or 10 tiles (respawn)
        const spawnXMin = Math.max(0, playerWorldX - GRID17_ZOMBIE_SPREAD);
        const spawnXMax = Math.min(gridCellW, playerWorldX + GRID17_ZOMBIE_SPREAD);
        
        for (let i = 0; i < GRID17_ZOMBIE_COUNT; i++) {
          const spawnX = spawnXMin + (i / (GRID17_ZOMBIE_COUNT - 1)) * (spawnXMax - spawnXMin);
          spawnPositions.push({ x: spawnX, y: spawnY });
        }
      }
      
      // Spawn T9 green player-targeting zombies
      if (LOGGER_DEV) debug(`[Grid17] ${isRespawn ? 'Respawning' : 'Spawning'} ${GRID17_ZOMBIE_COUNT} T9 zombies (${isRespawn ? '10' : '25'} tiles away)`);
      
      grid17ZombieEids.clear(); // Clear old EIDs
      grid17AllDefeated = false; // Reset defeated flag
      
      for (const pos of spawnPositions) {
        const eid = ZombieSystem.spawnZombie(pos.x, pos.y, 'player', 'green', GRID17_ZOMBIE_TIER);
        grid17ZombieEids.add(eid);
        if (LOGGER_DEV) debug(`[Grid17] ${isRespawn ? 'Respawned' : 'Spawned'} T9 zombie eid=${eid} at (${Math.round(pos.x)}, ${Math.round(pos.y)})`);
      }
      
      grid17LastSpawnTime = now;
    }
    
    // If player left the zone and all zombies are dead, reset for next entry
    if (!inRightBorderZone && !inTopBorderZone && grid17AllDefeated) {
      grid17ZombieEids.clear();
      grid17AllDefeated = false;
    }
  }
  
  // Listen to zombie death events to track Grid 17 squad
  eventBus.on(GameEvents.ZOMBIE_DEATH, (data) => {
    if (data && data.eid && grid17ZombieEids.has(data.eid)) {
      grid17ZombieEids.delete(data.eid);
      if (grid17ZombieEids.size === 0) {
        grid17AllDefeated = true;
        if (LOGGER_DEV) debug('[Grid17] All zombies defeated!');
      }
    }
  });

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
      buildingCounts: BuildingLimits.getAllCounts(),
      stashTier: (buildings.find(b => b.type === 'stash')?.eid) ? (BuildingTier.get(buildings.find(b => b.type === 'stash').eid) || 1) : 1,
    };
    debug('[Save] Snapshot', { px: derivedPX, py: derivedPY, buildings: buildingSnaps.length, nature: natureSnap.length });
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
      warn('[Load] Invalid snapshot data');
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
    debug('[Load] Position', { px: playerWorldX, py: playerWorldY });
    
    // Restore TOD elapsed
    if (typeof snap.todElapsedMs === 'number' && isFinite(snap.todElapsedMs) && snap.todElapsedMs >= 0) {
      savedTodElapsedMs = snap.todElapsedMs;
    } else {
      savedTodElapsedMs = null;
    }
    t0 = null;
    timebarT0 = null;
    dayLabelCache = '1';
    if (valDays) valDays.textContent = '1';
    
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
    
    // Restore building limits
    if (snap.buildingCounts) {
      BuildingLimits.setAllCounts(snap.buildingCounts);
      debug('[Load] Restored building counts');
    }
    if (typeof snap.stashTier === 'number' && snap.stashTier >= 1) {
      BuildingLimits.setStashTier(snap.stashTier);
      debug('[Load] Restored stash tier:', snap.stashTier);
    }
    updateAllBuildCounters();
    
    // Restore stash gating
    stashPlaced = !!snap.stashPlaced || buildings.some(b => b.type === 'stash');
    guardCall(UI, 'updateBuildMenuGating');
    
    // Update minimap stash marker if stash exists
    if (stashPlaced) {
      const stashBuilding = buildings.find(b => b.type === 'stash');
      if (stashBuilding) {
        guardCall(WT, 'updateMinimapStash', stashBuilding.x, stashBuilding.y);
        // Update button text based on current wave state
        if (WaveSystem) {
          const currentWave = guardCall(WaveSystem, 'getCurrentWave') || 1;
          setTimeout(() => {
            if (stashBuilding.el && stashBuilding.el._waveButton) {
              const btn = stashBuilding.el._waveButton;
              btn.textContent = `Wave ${currentWave} at Night`;
              btn.classList.add('disabled');
            }
          }, 100);
        }
      }
    }
    
    // Update UI
    guardCall(WT, 'updateTilesPosition');
    guardCall(WT, 'updateMinimapPosition', playerWorldX, playerWorldY);
    // Resource UI now updates via events (no per-frame update needed)
  }

  // Placement gate: stash must be placed before other builds
  const canPlace = (kind) => {
    // Before stash is placed, only allow stash
    if (!stashPlaced) return kind === 'stash';
    // After stash is placed, disable stash and allow everything else
    return kind !== 'stash';
  };

  const canAffordBuild = (kind) => {
    const costs = (BUILD_COSTS && BUILD_COSTS[kind]) || null;
    if (!costs) return true;
    return Object.entries(costs).every(([resourceKey, amount]) => (resources[resourceKey] || 0) >= (amount || 0));
  };

  // Movement state
  let inputDir = { x: 0, y: 0 };
  let baseSpeedPps = 60; // pixels per second
  let lastTimestamp = null;
  let lastFrameTime = 0; // For frame rate limiting
  const TARGET_FPS = 120;
  const MIN_FRAME_TIME = 1000 / TARGET_FPS; // 8.33ms for 120 FPS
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

  function upsertCollider(eid, override = null) {
    if (!collisionHash || eid == null) return;
    const ex = override?.x ?? PositionX.get(eid);
    const ey = override?.y ?? PositionY.get(eid);
    if (typeof ex !== 'number' || typeof ey !== 'number') return;
    const radius = override?.r ?? (ColliderCoreR.get(eid) || 0);
    const kind = override?.kind ?? (TypeKind.get(eid) || '');
    collisionHash.update({ eid, x: ex, y: ey, r: radius, kind });
  }

  function removeCollider(eid) {
    if (!collisionHash || eid == null) return;
    collisionHash.remove(eid);
  }

  function queryColliders(cx, cy, radius) {
    if (!collisionHash) return [];
    return collisionHash.query(cx, cy, radius) || [];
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

  // Combat and Harvesting systems - forward declarations
  let Combat = null;
  let Harvesting = null;

  // Building Limits System
  const BuildingLimits = initBuildingLimits();

  // Update build counter in tooltip
  function updateBuildCounter(kind) {
    const counter = buildMenu.querySelector(`.tip-counter[data-kind="${kind}"]`);
    if (counter) {
      const current = BuildingLimits.getCount(kind);
      const limit = BuildingLimits.getLimit(kind);
      counter.textContent = `${current}/${limit}`;
      if (current >= limit) {
        counter.classList.add('at-limit');
      } else {
        counter.classList.remove('at-limit');
      }
    }
  }

  // Update all build counters
  function updateAllBuildCounters() {
    const counters = buildMenu.querySelectorAll('.tip-counter[data-kind]');
    counters.forEach(counter => {
      const kind = counter.getAttribute('data-kind');
      if (kind) {
        const current = BuildingLimits.getCount(kind);
        const limit = BuildingLimits.getLimit(kind);
        counter.textContent = `${current}/${limit}`;
        if (current >= limit) {
          counter.classList.add('at-limit');
        } else {
          counter.classList.remove('at-limit');
        }
      }
    });
  }
  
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
    
    // Use stored size, or fallback based on tree type (OOB trees are 6x, regular are 1.5x)
    const baseSize = node.size || (node.isOOB ? Math.round(tileSize * 6.0) : Math.round(tileSize * 1.5));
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
      debug(`[Tree] Hiding tree ${eid} (scale=0, state=${state})`);
      removeCollider(eid);
    } else {
      node.el.style.display = 'block';
      node.el.style.opacity = state === TreeState.REGROWING ? '0.7' : '1.0';
      debug(`[Tree] Showing tree ${eid} (scale=${scale.toFixed(2)}, state=${state})`);
      upsertCollider(eid, { eid, x: node.x, y: node.y, r: coreR, kind: node.type });
    }
    
    // Update collision radius
    const coreR = size * CONST.TREE_CORE_FACTOR * CONST.CORE_PHYSICAL_SCALE;
    ColliderCoreR.set(eid, coreR);
    node.coreR = coreR;
    
    // Re-add to harvestable set when tree becomes alive again
    if (state === TreeState.ALIVE && !Has.Harvestable.has(eid)) {
      Has.Harvestable.add(eid);
      HarvestableHits.set(eid, 5);
      debug(`[Tree] Tree ${eid} is now ALIVE and harvestable again`);
    }
    // Remove from harvestable set when tree is harvested (hidden)
    else if (state === TreeState.HARVESTED && Has.Harvestable.has(eid)) {
      Has.Harvestable.delete(eid);
      debug(`[Tree] Tree ${eid} removed from harvestable set (harvested)`);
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
      debug(`[Tree] Tree ${eid} already processed (state=${treeData.state}), ignoring duplicate call`);
      return; // Already harvested, ignore duplicate call
    }
    
    debug(`[Tree] Tree ${eid} fully harvested at position (${node.x}, ${node.y})`);
    debug(`[Tree] Tree lifecycle data before harvest:`, treeData);
    
    // Mark tree as harvested in lifecycle system (pass current time)
    const success = treeLifecycle.harvestTree(eid, performance.now());
    debug(`[Tree] Lifecycle harvestTree result: ${success}`);
    
    if (success) {
      debug(`[Tree] ✓ Tree ${eid} marked as HARVESTED, will respawn in 60 seconds`);
      updateTreeVisuals(eid, 0, TreeState.HARVESTED);
      
      // Verify the tree was properly hidden
      const updatedTreeData = treeLifecycle.getTree(eid);
      debug(`[Tree] Tree lifecycle data after harvest:`, updatedTreeData);
    } else {
      warn(`[Tree] ✗ Failed to harvest tree ${eid} - may be border tree`);
    }
  }

  // Now initialize Harvesting
  Harvesting = initHarvesting({
    playerWorldXRef: () => playerWorldX,
    playerWorldYRef: () => playerWorldY,
    tileSizeRef: () => tileSize,
    getMode: () => mode,
    getEquippedItem: () => {
      // Get slot contents from HandInv
      if (!HandInv || !HandInv.getSlots) return null;
      const slots = HandInv.getSlots();
      if (!slots || selectedInvIndex < 0 || selectedInvIndex >= slots.length) {
        return null;
      }
      // Check if any pickaxe tier is equipped (pickaxe_t1, pickaxe_t2, etc.)
      const itemId = slots[selectedInvIndex];
      return itemId && itemId.startsWith('pickaxe_t') ? 'pickaxe' : null;
    },
    getPickaxeTier: () => {
      // Get tier from currently selected inventory slot
      return HandInv?.getSelectedTier ? HandInv.getSelectedTier() : 1;
    },
    addResource: (kind, amount) => {
      const before = resources[kind] || 0;
      resources[kind] = Math.min(250000, (resources[kind] || 0) + amount); // Cap at 250,000
      const after = resources[kind];
      const actualGain = after - before;
      
      // Reduced logging spam
      if (after % 10 === 0 || after <= 5) {
        debug(`[Resources] ${kind}: ${after}`);
      }
      
      // Emit resource gain event (ResourceUIManager will handle UI update)
      eventBus.emit(GameEvents.RESOURCE_GAIN, {
        resource: kind,
        amount: actualGain,
        total: after,
        source: 'harvesting'
      });
    },
    onEntityDestroyed: (eid, kind) => {
      // Called when a harvestable entity is fully destroyed
      if (kind === 'tree') {
        onTreeHarvested(eid);
      } else if (kind === 'stone') {
        onStoneHarvested(eid);
      }
    },
    onCombatSwing: (facingDeg) => {
      // Dual-use: pickaxe also deals combat damage
      if (!HandInv || !HandInv.getSlots) return;
      const slots = HandInv.getSlots();
      const itemId = slots[selectedInvIndex];
      const equipped = itemId && itemId.startsWith('pickaxe_t') ? 'pickaxe' : null;
      if (equipped === 'pickaxe' && Combat) {
        const tier = HandInv?.getSelectedTier ? HandInv.getSelectedTier() : 1;
        guardCall(Combat, 'applyCombatAttack', 'pickaxe', tier, facingDeg);
      }
    },
  });

  // Initialize Zombie System (note: getAllProjectiles uses lazy references to projectile systems)
  let ArrowProjectile = null; // Forward declaration for AI
  let BombProjectile = null; // Forward declaration for AI
  
  const ZombieSystem = initZombieSystem({
    entitiesEl,
    tileSize,
    upsertCollider: (eid, data) => upsertCollider(eid, data),
    removeCollider: (eid) => removeCollider(eid),
    queryNearby: (x, y, radius) => queryColliders(x, y, radius),
    getAllProjectiles: () => {
      // Combine arrows and bombs for AI avoidance (lazy references)
      const allProjectiles = [];
      if (ArrowProjectile && ArrowProjectile.getArrows) {
        allProjectiles.push(...ArrowProjectile.getArrows());
      }
      if (BombProjectile && BombProjectile.getBombs) {
        allProjectiles.push(...BombProjectile.getBombs());
      }
      return allProjectiles;
    },
  });
  debug('[Zombs] Zombie system initialized');

  // Initialize Day/Night System (V2) with Event Bus
  const DayNightSystem = initDayNightSystem({
    onNightStart: (cycleCount) => {
      if (LOGGER_DEV) console.log(`[DayNight] 🌙 Night ${cycleCount + 1} has fallen!`);
      eventBus.emit(GameEvents.NIGHT_START, { cycleCount });
    },
    onDayStart: (cycleCount) => {
      if (LOGGER_DEV) console.log(`[DayNight] ☀️ Day ${cycleCount + 1} has dawned!`);
      eventBus.emit(GameEvents.DAY_START, { cycleCount });
    },
    CYCLE_MS: CONST.CYCLE_MS,
    FADE_MS: CONST.FADE_MS,
  });
  debug('[Zombs] Day/Night system initialized');
  
  // Expose DayNightSystem globally for tooltips and other systems
  window.DayNightSystem = DayNightSystem;

  // Initialize Wave System (V2)
  const WaveSystem = initWaveSystem({
    spawnZombie: (config) => {
      if (ZombieSystem && ZombieSystem.spawnZombie) {
        // spawnZombie(x, y, zombieClass, color, tier) - MUST return entity ID
        debug(`[App] Wave spawn wrapper called:`, config);
        const eid = guardCall(ZombieSystem, 'spawnZombie', config.x, config.y, config.class, config.color, config.tier);
        debug(`[App] Wave spawn returned eid:`, eid);
        if (eid) {
          eventBus.emit(GameEvents.ZOMBIE_SPAWN, { eid, class: config.class, tier: config.tier, x: config.x, y: config.y });
          
          // Notify Overlord of spawn
          const overlord = ZombieSystem?.getOverlord();
          if (overlord && config.waveNumber) {
            guardCall(overlord, 'onZombieSpawned', eid, config.waveNumber);
          }
        }
        return eid; // Return entity ID for tracking
      }
      console.warn('[App] ZombieSystem not available for wave spawn');
      return null;
    },
    worldSize: { 
      w: CONST.WORLD_COLS * tileSize, 
      h: CONST.WORLD_ROWS * tileSize 
    },
    getGoldStashPosition: () => {
      const stashBuilding = buildings.find(b => b.type === 'stash');
      return stashBuilding ? { x: stashBuilding.x, y: stashBuilding.y } : null;
    },
    getTileSize: () => tileSize,
    getOverlord: () => ZombieSystem?.getOverlord(),
    onWaveStart: (waveNumber, totalZombies) => {
      if (LOGGER_DEV) console.log(`[Wave] ⚔️ Wave ${waveNumber} started with ${totalZombies} zombies!`);
      
      // Notify Overlord
      const overlord = ZombieSystem?.getOverlord();
      if (overlord) {
        guardCall(overlord, 'onWaveStart', waveNumber, totalZombies);
      }
      
      eventBus.emit(GameEvents.WAVE_START, { waveNumber, totalZombies });
    },
    onWaveComplete: (waveNumber, stats) => {
      if (LOGGER_DEV) console.log(`[Wave] ✅ Wave ${waveNumber} complete! Stats:`, stats);
      
      // Notify Overlord
      const overlord = ZombieSystem?.getOverlord();
      if (overlord) {
        guardCall(overlord, 'onWaveComplete', waveNumber, stats);
      }
      
      // Update gold stash button when wave completes
      const stashBuilding = buildings.find(b => b.type === 'stash');
      if (stashBuilding && stashBuilding.el && stashBuilding.el._waveButton) {
        const btn = stashBuilding.el._waveButton;
        const nextWave = waveNumber + 1;
        
        // Update button text to show next wave
        btn.textContent = `Ready for Wave ${nextWave}`;
        
        // Button state is controlled by cycle logic (once per cycle)
        // Just refresh the state to respect current cycle restrictions
        if (stashBuilding.el._updateWaveButtonState) {
          stashBuilding.el._updateWaveButtonState();
        }
        
        if (LOGGER_DEV) console.log(`[Wave] Updated button to "Ready for Wave ${nextWave}"`);;
      }
      eventBus.emit(GameEvents.WAVE_COMPLETE, { waveNumber, stats });
    },
  });
  debug('[Zombs] Wave system initialized (V2)');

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
      if (LOGGER_DEV) console.log(`[Combat] Zombie ${eid} killed!`);
      eventBus.emit(GameEvents.ZOMBIE_DEATH, { eid });
      
      // Notify wave system (V2)
      if (WaveSystem) {
        guardCall(WaveSystem, 'onZombieDeath', eid);
      }
      
      // Notify Overlord
      const overlord = ZombieSystem?.getOverlord();
      if (overlord && WaveSystem) {
        const waveState = guardCall(WaveSystem, 'getState');
        const currentWave = waveState?.wave || 0;
        guardCall(overlord, 'onZombieKilled', eid, currentWave);
      }
      
      // Remove zombie from game
      guardCall(ZombieSystem, 'removeZombie', eid);
      // Rebuild collision hash
      rebuildCollisionHash();
    },
  });
  
  // Initialize Weapon Arc Indicator (visual debug for sweep attacks)
  const WeaponArcIndicator = initWeaponArcIndicator({
    playerEl: player,
    gameMap,
    tileSizeRef: () => tileSize,
    getMode: () => mode,
    getFacingAngleDeg: () => Hands ? Hands.getFacingAngleDeg() : -90,
    getCurrentWeapon: () => {
      const tier = HandInv ? HandInv.getSelectedTier() : 1;
      // Detect weapon type from selected inventory slot
      const slots = HandInv ? HandInv.getSlots() : [];
      const currentIndex = HandInv ? HandInv.getSelectedIndex() : 0;
      const selectedSlot = slots[currentIndex] || 'pickaxe_t1';
      const weaponType = selectedSlot ? selectedSlot.split('_')[0] : 'pickaxe';
      return { type: weaponType, tier };
    },
    getSwingState: () => Harvesting ? Harvesting.getSwingState() : { isSwinging: false, swingPhase: 'idle', swingProgress: 0, swingBaseDeg: -90 },
  });
  
  // Initialize Arrow Projectile System
  ArrowProjectile = initArrowProjectile({
    gameMap,
    playerWorldXRef: () => playerWorldX,
    playerWorldYRef: () => playerWorldY,
    tileSizeRef: () => tileSize,
    queryNearby: (x, y, radius) => queryColliders(x, y, radius),
    getAllZombies: () => ZombieSystem ? ZombieSystem.getZombies() : [],
    updateZombieHealthBar: (eid) => {
      if (ZombieSystem) {
        guardCall(ZombieSystem, 'updateZombieHealthBar', eid);
      }
    },
    onZombieDamaged: (eid, damage, newHealth) => {
      // Handle zombie death if health reaches 0
      if (newHealth <= 0 && ZombieSystem) {
        guardCall(ZombieSystem, 'removeZombie', eid);
      }
    },
  });

  // Initialize Bomb Projectile System
  BombProjectile = initBombProjectile({
    gameMap,
    playerWorldXRef: () => playerWorldX,
    playerWorldYRef: () => playerWorldY,
    tileSizeRef: () => tileSize,
    queryNearby: (x, y, radius) => queryColliders(x, y, radius),
    getAllZombies: () => ZombieSystem ? ZombieSystem.getZombies() : [],
    damageZombie: (eid, damage) => {
      if (ZombieSystem) {
        const currentHealth = ZombieHealth.get(eid);
        const newHealth = currentHealth - damage;
        ZombieHealth.set(eid, Math.max(0, newHealth));
        guardCall(ZombieSystem, 'updateZombieHealthBar', eid);
        if (newHealth <= 0) {
          guardCall(ZombieSystem, 'removeZombie', eid);
        }
      }
    },
    TypeKind,
    PositionX,
    PositionY,
    ColliderCoreR
  });
  
  // Initialize Death/Respawn System
  const DeathRespawnSystem = initDeathRespawnSystem({
    playerEl: player,
    handsEl: Hands ? Hands.getElement() : null,
    getPlayerHealth: () => playerHealth,
    setPlayerHealth: (val) => {
      playerHealth = val;
      // Update health bars
      const healthPct = (playerHealth / playerMaxHealth) * 100;
      const healthbarFill = document.getElementById('healthbar-fill');
      if (healthbarFill) healthbarFill.style.width = `${healthPct}%`;
      const playerHealthbarFill = document.getElementById('player-healthbar-fill');
      if (playerHealthbarFill) playerHealthbarFill.style.width = `${healthPct}%`;
    },
    getMaxPlayerHealth: () => playerMaxHealth,
    getStashPosition: () => {
      const stashBuilding = buildings.find(b => b.type === 'stash');
      return stashBuilding ? { x: stashBuilding.x, y: stashBuilding.y } : null;
    },
    getOriginalSpawnPosition: () => {
      // Original spawn: 10 tiles from bottom-left corner
      return {
        x: 10 * tileSize,
        y: CONST.WORLD_ROWS * tileSize - 10 * tileSize
      };
    },
    setPlayerPosition: (x, y) => {
      playerWorldX = x;
      playerWorldY = y;
    },
    tileSize,
    worldW: CONST.WORLD_COLS * tileSize,
    worldH: CONST.WORLD_ROWS * tileSize,
    onPlayerDeath: () => {
      // Kill all player-targeting zombies when player dies
      if (ZombieSystem && ZombieSystem.killPlayerTargetingZombies) {
        ZombieSystem.killPlayerTargetingZombies();
      }
      // Clear wave system timeouts to prevent memory leaks
      if (WaveSystem && WaveSystem.reset) {
        WaveSystem.reset();
      }
    },
  });
  debug('[Zombs] Death/Respawn system initialized');
  
  // Initialize Tower Targeting System (Rewritten) with Enhanced ECS
  const TowerTargeting = initTowerTargeting({
    getAllZombies: () => {
      // Use enhanced ECS query system for better performance
      return ecsManager.getAllZombies();
    },
    getZombiePosition: (eid) => {
      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      return (typeof x === 'number' && typeof y === 'number') ? { x, y } : null;
    },
    getZombieHealth: (eid) => {
      return ZombieHealth.get(eid) || 0;
    },
    getTowerRange: (towerEid, towerKind) => {
      // Get tower's tier (default to 1 if not set)
      const tier = BuildingTier.get(towerEid) || 1;
      // Get tier stats which includes range
      const tierStats = getBuildingTierStats(towerKind, tier);
      return tierStats ? tierStats.range : 300; // Fallback to 300px
    },
  });
  debug('[Tower] Tower targeting system initialized');
  if (LOGGER_DEV) console.log('[Tower] Targeting system initialized');

  // Initialize Tower Combat System
  const TowerCombat = initTowerCombat({
    entitiesEl,
    getTowerTarget: (towerEid) => {
      return guardCall(TowerTargeting, 'getTowerTarget', towerEid) || null;
    },
    getZombiePosition: (eid) => {
      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      return (typeof x === 'number' && typeof y === 'number') ? { x, y } : null;
    },
    getZombieHealth: (eid) => {
      return ZombieHealth.get(eid) || 0;
    },
    updateZombieHealthBar: (eid) => {
      guardCall(ZombieSystem, 'updateZombieHealthBar', eid);
    },
    getAllZombies: () => {
      return guardCall(ZombieSystem, 'getZombies') || [];
    },
    getZombieVelocity: (eid) => {
      const vx = ZombieVelocityX.get(eid) || 0;
      const vy = ZombieVelocityY.get(eid) || 0;
      return { vx, vy };
    },
    queryNearby: (x, y, radius) => {
      return queryColliders(x, y, radius);
    },
    setTowerFiring: (towerEid, isFiring) => {
      // Notify targeting system of firing state for rotation speed control
      guardCall(TowerTargeting, 'setTowerFiring', towerEid, isFiring);
    },
    setTowerAimPosition: (towerEid, aimPos) => {
      // Pass predicted aim position to targeting system for accurate head rotation
      guardCall(TowerTargeting, 'setTowerAimPosition', towerEid, aimPos);
    },
    onZombieKilled: (eid) => {
      // Notify wave system (V2)
      if (WaveSystem) {
        guardCall(WaveSystem, 'onZombieDeath', eid);
      }
      
      // Notify Overlord
      const overlord = ZombieSystem?.getOverlord();
      if (overlord && WaveSystem) {
        const waveState = guardCall(WaveSystem, 'getState');
        const currentWave = waveState?.wave || 0;
        guardCall(overlord, 'onZombieKilled', eid, currentWave);
      }
      
      guardCall(ZombieSystem, 'removeZombie', eid);
      rebuildCollisionHash();
    },
  });
  debug('[Tower] Tower combat system initialized');

  // Initialize Tower Range Indicator System
  const TowerRangeIndicator = initTowerRangeIndicator({
    gameMap,
    getWorldX: () => worldX,
    getWorldY: () => worldY,
    getTileSize: () => tileSize,
    getPlayerPosition: () => ({ x: playerWorldX, y: playerWorldY }),
  });
  debug('[Tower] Tower range indicator initialized');

  // Initialize Building Health System
  const BuildingHealthSys = initBuildingHealth();
  debug('[BuildingHealth] Building health system initialized');

  // Initialize Building Upgrade System
  const BuildingUpgradeSys = initBuildingUpgrade({
    onStashUpgrade: (newTier) => {
      // Update building limits when stash is upgraded
      BuildingLimits.setStashTier(newTier);
      updateAllBuildCounters();
    },
    updateBuildingVisuals: (eid, kind, tier) => {
      // Update building sprites to new tier
      const el = SpriteEl.get(eid);
      if (!el) {
        console.error(`[Upgrade] No element found for eid ${eid}`);
        return;
      }
      
      // Update data-tier attribute for CSS tier-specific animations (e.g., gold mine spin speed)
      el.setAttribute('data-tier', tier);
      
      if (LOGGER_DEV) console.log(`[Upgrade] Updating visuals for ${kind} to tier ${tier}, element:`, el);
      
      // Update base asset (class is .sprite-base, not .entity-base)
      const baseAsset = getBuildingAssetPath(kind, 'base', tier);
      if (LOGGER_DEV) console.log(`[Upgrade] Base asset path: ${baseAsset}`);
      if (baseAsset) {
        const baseEl = el.querySelector('.sprite-base');
        if (LOGGER_DEV) console.log(`[Upgrade] Base element:`, baseEl);
        if (baseEl) {
          // Complex building with child sprite layers (towers, mines, stash)
          baseEl.style.backgroundImage = `url('${baseAsset}')`;
          if (LOGGER_DEV) console.log(`[Upgrade] Updated base: ${baseAsset}`);
        } else {
          // Simple building with direct background (wall, door, slowtrap)
          if (LOGGER_DEV) console.log(`[Upgrade] No .sprite-base found, updating element directly`);
          el.style.backgroundImage = `url('${baseAsset}')`;
          if (LOGGER_DEV) console.log(`[Upgrade] Updated element background: ${baseAsset}`);
        }
      } else {
        console.warn(`[Upgrade] No base asset path for ${kind} tier ${tier}`);
      }
      
      // Update head asset (for towers and mines) - class is .sprite-head
      const headAsset = getBuildingAssetPath(kind, 'head', tier);
      if (headAsset) {
        const headEl = el.querySelector('.sprite-head');
        if (headEl) {
          headEl.style.backgroundImage = `url('${headAsset}')`;
          if (LOGGER_DEV) console.log(`[Upgrade] Updated head: ${headAsset}`);
        }
      }
      
      // Update middle asset (for melee tower) - class is .melee-middle
      const middleAsset = getBuildingAssetPath(kind, 'middle', tier);
      if (middleAsset) {
        const middleEl = el.querySelector('.melee-middle');
        if (middleEl) {
          middleEl.style.backgroundImage = `url('${middleAsset}')`;
          if (LOGGER_DEV) console.log(`[Upgrade] Updated middle: ${middleAsset}`);
        } else {
          console.warn(`[Upgrade] Middle element not found for ${kind}`);
        }
      }
      
      // Update tier display in tooltip if visible (tooltip is now in body via _placedTooltip)
      try {
        const tooltipEl = el._placedTooltip;
        if (tooltipEl) {
          const tipSub = tooltipEl.querySelector('.tip-sub');
          if (tipSub) {
            const romanNumerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
            tipSub.textContent = `tier ${romanNumerals[tier - 1] || tier} Building`;
            if (LOGGER_DEV) console.log(`[Upgrade] Updated tooltip tier display to tier ${tier}`);
          }
        }
      } catch (err) {
        console.warn('[Upgrade] Error updating tooltip:', err);
      }
      
      // Update tooltip stats to reflect new tier (tooltip is now in body via _placedTooltip)
      try {
        const tierStats = getBuildingTierStats(kind, tier);
        const tooltipEl = el._placedTooltip;
        if (tierStats && tooltipEl) {
          const labels = tooltipEl.querySelectorAll('.kv-label');
          for (const label of labels) {
            if (label.textContent === 'Health:') {
              const value = label.nextElementSibling;
              if (value && value.classList.contains('kv-value')) {
                value.textContent = String(tierStats.health || 150);
                if (LOGGER_DEV) console.log(`[Upgrade] Updated health stat to ${tierStats.health}`);
              }
            }
            if (label.textContent === 'Damage:' && tierStats.damage) {
              const value = label.nextElementSibling;
              if (value && value.classList.contains('kv-value')) {
                value.textContent = String(tierStats.damage);
                if (LOGGER_DEV) console.log(`[Upgrade] Updated damage stat to ${tierStats.damage}`);
              }
            }
          }
        }
      } catch (e) {
        console.warn('[Upgrade] Could not update tooltip stats:', e);
      }
    },
    getResources: () => {
      const parseNum = (el) => {
        if (!el || !el.textContent) return 0;
        const txt = el.textContent.replace(/[^0-9]/g, '');
        return parseInt(txt, 10) || 0;
      };
      return {
        gold: parseNum(valGold),
        wood: parseNum(valWood),
        stone: parseNum(valStone),
      };
    },
    deductResources: (costs) => {
      const parseNum = (el) => {
        if (!el || !el.textContent) return 0;
        const txt = el.textContent.replace(/[^0-9]/g, '');
        return parseInt(txt, 10) || 0;
      };
      const setNum = (el, n) => {
        if (el) el.textContent = n.toLocaleString('en-US');
      };
      
      if (costs.gold) {
        const gold = parseNum(valGold) - costs.gold;
        setNum(valGold, Math.max(0, gold));
      }
      if (costs.wood) {
        const wood = parseNum(valWood) - costs.wood;
        setNum(valWood, Math.max(0, wood));
      }
      if (costs.stone) {
        const stone = parseNum(valStone) - costs.stone;
        setNum(valStone, Math.max(0, stone));
      }
    },
    getBuildings: () => buildings,
  });
  debug('[BuildingUpgrade] Building upgrade system initialized');
  
  // Initialize Resource Generation System
  const ResourceGeneration = initResourceGeneration({
    onResourceGenerated: (buildingEid, resourceType, amount) => {
      // Add resources to player inventory
      console.log(`[ResourceGen] Generated ${amount} ${resourceType} from building ${buildingEid}`);
      if (resourceType === 'gold') {
        const oldGold = resources.gold;
        resources.gold += amount;
        console.log(`[ResourceGen] Gold: ${oldGold} -> ${resources.gold}`);
        eventBus.emit(GameEvents.RESOURCE_CHANGE, { resources: { gold: resources.gold } });
      } else if (resourceType === 'wood') {
        resources.wood += amount;
        eventBus.emit(GameEvents.RESOURCE_CHANGE, { resources: { wood: resources.wood } });
      } else if (resourceType === 'stone') {
        resources.stone += amount;
        eventBus.emit(GameEvents.RESOURCE_CHANGE, { resources: { stone: resources.stone } });
      }
    },
    queryNearby: (x, y, radius) => {
      // Use existing spatial query system
      return ecsManager.queryNearby(x, y, radius);
    },
    onHarvest: (harvesterEid, nodeEid, nodeKind, yieldAmount) => {
      // Use existing harvesting system to process the harvest
      if (Harvesting && typeof Harvesting.onHarvesterCollect === 'function') {
        Harvesting.onHarvesterCollect(harvesterEid, nodeEid, nodeKind, yieldAmount);
      }
    },
  });
  debug('[ResourceGeneration] Resource generation system initialized');
  
  // Initialize Canvas Tooltip System (replaces DOM tooltips)
  const CanvasTooltipSystem = createCanvasTooltipSystem({
    getBuildingHealth: (eid) => {
      const current = BuildingHealth.get(eid);
      const max = BuildingMaxHealth.get(eid);
      return (current !== undefined && max !== undefined) ? { current, max } : null;
    },
    getBuildingTier: (eid) => BuildingTier.get(eid) || 1,
    getStashTier: () => {
      return BuildingUpgradeSys && BuildingUpgradeSys.getStashTier ? BuildingUpgradeSys.getStashTier() : 1;
    },
    getGoldMineRate: (tier) => {
      // Get gold per second for a gold mine at given tier
      const tierStats = getBuildingTierStats('goldmine', tier);
      return tierStats?.goldPerSecond || 4;
    },
    getTileSize: () => tileSize,
    canAfford: (costs) => {
      return Object.entries(costs).every(([type, amount]) => 
        (resources[type] || 0) >= amount
      );
    },
    getWaveState: () => {
      return WaveSystem && WaveSystem.getState ? WaveSystem.getState() : null;
    },
    getDayNumber: () => {
      return DayNightSystem && DayNightSystem.getDayNumber ? DayNightSystem.getDayNumber() : 1;
    },
    getPlayerPosition: () => ({ x: playerWorldX, y: playerWorldY }),
    hideTowerRangeIndicator: () => {
      if (TowerRangeIndicator && TowerRangeIndicator.hideRange) {
        TowerRangeIndicator.hideRange();
      }
    },
    getTowerStats: (eid, kind) => {
      // Get tier-specific stats for towers
      const tier = BuildingTier.get(eid) || 1;
      const tierStats = getBuildingTierStats(kind, tier);
      if (!tierStats) return null;
      
      return {
        range: tierStats.range || 0,
        damage: tierStats.damage || 0,
        attackSpeed: tierStats.fireRate || 1000, // fireRate is the cooldown in ms
        aoeRadius: tierStats.aoeRadius,
        aoeDamage: tierStats.aoeDamage,
      };
    },
  });
  
  // Crafting Menu - Track owned weapon tiers
  const playerWeapons = {
    pickaxe: 1, // Start with tier 1 pickaxe
    spear: 0,
    bow: 0,
    bomb: 0
  };
  
  // Weapon costs per tier (from WEAPON_STATS.txt)
  const weaponCosts = {
    pickaxe: [
      { gold: 0 },                              // Tier 1 (free/starter)
      { gold: 2000, wood: 60, stone: 60 },      // Tier 2
      { gold: 6000, wood: 180, stone: 180 },    // Tier 3 (3x T2)
      { gold: 12000, wood: 360, stone: 360 },   // Tier 4 (2x T3)
      { gold: 16000, wood: 480, stone: 480 },   // Tier 5 (1.33x T4)
      { gold: 48000, wood: 1440, stone: 1440 }, // Tier 6 (3x T5)
      { gold: 180000, wood: 5400, stone: 5400 },// Tier 7 (3.75x T6)
      { gold: 400000, wood: 12000, stone: 12000 }// Tier 8 (2.22x T7)
    ],
    spear: [
      { gold: 1000, wood: 30, stone: 30 },      // Tier 1 (half of T2)
      { gold: 2000, wood: 60, stone: 60 },      // Tier 2
      { gold: 6000, wood: 180, stone: 180 },    // Tier 3 (3x T2)
      { gold: 12000, wood: 360, stone: 360 },   // Tier 4 (2x T3)
      { gold: 16000, wood: 480, stone: 480 },   // Tier 5 (1.33x T4)
      { gold: 48000, wood: 1440, stone: 1440 }, // Tier 6 (3x T5)
      { gold: 180000, wood: 5400, stone: 5400 },// Tier 7 (3.75x T6)
      { gold: 400000, wood: 12000, stone: 12000 }// Tier 8 (2.22x T7)
    ],
    bow: [
      { gold: 1000, wood: 30, stone: 30 },      // Tier 1 (half of T2)
      { gold: 2000, wood: 60, stone: 60 },      // Tier 2
      { gold: 6000, wood: 180, stone: 180 },    // Tier 3 (3x T2)
      { gold: 12000, wood: 360, stone: 360 },   // Tier 4 (2x T3)
      { gold: 16000, wood: 480, stone: 480 },   // Tier 5 (1.33x T4)
      { gold: 48000, wood: 1440, stone: 1440 }, // Tier 6 (3x T5)
      { gold: 180000, wood: 5400, stone: 5400 },// Tier 7 (3.75x T6)
      { gold: 400000, wood: 12000, stone: 12000 }// Tier 8 (2.22x T7)
    ],
    bomb: [
      { gold: 1000, wood: 30, stone: 30 },      // Tier 1 (half of T2)
      { gold: 2000, wood: 60, stone: 60 },      // Tier 2
      { gold: 6000, wood: 180, stone: 180 },    // Tier 3 (3x T2)
      { gold: 12000, wood: 360, stone: 360 },   // Tier 4 (2x T3)
      { gold: 16000, wood: 480, stone: 480 },   // Tier 5 (1.33x T4)
      { gold: 48000, wood: 1440, stone: 1440 }, // Tier 6 (3x T5)
      { gold: 180000, wood: 5400, stone: 5400 },// Tier 7 (3.75x T6)
      { gold: 400000, wood: 12000, stone: 12000 }// Tier 8 (2.22x T7)
    ]
  };
  
  // Crafting Menu
  let craftingMenuEl = document.getElementById('crafting-menu');
  if (!craftingMenuEl) {
    craftingMenuEl = document.createElement('div');
    craftingMenuEl.id = 'crafting-menu';
    craftingMenuEl.style.display = 'none';
    craftingMenuEl.style.position = 'fixed';
    craftingMenuEl.style.left = '50%';
    craftingMenuEl.style.top = '50%';
    craftingMenuEl.style.transform = 'translate(-50%, -50%)';
    craftingMenuEl.style.width = '500px';
    craftingMenuEl.style.height = '700px';
    craftingMenuEl.style.backgroundColor = 'rgba(0, 0, 0, 0.85)';
    craftingMenuEl.style.borderRadius = '8px';
    craftingMenuEl.style.border = '2px solid rgba(255, 255, 255, 0.2)';
    craftingMenuEl.style.boxShadow = '0 8px 32px rgba(0, 0, 0, 0.5)';
    craftingMenuEl.style.zIndex = '1000';
    craftingMenuEl.style.padding = '20px';
    craftingMenuEl.style.color = '#fff';
    craftingMenuEl.style.fontFamily = 'sans-serif';
    craftingMenuEl.style.overflow = 'auto';
    document.body.appendChild(craftingMenuEl);
  }
  
  // Weapon stats data (from WEAPON_STATS.txt)
  const weaponStats = {
    pickaxe: {
      attackSpeed: [300, 300, 285, 250, 200, 200, 200, 165],
      damage: [20, 20, 20, 20, 20, 20, 20, 20],
      harvestCount: [1, 2, 4, 6, 9, 10, 16, 24]
    },
    spear: {
      attackSpeed: [250, 250, 250, 250, 250, 250, 250, 250],
      damage: [30, 80, 120, 300, 2000, 8000, 10000, 20000]
    },
    bow: {
      attackSpeed: [500, 500, 500, 500, 500, 500, 500, 500],
      damage: [20, 40, 100, 300, 2400, 10000, 14000, 20000],
      chargeTime: 150
    },
    bomb: {
      attackSpeed: [500, 500, 500, 500, 500, 500, 500, 500],
      damage: [10, 30, 80, 150, 1200, 6000, 9000, 12000],
      aoeRadius: 50
    }
  };
  
  function renderCraftingMenu() {
    const weapons = [
      { id: 'pickaxe', name: 'Pickaxe', desc: 'Harvests stone and wood' },
      { id: 'spear', name: 'Spear', desc: 'Fast melee weapon' },
      { id: 'bow', name: 'Bow', desc: 'Ranged weapon' },
      { id: 'bomb', name: 'Bomb', desc: 'AOE ranged weapon' }
    ];
    
    let html = '<h2 style="margin: 0 0 20px 0; text-align: center; font-size: 24px;">Crafting Menu</h2>';
    html += '<div style="display: flex; flex-direction: column; gap: 12px; margin-bottom: 60px;">';
    
    weapons.forEach(weapon => {
      const currentTier = playerWeapons[weapon.id];
      const nextTier = currentTier + 1;
      const maxTier = 8;
      const stashTier = BuildingUpgradeSys && BuildingUpgradeSys.getStashTier ? BuildingUpgradeSys.getStashTier() : 1;
      
      const isMaxed = currentTier >= maxTier;
      const isStashGated = nextTier > stashTier;
      const canBuy = (currentTier === 0 || currentTier < maxTier) && !isStashGated;
      
      const tierToBuy = currentTier === 0 ? 1 : nextTier;
      const cost = canBuy ? weaponCosts[weapon.id][tierToBuy - 1] : null;
      const canAfford = cost && 
        resources.gold >= cost.gold &&
        resources.wood >= (cost.wood || 0) &&
        resources.stone >= (cost.stone || 0);
      
      // Show the icon for the tier that will be purchased/upgraded to
      const iconTier = isMaxed ? currentTier : tierToBuy;
      const iconPath = `assets/ui/inventory/inventory-${weapon.id}-t${iconTier}.svg`;
      
      // Get stats for the displayed tier
      const stats = weaponStats[weapon.id];
      const tierIndex = iconTier - 1;
      const attackSpeed = stats.attackSpeed[tierIndex];
      const damage = stats.damage[tierIndex];
      const attacksPerSec = (1000 / attackSpeed).toFixed(1);
      
      // Build stats text
      let statsText = `<div style="font-size: 11px; color: #bbb; margin-top: 4px; line-height: 1.4;">`;
      statsText += `Damage: ${damage} | Speed: ${attacksPerSec}/s`;
      if (weapon.id === 'pickaxe') {
        statsText += ` | Harvest: ${stats.harvestCount[tierIndex]}`;
      } else if (weapon.id === 'bow') {
        statsText += ` | Charge: ${stats.chargeTime}ms`;
      } else if (weapon.id === 'bomb') {
        statsText += ` | AOE: ${stats.aoeRadius}px`;
      }
      statsText += `</div>`;
      
      html += `
        <div style="
          display: flex;
          align-items: center;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 6px;
          padding: 12px;
          gap: 12px;
        ">
          <img src="${iconPath}" style="width: 48px; height: 48px; flex-shrink: 0;" />
          <div style="flex: 1;">
            <div style="font-weight: bold; font-size: 16px;">${weapon.name} <span style="color: #FFD700; font-size: 14px;">Tier ${iconTier}</span></div>
            <div style="font-size: 12px; color: #aaa;">${weapon.desc}</div>
            <div style="font-size: 13px; margin-top: 2px;">
              ${currentTier > 0 ? `Current: Tier ${currentTier}` : 'Not owned'}
            </div>
            ${statsText}
          </div>
          <button 
            class="craft-btn" 
            data-weapon="${weapon.id}"
            style="
              padding: 10px 20px;
              background: ${isMaxed ? '#666' : (isStashGated ? '#666' : (canAfford ? '#4CAF50' : '#888'))};
              border: none;
              border-radius: 4px;
              color: white;
              font-size: 14px;
              font-weight: bold;
              cursor: ${isMaxed || isStashGated || !canAfford ? 'not-allowed' : 'pointer'};
              min-width: 100px;
            "
            ${isMaxed || isStashGated || !canAfford ? 'disabled' : ''}
          >
            ${isMaxed ? 'MAX TIER' : (isStashGated ? `Need Stash<br>Tier ${nextTier}` : (currentTier === 0 ? `Buy T1<br>${cost.gold} Gold${cost.wood ? `<br>${cost.wood} Wood, ${cost.stone} Stone` : ''}` : `Upgrade T${nextTier}<br>${cost.gold} Gold${cost.wood ? `<br>${cost.wood} Wood, ${cost.stone} Stone` : ''}`))}
          </button>
        </div>
      `;
    });
    
    html += '</div>';
    html += `
      <button id="close-crafting-menu" style="
        position: absolute;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%);
        padding: 12px 32px;
        background: #E57373;
        border: none;
        border-radius: 6px;
        color: white;
        font-size: 16px;
        font-weight: bold;
        cursor: pointer;
      ">Close</button>
    `;
    
    craftingMenuEl.innerHTML = html;
    
    // Attach event listeners
    const closeBtn = document.getElementById('close-crafting-menu');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        craftingMenuEl.style.display = 'none';
      });
    }
    
    // Craft button handlers
    const craftBtns = craftingMenuEl.querySelectorAll('.craft-btn');
    craftBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const weaponId = btn.getAttribute('data-weapon');
        craftWeapon(weaponId);
      });
    });
  }
  
  function craftWeapon(weaponId) {
    const currentTier = playerWeapons[weaponId];
    const tierToBuy = currentTier === 0 ? 1 : currentTier + 1;
    
    if (tierToBuy > 8) {
      console.log('[Crafting] Already at max tier');
      return;
    }
    
    const cost = weaponCosts[weaponId][tierToBuy - 1];
    
    // Check if player can afford all costs
    if (resources.gold < cost.gold) {
      console.log('[Crafting] Not enough gold');
      return;
    }
    if (cost.wood && resources.wood < cost.wood) {
      console.log('[Crafting] Not enough wood');
      return;
    }
    if (cost.stone && resources.stone < cost.stone) {
      console.log('[Crafting] Not enough stone');
      return;
    }
    
    // Deduct costs
    resources.gold -= cost.gold;
    eventBus.emit(GameEvents.RESOURCE_SPEND, {
      resource: 'gold',
      amount: cost.gold,
      total: resources.gold,
      reason: `craft_${weaponId}_t${tierToBuy}`
    });
    
    if (cost.wood) {
      resources.wood -= cost.wood;
      eventBus.emit(GameEvents.RESOURCE_SPEND, {
        resource: 'wood',
        amount: cost.wood,
        total: resources.wood,
        reason: `craft_${weaponId}_t${tierToBuy}`
      });
    }
    
    if (cost.stone) {
      resources.stone -= cost.stone;
      eventBus.emit(GameEvents.RESOURCE_SPEND, {
        resource: 'stone',
        amount: cost.stone,
        total: resources.stone,
        reason: `craft_${weaponId}_t${tierToBuy}`
      });
    }
    
    // Upgrade weapon
    playerWeapons[weaponId] = tierToBuy;
    console.log(`[Crafting] Crafted ${weaponId} tier ${tierToBuy}`);
    
    // Replace old tier in inventory or add new weapon
    const newItemId = `${weaponId}_t${tierToBuy}`;
    if (HandInv && HandInv.getSlots) {
      const slots = HandInv.getSlots();
      
      // Find if we already have a lower tier of this weapon
      let foundOldTier = false;
      let replacedSlotIndex = -1;
      for (let i = 0; i < slots.length; i++) {
        const slotItem = slots[i];
        if (slotItem && slotItem.startsWith(`${weaponId}_t`)) {
          // Found an old tier of this weapon, replace it
          HandInv.setItem(i, newItemId);
          foundOldTier = true;
          replacedSlotIndex = i;
          console.log(`[Crafting] Replaced ${slotItem} with ${newItemId} in slot ${i}`);
          break;
        }
      }
      
      // If no old tier found, add as new item
      if (!foundOldTier && HandInv.addItem) {
        const added = HandInv.addItem(newItemId);
        if (added) {
          console.log(`[Crafting] Added ${newItemId} to inventory`);
        } else {
          console.warn(`[Crafting] Failed to add ${newItemId} to inventory (full or invalid)`);
        }
      }
      
      // If we replaced a weapon in the currently selected slot, update hands immediately
      if (foundOldTier && replacedSlotIndex !== -1 && HandInv.getSelectedIndex) {
        const currentSelectedIndex = HandInv.getSelectedIndex();
        if (replacedSlotIndex === currentSelectedIndex) {
          console.log(`[Crafting] Upgraded currently held weapon (slot ${currentSelectedIndex}), refreshing hands`);
          // Re-select the same slot to trigger hands update
          guardCall(HandInv, 'selectSlot', currentSelectedIndex);
        }
      }
    }
    
    // Refresh menu
    renderCraftingMenu();
  }
  
  function openCraftingMenu(craftingTableEid) {
    if (craftingMenuEl) {
      renderCraftingMenu();
      craftingMenuEl.style.display = 'block';
      console.log('[Crafting] Opened crafting menu for table', craftingTableEid);
    }
  }

  // Handle tooltip button actions
  function handleTooltipAction(action, kind, eid) {
    if (action === 'upgrade') {
      if (BuildingUpgradeSys && BuildingUpgradeSys.upgradeBuilding) {
        BuildingUpgradeSys.upgradeBuilding(eid, kind);
        debug('[Tooltip] Upgraded building', kind, eid);
      }
    } else if (action === 'crafting') {
      // Open crafting menu
      console.log('[Tooltip] Opening crafting menu for crafting table', eid);
      
      // Hide tooltip and range indicator
      if (CanvasTooltipSystem) {
        CanvasTooltipSystem.hide();
      }
      
      // Show crafting menu
      openCraftingMenu(eid);
    } else if (action === 'sell') {
      try {
        // Find building and remove it
        const idx = buildings.findIndex(b => b.eid === eid);
        if (idx === -1) {
          console.warn('[Sell] Building not found:', eid);
          return;
        }
        
        const building = buildings[idx];
        const costs = BUILD_COSTS[building.type] || {};
        const refundWood = Math.floor((costs.wood || 0) / 2);
        const refundStone = Math.floor((costs.stone || 0) / 2);
        
        console.log(`[Sell] Selling ${building.type} (eid=${eid})`);
        
        // Notify resource generation system
        if (ResourceGeneration && (building.type === 'goldmine' || building.type === 'harvester')) {
          ResourceGeneration.onBuildingDestroyed(eid);
        }
        
        // Refund resources with events
        if (refundWood > 0) {
          resources.wood += refundWood;
          eventBus.emit(GameEvents.RESOURCE_GAIN, {
            resource: 'wood',
            amount: refundWood,
            total: resources.wood,
            source: 'building_sale'
          });
        }
        if (refundStone > 0) {
          resources.stone += refundStone;
          eventBus.emit(GameEvents.RESOURCE_GAIN, {
            resource: 'stone',
            amount: refundStone,
            total: resources.stone,
            source: 'building_sale'
          });
        }
        
        // === FULL ECS CLEANUP ===
        
        // Remove from collision system
        try {
          if (typeof removeCollider === 'function') {
            removeCollider(eid);
          }
          if (Has && Has.Collider && Has.Collider.has(eid)) {
            Has.Collider.delete(eid);
          }
          if (ColliderCoreR) ColliderCoreR.delete(eid);
        } catch (e) {
          console.warn('[Sell] Error removing collision:', e);
        }
        
        // Remove building components (health, tier, etc.)
        try {
          if (Has && Has.Building && Has.Building.has(eid)) {
            Has.Building.delete(eid);
          }
          if (BuildingHealth) BuildingHealth.delete(eid);
          if (BuildingMaxHealth) BuildingMaxHealth.delete(eid);
          if (BuildingTier) BuildingTier.delete(eid);
        } catch (e) {
          console.warn('[Sell] Error removing building components:', e);
        }
        
        // Remove tower AI components (target, cooldown, etc.)
        try {
          if (Has && Has.TowerAI && Has.TowerAI.has(eid)) {
            Has.TowerAI.delete(eid);
          }
          if (typeof TowerTarget !== 'undefined' && TowerTarget) TowerTarget.delete(eid);
          if (typeof TowerCooldown !== 'undefined' && TowerCooldown) TowerCooldown.delete(eid);
          if (typeof TowerRange !== 'undefined' && TowerRange) TowerRange.delete(eid);
          if (typeof TowerDamage !== 'undefined' && TowerDamage) TowerDamage.delete(eid);
          if (typeof TowerFireRate !== 'undefined' && TowerFireRate) TowerFireRate.delete(eid);
        } catch (e) {
          console.warn('[Sell] Error removing tower AI:', e);
        }
        
        // Remove core ECS components
        try {
          if (Has && Has.Position && Has.Position.has(eid)) {
            Has.Position.delete(eid);
            if (PositionX) PositionX.delete(eid);
            if (PositionY) PositionY.delete(eid);
          }
          
          if (Has && Has.Sprite && Has.Sprite.has(eid)) {
            Has.Sprite.delete(eid);
            if (SpriteEl) SpriteEl.delete(eid);
            if (SpriteType) SpriteType.delete(eid);
          }
          
          if (Has && Has.Type && Has.Type.has(eid)) {
            Has.Type.delete(eid);
            if (TypeKind) TypeKind.delete(eid);
          }
        } catch (e) {
          console.warn('[Sell] Error removing core components:', e);
        }
        
        // Remove from entity grid
        try {
          if (entityGrid && typeof entityGrid.removeEntity === 'function') {
            entityGrid.removeEntity(eid);
          }
        } catch (e) {
          console.warn('[Sell] Error removing from entity grid:', e);
        }
        
        // Remove from DOM
        try {
          if (building.el && building.el.parentElement) {
            building.el.parentElement.removeChild(building.el);
          }
        } catch (e) {
          console.warn('[Sell] Error removing DOM element:', e);
        }
        
        // Remove from buildings array
        buildings.splice(idx, 1);
        invalidateStashCache(); // Invalidate cache when building is removed
        
        // Rebuild collision hash
        try {
          if (typeof rebuildCollisionHash === 'function') {
            rebuildCollisionHash();
          }
        } catch (e) {
          console.warn('[Sell] Error rebuilding collision:', e);
        }
        
        // Invalidate ECS caches after removing entity
        try {
          if (typeof invalidateECSCaches === 'function') {
            invalidateECSCaches();
          }
        } catch (e) {
          console.warn('[Sell] Error invalidating caches:', e);
        }
        
        // Hide tooltip
        CanvasTooltipSystem.hide();
        
        console.log(`[Sell] Successfully sold ${building.type} (eid=${eid}) for ${refundWood}w ${refundStone}s`);
      } catch (err) {
        console.error('[Sell] Fatal error selling building:', err);
      }
    } else if (action === 'wave') {
      if (WaveSystem && WaveSystem.advanceWave) {
        const success = WaveSystem.advanceWave();
        if (success) {
          debug('[Wave] Wave advanced via tooltip button');
        }
      }
    }
  }
  
  debug('[CanvasTooltip] Canvas tooltip system initialized');
  
  // Expose getStashTier globally for placed-tooltips.js (legacy support)
  window.__getStashTier = () => {
    try {
      return BuildingUpgradeSys.getStashTier();
    } catch {
      return 1;
    }
  };
  
  // Expose helper to get building tier from element
  window.__getBuildingTier = (el) => {
    if (!el) return 1;
    for (const [eid, spriteEl] of SpriteEl.entries()) {
      if (spriteEl === el) {
        return BuildingTier.get(eid) || 1;
      }
    }
    return 1;
  };
  
  // Expose upgrade system globally for placed-tooltips.js
  window.__upgradeBuilding = (el) => {
    if (!el) return false;
    // Find entity ID from element
    for (const [eid, spriteEl] of SpriteEl.entries()) {
      if (spriteEl === el) {
        const kind = TypeKind.get(eid);
        if (kind) {
          return BuildingUpgradeSys.upgradeBuilding(eid, kind);
        }
      }
    }
    return false;
  };

  // Expose Wave System V2 debug commands
  window.debugWaves = {
    getState: () => WaveSystem?.getState(),
    getDayNightState: () => DayNightSystem?.getState(),
    forceComplete: () => WaveSystem?.forceCompleteWave(),
    reset: () => WaveSystem?.reset(),
    isNight: () => DayNightSystem?.isNight(),
    isDay: () => DayNightSystem?.isDay(),
    getDayNumber: () => DayNightSystem?.getDayNumber(),
  };
  debug('[Debug] Wave system commands exposed via window.debugWaves');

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
    removeFromNatureNodes: (eid) => {
      const idx = natureNodes.findIndex(n => n.eid === eid);
      if (idx >= 0) {
        natureNodes.splice(idx, 1);
        debug(`[Admin] Removed nature node eid=${eid} from natureNodes array`);
      }
      // Also remove from collision hash
      try { removeCollider(eid); } catch (err) { warn('[Admin] removeCollider error:', err); }
    },
    towerTargeting: TowerTargeting,
  });
  AdminRef = Admin;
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

  // Expose tower targeting debug helpers in dev builds
  try {
    Object.assign(window, {
      TowerTargeting,
      TowerHeadEl,
      TowerTargetEid,
      TowerTargetX,
      TowerTargetY,
    });
  } catch (err) {
    warn('[Tower] Failed to expose tower debug globals:', err);
  }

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
    // OOB Trees (admin panel) - allow placement anywhere, minimal collision check
    if (kind === 'tree') {
      const worldW = CONST.WORLD_COLS * tileSize;
      const worldH = CONST.WORLD_ROWS * tileSize;
      
      // Allow placement even outside world bounds (for true OOB trees)
      // Just do a very basic sanity check
      const cx = snapX + footW / 2;
      const cy = snapY + footH / 2;
      
      // Very lenient collision check - only prevent stacking on same spot
      const core = Math.round(Math.max(footW, footH) * 0.2);
      for (const eid of Has.Collider) {
        const ex = PositionX[eid];
        const ey = PositionY[eid];
        if (typeof ex !== 'number' || typeof ey !== 'number') continue;
        const dx = cx - ex;
        const dy = cy - ey;
        if (Math.hypot(dx, dy) < core * 0.5) { // Very tight overlap only
          return { overall: false, perCell: new Array(tilesW * tilesH).fill(false), reason: 'collision' };
        }
      }
      
      return { overall: true, perCell: new Array(tilesW * tilesH).fill(true) };
    }
    
    // Stones have relaxed placement rules for admin panel
    if (kind === 'stone') {
      const worldW = CONST.WORLD_COLS * tileSize;
      const worldH = CONST.WORLD_ROWS * tileSize;
      
      // Only check world bounds - allow placement anywhere within world
      if (snapX < 0 || snapY < 0 || snapX + footW > worldW || snapY + footH > worldH) {
        return { overall: false, perCell: new Array(tilesW * tilesH).fill(false), reason: 'oob' };
      }
      
      // Check for overlaps with existing entities (but be more lenient)
      const cx = snapX + footW / 2;
      const cy = snapY + footH / 2;
      const core = Math.round(Math.max(footW, footH) * 0.35);
      
      for (const eid of Has.Collider) {
        const ex = PositionX[eid];
        const ey = PositionY[eid];
        const other = ColliderCoreR[eid];
        if (typeof ex !== 'number' || typeof ey !== 'number' || typeof other !== 'number') continue;
        const dx = cx - ex;
        const dy = cy - ey;
        if (Math.hypot(dx, dy) < (core + other) * 0.8) {
          return { overall: false, perCell: new Array(tilesW * tilesH).fill(false), reason: 'collision' };
        }
      }
      
      return { overall: true, perCell: new Array(tilesW * tilesH).fill(true) };
    }
    
    const ctx = {
      WORLD_COLS: CONST.WORLD_COLS, WORLD_ROWS: CONST.WORLD_ROWS, tileSize: placementGridSize,
      PLAYER_PLACE_MAX_TILES: 20, // Increased from 12 to allow edge building
      STASH_PLACE_MAX_TILES: 18,
      // NO_BUILD_MARGIN_TILES removed - buildings can now be placed right up to OOB edge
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
      debug(`[Build] Stash asset URL: ${url}`);
      if (url) {
        el.style.backgroundImage = `url('${url}')`;
        el.style.backgroundRepeat = 'no-repeat';
        el.style.backgroundPosition = 'center center';
        el.style.backgroundSize = 'cover';
        debug(`[Build] Stash background set: ${el.style.backgroundImage}`);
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
    
    // Add Building tag for resource generation and other systems
    Has.Building.add(eid);
    
    // Add collision for all buildings (including doors)
    // Doors have collision for zombies, but player collision code allows 100% penetration for doors
    Has.Collider.add(eid);
    // Use half the building's diagonal as collision radius for tight but fair collision
    const collisionRadius = Math.sqrt(qw * qw + qh * qh) * 0.35; // 35% of diagonal for tighter fit
    ColliderCoreR.set(eid, collisionRadius);
    upsertCollider(eid, { eid, x: cx, y: cy, r: collisionRadius, kind });
    debug(`[Build] Added collision to ${kind} (eid=${eid}, radius=${collisionRadius.toFixed(1)}${kind === 'door' ? ', passable by player only' : ''})`);

    
    const buildingRecord = { type: kind, x: cx, y: cy, eid, el, yaw: yawDeg };
    buildings.push(buildingRecord);
    eventBus.emit(GameEvents.BUILDING_PLACE, { eid, kind, x: cx, y: cy });
    
    // Notify resource generation system
    if (ResourceGeneration && (kind === 'goldmine' || kind === 'harvester')) {
      ResourceGeneration.onBuildingPlaced(eid);
    }
    
    // Add click handler to show tooltip
    el.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return; // Only left click
      e.stopPropagation();
      e.preventDefault();
      
      // Hide old DOM-based tower range indicator if it's visible
      if (TowerRangeIndicator && TowerRangeIndicator.hideRange) {
        TowerRangeIndicator.hideRange();
      }
      
      // Always show the tooltip (even if one is already open)
      CanvasTooltipSystem.show(cx, cy, kind, eid);
      debug('[Tooltip] Showing tooltip for', kind, 'eid:', eid);
    });
    
    // Register into occupancy grid so future placements can't overlap
    ensureEntityGrid();
    guardCall(entityGrid, 'updateEntityByXY', eid, cx, cy, sz);
    
    // Initialize building health
    guardCall(BuildingHealthSys, 'initializeBuildingHealth', eid, kind);
    
    // Initialize building tier
    BuildingTier.set(eid, 1);
    
    // Set data-tier attribute for CSS tier-specific animations
    el.setAttribute('data-tier', '1');
    
    // Store building rotation (yaw) for directional attacks
    BuildingYaw.set(eid, yawDeg || 0);
    
    // Register towers for targeting
    if (['cannon', 'arrow', 'mage', 'bomb', 'melee'].includes(kind)) {
      // For melee, specifically select .melee-head-wrap (NOT .melee-middle-wrap!)
      let headEl = null;
      if (kind === 'melee') {
        headEl = el.querySelector('.head-wrap.melee-head-wrap');
      } else {
        headEl = el.querySelector('.head-wrap.arrow-head-wrap, .head-wrap.cannon-head-wrap, .head-wrap.mage-head-wrap, .head-wrap.bomb-head-wrap, .head-wrap, .sprite-head, .tower-head, .head');
      }
      if (LOGGER_DEV) console.log('[Tower] Attempt register', { eid, kind, headElClass: headEl && headEl.className });
      if (headEl) {
        guardCall(TowerTargeting, 'registerTower', eid, kind, headEl);
        if (LOGGER_DEV) console.log('[Tower] Registered via app.js', { eid, kind });
      } else {
        console.warn('[Tower] No headEl found for', { eid, kind, el });
      }
      
      // Store middle and head elements for melee towers
      if (kind === 'melee') {
        const middleEl = el.querySelector('.melee-middle-wrap');
        const headEl = el.querySelector('.head-wrap.melee-head-wrap');
        if (LOGGER_DEV) console.log('[Tower] Melee tower placement - searching for elements', { eid, el, middleEl, headEl, hasTowerCombat: !!TowerCombat });
        
        if (middleEl && TowerCombat && TowerCombat.MeleeTowerMiddleEl) {
          TowerCombat.MeleeTowerMiddleEl.set(eid, middleEl);
          if (LOGGER_DEV) console.log('[Tower] ✓ Stored middle element for melee tower', eid, middleEl);
          // Log computed styles to verify positioning
          const styles = window.getComputedStyle(middleEl);
          if (LOGGER_DEV) console.log('[Tower] Middle element styles:', {
            position: styles.position,
            left: styles.left,
            top: styles.top,
            transform: styles.transform,
            width: styles.width,
            height: styles.height,
          });
        } else {
          console.error('[Tower] ✗ Failed to store middle element', { eid, middleEl, TowerCombat: !!TowerCombat, hasMap: !!(TowerCombat && TowerCombat.MeleeTowerMiddleEl) });
        }
        
        if (headEl && TowerCombat && TowerCombat.MeleeTowerHeadEl) {
          TowerCombat.MeleeTowerHeadEl.set(eid, headEl);
          if (LOGGER_DEV) console.log('[Tower] ✓ Stored head element for melee tower', eid, headEl);
        } else {
          console.error('[Tower] ✗ Failed to store head element', { eid, headEl, TowerCombat: !!TowerCombat, hasMap: !!(TowerCombat && TowerCombat.MeleeTowerHeadEl) });
        }
      }
    }
    
    // Invalidate query caches after creating building entity
    invalidateECSCaches();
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
    canAfford: (kind) => {
      try { return canAffordBuild(kind); } catch (e) { warn('[Build] canAfford check:', e); return true; }
    },
    WORLD_COLS: CONST.WORLD_COLS,
    WORLD_ROWS: CONST.WORLD_ROWS,
    get worldX() { return worldX; },
    get worldY() { return worldY; },
    onTowerPlaced: (building) => {
      // Register tower with targeting system when placed
      if (['cannon', 'arrow', 'mage', 'bomb'].includes(building.type)) {
        // Find the building entity and register it for targeting
        const buildingData = buildings.find(b => b.type === building.type && b.x === building.x && b.y === building.y);
        if (buildingData && buildingData.el) {
          // Find the head sprite within the building element
          let headEl = null;
          if (building.type === 'melee') {
            headEl = buildingData.el.querySelector('.head-wrap.melee-head-wrap');
          } else {
            headEl = buildingData.el.querySelector('.head-wrap.arrow-head-wrap, .head-wrap.cannon-head-wrap, .head-wrap, .sprite-head, .tower-head, .head');
          }
          if (headEl) {
            guardCall(TowerTargeting, 'registerTower', buildingData.eid, building.type, headEl);
          }
        }
      }
    },
  });

  // Expose BuildCtrl globally for placed-tooltips.js to check placement state
  window.BuildCtrl = BuildCtrl;

  function setMode(next) {
    mode = next === 'build' ? 'build' : 'combat';
  }

  function showHintBanner(msg) { warn('[Hint]', msg); }

  // Wire build UI + map interactions
  BuildCtrl.wireBuildMenuInteractions({
    buildMenu,
    modeGetter: () => mode,
    // Route build-menu initiated mode switches through UI.applyMode
    setMode: (m) => { try { UI.applyMode(m); } catch (e) { warn('[Build] setMode:', e); } },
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
      
      // Handle nature node placement (tree/stone) - admin only, no limits/costs
      if (kind === 'tree') {
        // Spawn OOB tree (non-harvestable border tree)
        const sz = getGridSizeForType(kind);
        const centerX = x + (sz.width * tileSize) / 2;
        const centerY = y + (sz.height * tileSize) / 2;
        spawnTreeAt(centerX, centerY, true, true); // isOOB = true, playerPlaced = true
        placed = true;
        // Keep placement mode active for continuous placement
        guardCall(BuildCtrl, 'refreshGhostLayout');
        return;
      }
      
      if (kind === 'stone') {
        // Stones remain harvestable
        const sz = getGridSizeForType(kind);
        const centerX = x + (sz.width * tileSize) / 2;
        const centerY = y + (sz.height * tileSize) / 2;
        spawnNatureNodeAt(kind, centerX, centerY);
        placed = true;
        // Keep placement mode active for continuous placement
        guardCall(BuildCtrl, 'refreshGhostLayout');
        return;
      }
      
      try { if (typeof canPlace === 'function' && !canPlace(kind)) { warn('Place your Gold Stash first'); return; } } catch (e) { warn('[Build] canPlace check:', e); }
      
      // Check building limit
      if (!BuildingLimits.canPlace(kind)) {
        const current = BuildingLimits.getCount(kind);
        const limit = BuildingLimits.getLimit(kind);
        warn(`[Build] Building limit reached for ${kind}: ${current}/${limit}`);
        return;
      }
      
      if (kind === 'stash') {
        // Enforce only one Gold Stash per world
        if (stashPlaced) { warn('[Build] Only one Gold Stash is allowed.'); return; }
        placeEntity('stash', x, y, yawDeg);
        stashPlaced = true;
        invalidateStashCache(); // Invalidate cache when stash is placed
        BuildingLimits.incrementCount('stash');
        updateBuildCounter('stash');
        try { UI.updateBuildMenuGating(); } catch (e) { warn('[Build] updateBuildMenuGating:', e); }
        placed = true;
        guardCall(UI, 'updateBuildMenuGating');
        // Notify wave system that stash is placed
        if (WaveSystem) {
          guardCall(WaveSystem, 'onStashPlaced');
        }
        // Update minimap to show stash marker
        guardCall(WT, 'updateMinimapStash', x, y);
        // Update stash button to show wave 1 is ready (defer to ensure button exists)
        setTimeout(() => {
          const stashBuilding = buildings.find(b => b.type === 'stash');
          if (stashBuilding && stashBuilding.el && stashBuilding.el._waveButton) {
            const btn = stashBuilding.el._waveButton;
            btn.textContent = 'Wave 1 at Night';
            btn.classList.add('disabled');
          }
        }, 100);
      } else {
        // Generic cost handling
        const costs = (BUILD_COSTS && BUILD_COSTS[kind]) || null;
        if (costs && !canAffordBuild(kind)) {
          warn('[Build] Not enough resources. Required:', costs);
          return;
        }
        placeEntity(kind, x, y, yawDeg);
        BuildingLimits.incrementCount(kind);
        updateBuildCounter(kind);
        if (costs) {
          for (const [k, v] of Object.entries(costs)) {
            const before = resources[k] || 0;
            resources[k] = Math.max(0, before - (v || 0));
            const spent = before - resources[k];
            
            // Emit resource spend event
            if (spent > 0) {
              eventBus.emit(GameEvents.RESOURCE_SPEND, {
                resource: k,
                amount: spent,
                total: resources[k],
                reason: `building_${kind}`
              });
            }
          }
        }
        placed = true;
        // After any successful placement, refresh gating (e.g., disable goldmine after first)
        guardCall(UI, 'updateBuildMenuGating');
      }
      // Resource UI updates via events (no manual call needed)
      // Keep build mode active for continuous placement, unless limit reached
      if (placed) {
        // Check if we've hit the building limit for this type
        const currentCount = BuildingLimits.getCount(kind);
        const limit = BuildingLimits.getLimit(kind);
        
        if (currentCount >= limit) {
          // Hit the limit - exit build mode
          guardCall(BuildCtrl, 'cancel');
        } else {
          // Still under limit - refresh ghost to allow continuous placement
          guardCall(BuildCtrl, 'refreshGhostLayout');
        }
      }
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

  // HUD init - force initial resource display
  resourceUIManager.updateAll(resources, { force: true, animate: false });
  resourceUIManager.updateResource('wave', waveLevel, { force: true, animate: false });
  resourceUIManager.updateResource('days', 1, { force: true, animate: false });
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
      debug(`[Save] ${list.length} saves available`);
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
      movementFrozenUntil = performance.now() + 1000; // Freeze movement for 1 second
      BuildingLimits.resetCounts();
      updateAllBuildCounters();
      timebarT0 = null;
      t0 = null;
      savedTodElapsedMs = null;
      dayLabelCache = '1';
      if (valDays) valDays.textContent = '1';
      
      // Start resource generation
      if (ResourceGeneration) {
        ResourceGeneration.start();
      }
      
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
      // Update resource UI after loading save
      resourceUIManager.updateAll(resources, { force: true, animate: false });
      resourceUIManager.updateResource('wave', waveLevel, { force: true, animate: false });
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

    debug('[Settings] Menu opened - game paused');

    // Update button visibility
    if (btnSettings) btnSettings.style.opacity = '0.5';
  }

  function closeSettingsMenu() {
    const settingsMenu = document.getElementById('settings-menu');
    if (!settingsMenu) return;

    settingsMenu.style.display = 'none';
    settingsMenu.classList.remove('active');
    timePaused = false; // Resume the game

    debug('[Settings] Menu closed - game resumed');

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

          debug('[Settings] Game saved successfully');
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

        // Reset camera and player position (10 tiles from bottom-left)
        worldX = 0;
        worldY = 0;
        playerWorldX = 10 * CONST.TILE_SIZE;
        playerWorldY = CONST.WORLD_ROWS * CONST.TILE_SIZE - 10 * CONST.TILE_SIZE;

        // Close settings menu
        closeSettingsMenu();

        debug('[Settings] Exited to main menu');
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
  // Time cycle constants imported from modules/constants.js
  function updateTimebar(nowMs) {
    const ui = { timebar, timebarFill, timebarCenter, timebarNight };
    return TB_updateTimebar(ui, nowMs, timebarT0, CONST.CYCLE_MS);
  }
  function updateWorldTOD(nowMs) {
    const ui = { todOverlay, tilesEl, debugHud };
    return TB_updateWorldTOD(ui, nowMs, t0, { CYCLE_MS: CONST.CYCLE_MS, FADE_MS: CONST.FADE_MS, showTodDebug: false });
  }

  function updateDayUI(nowMs) {
    if (!valDays) return;
    let label = '1';
    if (t0 !== null && Number.isFinite(t0)) {
      const elapsed = Math.max(0, nowMs - t0);
      const day = Math.max(1, Math.floor(elapsed / CONST.CYCLE_MS) + 1);
      label = day.toLocaleString('en-US');
    }
    if (label !== dayLabelCache) {
      dayLabelCache = label;
      valDays.textContent = label;
    }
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
    const treeOffset = tileSize * 2; // Move trees 2 tiles OUTWARD into OOB area
    
    // TOP EDGE: Trees 2 tiles beyond boundary into OOB (y = -tileSize * 2)
    for (let x = 0; x < worldW; x += spacing) {
      const rx = x + (Math.random() - 0.5) * tileSize * 0.5;
      spawnTreeAt(rx, -treeOffset, true);
    }
    const topCount = natureNodes.length - beforeCount;
    
    // BOTTOM EDGE: Trees 2 tiles beyond boundary into OOB (y = worldH + tileSize * 2)
    for (let x = 0; x < worldW; x += spacing) {
      const rx = x + (Math.random() - 0.5) * tileSize * 0.5;
      spawnTreeAt(rx, worldH + treeOffset, true);
    }
    const bottomCount = natureNodes.length - beforeCount - topCount;
    
    // LEFT EDGE: Trees 2 tiles beyond boundary into OOB (x = -tileSize * 2)
    const leftStart = natureNodes.length;
    for (let y = 0; y < worldH; y += spacing) {
      const ry = y + (Math.random() - 0.5) * tileSize * 0.5;
      spawnTreeAt(-treeOffset, ry, true);
    }
    const leftCount = natureNodes.length - leftStart;
    
    // RIGHT EDGE: Trees 2 tiles beyond boundary into OOB (x = worldW + tileSize * 2)
    const rightStart = natureNodes.length;
    for (let y = 0; y < worldH; y += spacing) {
      const ry = y + (Math.random() - 0.5) * tileSize * 0.5;
      spawnTreeAt(worldW + treeOffset, ry, true);
    }
    const rightCount = natureNodes.length - rightStart;
    
    debug(`[OOB] Spawned ${natureNodes.length - beforeCount} OOB trees at world boundary: top=${topCount}, bottom=${bottomCount}, left=${leftCount}, right=${rightCount}`);
    debug(`[OOB] World boundary: 0 to ${worldW}px (${CONST.WORLD_COLS} tiles)`);
    
    // Spawn invisible wall colliders along the edges to seal gaps between trees
    spawnInvisibleEdgeWalls();
    
    // Invalidate query caches after spawning many entities
    invalidateECSCaches();
  }
  
  // Spawn invisible wall buildings at world edges to seal gaps between OOB trees
  // Creates actual wall buildings but invisible and indestructible
  function spawnInvisibleEdgeWalls() {
    const worldW = CONST.WORLD_COLS * tileSize;
    const worldH = CONST.WORLD_ROWS * tileSize;
    let wallCount = 0;
    
    // Helper to spawn a single invisible wall (DOM-free for performance)
    function spawnInvisibleWall(worldX, worldY) {
      const eid = ecsCreateEntity();
      TypeKind.set(eid, 'invisible-barrier');
      PositionX.set(eid, worldX);
      PositionY.set(eid, worldY);
      
      // Collision - Minimal radius to prevent sprite center crossing
      Has.Collider.add(eid);
      // Match player radius so collision happens right at boundary
      const collisionRadius = CONST.PLAYER_CORE_R; // 18px - allows walking to edge
      ColliderCoreR.set(eid, collisionRadius);
      
      // Add to spatial hash for efficient collision queries
      upsertCollider(eid, { eid, x: worldX, y: worldY, r: collisionRadius, kind: 'invisible-barrier' });
      
      return eid;
    }
    
    // Place barriers EXACTLY AT world boundary - prevents sprite centers from crossing
    // Optimized: 1-tile spacing with minimal collision radius
    const spacing = tileSize; // 1-tile spacing (40px) with 18px radius ensures coverage
    
    // TOP EDGE: Barriers exactly at y=0 (world boundary)
    for (let x = 0; x <= worldW; x += spacing) {
      spawnInvisibleWall(x, 0);
      wallCount++;
    }
    
    // BOTTOM EDGE: Barriers exactly at y=worldH (world boundary)
    for (let x = 0; x <= worldW; x += spacing) {
      spawnInvisibleWall(x, worldH);
      wallCount++;
    }
    
    // LEFT EDGE: Barriers exactly at x=0 (world boundary)
    for (let y = 0; y <= worldH; y += spacing) {
      spawnInvisibleWall(0, y);
      wallCount++;
    }
    
    // RIGHT EDGE: Barriers exactly at x=worldW (world boundary)
    for (let y = 0; y <= worldH; y += spacing) {
      spawnInvisibleWall(worldW, y);
      wallCount++;
    }
    
    debug(`[OOB] Spawned ${wallCount} invisible barrier walls to seal boundary`);
  }

  function spawnTreeAt(x, y, isOOB = false, playerPlaced = false) {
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
    // Tree dimensions - OOB trees are much larger for visual impact
    const sz = isOOB 
      ? Math.max(1, Math.round(tileSize * 6.0))  // OOB trees: 6x tile size (huge!)
      : Math.max(1, Math.round(tileSize * 1.5)); // Regular trees: 1.5x tile size
    el.style.width = `${sz}px`;
    el.style.height = `${sz}px`;
    
    // OOB border trees: larger collision to match visual size and act as barriers
    // Regular trees use normal collision
    const coreR = isOOB 
      ? tileSize * 2.5  // OOB trees: large collision (2.5 tiles radius = 5 tile diameter)
      : sz * CONST.TREE_CORE_FACTOR * CONST.CORE_PHYSICAL_SCALE;
    
    ColliderCoreR.set(eid, coreR);
    
    // Store OOB flag and playerPlaced flag on element for easy lookup
    if (isOOB) {
      el.dataset.isOOB = 'true';
    }
    if (playerPlaced) {
      el.dataset.playerPlaced = 'true';
    }
    
    natureNodes.push({ type: 'tree', x, y, el, eid, coreR, isOOB, size: sz, isBorder: isOOB, playerPlaced });

    Has.Collider.add(eid);
    upsertCollider(eid, { eid, x, y, r: coreR, kind: 'tree' });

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

    if (Has.Collider) {
      for (const eid of Has.Collider) {
        upsertCollider(eid);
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
    
    perfSystem.start('collision');
    const collisionStart = performance.now();
    
    let x = px, y = py;
    const checkRadius = tileSize * 8; // Only check entities within 8 tiles
    
    for (let iter = 0; iter < 2; iter++) { // two passes to reduce tunneling
      // Use spatial hash for O(1) proximity queries (no fallback - always efficient!)
      const nearby = collisionHash ? collisionHash.query(x, y, checkRadius) : [];
      
      // Process only nearby entities (spatial hash optimization)
      for (const entry of nearby) {
        const eid = entry.eid;
        const core = ColliderCoreR.get(eid);
        const ex = PositionX.get(eid);
        const ey = PositionY.get(eid);
        const kind = TypeKind.get(eid);
        
        // Defensive checks: skip invalid entities
        if (typeof core !== 'number' || typeof ex !== 'number' || typeof ey !== 'number') continue;
        if (!kind) continue; // Skip entities without type (corrupted data)
        
        const isBuilding = kind !== 'tree' && kind !== 'stone';
        const isZombie = kind === 'zombie';
        const isInvisibleBarrier = kind === 'invisible-barrier';
        // Doors and slow traps are passable for players (zombies collide with doors, slow traps slow zombies)
        const isDoor = kind === 'door';
        const isSlowTrap = kind === 'slowtrap';
        
        // Check if this is an OOB border tree (100% collision, no penetration)
        const el = SpriteEl.get(eid);
        const isOOBTree = kind === 'tree' && el?.dataset?.isOOB === 'true';
        
        // Buildings & zombies & invisible barriers: solid collision (0% penetration). 
        // OOB border trees: solid collision (0% penetration).
        // Regular nature: soft collision (12% penetration). 
        // Doors & slow traps: 100% passable for players
        const allowPen = (isDoor || isSlowTrap) ? 1 : ((isBuilding || isOOBTree || isInvisibleBarrier) ? 0 : CONST.ALLOW_PEN_FRAC);
        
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
          if (LOGGER_DEV && isZombie && push > 0.1) {
            debug(`[Collision] Zombie collision: dist=${dist.toFixed(1)}, required=${required.toFixed(1)}, push=${push.toFixed(1)}, core=${core}`);
          }
        }
      }
    }
    
    perfSystem.record('collisionTime', performance.now() - collisionStart);
    perfSystem.end('collision');
    return { x, y };
  }

  function stepMovement(now, dt) {
    if (!dt || dt === 0) return;
    
    // Don't allow movement when dead
    if (DeathRespawnSystem && DeathRespawnSystem.isDead && DeathRespawnSystem.isDead()) {
      return;
    }
    
    let vx = 0, vy = 0;
    const anyInput = (inputDir.x !== 0 || inputDir.y !== 0);
    if (anyInput) {
      // Normalize diagonal movement to prevent faster diagonal speed
      let dirX = inputDir.x;
      let dirY = inputDir.y;
      const magnitude = Math.sqrt(dirX * dirX + dirY * dirY);
      if (magnitude > 0) {
        dirX /= magnitude;
        dirY /= magnitude;
      }
      vx = dirX * baseSpeedPps;
      vy = dirY * baseSpeedPps;
      lastMoveDir.x = dirX; lastMoveDir.y = dirY;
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
    // Resolve collisions with trees/stones and invisible barriers
    const resolved = resolveSoftCollisions(clampedX, clampedY);
    
    playerWorldX = resolved.x;
    playerWorldY = resolved.y;
    // Camera follows player, can show beyond world to reveal OOB
    worldX = playerWorldX - viewW / 2;
    worldY = playerWorldY - viewH / 2;
    Camera.clampCamera();
    Camera.updateEntitiesTransform();
    
    // Update tower range indicator position if visible
    if (TowerRangeIndicator) {
      guardCall(TowerRangeIndicator, 'updatePosition');
    }
  }

  // Culling: track which entities are visible
  let visibleNatureNodes = new Set();
  let lastCullTime = 0;
  const CULL_INTERVAL_MS = 100; // Cull every 100ms instead of every frame
  
  function cullEntities(now) {
    if (now - lastCullTime < CULL_INTERVAL_MS) return;
    lastCullTime = now;
    
    perfSystem.start('culling');
    const cullStart = performance.now();
    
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
    
    perfSystem.record('cullTime', performance.now() - cullStart);
    perfSystem.end('culling');
  }

  function frame(now) {
    try {
      const nowPerf = now;
      const frameStartTime = nowPerf;
      
      // Frame rate limiting: cap at 120 FPS
      const timeSinceLastFrame = nowPerf - lastFrameTime;
      if (timeSinceLastFrame < MIN_FRAME_TIME) {
        // Not enough time passed, skip this frame but still request next one
        requestAnimationFrame(frame);
        return;
      }
      lastFrameTime = nowPerf;
      
      const nowWall = Date.now();

      // Track frame timing for performance monitoring
      perfSystem.tickFrame(nowPerf);
      perfSystem.start('frame');

      // FPS monitoring
      fpsMonitor.tick(nowPerf);

      if (gameStarted) {
        if (timebar && timebarT0 === null) timebarT0 = nowPerf;
        if (t0 === null) {
          if (savedTodElapsedMs !== null && Number.isFinite(savedTodElapsedMs)) {
            t0 = Math.max(0, nowWall - savedTodElapsedMs);
            savedTodElapsedMs = null;
          } else {
            t0 = nowWall;
          }
        }
      }

      // Calculate dt once for this frame
      let frameDt = 0;
      if (lastTimestamp != null) {
        frameDt = Math.max(0, (nowPerf - lastTimestamp) / 1000);
      }
      lastTimestamp = nowPerf;

      perfSystem.start('movement');
      const movementStart = performance.now();
      try {
        stepMovement(nowPerf, frameDt);
        updatePlayerDom();
        checkGrid17ExclusionZone(); // Check if player entered Grid 17 zone
        guardCall(Harvesting, 'updateSwing');
        guardCall(Hands, 'update', nowPerf);
        guardCall(WeaponArcIndicator, 'update'); // Update weapon arc indicator
        guardCall(ArrowProjectile, 'update', nowPerf); // Update arrow projectiles
        guardCall(BombProjectile, 'update', nowPerf); // Update bomb projectiles
      } catch (err) {
        error('[Frame] Movement subsystem error:', err);
      }
      perfSystem.record('movementTime', performance.now() - movementStart);
      perfSystem.end('movement');

      perfSystem.start('tiles');
      try {
        WT.updateTilesPosition();
      } catch (err) {
        error('[Frame] Tiles subsystem error:', err);
      }
      perfSystem.end('tiles');

      perfSystem.start('minimap');
      try {
        WT.updateMinimapPosition(playerWorldX, playerWorldY);
      } catch (err) {
        error('[Frame] Minimap subsystem error:', err);
      }
      perfSystem.end('minimap');

      // Update build ghost position when camera moves
      if (BuildCtrl && typeof BuildCtrl.updateGhostPosition === 'function') {
        guardCall(BuildCtrl, 'updateGhostPosition');
      }

      // Clear and render canvas tooltips
      tooltipCtx.clearRect(0, 0, tooltipCanvas.width, tooltipCanvas.height);
      if (CanvasTooltipSystem && CanvasTooltipSystem.isVisible()) {
        CanvasTooltipSystem.render(tooltipCtx, { x: worldX, y: worldY });
      }

      // Cull off-screen entities
      cullEntities(nowPerf);

      // Update tree lifecycle (regrowth)
      perfSystem.start('tree-lifecycle');
      const treeChanges = treeLifecycle.update(nowPerf);
      for (const change of treeChanges) {
        debug(`[Tree] Lifecycle update: eid=${change.eid} state=${change.state} scale=${change.scale.toFixed(2)}`);
        updateTreeVisuals(change.eid, change.scale, change.state);
      }
      perfSystem.end('tree-lifecycle');

      // Update tower targeting and rotations
      perfSystem.start('tower-targeting');
      const towerStart = performance.now();
      try {
        guardCall(TowerTargeting, 'updateTowerTargeting', nowPerf, frameDt);
        guardCall(TowerTargeting, 'updateAllTowerRotations');
      } catch (err) {
        error('[Frame] Tower targeting subsystem error:', err);
      }
      perfSystem.end('tower-targeting');

      // Update tower combat (firing and projectiles)
      perfSystem.start('tower-combat');
      try {
        // Update predicted aim positions for all towers (for accurate head rotation)
        guardCall(TowerCombat, 'updateTowerAimPositions');
        guardCall(TowerCombat, 'processTowerAttacks', nowPerf);
        guardCall(TowerCombat, 'updateProjectiles', frameDt, nowPerf, { x: playerWorldX, y: playerWorldY });
      } catch (err) {
        error('[Frame] Tower combat subsystem error:', err);
      }
      perfSystem.record('towerTime', performance.now() - towerStart);
      perfSystem.end('tower-combat');

      // Regenerate building health
      perfSystem.start('building-regen');
      try {
        guardCall(BuildingHealthSys, 'regenerateBuildings', frameDt, nowPerf);
      } catch (err) {
        error('[Frame] Building health subsystem error:', err);
      }
      perfSystem.end('building-regen');

      // Regenerate player health
      if (playerHealth < playerMaxHealth) {
        const timeSinceDamage = nowPerf - playerLastDamageTime;
        if (timeSinceDamage >= PLAYER_REGEN_DELAY) {
          const regenAmount = PLAYER_REGEN_RATE * frameDt;
          playerHealth = Math.min(playerMaxHealth, playerHealth + regenAmount);
          
          // Update health bars
          const healthPct = (playerHealth / playerMaxHealth) * 100;
          if (healthbarFill) {
            healthbarFill.style.width = `${healthPct}%`;
          }
          const playerHealthbarFill = document.getElementById('player-healthbar-fill');
          if (playerHealthbarFill) {
            playerHealthbarFill.style.width = `${healthPct}%`;
          }
        }
      }

      // Update zombies (movement and AI)
      perfSystem.start('zombies');
      const zombieStart = performance.now();
      try {
        if (ZombieSystem && frameDt > 0) {
          const player = { x: playerWorldX, y: playerWorldY };
          // Find gold stash position (cached for performance)
          const stashBuilding = getStashBuilding();
          const goldStash = stashBuilding ? { x: stashBuilding.x, y: stashBuilding.y, eid: stashBuilding.eid } : null;

        // Damage callback when zombie attacks player
        const onZombieDamage = (damage) => {
          playerHealth = Math.max(0, playerHealth - damage);
          playerLastDamageTime = nowPerf; // Reset regen timer
          debug(`[Player] Took ${damage} damage! Health: ${playerHealth}/${playerMaxHealth}`);
          eventBus.emit(GameEvents.PLAYER_DAMAGE, { damage, health: playerHealth, maxHealth: playerMaxHealth });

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

          // Death check is handled by DeathRespawnSystem in game loop
        };

        // Damage callback when zombie attacks building (stash)
        const onBuildingDamage = (buildingEid, damage) => {
          if (LOGGER_DEV) console.log(`[App] onBuildingDamage called: buildingEid=${buildingEid}, damage=${damage}`);
          const destroyed = guardCall(BuildingHealthSys, 'damageBuilding', buildingEid, damage, nowPerf);
          if (LOGGER_DEV) console.log(`[App] damageBuilding returned: destroyed=${destroyed}`);
          if (destroyed) {
            // Remove building from game
            const kind = TypeKind.get(buildingEid);
            console.log(`[Building] ${kind} ${buildingEid} was DESTROYED!`);
            eventBus.emit(GameEvents.BUILDING_DESTROY, { eid: buildingEid, kind });
            
            // Find building in array
            const buildingIndex = buildings.findIndex(b => b.eid === buildingEid);
            if (buildingIndex !== -1) {
              const building = buildings[buildingIndex];
              const el = SpriteEl.get(buildingEid);
              
              // Notify resource generation system
              if (ResourceGeneration && (building.type === 'goldmine' || building.type === 'harvester')) {
                ResourceGeneration.onBuildingDestroyed(buildingEid);
              }
              
              // Clean up ECS components
              Has.Position.delete(buildingEid);
              PositionX.delete(buildingEid);
              PositionY.delete(buildingEid);
              Has.Sprite.delete(buildingEid);
              SpriteEl.delete(buildingEid);
              SpriteType.delete(buildingEid);
              Has.Type.delete(buildingEid);
              TypeKind.delete(buildingEid);
              Has.Collider.delete(buildingEid);
              ColliderCoreR.delete(buildingEid);
              Has.Tower.delete(buildingEid);
              
              // Clean up building health components
              BuildingHealthSys.cleanupBuilding(buildingEid);
              
              // Clean up tower targeting
              if (['cannon', 'arrow', 'melee', 'bomb', 'mage'].includes(kind)) {
                guardCall(TowerTargeting, 'unregisterTower', buildingEid);
              }
              
              // Remove from entity grid
              if (entityGrid) {
                try {
                  entityGrid.removeEntity(buildingEid);
                } catch (e) {
                  console.warn('[Building] Failed to remove from entity grid:', e);
                }
              }
              
              // Rebuild collision hash
              rebuildCollisionHash();
              
              // Remove from buildings array
              buildings.splice(buildingIndex, 1);
              
              // Clean up tooltip if exists
              try {
                if (el && el._placedTooltip) {
                  el._placedTooltip.remove();
                  el._placedTooltip = null;
                }
              } catch (err) {
                warn('[Building] Failed to cleanup tooltip:', err);
              }
              
              // Remove DOM element
              try { 
                if (el) el.remove(); 
              } catch {}
              
              console.log(`[Building] ${kind} removed. Remaining buildings: ${buildings.length}`);
              
              // Check if Gold Stash was destroyed (game over!)
              if (kind === 'stash') {
                console.log('[Building] GOLD STASH DESTROYED! Game Over!');
                if (DeathRespawnSystem && DeathRespawnSystem.onStashDestroyed) {
                  DeathRespawnSystem.onStashDestroyed();
                }
              }
            }
          }
        };

          guardCall(ZombieSystem, 'updateZombies', frameDt, player, goldStash, nowPerf, onZombieDamage, onBuildingDamage);
          // Pass viewport dimensions for render culling
          const viewW = gameMap.clientWidth;
          const viewH = gameMap.clientHeight;
          guardCall(ZombieSystem, 'renderZombies', worldX, worldY, viewW, viewH);
        }
      } catch (err) {
        error('[Frame] Zombie subsystem error:', err);
      }
      perfSystem.record('zombieTime', performance.now() - zombieStart);
      perfSystem.end('zombies');
      
      // Check for player death
      if (DeathRespawnSystem) {
        guardCall(DeathRespawnSystem, 'checkPlayerDeath');
      }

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

      if (gameStarted && !timePaused) {
        guard(true, () => updateTimebar(nowPerf), 'updateTimebar');
        guard(true, () => updateWorldTOD(nowWall), 'updateWorldTOD');
        
        // Update day/night cycle (V2)
        if (DayNightSystem && t0 !== null) {
          guardCall(DayNightSystem, 'update', nowWall, t0);
        }
      }

      if (gameStarted) {
        updateDayUI(nowWall);
      }

      perfSystem.end('frame');
      
      // Performance metrics collection
      const frameEndTime = performance.now();
      const totalFrameTime = frameEndTime - frameStartTime;
      perfSystem.record('entityCount', natureNodes.length + buildings.length + (ZombieSystem?.getActiveZombieCount?.() || 0));
      perfSystem.record('visibleEntities', visibleNatureNodes.size + buildings.length);
      
      requestAnimationFrame(frame);
    } catch (err) {
      error('[Frame] Critical error in game loop:', err);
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
  // ========================================================================
  // Event Bus Listeners - Decouple systems with event-driven architecture
  // ========================================================================
  
  // Day/Night cycle events
  eventBus.on(GameEvents.NIGHT_START, (data) => {
    if (WaveSystem) {
      guardCall(WaveSystem, 'onNightStart');
    }
  });
  
  eventBus.on(GameEvents.DAY_START, (data) => {
    // Notify wave system that new day/cycle has started
    if (WaveSystem) {
      guardCall(WaveSystem, 'onDayStart');
    }
  });
  
  // Zombie events
  eventBus.on(GameEvents.ZOMBIE_DEATH, (data) => {
    if (WaveSystem && data && data.eid) {
      guardCall(WaveSystem, 'onZombieDeath', data.eid);
    }
  });
  
  // Player events
  eventBus.on(GameEvents.PLAYER_DEATH, (data) => {
    if (ZombieSystem && ZombieSystem.killPlayerTargetingZombies) {
      ZombieSystem.killPlayerTargetingZombies();
    }
    if (WaveSystem && WaveSystem.reset) {
      WaveSystem.reset();
    }
  });
  
  // Wave events
  eventBus.on(GameEvents.WAVE_START, (data) => {
    if (LOGGER_DEV) console.log(`[Wave] Event: Wave ${data.waveNumber} started`);
    // Update UI
    const stashBuilding = buildings.find(b => b.type === 'stash');
    if (stashBuilding && stashBuilding.el && stashBuilding.el._waveButton) {
      const btn = stashBuilding.el._waveButton;
      btn.textContent = `Wave ${data.waveNumber} Active`;
      btn.classList.add('disabled');
    }
  });
  
  eventBus.on(GameEvents.WAVE_COMPLETE, (data) => {
    if (LOGGER_DEV) console.log(`[Wave] Event: Wave ${data.waveNumber} complete`);
    const stashBuilding = buildings.find(b => b.type === 'stash');
    if (stashBuilding && stashBuilding.el && stashBuilding.el._waveButton) {
      const btn = stashBuilding.el._waveButton;
      const nextWave = data.waveNumber + 1;
      btn.textContent = `Ready for Wave ${nextWave}`;
      if (stashBuilding.el._updateWaveButtonState) {
        stashBuilding.el._updateWaveButtonState();
      }
    }
  });
  
  // Building events
  eventBus.on(GameEvents.BUILDING_DESTROY, (data) => {
    if (LOGGER_DEV) console.log(`[Building] Event: Building destroyed`, data);
  });
  
  debug('[EventBus] Registered listeners for game events');
  
  // Expose architectural systems globally for debugging
  window.eventBus = eventBus;
  window.ecsManager = ecsManager;
  window.GameEvents = GameEvents;
  debug('[Architecture] Event Bus and Enhanced ECS exposed to window for debugging');
  
  WT.buildTiles();
  WT.updateTilesPosition();
  Camera.updateEntitiesTransform(); // Initialize entities transform at boot
  requestAnimationFrame(frame);

  debug('[Zombs] app.js boot complete');

  // Ready for Wave event handler
  if (entitiesEl && !entitiesEl._readyForWaveHandler) {
    entitiesEl._readyForWaveHandler = true;
    events.on(entitiesEl, 'ready-for-wave', (e) => {
      const { element: el, kind } = e.detail || {};
      if (!el || kind !== 'stash') return;
      
      if (WaveSystem) {
        const success = guardCall(WaveSystem, 'advanceWave');
        if (success && el._waveButton) {
          // Update button text to show next wave will spawn at night
          const state = guardCall(WaveSystem, 'getState');
          const nextWave = state ? state.wave : 1;
          el._waveButton.textContent = `Wave ${nextWave} at Night`;
          el._waveButton.classList.add('disabled');
          console.log(`[UI] Advanced to Wave ${nextWave}`);
        } else {
          console.log('[UI] Cannot advance wave - button clicked too early or already advanced');
        }
      }
    });
  }

  // Building sell event handler
  if (entitiesEl && !entitiesEl._buildingSellHandler) {
    entitiesEl._buildingSellHandler = true;
    events.on(entitiesEl, 'building-sell', (e) => {
      const { element: el, kind } = e.detail || {};
      if (!el) return;
      
      // Find building in buildings array by element
      const buildingIndex = buildings.findIndex(b => b.el === el);
      if (buildingIndex === -1) {
        warn('[Sell] Building not found in buildings array');
        return;
      }
      
      const building = buildings[buildingIndex];
      const eid = building.eid;
      
      debug(`[Sell] Removing building ${kind} (eid=${eid})`);
      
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
        
        // Clean up tower range indicator
        if (TowerRangeIndicator) {
          guardCall(TowerRangeIndicator, 'onTowerDestroyed', eid);
        }
        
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
          debug('[Sell] Rebuilt collision hash');
        }
      }
      
      // Remove from buildings array
      buildings.splice(buildingIndex, 1);
      
      // Remove DOM element
      try { el.remove(); } catch {}
      
      debug(`[Sell] ✓ Building removed. Remaining buildings: ${buildings.length}`);
    });
  }

  // Mouse events for harvesting (pickaxe swinging), bow charging, and tower range
  if (gameMap && !gameMap._harvestMouse) {
    gameMap._harvestMouse = true;
    events.on(gameMap, 'mousedown', (e) => {
      if (!gameStarted) return;
      if (e.button !== 0) return; // Only left mouse button
      
      // Check if we clicked on a building element
      const clickedBuilding = e.target.closest('.entity.build');
      
      if (clickedBuilding) {
        // Clicked on a building - don't harvest, the building's handler will show tooltip
        return;
      }
      
      // Clicked empty space - hide old range indicator
      if (TowerRangeIndicator) {
        guardCall(TowerRangeIndicator, 'hideRange');
      }
      
      // Check if player has bow equipped
      const selectedSlot = HandInv ? HandInv.getSlots()[HandInv.getSelectedIndex()] : null;
      const weaponType = selectedSlot ? selectedSlot.split('_')[0] : 'pickaxe';
      
      if (weaponType === 'bow' && Hands) {
        // Start bow charge animation
        guardCall(Hands, 'startBowCharge');
      } else if (weaponType === 'bomb') {
        // Bombs throw instantly on click (no swing animation)
        // Just track that mouse is down
      } else {
        // Normal harvesting/melee attack
        const facingDeg = Hands?.getFacingAngleDeg ? Hands.getFacingAngleDeg() : -90;
        guardCall(Harvesting, 'onMouseDown', facingDeg);
      }
      
      e.preventDefault();
    });
    events.on(gameMap, 'mouseup', (e) => {
      if (!gameStarted) return;
      if (e.button === 0) {
        // Check if player has bow equipped
        const selectedSlot = HandInv ? HandInv.getSlots()[HandInv.getSelectedIndex()] : null;
        const weaponType = selectedSlot ? selectedSlot.split('_')[0] : 'pickaxe';
        
        if (weaponType === 'bow' && Hands && Hands.isBowCharging && Hands.isBowCharging()) {
          // Release bow arrow
          const result = guardCall(Hands, 'releaseBowArrow');
          if (result && ArrowProjectile) {
            // Get bow tier
            const tier = HandInv ? HandInv.getSelectedTier() : 1;
            // Fire arrow projectile with charge percent
            guardCall(ArrowProjectile, 'fireArrow', result.facingDeg, tier, result.chargePercent);
            console.log('[Bow] Arrow fired at', result.chargePercent * 100 + '% charge, tier:', tier);
          }
        } else if (weaponType === 'bomb' && BombProjectile) {
          // Throw bomb instantly on mouse release
          const tier = HandInv ? HandInv.getSelectedTier() : 1;
          const facingDeg = Hands ? Hands.getFacingAngleDeg() : -90;
          guardCall(BombProjectile, 'throwBomb', facingDeg, tier, 1.0);
          console.log('[Bomb] Bomb thrown, tier:', tier);
        } else {
          // Normal harvesting mouseup
          guardCall(Harvesting, 'onMouseUp');
        }
      }
    });
  }
  // Fallback: capture mouseup anywhere
  if (!window._harvestMouseUp) {
    window._harvestMouseUp = true;
    events.on(window, 'mouseup', (e) => {
      if (!gameStarted) return;
      if (e.button === 0) {
        // Check if bow is charging and release it
        if (Hands && Hands.isBowCharging && Hands.isBowCharging()) {
          const result = guardCall(Hands, 'releaseBowArrow');
          if (result && ArrowProjectile) {
            const tier = HandInv ? HandInv.getSelectedTier() : 1;
            guardCall(ArrowProjectile, 'fireArrow', result.facingDeg, tier, result.chargePercent);
            console.log('[Bow] Arrow fired (fallback) at', result.chargePercent * 100 + '% charge, tier:', tier);
          }
        }
        guardCall(Harvesting, 'onMouseUp');
      }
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
      // Check if movement is still frozen
      if (performance.now() < movementFrozenUntil) {
        e.preventDefault(); // Prevent browser scroll but don't register movement
        return;
      }
      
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
    if (key === 'escape') {
      // Hide tower range indicator
      if (TowerRangeIndicator) {
        guardCall(TowerRangeIndicator, 'hideRange');
      }
      e.preventDefault();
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
          debug('[FPS] Monitor hidden');
        } else {
          fpsMonitor.show();
          debug('[FPS] Monitor shown');
        }
      }
      e.preventDefault();
      return;
    }
    if (key === 'p') {
      // Toggle unified performance system
      if (perfSystem.enabled) {
        perfSystem.printReport();
        perfSystem.disable();
        debug('[Performance] System disabled');
      } else {
        perfSystem.enable();
        perfSystem.reset();
        debug('[Performance] System enabled - press P again to see report');
      }
      e.preventDefault();
      return;
    }
    if (key === 'l') {
      // Logger statistics and controls
      if (e.shiftKey) {
        // Shift+L: Export logs to clipboard
        logger.exportToClipboard().then(success => {
          if (success) {
            console.log('[Logger] ✅ Logs copied to clipboard');
          }
        });
      } else if (e.ctrlKey) {
        // Ctrl+L: Download logs
        logger.downloadLogs();
      } else {
        // L: Show logger statistics
        logger.printStats();
      }
      e.preventDefault();
      return;
    }
    if (key === 'g') {
      // G: Show game state
      gameState.printState();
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
    // Build mode hotkeys 1-9 for building selection
    if (/^[1-9]$/.test(key) && mode === 'build') {
      const n = parseInt(key, 10);
      // Map to first 9 build slots excluding harvester and stash
      const all = Array.from(buildMenu.querySelectorAll('.build-slot'));
      const filtered = all.filter(el => !el.classList.contains('harvester') && !el.classList.contains('stash'));
      const idx = Math.max(0, Math.min(filtered.length - 1, n - 1));
      const slot = filtered[idx];
      if (!slot) {
        e.preventDefault();
        return;
      }
      // Determine kind from class list
      const kinds = ['wall','door','slowtrap','crafting','arrow','cannon','melee','bomb','mage','goldmine','harvester','stash'];
      let kind = '';
      for (const k of kinds) { if (slot.classList.contains(k)) { kind = k; break; } }
      if (!kind) {
        e.preventDefault();
        return;
      }
      // Gating
      if (!stashPlaced && kind !== 'stash') { 
        warn('Place your Gold Stash first'); 
        e.preventDefault();
        return; 
      }
      // Highlight and begin placement
      all.forEach(el => el.classList.remove('selected'));
      slot.classList.add('selected');
      guardCall(BuildCtrl, 'beginPlacement', kind);
      e.preventDefault();
      return;
    }
    // Combat mode inventory hotkeys 1-7 to select inventory slot
    if (/^[1-7]$/.test(key) && mode === 'combat') {
      const n = parseInt(key, 10) - 1; // 0..6
      guardCall(HandInv, 'selectSlot', n);
      selectedInvIndex = Math.max(0, Math.min(6, n));
      e.preventDefault();
      return;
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
      // Give resources with events (shows notifications)
      const gains = [
        { resource: 'wood', amount: 9999 },
        { resource: 'stone', amount: 9999 },
        { resource: 'gold', amount: 9999 },
        { resource: 'tokens', amount: 9999 }
      ];
      
      for (const { resource, amount } of gains) {
        const before = resources[resource];
        resources[resource] = Math.min(250000, resources[resource] + amount);
        const actualGain = resources[resource] - before;
        
        if (actualGain > 0) {
          eventBus.emit(GameEvents.RESOURCE_GAIN, {
            resource,
            amount: actualGain,
            total: resources[resource],
            source: 'admin'
          });
        }
      }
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
      // Use build controller for placement with ghost preview
      BuildCtrl.beginPlacement('tree');
    });
  }
  if (btnPlaceStone && !btnPlaceStone._wired) {
    btnPlaceStone._wired = true;
    events.on(btnPlaceStone, 'click', () => {
      // Use build controller for placement with ghost preview
      BuildCtrl.beginPlacement('stone');
    });
  }
  if (btnExportNature && !btnExportNature._wired) {
    btnExportNature._wired = true;
    events.on(btnExportNature, 'click', () => {
      try {
        // Filter only player-placed OOB trees
        const playerTrees = natureNodes.filter(n => n.type === 'tree' && n.playerPlaced && n.isOOB);
        
        if (playerTrees.length === 0) {
          alert('No player-placed trees to export. Place some trees first!');
          return;
        }
        
        // Create export data
        const exportData = {
          timestamp: new Date().toISOString(),
          tileSize: tileSize,
          worldSize: {
            cols: CONST.WORLD_COLS,
            rows: CONST.WORLD_ROWS,
            widthPx: CONST.WORLD_COLS * tileSize,
            heightPx: CONST.WORLD_ROWS * tileSize
          },
          trees: playerTrees.map(t => ({
            x: Math.round(t.x),
            y: Math.round(t.y),
            isOOB: t.isOOB,
            playerPlaced: t.playerPlaced
          }))
        };
        
        // Convert to JSON string
        const jsonString = JSON.stringify(exportData, null, 2);
        
        // Create blob and download
        const blob = new Blob([jsonString], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `tree-positions-${Date.now()}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        debug(`[Export] Exported ${playerTrees.length} player-placed trees`);
        alert(`✅ Exported ${playerTrees.length} tree position(s) to file!`);
      } catch (e) {
        error('[Export] Failed to export trees:', e);
        alert(`❌ Error exporting trees: ${e.message}`);
      }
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
        
        debug(`[Admin] ✅ Cleared ${cleared} saved game(s)`);
        alert(`✅ Successfully cleared ${cleared} saved game(s)!`);
        
        // Refresh save dropdown if available
        if (selectSave) {
          guard(() => SaveSys.populateSaveSelect(selectSave), 'save:populate');
        }
      } catch (e) {
        error('[Admin] Failed to clear saves:', e);
        alert(`❌ Error clearing saves: ${e.message}`);
      }
    });
  }

  // Zombie Placement System
  let zombieSpawnMode = null; // null, 'player', or 'stash'
  let zombieGhost = null;

  function createZombieGhost(zombieClass) {
    const ghost = document.createElement('div');
    ghost.id = 'zombie-ghost';
    ghost.style.position = 'absolute';
    ghost.style.width = '42px'; // Match actual zombie size (ZOMBIE_SIZE = 42)
    ghost.style.height = '42px';
    ghost.style.pointerEvents = 'none';
    ghost.style.zIndex = '99'; // Above everything
    ghost.style.opacity = '0.7';
    const borderColor = zombieClass === 'player' ? '#ffff00' : (zombieClass === 'horde' ? '#ff00ff' : '#00ffff');
    ghost.style.border = '3px solid ' + borderColor; // Yellow for player, magenta for horde, cyan for stash
    ghost.style.borderRadius = '50%';
    ghost.style.backgroundColor = 'rgba(0, 0, 0, 0.3)';
    // Show correct tier: T2 for player, T3 for horde, T1 for stash
    const tier = zombieClass === 'player' ? 2 : (zombieClass === 'horde' ? 3 : 1);
    ghost.style.backgroundImage = `url('assets/zombies/green/zombie-green-t${tier}-base.svg')`;
    ghost.style.backgroundSize = '100% 100%'; // Fill container exactly
    ghost.style.backgroundRepeat = 'no-repeat';
    ghost.style.backgroundPosition = 'center';
    ghost.style.display = 'none';
    ghost.style.boxShadow = '0 0 20px ' + borderColor;
    
    // Add label with tier info
    const label = document.createElement('div');
    const className = zombieClass === 'player' ? 'PLAYER' : (zombieClass === 'horde' ? 'HORDE (10x)' : 'STASH');
    label.textContent = `${className} ZOMBIE (T${tier})`;
    label.style.position = 'absolute';
    label.style.bottom = '-20px';
    label.style.left = '50%';
    label.style.transform = 'translateX(-50%)';
    label.style.whiteSpace = 'nowrap';
    label.style.color = borderColor;
    label.style.fontWeight = 'bold';
    label.style.fontSize = '12px';
    label.style.textShadow = '0 0 4px #000';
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
    if (zombieClass === 'player' && btnSpawnBaseZombie) {
      btnSpawnBaseZombie.classList.add('active');
    } else if (zombieClass === 'stash' && btnSpawnStashZombie) {
      btnSpawnStashZombie.classList.add('active');
    } else if (zombieClass === 'horde' && btnSpawnZombieHorde) {
      btnSpawnZombieHorde.classList.add('active');
    }
    
    debug(`[Zombie] Spawn mode activated: ${zombieClass}`);
  }

  function endZombieSpawnMode() {
    if (zombieGhost && zombieGhost.parentElement) {
      zombieGhost.parentElement.removeChild(zombieGhost);
    }
    zombieGhost = null;
    
    // Deactivate buttons
    if (btnSpawnBaseZombie) btnSpawnBaseZombie.classList.remove('active');
    if (btnSpawnStashZombie) btnSpawnStashZombie.classList.remove('active');
    const btnSpawnZombieHorde = document.getElementById('btn-spawn-zombie-horde');
    if (btnSpawnZombieHorde) btnSpawnZombieHorde.classList.remove('active');
    
    if (zombieSpawnMode) {
      debug(`[Zombie] Spawn mode deactivated: ${zombieSpawnMode}`);
    }
    zombieSpawnMode = null;
  }

  function updateZombieGhost(e) {
    if (!zombieSpawnMode || !zombieGhost) return;
    
    const rect = gameMap.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    zombieGhost.style.display = 'block';
    zombieGhost.style.left = `${mouseX - 21}px`; // Center 42px ghost (42/2 = 21)
    zombieGhost.style.top = `${mouseY - 21}px`;
  }

  function spawnZombieAtMouse(e) {
    if (!zombieSpawnMode || !ZombieSystem) return;
    
    const rect = gameMap.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    // Convert screen to world coordinates
    const worldSpawnX = worldX + mouseX;
    const worldSpawnY = worldY + mouseY;
    
    // Horde mode: spawn 10 zombies in a circle
    if (zombieSpawnMode === 'horde') {
      const hordeSize = 10;
      const spawnRadius = tileSize * 3; // 3 tiles radius
      const angleStep = (Math.PI * 2) / hordeSize;
      
      for (let i = 0; i < hordeSize; i++) {
        const angle = i * angleStep;
        const spawnX = worldSpawnX + Math.cos(angle) * spawnRadius;
        const spawnY = worldSpawnY + Math.sin(angle) * spawnRadius;
        
        // Spawn T3 green stash-targeting zombies
        const eid = ZombieSystem.spawnZombie(spawnX, spawnY, 'stash', 'green', 3);
        if (LOGGER_DEV) {
          debug(`[Horde] Spawned T3 stash zombie ${i + 1}/${hordeSize} at (${Math.round(spawnX)}, ${Math.round(spawnY)}) - eid=${eid}`);
        }
      }
      
      console.log(`[Horde] Spawned ${hordeSize} T3 green stash-targeting zombies at world (${worldSpawnX.toFixed(0)}, ${worldSpawnY.toFixed(0)})`);
    } else {
      // Single zombie spawn
      // Player zombies: T2 green, Stash zombies: T1 green (default wave zombies)
      const color = 'green';
      const tier = zombieSpawnMode === 'player' ? 2 : 1;
      const eid = ZombieSystem.spawnZombie(worldSpawnX, worldSpawnY, zombieSpawnMode, color, tier);
      
      const className = zombieSpawnMode === 'player' ? 'player zombie' : 'stash zombie';
      console.log(`[Zombie] Spawned ${className} (T${tier} ${color}) at world (${worldSpawnX.toFixed(0)}, ${worldSpawnY.toFixed(0)}) - eid=${eid}`);
    }
    
    // Rebuild collision hash to include the new zombie(s)
    rebuildCollisionHash();
    
    // Optionally keep spawn mode active for continuous spawning
    // endZombieSpawnMode(); // Uncomment to auto-exit after one spawn
  }

  // Wire up zombie spawn buttons
  if (btnSpawnBaseZombie) {
    btnSpawnBaseZombie.addEventListener('click', () => {
      if (zombieSpawnMode === 'player') {
        endZombieSpawnMode();
      } else {
        startZombieSpawnMode('player');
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

  // Horde spawn button - activates horde spawn mode (LMB to spawn 10 T3 stash zombies)
  const btnSpawnZombieHorde = document.getElementById('btn-spawn-zombie-horde');
  if (btnSpawnZombieHorde) {
    btnSpawnZombieHorde.addEventListener('click', () => {
      if (zombieSpawnMode === 'horde') {
        endZombieSpawnMode();
      } else {
        startZombieSpawnMode('horde');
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
