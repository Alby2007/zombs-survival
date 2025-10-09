// Arrow projectile system for player bow
// Creates and manages arrow projectiles fired by the player
import { guard } from './logger-enhanced.js';
import { Has, PositionX, PositionY, ColliderCoreR, TypeKind } from './ecs.js';
import { ZombieHealth, ZombieMaxHealth } from './zombie-system-v2.js';

export function initArrowProjectile(ctx = {}) {
  const {
    gameMap,
    playerWorldXRef = () => 0,
    playerWorldYRef = () => 0,
    tileSizeRef = () => 40,
    onZombieDamaged = null,
    queryNearby = null, // For checking collisions with nature/obstacles
    getAllZombies = () => [], // Get all active zombies
    updateZombieHealthBar = null, // Update zombie health bar display
  } = ctx;

  const arrows = []; // Active arrow projectiles
  const ARROW_SPEED_PX_PER_MS = 0.5; // 500px per second
  const ARROW_MAX_DISTANCE_TILES = 8;
  const ARROW_UNCHARGED_MAX_DISTANCE_TILES = 4; // Uncharged arrows go max 4 tiles
  const ARROW_SIZE_PX = 38; // Same as arrow tower projectile
  const ARROW_ASSET = 'assets/entity/arrow tower/Projectile/arrow-tower-projectile.svg';
  const ARROW_ROTATION_OFFSET = 90; // Arrow SVG faces up by default

  // Base bow damage per tier (buffed by 100% - doubled)
  const BOW_DAMAGE_BY_TIER = [40, 80, 200, 600, 4800, 20000, 28000, 40000];
  
  // Charge-based damage and range scaling
  const MIN_DAMAGE_MULTIPLIER = 0.6; // 40% damage reduction at 0% charge (60% of full damage)
  const MIN_CHARGE_FOR_UNLIMITED_RANGE = 1.0; // Must be fully charged for unlimited range

  function createArrow(startX, startY, facingDeg, tier, chargePercent = 1.0) {
    const tileSize = tileSizeRef();
    const baseDamage = BOW_DAMAGE_BY_TIER[tier - 1] || 20;
    
    // Calculate damage based on charge (60% to 100% of base damage)
    const damageMultiplier = MIN_DAMAGE_MULTIPLIER + (1.0 - MIN_DAMAGE_MULTIPLIER) * chargePercent;
    const damage = Math.round(baseDamage * damageMultiplier);
    
    // Calculate range based on charge
    // Fully charged (100%) = unlimited range
    // Partially charged = 12 tiles max
    const isFullyCharged = chargePercent >= MIN_CHARGE_FOR_UNLIMITED_RANGE;
    const maxDistancePx = isFullyCharged ? Infinity : ARROW_UNCHARGED_MAX_DISTANCE_TILES * tileSize;

    const facingRad = facingDeg * Math.PI / 180;
    
    const arrow = {
      id: Date.now() + Math.random(),
      x: startX,
      y: startY,
      facingDeg: facingDeg,
      facingRad: facingRad,
      vx: Math.cos(facingRad) * ARROW_SPEED_PX_PER_MS * 1000, // Velocity in px/s for AI
      vy: Math.sin(facingRad) * ARROW_SPEED_PX_PER_MS * 1000, // Velocity in px/s for AI
      tier: tier,
      damage: damage,
      chargePercent: chargePercent,
      distanceTraveled: 0,
      maxDistance: maxDistancePx,
      unlimitedRange: isFullyCharged,
      startTime: performance.now(),
      el: null, // DOM element
      skipCollisionFrames: 2, // Skip collision for first 2 frames to clear spawn area
      active: true, // For AI avoidance system
    };

    // Create DOM element
    const el = document.createElement('div');
    el.className = 'arrow-projectile projectile entity';
    el.style.position = 'absolute';
    el.style.width = `${ARROW_SIZE_PX}px`;
    el.style.height = `${ARROW_SIZE_PX}px`;
    el.style.pointerEvents = 'none';
    el.style.zIndex = '7'; // Same as player/entities, below tod-overlay (z-index 8)
    
    // Use arrow tower projectile asset
    el.style.backgroundImage = `url('${ARROW_ASSET}')`;
    el.style.backgroundSize = 'contain';
    el.style.backgroundRepeat = 'no-repeat';
    el.style.backgroundPosition = 'center';
    el.style.transform = `translate(-50%, -50%) rotate(${facingDeg + ARROW_ROTATION_OFFSET}deg)`;
    el.style.transformOrigin = 'center center';
    
    // Set initial position (convert world coords to screen coords)
    const playerX = playerWorldXRef();
    const playerY = playerWorldYRef();
    const viewW = gameMap ? gameMap.clientWidth : 800;
    const viewH = gameMap ? gameMap.clientHeight : 600;
    const centerX = viewW / 2;
    const centerY = viewH / 2;
    const screenX = centerX + (startX - playerX);
    const screenY = centerY + (startY - playerY);
    el.style.left = `${screenX}px`;
    el.style.top = `${screenY}px`;

    arrow.el = el;
    if (gameMap) {
      gameMap.appendChild(el);
    }

    arrows.push(arrow);
    return arrow;
  }

  function update(now) {
    if (!gameMap) return;

    const viewW = gameMap.clientWidth;
    const viewH = gameMap.clientHeight;
    const centerX = viewW / 2;
    const centerY = viewH / 2;
    const playerX = playerWorldXRef();
    const playerY = playerWorldYRef();

    for (let i = arrows.length - 1; i >= 0; i--) {
      const arrow = arrows[i];
      const dt = now - arrow.startTime;
      arrow.startTime = now;

      // Move arrow
      const dx = Math.cos(arrow.facingRad) * ARROW_SPEED_PX_PER_MS * dt;
      const dy = Math.sin(arrow.facingRad) * ARROW_SPEED_PX_PER_MS * dt;
      
      
      arrow.x += dx;
      arrow.y += dy;
      arrow.distanceTraveled += Math.hypot(dx, dy);

      // Check if arrow exceeded max distance (only for limited range arrows)
      if (!arrow.unlimitedRange && arrow.distanceTraveled >= arrow.maxDistance) {
        removeArrow(i);
        continue;
      }
      
      // Safety check: destroy arrows that are way off screen
      // For unlimited range arrows, use a larger threshold
      const distFromPlayer = Math.hypot(arrow.x - playerX, arrow.y - playerY);
      const maxScreenDist = arrow.unlimitedRange ? 5000 : 2000; // 5000px for unlimited, 2000px for towers
      if (distFromPlayer > maxScreenDist) {
        removeArrow(i);
        continue;
      }

      // Skip collision checks for first few frames to clear spawn area
      if (arrow.skipCollisionFrames > 0) {
        arrow.skipCollisionFrames--;
      } else {
        // Check collision with nature/obstacles first
        if (checkNatureCollision(arrow)) {
          removeArrow(i);
          continue;
        }
        
        // Check collision with zombies
        if (checkZombieCollision(arrow)) {
          removeArrow(i);
          continue;
        }
      }

      // Update visual position (relative to viewport)
      if (arrow.el) {
        const screenX = centerX + (arrow.x - playerX);
        const screenY = centerY + (arrow.y - playerY);
        arrow.el.style.left = `${screenX}px`;
        arrow.el.style.top = `${screenY}px`;
      }
    }
  }

  function checkNatureCollision(arrow) {
    if (!queryNearby) return false;
    
    // Check for harvestable objects (trees, stones) in the arrow's path
    const NATURE_CHECK_RADIUS = 40; // Increased from 32 to 40px
    const nearby = queryNearby(arrow.x, arrow.y, NATURE_CHECK_RADIUS);
    
    if (!nearby || !Array.isArray(nearby)) return false;
    
    for (const entity of nearby) {
      // queryNearby returns objects with {eid, x, y, r, kind}, not just IDs
      const kind = entity.kind || TypeKind.get(entity.eid || entity);
      
      if (kind !== 'tree' && kind !== 'stone') continue;
      
      // Use position from entity object if available
      const ex = entity.x ?? PositionX.get(entity.eid || entity);
      const ey = entity.y ?? PositionY.get(entity.eid || entity);
      if (typeof ex !== 'number' || typeof ey !== 'number') continue;
      
      const coreR = entity.r || ColliderCoreR.get(entity.eid || entity) || 20;
      
      // Check collision with nature object's core (add arrow size for better detection)
      const dist = Math.hypot(arrow.x - ex, arrow.y - ey);
      const ARROW_RADIUS = 10; // Half of arrow size for collision
      
      if (dist <= coreR + ARROW_RADIUS) {
        // Arrow hit nature, destroy it
        return true;
      }
    }
    
    return false;
  }

  function checkZombieCollision(arrow) {
    const zombies = getAllZombies();
    if (!zombies || zombies.length === 0) return false;

    // Use same collision radius as arrow tower projectiles
    const COLLISION_RADIUS = 48; // Same as tower-combat-v2.js

    for (const zombie of zombies) {
      // Extract eid - getZombies returns objects with {eid, x, y, ...}
      const eid = zombie.eid;
      if (!eid) continue;
      
      const zx = PositionX.get(eid);
      const zy = PositionY.get(eid);
      if (typeof zx !== 'number' || typeof zy !== 'number') continue;

      // Check zombie health
      const currentHealth = ZombieHealth.get(eid);
      const maxHealth = ZombieMaxHealth.get(eid);
      if (!currentHealth || currentHealth <= 0) continue;

      // Simple circle collision (same as tower projectiles)
      const dist = Math.hypot(arrow.x - zx, arrow.y - zy);

      if (dist > COLLISION_RADIUS) continue;

      // Hit zombie - deal damage
      const newHealth = Math.max(0, currentHealth - arrow.damage);
      ZombieHealth.set(eid, newHealth);
      
      // Update zombie health bar
      if (updateZombieHealthBar) {
        updateZombieHealthBar(eid);
      }

      // Notify damage callback
      if (onZombieDamaged) {
        onZombieDamaged(eid, arrow.damage, newHealth);
      }

      const chargeInfo = arrow.chargePercent < 1.0 ? ` (${Math.round(arrow.chargePercent * 100)}% charge)` : '';
      console.log(`[Arrow] Hit zombie ${eid} for ${arrow.damage} damage${chargeInfo} (${newHealth}/${maxHealth} HP)`);
      return true; // Arrow hit, should be removed
    }

    return false;
  }

  function removeArrow(index) {
    const arrow = arrows[index];
    if (arrow) {
      arrow.active = false; // Mark as inactive for AI
      if (arrow.el) {
        try {
          arrow.el.remove();
        } catch (e) {
          warn('[ArrowProjectile] Error removing arrow element:', e);
        }
      }
    }
    arrows.splice(index, 1);
  }

  function fireArrow(facingDeg, tier, chargePercent) {
    const playerX = playerWorldXRef();
    const playerY = playerWorldYRef();
    
    // Spawn arrow closer to the bow hands sprite
    // Bow orbit radius is 32px from player center
    // Bow sprite is 140px wide, centered at orbit point
    // Arrow should spawn near the front of the bow, not at the far tip
    const bowOrbitRadius = 32;
    const arrowSpawnOffset = 45; // Spawn ~45px from player center (near bow front)
    const totalOffset = bowOrbitRadius + arrowSpawnOffset;
    
    const facingRad = facingDeg * Math.PI / 180;
    const startX = playerX + Math.cos(facingRad) * totalOffset;
    const startY = playerY + Math.sin(facingRad) * totalOffset;

    // Create arrow with charge-based damage and range
    return createArrow(startX, startY, facingDeg, tier, chargePercent);
  }

  function cleanup() {
    // Remove all arrows
    for (let i = arrows.length - 1; i >= 0; i--) {
      removeArrow(i);
    }
  }

  return {
    update,
    fireArrow,
    cleanup,
    getArrowCount: () => arrows.length,
    getArrows: () => arrows, // For AI projectile avoidance
  };
}
