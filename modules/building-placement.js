// Building Placement System Module
// Handles spawning, ECS registration, and DOM construction for buildings

import { guard, guardCall, debug } from './logger-enhanced.js';
import { GameEvents } from './event-bus.js';

/**
 * Create the building placement system
 * @param {Object} deps - Dependencies
 * @returns {Object} Building placement API
 */
export function createBuildingPlacementSystem(deps) {
  const {
    tileSize,
    getGridSizeForType,
    getBuildAssetsForKind,
    entitiesEl,
    ecsCreateEntity,
    Has,
    PositionX,
    PositionY,
    SpriteEl,
    SpriteType,
    TypeKind,
    BuildingTier,
    BuildingYaw,
    ColliderCoreR,
    upsertCollider,
    buildings,
    eventBus,
    ResourceGeneration,
    CanvasTooltipSystem,
    TowerRangeIndicator,
    ensureEntityGrid,
    entityGrid,
    BuildingHealthSys,
    TowerTargeting,
    TowerCombat,
    invalidateECSCaches,
    composeGoldmine,
    composeMage,
    composeBomb,
    composeArrow,
    composeCannon,
    composeMelee,
    setWallElAsset,
    setEntityElAssetForKind,
    LOGGER_DEV
  } = deps;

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
    console.log(`[Build] Added collision to ${kind} (eid=${eid}, radius=${collisionRadius.toFixed(1)}, Has.Collider.size=${Has.Collider.size})`);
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

  return {
    placeEntity
  };
}
