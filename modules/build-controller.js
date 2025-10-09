import { WALL_BASE_ASSET_SCALE } from './build-assets.js';
import { composeGoldmine, composeMage, composeBomb, composeArrow, composeCannon, composeMelee } from './dom-sprites.js';
import { guardCall, guard } from './logger-enhanced.js';
// Build Controller: manages build menu interactions, ghost placement, and placement operations
// Context-based API: does not import from game.js. You must pass dependencies explicitly.

export function initBuildController(ctx) {
  const {
    gameMap,
    buildMenu,
    tileSizeRef, // () => number
    buildings, // shared array from game.js
    getGridSizeForType,
    getBuildAssetsForKind,
    getBuildingTierStats, // For getting tower range
    evaluateFootprintAt, // (kind, snapX, snapY, tilesW, tilesH, footW, footH) => { overall, perCell }
    adjustSnapToNeighbors, // optional: (kind, snapX, snapY, tilesW, tilesH) => {x,y}
  } = ctx || {};

  if (!gameMap || !tileSizeRef || !buildings || !getGridSizeForType || !evaluateFootprintAt) {
    console.warn('[BuildController] Missing required ctx');
  }

  const TWO_BY_TWO_KINDS = new Set(['arrow','cannon','melee','bomb','mage','goldmine','harvester','stash']);
  function coerceFootprint(kind, sz) {
    if (TWO_BY_TWO_KINDS.has(kind)) return { width: 2, height: 2 };
    return sz;
  }

  // Rotate with "R" during placement
  if (!window._bcRotateKey) {
    window._bcRotateKey = true;
    window.addEventListener('keydown', (e) => {
      const k = (e.key || '').toLowerCase();
      if (k === 'r' && state.active) {
        state.yawDeg = (state.yawDeg + 90) % 360;
        if (state.ghostSprite) state.ghostSprite.style.transform = `rotate(${state.yawDeg}deg)`;
        e.preventDefault();
      }
    });
  }

  function wireMapInteractions(params = {}) {
    const { gameMap, getGameStarted, isInMenu, onTryPlace, onCancel } = params;
    if (!gameMap) return;
    if (gameMap._bcMapWired) return; // idempotent
    gameMap._bcMapWired = true;

    // Track continuous placement state (only for walls)
    let isMouseDown = false;
    let lastPlacedX = null;
    let lastPlacedY = null;
    let lastPlaceTime = 0;
    const WALL_PLACE_DELAY = 100; // 0.1 second delay between wall placements

    gameMap.addEventListener('mousemove', (e) => {
      if (!state.active) return;
      guard(() => updateFromMouse(e), 'bc:updateFromMouse');
      
      // Continuous placement: only walls support hold-LMB drag placement
      if (isMouseDown && state.active && state.valid && state.kind === 'wall') {
        // Only place if we moved to a new grid position AND enough time has passed
        const now = performance.now();
        if ((state.snapX !== lastPlacedX || state.snapY !== lastPlacedY) && 
            (now - lastPlaceTime >= WALL_PLACE_DELAY)) {
          if (onTryPlace) guardCall({ fn: onTryPlace }, 'fn', state.kind, state.snapX, state.snapY, state.yawDeg || 0);
          lastPlacedX = state.snapX;
          lastPlacedY = state.snapY;
          lastPlaceTime = now;
        }
      }
    });

    gameMap.addEventListener('mousedown', (e) => {
      if (!(getGameStarted ? getGameStarted() : true)) return;
      if (isInMenu && isInMenu(e.target)) { e.stopPropagation(); e.preventDefault(); return; }
      if (e.button === 2) { if (onCancel) { guardCall({ fn: onCancel }, 'fn'); } else { cancel(); } e.preventDefault(); return; }
      if (e.button !== 0) return;
      if (!state.active || !state.valid) return;
      
      // Start continuous placement
      isMouseDown = true;
      lastPlacedX = state.snapX;
      lastPlacedY = state.snapY;
      lastPlaceTime = performance.now(); // Record first placement time
      
      if (onTryPlace) guardCall({ fn: onTryPlace }, 'fn', state.kind, state.snapX, state.snapY, state.yawDeg || 0);
      e.preventDefault();
    });

    gameMap.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        isMouseDown = false;
        lastPlacedX = null;
        lastPlacedY = null;
      }
    });

    gameMap.addEventListener('contextmenu', (e) => {
      if (!(getGameStarted ? getGameStarted() : true)) return;
      if (!state.active) return;
      if (onCancel) { guardCall({ fn: onCancel }, 'fn'); } else { cancel(); }
      e.preventDefault();
    });

    if (!window._globalPlacementRmbWired) {
      window._globalPlacementRmbWired = true;
      window.addEventListener('mousedown', (e) => {
        if (!(getGameStarted ? getGameStarted() : true)) return;
        if (!state.active) return;
        if (e.button === 2) { if (onCancel) { guardCall({ fn: onCancel }, 'fn'); } else { cancel(); } e.preventDefault(); }
      });
      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) {
          isMouseDown = false;
          lastPlacedX = null;
          lastPlacedY = null;
        }
      });
      window.addEventListener('contextmenu', (e) => {
        if (!(getGameStarted ? getGameStarted() : true)) return;
        if (!state.active) return;
        e.preventDefault();
      });
    }
  }

  // Internal placement state (isolated from game.js)
  const state = {
    active: false,
    kind: null,
    valid: false,
    yawDeg: 0,
    snapX: 0,
    snapY: 0,
    ghost: null,
    ghostSprite: null,
    ghostGrid: null,
    ghostCells: [],
    rangeIndicator: null, // Circle showing tower range
  };

  function ensureGhost() {
    if (state.ghost) return state.ghost;
    const el = document.createElement('div');
    el.className = 'bc-ghost';
    const sprite = document.createElement('div');
    sprite.className = 'bc-ghost-sprite';
    el.appendChild(sprite);
    const grid = document.createElement('div');
    grid.className = 'bc-ghost-grid';
    el.appendChild(grid);
    
    // Range indicator circle for towers
    const rangeCircle = document.createElement('div');
    rangeCircle.className = 'bc-range-indicator';
    rangeCircle.style.position = 'absolute';
    rangeCircle.style.border = '2px dashed rgba(76, 175, 80, 0.5)';
    rangeCircle.style.borderRadius = '50%';
    rangeCircle.style.pointerEvents = 'none';
    rangeCircle.style.display = 'none';
    rangeCircle.style.transform = 'translate(-50%, -50%)';
    rangeCircle.style.zIndex = '-1';
    el.appendChild(rangeCircle);
    
    if (gameMap) gameMap.appendChild(el);
    state.ghost = el;
    state.ghostSprite = sprite;
    state.ghostGrid = grid;
    state.rangeIndicator = rangeCircle;
    return el;
  }
  
  function updateRangeIndicator(kind, tilesW, tilesH, tileSize) {
    if (!state.rangeIndicator) return;
    
    // Get range from tier stats (T1)
    let range;
    if (kind === 'stash') {
      range = 400; // 20×20 tile square zone: 20 tiles × 40px = 800px / 2 = 400px radius
    } else if (getBuildingTierStats) {
      const tierStats = getBuildingTierStats(kind, 1);
      range = tierStats?.range || 300;
    } else {
      range = 300; // Fallback
    }
    if (range) {
      state.rangeIndicator.style.display = 'block';
      
      // Special styling for stash (square instead of circle)
      if (kind === 'stash') {
        state.rangeIndicator.style.borderRadius = '8px'; // Square with rounded corners
        state.rangeIndicator.style.border = '3px solid rgba(255, 215, 0, 0.6)'; // Gold color
        state.rangeIndicator.style.boxShadow = '0 0 15px rgba(255, 215, 0, 0.5)'; // Glow effect
      } else {
        state.rangeIndicator.style.borderRadius = '50%'; // Circle for towers
        state.rangeIndicator.style.border = '2px dashed rgba(255, 220, 0, 0.8)';
        state.rangeIndicator.style.boxShadow = 'none';
      }
      
      const diameter = range * 2;
      state.rangeIndicator.style.width = `${diameter}px`;
      state.rangeIndicator.style.height = `${diameter}px`;
      // Center on the building (offset by half the building size)
      const buildingCenterX = (tilesW * tileSize) / 2;
      const buildingCenterY = (tilesH * tileSize) / 2;
      state.rangeIndicator.style.left = `${buildingCenterX}px`;
      state.rangeIndicator.style.top = `${buildingCenterY}px`;
    } else {
      state.rangeIndicator.style.display = 'none';
    }
  }

  function setGhostAsset(url) {
    if (!state.ghostSprite) return;
    state.ghostSprite.style.backgroundImage = url ? `url('${url}')` : '';
  }

  function composeGhostSprite(kind) {
    if (!state.ghostSprite) return;
    // Clear previous children/background
    state.ghostSprite.style.backgroundImage = '';
    state.ghostSprite.innerHTML = '';
    // Compose where we have helpers (2x2 builds)
    if (kind === 'goldmine') {
      composeGoldmine(state.ghostSprite);
      return true;
    }
    if (kind === 'mage') {
      composeMage(state.ghostSprite);
      return true;
    }
    if (kind === 'bomb') {
      composeBomb(state.ghostSprite);
      return true;
    }
    if (kind === 'arrow') {
      composeArrow(state.ghostSprite);
      return true;
    }
    if (kind === 'cannon') {
      composeCannon(state.ghostSprite);
      return true;
    }
    if (kind === 'melee') {
      composeMelee(state.ghostSprite);
      return true;
    }
    return false;
  }

  function styleGhostSpriteForKind(kind) {
    if (!state.ghostSprite) return;
    // Match placed scaling rules
    if (kind === 'door' || kind === 'slowtrap' || kind === 'crafting') {
      state.ghostSprite.style.backgroundSize = 'contain';
    } else if (kind === 'goldmine' || kind === 'stash') {
      // Use cover to match placed 2x2 scaling and proportions
      state.ghostSprite.style.backgroundSize = 'cover';
    } else if (
      kind === 'arrow' || kind === 'cannon' || kind === 'melee' ||
      kind === 'bomb' || kind === 'mage' || kind === 'harvester'
    ) {
      // Other 2x2: cover is sufficient and preserves aspect
      state.ghostSprite.style.backgroundSize = 'cover';
    } else if (kind === 'wall') {
      state.ghostSprite.style.backgroundSize = '100% 100%';
    } else {
      state.ghostSprite.style.backgroundSize = '100% 100%';
    }
  }

  function rebuildGhostCells(tilesW, tilesH) {
    if (!state.ghostGrid) return;
    state.ghostGrid.innerHTML = '';
    state.ghostCells = [];
    const total = Math.max(1, tilesW * tilesH);
    const frag = document.createDocumentFragment();
    for (let i = 0; i < total; i++) {
      const cell = document.createElement('div');
      cell.className = 'bc-ghost-cell';
      frag.appendChild(cell);
      state.ghostCells.push(cell);
    }
    state.ghostGrid.appendChild(frag);
  }

  function layoutGhostCells(tilesW, tilesH, tileSize) {
    const w = tilesW * tileSize;
    const h = tilesH * tileSize;
    if (state.ghost) {
      state.ghost.style.width = `${w}px`;
      state.ghost.style.height = `${h}px`;
    }
    let idx = 0;
    for (let y = 0; y < tilesH; y++) {
      for (let x = 0; x < tilesW; x++, idx++) {
        const c = state.ghostCells[idx];
        if (!c) continue;
        c.style.left = `${x * tileSize}px`;
        c.style.top = `${y * tileSize}px`;
        c.style.width = `${tileSize}px`;
        c.style.height = `${tileSize}px`;
      }
    }
  }

  function tintGhost(perCell, overall) {
    if (!state.ghostCells || !state.ghostCells.length) return;
    const ok = !!overall;
    for (let i = 0; i < state.ghostCells.length; i++) {
      const c = state.ghostCells[i];
      // Remove per-cell tint to avoid cross seams; container outline conveys validity
      c.style.background = 'transparent';
    }
  }

  function beginPlacement(kind) {
    state.kind = kind || 'wall';
    state.active = true;
    state.valid = false;
    state.yawDeg = 0;
    ensureGhost();
    const a = getBuildAssetsForKind ? getBuildAssetsForKind(state.kind) : null;
    const url = a && (a.primary || a.fallback);
    // Prefer composing for 2x2 kinds for accuracy; fallback to single image otherwise
    const didCompose = composeGhostSprite(state.kind);
    if (!didCompose && url) setGhostAsset(url);
    styleGhostSpriteForKind(state.kind);
    // Size the ghost immediately to the correct footprint (before any mousemove)
    guard(() => {
      const baseSz = getGridSizeForType ? (getGridSizeForType(state.kind) || { width: 1, height: 1 }) : { width: 1, height: 1 };
      const coerced = coerceFootprint(state.kind, baseSz);
      const tilesW = coerced.width, tilesH = coerced.height;
      const tileSize = tileSizeRef ? (tileSizeRef() || 1) : 1;
      rebuildGhostCells(tilesW, tilesH);
      layoutGhostCells(tilesW, tilesH, tileSize);
    }, 'bc:sizeGhostInitial');
  }

  function cancel() {
    state.active = false;
    state.kind = null;
    state.valid = false;
    if (state.ghost && state.ghost.parentElement) state.ghost.parentElement.removeChild(state.ghost);
    state.ghost = null; state.ghostSprite = null; state.ghostGrid = null; state.ghostCells = [];
    // Clear selection highlight in build menu for parity with example RMB cancel
    if (buildMenu) {
      const all = buildMenu.querySelectorAll('.build-slot.selected');
      all.forEach(el => el.classList.remove('selected'));
    }
  }

  // Store last mouse screen position for camera movement updates
  let lastMouseScreenX = 0;
  let lastMouseScreenY = 0;

  function updateFromMouse(e) {
    if (!state.active || !state.kind) return;
    const tileSize = tileSizeRef ? (tileSizeRef() || 1) : 1;
    const rect = gameMap.getBoundingClientRect();
    const mx = (e.clientX || 0) - rect.left;
    const my = (e.clientY || 0) - rect.top;
    
    // Store screen coordinates for camera updates
    lastMouseScreenX = mx;
    lastMouseScreenY = my;
    
    const wx = mx + (ctx.worldX || 0);
    const wy = my + (ctx.worldY || 0);
    const sz = getGridSizeForType(state.kind) || { width: 1, height: 1 };
    const coerced = coerceFootprint(state.kind, sz);
    const tilesW = coerced.width, tilesH = coerced.height;
    let snapX = Math.floor(wx / tileSize) * tileSize;
    let snapY = Math.floor(wy / tileSize) * tileSize;
    const footW = tilesW * tileSize, footH = tilesH * tileSize;
    if (typeof adjustSnapToNeighbors === 'function') {
      const adj = guard(() => adjustSnapToNeighbors(state.kind, snapX, snapY, tilesW, tilesH), 'bc:adjustSnap') || { x: snapX, y: snapY };
      snapX = adj.x; snapY = adj.y;
    }
    // Clamp to world boundaries to prevent negative coordinates near edges
    const worldW = (ctx.WORLD_COLS || 850) * tileSize;
    const worldH = (ctx.WORLD_ROWS || 850) * tileSize;
    snapX = Math.max(0, Math.min(snapX, worldW - footW));
    snapY = Math.max(0, Math.min(snapY, worldH - footH));
    state.snapX = snapX; state.snapY = snapY;
    ensureGhost();
    rebuildGhostCells(tilesW, tilesH);
    layoutGhostCells(tilesW, tilesH, tileSize);
    updateRangeIndicator(state.kind, tilesW, tilesH, tileSize); // Show tower range
    state.ghost.style.left = `${snapX - (ctx.worldX || 0)}px`;
    state.ghost.style.top = `${snapY - (ctx.worldY || 0)}px`;
    const res = evaluateFootprintAt(state.kind, snapX, snapY, tilesW, tilesH, footW, footH) || { overall: true, perCell: new Array(tilesW * tilesH).fill(true) };
    const affordable = ctx.canAfford ? !!ctx.canAfford(state.kind) : true;
    state.valid = !!res.overall && affordable;
    tintGhost(res.perCell, res.overall);
    if (state.ghost) {
      state.ghost.classList.toggle('valid', state.valid);
      state.ghost.classList.toggle('invalid', !state.valid);
    }
    // Apply rotation visual
    if (state.ghostSprite) state.ghostSprite.style.transform = `rotate(${state.yawDeg}deg)`;
  }

  // Re-layout the ghost when grid size changes or when we need to refresh without a mouse event
  function refreshGhostLayout() {
    if (!state.active || !state.kind) return;
    const tileSize = tileSizeRef ? (tileSizeRef() || 1) : 1;
    const sz = getGridSizeForType(state.kind) || { width: 1, height: 1 };
    const coerced = coerceFootprint(state.kind, sz);
    const tilesW = coerced.width, tilesH = coerced.height;
    const snapX = state.snapX | 0;
    const snapY = state.snapY | 0;
    const footW = tilesW * tileSize, footH = tilesH * tileSize;
    ensureGhost();
    rebuildGhostCells(tilesW, tilesH);
    layoutGhostCells(tilesW, tilesH, tileSize);
    if (state.ghost) {
      state.ghost.style.left = `${snapX - (ctx.worldX || 0)}px`;
      state.ghost.style.top = `${snapY - (ctx.worldY || 0)}px`;
    }
    const res = evaluateFootprintAt(state.kind, snapX, snapY, tilesW, tilesH, footW, footH) || { overall: true, perCell: new Array(tilesW * tilesH).fill(true) };
    const affordable = ctx.canAfford ? !!ctx.canAfford(state.kind) : true;
    state.valid = !!res.overall && affordable;
    tintGhost(res.perCell, res.overall);
    if (state.ghost) {
      state.ghost.classList.toggle('valid', state.valid);
      state.ghost.classList.toggle('invalid', !state.valid);
    }
    if (state.ghostSprite) state.ghostSprite.style.transform = `rotate(${state.yawDeg}deg)`;
  }

  function placeKindAt(kind, x, y) {
    const tileSize = tileSizeRef ? (tileSizeRef() || 1) : 1;
    const sz = getGridSizeForType(kind || state.kind || 'wall') || { width: 1, height: 1 };
    const cx = x + (sz.width * tileSize) / 2;
    const cy = y + (sz.height * tileSize) / 2;
    buildings.push({ type: kind || state.kind || 'wall', x: cx, y: cy });

    // Register towers for targeting if needed
    if (ctx.onTowerPlaced && ['cannon', 'arrow'].includes(kind || state.kind || 'wall')) {
      // Create a temporary building object for registration
      const building = { type: kind || state.kind || 'wall', x: cx, y: cy };
      ctx.onTowerPlaced(building);
    }
  }

  function wireBuildMenuInteractions(params = {}) {
    const { buildMenu, modeGetter, setMode, showHintBanner, isStashPlaced, canPlace } = params;
    if (!buildMenu) return;
    // Shield build menu from propagating pointer events to the map
    if (!buildMenu._shielded) {
      buildMenu._shielded = true;
      try { buildMenu.addEventListener('mousedown', (e) => { e.stopPropagation(); }, { passive: true }); } catch {}
      try { buildMenu.addEventListener('pointerdown', (e) => { e.stopPropagation(); }, { passive: true }); } catch {}
      try { buildMenu.addEventListener('touchstart', (e) => { e.stopPropagation(); }, { passive: true }); } catch {}
      try { buildMenu.addEventListener('contextmenu', (e) => { e.stopPropagation(); }, { passive: false }); } catch {}
    }

    const ensureBuildMode = () => { if (modeGetter && modeGetter() !== 'build' && setMode) setMode('build'); };
    const needStash = () => !!(isStashPlaced && !isStashPlaced());

    const wireSlot = (selector, onClick, kindName) => {
      const slot = buildMenu.querySelector(selector);
      if (slot && !slot._wired) {
        slot._wired = true;
        slot.addEventListener('click', (e) => {
          e.stopPropagation();
          // Ignore clicks when visually disabled (gated)
          if (slot.classList.contains('disabled')) { e.preventDefault(); return; }
          ensureBuildMode();
          if (typeof canPlace === 'function') {
            const allowed = canPlace(kindName || '');
            if (!allowed) { if (showHintBanner) showHintBanner('Place your Gold Stash first'); return; }
          } else if (needStash() && selector !== '.build-slot.stash') {
            if (showHintBanner) showHintBanner('Place your Gold Stash first'); return;
          }
          onClick && onClick(slot);
          const all = buildMenu.querySelectorAll('.build-slot');
          all.forEach(el => el.classList.remove('selected'));
          slot.classList.add('selected');
        });
      }
    };

    wireSlot('.build-slot.stash', () => {
      // Only one stash allowed per world
      if (isStashPlaced && isStashPlaced()) return;
      beginPlacement('stash');
    }, 'stash');
    wireSlot('.build-slot.wall', () => beginPlacement('wall'), 'wall');

    const GENERIC_KINDS = [
      'door','slowtrap','crafting','arrow','cannon','melee','bomb','mage','goldmine','harvester'
    ];
    for (const kind of GENERIC_KINDS) {
      wireSlot(`.build-slot.${kind}`, () => beginPlacement(kind), kind);
    }
  }

  // Update ghost position when camera moves (call every frame)
  function updateGhostPosition() {
    if (!state.active || !state.ghost || !state.kind) return;
    
    // Recalculate snap position using stored mouse screen coords + current camera
    const tileSize = tileSizeRef ? (tileSizeRef() || 1) : 1;
    const wx = lastMouseScreenX + (ctx.worldX || 0);
    const wy = lastMouseScreenY + (ctx.worldY || 0);
    const sz = getGridSizeForType(state.kind) || { width: 1, height: 1 };
    const coerced = coerceFootprint(state.kind, sz);
    const tilesW = coerced.width, tilesH = coerced.height;
    let snapX = Math.floor(wx / tileSize) * tileSize;
    let snapY = Math.floor(wy / tileSize) * tileSize;
    const footW = tilesW * tileSize, footH = tilesH * tileSize;
    
    if (typeof adjustSnapToNeighbors === 'function') {
      const adj = guard(() => adjustSnapToNeighbors(state.kind, snapX, snapY, tilesW, tilesH), 'bc:updateSnap') || { x: snapX, y: snapY };
      snapX = adj.x; snapY = adj.y;
    }
    
    // Clamp to world boundaries to prevent negative coordinates near edges
    const worldW = (ctx.WORLD_COLS || 850) * tileSize;
    const worldH = (ctx.WORLD_ROWS || 850) * tileSize;
    snapX = Math.max(0, Math.min(snapX, worldW - footW));
    snapY = Math.max(0, Math.min(snapY, worldH - footH));
    
    state.snapX = snapX;
    state.snapY = snapY;
    
    // Reposition ghost relative to current camera position
    state.ghost.style.left = `${snapX - (ctx.worldX || 0)}px`;
    state.ghost.style.top = `${snapY - (ctx.worldY || 0)}px`;
    
    // Revalidate placement at new position
    const res = evaluateFootprintAt(state.kind, snapX, snapY, tilesW, tilesH, footW, footH) || { overall: true, perCell: new Array(tilesW * tilesH).fill(true) };
    const affordable = ctx.canAfford ? !!ctx.canAfford(state.kind) : true;
    state.valid = !!res.overall && affordable;
    tintGhost(res.perCell, res.overall);
  }

  return {
    get state() { return state; },
    beginPlacement,
    cancel,
    updateFromMouse,
    placeKindAt,
    wireBuildMenuInteractions,
    wireMapInteractions,
    refreshGhostLayout,
    updateGhostPosition,
  };
}
