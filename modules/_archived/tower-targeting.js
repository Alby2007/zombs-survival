/**
 * Tower Targeting System - Completely Rewritten
 * Handles arrow and cannon tower head rotation to track zombies
 * The head portion (separate SVG) rotates on the base to track the nearest zombie
 */
import { debug } from './logger-enhanced.js';
import { Has, PositionX, PositionY, SpriteEl, TypeKind, TowerTargetEid, TowerHeadEl } from './ecs.js';

export function initTowerTargeting(ctx = {}) {
  const {
    getAllZombies = () => [],
    getZombiePosition = (eid) => null,
    getZombieHealth = (eid) => 0,
    getTowerRange = null, // NEW: Function to get tower's actual range
  } = ctx;

  // Configuration
  const TARGETING_TOWERS = new Set(['cannon', 'arrow', 'mage', 'bomb']); // Removed melee - no rotation
  const FALLBACK_RANGE = 300; // Default if no range function provided
  const TARGET_UPDATE_INTERVAL = 300; // ms - how often to search for new targets
  // Angle offset to align SVG art direction with actual target angle
  // Try 0 first to see raw rotation, then adjust based on how the art is oriented
  const KIND_ANGLE_OFFSET = {
    arrow: 0,
    cannon: 0,
  };
  
  let lastTargetUpdate = 0;

  /**
   * Find the closest living zombie within range of a tower
   * @param {number} towerX - Tower X position
   * @param {number} towerY - Tower Y position
   * @param {number} maxRange - Maximum targeting range
   * @returns {number|null} - Closest zombie entity ID or null
   */
  function findClosestZombie(towerX, towerY, maxRange = TARGETING_RANGE) {
    const zombies = getAllZombies();
    if (zombies.length === 0) return null;

    let closestEid = null;
    let closestDist = maxRange;

    for (const zombieEid of zombies) {
      const health = getZombieHealth(zombieEid);
      if (!health || health <= 0) continue;

      const pos = getZombiePosition(zombieEid);
      if (!pos) continue;

      const dist = Math.hypot(pos.x - towerX, pos.y - towerY);
      if (dist < closestDist) {
        closestDist = dist;
        closestEid = zombieEid;
      }
    }

    return closestEid;
  }

  /**
   * Update target selection for all towers (runs periodically)
   * @param {number} now - Current timestamp
   */
  function updateTowerTargeting(now) {
    if (now - lastTargetUpdate < TARGET_UPDATE_INTERVAL) return;
    lastTargetUpdate = now;

    if (!Has.Tower) return;

    for (const towerEid of Has.Tower) {
      const kind = TypeKind.get(towerEid);
      if (!TARGETING_TOWERS.has(kind)) continue;

      const towerX = PositionX.get(towerEid);
      const towerY = PositionY.get(towerEid);
      if (typeof towerX !== 'number' || typeof towerY !== 'number') continue;

      // Get tower's actual configured range (tier-specific)
      let range = FALLBACK_RANGE;
      if (getTowerRange) {
        const actualRange = getTowerRange(towerEid, kind);
        if (actualRange) range = actualRange;
      }
      
      // Find closest zombie
      const targetEid = findClosestZombie(towerX, towerY, range);
      
      if (targetEid) {
        TowerTargetEid.set(towerEid, targetEid);
        // console.log(`[TowerTargeting] ✓ Tower ${towerEid} (${kind}) targeting zombie ${targetEid}`);
      } else {
        TowerTargetEid.delete(towerEid);
        // console.log(`[TowerTargeting] ✗ Tower ${towerEid} (${kind}) has no targets in range`);
      }
    }
  }

  /**
   * Rotate tower head to track its current target (runs every frame)
   * @param {number} towerEid - Tower entity ID
   */
  function rotateTowerHead(towerEid) {
    const targetEid = TowerTargetEid.get(towerEid);
    if (!targetEid) return; // No target, no rotation

    const kind = TypeKind.get(towerEid);

    // Verify target is still alive
    const health = getZombieHealth(targetEid);
    if (health <= 0) {
      TowerTargetEid.delete(towerEid);
      return;
    }

    // Get tower position
    const towerX = PositionX.get(towerEid);
    const towerY = PositionY.get(towerEid);
    if (typeof towerX !== 'number' || typeof towerY !== 'number') return;

    // Get live target position (zombie moves every frame)
    const targetPos = getZombiePosition(targetEid);
    if (!targetPos) {
      TowerTargetEid.delete(towerEid);
      return;
    }

    // Calculate angle to target
    const dx = targetPos.x - towerX;
    const dy = targetPos.y - towerY;
    const angleRad = Math.atan2(dy, dx);
    const angleDeg = angleRad * (180 / Math.PI);

    // Get or find the head element
    let headEl = TowerHeadEl.get(towerEid);
    if (!headEl) {
      const sprite = SpriteEl.get(towerEid);
      if (sprite && sprite.querySelector) {
        // Look for the head wrapper element (specific selector for melee to avoid middle wrap)
        if (kind === 'melee') {
          headEl = sprite.querySelector('.head-wrap.melee-head-wrap');
        } else {
          headEl = sprite.querySelector(
            '.head-wrap.arrow-head-wrap, .head-wrap.cannon-head-wrap, .head-wrap'
          ) || sprite.querySelector('.sprite-head, .tower-head, .head');
        }
        if (headEl) {
          TowerHeadEl.set(towerEid, headEl);
          // Set up rotation properties
          headEl.style.transformOrigin = 'center center';
          headEl.style.willChange = 'transform';
        }
      }
    }

    if (!headEl) return;

    // Apply rotation to the head element
    // The head SVG will rotate around its center to point at the zombie
    const offset = KIND_ANGLE_OFFSET[kind] || 0;
    const rot = `rotate(${(angleDeg + offset)}deg)`;
    if (headEl.classList && headEl.classList.contains('head-wrap')) {
      headEl.style.transform = `translate(-50%, -50%) ${rot}`;
    } else {
      // If rotating the inner sprite directly, don't translate
      headEl.style.transformOrigin = 'center center';
      headEl.style.transform = rot;
    }
  }

  /**
   * Update all tower head rotations (call every frame)
   */
  function updateAllTowerRotations() {
    if (!Has.Tower) return;

    for (const towerEid of Has.Tower) {
      const kind = TypeKind.get(towerEid);
      if (TARGETING_TOWERS.has(kind)) {
        rotateTowerHead(towerEid);
      }
    }
  }

  /**
   * Register a tower for targeting
   * @param {number} towerEid - Tower entity ID
   * @param {string} towerKind - Tower type
   * @param {HTMLElement} headEl - Head element to rotate
   */
  function registerTower(towerEid, towerKind, headEl) {
    // Add ALL towers to Has.Tower set (combat system needs them)
    Has.Tower.add(towerEid);
    
    // Only setup targeting/rotation for towers that need it (not melee)
    if (!TARGETING_TOWERS.has(towerKind)) return;
    
    // Store the head element for rotation
    if (headEl) {
      TowerHeadEl.set(towerEid, headEl);
      headEl.style.transformOrigin = 'center center';
      headEl.style.willChange = 'transform';
    }

    // debug(`[Tower] Registered ${towerKind} tower ${towerEid} for targeting`);
  }

  /**
   * Unregister a tower from targeting
   * @param {number} towerEid - Tower entity ID
   */
  function unregisterTower(towerEid) {
    Has.Tower.delete(towerEid);
    TowerTargetEid.delete(towerEid);
    TowerHeadEl.delete(towerEid);
    // debug(`[Tower] Unregistered tower ${towerEid}`);
  }

  return {
    updateTowerTargeting,
    updateAllTowerRotations,
    registerTower,
    unregisterTower,
    // Debug helpers
    getTowerTarget: (towerEid) => TowerTargetEid.get(towerEid),
  };
}
