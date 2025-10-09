// Combat system for weapons (pickaxe, spear, etc.)
// Handles damage, swing patterns, and target detection
import { guard, debug } from './logger-enhanced.js';
import { Has, PositionX, PositionY, ColliderCoreR, TypeKind, SpriteEl } from './ecs.js';
import { ZombieHealth, ZombieMaxHealth } from './zombie-system-v2.js';

// Combat constants
const COMBAT_THRESHOLDS = {
  SWEEP_DOT: 0.3,
  THRUST_DOT: 0.7,
  MIN_REACH_PX: 8
};

const ANIMATION_CONFIG = {
  DURATION: 80,
  SCALE_FACTOR: 0.96,
  BRIGHTNESS_VALUE: 1.3,
  SATURATION_VALUE: 1.2
};

// Base weapon stats (tier 1)
const BASE_WEAPON_STATS = {
  pickaxe: { damage: 25, pattern: 'sweep', range: 2.0, width: 3, maxTargets: 3 },
  spear: { damage: 30, pattern: 'sweep', range: 2.5, width: 3, maxTargets: 3 }, // Changed to sweep, hits 3 targets
};

// Tier scaling: each tier doubles damage from T1
function getWeaponStats(weaponType, tier) {
  const base = BASE_WEAPON_STATS[weaponType];
  if (!base) return null;
  
  // T1 = 1x, T2 = 2x, T3 = 4x, T4 = 8x, etc. (exponential scaling)
  const damageMultiplier = Math.pow(2, tier - 1);
  
  return {
    damage: base.damage * damageMultiplier,
    pattern: base.pattern,
    range: base.range,
    width: base.width,
    maxTargets: base.maxTargets,
  };
}

export function initCombat(ctx = {}) {
  const {
    playerWorldXRef = () => 0,
    playerWorldYRef = () => 0,
    tileSizeRef = () => 40,
    getMode = () => 'combat',
    onZombieKilled = null,
    updateZombieHealthBar = null,
  } = ctx;

  /**
   * Apply combat attack with weapon
   * @param {string} weaponType - 'pickaxe', 'spear', etc.
   * @param {number} tier - Weapon tier (1, 2, 3, etc.)
   * @param {number} facingDeg - Direction player is facing
   */
  function applyCombatAttack(weaponType, tier, facingDeg) {
    // Input validation
    if (!weaponType || typeof tier !== 'number' || tier < 1) {
      console.warn(`[Combat] Invalid parameters: ${weaponType}, tier ${tier}`);
      return;
    }

    if (getMode() !== 'combat') return;

    // Get weapon stats with tier scaling
    const stats = getWeaponStats(weaponType, tier);
    
    if (!stats) {
      console.warn(`[Combat] Unknown weapon: ${weaponType} tier ${tier}`);
      return;
    }

    const tileSize = tileSizeRef();
    const px = playerWorldXRef();
    const py = playerWorldYRef();
    const reachPx = Math.max(COMBAT_THRESHOLDS.MIN_REACH_PX, Math.round(tileSize * stats.range));

    // Convert facing to unit vector
    const ang = (facingDeg || 0) * Math.PI / 180;
    const fx = Math.cos(ang);
    const fy = Math.sin(ang);

    // Find all zombies in attack area
    const zombiesInRange = [];

    if (Has.Type) {
      for (const eid of Has.Type) {
        const kind = TypeKind.get(eid);
        if (kind !== 'zombie') continue;

        const ex = PositionX.get(eid);
        const ey = PositionY.get(eid);
        if (typeof ex !== 'number' || typeof ey !== 'number') continue;

        const dx = ex - px;
        const dy = ey - py;
        const dist = Math.hypot(dx, dy);
        const core = ColliderCoreR.get(eid) || 0;

        // Check if in range
        if (dist > reachPx + core) continue;

        // Check if in facing direction (angle check)
        const nd = dist || 1;
        const ux = dx / nd;
        const uy = dy / nd;
        const dot = ux * fx + uy * fy;
        
        // For sweep attacks, check if target is within the sweep width
        if (stats.pattern === 'sweep') {
          // Calculate perpendicular distance from facing line
          const perpX = -fy;
          const perpY = fx;
          const perpDist = Math.abs(dx * perpX + dy * perpY);
          const sweepWidth = tileSize * stats.width * 0.5;
          
          if (dot > COMBAT_THRESHOLDS.SWEEP_DOT && perpDist <= sweepWidth) {
            zombiesInRange.push({ eid, dist });
          }
        } else if (stats.pattern === 'thrust') {
          // Thrust requires direct line
          if (dot > COMBAT_THRESHOLDS.THRUST_DOT) {
            zombiesInRange.push({ eid, dist });
          }
        }
      }
    }

    // Sort by distance and limit to max targets
    zombiesInRange.sort((a, b) => a.dist - b.dist);
    const targets = zombiesInRange.slice(0, stats.maxTargets);

    // Apply damage to targets
    let hitCount = 0;
    for (const target of targets) {
      const eid = target.eid;
      const currentHealth = ZombieHealth.get(eid) || 0;
      const maxHealth = ZombieMaxHealth.get(eid) || 100;
      const newHealth = Math.max(0, currentHealth - stats.damage);
      
      ZombieHealth.set(eid, newHealth);
      hitCount++;

      // debug(`[Combat] Hit zombie ${eid} with ${weaponType} T${tier} for ${stats.damage} damage (${newHealth}/${maxHealth} HP)`);

      // Update health bar
      if (updateZombieHealthBar) {
        updateZombieHealthBar(eid);
      }

      // Visual feedback
      const el = SpriteEl.get(eid);
      if (el) {
        guard(() => animateCombatHit(el), 'combat:animateHit');
      }

      // Check if zombie died
      if (newHealth <= 0) {
        // debug(`[Combat] ☠️ Zombie ${eid} killed!`);
        if (onZombieKilled) {
          guard(() => onZombieKilled(eid), 'combat:onZombieKilled');
        }
      }
    }

    // if (hitCount > 0) {
    //   debug(`[Combat] ${weaponType} T${tier} ${stats.pattern} hit ${hitCount} target(s)`);
    // }

    return hitCount;
  }

  function animateCombatHit(el) {
    if (!el) return;
    el.style.transition = `transform ${ANIMATION_CONFIG.DURATION}ms ease, filter ${ANIMATION_CONFIG.DURATION}ms ease`;
    const prevFilter = el.style.filter || '';
    el.style.transform = `scale(${ANIMATION_CONFIG.SCALE_FACTOR})`;
    el.style.filter = (prevFilter ? prevFilter + ' ' : '') + `brightness(${ANIMATION_CONFIG.BRIGHTNESS_VALUE}) saturate(${ANIMATION_CONFIG.SATURATION_VALUE})`;
    setTimeout(() => {
      el.style.transform = 'scale(1)';
      el.style.filter = prevFilter || '';
    }, 90);
  }

  // getWeaponStats is already defined at module level (line 28)
  // No need to redefine it here

  return {
    applyCombatAttack,
    getWeaponStats, // Use the module-level function
  };
}
