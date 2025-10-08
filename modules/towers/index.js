/**
 * Unified Tower System
 * Consolidates tower-combat, tower-targeting, and tower-range-indicator
 * 
 * Features:
 * - Unified tower management API
 * - Projectile pooling for performance
 * - Integrated targeting and combat
 * - Range indicator system
 * - Event-driven updates
 */

import { ObjectPool } from '../object-pool.js';
import { Has, PositionX, PositionY, ecsCreateEntity, ecsDestroyEntity, SpriteEl, TypeKind, ColliderCoreR, TowerHeadEl, BuildingTier, BuildingYaw } from '../ecs.js';
import { ZombieHealth, ZombieMaxHealth } from '../zombie-system.js';
import { getTowerCombatConfig, getBuildingTierStats } from '../buildings/index.js';
import { invalidateECSCaches } from '../ecs-enhanced.js';
import eventBus, { GameEvents } from '../event-bus.js';

/**
 * Unified Tower System Class
 */
export class TowerSystem {
  constructor(ctx = {}) {
    this.ctx = ctx;
    this.enabled = true;
    
    // Active projectiles tracking
    this.activeProjectiles = [];
    
    // Tower state maps
    this.TowerLastAttackTime = new Map();
    this.TowerTargetEid = new Map();
    this.TowerHeadEl = new Map();
    
    // Projectile component maps
    this.ProjectileOwnerEid = new Map();
    this.ProjectileTargetEid = new Map();
    this.ProjectileVelX = new Map();
    this.ProjectileVelY = new Map();
    this.ProjectileDamage = new Map();
    this.ProjectileSpeed = new Map();
    this.ProjectilePierceRemaining = new Map();
    this.ProjectileHitEids = new Map();
    this.ProjectileAoERadius = new Map();
    this.ProjectileAoEDamage = new Map();
    
    // Projectile pool for performance
    this.projectilePool = new ObjectPool(
      () => ({ eid: null, kind: null, el: null }),
      (obj) => { obj.eid = null; obj.kind = null; obj.el = null; },
      20, // initial
      100 // max
    );
    
    // Range indicators
    this.rangeIndicators = new Map();
    
    // Config
    this.TOWER_DAMAGE_DISABLED = false;
  }

  /**
   * Initialize tower system
   */
  init() {
    // Export component maps for external access
    if (typeof window !== 'undefined') {
      window.TowerTargetEid = this.TowerTargetEid;
      window.TowerHeadEl = this.TowerHeadEl;
    }
    
    console.log('[TowerSystem] Initialized (unified system)');
  }

  /**
   * Get all towers in the game
   */
  getAllTowers() {
    const { buildings = [] } = this.ctx;
    const towers = buildings.filter(b => {
      const kind = TypeKind.get(b.eid);
      return kind === 'arrow' || kind === 'cannon' || kind === 'melee' || kind === 'bomb' || kind === 'mage' || kind === 'goldmine';
    });
    
    // Debug logging (first time only)
    if (!this._debugLogged && towers.length > 0) {
      this._debugLogged = true;
      console.log('[TowerSystem] Found towers:', towers.length, 'buildings total:', buildings.length);
    }
    
    return towers;
  }

  /**
   * Update all towers (targeting + combat)
   */
  update(now, dt) {
    if (!this.enabled) return;

    const towers = this.getAllTowers();
    
    // Update targeting
    this.updateTargeting(towers, now);
    
    // Update combat (firing)
    this.updateCombat(towers, now);
    
    // Update projectiles
    this.updateProjectiles(now, dt);
  }

  /**
   * Update tower targeting
   */
  updateTargeting(towers, now) {
    const { getAllZombies = () => [], getZombiePosition = () => null, getZombieHealth = () => 0 } = this.ctx;
    const zombies = getAllZombies();
    
    // Debug logging (first time only)
    if (!this._targetDebugLogged && towers.length > 0 && zombies.length > 0) {
      this._targetDebugLogged = true;
      console.log('[TowerSystem] Targeting update - Towers:', towers.length, 'Zombies:', zombies.length);
    }

    for (const tower of towers) {
      const towerEid = tower.eid;
      const kind = TypeKind.get(towerEid);
      
      // Skip non-attacking towers
      if (kind === 'goldmine') continue;

      const towerX = PositionX.get(towerEid);
      const towerY = PositionY.get(towerEid);
      const tier = BuildingTier.get(towerEid) || 1;
      const stats = getBuildingTierStats(kind, tier);
      const range = stats?.range || 300;

      // Find nearest zombie in range
      let nearestZombie = null;
      let nearestDist = Infinity;

      for (const zombie of zombies) {
        const zPos = getZombiePosition(zombie.eid);
        if (!zPos) continue;

        const zHealth = getZombieHealth(zombie.eid);
        if (zHealth <= 0) continue;

        const dx = zPos.x - towerX;
        const dy = zPos.y - towerY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist <= range && dist < nearestDist) {
          nearestDist = dist;
          nearestZombie = zombie;
        }
      }

      // Update target
      if (nearestZombie) {
        this.TowerTargetEid.set(towerEid, nearestZombie.eid);
        
        // Rotate tower head
        const zPos = getZombiePosition(nearestZombie.eid);
        if (zPos) {
          this.rotateTowerHead(towerEid, towerX, towerY, zPos.x, zPos.y);
        }
      } else {
        this.TowerTargetEid.set(towerEid, null);
      }
    }
  }

  /**
   * Rotate tower head to track target
   */
  rotateTowerHead(towerEid, towerX, towerY, targetX, targetY) {
    const headEl = this.TowerHeadEl.get(towerEid);
    if (!headEl) return;

    const dx = targetX - towerX;
    const dy = targetY - towerY;
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);
    
    headEl.style.transform = `translate(-50%, -50%) rotate(${angle}deg)`;
  }

  /**
   * Update tower combat (firing)
   */
  updateCombat(towers, now) {
    // Debug logging (first time only)
    if (!this._combatDebugLogged && towers.length > 0) {
      this._combatDebugLogged = true;
      console.log('[TowerSystem] Combat update - Towers with targets:', 
        towers.filter(t => this.TowerTargetEid.get(t.eid)).length);
    }
    
    for (const tower of towers) {
      const towerEid = tower.eid;
      const kind = TypeKind.get(towerEid);
      
      // Skip non-attacking towers
      if (kind === 'goldmine') continue;

      const targetEid = this.TowerTargetEid.get(towerEid);
      if (!targetEid) continue;

      const { getZombiePosition = () => null, getZombieHealth = () => 0 } = this.ctx;
      const targetHealth = getZombieHealth(targetEid);
      if (targetHealth <= 0) continue;

      // Check attack cooldown
      const tier = BuildingTier.get(towerEid) || 1;
      const stats = getBuildingTierStats(kind, tier);
      const attackSpeed = stats?.attackSpeed || 1000;
      const lastAttack = this.TowerLastAttackTime.get(towerEid) || 0;
      
      if (now - lastAttack < attackSpeed) continue;

      // Fire projectile
      this.fireProjectile(towerEid, targetEid, now);
    }
  }

  /**
   * Fire a projectile from tower to target
   */
  fireProjectile(towerEid, targetEid, now) {
    const kind = TypeKind.get(towerEid);
    const tier = BuildingTier.get(towerEid) || 1;
    const config = getTowerCombatConfig(kind);
    if (!config) {
      console.warn('[TowerSystem] No combat config for tower', kind);
      return;
    }

    const towerX = PositionX.get(towerEid);
    const towerY = PositionY.get(towerEid);
    
    const { getZombiePosition = () => null } = this.ctx;
    const targetPos = getZombiePosition(targetEid);
    if (!targetPos) return;

    // Calculate direction
    const dx = targetPos.x - towerX;
    const dy = targetPos.y - towerY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const dirX = dx / dist;
    const dirY = dy / dist;

    // Spawn position (offset from tower center)
    const spawnX = towerX;
    const spawnY = towerY;

    // Create projectile entity
    const projEid = ecsCreateEntity();
    Has.Position.add(projEid);
    PositionX.set(projEid, spawnX);
    PositionY.set(projEid, spawnY);

    // Velocity
    this.ProjectileVelX.set(projEid, dirX);
    this.ProjectileVelY.set(projEid, dirY);
    this.ProjectileSpeed.set(projEid, config.projectileSpeed);

    // Get tier-specific damage
    const tierStats = getBuildingTierStats(kind, tier);
    const damage = tierStats?.damage || config.damage;
    this.ProjectileDamage.set(projEid, damage);

    // Pierce
    this.ProjectilePierceRemaining.set(projEid, config.pierce || 0);
    this.ProjectileHitEids.set(projEid, new Set());

    // AOE (for bomb/mage)
    if (config.aoeRadius) {
      this.ProjectileAoERadius.set(projEid, config.aoeRadius);
      this.ProjectileAoEDamage.set(projEid, config.aoeDamage || config.damage);
    }

    // Create visual element
    const el = document.createElement('div');
    el.className = `projectile projectile-${kind}`;
    el.style.position = 'absolute';
    el.style.width = '8px';
    el.style.height = '8px';
    el.style.borderRadius = '50%';
    el.style.backgroundColor = kind === 'arrow' ? '#8B4513' : kind === 'cannon' ? '#333' : '#ff6b6b';
    el.style.pointerEvents = 'none';
    el.style.zIndex = '10';

    const { entitiesEl } = this.ctx;
    if (entitiesEl) {
      entitiesEl.appendChild(el);
    }

    Has.Sprite.add(projEid);
    SpriteEl.set(projEid, el);

    // Track projectile
    this.activeProjectiles.push({ eid: projEid, kind });
    
    // Ownership
    this.ProjectileOwnerEid.set(projEid, towerEid);
    this.ProjectileTargetEid.set(projEid, targetEid);

    // Mark last attack time
    this.TowerLastAttackTime.set(towerEid, now);
    
    // Debug logging (first projectile only)
    if (!this._projectileDebugLogged) {
      this._projectileDebugLogged = true;
      console.log('[TowerSystem] Fired projectile:', kind, 'from tower', towerEid, 'damage:', damage);
    }
    
    // Visual effect (pulse for mage/bomb)
    if (kind === 'mage' || kind === 'bomb') {
      const headEl = this.TowerHeadEl.get(towerEid);
      if (headEl) {
        headEl.classList.remove('tower-fire-pulse');
        void headEl.offsetWidth; // Force reflow
        headEl.classList.add('tower-fire-pulse');
      }
    }
  }

  /**
   * Update all projectiles
   */
  updateProjectiles(now, dt) {
    const { getAllZombies = () => [], getZombiePosition = () => null, getZombieHealth = () => 0, updateZombieHealthBar = () => {}, onZombieKilled = () => {} } = this.ctx;
    const zombies = getAllZombies();

    for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
      const proj = this.activeProjectiles[i];
      const projEid = proj.eid;

      // Move projectile
      const x = PositionX.get(projEid);
      const y = PositionY.get(projEid);
      const vx = this.ProjectileVelX.get(projEid);
      const vy = this.ProjectileVelY.get(projEid);
      const speed = this.ProjectileSpeed.get(projEid);

      const newX = x + vx * speed * dt;
      const newY = y + vy * speed * dt;

      PositionX.set(projEid, newX);
      PositionY.set(projEid, newY);

      // Update visual
      const el = SpriteEl.get(projEid);
      if (el) {
        el.style.left = `${newX}px`;
        el.style.top = `${newY}px`;
      }

      // Check collisions
      const hitRadius = 20;
      let hitThisFrame = false;
      const pierceRemaining = this.ProjectilePierceRemaining.get(projEid) || 0;
      const hitEids = this.ProjectileHitEids.get(projEid) || new Set();

      for (const zombie of zombies) {
        if (hitEids.has(zombie.eid)) continue; // Already hit this zombie

        const zPos = getZombiePosition(zombie.eid);
        if (!zPos) continue;

        const dx = zPos.x - newX;
        const dy = zPos.y - newY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist <= hitRadius) {
          // Hit!
          if (!this.TOWER_DAMAGE_DISABLED) {
            const damage = this.ProjectileDamage.get(projEid) || 0;
            const currentHealth = getZombieHealth(zombie.eid);
            const newHealth = Math.max(0, currentHealth - damage);

            ZombieHealth.set(zombie.eid, newHealth);

            if (updateZombieHealthBar) {
              updateZombieHealthBar(zombie.eid);
            }

            if (newHealth <= 0) {
              console.log(`[TowerCombat] Zombie ${zombie.eid} killed by projectile`);
              if (onZombieKilled) {
                onZombieKilled(zombie.eid);
              }
            }
          }

          // Mark as hit
          hitEids.add(zombie.eid);
          this.ProjectileHitEids.set(projEid, hitEids);
          hitThisFrame = true;

          // Reduce pierce
          const newPierce = pierceRemaining - 1;
          this.ProjectilePierceRemaining.set(projEid, newPierce);

          if (newPierce < 0) {
            break; // Projectile exhausted
          }
        }
      }

      // Remove projectile if pierce exhausted or out of bounds
      const pierceExhausted = this.ProjectilePierceRemaining.get(projEid) < 0;
      const outOfBounds = newX < -500 || newX > 17300 || newY < -500 || newY > 17300;

      if (pierceExhausted || outOfBounds) {
        this.destroyProjectile(projEid, i);
      }
    }
  }

  /**
   * Destroy a projectile
   */
  destroyProjectile(projEid, index) {
    // Remove visual
    const el = SpriteEl.get(projEid);
    if (el && el.parentNode) {
      el.parentNode.removeChild(el);
    }

    // Clean up ECS
    ecsDestroyEntity(projEid);
    invalidateECSCaches();

    // Remove from tracking
    if (index !== undefined) {
      this.activeProjectiles.splice(index, 1);
    }

    // Clean up maps
    this.ProjectileOwnerEid.delete(projEid);
    this.ProjectileTargetEid.delete(projEid);
    this.ProjectileVelX.delete(projEid);
    this.ProjectileVelY.delete(projEid);
    this.ProjectileDamage.delete(projEid);
    this.ProjectileSpeed.delete(projEid);
    this.ProjectilePierceRemaining.delete(projEid);
    this.ProjectileHitEids.delete(projEid);
    this.ProjectileAoERadius.delete(projEid);
    this.ProjectileAoEDamage.delete(projEid);
  }

  /**
   * Show range indicator for a tower
   */
  showRangeIndicator(towerEid) {
    if (this.rangeIndicators.has(towerEid)) return;

    const kind = TypeKind.get(towerEid);
    const tier = BuildingTier.get(towerEid) || 1;
    const stats = getBuildingTierStats(kind, tier);
    const range = stats?.range || 300;

    const indicator = document.createElement('div');
    indicator.className = 'tower-range-indicator';
    indicator.style.position = 'absolute';
    indicator.style.width = `${range * 2}px`;
    indicator.style.height = `${range * 2}px`;
    indicator.style.borderRadius = '50%';
    indicator.style.border = '2px dashed rgba(0, 150, 255, 0.5)';
    indicator.style.pointerEvents = 'none';
    indicator.style.zIndex = '3';

    const x = PositionX.get(towerEid);
    const y = PositionY.get(towerEid);
    indicator.style.left = `${x - range}px`;
    indicator.style.top = `${y - range}px`;

    const { gameMap } = this.ctx;
    if (gameMap) {
      gameMap.appendChild(indicator);
    }

    this.rangeIndicators.set(towerEid, indicator);
  }

  /**
   * Hide range indicator for a tower
   */
  hideRangeIndicator(towerEid) {
    const indicator = this.rangeIndicators.get(towerEid);
    if (indicator && indicator.parentNode) {
      indicator.parentNode.removeChild(indicator);
    }
    this.rangeIndicators.delete(towerEid);
  }

  /**
   * Clean up when tower is destroyed
   */
  onTowerDestroyed(towerEid) {
    this.hideRangeIndicator(towerEid);
    this.TowerLastAttackTime.delete(towerEid);
    this.TowerTargetEid.delete(towerEid);
    this.TowerHeadEl.delete(towerEid);
  }

  /**
   * Get statistics
   */
  getStats() {
    return {
      activeTowers: this.getAllTowers().length,
      activeProjectiles: this.activeProjectiles.length,
      projectilePoolStats: this.projectilePool.getStats(),
      rangeIndicators: this.rangeIndicators.size,
    };
  }
}

/**
 * Create tower system instance
 */
export function createTowerSystem(ctx = {}) {
  return new TowerSystem(ctx);
}

// Export for compatibility
export default createTowerSystem;
