// ============================================================================
// ZOMBIE SYSTEM V2.0 - Enhanced Enemy System
// ============================================================================
// Improvements over V1:
// - Proper cleanup functions for all Maps
// - Better memory management
// - Enhanced AI integration with Overlord
// - Modular component system
// - Performance optimizations
// - Comprehensive error handling
// ============================================================================

import { debug, warn, DEV as LOGGER_DEV } from './logger-enhanced.js';
import { Has, PositionX, PositionY, ColliderCoreR, TypeKind, ecsCreateEntity, SpriteEl, SpriteType } from './ecs.js';
import { invalidateECSCaches } from './ecs-enhanced.js';
import { initZombieAI } from './zombie-ai.js';
import { initZombieSwarmIntelligence } from './zombie-swarm-intelligence.js';
import { initGrandZombieOverlord } from './grand-zombie-overlord.js';

// ============================================================================
// ECS COMPONENTS - Core zombie data
// ============================================================================

// Basic Components
export const ZombieColor = new Map();           // 'green', 'blue', 'red'
export const ZombieClass = new Map();           // 'player' or 'stash'
export const ZombieTier = new Map();            // Tier number (1-10)

// Stats Components
export const ZombieHealth = new Map();          // Current HP
export const ZombieMaxHealth = new Map();       // Max HP
export const ZombieDamage = new Map();          // Base damage
export const ZombieSpeed = new Map();           // Movement speed (px/s)

// Combat Components
export const ZombieAttacking = new Map();       // Boolean: in attack animation
export const ZombieAttackProgress = new Map();  // 0-1: attack animation progress
export const ZombieLastAttackTime = new Map();  // Timestamp of last attack

// Movement Components
export const ZombieVelocityX = new Map();       // X velocity in px/s
export const ZombieVelocityY = new Map();       // Y velocity in px/s
export const ZombiePrevX = new Map();           // Previous X for velocity calc
export const ZombiePrevY = new Map();           // Previous Y for velocity calc
export const ZombieTargetX = new Map();         // Target X position
export const ZombieTargetY = new Map();         // Target Y position

// Visual Components
export const ZombieWeaponEl = new Map();        // Weapon element reference

// V2 Enhanced Components
export const ZombieRole = new Map();            // 'tank', 'dps', 'scout', 'elite'
export const ZombieSpecialAbility = new Map();  // Special ability type
export const ZombieAbilityCooldown = new Map(); // Ability cooldown
export const ZombieCommandOverride = new Map(); // Overlord command override
export const ZombieMorale = new Map();          // Morale value (0-1)
export const ZombieExperience = new Map();      // XP for learning
export const ZombieStunned = new Map();         // Stun duration
export const ZombieSlowed = new Map();          // Slow effect
export const ZombieDodgeChance = new Map();     // Dodge probability
export const ZombieCriticalChance = new Map();  // Crit probability
export const ZombieArmorPenetration = new Map();// Armor pen value
export const ZombieLifeSteal = new Map();       // Life steal percentage
export const ZombieKillCount = new Map();       // Kills by this zombie

// ============================================================================
// CONSTANTS
// ============================================================================

const ZOMBIE_SIZE = 42;
const ZOMBIE_COLLISION_RADIUS = 28;
const ZOMBIE_HANDS_ORBIT = 10;
const ZOMBIE_ANGLE_OFFSET_DEG = 90;
const ZOMBIE_ATTACK_RANGE = 45;
const ZOMBIE_ATTACK_DURATION_MS = 350;
const ZOMBIE_ATTACK_COOLDOWN_MS = 800;
const ZOMBIE_ATTACK_ORBIT_EXTENSION = 14;
const ZOMBIE_SEPARATION_STRENGTH = 0.4;
const ZOMBIE_SEPARATION_ITERATIONS = 3;
const ZOMBIE_MIN_SEPARATION = ZOMBIE_COLLISION_RADIUS * 2 * 0.80;
const ZOMBIE_COLLISION_DAMPING = 0.88;
const ZOMBIE_CROWD_SLOWDOWN = 0.82;
const ZOMBIE_FORMATION_BONUS = 1.15;

// Weapon dimensions per tier
const WEAPON_DIMENSIONS = {
  1: { width: 94, height: 30 },
  2: { width: 126, height: 41 },
  3: { width: 126, height: 41 },
  4: { width: 150, height: 44 },
  5: { width: 150, height: 43 },
  6: { width: 150, height: 42 },
  7: { width: 180, height: 52 },
  8: { width: 180, height: 52 },
  9: { width: 180, height: 52 },
  10: { width: 150, height: 54 },
};

// Enhanced tier stats with V2 features
const ZOMBIE_TIER_STATS = {
  1: { healthMult: 1.5, speedMult: 1.2, damageMult: 1.3, armorPen: 0, dodge: 0, crit: 0.05 },
  2: { healthMult: 2.0, speedMult: 1.4, damageMult: 1.6, armorPen: 0.05, dodge: 0.02, crit: 0.08 },
  3: { healthMult: 3.0, speedMult: 1.6, damageMult: 2.0, armorPen: 0.10, dodge: 0.04, crit: 0.10 },
  4: { healthMult: 4.0, speedMult: 1.8, damageMult: 2.5, armorPen: 0.15, dodge: 0.06, crit: 0.12 },
  5: { healthMult: 5.5, speedMult: 2.0, damageMult: 3.0, armorPen: 0.20, dodge: 0.08, crit: 0.15 },
  6: { healthMult: 7.0, speedMult: 2.2, damageMult: 3.6, armorPen: 0.25, dodge: 0.10, crit: 0.18 },
  7: { healthMult: 9.0, speedMult: 2.4, damageMult: 4.3, armorPen: 0.30, dodge: 0.12, crit: 0.20 },
  8: { healthMult: 11.5, speedMult: 2.6, damageMult: 5.1, armorPen: 0.35, dodge: 0.15, crit: 0.23 },
  9: { healthMult: 14.5, speedMult: 2.8, damageMult: 6.0, armorPen: 0.40, dodge: 0.18, crit: 0.25 },
  10: { healthMult: 18.0, speedMult: 3.0, damageMult: 7.0, armorPen: 0.50, dodge: 0.22, crit: 0.30 },
};

const ZOMBIE_CLASS_BASE_STATS = {
  player: { health: 75, speed: 130, damage: 4 },
  stash: { health: 75, speed: 130, damage: 8 },
};

const ZOMBIE_COLOR_MULTIPLIERS = {
  green: { healthMult: 1.0, speedMult: 1.0, damageMult: 1.0, lifesteal: 0 },
  blue: { healthMult: 1.3, speedMult: 1.2, damageMult: 1.2, lifesteal: 0.05 },
  red: { healthMult: 1.6, speedMult: 1.4, damageMult: 1.5, lifesteal: 0.10 },
};

// Zombie roles with bonuses
const ZOMBIE_ROLES = {
  tank: { healthBonus: 1.5, speedPenalty: 0.85, damageBonus: 1.1, priority: 'frontline' },
  dps: { healthBonus: 0.9, speedPenalty: 1.15, damageBonus: 1.6, priority: 'assault' },
  scout: { healthBonus: 0.7, speedPenalty: 1.4, damageBonus: 0.8, priority: 'flanking' },
  elite: { healthBonus: 2.0, speedPenalty: 1.2, damageBonus: 2.0, priority: 'commander' },
};

// Tier abilities
const TIER_ABILITIES = {
  3: { type: 'rush', name: 'Battle Rush', cooldown: 8000, duration: 3000, speedBoost: 1.5 },
  5: { type: 'roar', name: 'War Cry', cooldown: 12000, radius: 300, buffAmount: 1.25 },
  7: { type: 'leap', name: 'Power Leap', cooldown: 10000, range: 250, damage: 2.0 },
  9: { type: 'enrage', name: 'Berserk Rage', cooldown: 15000, duration: 5000, damageBoost: 2.5 },
};

// Asset paths for zombie sprites
const AVAILABLE_ZOMBIE_ASSETS = {
  green: {
    1: { base: 'assets/zombies/green/zombie-green-t1-base.svg', weapon: 'assets/zombies/green/zombie-green-t1-weapon.svg' },
    2: { base: 'assets/zombies/green/zombie-green-t2-base.svg', weapon: 'assets/zombies/green/zombie-green-t2-weapon.svg' },
    3: { base: 'assets/zombies/green/zombie-green-t3-base.svg', weapon: 'assets/zombies/green/zombie-green-t3-weapon.svg' },
    4: { base: 'assets/zombies/green/zombie-green-t4-base.svg', weapon: 'assets/zombies/green/zombie-green-t4-weapon.svg' },
    5: { base: 'assets/zombies/green/zombie-green-t5-base.svg', weapon: 'assets/zombies/green/zombie-green-t5-weapon.svg' },
    6: { base: 'assets/zombies/green/zombie-green-t6-base.svg', weapon: 'assets/zombies/green/zombie-green-t6-weapon.svg' },
    7: { base: 'assets/zombies/green/zombie-green-t7-base.svg', weapon: 'assets/zombies/green/zombie-green-t7-weapon.svg' },
    8: { base: 'assets/zombies/green/zombie-green-t8-base.svg', weapon: 'assets/zombies/green/zombie-green-t8-weapon.svg' },
    9: { base: 'assets/zombies/green/zombie-green-t9-base.svg', weapon: 'assets/zombies/green/zombie-green-t9-weapon.svg' },
  },
  blue: {
    1: { base: 'assets/zombies/blue/zombie-blue-t1-base.svg', weapon: 'assets/zombies/blue/zombie-blue-t1-weapon.svg' },
    2: { base: 'assets/zombies/blue/zombie-blue-t2-base.svg', weapon: 'assets/zombies/blue/zombie-blue-t2-weapon.svg' },
    3: { base: 'assets/zombies/blue/zombie-blue-t3-base.svg', weapon: 'assets/zombies/blue/zombie-blue-t3-weapon.svg' },
    4: { base: 'assets/zombies/blue/zombie-blue-t4-base.svg', weapon: 'assets/zombies/blue/zombie-blue-t4-weapon.svg' },
    5: { base: 'assets/zombies/blue/zombie-blue-t5-base.svg', weapon: 'assets/zombies/blue/zombie-blue-t5-weapon.svg' },
    6: { base: 'assets/zombies/blue/zombie-blue-t6-base.svg', weapon: 'assets/zombies/blue/zombie-blue-t6-weapon.svg' },
    7: { base: 'assets/zombies/blue/zombie-blue-t7-base.svg', weapon: 'assets/zombies/blue/zombie-blue-t7-weapon.svg' },
    8: { base: 'assets/zombies/blue/zombie-blue-t8-base.svg', weapon: 'assets/zombies/blue/zombie-blue-t8-weapon.svg' },
    9: { base: 'assets/zombies/blue/zombie-blue-t9-base.svg', weapon: 'assets/zombies/blue/zombie-blue-t9-weapon.svg' },
  },
  red: {
    1: { base: 'assets/zombies/red/zombie-red-t1-base.svg', weapon: 'assets/zombies/red/zombie-red-t1-weapon.svg' },
    2: { base: 'assets/zombies/red/zombie-red-t2-base.svg', weapon: 'assets/zombies/red/zombie-red-t2-weapon.svg' },
    3: { base: 'assets/zombies/red/zombie-red-t3-base.svg', weapon: 'assets/zombies/red/zombie-red-t3-weapon.svg' },
    4: { base: 'assets/zombies/red/zombie-red-t4-base.svg', weapon: 'assets/zombies/red/zombie-red-t4-weapon.svg' },
    5: { base: 'assets/zombies/red/zombie-red-t5-base.svg', weapon: 'assets/zombies/red/zombie-red-t5-weapon.svg' },
    6: { base: 'assets/zombies/red/zombie-red-t6-base.svg', weapon: 'assets/zombies/red/zombie-red-t6-weapon.svg' },
    7: { base: 'assets/zombies/red/zombie-red-t7-base.svg', weapon: 'assets/zombies/red/zombie-red-t7-weapon.svg' },
    8: { base: 'assets/zombies/red/zombie-red-t8-base.svg', weapon: 'assets/zombies/red/zombie-red-t8-weapon.svg' },
    9: { base: 'assets/zombies/red/zombie-red-t9-base.svg', weapon: 'assets/zombies/red/zombie-red-t9-weapon.svg' },
  },
};

/**
 * Get zombie assets for color and tier
 */
function getZombieAssets(color, tier) {
  const colorAssets = AVAILABLE_ZOMBIE_ASSETS[color] || AVAILABLE_ZOMBIE_ASSETS.green;
  // Clamp tier to available range (1-9)
  const clampedTier = Math.max(1, Math.min(9, tier));
  const tierAssets = colorAssets[clampedTier] || colorAssets[1];
  
  if (!tierAssets || !tierAssets.base || !tierAssets.weapon) {
    warn(`[ZombieV2] Missing assets for ${color} T${tier}, using T1 fallback`);
    return colorAssets[1] || { base: '', weapon: '' };
  }
  
  return { base: tierAssets.base, weapon: tierAssets.weapon };
}

/**
 * Clear all zombie data from Maps
 * @param {number} eid - Entity ID to clear
 */
export function clearAllZombieData(eid) {
  // Basic components
  ZombieColor.delete(eid);
  ZombieClass.delete(eid);
  ZombieTier.delete(eid);
  
  // Stats components
  ZombieHealth.delete(eid);
  ZombieMaxHealth.delete(eid);
  ZombieDamage.delete(eid);
  ZombieSpeed.delete(eid);
  
  // Combat components
  ZombieAttacking.delete(eid);
  ZombieAttackProgress.delete(eid);
  ZombieLastAttackTime.delete(eid);
  
  // Movement components
  ZombieVelocityX.delete(eid);
  ZombieVelocityY.delete(eid);
  ZombiePrevX.delete(eid);
  ZombiePrevY.delete(eid);
  ZombieTargetX.delete(eid);
  ZombieTargetY.delete(eid);
  
  // Visual components
  ZombieWeaponEl.delete(eid);
  
  // V2 components
  ZombieRole.delete(eid);
  ZombieSpecialAbility.delete(eid);
  ZombieAbilityCooldown.delete(eid);
  ZombieCommandOverride.delete(eid);
  ZombieMorale.delete(eid);
  ZombieExperience.delete(eid);
  ZombieStunned.delete(eid);
  ZombieSlowed.delete(eid);
  ZombieDodgeChance.delete(eid);
  ZombieCriticalChance.delete(eid);
  ZombieArmorPenetration.delete(eid);
  ZombieLifeSteal.delete(eid);
  ZombieKillCount.delete(eid);
}

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Initialize Zombie System V2
 */
export function initZombieSystemV2({ 
  entitiesEl, 
  tileSize, 
  worldSize, 
  upsertCollider, 
  removeCollider, 
  queryNearby, 
  getAllProjectiles 
}) {
  if (!entitiesEl) throw new Error('[ZombieV2] entitiesEl required');
  
  const zombies = [];
  
  // Initialize AI systems
  const zombieAI = initZombieAI({ tileSize, getAllProjectiles, queryNearby });
  const swarmAI = initZombieSwarmIntelligence({ tileSize, queryNearby });
  
  // Initialize Overlord
  let overlordPlayer = null;
  let overlordStash = null;
  const overlord = initGrandZombieOverlord({ 
    tileSize, 
    worldSize, 
    getPlayer: () => overlordPlayer, 
    getGoldStash: () => overlordStash, 
    queryNearby 
  });
  
  debug('[ZombieV2] ⚡ Zombie System V2 initialized');
  debug('[ZombieV2] 🧠 AI systems ready: Individual + Swarm + Overlord');
  
  // ============================================================================
  // SPAWN FUNCTION
  // ============================================================================
  
  /**
   * Spawn a zombie at specified position
   * @param {number} x - World X coordinate
   * @param {number} y - World Y coordinate
   * @param {'player'|'stash'} zombieClass - Target type
   * @param {string} color - Zombie color (green/blue/red)
   * @param {number} tier - Zombie tier (1-10)
   * @param {string} source - Spawn source (for tracking)
   * @param {Object} metadata - Additional spawn metadata
   * @returns {number|null} Entity ID or null on failure
   */
  function spawnZombie(x, y, zombieClass = 'player', color = 'green', tier = 1, source = 'manual', metadata = {}) {
    const eid = ecsCreateEntity();
    
    console.log(`[ZombieV2] 🧟 Spawning ${color} T${tier} ${zombieClass} at (${Math.floor(x)}, ${Math.floor(y)}) eid=${eid}`);
    
    // Get assets for this color/tier
    const assets = getZombieAssets(color, tier);
    if (!assets || !assets.base || !assets.weapon) {
      console.error(`[ZombieV2] ❌ Failed to get assets for ${color} T${tier}:`, assets);
      return null;
    }
    
    console.log(`[ZombieV2] ✓ Assets loaded: base=${assets.base}, weapon=${assets.weapon}`);
    
    // ============================================================================
    // STEP 1: ECS COMPONENTS
    // ============================================================================
    
    // Position
    Has.Position.add(eid);
    PositionX.set(eid, x);
    PositionY.set(eid, y);
    
    // Type
    Has.Type.add(eid);
    TypeKind.set(eid, 'zombie');
    
    // Basic zombie data
    ZombieColor.set(eid, color);
    ZombieClass.set(eid, zombieClass);
    ZombieTier.set(eid, tier);
    
    // ============================================================================
    // STEP 2: CALCULATE STATS
    // ============================================================================
    
    // Base stats from class
    const baseStats = ZOMBIE_CLASS_BASE_STATS[zombieClass] || ZOMBIE_CLASS_BASE_STATS.player;
    
    // Tier multipliers
    const tierStats = ZOMBIE_TIER_STATS[tier] || ZOMBIE_TIER_STATS[1];
    
    // Color multipliers
    const colorMult = ZOMBIE_COLOR_MULTIPLIERS[color] || ZOMBIE_COLOR_MULTIPLIERS.green;
    
    // Assign role (V2 feature)
    let role = 'scout'; // Default
    if (tier >= 7) role = 'elite';
    else if (tier >= 4) role = Math.random() < 0.3 ? 'tank' : 'dps';
    else if (tier >= 2) role = Math.random() < 0.5 ? 'dps' : 'scout';
    ZombieRole.set(eid, role);
    
    const roleBonus = ZOMBIE_ROLES[role] || ZOMBIE_ROLES.scout; // Fallback to scout
    
    // Calculate final stats with all multipliers
    const finalHealth = baseStats.health * tierStats.healthMult * colorMult.healthMult * roleBonus.healthBonus;
    const finalSpeed = baseStats.speed * tierStats.speedMult * colorMult.speedMult * roleBonus.speedPenalty;
    const finalDamage = baseStats.damage * tierStats.damageMult * colorMult.damageMult * roleBonus.damageBonus;
    
    // Set stat components
    ZombieHealth.set(eid, finalHealth);
    ZombieMaxHealth.set(eid, finalHealth);
    ZombieSpeed.set(eid, finalSpeed);
    ZombieDamage.set(eid, finalDamage);
    
    // V2 Advanced stats
    ZombieDodgeChance.set(eid, tierStats.dodge);
    ZombieCriticalChance.set(eid, tierStats.crit);
    ZombieArmorPenetration.set(eid, tierStats.armorPen);
    ZombieLifeSteal.set(eid, colorMult.lifesteal);
    ZombieMorale.set(eid, 1.0); // Start at full morale
    ZombieExperience.set(eid, 0);
    ZombieKillCount.set(eid, 0);
    
    // Special abilities for higher tiers
    const tierAbility = TIER_ABILITIES[tier];
    if (tierAbility && tierAbility.type) {
      ZombieSpecialAbility.set(eid, tierAbility.type);
      ZombieAbilityCooldown.set(eid, 0);
    }
    
    // Combat state
    ZombieAttacking.set(eid, false);
    ZombieAttackProgress.set(eid, 0);
    ZombieLastAttackTime.set(eid, 0);
    
    // Movement state
    ZombieVelocityX.set(eid, 0);
    ZombieVelocityY.set(eid, 0);
    ZombiePrevX.set(eid, x);
    ZombiePrevY.set(eid, y);
    ZombieTargetX.set(eid, x);
    ZombieTargetY.set(eid, y);
    
    // ============================================================================
    // STEP 3: CREATE DOM ELEMENTS
    // ============================================================================
    
    // Main zombie container
    const el = document.createElement('div');
    el.className = 'entity zombie';
    el.style.position = 'absolute';
    el.style.width = `${ZOMBIE_SIZE}px`;
    el.style.height = `${ZOMBIE_SIZE}px`;
    el.style.left = '0px';
    el.style.top = '0px';
    el.style.zIndex = '7';
    el.style.pointerEvents = 'none';
    el.dataset.eid = eid;
    
    // Weapon layer (rendered below base)
    const handsLayer = document.createElement('div');
    handsLayer.className = 'zombie-held-layer';
    handsLayer.style.position = 'absolute';
    handsLayer.style.left = '0';
    handsLayer.style.top = '0';
    handsLayer.style.width = '0';
    handsLayer.style.height = '0';
    handsLayer.style.pointerEvents = 'none';
    
    // Weapon sprite
    const weaponDims = WEAPON_DIMENSIONS[tier] || WEAPON_DIMENSIONS[1];
    const handsSprite = document.createElement('div');
    handsSprite.className = 'zombie-held-sprite';
    handsSprite.style.position = 'absolute';
    handsSprite.style.width = `${weaponDims.width}px`;
    handsSprite.style.height = `${weaponDims.height}px`;
    handsSprite.style.left = `${-weaponDims.width / 2}px`;
    handsSprite.style.top = `${-weaponDims.height / 2}px`;
    handsSprite.style.backgroundImage = `url('${assets.weapon}')`;
    handsSprite.style.backgroundSize = 'contain';
    handsSprite.style.backgroundRepeat = 'no-repeat';
    handsSprite.style.backgroundPosition = 'center';
    handsSprite.style.transformOrigin = 'center center';
    handsSprite.style.pointerEvents = 'none';
    
    handsLayer.appendChild(handsSprite);
    el.appendChild(handsLayer);
    
    // Base sprite
    const baseSprite = document.createElement('div');
    baseSprite.className = 'zombie-base-sprite';
    baseSprite.style.position = 'absolute';
    baseSprite.style.width = '100%';
    baseSprite.style.height = '100%';
    baseSprite.style.backgroundImage = `url('${assets.base}')`;
    baseSprite.style.backgroundSize = 'contain';
    baseSprite.style.backgroundRepeat = 'no-repeat';
    baseSprite.style.backgroundPosition = 'center';
    baseSprite.style.pointerEvents = 'none';

    // DEV-only: make zombies unmistakably visible and on top
    if (LOGGER_DEV) {
      try {
        el.style.outline = '2px solid magenta';
        el.style.zIndex = '999';
        // A faint background to see the bounds even if image fails
        baseSprite.style.backgroundColor = 'rgba(255, 0, 0, 0.15)';
      } catch (_) {}
    }
    
    el.appendChild(baseSprite);
    
    // Health bar
    const healthBar = document.createElement('div');
    healthBar.className = 'zombie-healthbar';
    healthBar.style.position = 'absolute';
    healthBar.style.bottom = '-8px';
    healthBar.style.left = '50%';
    healthBar.style.transform = 'translateX(-50%)';
    healthBar.style.width = '40px';
    healthBar.style.height = '4px';
    healthBar.style.background = 'rgba(0, 0, 0, 0.5)';
    healthBar.style.borderRadius = '2px';
    healthBar.style.overflow = 'hidden';
    
    const healthFill = document.createElement('div');
    healthFill.className = 'zombie-healthbar-fill';
    healthFill.style.width = '100%';
    healthFill.style.height = '100%';
    healthFill.style.background = '#4ade80';
    healthFill.style.transition = 'width 0.2s ease-out';
    
    healthBar.appendChild(healthFill);
    el.appendChild(healthBar);
    
    // Store references
    Has.Sprite.add(eid);
    SpriteEl.set(eid, el);
    SpriteType.set(eid, 'zombie');
    ZombieWeaponEl.set(eid, handsLayer);
    
    // Add to DOM
    entitiesEl.appendChild(el);
    
    // Set initial world position (centered on spawn coordinates)
    // Parent entitiesEl handles camera offset via its own transform
    const initialX = x - ZOMBIE_SIZE / 2;
    const initialY = y - ZOMBIE_SIZE / 2;
    el.style.transform = `translate(${initialX}px, ${initialY}px)`;
    
    // ============================================================================
    // STEP 4: COLLISION SETUP
    // ============================================================================
    
    Has.Collider.add(eid);
    ColliderCoreR.set(eid, ZOMBIE_COLLISION_RADIUS);
    
    if (upsertCollider) {
      upsertCollider(eid);
    }
    
    // ============================================================================
    // STEP 5: ADD TO TRACKING
    // ============================================================================
    
    zombies.push({ eid, el, zombieClass, color, tier, role, spawned: Date.now(), source, metadata });
    
    // Notify AI systems
    if (overlord && zombieClass === 'stash') {
      overlord.onZombieSpawned && overlord.onZombieSpawned(eid, metadata.waveNumber || 1);
    }
    
    console.log(`[ZombieV2] ✅ Spawned ${role} ${color} T${tier} ${zombieClass}-class zombie: HP=${Math.floor(finalHealth)}, SPD=${Math.floor(finalSpeed)}, DMG=${finalDamage.toFixed(1)}`);
    
    return eid;
  }
  
  /**
   * Update all zombies - movement, AI, combat
   * @param {number} dt - Delta time in seconds
   * @param {number} now - Current timestamp
   * @param {Object} context - Game context (player position, etc.)
   */
  function updateZombies(dt, now, context) {
    if (!dt || dt <= 0) return;
    
    // Defensive: ensure context is an object
    const ctx = context || {};
    
    const { 
      playerPos = null, 
      stashPos = null, 
      getSlowTraps = null,
      onAttackBuilding = null,
      onAttackPlayer = null 
    } = ctx;
    
    // Update overlord targets if available (only update if changed to avoid unnecessary updates)
    if (playerPos && typeof playerPos.x === 'number' && typeof playerPos.y === 'number') {
      if (!overlordPlayer || overlordPlayer.x !== playerPos.x || overlordPlayer.y !== playerPos.y) {
        overlordPlayer = playerPos;
      }
    }
    if (stashPos && typeof stashPos.x === 'number' && typeof stashPos.y === 'number') {
      if (!overlordStash || overlordStash.x !== stashPos.x || overlordStash.y !== stashPos.y) {
        overlordStash = stashPos;
      }
    }
    
    // ============================================================================
    // MAIN UPDATE LOOP
    // ============================================================================
    
    for (let i = 0; i < zombies.length; i++) {
      const zombie = zombies[i];
      const eid = zombie.eid;
      
      // Get zombie state
      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      const zombieClass = ZombieClass.get(eid);
      const speed = ZombieSpeed.get(eid);
      const health = ZombieHealth.get(eid);
      
      if (typeof x !== 'number' || typeof y !== 'number' || health <= 0) continue;
      
      // ============================================================================
      // STEP 1: DETERMINE TARGET
      // ============================================================================
      
      let targetX = x;
      let targetY = y;
      
      if (zombieClass === 'player' && playerPos && typeof playerPos.x === 'number' && typeof playerPos.y === 'number') {
        targetX = playerPos.x;
        targetY = playerPos.y;
      } else if (zombieClass === 'stash' && stashPos && typeof stashPos.x === 'number' && typeof stashPos.y === 'number') {
        targetX = stashPos.x;
        targetY = stashPos.y;
      }
      
      ZombieTargetX.set(eid, targetX);
      ZombieTargetY.set(eid, targetY);
      
      // ============================================================================
      // STEP 2: CALCULATE BASE MOVEMENT VECTOR
      // ============================================================================
      
      const dx = targetX - x;
      const dy = targetY - y;
      const dist = Math.hypot(dx, dy);
      
      if (dist < 1) continue; // At target
      
      // Normalized direction
      const dirX = dx / dist;
      const dirY = dy / dist;
      
      // Base velocity
      let velX = dirX * speed;
      let velY = dirY * speed;
      
      // ============================================================================
      // STEP 3: APPLY SLOW TRAPS
      // ============================================================================
      
      let slowFactor = 1.0;
      if (getSlowTraps) {
        const traps = getSlowTraps();
        for (const trap of traps) {
          const trapX = trap.x ?? PositionX.get(trap.eid);
          const trapY = trap.y ?? PositionY.get(trap.eid);
          if (typeof trapX === 'number' && typeof trapY === 'number') {
            const trapRadius = trap.r ?? ColliderCoreR.get(trap.eid) ?? 32;
            const distToTrap = Math.hypot(x - trapX, y - trapY);
            if (distToTrap <= trapRadius) {
              slowFactor = 0.6; // 40% slow
              ZombieSlowed.set(eid, now + 500); // Set slow effect
              break;
            }
          }
        }
      }
      
      velX *= slowFactor;
      velY *= slowFactor;
      
      // ============================================================================
      // STEP 4: AI ADJUSTMENTS (V2 UNIFIED SYSTEM)
      // ============================================================================
      
      // Individual AI (threat detection, dodging, self-preservation)
      const aiAdjust = zombieAI?.calculateAIAdjustment?.(eid, x, y, targetX, targetY, velX, velY) || { adjustX: 0, adjustY: 0 };
      
      // Swarm AI (formation, cohesion, separation)
      const swarmAdjust = swarmAI?.calculateSwarmAdjustment?.(eid, x, y, velX, velY) || { x: 0, y: 0 };
      
      // Overlord AI (strategic commands for stash-class only)
      let overlordAdjust = { adjustX: 0, adjustY: 0 };
      if (zombieClass === 'stash' && overlord?.getUnifiedAdjustment) {
        const result = overlord.getUnifiedAdjustment(
          eid, x, y, targetX, targetY, velX, velY, zombieAI, swarmAI
        );
        overlordAdjust = result || { adjustX: 0, adjustY: 0 };
      }
      
      // Combine AI adjustments (Overlord has priority for stash-class)
      const hasOverlordCommand = zombieClass === 'stash' && 
        (Math.abs(overlordAdjust.adjustX || 0) + Math.abs(overlordAdjust.adjustY || 0) > 0.1);
      
      if (hasOverlordCommand) {
        // Overlord is giving commands - use those
        velX += overlordAdjust.adjustX || 0;
        velY += overlordAdjust.adjustY || 0;
      } else {
        // Use individual + swarm AI
        velX += (aiAdjust.adjustX || 0) + (swarmAdjust.x || 0);
        velY += (aiAdjust.adjustY || 0) + (swarmAdjust.y || 0);
      }
      
      // Store velocity
      ZombieVelocityX.set(eid, velX);
      ZombieVelocityY.set(eid, velY);
      
      // ============================================================================
      // STEP 5: APPLY VELOCITY TO POSITION
      // ============================================================================
      
      const newX = x + velX * dt;
      const newY = y + velY * dt;
      
      PositionX.set(eid, newX);
      PositionY.set(eid, newY);
      
      // Update collision system
      if (upsertCollider) {
        upsertCollider(eid);
      }
      
      // Store previous position for next frame
      ZombiePrevX.set(eid, x);
      ZombiePrevY.set(eid, y);
    }
    
    // ============================================================================
    // STEP 6: ZOMBIE-TO-ZOMBIE SEPARATION (After all movement)
    // ============================================================================
    
    applyZombieSeparation(dt);
  }
  
  /**
   * Apply separation forces between zombies to prevent overlap
   * @param {number} dt - Delta time
   */
  function applyZombieSeparation(dt) {
    for (let iter = 0; iter < ZOMBIE_SEPARATION_ITERATIONS; iter++) {
      for (let i = 0; i < zombies.length; i++) {
        const z1 = zombies[i];
        const eid1 = z1.eid;
        const x1 = PositionX.get(eid1);
        const y1 = PositionY.get(eid1);
        
        if (typeof x1 !== 'number' || typeof y1 !== 'number') continue;
        
        let pushX = 0;
        let pushY = 0;
        let nearbyCount = 0;
        
        // Check against other zombies
        for (let j = 0; j < zombies.length; j++) {
          if (i === j) continue;
          
          const z2 = zombies[j];
          const eid2 = z2.eid;
          const x2 = PositionX.get(eid2);
          const y2 = PositionY.get(eid2);
          
          if (typeof x2 !== 'number' || typeof y2 !== 'number') continue;
          
          const dx = x1 - x2;
          const dy = y1 - y2;
          const dist = Math.hypot(dx, dy) || 0.0001;
          
          // If too close, push apart
          if (dist < ZOMBIE_MIN_SEPARATION) {
            const overlap = ZOMBIE_MIN_SEPARATION - dist;
            const ux = dx / dist;
            const uy = dy / dist;
            
            pushX += ux * overlap * ZOMBIE_SEPARATION_STRENGTH;
            pushY += uy * overlap * ZOMBIE_SEPARATION_STRENGTH;
            nearbyCount++;
          }
        }
        
        // Apply push
        if (nearbyCount > 0) {
          const newX = x1 + pushX;
          const newY = y1 + pushY;
          
          PositionX.set(eid1, newX);
          PositionY.set(eid1, newY);
          
          // Apply crowd slowdown
          if (nearbyCount >= 3) {
            const velX = ZombieVelocityX.get(eid1) || 0;
            const velY = ZombieVelocityY.get(eid1) || 0;
            ZombieVelocityX.set(eid1, velX * ZOMBIE_CROWD_SLOWDOWN);
            ZombieVelocityY.set(eid1, velY * ZOMBIE_CROWD_SLOWDOWN);
          }
          
          // Update collision
          if (upsertCollider) {
            upsertCollider(eid1);
          }
        }
      }
    }
  }
  
  /**
   * Render all zombies - visual updates, rotation, health bars
   * @param {Object} camera - Camera offset { worldX, worldY }
   */
  function renderZombies(camera = { worldX: 0, worldY: 0 }) {
    const { worldX = 0, worldY = 0 } = camera;
    
    if (zombies.length === 0) return; // Early exit if no zombies
    
    let renderedCount = 0;
    
    for (let i = 0; i < zombies.length; i++) {
      const zombie = zombies[i];
      const eid = zombie.eid;
      const el = SpriteEl.get(eid);
      
      if (!el) {
        console.warn(`[ZombieV2] Zombie ${eid} has no DOM element!`);
        continue;
      }
      
      // Get position
      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      
      if (typeof x !== 'number' || typeof y !== 'number') {
        console.warn(`[ZombieV2] Zombie ${eid} has invalid position: (${x}, ${y})`);
        continue;
      }
      
      // Position at world coordinates (entitiesEl parent handles camera offset)
      // Center zombie by subtracting half its size
      const worldPosX = x - ZOMBIE_SIZE / 2;
      const worldPosY = y - ZOMBIE_SIZE / 2;
      
      renderedCount++;
      
      // Update position with GPU-accelerated transform
      el.style.transform = `translate(${Math.round(worldPosX * 10) / 10}px, ${Math.round(worldPosY * 10) / 10}px)`;
      
      // ============================================================================
      // UPDATE ROTATION
      // ============================================================================
      
      const targetX = ZombieTargetX.get(eid);
      const targetY = ZombieTargetY.get(eid);
      
      if (typeof targetX === 'number' && typeof targetY === 'number') {
        const dx = targetX - x;
        const dy = targetY - y;
        const angleRad = Math.atan2(dy, dx);
        const angleDeg = (angleRad * 180 / Math.PI) + ZOMBIE_ANGLE_OFFSET_DEG;
        
        // Rotate weapon
        const handsLayer = ZombieWeaponEl.get(eid);
        if (handsLayer) {
          const isAttacking = ZombieAttacking.get(eid) || false;
          const attackProgress = ZombieAttackProgress.get(eid) || 0;
          
          // Calculate weapon orbit position
          let orbitRadius = ZOMBIE_HANDS_ORBIT;
          if (isAttacking) {
            // Extend weapon during attack
            orbitRadius += ZOMBIE_ATTACK_ORBIT_EXTENSION * attackProgress;
          }
          
          const orbitX = Math.cos(angleRad) * orbitRadius;
          const orbitY = Math.sin(angleRad) * orbitRadius;
          
          const leftPos = Math.round((ZOMBIE_SIZE / 2 + orbitX) * 10) / 10;
          const topPos = Math.round((ZOMBIE_SIZE / 2 + orbitY) * 10) / 10;
          handsLayer.style.left = `${leftPos}px`;
          handsLayer.style.top = `${topPos}px`;
          
          // Rotate weapon sprite
          const handsSprite = handsLayer.querySelector('.zombie-held-sprite');
          if (handsSprite) {
            handsSprite.style.transform = `rotate(${Math.round(angleDeg * 10) / 10}deg)`;
          }
        }
      }
      
      // ============================================================================
      // UPDATE HEALTH BAR
      // ============================================================================
      
      updateZombieHealthBar(eid);
    }
    
    // Debug log occasionally with first zombie world position
    if (Math.random() < 0.01 && zombies.length > 0) {
      const firstZombie = zombies[0];
      const fx = PositionX.get(firstZombie.eid);
      const fy = PositionY.get(firstZombie.eid);
      console.log(`[ZombieV2] Rendered ${renderedCount}/${zombies.length} zombies, camera=(${Math.floor(worldX)}, ${Math.floor(worldY)}), first zombie world=(${Math.floor(fx)}, ${Math.floor(fy)})`);
    }
  }
  
  /**
   * Update zombie hands rotation (legacy support)
   * @param {number} eid - Entity ID
   * @param {number} angleRad - Angle in radians
   * @param {number} attackProgress - Attack animation progress (0-1)
   */
  function updateZombieHands(eid, angleRad, attackProgress = 0) {
    const handsLayer = ZombieWeaponEl.get(eid);
    if (!handsLayer) return;
    
    // Calculate orbit position with attack extension
    let orbitRadius = ZOMBIE_HANDS_ORBIT;
    if (attackProgress > 0) {
      orbitRadius += ZOMBIE_ATTACK_ORBIT_EXTENSION * attackProgress;
    }
    
    const orbitX = Math.cos(angleRad) * orbitRadius;
    const orbitY = Math.sin(angleRad) * orbitRadius;
    
    const leftPos = Math.round((ZOMBIE_SIZE / 2 + orbitX) * 10) / 10;
    const topPos = Math.round((ZOMBIE_SIZE / 2 + orbitY) * 10) / 10;
    handsLayer.style.left = `${leftPos}px`;
    handsLayer.style.top = `${topPos}px`;
    
    // Rotate weapon sprite
    const handsSprite = handsLayer.querySelector('.zombie-held-sprite');
    if (handsSprite) {
      const angleDeg = (angleRad * 180 / Math.PI) + ZOMBIE_ANGLE_OFFSET_DEG;
      handsSprite.style.transform = `rotate(${Math.round(angleDeg * 10) / 10}deg)`;
    }
  }
  
  /**
   * Remove zombie and clean up all resources
   * @param {number} eid - Entity ID to remove
   */
  function removeZombie(eid) {
    if (!eid) return;
    
    debug(`[ZombieV2] Removing zombie ${eid}`);
    
    // Find in tracking array
    const idx = zombies.findIndex(z => z.eid === eid);
    if (idx === -1) {
      warn(`[ZombieV2] Zombie ${eid} not found in tracking array`);
      return;
    }
    
    const zombie = zombies[idx];
    
    // ============================================================================
    // STEP 1: REMOVE FROM DOM
    // ============================================================================
    
    if (zombie.el && zombie.el.parentElement) {
      zombie.el.parentElement.removeChild(zombie.el);
    }
    
    // ============================================================================
    // STEP 2: CLEAN UP ECS COMPONENTS
    // ============================================================================
    
    // Clear ALL zombie data from Maps (using our helper)
    clearAllZombieData(eid);
    
    // Remove core ECS components
    if (Has.Position && Has.Position.has(eid)) {
      Has.Position.delete(eid);
      PositionX.delete(eid);
      PositionY.delete(eid);
    }
    
    if (Has.Type && Has.Type.has(eid)) {
      Has.Type.delete(eid);
      TypeKind.delete(eid);
    }
    
    if (Has.Sprite && Has.Sprite.has(eid)) {
      Has.Sprite.delete(eid);
      SpriteEl.delete(eid);
      SpriteType.delete(eid);
    }
    
    if (Has.Collider && Has.Collider.has(eid)) {
      Has.Collider.delete(eid);
      ColliderCoreR.delete(eid);
    }
    
    // ============================================================================
    // STEP 3: REMOVE FROM COLLISION SYSTEM
    // ============================================================================
    
    if (removeCollider) {
      removeCollider(eid);
    }
    
    // ============================================================================
    // STEP 4: NOTIFY AI SYSTEMS
    // ============================================================================
    
    if (overlord && zombie.zombieClass === 'stash') {
      overlord.onZombieDeath && overlord.onZombieDeath(eid);
    }
    
    if (swarmAI) {
      swarmAI.onZombieRemoved && swarmAI.onZombieRemoved(eid);
    }
    
    // ============================================================================
    // STEP 5: REMOVE FROM TRACKING ARRAY
    // ============================================================================
    
    zombies.splice(idx, 1);
    
    // Invalidate ECS caches
    if (typeof invalidateECSCaches === 'function') {
      invalidateECSCaches();
    }
    
    debug(`[ZombieV2] ✅ Zombie ${eid} removed and cleaned up`);
  }
  
  /**
   * Update zombie health bar visual
   * @param {number} eid - Entity ID
   */
  function updateZombieHealthBar(eid) {
    const el = SpriteEl.get(eid);
    if (!el) return;
    
    const health = ZombieHealth.get(eid);
    const maxHealth = ZombieMaxHealth.get(eid);
    if (typeof health !== 'number' || typeof maxHealth !== 'number') return;
    
    const healthFill = el.querySelector('.zombie-healthbar-fill');
    if (!healthFill) return;
    
    const healthPercent = Math.max(0, Math.min(1, health / maxHealth));
    healthFill.style.width = `${healthPercent * 100}%`;
    
    // Color based on health
    if (healthPercent > 0.6) {
      healthFill.style.background = '#4ade80'; // Green
    } else if (healthPercent > 0.3) {
      healthFill.style.background = '#fbbf24'; // Yellow
    } else {
      healthFill.style.background = '#ef4444'; // Red
    }
  }
  
  /**
   * Get all zombies
   * @returns {Array} Zombie tracking array
   */
  function getZombies() {
    return zombies;
  }
  
  /**
   * Clear all zombies from the game
   */
  function clearAllZombies() {
    debug(`[ZombieV2] Clearing all ${zombies.length} zombies`);
    
    // Remove in reverse order to avoid index issues
    for (let i = zombies.length - 1; i >= 0; i--) {
      const zombie = zombies[i];
      if (zombie && zombie.eid) {
        removeZombie(zombie.eid);
      }
    }
    
    // Double-check array is empty
    zombies.length = 0;
    
    debug('[ZombieV2] ✅ All zombies cleared');
  }
  
  /**
   * Kill all player-targeting zombies
   */
  function killPlayerTargetingZombies() {
    debug('[ZombieV2] Killing all player-targeting zombies');
    
    let killedCount = 0;
    
    // Find and remove player-class zombies
    for (let i = zombies.length - 1; i >= 0; i--) {
      const zombie = zombies[i];
      const zombieClass = ZombieClass.get(zombie.eid);
      
      if (zombieClass === 'player') {
        removeZombie(zombie.eid);
        killedCount++;
      }
    }
    
    debug(`[ZombieV2] ✅ Killed ${killedCount} player-targeting zombies`);
  }
  
  function setPlayer(player) {
    overlordPlayer = player;
  }
  
  function setGoldStash(stash) {
    overlordStash = stash;
  }
  
  // ============================================================================
  // PUBLIC API
  // ============================================================================
  
  return {
    spawnZombie,
    updateZombies,
    renderZombies,
    removeZombie,
    updateZombieHealthBar,
    getZombies,
    clearAllZombies,
    killPlayerTargetingZombies,
    setPlayer,
    setGoldStash,
    // V2 API additions
    getSwarmAI: () => swarmAI,
    getOverlord: () => overlord,
    getZombieAI: () => zombieAI,
  };
}
