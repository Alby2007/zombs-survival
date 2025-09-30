// Resource harvesting system with pickaxe swing mechanics
// Based on Perfect example/obeslete/zombs-survival-main/game.js
import { guard } from './logger.js';
import { Has, PositionX, PositionY, ColliderCoreR, TypeKind, HarvestableHits, HarvestableYieldKind, HarvestableYieldPerHit, SpriteEl } from './ecs.js';

export function initHarvesting(ctx = {}) {
  const {
    playerWorldXRef = () => 0,
    playerWorldYRef = () => 0,
    tileSizeRef = () => 40,
    getMode = () => 'combat',
    getEquippedItem = () => null,
    addResource = () => {},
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
  const HARVEST_GAIN_PER_HIT = 2;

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
    if (equipped !== 'pickaxe') return;
    
    // Must have harvestable entities
    if (!Has.Harvestable || Has.Harvestable.size === 0) return;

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
      const kindTag = TypeKind[eid];
      if (!(kindTag === 'tree' || kindTag === 'stone')) continue;

      const ex = PositionX[eid];
      const ey = PositionY[eid];
      if (typeof ex !== 'number' || typeof ey !== 'number') continue;

      const dx = ex - px;
      const dy = ey - py;
      const dist = Math.hypot(dx, dy);
      const core = ColliderCoreR[eid] || 0;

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

    if (!bestEid) return;

    // Initialize and apply durability
    if (typeof HarvestableHits[bestEid] !== 'number') {
      HarvestableHits[bestEid] = HARVEST_HITS_PER_NODE;
    }
    HarvestableHits[bestEid] = Math.max(0, HarvestableHits[bestEid] - 1);

    // Grant resources
    const yieldKind = HarvestableYieldKind[bestEid] || (TypeKind[bestEid] === 'tree' ? 'wood' : 'stone');
    const yieldPerHit = (typeof HarvestableYieldPerHit[bestEid] === 'number') 
      ? HarvestableYieldPerHit[bestEid] 
      : HARVEST_GAIN_PER_HIT;
    
    addResource(yieldKind, yieldPerHit);

    // Hit feedback
    const el = SpriteEl[bestEid];
    if (el) {
      guard(() => animateHarvestHit(el), 'harvesting:animateHit');
    }

    // Remove if depleted
    if (HarvestableHits[bestEid] <= 0) {
      if (el && el.parentElement) {
        el.parentElement.removeChild(el);
      }
      // Note: ECS cleanup handled by caller if needed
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

  return {
    updateSwing,
    getSwingState,
    onMouseDown,
    onMouseUp,
  };
}
