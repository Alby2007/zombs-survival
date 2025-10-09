// Resource harvesting system with pickaxe swing mechanics
// Based on Perfect example/obeslete/zombs-survival-main/game.js
import { guard } from './logger-enhanced.js';
import { Has, PositionX, PositionY, ColliderCoreR, TypeKind, HarvestableHits, HarvestableYieldKind, HarvestableYieldPerHit, SpriteEl } from './ecs.js';
import { ZombieHealth, ZombieMaxHealth } from './zombie-system-v2.js';

export function initHarvesting(ctx = {}) {
  const {
    playerWorldXRef = () => 0,
    playerWorldYRef = () => 0,
    tileSizeRef = () => 40,
    getMode = () => 'combat',
    getEquippedItem = () => null,
    getPickaxeTier = () => 1,
    addResource = () => {},
    onEntityDestroyed = null,
    onCombatSwing = null, // Callback for dual-use weapons (pickaxe)
  } = ctx;

  // Swing state
  let isSwinging = false;
  let swingPhase = 'idle'; // 'idle' | 'forward' | 'return'
  let swingProgress = 0; // 0..1
  let swingStartTime = 0;
  let swingBaseDeg = -90; // captured facing angle at swing start
  let swingAppliedHit = false; // ensure one hit per swing
  let lmbHeld = false;

  // Swing timing (from perfect example)
  const SWING_FORWARD_MS = 250;
  const SWING_RETURN_MS = 140;

  // Harvesting parameters
  const HARVEST_REACH_TILES = 2.0;
  const HARVEST_ANGLE_ALLOW_DEG = 115;
  const HARVEST_HITS_PER_NODE = 5;
  // Base yield for tier 1
  const BASE_RESOURCES_PER_HIT = 2;
  
  // Tier scaling: each tier doubles resources from T1
  function getResourceYield(tier) {
    // T1 = 2, T2 = 4, T3 = 8, T4 = 16, etc. (exponential scaling)
    return BASE_RESOURCES_PER_HIT * Math.pow(2, tier - 1);
  }

  function startSwing(facingDeg) {
    isSwinging = true;
    swingPhase = 'forward';
    swingStartTime = performance.now();
    swingProgress = 0;
    swingAppliedHit = false;
    swingBaseDeg = facingDeg;
  }

  function updateSwing() {
    if (!isSwinging) return;
    const now = performance.now();
    const elapsed = now - swingStartTime;

    if (swingPhase === 'forward') {
      swingProgress = Math.min(1, Math.max(0, elapsed / SWING_FORWARD_MS));
      if (swingProgress >= 1) {
        swingPhase = 'return';
        swingStartTime = now;
        swingProgress = 0;
        // Apply harvest hit at end of forward arc
        if (!swingAppliedHit) {
          guard(() => attemptHarvestHit(), 'harvesting:attemptHit');
          // Also apply combat damage for dual-use weapons (pickaxe)
          if (onCombatSwing) {
            guard(() => onCombatSwing(swingBaseDeg), 'harvesting:combatSwing');
          }
          swingAppliedHit = true;
        }
      }
    } else if (swingPhase === 'return') {
      swingProgress = Math.min(1, Math.max(0, elapsed / SWING_RETURN_MS));
      if (swingProgress >= 1) {
        // Finish cycle; chain if LMB still held
        if (lmbHeld) {
          startSwing(swingBaseDeg);
        } else {
          isSwinging = false;
          swingPhase = 'idle';
          swingProgress = 0;
          swingAppliedHit = false;
        }
      }
    }
  }

  function attemptHarvestHit() {
    // Require combat mode and pickaxe equipped
    if (getMode() !== 'combat') return;
    const equipped = getEquippedItem();
    if (equipped !== 'pickaxe') {
      // Only pickaxe can harvest nature
      return;
    }
    
    // Must have harvestable entities
    if (!Has.Harvestable || Has.Harvestable.size === 0) {
      return;
    }

    const tileSize = tileSizeRef();
    const reachPx = Math.max(8, Math.round(tileSize * HARVEST_REACH_TILES));
    const px = playerWorldXRef();
    const py = playerWorldYRef();
    // Convert facing to unit vector
    const ang = (swingBaseDeg || 0) * Math.PI / 180;
    const fx = Math.cos(ang);
    const fy = Math.sin(ang);

    let bestEid = null;
    let bestDist = Infinity;

    for (const eid of Has.Harvestable) {
      const kindTag = TypeKind.get(eid);
      if (!(kindTag === 'tree' || kindTag === 'stone')) continue;

      const ex = PositionX.get(eid);
      const ey = PositionY.get(eid);
      if (typeof ex !== 'number' || typeof ey !== 'number') continue;

      const dx = ex - px;
      const dy = ey - py;
      const dist = Math.hypot(dx, dy);
      const core = ColliderCoreR.get(eid) || 0;

      if (dist > reachPx + core) continue;

      // Directional gating with close-range forgiveness
      const nd = dist || 1;
      const ux = dx / nd;
      const uy = dy / nd;
      const dot = ux * fx + uy * fy;
      const angleDiffDeg = Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
      const closeRange = Math.max(6, Math.round(tileSize * 0.9));

      let passAngle = true;
      if (dist > closeRange + core) {
        passAngle = (angleDiffDeg <= HARVEST_ANGLE_ALLOW_DEG) || (dot >= 0.2);
      }
      if (!passAngle) continue;

      if (dist < bestDist) {
        bestDist = dist;
        bestEid = eid;
      }
    }

    if (!bestEid) {
      return;
    }

    // Initialize and apply durability
    if (!HarvestableHits.has(bestEid)) {
      HarvestableHits.set(bestEid, HARVEST_HITS_PER_NODE);
    }
    
    const hitsBefore = HarvestableHits.get(bestEid);
    
    // Border trees (Infinity hits) can't be harvested
    if (hitsBefore === Infinity) {
      console.log(`[Harvest] Border tree - cannot harvest`);
      return;
    }
    
    const hitsAfter = Math.max(0, hitsBefore - 1);
    HarvestableHits.set(bestEid, hitsAfter);

    // Grant resources based on pickaxe tier
    const yieldKind = HarvestableYieldKind.get(bestEid) || (TypeKind.get(bestEid) === 'tree' ? 'wood' : 'stone');
    const tier = getPickaxeTier();
    const tierYield = getResourceYield(tier);
    const yieldPerHit = HarvestableYieldPerHit.has(bestEid) 
      ? HarvestableYieldPerHit.get(bestEid) 
      : tierYield;
    
    addResource(yieldKind, yieldPerHit);

    // Check if depleted (hitsAfter is 0)
    const el = SpriteEl.get(bestEid);
    console.log(`[Harvest] Depletion check: hitsBefore=${hitsBefore}, hitsAfter=${hitsAfter}, isDepleted=${hitsAfter === 0}`);
    
    if (hitsAfter === 0) {
      const kind = TypeKind.get(bestEid);
      console.log(`[Harvest] ✓ Entity ${bestEid} (${kind}) DEPLETED, calling onEntityDestroyed`);
      
      // Remove from harvestable set so it can't be targeted anymore
      Has.Harvestable.delete(bestEid);
      
      // For trees, don't remove DOM element or ECS components - let lifecycle system handle it
      if (kind === 'tree') {
        // Trees are handled by the lifecycle system - just notify the callback
        if (onEntityDestroyed) {
          guard(() => onEntityDestroyed(bestEid, kind), 'harvesting:onEntityDestroyed');
        }
      } else {
        // For stones and other entities, remove completely
        const el = SpriteEl.get(bestEid);
        if (el && el.parentElement) {
          el.parentElement.removeChild(el);
        }
        // Clean up ECS collision data for non-trees to prevent lingering collision
        Has.Collider.delete(bestEid);
        ColliderCoreR.delete(bestEid);
        PositionX.delete(bestEid);
        PositionY.delete(bestEid);
        
        // Notify callback for non-tree entities
        if (onEntityDestroyed) {
          guard(() => onEntityDestroyed(bestEid, kind), 'harvesting:onEntityDestroyed');
        }
      }
    } else {
      // Hit feedback animation (only if not depleted)
      if (el) {
        guard(() => animateHarvestHit(el), 'harvesting:animateHit');
      }
    }
  }

  function animateHarvestHit(el) {
    if (!el) return;
    el.style.transition = 'transform 80ms ease, filter 80ms ease';
    const prevFilter = el.style.filter || '';
    el.style.transform = 'scale(0.96)';
    el.style.filter = (prevFilter ? prevFilter + ' ' : '') + 'brightness(1.15)';
    setTimeout(() => {
      el.style.transform = 'scale(1)';
      el.style.filter = prevFilter || '';
    }, 90);
  }

  function getSwingState() {
    return {
      isSwinging,
      swingPhase,
      swingProgress,
      swingBaseDeg,
    };
  }

  function onMouseDown(facingDeg) {
    lmbHeld = true;
    if (getMode() === 'combat' && !isSwinging) {
      startSwing(facingDeg);
    }
  }

  function onMouseUp() {
    lmbHeld = false;
  }

  function stopSwing() {
    isSwinging = false;
    swingPhase = 'idle';
    swingProgress = 0;
    lmbHeld = false;
  }

  return {
    updateSwing,
    getSwingState,
    onMouseDown,
    onMouseUp,
    startSwing,  // Export for bomb throwing
    stopSwing,   // Export to stop swing manually
  };
}
