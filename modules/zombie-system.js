// Zombie system with two classes: player (player-targeting) and stash (gold stash-targeting)
import { guard, debug, warn, DEV as LOGGER_DEV } from './logger-enhanced.js';
import { Has, PositionX, PositionY, ColliderCoreR, TypeKind, ecsCreateEntity, SpriteEl, SpriteType } from './ecs.js';
import { invalidateECSCaches } from './ecs-enhanced.js';
import { initZombieAI } from './zombie-ai.js';
import { initZombieSwarmIntelligence } from './zombie-swarm-intelligence.js';
import { initGrandZombieOverlord } from './grand-zombie-overlord.js';

// Zombie ECS components
export const ZombieColor = new Map(); // 'green', 'blue', 'red', etc.
export const ZombieClass = new Map(); // 'player' or 'stash'
export const ZombieTier = new Map(); // Tier number (1-10)
export const ZombieHealth = new Map();
export const ZombieMaxHealth = new Map();
export const ZombieDamage = new Map();
export const ZombieSpeed = new Map();
export const ZombieAttacking = new Map(); // Boolean: currently in attack animation
export const ZombieAttackProgress = new Map(); // 0-1: attack animation progress
export const ZombieLastAttackTime = new Map(); // Timestamp of last attack
export const ZombieVelocityX = new Map(); // X velocity in pixels per second
export const ZombieVelocityY = new Map(); // Y velocity in pixels per second
export const ZombiePrevX = new Map(); // Previous X position for velocity calculation
export const ZombiePrevY = new Map(); // Previous Y position for velocity calculation
export const ZombieTargetX = new Map(); // Target X position for movement
export const ZombieTargetY = new Map(); // Target Y position for movement
export const ZombieWeaponEl = new Map(); // Reference to weapon layer element for rotation

// Visual constants
const ZOMBIE_COLLISION_RADIUS = 28; // Collision radius to prevent overlap (reduced slightly)
const ZOMBIE_SIZE = 42; // Visual size reduced to 42px (was 48px)
const ZOMBIE_HANDS_ORBIT = 10; // Orbit radius - adjusted for better alignment (was 12)
const ZOMBIE_ANGLE_OFFSET_DEG = 90; // Rotate so art faces target (match player)

// Advanced zombie-to-zombie collision constants
const ZOMBIE_SEPARATION_STRENGTH = 0.35; // How strongly zombies push each other apart (0-1) - reduced from 0.6 for smoother movement
const ZOMBIE_SEPARATION_ITERATIONS = 2; // Number of separation passes for accuracy - reduced from 3 for performance
const ZOMBIE_MIN_SEPARATION = ZOMBIE_COLLISION_RADIUS * 2 * 0.85; // Minimum distance between zombie centers (15% overlap allowed) - increased overlap
const ZOMBIE_COLLISION_DAMPING = 0.85; // Velocity damping when colliding (prevents jitter)
const ZOMBIE_CROWD_SLOWDOWN = 0.85; // Speed reduction when in dense crowds (15% slower) - reduced from 0.7 for better flow

// Weapon dimensions per tier (exact values from SVG width/height attributes)
const WEAPON_DIMENSIONS = {
  1: { width: 94, height: 30 },   // T1: Fists - viewBox="0 0 126 40"
  2: { width: 126, height: 41 },  // T2: Club - viewBox="-22 -10 170 54"
  3: { width: 126, height: 41 },  // T3: Hammer - viewBox="-22 -10 170 54"
  4: { width: 150, height: 44 },  // T4: Axe - viewBox="0 0 240 70"
  5: { width: 150, height: 43 },  // T5: Mace - viewBox="0 0 240 72"
  6: { width: 150, height: 42 },  // T6: Sword - viewBox="0 0 260 70"
  7: { width: 180, height: 52 },  // T7: Spear - viewBox="-85 -11 308 88"
  8: { width: 180, height: 52 },  // T8: Pike - viewBox="-85 -11 308 88"
  9: { width: 180, height: 52 },  // T9: Halberd - viewBox="-85 -11 308 88"
  10: { width: 150, height: 54 }, // T10: Legendary - viewBox="0 0 308 110"
};

// Attack constants
// Player collision radius (18px) + Zombie collision radius (28px) = 46px minimum distance
// Zombie hands orbit 10px from center, so closest hands can be is ~36px
// Attack range must be > 36px to allow attacks!
const ZOMBIE_ATTACK_RANGE = 40; // Attack if hands within 40px (reduced from 50px for more accurate melee)
const ZOMBIE_ATTACK_DURATION_MS = 400; // Attack animation duration
const ZOMBIE_ATTACK_COOLDOWN_MS = 1000; // 1 second between attacks
const ZOMBIE_ATTACK_ORBIT_EXTENSION = 12; // Push hands forward by 12px during attack

// Zombie type definitions: stats by tier
// Health from official scaling, but speed increases with tier (old system)
// Higher tiers = faster, tankier, stronger
const ZOMBIE_TIER_STATS = {
  1: { healthMult: 1.0, speedMult: 1.0, damageMult: 1.0 },      // T1: Base
  2: { healthMult: 1.18, speedMult: 1.2, damageMult: 1.3 },    // T2: +18% HP, +20% speed, +30% dmg
  3: { healthMult: 1.36, speedMult: 1.4, damageMult: 1.5 },    // T3: +36% HP, +40% speed, +50% dmg
  4: { healthMult: 1.5, speedMult: 1.6, damageMult: 2.0 },     // T4: +50% HP, +60% speed, +100% dmg
  5: { healthMult: 1.6, speedMult: 1.8, damageMult: 2.3 },     // T5: +60% HP, +80% speed, +130% dmg
  6: { healthMult: 1.66, speedMult: 1.9, damageMult: 2.5 },    // T6: +66% HP, +90% speed, +150% dmg
  7: { healthMult: 1.75, speedMult: 2.0, damageMult: 2.8 },    // T7: +75% HP, +100% speed, +180% dmg
  8: { healthMult: 1.82, speedMult: 2.1, damageMult: 3.3 },    // T8: +82% HP, +110% speed, +230% dmg
  9: { healthMult: 1.93, speedMult: 2.2, damageMult: 3.6 },    // T9: +93% HP, +120% speed, +260% dmg
};

// Base stats for zombie classes and colors
// Player-targeting zombies deal half damage compared to stash-targeting zombies
// Green T1 base: 65 HP, 120 speed
const ZOMBIE_CLASS_BASE_STATS = {
  player: { health: 65, speed: 120, damage: 3.25 },   // Attacks player (3.25/6.5/9.75/13 by tier)
  stash: { health: 65, speed: 120, damage: 6.5 },     // Attacks stash (6.5/13/19.5/26 by tier)
};

// Color-based stat multipliers (applied on top of tier multipliers)
// Blue: Tankier, slower, harder hitting (mid-game threat)
// Red: Very tanky, very slow, devastating damage (late-game threat)
const ZOMBIE_COLOR_MULTIPLIERS = {
  green: { healthMult: 1.0, speedMult: 1.0, damageMult: 1.0 },    // Base stats
  blue: { healthMult: 3.0, speedMult: 0.6, damageMult: 2.5 },     // 3x HP, 60% speed, 2.5x damage
  red: { healthMult: 8.0, speedMult: 0.4, damageMult: 5.0 },      // 8x HP, 40% speed, 5x damage
};

// Asset path generator with graceful fallbacks
const AVAILABLE_ZOMBIE_ASSETS = {
  green: {
    1: {
      base: 'assets/zombies/green/zombie-green-t1-base.svg',
      weapon: 'assets/zombies/green/zombie-green-t1-weapon.svg',
    },
    2: {
      base: 'assets/zombies/green/zombie-green-t2-base.svg',
      weapon: 'assets/zombies/green/zombie-green-t2-weapon.svg',
    },
    3: {
      base: 'assets/zombies/green/zombie-green-t3-base.svg',
      weapon: 'assets/zombies/green/zombie-green-t3-weapon.svg',
    },
    4: {
      base: 'assets/zombies/green/zombie-green-t4-base.svg',
      weapon: 'assets/zombies/green/zombie-green-t4-weapon.svg',
    },
    5: {
      base: 'assets/zombies/green/zombie-green-t5-base.svg',
      weapon: 'assets/zombies/green/zombie-green-t5-weapon.svg',
    },
    6: {
      base: 'assets/zombies/green/zombie-green-t6-base.svg',
      weapon: 'assets/zombies/green/zombie-green-t6-weapon.svg',
    },
    7: {
      base: 'assets/zombies/green/zombie-green-t7-base.svg',
      weapon: 'assets/zombies/green/zombie-green-t7-weapon.svg',
    },
    8: {
      base: 'assets/zombies/green/zombie-green-t8-base.svg',
      weapon: 'assets/zombies/green/zombie-green-t8-weapon.svg',
    },
    9: {
      base: 'assets/zombies/green/zombie-green-t9-base.svg',
      weapon: 'assets/zombies/green/zombie-green-t9-weapon.svg',
    },
  },
  blue: {
    1: {
      base: 'assets/zombies/blue/zombie-blue-t1-base.svg',
      weapon: 'assets/zombies/blue/zombie-blue-t1-weapon.svg',
    },
    2: {
      base: 'assets/zombies/blue/zombie-blue-t2-base.svg',
      weapon: 'assets/zombies/blue/zombie-blue-t2-weapon.svg',
    },
    3: {
      base: 'assets/zombies/blue/zombie-blue-t3-base.svg',
      weapon: 'assets/zombies/blue/zombie-blue-t3-weapon.svg',
    },
    4: {
      base: 'assets/zombies/blue/zombie-blue-t4-base.svg',
      weapon: 'assets/zombies/blue/zombie-blue-t4-weapon.svg',
    },
    5: {
      base: 'assets/zombies/blue/zombie-blue-t5-base.svg',
      weapon: 'assets/zombies/blue/zombie-blue-t5-weapon.svg',
    },
    6: {
      base: 'assets/zombies/blue/zombie-blue-t6-base.svg',
      weapon: 'assets/zombies/blue/zombie-blue-t6-weapon.svg',
    },
    7: {
      base: 'assets/zombies/blue/zombie-blue-t7-base.svg',
      weapon: 'assets/zombies/blue/zombie-blue-t7-weapon.svg',
    },
    8: {
      base: 'assets/zombies/blue/zombie-blue-t8-base.svg',
      weapon: 'assets/zombies/blue/zombie-blue-t8-weapon.svg',
    },
    9: {
      base: 'assets/zombies/blue/zombie-blue-t9-base.svg',
      weapon: 'assets/zombies/blue/zombie-blue-t9-weapon.svg',
    },
  },
  red: {
    1: {
      base: 'assets/zombies/red/zombie-red-t1-base.svg',
      weapon: 'assets/zombies/red/zombie-red-t1-weapon.svg',
    },
    2: {
      base: 'assets/zombies/red/zombie-red-t2-base.svg',
      weapon: 'assets/zombies/red/zombie-red-t2-weapon.svg',
    },
    3: {
      base: 'assets/zombies/red/zombie-red-t3-base.svg',
      weapon: 'assets/zombies/red/zombie-red-t3-weapon.svg',
    },
    4: {
      base: 'assets/zombies/red/zombie-red-t4-base.svg',
      weapon: 'assets/zombies/red/zombie-red-t4-weapon.svg',
    },
    5: {
      base: 'assets/zombies/red/zombie-red-t5-base.svg',
      weapon: 'assets/zombies/red/zombie-red-t5-weapon.svg',
    },
    6: {
      base: 'assets/zombies/red/zombie-red-t6-base.svg',
      weapon: 'assets/zombies/red/zombie-red-t6-weapon.svg',
    },
    7: {
      base: 'assets/zombies/red/zombie-red-t7-base.svg',
      weapon: 'assets/zombies/red/zombie-red-t7-weapon.svg',
    },
    8: {
      base: 'assets/zombies/red/zombie-red-t8-base.svg',
      weapon: 'assets/zombies/red/zombie-red-t8-weapon.svg',
    },
    9: {
      base: 'assets/zombies/red/zombie-red-t9-base.svg',
      weapon: 'assets/zombies/red/zombie-red-t9-weapon.svg',
    },
  },
};

function getZombieAssets(color, tier) {
  const colorAssets = AVAILABLE_ZOMBIE_ASSETS[color] || AVAILABLE_ZOMBIE_ASSETS.green;
  const tierAssets = (colorAssets && colorAssets[tier]) || colorAssets[1]; // Fallback to T1 instead of T0
  const { base, weapon } = tierAssets;
  return { base, weapon };
}

/**
 * Initialize zombie system
 */
export function initZombieSystem({ entitiesEl, tileSize, upsertCollider, removeCollider, queryNearby, getAllProjectiles }) {
  if (!entitiesEl) throw new Error('entitiesEl required');
  
  const zombies = [];
  
  // Initialize AI system for stash zombies
  const zombieAI = initZombieAI({
    tileSize,
    getAllProjectiles,
    queryNearby
  });
  debug('[ZombieSystem] AI system initialized');
  
  // Initialize Swarm Intelligence for group coordination
  const swarmAI = initZombieSwarmIntelligence({
    tileSize,
    queryNearby
  });
  debug('[ZombieSystem] Swarm Intelligence initialized');
  
  // Initialize Grand Zombie Overlord - Strategic Commander
  let overlordPlayer = null;
  let overlordStash = null;
  const overlord = initGrandZombieOverlord({
    tileSize,
    getPlayer: () => overlordPlayer,
    getGoldStash: () => overlordStash,
    queryNearby
  });
  debug('[OVERLORD] 🧠 Grand Zombie Overlord awakened - All zombies now under strategic command');
  
  /**
   * Update zombie hands position and rotation with attack animation
   * @param {number} eid - Entity ID
   * @param {number} angleRad - Facing angle in radians
   * @param {number} attackProgress - Attack progress 0-1
   */
  function updateZombieHands(eid, angleRad, attackProgress) {
    const handsLayer = ZombieWeaponEl.get(eid);
    if (!handsLayer) return;
    
    // Safety check: ensure handsLayer is still in DOM
    if (!handsLayer.parentElement) return;
    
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
   * @param {string} zombieClass - 'player' (targets player) or 'stash' (targets gold stash)
   * @param {string} color - Zombie color ('green', 'blue', 'red', etc.)
   * @param {number} tier - Zombie tier (0, 1, 2, etc.)
   * @returns {number} Entity ID
   */
  function spawnZombie(x, y, zombieClass = 'player', color = 'green', tier = 1) {
    const eid = ecsCreateEntity();
    
    // Debug: Log spawn attempt
    if (LOGGER_DEV) {
      console.log(`[Zombie] spawnZombie called: x=${x}, y=${y}, class=${zombieClass}, color=${color}, tier=${tier}, eid=${eid}`);
    }
    
    // Get assets for this color/tier
    const assets = getZombieAssets(color, tier);
    
    if (!assets || !assets.base || !assets.weapon) {
      console.error(`[Zombie] Failed to get assets for ${color} T${tier}:`, assets);
      return null;
    }
    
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
    
    // Get tier-specific weapon dimensions
    const weaponDims = WEAPON_DIMENSIONS[tier] || WEAPON_DIMENSIONS[1];
    
    const handsSprite = document.createElement('div');
    handsSprite.className = 'zombie-held-sprite';
    handsSprite.style.position = 'absolute';
    handsSprite.style.left = '0';
    handsSprite.style.top = '0';
    handsSprite.style.width = `${weaponDims.width}px`;
    handsSprite.style.height = `${weaponDims.height}px`;
    handsSprite.style.backgroundRepeat = 'no-repeat';
    handsSprite.style.backgroundPosition = 'center center';
    handsSprite.style.backgroundSize = 'contain'; // Use contain with tier-specific dimensions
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
    
    // Health bar (for all zombies, hidden until they take damage)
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
    healthBar.style.display = 'none'; // Hidden until damage taken
    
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
    if (typeof upsertCollider === 'function') {
      upsertCollider(eid, { eid, x, y, r: ZOMBIE_COLLISION_RADIUS, kind: 'zombie' });
    }
    
    // Zombie-specific components
    ZombieClass.set(eid, zombieClass);
    ZombieColor.set(eid, color);
    ZombieTier.set(eid, tier);
    
    // Calculate stats based on class, tier, and color
    const baseStats = ZOMBIE_CLASS_BASE_STATS[zombieClass] || ZOMBIE_CLASS_BASE_STATS.player;
    const tierStats = ZOMBIE_TIER_STATS[tier] || ZOMBIE_TIER_STATS[0];
    const colorMult = ZOMBIE_COLOR_MULTIPLIERS[color] || ZOMBIE_COLOR_MULTIPLIERS.green;
    
    const health = Math.round(baseStats.health * tierStats.healthMult * colorMult.healthMult);
    const speed = Math.round(baseStats.speed * tierStats.speedMult * colorMult.speedMult);
    const damage = Math.round(baseStats.damage * tierStats.damageMult * colorMult.damageMult);
    
    ZombieHealth.set(eid, health);
    ZombieMaxHealth.set(eid, health);
    ZombieSpeed.set(eid, speed); // Movement enabled
    ZombieDamage.set(eid, damage);
    
    // Initialize attack state
    ZombieAttacking.set(eid, false);
    ZombieAttackProgress.set(eid, 0);
    ZombieLastAttackTime.set(eid, 0);
    
    // Initialize velocity tracking for predictive aiming
    ZombieVelocityX.set(eid, 0);
    ZombieVelocityY.set(eid, 0);
    ZombiePrevX.set(eid, x);
    ZombiePrevY.set(eid, y);
    
    // Initialize target (will be updated in updateZombies)
    ZombieTargetX.set(eid, x);
    ZombieTargetY.set(eid, y);
    
    zombies.push({ eid, class: zombieClass, color, tier, x, y, el });
    
    // Invalidate ECS query caches after creating zombie entity
    invalidateECSCaches();
    
    // debug(`[Zombie] Spawned ${color} T${tier} ${zombieClass} zombie at (${x.toFixed(0)}, ${y.toFixed(0)}) - HP:${health} SPD:${speed} DMG:${damage} eid=${eid}`);
    
    return eid;
  }
  
  /**
   * Update all zombies - movement and targeting
   * @param {number} dt - Delta time in seconds
   * @param {object} player - Player position { x, y }
   * @param {object} goldStash - Gold stash position { x, y, eid } or null
   * @param {number} now - Current timestamp from performance.now()
   * @param {function} onDamagePlayer - Callback when zombie damages player (damage: number)
   * @param {function} onDamageBuilding - Callback when zombie damages building (buildingEid: number, damage: number)
   */
  function updateZombies(dt, player, goldStash, now, onDamagePlayer, onDamageBuilding) {
    if (zombies.length === 0) return;
    if (!player || !now) {
      warn('[Zombie] updateZombies called with missing params:', { player, now });
      return;
    }
    
    // Update overlord references
    overlordPlayer = player;
    overlordStash = goldStash;
    
    // Grand Zombie Overlord strategic thinking
    if (overlord) {
      const zombieEids = zombies.map(z => z.eid);
      overlord.update(zombieEids, dt);
      
      // Log overlord status occasionally
      if (LOGGER_DEV && Math.random() < 0.01) {
        const status = overlord.getStatus();
        console.log(`[OVERLORD] Strategy: ${status.strategyName}, Threat: ${(status.threatLevel * 100).toFixed(0)}%, Commands: ${status.activeCommands}`);
      }
    }
    
    // Update swarm intelligence (group formation, role assignment)
    if (swarmAI) {
      const zombieEids = zombies.map(z => z.eid);
      swarmAI.update(zombieEids, dt);
    }
    
    // Debug: log callback status once per second
    if (LOGGER_DEV && Math.random() < 0.016) {
      console.log(`[Zombie] updateZombies callbacks: onDamagePlayer=${!!onDamagePlayer}, onDamageBuilding=${!!onDamageBuilding}`);
    }
    
    // Debug: Log zombie count and positions
    if (LOGGER_DEV && Math.random() < 0.02) { // 2% chance per frame
      const positions = zombies.slice(0, 3).map(z => `${z.eid}:(${z.x?.toFixed(0)},${z.y?.toFixed(0)})`).join(', ');
      console.log(`[Zombie] Updating ${zombies.length} zombies. First 3: ${positions}. Stash: (${goldStash?.x?.toFixed(0)},${goldStash?.y?.toFixed(0)})`);
    }
    
    for (const zombie of zombies) {
      const eid = zombie.eid;
      if (!Has.Position.has(eid)) continue;
      
      const zombieClass = ZombieClass.get(eid);
      const speed = ZombieSpeed.has(eid) ? ZombieSpeed.get(eid) : 50;
      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      
      // Safety: Skip if position data is invalid
      if (typeof x !== 'number' || typeof y !== 'number') continue;
      
      // Debug: log zombie class occasionally
      if (LOGGER_DEV && Math.random() < 0.01) {
        console.log(`[Zombie] eid=${eid} class="${zombieClass}" at (${x.toFixed(0)}, ${y.toFixed(0)})`);
      }
      
      // Determine target based on zombie class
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
      
      // Calculate distance and angle to target
      const dx = targetX - x;
      const dy = targetY - y;
      const dist = Math.hypot(dx, dy);
      const angleRad = Math.atan2(dy, dx);
      
      // Calculate hands world position
      const handsWorldX = x + Math.cos(angleRad) * ZOMBIE_HANDS_ORBIT;
      const handsWorldY = y + Math.sin(angleRad) * ZOMBIE_HANDS_ORBIT;
      const handsDx = targetX - handsWorldX;
      const handsDy = targetY - handsWorldY;
      const handsDist = Math.hypot(handsDx, handsDy);
      
      // Attack logic (works for both moving and stationary zombies)
      const isAttacking = ZombieAttacking.get(eid) || false;
      const lastAttackTime = ZombieLastAttackTime.get(eid) || 0;
      const canAttack = !isAttacking && (now - lastAttackTime) >= ZOMBIE_ATTACK_COOLDOWN_MS;
      
      // Find buildings blocking the path (ONLY for stash-class zombies)
      // Player-class zombies ignore obstacles and only attack the player
      let attackTargetEid = null;
      let attackTargetKind = null;
      
      if (zombieClass === 'stash' && onDamageBuilding && typeof queryNearby === 'function') {
        // Check for buildings in attack range that are blocking path
        const nearby = queryNearby(handsWorldX, handsWorldY, ZOMBIE_ATTACK_RANGE);
        let closestDist = Infinity;
        
        // Debug: log nearby entities occasionally
        if (LOGGER_DEV && Math.random() < 0.01 && Array.isArray(nearby) && nearby.length > 0) {
          console.log(`[Zombie] eid=${eid} queryNearby found ${nearby.length} entities:`, nearby.map(e => `${TypeKind.get(e.eid)}:${e.eid}`).join(', '));
        }
        
        if (Array.isArray(nearby)) {
          for (const entry of nearby) {
            if (!entry || entry.eid === eid) continue;
            const kind = entry.kind || TypeKind.get(entry.eid);
            
            // Skip non-buildings
            if (kind === 'zombie' || !kind) continue;
            if (!TypeKind.has(entry.eid)) continue;
            
            // Calculate distance from zombie hands to building
            const bx = entry.x ?? PositionX.get(entry.eid);
            const by = entry.y ?? PositionY.get(entry.eid);
            if (typeof bx !== 'number' || typeof by !== 'number') continue;
            
            const bdx = bx - handsWorldX;
            const bdy = by - handsWorldY;
            const bdist = Math.hypot(bdx, bdy);
            
            // Get building collision radius to account for building size
            const buildingRadius = ColliderCoreR.get(entry.eid) || 32;
            const effectiveAttackRange = ZOMBIE_ATTACK_RANGE + buildingRadius;
            
            // Attack closest building that's actually within melee range
            if (bdist <= effectiveAttackRange && bdist < closestDist) {
              closestDist = bdist;
              attackTargetEid = entry.eid;
              attackTargetKind = kind;
            }
          }
        }
      }
      
      // If no building blocking, try to attack main target
      if (!attackTargetEid && handsDist <= ZOMBIE_ATTACK_RANGE) {
        if (zombieClass === 'stash' && goldStash && goldStash.eid && onDamageBuilding) {
          attackTargetEid = goldStash.eid;
          attackTargetKind = 'stash';
        } else if (zombieClass === 'player' && onDamagePlayer) {
          attackTargetEid = 'player';
          // Debug log when player zombie is in range
          if (LOGGER_DEV && Math.random() < 0.1) {
            console.log(`[Zombie] eid=${eid} (${zombieClass}) targeting player - handsDist=${handsDist.toFixed(0)}px, range=${ZOMBIE_ATTACK_RANGE}px`);
          }
        }
      }
      
      // Debug: log when zombie is close but not attacking
      if (LOGGER_DEV && !attackTargetEid && handsDist <= ZOMBIE_ATTACK_RANGE + 50 && Math.random() < 0.01) {
        console.log(`[Zombie] eid=${eid} close to target (${handsDist.toFixed(0)}px) but no attackTarget. zombieClass="${zombieClass}", goldStash=${!!goldStash}, goldStash.eid=${goldStash?.eid}, onDamagePlayer=${!!onDamagePlayer}, onDamageBuilding=${!!onDamageBuilding}`);
      }
      
      // Perform attack
      if (attackTargetEid && canAttack) {
        ZombieAttacking.set(eid, true);
        ZombieAttackProgress.set(eid, 0);
        ZombieLastAttackTime.set(eid, now);
        
        const damage = ZombieDamage.get(eid) || 10;
        
        if (attackTargetEid === 'player' && onDamagePlayer) {
          onDamagePlayer(damage);
          if (LOGGER_DEV) console.log(`[Zombie] eid=${eid} (${zombieClass}) attacked player for ${damage} damage!`);
        } else if (zombieClass === 'stash' && onDamageBuilding) {
          // Only stash-targeting zombies can damage buildings
          onDamageBuilding(attackTargetEid, damage);
          if (LOGGER_DEV) console.log(`[Zombie] eid=${eid} (${zombieClass}) attacked ${attackTargetKind} ${attackTargetEid} for ${damage} damage!`);
        }
      }
      
      // Update attack animation
      if (isAttacking) {
        const attackProgress = ZombieAttackProgress.get(eid) || 0;
        const newProgress = Math.min(1, attackProgress + (dt * 1000 / ZOMBIE_ATTACK_DURATION_MS));
        ZombieAttackProgress.set(eid, newProgress);
        
        if (newProgress >= 1) {
          ZombieAttacking.set(eid, false);
          ZombieAttackProgress.set(eid, 0);
        }
      }
      
      // Update hands rotation
      updateZombieHands(eid, angleRad, ZombieAttackProgress.get(eid) || 0);
      
      // Skip movement if speed is 0
      if (speed === 0) {
        continue;
      }
      
      // Stop if close enough - don't try to push through collision
      // Collision forces minimum distance of 46px (18px player + 28px zombie)
      // Stop at 40px to avoid constant collision pushing
      if (dist < 40) {
        continue;
      }
      
      // Check if zombie is inside a slow trap (40% speed reduction while inside)
      let effectiveSpeed = speed;
      if (typeof queryNearby === 'function') {
        const nearbyTraps = queryNearby(x, y, ZOMBIE_COLLISION_RADIUS + 40);
        if (Array.isArray(nearbyTraps)) {
          for (const trap of nearbyTraps) {
            if (!trap) continue;
            const trapKind = trap.kind || TypeKind.get(trap.eid);
            if (trapKind === 'slowtrap') {
              // Check if zombie center is inside the trap
              const trapX = trap.x ?? PositionX.get(trap.eid);
              const trapY = trap.y ?? PositionY.get(trap.eid);
              if (typeof trapX === 'number' && typeof trapY === 'number') {
                const trapRadius = trap.r ?? ColliderCoreR.get(trap.eid) ?? 32;
                const distToTrap = Math.hypot(x - trapX, y - trapY);
                if (distToTrap <= trapRadius) {
                  // Inside slow trap - reduce speed by 40%
                  effectiveSpeed = speed * 0.6;
                  if (LOGGER_DEV && Math.random() < 0.01) { // Log occasionally to avoid spam
                    console.log(`[SlowTrap] Zombie ${eid} slowed: ${speed.toFixed(0)} -> ${effectiveSpeed.toFixed(0)} px/s`);
                  }
                  break; // Only apply slow once even if multiple traps overlap
                }
              }
            }
          }
        }
      }
      
      // Move towards target with swarming spread behavior
      // When close to target, add lateral offset to prevent perfect stacking
      let ux = dx / dist;
      let uy = dy / dist;
      
      // Apply swarming spread when within 5 tiles of target
      const swarmRadius = tileSize * 5;
      if (dist < swarmRadius && typeof queryNearby === 'function') {
        // Count nearby zombies heading to same target
        const nearbyZombies = queryNearby(x, y, ZOMBIE_COLLISION_RADIUS * 4);
        let sameTargetCount = 0;
        
        if (Array.isArray(nearbyZombies)) {
          for (const entry of nearbyZombies) {
            if (!entry || entry.eid === eid) continue;
            const kind = entry.kind || TypeKind.get(entry.eid);
            if (kind !== 'zombie') continue;
            
            // Check if heading to similar target location
            const otherTargetX = ZombieTargetX.get(entry.eid);
            const otherTargetY = ZombieTargetY.get(entry.eid);
            if (typeof otherTargetX === 'number' && typeof otherTargetY === 'number') {
              const targetDist = Math.hypot(targetX - otherTargetX, targetY - otherTargetY);
              if (targetDist < tileSize * 2) { // Same target (within 2 tiles)
                sameTargetCount++;
              }
            }
          }
        }
        
        // Apply lateral spread force if multiple zombies converging on same target
        if (sameTargetCount > 1) {
          // Use zombie's entity ID as seed for consistent offset angle
          const spreadAngle = (eid * 2.4) % (Math.PI * 2); // Pseudo-random but stable per zombie
          const spreadStrength = Math.min(0.4, sameTargetCount * 0.08); // Stronger with more zombies
          
          // Add perpendicular component to movement direction
          const perpX = -uy; // Perpendicular to movement direction
          const perpY = ux;
          
          ux += perpX * Math.cos(spreadAngle) * spreadStrength;
          uy += perpY * Math.sin(spreadAngle) * spreadStrength;
          
          // Re-normalize direction
          const newMag = Math.hypot(ux, uy);
          if (newMag > 0.01) {
            ux /= newMag;
            uy /= newMag;
          }
        }
      }
      
      // UNIFIED AI: Overlord controls all stash zombies
      // Overlord internally coordinates individual AI and swarm behaviors
      if (zombieClass === 'stash' && overlord) {
        const velX = ZombieVelocityX.get(eid) || 0;
        const velY = ZombieVelocityY.get(eid) || 0;
        
        // Get unified adjustment from Overlord (includes individual + swarm + strategic)
        const overlordAdjust = overlord.getUnifiedAdjustment(eid, x, y, targetX, targetY, velX, velY, zombieAI, swarmAI);
        
        if (Math.abs(overlordAdjust.x) > 0.01 || Math.abs(overlordAdjust.y) > 0.01) {
          const adjusted = zombieAI.applyAIToMovement(ux, uy, overlordAdjust.x, overlordAdjust.y);
          ux = adjusted.ux;
          uy = adjusted.uy;
          
          // Debug logging for unified AI
          if (LOGGER_DEV && Math.random() < 0.01) {
            debug(`[OVERLORD-AI] eid=${eid} adjust=(${overlordAdjust.x.toFixed(2)}, ${overlordAdjust.y.toFixed(2)})`);
          }
        }
      }
      
      let newX = x + ux * effectiveSpeed * dt;
      let newY = y + uy * effectiveSpeed * dt;
      
      // Only check collisions if zombie moved significantly (optimization)
      const moveDist = Math.hypot(newX - x, newY - y);
      const shouldCheckCollision = moveDist > 1; // Only check if moved more than 1px

      // Advanced collision resolution: separate zombie-zombie from obstacle collisions
      let crowdDensity = 0; // Track how many zombies are nearby for crowd slowdown
      
      if (shouldCheckCollision && typeof queryNearby === 'function') {
        const nearby = queryNearby(newX, newY, ZOMBIE_COLLISION_RADIUS + 80);
        if (Array.isArray(nearby)) {
          // PHASE 1: Resolve solid obstacle collisions (buildings, walls, trees)
          for (const entry of nearby) {
            if (!entry || entry.eid === eid) continue;
            const kind = entry.kind || TypeKind.get(entry.eid);
            
            // Skip zombies in this pass - handle them separately
            if (kind === 'zombie') continue;
            
            // Slow traps are passable - zombies walk through them (but get slowed)
            if (kind === 'slowtrap') continue;
            
            // Zombies collide with buildings normally
            // They will attack buildings when blocked

            let obstacleRadius = entry.r;
            if (typeof obstacleRadius !== 'number') {
              obstacleRadius = ColliderCoreR.get(entry.eid) || 0;
            }
            if (obstacleRadius <= 0) continue;

            const ox = entry.x ?? PositionX.get(entry.eid);
            const oy = entry.y ?? PositionY.get(entry.eid);
            if (typeof ox !== 'number' || typeof oy !== 'number') continue;

            const dxObs = newX - ox;
            const dyObs = newY - oy;
            const distObs = Math.hypot(dxObs, dyObs) || 0.0001;

            const required = obstacleRadius + ZOMBIE_COLLISION_RADIUS;

            if (distObs < required) {
              const push = required - distObs;
              const uxObs = dxObs / distObs;
              const uyObs = dyObs / distObs;
              newX += uxObs * push;
              newY += uyObs * push;
            }
          }
          
          // PHASE 2: Advanced zombie-to-zombie separation (multi-pass iterative solver)
          // This prevents zombies from clumping and creates realistic crowd behavior
          for (let iter = 0; iter < ZOMBIE_SEPARATION_ITERATIONS; iter++) {
            let separationX = 0;
            let separationY = 0;
            let separationCount = 0;
            
            for (const entry of nearby) {
              if (!entry || entry.eid === eid) continue;
              const kind = entry.kind || TypeKind.get(entry.eid);
              
              // Only process zombie-zombie collisions
              if (kind !== 'zombie') continue;
              
              const otherX = entry.x ?? PositionX.get(entry.eid);
              const otherY = entry.y ?? PositionY.get(entry.eid);
              if (typeof otherX !== 'number' || typeof otherY !== 'number') continue;
              
              const dx = newX - otherX;
              const dy = newY - otherY;
              const dist = Math.hypot(dx, dy);
              
              // Skip if too far away
              if (dist > ZOMBIE_COLLISION_RADIUS * 3) continue;
              
              // Count nearby zombies for crowd density (increased threshold for less slowdown)
              if (dist < ZOMBIE_COLLISION_RADIUS * 2.2) {
                crowdDensity++;
              }
              
              // Apply separation force if too close
              if (dist < ZOMBIE_MIN_SEPARATION && dist > 0.01) {
                const overlap = ZOMBIE_MIN_SEPARATION - dist;
                // Softer strength curve - less aggressive pushing
                const overlapRatio = overlap / ZOMBIE_MIN_SEPARATION;
                const strength = ZOMBIE_SEPARATION_STRENGTH * overlapRatio * overlapRatio; // Quadratic falloff
                
                // Normalize direction and apply separation
                const nx = dx / dist;
                const ny = dy / dist;
                
                separationX += nx * overlap * strength;
                separationY += ny * overlap * strength;
                separationCount++;
              }
            }
            
            // Apply accumulated separation force with damping
            if (separationCount > 0) {
              // Average the separation force and apply it with reduced strength
              const avgSepX = separationX / separationCount;
              const avgSepY = separationY / separationCount;
              
              // Apply with damping factor to prevent over-correction
              const dampingFactor = 0.7; // Only apply 70% of the separation force
              newX += avgSepX * dampingFactor;
              newY += avgSepY * dampingFactor;
              
              // Debug logging for collision resolution (only log significant separations)
              if (LOGGER_DEV && iter === 0 && separationCount > 3) {
                const totalSep = Math.hypot(avgSepX, avgSepY);
                if (totalSep > 8) {
                  debug(`[Zombie] eid=${eid} separated from ${separationCount} zombies by ${totalSep.toFixed(1)}px (crowd density: ${crowdDensity})`);
                }
              }
            }
          }
        }
      }
      
      // Apply crowd slowdown effect (zombies move slower when packed together)
      // Only apply slowdown if there are 4+ zombies very close (reduced from 3+)
      if (crowdDensity > 3) {
        // Gentler slowdown curve - max 15% reduction instead of 30%
        const slowdownFactor = Math.max(ZOMBIE_CROWD_SLOWDOWN, 1 - (crowdDensity * 0.04));
        const crowdDx = newX - x;
        const crowdDy = newY - y;
        newX = x + crowdDx * slowdownFactor;
        newY = y + crowdDy * slowdownFactor;
      }

      // Calculate velocity (pixels per second) for predictive aiming
      const prevX = ZombiePrevX.get(eid);
      const prevY = ZombiePrevY.get(eid);
      if (typeof prevX === 'number' && typeof prevY === 'number' && dt > 0) {
        const vx = (newX - prevX) / dt;
        const vy = (newY - prevY) / dt;
        ZombieVelocityX.set(eid, vx);
        ZombieVelocityY.set(eid, vy);
      }
      
      // Update position
      PositionX.set(eid, newX);
      PositionY.set(eid, newY);
      if (typeof upsertCollider === 'function') {
        upsertCollider(eid, { eid, x: newX, y: newY, r: ColliderCoreR.get(eid) || ZOMBIE_COLLISION_RADIUS, kind: 'zombie' });
      }
      ZombieTargetX.set(eid, targetX);
      ZombieTargetY.set(eid, targetY);
      
      // Store current position for next frame's velocity calculation
      ZombiePrevX.set(eid, newX);
      ZombiePrevY.set(eid, newY);
      
      // Update zombie record
      zombie.x = newX;
      zombie.y = newY;
      
      // Hands rotation already updated above
    }
  }
  
  /**
   * Render all zombies with viewport culling
   * @param {number} worldX - Camera X offset
   * @param {number} worldY - Camera Y offset
   * @param {number} viewW - Viewport width (optional, for culling)
   * @param {number} viewH - Viewport height (optional, for culling)
   */
  function renderZombies(worldX, worldY, viewW, viewH) {
    if (zombies.length === 0) return;
    
    // Enable viewport culling if viewport dimensions provided
    const cullingEnabled = (typeof viewW === 'number' && typeof viewH === 'number');
    const cullMargin = 200; // Render margin beyond viewport edges
    
    let rendered = 0;
    let culled = 0;
    
    for (let i = 0; i < zombies.length; i++) {
      const zombie = zombies[i];
      const eid = zombie.eid;
      if (!Has.Position.has(eid)) continue;
      
      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      const el = SpriteEl.get(eid);
      
      // Safety: Skip if element is missing or position is invalid
      if (!el || typeof x !== 'number' || typeof y !== 'number') {
        if (!el && LOGGER_DEV) warn(`[Zombie] Zombie ${i} has no element!`);
        continue;
      }
      
      // Viewport culling: hide off-screen zombies for performance
      if (cullingEnabled) {
        const inViewport = (
          x + ZOMBIE_SIZE >= worldX - cullMargin &&
          x - ZOMBIE_SIZE <= worldX + viewW + cullMargin &&
          y + ZOMBIE_SIZE >= worldY - cullMargin &&
          y - ZOMBIE_SIZE <= worldY + viewH + cullMargin
        );
        
        if (!inViewport) {
          el.style.display = 'none'; // Hide off-screen zombies
          culled++;
          continue;
        }
      }
      
      // Position in WORLD coordinates (parent #entities has transform for camera)
      // Center the zombie sprite on its position
      el.style.left = `${x - ZOMBIE_SIZE/2}px`;
      el.style.top = `${y - ZOMBIE_SIZE/2}px`;
      el.style.display = 'block'; // Ensure visible
      rendered++;
    }
    
    // Debug: Log culling stats occasionally
    if (LOGGER_DEV && cullingEnabled && Math.random() < 0.01) {
      console.log(`[Zombie] Render culling: ${rendered} rendered, ${culled} culled (${((culled/(rendered+culled))*100).toFixed(0)}% saved)`);
    }
  }
  
  /**
   * Remove a zombie from the game
   * @param {number} eid - Entity ID
   */
  function removeZombie(eid) {
    const idx = zombies.findIndex(z => z.eid === eid);
    if (idx === -1) return;
    
    if (LOGGER_DEV) {
      console.log(`[Zombie] REMOVING zombie eid=${eid} at position (${PositionX.get(eid)?.toFixed(0)}, ${PositionY.get(eid)?.toFixed(0)})`);
      console.trace('[Zombie] Remove zombie stack trace');
    }
    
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

    if (typeof removeCollider === 'function') {
      removeCollider(eid);
    }
    
    // debug(`[Zombie] Removed zombie eid=${eid}. Remaining: ${zombies.length}`);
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
    
    const healthBar = zombie.el.querySelector('.zombie-healthbar');
    const healthBarFill = zombie.el.querySelector('.zombie-healthbar-fill');
    
    if (healthBar && healthBarFill) {
      // Show health bar when damage is taken
      if (health < maxHealth) {
        healthBar.style.display = 'block';
      }
      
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
    debug(`[Zombie] Cleared ${count} zombies`);
  }
  
  /**
   * Kill all player-targeting zombies (called when player dies)
   */
  function killPlayerTargetingZombies() {
    let killed = 0;
    for (let i = zombies.length - 1; i >= 0; i--) {
      const zombie = zombies[i];
      const zombieClass = ZombieClass.get(zombie.eid);
      if (zombieClass === 'player') {
        removeZombie(zombie.eid);
        killed++;
      }
    }
    if (LOGGER_DEV && killed > 0) {
      console.log(`[Zombie] Killed ${killed} player-targeting zombies`);
    }
  }

  return {
    spawnZombie,
    updateZombies,
    renderZombies,
    removeZombie,
    updateZombieHealthBar,
    getZombies,
    clearAllZombies,
    killPlayerTargetingZombies,
    getSwarmAI: () => swarmAI, // For debug access
    getOverlord: () => overlord, // For debug access and combat events
  };
}
