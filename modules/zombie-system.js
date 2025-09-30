// Zombie system with two classes: base (player-targeting) and stash (gold stash-targeting)
// Supports multiple colors and tiers
import { guard } from './logger.js';
import { Has, PositionX, PositionY, ColliderCoreR, TypeKind, ecsCreateEntity, SpriteEl, SpriteType } from './ecs.js';

// Zombie ECS components
export const ZombieClass = new Map(); // 'base' or 'stash'
export const ZombieColor = new Map(); // 'green', 'blue', 'red', etc.
export const ZombieTier = new Map(); // 0, 1, 2, etc.
export const ZombieHealth = new Map();
export const ZombieMaxHealth = new Map();
export const ZombieSpeed = new Map();
export const ZombieDamage = new Map();
export const ZombieTargetX = new Map();
export const ZombieTargetY = new Map();
export const ZombieWeaponEl = new Map(); // Reference to weapon sprite element
export const ZombieAttacking = new Map(); // Boolean: currently attacking
export const ZombieAttackProgress = new Map(); // 0-1: attack animation progress
export const ZombieLastAttackTime = new Map(); // Timestamp of last attack

// Visual constants
const ZOMBIE_COLLISION_RADIUS = 30; // Collision radius to prevent overlap (larger for safety)
const ZOMBIE_SIZE = 48; // Visual size scaled down 25% (was 64px)
const ZOMBIE_HANDS_WIDTH = 102; // Scaled down 25% (was 136px)
const ZOMBIE_HANDS_HEIGHT = 47; // Scaled down 25% (was 63px)
const ZOMBIE_HANDS_ORBIT = 14; // Orbit radius scaled down 25% (was 18px)
const ZOMBIE_ANGLE_OFFSET_DEG = 90; // Rotate so art faces target (match player)

// Attack constants
const ZOMBIE_ATTACK_RANGE = 30; // Attack if player within 30px
const ZOMBIE_ATTACK_DURATION_MS = 400; // Attack animation duration
const ZOMBIE_ATTACK_COOLDOWN_MS = 1000; // 1 second between attacks
const ZOMBIE_ATTACK_ORBIT_EXTENSION = 12; // Push hands forward by 12px during attack

// Zombie type definitions: stats by tier (multipliers applied per tier)
const ZOMBIE_TIER_STATS = {
  0: { healthMult: 1.0, speedMult: 1.0, damageMult: 1.0 },
  1: { healthMult: 1.5, speedMult: 1.2, damageMult: 1.3 },
  2: { healthMult: 2.0, speedMult: 1.4, damageMult: 1.6 },
  3: { healthMult: 3.0, speedMult: 1.6, damageMult: 2.0 },
};

// Base stats for zombie classes
const ZOMBIE_CLASS_BASE_STATS = {
  base: { health: 100, speed: 200, damage: 40 },
  stash: { health: 150, speed: 160, damage: 15 },
};

// Asset path generator
function getZombieAssets(color, tier) {
  return {
    base: `EXAMPLE%20CODE/zombies/zombie-${color}-t${tier}-base.svg`,
    weapon: `EXAMPLE%20CODE/zombies/zombie-${color}-t${tier}-weapon.svg`,
  };
}

/**
 * Initialize zombie system
 */
export function initZombieSystem({ entitiesEl, tileSize }) {
  if (!entitiesEl) throw new Error('entitiesEl required');
  
  const zombies = [];
  
  /**
   * Update zombie hands position and rotation with attack animation
   * @param {number} eid - Entity ID
   * @param {number} angleRad - Facing angle in radians
   * @param {number} attackProgress - Attack progress 0-1
   */
  function updateZombieHands(eid, angleRad, attackProgress) {
    const handsLayer = ZombieWeaponEl.get(eid);
    if (!handsLayer) return;
    
    const handsSprite = handsLayer.querySelector('.zombie-held-sprite');
    if (!handsSprite) return;
    
    // Zombie element is 48x48; use its center
    const cx = 24;
    const cy = 24;
    
    // Calculate orbit position with attack extension
    // Attack animation: ease in-out for smooth thrust
    const attackEase = attackProgress < 0.5 
      ? 2 * attackProgress * attackProgress  // ease in
      : 1 - Math.pow(-2 * attackProgress + 2, 2) / 2;  // ease out
    const attackOffset = attackEase * ZOMBIE_ATTACK_ORBIT_EXTENSION;
    const currentOrbit = ZOMBIE_HANDS_ORBIT + attackOffset;
    
    const ax = Math.cos(angleRad);
    const ay = Math.sin(angleRad);
    const px = cx + ax * currentOrbit;
    const py = cy + ay * currentOrbit;
    const angleDeg = (angleRad * 180 / Math.PI) + ZOMBIE_ANGLE_OFFSET_DEG;
    
    // Translate to orbit point, center sprite on that point, then rotate
    handsSprite.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%) rotate(${angleDeg}deg)`;
  }
  
  /**
   * Spawn a zombie at a given position
   * @param {number} x - World X position
   * @param {number} y - World Y position
   * @param {string} zombieClass - 'base' (targets player) or 'stash' (targets gold stash)
   * @param {string} color - Zombie color ('green', 'blue', 'red', etc.)
   * @param {number} tier - Zombie tier (0, 1, 2, etc.)
   * @returns {number} Entity ID
   */
  function spawnZombie(x, y, zombieClass = 'base', color = 'green', tier = 0) {
    const eid = ecsCreateEntity();
    
    // Get assets for this color/tier
    const assets = getZombieAssets(color, tier);
    
    // Position
    Has.Position.add(eid);
    PositionX.set(eid, x);
    PositionY.set(eid, y);
    
    // Create base sprite
    const el = document.createElement('div');
    el.className = 'entity zombie';
    el.style.position = 'absolute';
    el.style.width = `${ZOMBIE_SIZE}px`;
    el.style.height = `${ZOMBIE_SIZE}px`;
    el.style.left = '0px'; // Will be positioned by renderZombies
    el.style.top = '0px';  // Will be positioned by renderZombies
    el.style.zIndex = '7'; // Same as player
    el.style.pointerEvents = 'none';
    el.style.opacity = '1';
    el.style.visibility = 'visible';
    el.style.display = 'block';
    
    // Hands layer (like player - container with sprite inside, inserted first so it renders below base)
    const handsLayer = document.createElement('div');
    handsLayer.className = 'zombie-held-layer';
    handsLayer.style.position = 'absolute';
    handsLayer.style.left = '0';
    handsLayer.style.top = '0';
    handsLayer.style.width = '0';
    handsLayer.style.height = '0';
    handsLayer.style.pointerEvents = 'none';
    
    const handsSprite = document.createElement('div');
    handsSprite.className = 'zombie-held-sprite';
    handsSprite.style.position = 'absolute';
    handsSprite.style.left = '0';
    handsSprite.style.top = '0';
    handsSprite.style.width = `${ZOMBIE_HANDS_WIDTH}px`;
    handsSprite.style.height = `${ZOMBIE_HANDS_HEIGHT}px`;
    handsSprite.style.backgroundRepeat = 'no-repeat';
    handsSprite.style.backgroundPosition = 'center center';
    handsSprite.style.backgroundSize = 'contain';
    handsSprite.style.backgroundImage = `url('${assets.weapon}')`;
    handsSprite.style.transformOrigin = '50% 50%';
    handsSprite.style.pointerEvents = 'none';
    
    handsLayer.appendChild(handsSprite);
    el.appendChild(handsLayer);
    
    // Base layer (exactly like player - doesn't rotate, renders above hands)
    const baseLayer = document.createElement('div');
    baseLayer.className = 'layer base';
    baseLayer.style.position = 'absolute';
    baseLayer.style.inset = '0';
    baseLayer.style.backgroundImage = `url('${assets.base}')`;
    baseLayer.style.backgroundSize = '100% 100%';
    baseLayer.style.backgroundRepeat = 'no-repeat';
    baseLayer.style.pointerEvents = 'none';
    el.appendChild(baseLayer);
    
    // Health bar (only for base zombies, not stash zombies)
    if (zombieClass === 'base') {
      const healthBar = document.createElement('div');
      healthBar.className = 'zombie-healthbar';
      healthBar.style.position = 'absolute';
      healthBar.style.bottom = '-8px'; // 8px below zombie
      healthBar.style.left = '50%';
      healthBar.style.transform = 'translateX(-50%)';
      healthBar.style.width = '50px';
      healthBar.style.height = '4px';
      healthBar.style.background = 'rgba(0, 0, 0, 0.3)';
      healthBar.style.borderRadius = '2px';
      healthBar.style.pointerEvents = 'none';
      
      const healthBarFill = document.createElement('div');
      healthBarFill.className = 'zombie-healthbar-fill';
      healthBarFill.style.position = 'absolute';
      healthBarFill.style.left = '0';
      healthBarFill.style.top = '0';
      healthBarFill.style.height = '100%';
      healthBarFill.style.width = '100%'; // Will be updated based on health
      healthBarFill.style.background = '#E74C3C'; // Red color
      healthBarFill.style.borderRadius = '2px';
      healthBarFill.style.transition = 'width 0.2s ease';
      
      healthBar.appendChild(healthBarFill);
      el.appendChild(healthBar);
    }
    
    entitiesEl.appendChild(el);
    
    // Sprite component
    Has.Sprite.add(eid);
    SpriteEl.set(eid, el);
    SpriteType.set(eid, 'zombie');
    ZombieWeaponEl.set(eid, handsLayer);
    
    // Type component
    Has.Type.add(eid);
    TypeKind.set(eid, 'zombie');
    
    // Collider component (player collides with zombies)
    Has.Collider.add(eid);
    ColliderCoreR.set(eid, ZOMBIE_COLLISION_RADIUS);
    
    // Zombie-specific components
    ZombieClass.set(eid, zombieClass);
    ZombieColor.set(eid, color);
    ZombieTier.set(eid, tier);
    
    // Calculate stats based on class and tier
    const baseStats = ZOMBIE_CLASS_BASE_STATS[zombieClass] || ZOMBIE_CLASS_BASE_STATS.base;
    const tierStats = ZOMBIE_TIER_STATS[tier] || ZOMBIE_TIER_STATS[0];
    
    const health = Math.round(baseStats.health * tierStats.healthMult);
    const speed = Math.round(baseStats.speed * tierStats.speedMult);
    const damage = Math.round(baseStats.damage * tierStats.damageMult);
    
    ZombieHealth.set(eid, health);
    ZombieMaxHealth.set(eid, health);
    ZombieSpeed.set(eid, speed); // Movement enabled
    ZombieDamage.set(eid, damage);
    
    // Initialize attack state
    ZombieAttacking.set(eid, false);
    ZombieAttackProgress.set(eid, 0);
    ZombieLastAttackTime.set(eid, 0);
    
    // Initialize target (will be updated in updateZombies)
    ZombieTargetX.set(eid, x);
    ZombieTargetY.set(eid, y);
    
    zombies.push({ eid, class: zombieClass, color, tier, x, y, el });
    
    console.log(`[Zombie] Spawned ${color} T${tier} ${zombieClass} zombie at (${x.toFixed(0)}, ${y.toFixed(0)}) - HP:${health} SPD:${speed} DMG:${damage} eid=${eid}`);
    
    return eid;
  }
  
  /**
   * Update all zombies - movement and targeting
   * @param {number} dt - Delta time in seconds
   * @param {object} player - Player position { x, y }
   * @param {object} goldStash - Gold stash position { x, y } or null
   * @param {number} now - Current timestamp from performance.now()
   * @param {function} onDamagePlayer - Callback when zombie damages player (damage: number)
   */
  function updateZombies(dt, player, goldStash, now, onDamagePlayer) {
    if (zombies.length === 0) return;
    if (!player || !now) {
      console.warn('[Zombie] updateZombies called with missing params:', { player, now });
      return;
    }
    
    for (const zombie of zombies) {
      const eid = zombie.eid;
      if (!Has.Position.has(eid)) continue;
      
      const zombieClass = ZombieClass.get(eid);
      const speed = ZombieSpeed.has(eid) ? ZombieSpeed.get(eid) : 50;
      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      
      // Skip movement if speed is 0 (still update hands rotation)
      if (speed === 0) {
        // Still calculate target for hands rotation
        let targetX, targetY;
        if (zombieClass === 'stash' && goldStash) {
          targetX = goldStash.x;
          targetY = goldStash.y;
        } else if (player) {
          targetX = player.x;
          targetY = player.y;
        } else {
          continue;
        }
        
        // Calculate distance to target and hands position
        const dx = targetX - x;
        const dy = targetY - y;
        const angleRad = Math.atan2(dy, dx);
        
        // Calculate hands world position (not just orbit offset)
        const handsWorldX = x + Math.cos(angleRad) * ZOMBIE_HANDS_ORBIT;
        const handsWorldY = y + Math.sin(angleRad) * ZOMBIE_HANDS_ORBIT;
        
        // Distance from hands to player (collision detection from hands, not zombie center)
        const handsDx = targetX - handsWorldX;
        const handsDy = targetY - handsWorldY;
        const handsDist = Math.hypot(handsDx, handsDy);
        
        // Attack logic: check if hands are in range of target
        const isAttacking = ZombieAttacking.get(eid) || false;
        const lastAttackTime = ZombieLastAttackTime.get(eid) || 0;
        const canAttack = !isAttacking && (now - lastAttackTime) >= ZOMBIE_ATTACK_COOLDOWN_MS;
        
        if (handsDist <= ZOMBIE_ATTACK_RANGE && canAttack) {
          // Start attack
          ZombieAttacking.set(eid, true);
          ZombieAttackProgress.set(eid, 0);
          ZombieLastAttackTime.set(eid, now);
          
          // Deal damage at start of attack
          const damage = ZombieDamage.get(eid) || 10;
          if (onDamagePlayer) onDamagePlayer(damage);
          console.log(`[Zombie] eid=${eid} attacked for ${damage} damage!`);
        }
        
        // Update attack animation
        if (isAttacking) {
          const attackProgress = ZombieAttackProgress.get(eid) || 0;
          const newProgress = Math.min(1, attackProgress + (dt * 1000 / ZOMBIE_ATTACK_DURATION_MS));
          ZombieAttackProgress.set(eid, newProgress);
          
          if (newProgress >= 1) {
            // Attack finished
            ZombieAttacking.set(eid, false);
            ZombieAttackProgress.set(eid, 0);
          }
        }
        
        // Update hands rotation with attack animation
        updateZombieHands(eid, angleRad, ZombieAttackProgress.get(eid) || 0);
        continue;
      }
      
      // Determine target based on zombie class
      let targetX, targetY;
      if (zombieClass === 'stash' && goldStash) {
        // Stash zombies go to gold stash
        targetX = goldStash.x;
        targetY = goldStash.y;
      } else if (player) {
        // Base zombies (or stash zombies without a stash) go to player
        targetX = player.x;
        targetY = player.y;
      } else {
        // No target, don't move
        continue;
      }
      
      // Calculate direction to target
      const dx = targetX - x;
      const dy = targetY - y;
      const dist = Math.hypot(dx, dy);
      
      // Stop if close enough (within collision radius + small buffer)
      if (dist < ZOMBIE_COLLISION_RADIUS + 10) {
        continue;
      }
      
      // Move towards target
      const ux = dx / dist;
      const uy = dy / dist;
      const newX = x + ux * speed * dt;
      const newY = y + uy * speed * dt;
      
      // Update position
      PositionX.set(eid, newX);
      PositionY.set(eid, newY);
      ZombieTargetX.set(eid, targetX);
      ZombieTargetY.set(eid, targetY);
      
      // Update zombie record
      zombie.x = newX;
      zombie.y = newY;
      
      // Update hands rotation with attack animation (for moving zombies)
      const angleRad = Math.atan2(dy, dx);
      updateZombieHands(eid, angleRad, ZombieAttackProgress.get(eid) || 0);
    }
  }
  
  /**
   * Render all zombies (update DOM positions)
   * @param {number} worldX - Camera X offset
   * @param {number} worldY - Camera Y offset
   */
  function renderZombies(worldX, worldY) {
    if (zombies.length === 0) return;
    
    for (let i = 0; i < zombies.length; i++) {
      const zombie = zombies[i];
      const eid = zombie.eid;
      if (!Has.Position.has(eid)) continue;
      
      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      const el = SpriteEl.get(eid);
      
      if (!el) {
        console.warn(`[Zombie] Zombie ${i} has no element!`);
        continue;
      }
      
      // Position in WORLD coordinates (parent #entities has transform for camera)
      // Center the zombie sprite on its position
      el.style.left = `${x - ZOMBIE_SIZE/2}px`;
      el.style.top = `${y - ZOMBIE_SIZE/2}px`;
      el.style.display = 'block'; // Ensure visible
    }
  }
  
  /**
   * Remove a zombie from the game
   * @param {number} eid - Entity ID
   */
  function removeZombie(eid) {
    const idx = zombies.findIndex(z => z.eid === eid);
    if (idx === -1) return;
    
    // Clean up ECS components
    Has.Position.delete(eid);
    PositionX.delete(eid);
    PositionY.delete(eid);
    Has.Sprite.delete(eid);
    SpriteEl.delete(eid);
    SpriteType.delete(eid);
    Has.Type.delete(eid);
    TypeKind.delete(eid);
    Has.Collider.delete(eid);
    ColliderCoreR.delete(eid);
    
    ZombieClass.delete(eid);
    ZombieColor.delete(eid);
    ZombieTier.delete(eid);
    ZombieHealth.delete(eid);
    ZombieMaxHealth.delete(eid);
    ZombieSpeed.delete(eid);
    ZombieDamage.delete(eid);
    ZombieTargetX.delete(eid);
    ZombieTargetY.delete(eid);
    ZombieWeaponEl.delete(eid);
    ZombieAttacking.delete(eid);
    ZombieAttackProgress.delete(eid);
    ZombieLastAttackTime.delete(eid);
    
    // Remove DOM element
    const zombie = zombies[idx];
    if (zombie.el && zombie.el.parentElement) {
      zombie.el.parentElement.removeChild(zombie.el);
    }
    
    // Remove from array
    zombies.splice(idx, 1);
    
    console.log(`[Zombie] Removed zombie eid=${eid}. Remaining: ${zombies.length}`);
  }
  
  /**
   * Update zombie health bar
   * @param {number} eid - Entity ID
   */
  function updateZombieHealthBar(eid) {
    const health = ZombieHealth.get(eid);
    const maxHealth = ZombieMaxHealth.get(eid);
    
    if (typeof health !== 'number' || typeof maxHealth !== 'number') return;
    
    const zombie = zombies.find(z => z.eid === eid);
    if (!zombie || !zombie.el) return;
    
    const healthBarFill = zombie.el.querySelector('.zombie-healthbar-fill');
    if (healthBarFill) {
      const healthPct = (health / maxHealth) * 100;
      healthBarFill.style.width = `${healthPct}%`;
    }
  }
  
  /**
   * Get all active zombies
   */
  function getZombies() {
    return zombies;
  }
  
  /**
   * Clear all zombies
   */
  function clearAllZombies() {
    const count = zombies.length;
    for (let i = zombies.length - 1; i >= 0; i--) {
      removeZombie(zombies[i].eid);
    }
    console.log(`[Zombie] Cleared ${count} zombies`);
  }
  
  return {
    spawnZombie,
    updateZombies,
    renderZombies,
    removeZombie,
    updateZombieHealthBar,
    getZombies,
    clearAllZombies,
  };
}
