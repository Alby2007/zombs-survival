// Tower targeting system for cannon and arrow towers
// Handles closest zombie targeting and head sprite rotation
import { guard } from './logger.js';
import { Has, PositionX, PositionY, TypeKind, TowerTargetEid, TowerTargetX, TowerTargetY, TowerHeadEl } from './ecs.js';
import { ZombieHealth } from './zombie-system.js';

export function initTowerTargeting(ctx = {}) {
  const {
    getAllZombies = () => [], // Function to get all zombie entity IDs
    getZombiePosition = (eid) => ({ x: 0, y: 0 }), // Function to get zombie position
    getZombieHealth = (eid) => 0, // Function to get zombie health
  } = ctx;

  const TARGETING_TOWERS = new Set(['cannon', 'arrow']);
  const TARGETING_RANGE = 200; // Targeting range in pixels
  const TARGETING_UPDATE_INTERVAL = 500; // Update targeting every 500ms
  let lastTargetingUpdate = 0;

  /**
   * Update tower targeting for all targeting towers
   * @param {number} now - Current timestamp
   * @param {number} dt - Delta time since last frame
   */
  function updateTowerTargeting(now, dt) {
    // Only update targeting periodically to avoid performance issues
    if (now - lastTargetingUpdate < TARGETING_UPDATE_INTERVAL) {
      return;
    }
    lastTargetingUpdate = now;

    // Find all towers that need targeting
    const targetingTowers = [];
    if (Has.Tower) {
      for (const eid of Has.Tower) {
        const kind = TypeKind.get(eid);
        if (TARGETING_TOWERS.has(kind)) {
          const tx = PositionX.get(eid);
          const ty = PositionY.get(eid);
          if (typeof tx === 'number' && typeof ty === 'number') {
            targetingTowers.push({ eid, kind, x: tx, y: ty });
          }
        }
      }
    }

    // Update targeting for each tower
    for (const tower of targetingTowers) {
      updateTowerTarget(tower);
    }
  }

  /**
   * Update targeting for a specific tower
   * @param {Object} tower - Tower object with eid, kind, x, y
   */
  function updateTowerTarget(tower) {
    const zombies = getAllZombies();

    if (zombies.length === 0) {
      clearTowerTarget(tower.eid);
      return;
    }

    // Find closest zombie within range
    let closestZombie = null;
    let closestDistance = Infinity;

    for (const zombieEid of zombies) {
      const zombiePos = getZombiePosition(zombieEid);
      if (!zombiePos) continue;

      const distance = Math.hypot(tower.x - zombiePos.x, tower.y - zombiePos.y);

      // Check if zombie is in range and closer than current closest
      if (distance <= TARGETING_RANGE && distance < closestDistance) {
        const health = getZombieHealth(zombieEid);
        if (health > 0) { // Only target living zombies
          closestZombie = zombieEid;
          closestDistance = distance;
        }
      }
    }

    if (closestZombie) {
      setTowerTarget(tower.eid, closestZombie);
    } else {
      clearTowerTarget(tower.eid);
    }
  }

  /**
   * Set tower target to a specific zombie
   * @param {number} towerEid - Tower entity ID
   * @param {number} zombieEid - Target zombie entity ID
   */
  function setTowerTarget(towerEid, zombieEid) {
    const zombiePos = getZombiePosition(zombieEid);
    if (!zombiePos) return;

    TowerTargetEid.set(towerEid, zombieEid);
    TowerTargetX.set(towerEid, zombiePos.x);
    TowerTargetY.set(towerEid, zombiePos.y);
  }

  /**
   * Clear tower target
   * @param {number} towerEid - Tower entity ID
   */
  function clearTowerTarget(towerEid) {
    TowerTargetEid.delete(towerEid);
    TowerTargetX.delete(towerEid);
    TowerTargetY.delete(towerEid);
  }

  /**
   * Update tower head sprite rotation based on current target
   * @param {number} towerEid - Tower entity ID
   */
  function updateTowerHeadRotation(towerEid) {
    const targetEid = TowerTargetEid.get(towerEid);
    const headEl = TowerHeadEl.get(towerEid);

    if (!targetEid || !headEl) return;

    const towerX = PositionX.get(towerEid);
    const towerY = PositionY.get(towerEid);
    const targetX = TowerTargetX.get(towerEid);
    const targetY = TowerTargetY.get(towerEid);

    if (typeof towerX !== 'number' || typeof towerY !== 'number' ||
        typeof targetX !== 'number' || typeof targetY !== 'number') {
      return;
    }

    // Calculate angle from tower to target
    const dx = targetX - towerX;
    const dy = targetY - towerY;
    const angleRad = Math.atan2(dy, dx);
    const angleDeg = angleRad * 180 / Math.PI;

    // Set rotation (the rightmost part of the head sprite should face the target)
    // Add 90 degrees so the right side of the sprite points toward the target
    headEl.style.transform = `rotate(${angleDeg + 90}deg)`;

    // Check if target zombie is still alive
    const health = getZombieHealth(targetEid);
    if (health <= 0) {
      clearTowerTarget(towerEid);
    }
  }

  /**
   * Register a tower for targeting
   * @param {number} towerEid - Tower entity ID
   * @param {string} towerKind - Tower kind ('cannon', 'arrow', etc.)
   * @param {HTMLElement} headEl - Tower head sprite element
   */
  function registerTower(towerEid, towerKind, headEl) {
    if (!TARGETING_TOWERS.has(towerKind)) return;

    Has.Tower.add(towerEid);
    TowerHeadEl.set(towerEid, headEl);

    console.log(`[TowerTargeting] Registered ${towerKind} tower ${towerEid} for targeting`);
  }

  /**
   * Unregister a tower from targeting
   * @param {number} towerEid - Tower entity ID
   */
  function unregisterTower(towerEid) {
    Has.Tower.delete(towerEid);
    clearTowerTarget(towerEid);
    TowerHeadEl.delete(towerEid);

    console.log(`[TowerTargeting] Unregistered tower ${towerEid} from targeting`);
  }

  /**
   * Update all tower head rotations (call this every frame)
   */
  function updateAllTowerRotations() {
    if (Has.Tower) {
      for (const towerEid of Has.Tower) {
        updateTowerHeadRotation(towerEid);
      }
    }
  }

  return {
    updateTowerTargeting,
    registerTower,
    unregisterTower,
    updateAllTowerRotations,
    // For debugging/testing
    getTowerTarget: (towerEid) => TowerTargetEid.get(towerEid),
    getTargetingTowers: () => TARGETING_TOWERS,
    getTargetingRange: () => TARGETING_RANGE,
  };
}
