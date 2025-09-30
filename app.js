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
import { setEntityElAssetForKind, setWallElAsset, composeGoldmine, composeMage, composeBomb, composeArrow, composeCannon, composeMelee } from './modules/dom-sprites.js';
import { initAdminTools } from './modules/admin-tools.js';
import { initHands } from './modules/hands.js';
import { initHandheldInventory } from './modules/handheld-inventory.js';
import { initHarvesting } from './modules/harvesting.js';
import { updateTimebar as TB_updateTimebar, updateWorldTOD as TB_updateWorldTOD } from './modules/timebar.js';

import { DEV as LOGGER_DEV, guardCall, guard, debug, warn } from './modules/logger.js';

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
  // Dev flag + logger
  try { window.__DEV__ = LOGGER_DEV; } catch {}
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
      gridIndicatorEl._t = setTimeout(() => { try { gridIndicatorEl.style.opacity = '0'; } catch {} }, 900);
    } catch {}
  }
  // Disable browser context menu within the game map area
  try {
    if (gameMap && !gameMap._ctxMenuBlocked) {
      gameMap._ctxMenuBlocked = true;
      gameMap.addEventListener('contextmenu', (e) => { e.preventDefault(); });
    }
  } catch {}
  // Fallback: capture phase blocker if event originates inside .game-map
  try {
    if (!window._globalCtxMenuBlocked) {
      window._globalCtxMenuBlocked = true;
      document.addEventListener('contextmenu', (e) => {
        try {
          if (gameMap && gameMap.contains(e.target)) {
            e.preventDefault();
          }
        } catch {}
      }, { capture: true });
    }
  } catch {}
  // Hide debug overlays (purple crosshair and bounds box)
  try { if (crosshair) crosshair.style.display = 'none'; } catch {}
  try { if (debugBounds) debugBounds.style.display = 'none'; } catch {}
  // Resources UI
  const valWood = document.getElementById('val-wood');
  const valStone = document.getElementById('val-stone');
  const valGold = document.getElementById('val-gold');
  const valTokens = document.getElementById('val-tokens');
  const valWave = document.getElementById('val-wave');

  // World/grid config
  const TARGET_COLS = 40;
  const TARGET_ROWS = 20;
  const WORLD_COLS = 408; // World dimensions
  const WORLD_ROWS = 408; // (grass has 12-tile horizontal offset handled in OOB mask)
  const BUFFER = 5;
  const GRASS_SRC = 'assets/map/map-grass.png?v=2';
  const GRASS_OOB_SRC = 'assets/map/map-grass-oob.png?v=1';
  let tileSize = 40;
  // Placement grid size (can be calibrated independently of world tile size)
  let placementGridSize = tileSize;
  let viewportCols = TARGET_COLS + BUFFER * 2;
  let viewportRows = TARGET_ROWS + BUFFER * 2;
  let tiles = [];

  // Game state
  let gameStarted = false;
  let mode = 'combat';
  let worldX = 0, worldY = 0;
  // Spawn player at specific coordinates
  let playerWorldX = 885;
  let playerWorldY = 14975;
  const resources = { wood: 20, stone: 20, gold: 0, tokens: 0 };
  let waveLevel = 0;
  let stashPlaced = false;
  const buildings = [];
  // Nature nodes (trees and stones)
  const natureNodes = []; // {type:'tree'|'stone', x:number, y:number, el:HTMLElement, eid:number, coreR:number}
  // Inventory state (7 slots, slot 0 = pickaxe)
  const INVENTORY_SIZE = 7;
  let selectedInvIndex = 0;
  let timePaused = false;

  // --- Nature (trees/stones) spawning like the perfect example ---
  const TREE_CORE_FACTOR = 0.22;
  const STONE_CORE_FACTOR = 0.28;
  const CORE_PHYSICAL_SCALE = 1.25;
  const PLAYER_CORE_R = 18; // player's soft collision radius (px)
  const NATURE_GRID_COLS = 5;
  const NATURE_GRID_ROWS = 4;
  const TREES_PER_CELL = 15;
  const STONES_PER_CELL = 15;
  const NATURE_PAD_PCT = 0.08; // padding from cell edges

  function ecsCreateNatureNode(type, cx, cy, el) {
    const eid = ecsCreateEntity();
    // Position (center)
    Has.Position.add(eid);
    PositionX[eid] = cx; PositionY[eid] = cy;
    // Sprite element reference
    Has.Sprite.add(eid);
    SpriteEl[eid] = el;
    // Collider core radius set in layout
    Has.Collider.add(eid);
    // Harvestable
    Has.Harvestable.add(eid);
    HarvestableHits[eid] = 10;
    HarvestableYieldKind[eid] = (type === 'tree') ? 'wood' : 'stone';
    HarvestableYieldPerHit[eid] = 1;
    // Type
    Has.Type.add(eid);
    TypeKind[eid] = type;
    return eid;
  }

  function layoutNatureNodes() {
    const treeSizePx = Math.max(8, Math.round(tileSize * 4));
    const stoneSizePx = Math.max(8, Math.round(tileSize * 3));
    ensureEntityGrid();
    for (const n of natureNodes) {
      const size = (n.type === 'tree') ? treeSizePx : stoneSizePx;
      const coreFactor = (n.type === 'tree') ? TREE_CORE_FACTOR : STONE_CORE_FACTOR;
      n.el.style.width = `${size}px`;
      n.el.style.height = `${size}px`;
      n.el.style.left = `${Math.round(n.x - size / 2)}px`;
      n.el.style.top = `${Math.round(n.y - size / 2)}px`;
      n.coreR = Math.round(size * coreFactor * CORE_PHYSICAL_SCALE);
      ColliderCoreR[n.eid] = n.coreR;
      if (entityGrid) {
        const sz = getGridSizeForType(n.type) || { width: 1, height: 1 };
        guardCall(entityGrid, 'updateEntityByXY', n.eid, n.x, n.y, sz);
      }
    }
  }

  function spawnNatureNodes() {
    const worldW = WORLD_COLS * tileSize;
    const worldH = WORLD_ROWS * tileSize;
    const padX = Math.round(worldW / NATURE_GRID_COLS * NATURE_PAD_PCT);
    const padY = Math.round(worldH / NATURE_GRID_ROWS * NATURE_PAD_PCT);
    const cellW = worldW / NATURE_GRID_COLS;
    const cellH = worldH / NATURE_GRID_ROWS;

    // Helpers
    const rand = (a, b) => a + Math.random() * (b - a);
    const tooClose = (x, y, minDist) => natureNodes.some(n => Math.hypot(x - n.x, y - n.y) < minDist);
    const pushNodeInCell = (type, c, r) => {
      const x0 = c * cellW + padX;
      const y0 = r * cellH + padY;
      const x1 = (c + 1) * cellW - padX;
      const y1 = (r + 1) * cellH - padY;
      const MIN_DIST = Math.max(8, Math.min(cellW, cellH) * 0.10);
      let tries = 0, x = 0, y = 0;
      do { x = Math.round(rand(x0, x1)); y = Math.round(rand(y0, y1)); tries++; } while (tries < 25 && tooClose(x, y, MIN_DIST));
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
      const cx = Math.round(rand(x0, x1));
      const cy = Math.round(rand(y0, y1));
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
        } while (tries < 25 && (tooClose(ax, ay, MIN_DIST) || tooClose(ax, ay, MIN_DIST_CLUSTER)));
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

    // Clear previous nodes
    for (const n of natureNodes) { if (n.el && n.el.parentElement) n.el.parentElement.removeChild(n.el); }
    natureNodes.length = 0;

    for (let r = 0; r < NATURE_GRID_ROWS; r++) {
      for (let c = 0; c < NATURE_GRID_COLS; c++) {
        // Trees as groves
        let placedTrees = 0;
        while (placedTrees < TREES_PER_CELL) placedTrees += pushTreeGroveInCell(c, r, TREES_PER_CELL - placedTrees);
        // Stones as individuals
        for (let i = 0; i < STONES_PER_CELL; i++) pushNodeInCell('stone', c, r);
      }
    }
    layoutNatureNodes();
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
  const GLIDE_DURATION_MS = 500;
  const GLIDE_START_MULT = 0.6;

  // ECS occupancy grid
  let entityGrid = null;
  function ensureEntityGrid() {
    const worldW = WORLD_COLS * tileSize;
    const worldH = WORLD_ROWS * tileSize;
    if (!entityGrid || entityGrid.getCellSize() !== tileSize || entityGrid.width !== worldW || entityGrid.height !== worldH) {
      entityGrid = new EntityGrid(worldW, worldH, tileSize);
    }
  }

  function computeTileSizeAndGrid() {
    const desiredRows = TARGET_ROWS + BUFFER * 2;
    const fixed = 40; // exact tile size parity with game.js
    if (fixed !== tileSize) { tileSize = fixed; ensureEntityGrid(); }
    viewportRows = desiredRows;
    viewportCols = TARGET_COLS + BUFFER * 2;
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
    WORLD_COLS, WORLD_ROWS, BUFFER,
    tileSizeRef: () => tileSize,
    getWorldX: () => worldX,
    getWorldY: () => worldY,
    GRASS_SRC,
    GRASS_OOB_SRC,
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
  window.addEventListener('keyup', (e) => {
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
      glideEndTime = performance.now() + GLIDE_DURATION_MS;
      glideStartSpeedPps = baseSpeedPps * GLIDE_START_MULT;
    }
  });

  // Harvesting system (pickaxe swinging and resource collection)
  const Harvesting = initHarvesting({
    playerWorldXRef: () => playerWorldX,
    playerWorldYRef: () => playerWorldY,
    tileSizeRef: () => tileSize,
    getMode: () => mode,
    getEquippedItem: () => {
      // Get currently selected inventory slot item
      const slots = inventory?.querySelectorAll('.inv-slot');
      if (!slots || selectedInvIndex < 0 || selectedInvIndex >= slots.length) return null;
      // Check if pickaxe is equipped (slot 0 has pickaxe by default)
      return selectedInvIndex === 0 ? 'pickaxe' : null;
    },
    addResource: (kind, amount) => {
      guard(true, () => {
        resources[kind] = (resources[kind] || 0) + amount;
        guardCall(RU, 'updateResourceUI', resources);
      }, 'harvesting:addResource');
    },
  });

  // Hands (held sprite following the mouse)
  const HELD_HANDS_SRC = 'assets/ui/handheld inventory/hands/player-pickaxe-t1-2.svg';
  const Hands = initHands({ 
    playerEl, 
    gameMap, 
    tileSizeRef: () => tileSize, 
    getMode: () => mode,
    getSwingState: () => Harvesting.getSwingState(),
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
      WORLD_COLS, WORLD_ROWS, tileSize: placementGridSize,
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
    if (kind === 'goldmine') {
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
    entitiesEl.appendChild(el);
    // ECS registration
    const cx = qx + qw/2;
    const cy = qy + qh/2;
    const eid = ecsCreateEntity();
    // ...
    buildings.push({ type: kind, x: cx, y: cy, eid, el, yaw: yawDeg });
    // Register into occupancy grid so future placements can't overlap
    ensureEntityGrid();
    guardCall(entityGrid, 'updateEntityByXY', eid, cx, cy, sz);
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
    setMode: (m) => { try { UI.applyMode(m); } catch {} },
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
      try { if (typeof canPlace === 'function' && !canPlace(kind)) { console.warn('Place your Gold Stash first'); return; } } catch {}
      if (kind === 'stash') {
        // Enforce only one Gold Stash per world
        if (stashPlaced) { console.warn('[Build] Only one Gold Stash is allowed.'); return; }
        placeEntity('stash', x, y, yawDeg);
        stashPlaced = true;
        try { UI.updateBuildMenuGating(); } catch {}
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
    modeToggle.addEventListener('click', () => {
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

  // Landing screen wiring: hide on Play, then enable gameplay
  initLanding({
    onStart: () => {
      // Reset session state on start
      stashPlaced = false;
      buildings.length = 0;
      if (entitiesEl) { entitiesEl.innerHTML = ''; }
      gameStarted = true;
      // Spawn OOB border trees for collision
      spawnOOBTrees();
      // Ensure tiles and HUD are visible and updated
      computeTileSizeAndGrid();
      // Center camera on player so placement distance gate uses player's vicinity
      {
        const viewW = gameMap.clientWidth;
        const viewH = gameMap.clientHeight;
        worldX = playerWorldX - viewW / 2;
        worldY = playerWorldY - viewH / 2;
        clampCamera();
        if (entitiesEl) {
          const tx = Math.round(-worldX);
          const ty = Math.round(-worldY);
          entitiesEl.style.transform = `translate(${tx}px, ${ty}px)`;
        }
      }
      WT.buildTiles();
      WT.updateTilesPosition();
      if (playerEl) playerEl.style.display = 'block';
      RU_updateResourceUI({ valWood, valStone, valGold, valTokens, valWave }, resources, waveLevel);
      // Re-assert mode/UI sync after landing screen hides
      guardCall(UI, 'applyMode', mode);
      // Spawn nature after world is visible
      spawnNatureNodes();
    }
  });

  // Timebar/TOD loop
  let timebarT0 = null;
  let t0 = null;
  const CYCLE_MS = 120000;
  const FADE_MS = 10000;
  function updateTimebar(nowMs) {
    const ui = { timebar, timebarFill, timebarCenter, timebarNight };
    return TB_updateTimebar(ui, nowMs, timebarT0, CYCLE_MS);
  }
  function updateWorldTOD(nowMs) {
    const ui = { todOverlay, tilesEl, debugHud };
    return TB_updateWorldTOD(ui, nowMs, t0, { CYCLE_MS, FADE_MS, showTodDebug: false });
  }

  function clampCamera() {
    // Allow camera to extend beyond world to show OOB
    const viewW = gameMap.clientWidth;
    const viewH = gameMap.clientHeight;
    const worldW = WORLD_COLS * tileSize;
    const worldH = WORLD_ROWS * tileSize;
    const overscroll = Math.min(viewW, viewH) * 0.5; // Match player overscroll
    const minX = -overscroll;
    const minY = -overscroll;
    const maxX = Math.max(0, worldW - viewW) + overscroll;
    const maxY = Math.max(0, worldH - viewH) + overscroll;
    worldX = Math.max(minX, Math.min(maxX, worldX));
    worldY = Math.max(minY, Math.min(maxY, worldY));
  }

  // Player is centered via CSS (left/top 50% and translate(-50%,-50%)).
  // Do not override transform here.
  function updatePlayerDom() { /* no-op: CSS handles centering */ }

  // Spawn trees on all OOB tiles with sparse overlaps
  function spawnOOBTrees() {
    const worldW = WORLD_COLS * tileSize;
    const worldH = WORLD_ROWS * tileSize;
    const treeSpacing = tileSize * 2; // one tree every 2 tiles
    const randomOffset = tileSize * 0.4; // slight random variation
    
    // Top border (y < 0)
    for (let x = -tileSize; x < worldW + tileSize; x += treeSpacing) {
      for (let y = -tileSize * 3; y < 0; y += treeSpacing) {
        const rx = x + (Math.random() - 0.5) * randomOffset;
        const ry = y + (Math.random() - 0.5) * randomOffset;
        spawnTreeAt(rx, ry);
      }
    }
    // Bottom border (y > worldH)
    for (let x = -tileSize; x < worldW + tileSize; x += treeSpacing) {
      for (let y = worldH; y < worldH + tileSize * 3; y += treeSpacing) {
        const rx = x + (Math.random() - 0.5) * randomOffset;
        const ry = y + (Math.random() - 0.5) * randomOffset;
        spawnTreeAt(rx, ry);
      }
    }
    // Left border (x < 0)
    for (let x = -tileSize * 3; x < 0; x += treeSpacing) {
      for (let y = -tileSize; y < worldH + tileSize; y += treeSpacing) {
        const rx = x + (Math.random() - 0.5) * randomOffset;
        const ry = y + (Math.random() - 0.5) * randomOffset;
        spawnTreeAt(rx, ry);
      }
    }
    // Right border (x > worldW)
    for (let x = worldW; x < worldW + tileSize * 3; x += treeSpacing) {
      for (let y = -tileSize; y < worldH + tileSize; y += treeSpacing) {
        const rx = x + (Math.random() - 0.5) * randomOffset;
        const ry = y + (Math.random() - 0.5) * randomOffset;
        spawnTreeAt(rx, ry);
      }
    }
    console.log(`[OOB] Spawned ${natureNodes.length} OOB trees`);
  }

  function spawnTreeAt(x, y) {
    const el = document.createElement('div');
    el.className = 'entity nature tree';
    el.style.position = 'absolute';
    el.style.backgroundImage = "url('assets/map/nature/entities-tree.svg')";
    el.style.backgroundSize = '100% 100%';
    el.style.backgroundRepeat = 'no-repeat';
    el.style.pointerEvents = 'none';
    el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
    el.style.willChange = 'transform';
    const eid = ecsCreateNatureNode('tree', x, y, el);
    // Tree dimensions and collision core
    const sz = Math.max(1, Math.round(tileSize * 1.5));
    el.style.width = `${sz}px`;
    el.style.height = `${sz}px`;
    const coreR = sz * TREE_CORE_FACTOR * CORE_PHYSICAL_SCALE;
    ColliderCoreR[eid] = coreR;
    natureNodes.push({ type: 'tree', x, y, el, eid, coreR });
    if (entitiesEl) entitiesEl.appendChild(el);
    // Position element (centered on world coords)
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.transform = 'translate(-50%, -50%)';
  }

  // Resolve soft collisions against ECS colliders; allow slight penetration for a soft feel
  function resolveSoftCollisions(px, py) {
    if (!Has.Collider || Has.Collider.size === 0) return { x: px, y: py };
    let x = px, y = py;
    const ALLOW_PEN_FRAC = 0.12; // allow ~12% core penetration (firmer)
    for (let iter = 0; iter < 2; iter++) { // two passes to reduce tunneling
      for (const eid of Has.Collider) {
        const core = ColliderCoreR[eid];
        const ex = PositionX[eid];
        const ey = PositionY[eid];
        if (typeof core !== 'number' || typeof ex !== 'number' || typeof ey !== 'number') continue;
        const dx = x - ex;
        const dy = y - ey;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const required = Math.max(1, (core + PLAYER_CORE_R) * (1 - ALLOW_PEN_FRAC));
        if (dist < required) {
          const push = (required - dist);
          const ux = dx / dist, uy = dy / dist;
          x += ux * push;
          y += uy * push;
        }
      }
    }
    return { x, y };
  }

  function stepMovement(now) {
    if (lastTimestamp == null) { lastTimestamp = now; return; }
    const dt = Math.max(0, (now - lastTimestamp) / 1000);
    lastTimestamp = now;
    let vx = 0, vy = 0;
    const anyInput = (inputDir.x !== 0 || inputDir.y !== 0);
    if (anyInput) {
      vx = inputDir.x * baseSpeedPps;
      vy = inputDir.y * baseSpeedPps;
      lastMoveDir.x = inputDir.x; lastMoveDir.y = inputDir.y;
      glideActive = false;
    } else if (glideActive) {
      const t = Math.max(0, glideEndTime - now) / GLIDE_DURATION_MS; // 1..0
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
    const worldW = WORLD_COLS * tileSize;
    const worldH = WORLD_ROWS * tileSize;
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
    clampCamera();
    // Translate world entities layer opposite camera offset (round to prevent subpixel jitter)
    if (entitiesEl) {
      const tx = Math.round(-worldX);
      const ty = Math.round(-worldY);
      entitiesEl.style.transform = `translate(${tx}px, ${ty}px)`;
    }
  }

  function frame(now) {
    if (timebar && !timebarT0) timebarT0 = now;
    if (!t0) t0 = now;
    stepMovement(now);
    updatePlayerDom();
    WT.updateTilesPosition();
    WT.updateMinimapPosition(playerWorldX, playerWorldY);
    // Update harvesting swing state
    guardCall(Harvesting, 'updateSwing');
    // Update hands with swing state
    guardCall(Hands, 'update', now);
    // Debug HUD
    if (debugHud) {
      const tileX = Math.floor(playerWorldX / tileSize);
      const tileY = Math.floor(playerWorldY / tileSize);
      const txt = `worldX=${worldX.toFixed(1)} worldY=${worldY.toFixed(1)} | playerX=${playerWorldX.toFixed(1)} playerY=${playerWorldY.toFixed(1)}\ntile=(${tileX},${tileY}) | tileSize=${tileSize} grid=${placementGridSize}\nworldBounds=(0,0) to (${WORLD_COLS * tileSize},${WORLD_ROWS * tileSize})`;
      if (debugHud.textContent !== txt) debugHud.textContent = txt;
      if (debugHud.style.whiteSpace !== 'pre-line') debugHud.style.whiteSpace = 'pre-line';
      if (debugHud.style.display !== 'block') debugHud.style.display = 'block';
    }
    if (!timePaused) {
      guard(true, () => updateTimebar(now), 'updateTimebar');
      guard(true, () => updateWorldTOD(now), 'updateWorldTOD');
    }
    requestAnimationFrame(frame);
  }

  // Resize
  window.addEventListener('resize', () => {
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
  requestAnimationFrame(frame);

  console.log('[Zombs] app.js boot complete');

  // Mouse events for harvesting (pickaxe swinging)
  if (gameMap && !gameMap._harvestMouse) {
    gameMap._harvestMouse = true;
    gameMap.addEventListener('mousedown', (e) => {
      if (!gameStarted) return;
      if (e.button !== 0) return; // Only left mouse button
      // Get current facing angle from hands
      const facingDeg = Hands?.getFacingAngleDeg ? Hands.getFacingAngleDeg() : -90;
      guardCall(Harvesting, 'onMouseDown', facingDeg);
      e.preventDefault();
    });
    gameMap.addEventListener('mouseup', (e) => {
      if (!gameStarted) return;
      if (e.button === 0) guardCall(Harvesting, 'onMouseUp');
    });
  }
  // Fallback: capture mouseup anywhere
  if (!window._harvestMouseUp) {
    window._harvestMouseUp = true;
    window.addEventListener('mouseup', (e) => {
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

  window.addEventListener('keydown', (e) => {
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
    btnPauseTime.addEventListener('click', () => { timePaused = !timePaused; btnPauseTime.classList.toggle('active', timePaused); });
  }
  if (btnGive999 && !btnGive999._wired) {
    btnGive999._wired = true;
    btnGive999.addEventListener('click', () => {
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
    btnPlaceTree.addEventListener('click', () => {
      const sizeTiles = 4; // tree 4x4
      const wx = playerWorldX;
      const wy = playerWorldY;
      spawnNatureNodeAt('tree', wx, wy);
    });
  }
  if (btnPlaceStone && !btnPlaceStone._wired) {
    btnPlaceStone._wired = true;
    btnPlaceStone.addEventListener('click', () => {
      const wx = playerWorldX;
      const wy = playerWorldY;
      spawnNatureNodeAt('stone', wx, wy);
    });
  }
});
