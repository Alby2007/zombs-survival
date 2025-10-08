/**
 * Tower Combat System
 * Handles tower firing, projectiles, and damage
 */
import { debug } from './logger-enhanced.js';
import { Has, PositionX, PositionY, ecsCreateEntity, ecsDestroyEntity, SpriteEl, TypeKind, ColliderCoreR, TowerHeadEl, BuildingTier, BuildingYaw } from './ecs.js';
import { ZombieHealth, ZombieMaxHealth } from './zombie-system.js';
import { getAllTowerCombatConfigs, getBuildingTierStats } from './buildings/index.js';
import { invalidateECSCaches } from './ecs-enhanced.js';

// TEMPORARY: Disable tower damage for testing zombie attacks
const TOWER_DAMAGE_DISABLED = false;

export const ProjectileOwnerEid = new Map(); // Tower that fired this projectile
export const ProjectileTargetEid = new Map(); // Target zombie
export const ProjectileVelocityX = new Map(); // X velocity
export const ProjectileVelocityY = new Map(); // Y velocity
export const ProjectileSpeed = new Map(); // Speed in pixels/second
export const ProjectileDamage = new Map(); // Damage dealt
export const ProjectileHitEids = new Map(); // Set of zombie eids already hit
export const ProjectilePierceRemaining = new Map(); // Number of pierce remaining
export const ProjectileLifetime = new Map(); // Max lifetime in milliseconds
export const ProjectileSpawnTime = new Map(); // When projectile was created

// Melee tower specific
export const MeleeTowerMiddleEl = new Map(); // Middle sprite element for animation
export const MeleeTowerHeadEl = new Map(); // Head sprite element for animation

// Tower attack state
export const TowerLastAttackTime = new Map(); // Last time tower fired
export function initTowerCombat(ctx = {}) {
  const {
    entitiesEl = null,
    getTowerTarget = (eid) => null,
    getZombiePosition = (eid) => null,
    getZombieHealth = (eid) => 0,
    updateZombieHealthBar = (eid) => {},
    getAllZombies = () => [], // Function to get all active zombies
    getZombieVelocity = (eid) => null, // Function to get zombie velocity for predictive aiming
    queryNearby = null, // Function to query nearby entities for line of sight
  } = ctx;

  // Load tower configurations from building modules
  const TOWER_CONFIGS = getAllTowerCombatConfigs();

  const activeProjectiles = []; // Track all active projectiles

  /**
   * Check if there's a clear line of sight between tower and target
   */
  function hasLineOfSight(towerX, towerY, targetX, targetY, towerEid) {
    if (!queryNearby) return true; // If no query function, allow shooting
    
    // Get direction and distance
    const dx = targetX - towerX;
    const dy = targetY - towerY;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return false;
    
    // Check points along the line for building intersections
    const steps = Math.ceil(dist / 20); // Check every 20 pixels
    const stepX = dx / steps;
    const stepY = dy / steps;
    
    for (let i = 1; i < steps; i++) {
      const checkX = towerX + stepX * i;
      const checkY = towerY + stepY * i;
      
      // Query nearby entities at this point
      const nearby = queryNearby(checkX, checkY, 40); // 40px radius check
      if (!Array.isArray(nearby)) continue;
      
      for (const entity of nearby) {
        if (!entity || entity.eid === towerEid) continue;
        
        // Check entity kind
        const kind = entity.kind || TypeKind.get(entity.eid);
        if (!kind || kind === 'zombie' || kind === 'projectile') continue;
        
        // ONLY block line of sight for nature (trees/stones)
        // Player-placed buildings don't block line of sight
        const isNature = kind === 'tree' || kind === 'stone';
        if (!isNature) continue; // Skip player buildings
        
        // Check if this nature object blocks the line
        const ex = entity.x ?? PositionX.get(entity.eid);
        const ey = entity.y ?? PositionY.get(entity.eid);
        if (typeof ex !== 'number' || typeof ey !== 'number') continue;
        
        // Get collision radius
        let radius = entity.r;
        if (typeof radius !== 'number') {
          radius = ColliderCoreR.get(entity.eid) || 0;
        }
        
        // Check if line passes through nature object
        const distToBuilding = Math.hypot(checkX - ex, checkY - ey);
        if (distToBuilding < radius) {
          return false; // Nature blocks line of sight
        }
      }
    }
    
    return true; // Clear line of sight
  }

  /**
   * Check if tower can fire
   */
  function canTowerFire(towerEid, towerKind, now) {
    const config = TOWER_CONFIGS[towerKind];
    if (!config) return false;

    const lastAttack = TowerLastAttackTime.get(towerEid) || 0;
    
    // Get tier-specific cooldown
    const tier = BuildingTier.get(towerEid) || 1;
    const tierStats = getBuildingTierStats(towerKind, tier);
    const cooldown = tierStats?.fireRate || config.cooldown || 1000;
    
    const canFire = (now - lastAttack) >= cooldown;
    
    if (towerKind === 'melee') {
      console.log(`[Melee] canFire check: tier=${tier}, cooldown=${cooldown}, lastAttack=${lastAttack}, now=${now}, timeSince=${now-lastAttack}, canFire=${canFire}`);
    }
    
    return canFire;
  }

  /**
   * Create a projectile entity
   */
  function createProjectile(towerEid, towerKind, targetEid, dirX, dirY, spawnX, spawnY, config, now) {
    const projEid = ecsCreateEntity();
    
    // Set position
    PositionX.set(projEid, spawnX);
    PositionY.set(projEid, spawnY);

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
    ProjectileHitEids.set(projEid, new Set());

    // Create DOM element
    const el = document.createElement('div');
    el.className = `projectile ${towerKind}-projectile`;
    el.style.position = 'absolute';
    el.style.width = `${config.projectileSize}px`;
    el.style.height = `${config.projectileSize}px`;
    el.style.pointerEvents = 'none';
    el.style.zIndex = '10';
    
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
    
    // Rotate projectile to face direction (with offset for SVG orientation)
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
    
    // Reduced logging for performance
    // console.log(`[TowerCombat] Created ${towerKind} projectile ${projEid} at (${spawnX}, ${spawnY}), vel: (${dirX}, ${dirY}), pierce: ${config.pierce || 0}`);

    // Mark last attack time
    TowerLastAttackTime.set(towerEid, now);
    
    // Pulse animation for mage and bomb tower heads
    if (towerKind === 'mage' || towerKind === 'bomb') {
      const headEl = TowerHeadEl.get(towerEid);
      if (headEl) {
        // Remove any existing animation class first
        headEl.classList.remove('tower-fire-pulse');
        // Force reflow to restart animation
        void headEl.offsetWidth;
        // Add animation class
        headEl.classList.add('tower-fire-pulse');
        // Remove class after animation completes
        setTimeout(() => {
          headEl.classList.remove('tower-fire-pulse');
        }, 300);
      }
    }
    
    // Invalidate ECS query caches after creating projectile entity
    invalidateECSCaches();
    
    // Projectile created successfully
  }

  /**
   * Fire projectile from tower with predictive aiming
   */
  function fireTowerProjectile(towerEid, towerKind, targetEid, now) {
    const config = TOWER_CONFIGS[towerKind];
    if (!config) return;

    // Get tower position
    const towerX = PositionX.get(towerEid);
    const towerY = PositionY.get(towerEid);
    if (typeof towerX !== 'number' || typeof towerY !== 'number') return;

    // Get target position
    const targetPos = getZombiePosition(targetEid);
    if (!targetPos) return;

    // Check line of sight - don't fire if target is blocked by buildings
    if (!hasLineOfSight(towerX, towerY, targetPos.x, targetPos.y, towerEid)) {
      return; // Target is blocked by buildings
    }

    // Predictive aiming: calculate where zombie will be when projectile arrives
    let aimX = targetPos.x;
    let aimY = targetPos.y;
    
    const velocity = getZombieVelocity ? getZombieVelocity(targetEid) : null;
    if (velocity && (velocity.vx !== 0 || velocity.vy !== 0)) {
      // Calculate time for projectile to reach current target position
      const distToTarget = Math.hypot(targetPos.x - towerX, targetPos.y - towerY);
      const timeToHit = distToTarget / config.projectileSpeed;
      
      // Predict where zombie will be
      const predictedX = targetPos.x + velocity.vx * timeToHit;
      const predictedY = targetPos.y + velocity.vy * timeToHit;
      
      // Recalculate time with predicted position (one iteration of refinement)
      const distToPredicted = Math.hypot(predictedX - towerX, predictedY - towerY);
      const refinedTime = distToPredicted / config.projectileSpeed;
      
      // Final prediction
      aimX = targetPos.x + velocity.vx * refinedTime;
      aimY = targetPos.y + velocity.vy * refinedTime;
    }

    // Calculate direction to aim point
    const dx = aimX - towerX;
    const dy = aimY - towerY;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return;

    const baseAngle = Math.atan2(dy, dx);

    // Handle spread pattern for mage tower
    if (config.spread && config.spreadAngle) {
      // Fire 3 projectiles: center, left, right
      const spreadRad = (config.spreadAngle * Math.PI) / 180;
      const angles = [0, -spreadRad, spreadRad]; // Center, left, right
      
      for (const angleOffset of angles) {
        const finalAngle = baseAngle + angleOffset;
        const dirX = Math.cos(finalAngle);
        const dirY = Math.sin(finalAngle);
        
        createProjectile(towerEid, towerKind, targetEid, dirX, dirY, towerX, towerY, config, now);
      }
    } else {
      // Single projectile
      const dirX = dx / dist;
      const dirY = dy / dist;
      
      // Offset spawn position for cannon to spawn from barrel tip
      let spawnX = towerX;
      let spawnY = towerY;
      if (towerKind === 'cannon') {
        const barrelLength = 40;
        spawnX += dirX * barrelLength;
        spawnY += dirY * barrelLength;
      }
      
      createProjectile(towerEid, towerKind, targetEid, dirX, dirY, spawnX, spawnY, config, now);
    }
  }

  /**
   * Update all projectiles - movement and collision
   */
  function updateProjectiles(dt, now, playerPos = null) {
    if (activeProjectiles.length === 0) return;

    for (let i = activeProjectiles.length - 1; i >= 0; i--) {
      const proj = activeProjectiles[i];
      const projEid = proj.eid;
      
      // Check lifetime
      const spawnTime = ProjectileSpawnTime.get(projEid) || 0;
      const lifetime = ProjectileLifetime.get(projEid) || 3000;
      if (now - spawnTime > lifetime) {
        destroyProjectile(projEid, i);
        continue;
      }

      // Get projectile position
      const x = PositionX.get(projEid);
      const y = PositionY.get(projEid);
      if (typeof x !== 'number' || typeof y !== 'number') {
        destroyProjectile(projEid, i);
        continue;
      }

      // Get velocity
      const vx = ProjectileVelocityX.get(projEid) || 0;
      const vy = ProjectileVelocityY.get(projEid) || 0;
      const speed = ProjectileSpeed.get(projEid) || 0;

      // Move projectile
      const newX = x + vx * speed * dt;
      const newY = y + vy * speed * dt;
      PositionX.set(projEid, newX);
      PositionY.set(projEid, newY);

      // Update DOM position
      const el = SpriteEl.get(projEid);
      if (el) {
        el.style.left = `${newX}px`;
        el.style.top = `${newY}px`;
      }

      // Check collision with buildings, nature, and player
      const projKind = proj.kind;
      const hitRadius = 25; // 25px collision radius
      let projectileDestroyed = false;
      
      // Check player collision first
      if (playerPos && typeof playerPos.x === 'number' && typeof playerPos.y === 'number') {
        const playerRadius = 18; // PLAYER_CORE_R from app.js
        const dist = Math.hypot(newX - playerPos.x, newY - playerPos.y);
        if (dist <= hitRadius + playerRadius) {
          console.log(`[TowerCombat] Projectile ${projEid} hit player at (${playerPos.x}, ${playerPos.y}), dist: ${dist.toFixed(1)}`);
          destroyProjectile(projEid, i);
          projectileDestroyed = true;
        }
      }
      
      if (!projectileDestroyed && queryNearby) {
        const ownerTowerEid = ProjectileOwnerEid.get(projEid); // Don't collide with tower that fired this
        const nearby = queryNearby(newX, newY, hitRadius + 50);
        if (Array.isArray(nearby)) {
          for (const entity of nearby) {
            if (!entity || entity.eid === projEid) continue;
            
            // Skip the tower that fired this projectile
            if (entity.eid === ownerTowerEid) continue;
            
            const kind = entity.kind || TypeKind.get(entity.eid);
            if (!kind) continue;
            
            // Skip zombies and other projectiles - handled separately
            if (kind === 'zombie' || kind === 'projectile') continue;
            
            // Check collision ONLY with nature (trees/stones)
            // Projectiles can pass through player-placed buildings
            const isNature = kind === 'tree' || kind === 'stone';
            
            // Only check collision with nature objects
            if (isNature) {
              const ex = entity.x ?? PositionX.get(entity.eid);
              const ey = entity.y ?? PositionY.get(entity.eid);
              if (typeof ex !== 'number' || typeof ey !== 'number') continue;
              
              const dist = Math.hypot(newX - ex, newY - ey);
              const entityRadius = entity.r ?? ColliderCoreR.get(entity.eid) ?? 30;
              
              if (dist <= hitRadius + entityRadius) {
                // Collision detected - destroy projectile
                console.log(`[TowerCombat] Projectile hit ${kind} at (${ex}, ${ey})`);
                destroyProjectile(projEid, i);
                projectileDestroyed = true;
                break;
              }
            }
          }
        }
      }
      
      // Skip further processing if projectile was destroyed
      if (projectileDestroyed) continue;

      // Check collision with ALL zombies (not just original target)
      const hitEids = ProjectileHitEids.get(projEid) || new Set();
      const pierceRemaining = ProjectilePierceRemaining.get(projEid) || 0;
      
      // Get all zombies and check collision with each
      const allZombies = getAllZombies();
      let hitThisFrame = false;
      
      for (const zombie of allZombies) {
        const zombieEid = zombie.eid;
        
        // Skip if already hit by this projectile
        if (hitEids.has(zombieEid)) continue;
        
        const zombiePos = getZombiePosition(zombieEid);
        const zombieHealth = getZombieHealth(zombieEid);
        
        // Skip if zombie is dead or invalid
        if (!zombiePos || !zombieHealth || zombieHealth <= 0) continue;
        
        // Check distance
        const dist = Math.hypot(zombiePos.x - newX, zombiePos.y - newY);
        
        if (dist <= hitRadius) {
          // Hit! Deal damage (unless disabled for testing)
          if (!TOWER_DAMAGE_DISABLED) {
            const damage = ProjectileDamage.get(projEid) || 0;
            const currentHealth = getZombieHealth(zombieEid);
            const maxHealth = ZombieMaxHealth.get(zombieEid) || 100;
            const newHealth = Math.max(0, currentHealth - damage);
            
            ZombieHealth.set(zombieEid, newHealth);
            // Reduced logging for performance
            // console.log(`[TowerCombat] Projectile hit zombie ${zombieEid} for ${damage} damage (${newHealth}/${maxHealth})`);

            // Update health bar
            if (updateZombieHealthBar) {
              updateZombieHealthBar(zombieEid);
            }

            // Check if zombie died
            if (newHealth <= 0) {
              console.log(`[TowerCombat] Zombie ${zombieEid} killed by projectile`);
              if (ctx.onZombieKilled) {
                ctx.onZombieKilled(zombieEid);
              }
            }

            // AOE damage for bomb projectiles
            const projKind = proj.kind;
            const config = TOWER_CONFIGS[projKind];
            if (config && config.isAOE && config.aoeDamage && config.aoeRadius) {
              console.log(`[TowerCombat] Bomb explosion at (${newX}, ${newY}) - radius: ${config.aoeRadius}px, damage: ${config.aoeDamage}`);
              // Get all zombies in AOE radius
              const allZombies = getAllZombies ? getAllZombies() : [];
              for (const aoeZombieEid of allZombies) {
                // Skip the zombie that was directly hit (already took direct damage)
                if (aoeZombieEid === zombieEid) continue;
                
                const aoeZombiePos = getZombiePosition(aoeZombieEid);
                if (!aoeZombiePos) continue;
                
                const aoeDist = Math.hypot(aoeZombiePos.x - newX, aoeZombiePos.y - newY);
                if (aoeDist <= config.aoeRadius) {
                  const aoeCurrentHealth = getZombieHealth(aoeZombieEid);
                  const aoeMaxHealth = ZombieMaxHealth.get(aoeZombieEid) || 100;
                  const aoeNewHealth = Math.max(0, aoeCurrentHealth - config.aoeDamage);
                  
                  ZombieHealth.set(aoeZombieEid, aoeNewHealth);
                  console.log(`[TowerCombat] AOE hit zombie ${aoeZombieEid} for ${config.aoeDamage} damage (${aoeNewHealth}/${aoeMaxHealth})`);
                  
                  if (updateZombieHealthBar) {
                    updateZombieHealthBar(aoeZombieEid);
                  }
                  
                  if (aoeNewHealth <= 0) {
                    console.log(`[TowerCombat] Zombie ${aoeZombieEid} killed by AOE`);
                    if (ctx.onZombieKilled) {
                      ctx.onZombieKilled(aoeZombieEid);
                    }
                  }
                }
              }
            }
          } else {
            // console.log(`[TowerCombat] Projectile hit zombie ${zombieEid} but damage is DISABLED for testing`);
          }

          // Mark as hit
          hitEids.add(zombieEid);
          ProjectileHitEids.set(projEid, hitEids);
          hitThisFrame = true;
          
          // Reduce pierce count for all projectiles
          const newPierce = pierceRemaining - 1;
          ProjectilePierceRemaining.set(projEid, newPierce);
          
          // Destroy projectile if no pierce remaining
          if (newPierce < 0) {
            destroyProjectile(projEid, i);
            break; // Exit loop since projectile is destroyed
          }
          
          // For non-piercing projectiles (pierce=0), stop after first hit
          if (pierceRemaining === 0) {
            break;
          }
        }
      }
      
      // If projectile hit something and has no pierce, it was already destroyed above
      if (hitThisFrame && pierceRemaining < 0) {
        continue;
      }
    }
  }

  /**
   * Destroy projectile and remove from tracking
   */
  function destroyProjectile(projEid, arrayIndex) {
    // Remove DOM element
    const el = SpriteEl.get(projEid);
    if (el && el.parentElement) {
      el.parentElement.removeChild(el);
    }

    // Clean up ECS components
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

    // Destroy entity
    ecsDestroyEntity(projEid);

    // Remove from active list
    if (typeof arrayIndex === 'number') {
      activeProjectiles.splice(arrayIndex, 1);
    } else {
      const idx = activeProjectiles.indexOf(projEid);
      if (idx !== -1) {
        activeProjectiles.splice(idx, 1);
      }
    }
  }

  /**
   * Melee tower attack - rotates to face nearest zombie, attacks in cone
   */
  function meleeAttackCone(towerEid, towerKind, now) {
    const config = TOWER_CONFIGS[towerKind];
    if (!config || !config.isMelee) return;
    
    // Get tier-specific damage
    const tier = BuildingTier.get(towerEid) || 1;
    const tierStats = getBuildingTierStats(towerKind, tier);
    const damage = tierStats?.damage || config.damage;

    // Get tower position
    const towerX = PositionX.get(towerEid);
    const towerY = PositionY.get(towerEid);
    if (typeof towerX !== 'number' || typeof towerY !== 'number') return;

    // Find nearest zombie to determine rotation angle
    const allZombies = getAllZombies ? getAllZombies() : [];
    let nearestDist = Infinity;
    let nearestAngle = 0; // Default face right
    
    for (const zombie of allZombies) {
      const zombieEid = zombie.eid || zombie;
      const zombiePos = getZombiePosition(zombieEid);
      if (!zombiePos) continue;
      
      const dist = Math.hypot(zombiePos.x - towerX, zombiePos.y - towerY);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestAngle = Math.atan2(zombiePos.y - towerY, zombiePos.x - towerX);
      }
    }
    
    // Get building's initial rotation (from placement)
    const buildingYaw = BuildingYaw.get(towerEid) || 0; // degrees
    const buildingYawRad = (buildingYaw * Math.PI / 180); // convert to radians
    
    // World-space angle for damage cone (zombies are in world space)
    const worldAngle = nearestAngle;
    const worldAngleDeg = (worldAngle * 180 / Math.PI);
    
    // Building-local angle for visual rotation (middle element is in building's rotated space)
    const localAngle = nearestAngle - buildingYawRad;
    const localAngleDeg = (localAngle * 180 / Math.PI);
    
    console.log(`[MeleeAttackCone] Building yaw: ${buildingYaw}°, World angle: ${worldAngleDeg.toFixed(0)}°, Local angle: ${localAngleDeg.toFixed(0)}°`);
    
    // Get middle and head sprite elements
    const middleEl = MeleeTowerMiddleEl.get(towerEid);
    const headEl = MeleeTowerHeadEl.get(towerEid);
    console.log(`[MeleeAttackCone] Tower ${towerEid} attacking towards local ${localAngleDeg.toFixed(0)}°`);
    
    if (middleEl) {
      // Calculate push offset using LOCAL angle (building's coordinate space)
      const pushDist = config.pushDistance || 0.3;
      const pushX = Math.cos(localAngle) * pushDist * 100; // As percentage
      const pushY = Math.sin(localAngle) * pushDist * 100;
      
      // Store references in closure to ensure they persist
      const storedMiddleEl = middleEl;
      const storedHeadEl = headEl;
      
      console.log(`[MeleeAttackCone] Rotating to ${localAngleDeg.toFixed(0)}° and pushing`);
      
      // Rotate middle AND head together, push middle forward (use LOCAL angle - relative to building)
      storedMiddleEl.style.transition = `transform ${config.pushDuration}ms ease-out, left ${config.pushDuration}ms ease-out, top ${config.pushDuration}ms ease-out`;
      storedMiddleEl.style.transform = `translate(-50%, -50%) rotate(${localAngleDeg}deg)`;
      storedMiddleEl.style.left = `${50 + pushX}%`;
      storedMiddleEl.style.top = `${50 + pushY}%`;
      
      // Rotate head to match middle
      if (storedHeadEl) {
        storedHeadEl.style.transition = `transform ${config.pushDuration}ms ease-out`;
        storedHeadEl.style.transform = `translate(-50%, -50%) rotate(${localAngleDeg}deg)`;
      }
      
      console.log(`[MeleeAttackCone] Middle pushed to (${(50 + pushX).toFixed(1)}%, ${(50 + pushY).toFixed(1)}%)`);

      
      // Return to original position after animation (keeping rotation)
      setTimeout(() => {
        console.log(`[MeleeAttackCone] Returning to rest position for tower ${towerEid}`);
        
        // Reset middle to original position (50%, 50%) but keep rotation
        if (storedMiddleEl && storedMiddleEl.style) {
          storedMiddleEl.style.transition = `transform ${config.pushDuration}ms ease-out, left ${config.pushDuration}ms ease-out, top ${config.pushDuration}ms ease-out`;
          storedMiddleEl.style.transform = `translate(-50%, -50%) rotate(${localAngleDeg}deg)`; // Keep rotation
          storedMiddleEl.style.left = '50%';
          storedMiddleEl.style.top = '50%';
          console.log(`[MeleeAttackCone] Middle retracted to (50%, 50%) at ${localAngleDeg.toFixed(0)}°`);
          
          // Clear transition after animation completes
          setTimeout(() => {
            if (storedMiddleEl && storedMiddleEl.style) {
              storedMiddleEl.style.transition = '';
            }
            if (storedHeadEl && storedHeadEl.style) {
              storedHeadEl.style.transition = '';
            }
          }, config.pushDuration);
        }
        
        // Head stays rotated at rest position (no push)
        if (storedHeadEl && storedHeadEl.style) {
          storedHeadEl.style.transform = `translate(-50%, -50%) rotate(${localAngleDeg}deg)`;
        }
        
        console.log(`[MeleeAttackCone] Attack animation complete for tower ${towerEid}`);
      }, config.pushDuration);
    } else {
      console.warn(`[MeleeAttackCone] No middle element found for tower ${towerEid}!`);
    }

    // Deal damage to ALL zombies in fixed cone
    if (!TOWER_DAMAGE_DISABLED) {
      const allZombies = getAllZombies ? getAllZombies() : [];
      const coneAngleRad = (config.coneAngle * Math.PI) / 180;
      const halfCone = coneAngleRad / 2;
      let hitCount = 0;

      console.log(`[MeleeAttackCone] Checking ${allZombies.length} zombies in ${config.coneAngle}° fixed cone`);

      for (const zombie of allZombies) {
        // Extract eid from zombie object {eid, class, color, tier, x, y, el}
        const zombieEid = zombie.eid || zombie;
        
        const zombiePos = getZombiePosition(zombieEid);
        if (!zombiePos) continue;

        const zombieHealth = getZombieHealth(zombieEid);
        if (!zombieHealth || zombieHealth <= 0) continue;

        // Check if zombie is in range
        const zdx = zombiePos.x - towerX;
        const zdy = zombiePos.y - towerY;
        const dist = Math.hypot(zdx, zdy);
        
        if (dist > config.range) continue;

        // Check if zombie is within cone angle (use WORLD angle - zombies are in world space)
        const zombieAngle = Math.atan2(zdy, zdx);
        let angleDiff = zombieAngle - worldAngle;
        
        // Normalize angle difference to [-PI, PI]
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        const absAngleDiff = Math.abs(angleDiff);
        
        if (absAngleDiff <= halfCone) {
          // Zombie is in fixed cone - deal damage
          const maxHealth = ZombieMaxHealth.get(zombieEid) || 100;
          const newHealth = Math.max(0, zombieHealth - damage);
          
          ZombieHealth.set(zombieEid, newHealth);
          hitCount++;
          console.log(`[MeleeAttackCone] ✓ Hit zombie ${zombieEid} for ${damage} damage (${newHealth}/${maxHealth}) at ${dist.toFixed(0)}px`);
          
          if (updateZombieHealthBar) {
            updateZombieHealthBar(zombieEid);
          }
          
          if (newHealth <= 0) {
            console.log(`[MeleeAttackCone] Zombie ${zombieEid} killed by melee tower`);
            if (ctx.onZombieKilled) {
              ctx.onZombieKilled(zombieEid);
            }
          }
        }
      }

      console.log(`[MeleeAttackCone] Melee tower ${towerEid} hit ${hitCount} zombies in fixed cone`);
    }

    // Mark attack time
    TowerLastAttackTime.set(towerEid, now);
  }

  /**
   * Process tower attacks - call every frame
   */
  function processTowerAttacks(now) {
    if (!Has.Tower) return;
    
    // Debug: log tower count once per second
    // if (!processTowerAttacks._lastLog || (now - processTowerAttacks._lastLog) > 1000) {
    //   const towerCount = Has.Tower ? Has.Tower.size : 0;
    //   const towerTypes = Has.Tower ? Array.from(Has.Tower).map(eid => `${eid}:${TypeKind.get(eid)}`).join(', ') : 'none';
    //   console.log(`[TowerCombat] Processing ${towerCount} towers: ${towerTypes}`);
    //   processTowerAttacks._lastLog = now;
    // }

    for (const towerEid of Has.Tower) {
      const kind = TypeKind.get(towerEid);
      if (!TOWER_CONFIGS[kind]) {
        console.warn(`[TowerCombat] No config for tower ${towerEid} kind=${kind}`);
        continue;
      }

      // Check if tower can fire
      if (!canTowerFire(towerEid, kind, now)) continue;

      // Handle melee towers differently - they attack in a fixed cone, no targeting needed
      if (kind === 'melee') {
        // Check if ANY zombies exist in range
        const allZombies = getAllZombies ? getAllZombies() : [];
        const towerX = PositionX.get(towerEid);
        const towerY = PositionY.get(towerEid);
        const config = TOWER_CONFIGS[kind];
        
        console.log(`[Melee] Tower ${towerEid} checking ${allZombies.length} zombies, range: ${config.range}`);
        
        // Check if at least one zombie is in range
        let zombieInRange = false;
        for (const zombie of allZombies) {
          const zombieEid = zombie.eid || zombie;
          const zombiePos = getZombiePosition(zombieEid);
          if (!zombiePos) continue;
          
          const dist = Math.hypot(zombiePos.x - towerX, zombiePos.y - towerY);
          if (dist <= config.range) {
            zombieInRange = true;
            console.log(`[Melee] Zombie ${zombieEid} in range at ${dist.toFixed(0)}px`);
            break;
          }
        }
        
        if (zombieInRange) {
          console.log(`[Melee] Attacking!`);
          meleeAttackCone(towerEid, kind, now);
        }
      } else {
        // Projectile towers need targeting
        const targetEid = getTowerTarget(towerEid);
        if (!targetEid) continue;

        // Verify target is alive
        const health = getZombieHealth(targetEid);
        if (!health || health <= 0) continue;
        
        fireTowerProjectile(towerEid, kind, targetEid, now);
      }
    }
  }

  /**
   * Clear all projectiles (for game reset, etc.)
   */
  function clearAllProjectiles() {
    for (let i = activeProjectiles.length - 1; i >= 0; i--) {
      const proj = activeProjectiles[i];
      destroyProjectile(proj.eid, i);
    }
  }

  return {
    processTowerAttacks,
    updateProjectiles,
    clearAllProjectiles,
    getActiveProjectileCount: () => activeProjectiles.length,
    MeleeTowerMiddleEl, // Export for storing middle element references
    MeleeTowerHeadEl, // Export for storing head element references
  };
}
