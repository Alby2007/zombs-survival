/**
 * Tower Combat System V2 - WITH PROJECTILE POOLING
 * 
 * Performance improvements:
 * - Entity pooling: Reuse projectile entities instead of create/destroy
 * - DOM pooling: Reuse projectile div elements
 * - Set pooling: Reuse Set objects for hit tracking
 * - Reduced GC pressure and ECS cache invalidation
 * 
 * API is 100% backward compatible with tower-combat.js
 */
import { debug } from './logger-enhanced.js';
import { Has, PositionX, PositionY, ecsCreateEntity, ecsDestroyEntity, SpriteEl, TypeKind, ColliderCoreR, TowerHeadEl, BuildingTier, BuildingYaw } from './ecs.js';
import { ZombieHealth, ZombieMaxHealth } from './zombie-system-v2.js';
import { getAllTowerCombatConfigs, getBuildingTierStats } from './buildings/index.js';
import { invalidateECSCaches } from './ecs-enhanced.js';
import { ObjectPool } from './object-pool.js';

// TEMPORARY: Disable tower damage for testing zombie attacks
const TOWER_DAMAGE_DISABLED = false;

export const ProjectileOwnerEid = new Map();
export const ProjectileTargetEid = new Map();
export const ProjectileVelocityX = new Map();
export const ProjectileVelocityY = new Map();
export const ProjectileSpeed = new Map();
export const ProjectileDamage = new Map();
export const ProjectileHitEids = new Map();
export const ProjectilePierceRemaining = new Map();
export const ProjectileLifetime = new Map();
export const ProjectileSpawnTime = new Map();
export const ProjectileSpawnX = new Map();
export const ProjectileSpawnY = new Map();

// Melee tower specific
export const MeleeTowerMiddleEl = new Map();
export const MeleeTowerHeadEl = new Map();

// Tower attack state
export const TowerLastAttackTime = new Map();

export function initTowerCombat(ctx = {}) {
  const {
    entitiesEl = null,
    getTowerTarget = (eid) => null,
    getZombiePosition = (eid) => null,
    getZombieHealth = (eid) => 0,
    updateZombieHealthBar = (eid) => {},
    getAllZombies = () => [],
    getZombieVelocity = (eid) => null,
    queryNearby = null,
    onZombieKilled = (eid) => {},
    setTowerFiring = (eid, firing) => {}, // NEW: Notify targeting system of firing state
    setTowerAimPosition = (eid, pos) => {}, // NEW: Pass predicted aim position for accurate rotation
  } = ctx;

  // Load tower configurations
  const TOWER_CONFIGS = getAllTowerCombatConfigs();

  const activeProjectiles = [];
  
  // ============ POOLING SYSTEM ============
  
  // Pool for projectile entities (pre-allocate 50, max 100)
  const projectileEntityPool = new ObjectPool(
    () => ecsCreateEntity(),
    null, // No reset needed, we reset components manually
    50,
    100
  );
  
  // Pool for projectile DOM elements
  const projectileDOMPool = new ObjectPool(
    () => {
      const el = document.createElement('div');
      el.style.position = 'absolute';
      el.style.pointerEvents = 'none';
      el.style.zIndex = '10';
      return el;
    },
    (el) => {
      // Reset element for reuse
      if (el.parentElement) {
        el.parentElement.removeChild(el);
      }
      el.className = '';
      el.style.cssText = 'position: absolute; pointer-events: none; z-index: 10;';
    },
    50,
    100
  );
  
  // Pool for hit tracking sets
  const hitSetPool = new ObjectPool(
    () => new Set(),
    (set) => set.clear(),
    50,
    100
  );
  
  // ============ LINE OF SIGHT ============
  
  function hasLineOfSight(towerX, towerY, targetX, targetY, towerEid) {
    if (!queryNearby) return true;
    
    const dx = targetX - towerX;
    const dy = targetY - towerY;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return false;
    
    const samples = Math.ceil(dist / 32);
    const stepX = dx / samples;
    const stepY = dy / samples;
    
    for (let i = 1; i < samples; i++) {
      const checkX = towerX + stepX * i;
      const checkY = towerY + stepY * i;
      const nearby = queryNearby(checkX, checkY, 16);
      
      for (const entity of nearby) {
        if (entity === towerEid) continue;
        const kind = TypeKind.get(entity);
        if (kind === 'wall' || kind === 'door') {
          return false;
        }
      }
    }
    
    return true;
  }

  // ============ PROJECTILE CREATION (POOLED) ============
  
  function createProjectile(towerEid, towerKind, targetEid, dirX, dirY, spawnX, spawnY, config, now) {
    // Get pooled entity
    const projEid = projectileEntityPool.get();
    
    // Set position
    PositionX.set(projEid, spawnX);
    PositionY.set(projEid, spawnY);
    Has.Position.add(projEid);

    // Type
    Has.Type.add(projEid);
    TypeKind.set(projEid, 'projectile');
    
    // Get tier-specific damage
    const tier = BuildingTier.get(towerEid) || 1;
    const tierStats = getBuildingTierStats(towerKind, tier);
    const damage = tierStats?.damage || config.damage;
    
    // Projectile-specific components
    ProjectileOwnerEid.set(projEid, towerEid);
    ProjectileTargetEid.set(projEid, targetEid);
    ProjectileVelocityX.set(projEid, dirX);
    ProjectileVelocityY.set(projEid, dirY);
    ProjectileSpeed.set(projEid, config.projectileSpeed);
    ProjectileDamage.set(projEid, damage);
    ProjectileLifetime.set(projEid, config.projectileLifetime);
    ProjectileSpawnTime.set(projEid, now);
    ProjectilePierceRemaining.set(projEid, config.pierce || 0);
    ProjectileHitEids.set(projEid, hitSetPool.get()); // Pooled Set
    
    // Store spawn position for max distance check
    ProjectileSpawnX.set(projEid, spawnX);
    ProjectileSpawnY.set(projEid, spawnY);

    // Get pooled DOM element and configure it
    const el = projectileDOMPool.get();
    el.className = `projectile ${towerKind}-projectile`;
    el.style.width = `${config.projectileSize}px`;
    el.style.height = `${config.projectileSize}px`;
    
    // Use asset if available, otherwise use colored circle
    if (config.projectileAsset) {
      el.style.backgroundImage = `url('${config.projectileAsset}')`;
      el.style.backgroundSize = 'contain';
      el.style.backgroundRepeat = 'no-repeat';
      el.style.backgroundPosition = 'center';
    } else if (config.projectileColor) {
      el.style.backgroundColor = config.projectileColor;
      el.style.borderRadius = '50%';
      el.style.boxShadow = '0 0 4px rgba(0, 0, 0, 0.5)';
    }
    
    // Rotate projectile to face direction
    const angle = Math.atan2(dirY, dirX) * (180 / Math.PI);
    const rotationOffset = config.rotationOffset || 0;
    el.style.transform = `translate(-50%, -50%) rotate(${angle + rotationOffset}deg)`;
    el.style.transformOrigin = 'center center';

    // Position in world
    el.style.left = `${spawnX}px`;
    el.style.top = `${spawnY}px`;

    if (entitiesEl) {
      entitiesEl.appendChild(el);
    }

    Has.Sprite.add(projEid);
    SpriteEl.set(projEid, el);

    // Track projectile
    activeProjectiles.push({ eid: projEid, kind: towerKind });

    // Mark last attack time
    TowerLastAttackTime.set(towerEid, now);
    
    return projEid;
  }

  // ============ AIMING (with prediction) ============
  
  function calculateAimPosition(towerEid, towerX, towerY, targetEid, config) {
    const targetPos = getZombiePosition(targetEid);
    if (!targetPos) return null;

    let aimX = targetPos.x;
    let aimY = targetPos.y;

    // Predictive aiming for moving targets
    if (getZombieVelocity && config.projectileSpeed) {
      const velocity = getZombieVelocity(targetEid);
      if (velocity && (velocity.vx !== 0 || velocity.vy !== 0)) {
        const distToTarget = Math.hypot(targetPos.x - towerX, targetPos.y - towerY);
        const timeToHit = distToTarget / config.projectileSpeed;
        
        const predictedX = targetPos.x + velocity.vx * timeToHit;
        const predictedY = targetPos.y + velocity.vy * timeToHit;
        
        const distToPredicted = Math.hypot(predictedX - towerX, predictedY - towerY);
        const refinedTime = distToPredicted / config.projectileSpeed;
        
        aimX = targetPos.x + velocity.vx * refinedTime;
        aimY = targetPos.y + velocity.vy * refinedTime;
      }
    }

    return { x: aimX, y: aimY };
  }

  // ============ TOWER ATTACKS ============
  
  /**
   * Update predicted aim positions for all towers (called every frame)
   * This ensures head rotation always points at predicted position
   */
  function updateTowerAimPositions() {
    if (!Has || !Has.Tower) return;

    for (const towerEid of Has.Tower) {
      const kind = TypeKind.get(towerEid);
      if (!kind || kind === 'melee' || kind === 'goldmine') continue;

      const config = TOWER_CONFIGS[kind];
      if (!config) continue;

      // Get target
      const targetEid = getTowerTarget(towerEid);
      if (!targetEid) {
        // No target - clear predicted position
        setTowerAimPosition(towerEid, null);
        continue;
      }

      // Verify target health
      const health = getZombieHealth(targetEid);
      if (health <= 0) {
        setTowerAimPosition(towerEid, null);
        continue;
      }

      // Get tower position
      const towerX = PositionX.get(towerEid);
      const towerY = PositionY.get(towerEid);
      if (typeof towerX !== 'number' || typeof towerY !== 'number') continue;

      // Calculate predicted aim position
      const aimPos = calculateAimPosition(towerEid, towerX, towerY, targetEid, config);
      if (aimPos) {
        setTowerAimPosition(towerEid, aimPos);
      } else {
        setTowerAimPosition(towerEid, null);
      }
    }
  }
  
  function processTowerAttacks(now) {
    if (!Has.Tower) return;

    for (const towerEid of Has.Tower) {
      const kind = TypeKind.get(towerEid);
      
      // Melee towers use different attack system
      if (kind === 'melee') {
        meleeAttackCone(towerEid, kind, now);
        continue;
      }
      
      // Skip non-attacking towers
      if (kind === 'goldmine') continue;

      const config = TOWER_CONFIGS[kind];
      if (!config) continue;

      // Check cooldown
      const lastAttack = TowerLastAttackTime.get(towerEid) || 0;
      const tier = BuildingTier.get(towerEid) || 1;
      const tierStats = getBuildingTierStats(kind, tier);
      const attackSpeed = tierStats?.attackSpeed || config.cooldown || 1000;
      
      if (now - lastAttack < attackSpeed) continue;

      // Get target
      const targetEid = getTowerTarget(towerEid);
      if (!targetEid) continue;

      // Verify target health
      const health = getZombieHealth(targetEid);
      if (health <= 0) continue;

      // Get tower position
      const towerX = PositionX.get(towerEid);
      const towerY = PositionY.get(towerEid);
      if (typeof towerX !== 'number' || typeof towerY !== 'number') continue;

      // Get aim position (with prediction)
      const aimPos = calculateAimPosition(towerEid, towerX, towerY, targetEid, config);
      if (!aimPos) continue;

      // Check line of sight
      if (!hasLineOfSight(towerX, towerY, aimPos.x, aimPos.y, towerEid)) continue;

      // Calculate direction
      const dx = aimPos.x - towerX;
      const dy = aimPos.y - towerY;
      const dist = Math.hypot(dx, dy);
      if (dist === 0) continue;
      
      const dirX = dx / dist;
      const dirY = dy / dist;

      // Spawn position
      const spawnX = towerX;
      const spawnY = towerY;

      // Mark as firing for instant rotation (predicted position already set by updateTowerAimPositions)
      setTowerFiring(towerEid, true);
      
      // Create projectile (uses pooling)
      createProjectile(towerEid, kind, targetEid, dirX, dirY, spawnX, spawnY, config, now);
      
      // Clear firing state immediately after projectile creation
      // Predicted position stays set for continuous tracking
      setTowerFiring(towerEid, false);
    }
  }

  // ============ PROJECTILE UPDATES ============
  
  function updateProjectiles(frameDt, now, playerPos) {
    // frameDt is already in seconds, don't divide by 1000!
    const dt = frameDt;

    for (let i = activeProjectiles.length - 1; i >= 0; i--) {
      const proj = activeProjectiles[i];
      const projEid = proj.eid;

      // Check lifetime
      const spawnTime = ProjectileSpawnTime.get(projEid);
      const lifetime = ProjectileLifetime.get(projEid);
      if (now - spawnTime > lifetime) {
        destroyProjectile(projEid, i);
        continue;
      }

      // Get current position before update
      let x = PositionX.get(projEid);
      let y = PositionY.get(projEid);
      
      // Safety: Skip if position is invalid
      if (typeof x !== 'number' || typeof y !== 'number') {
        destroyProjectile(projEid, i);
        continue;
      }
      
      // Max distance check: destroy projectiles that have traveled too far
      const spawnX = ProjectileSpawnX.get(projEid);
      const spawnY = ProjectileSpawnY.get(projEid);
      if (typeof spawnX === 'number' && typeof spawnY === 'number') {
        const travelDist = Math.hypot(x - spawnX, y - spawnY);
        const MAX_TRAVEL_DISTANCE = 800; // Destroy after 800px travel (2 seconds at 400px/s)
        if (travelDist > MAX_TRAVEL_DISTANCE) {
          destroyProjectile(projEid, i);
          continue;
        }
      }
      
      // Safety check: destroy projectiles that are way off screen
      if (playerPos) {
        const distFromPlayer = Math.hypot(x - playerPos.x, y - playerPos.y);
        if (distFromPlayer > 2000) { // 2000px from player
          destroyProjectile(projEid, i);
          continue;
        }
      }

      // Get velocity
      const vx = ProjectileVelocityX.get(projEid);
      const vy = ProjectileVelocityY.get(projEid);
      const speed = ProjectileSpeed.get(projEid);
      
      // Safety: Skip if velocity data is invalid
      if (typeof vx !== 'number' || typeof vy !== 'number' || typeof speed !== 'number') {
        destroyProjectile(projEid, i);
        continue;
      }

      // Update position
      x += vx * speed * dt;
      y += vy * speed * dt;
      
      PositionX.set(projEid, x);
      PositionY.set(projEid, y);

      // Check collision with natural obstacles (trees, rocks)
      if (queryNearby) {
        const nearby = queryNearby(x, y, 40); // Check 40px radius (increased from 20)
        
        // Debug: Always log query results for first few projectiles
        if (activeProjectiles.length < 3 && nearby.length > 0) {
          console.log('[Projectile] Query at', x.toFixed(0), y.toFixed(0), 'found', nearby.length, 'entities');
        }
        
        let hitObstacle = false;
        
        for (const entity of nearby) {
          // Skip if entity is the projectile itself
          if (entity === projEid) continue;
          
          const kind = TypeKind.get(entity);
          
          // Debug: Log ALL entities we're checking
          if (activeProjectiles.length < 3) {
            console.log('[Projectile] Checking entity:', entity, 'kind:', kind);
          }
          
          // Destroy projectile if it hits a natural obstacle (not walls/doors)
          if (kind === 'tree' || kind === 'stone') {
            // Calculate actual distance to obstacle center
            const obstacleX = PositionX.get(entity);
            const obstacleY = PositionY.get(entity);
            const obstacleR = ColliderCoreR.get(entity) || 20;
            
            if (typeof obstacleX === 'number' && typeof obstacleY === 'number') {
              const dist = Math.hypot(x - obstacleX, y - obstacleY);
              
              // Debug: Always log distance checks
              if (activeProjectiles.length < 3) {
                console.log('[Projectile] Distance to', kind, ':', dist.toFixed(1), 'vs radius', obstacleR + 8);
              }
              
              // Check if projectile is within obstacle collision radius
              if (dist <= obstacleR + 8) { // 8px projectile size
                console.log('[Projectile] 💥 HIT OBSTACLE!', kind, 'at distance', dist.toFixed(1), 'radius', obstacleR);
                destroyProjectile(projEid, i);
                hitObstacle = true;
                break; // Exit loop after destroying
              }
            }
          }
        }
        
        // If projectile was destroyed by obstacle, skip rest of update
        if (hitObstacle || !activeProjectiles[i] || activeProjectiles[i].eid !== projEid) {
          continue;
        }
      }

      // Update DOM
      const el = SpriteEl.get(projEid);
      if (el && el.parentElement) {
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
      }

      // Check collision with zombies
      handleProjectileCollision(projEid, x, y, i, now);
    }
  }

  // ============ COLLISION DETECTION ============
  
  function handleProjectileCollision(projEid, x, y, arrayIndex, now) {
    const zombies = getAllZombies();
    const damage = ProjectileDamage.get(projEid);
    const hitSet = ProjectileHitEids.get(projEid);
    let pierceRemaining = ProjectilePierceRemaining.get(projEid);

    for (const zombie of zombies) {
      // Extract eid - getAllZombies returns objects {eid, class, x, y, ...} not raw IDs
      const zombieEid = zombie.eid || zombie;
      
      // Skip if already hit
      if (hitSet.has(zombieEid)) continue;

      const health = getZombieHealth(zombieEid);
      if (health <= 0) continue;

      const zombiePos = getZombiePosition(zombieEid);
      if (!zombiePos) continue;

      // Simple circle collision (increased radius for more reliable hits)
      const dist = Math.hypot(zombiePos.x - x, zombiePos.y - y);
      const COLLISION_RADIUS = 48; // Increased from 24 to 48 for better hit detection
      
      if (dist > COLLISION_RADIUS) continue;

      // Hit!
      hitSet.add(zombieEid);

      // Apply damage
      if (!TOWER_DAMAGE_DISABLED) {
        const newHealth = Math.max(0, health - damage);
        ZombieHealth.set(zombieEid, newHealth);
        updateZombieHealthBar(zombieEid);

        if (newHealth <= 0) {
          onZombieKilled(zombieEid);
        }
      }

      // Check pierce - destroy projectile if no pierce remaining
      if (pierceRemaining <= 0) {
        destroyProjectile(projEid, arrayIndex);
        return; // Important: exit immediately after destroying
      }

      // Reduce pierce count for next potential hit
      pierceRemaining--;
      ProjectilePierceRemaining.set(projEid, pierceRemaining);
    }
  }

  // ============ PROJECTILE DESTRUCTION (POOLED) ============
  
  let destroyCount = 0;
  
  function destroyProjectile(projEid, arrayIndex) {
    // Debug: log first few destroys
    if (destroyCount < 3) {
      destroyCount++;
      const el = SpriteEl.get(projEid);
      console.log('[TowerCombat-V2] Destroying projectile:', {
        projEid,
        arrayIndex,
        hasEl: !!el,
        elParent: el?.parentElement,
        activeCount: activeProjectiles.length
      });
    }
    
    // Remove DOM element and return to pool
    const el = SpriteEl.get(projEid);
    if (el) {
      // IMPORTANT: Remove from DOM before returning to pool
      if (el.parentElement) {
        el.parentElement.removeChild(el);
      }
      projectileDOMPool.release(el);
    }

    // Return hit set to pool
    const hitSet = ProjectileHitEids.get(projEid);
    if (hitSet) {
      hitSetPool.release(hitSet);
    }

    // Clean up ECS components (but keep entity for pool)
    Has.Position.delete(projEid);
    Has.Sprite.delete(projEid);
    Has.Type.delete(projEid);
    PositionX.delete(projEid);
    PositionY.delete(projEid);
    SpriteEl.delete(projEid);
    TypeKind.delete(projEid);
    
    ProjectileOwnerEid.delete(projEid);
    ProjectileTargetEid.delete(projEid);
    ProjectileVelocityX.delete(projEid);
    ProjectilePierceRemaining.delete(projEid);
    ProjectileHitEids.delete(projEid);
    ProjectileVelocityY.delete(projEid);
    ProjectileSpeed.delete(projEid);
    ProjectileDamage.delete(projEid);
    ProjectileLifetime.delete(projEid);
    ProjectileSpawnTime.delete(projEid);
    ProjectileSpawnX.delete(projEid);
    ProjectileSpawnY.delete(projEid);

    // Return entity to pool
    projectileEntityPool.release(projEid);

    // Remove from active list
    if (typeof arrayIndex === 'number') {
      activeProjectiles.splice(arrayIndex, 1);
    } else {
      const idx = activeProjectiles.findIndex(p => p.eid === projEid);
      if (idx !== -1) {
        activeProjectiles.splice(idx, 1);
      }
    }
  }

  // ============ MELEE ATTACKS ============
  
  function meleeAttackCone(towerEid, towerKind, now) {
    const config = TOWER_CONFIGS[towerKind];
    if (!config || !config.isMelee) return;
    
    const tier = BuildingTier.get(towerEid) || 1;
    const tierStats = getBuildingTierStats(towerKind, tier);
    const damage = tierStats?.damage || config.damage;

    const towerX = PositionX.get(towerEid);
    const towerY = PositionY.get(towerEid);
    if (typeof towerX !== 'number' || typeof towerY !== 'number') return;

    const targetEid = getTowerTarget(towerEid);
    if (!targetEid) return;

    const lastAttack = TowerLastAttackTime.get(towerEid) || 0;
    const attackSpeed = tierStats?.attackSpeed || config.cooldown || 1000;
    
    if (now - lastAttack < attackSpeed) return;

    const targetPos = getZombiePosition(targetEid);
    if (!targetPos) return;

    const health = getZombieHealth(targetEid);
    if (health <= 0) return;

    const dist = Math.hypot(targetPos.x - towerX, targetPos.y - towerY);
    const range = tierStats?.range || config.range || 100;
    
    if (dist > range) return;

    // Apply damage
    if (!TOWER_DAMAGE_DISABLED) {
      const newHealth = Math.max(0, health - damage);
      ZombieHealth.set(targetEid, newHealth);
      updateZombieHealthBar(targetEid);

      if (newHealth <= 0) {
        onZombieKilled(targetEid);
      }
    }

    TowerLastAttackTime.set(towerEid, now);

    // Visual feedback (swing animation)
    triggerMeleeSwing(towerEid);
  }

  function triggerMeleeSwing(towerEid) {
    const middleEl = MeleeTowerMiddleEl.get(towerEid);
    const headEl = MeleeTowerHeadEl.get(towerEid);
    
    // Safety: Check element is still in DOM before manipulating
    if (middleEl && middleEl.parentElement) {
      middleEl.classList.remove('melee-swing');
      void middleEl.offsetWidth;
      middleEl.classList.add('melee-swing');
    }
    
    if (headEl && headEl.parentElement) {
      headEl.classList.remove('melee-swing');
      void headEl.offsetWidth;
      headEl.classList.add('melee-swing');
    }
  }

  // ============ CLEANUP ============
  
  function clearAllProjectiles() {
    for (let i = activeProjectiles.length - 1; i >= 0; i--) {
      destroyProjectile(activeProjectiles[i].eid, i);
    }
    activeProjectiles.length = 0;
  }

  // ============ API (100% compatible) ============
  
  return {
    processTowerAttacks,
    updateTowerAimPositions, // NEW: Update predicted aim positions every frame
    updateProjectiles,
    clearAllProjectiles,
    getActiveProjectileCount: () => activeProjectiles.length,
    MeleeTowerMiddleEl,
    MeleeTowerHeadEl,
    // Debug: Pool stats
    getPoolStats: () => ({
      entities: projectileEntityPool.getStats(),
      dom: projectileDOMPool.getStats(),
      hitSets: hitSetPool.getStats(),
    }),
  };
}
