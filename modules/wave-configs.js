/**
 * Wave Configuration System
 * Defines zombie composition for each wave based on WAVE_SYSTEM_DESIGN.md
 * All zombies target the gold stash
 * Stats modified: Health ×2, Speed ×2, Damage ×1.25
 */

// Wave compositions from design document (all counts doubled)
// Format: { tier, count, color }
export const WAVE_CONFIGS = {
  1: [
    { tier: 1, count: 10, color: 'green' },
  ],
  2: [
    { tier: 1, count: 16, color: 'green' },
  ],
  3: [
    { tier: 1, count: 20, color: 'green' },
    { tier: 2, count: 4, color: 'green' },
  ],
  4: [
    { tier: 2, count: 16, color: 'green' },
    { tier: 1, count: 8, color: 'green' },
  ],
  5: [
    { tier: 2, count: 30, color: 'green' },
  ],
  6: [
    { tier: 2, count: 24, color: 'green' },
    { tier: 3, count: 8, color: 'green' },
  ],
  7: [
    { tier: 3, count: 20, color: 'green' },
    { tier: 2, count: 16, color: 'green' },
  ],
  8: [
    { tier: 3, count: 30, color: 'green' },
    { tier: 2, count: 10, color: 'green' },
  ],
  9: [
    { tier: 3, count: 36, color: 'green' },
    { tier: 2, count: 8, color: 'green' },
  ],
  // Boss wave (10) = double wave 9
  10: [
    { tier: 3, count: 72, color: 'green' },
    { tier: 2, count: 16, color: 'green' },
  ],
  
  // Mid waves (11-20) - Blue Introduction (doubled)
  11: [
    { tier: 3, count: 30, color: 'green' },
    { tier: 1, count: 10, color: 'blue' },
  ],
  12: [
    { tier: 3, count: 24, color: 'green' },
    { tier: 1, count: 16, color: 'blue' },
  ],
  13: [
    { tier: 3, count: 20, color: 'green' },
    { tier: 2, count: 20, color: 'blue' },
  ],
  14: [
    { tier: 2, count: 16, color: 'blue' },
    { tier: 1, count: 24, color: 'blue' },
  ],
  15: [
    { tier: 2, count: 30, color: 'blue' },
    { tier: 3, count: 10, color: 'blue' },
  ],
  16: [
    { tier: 3, count: 24, color: 'blue' },
    { tier: 2, count: 16, color: 'blue' },
  ],
  17: [
    { tier: 3, count: 30, color: 'blue' },
    { tier: 3, count: 10, color: 'green' },
  ],
  18: [
    { tier: 3, count: 20, color: 'blue' },
    { tier: 2, count: 20, color: 'blue' },
  ],
  19: [
    { tier: 3, count: 36, color: 'blue' },
    { tier: 2, count: 8, color: 'blue' },
  ],
  // Boss wave (20) = double wave 19
  20: [
    { tier: 3, count: 72, color: 'blue' },
    { tier: 2, count: 16, color: 'blue' },
  ],
  
  // Advanced waves (21-30) - Red Zombies (doubled)
  21: [
    { tier: 3, count: 30, color: 'blue' },
    { tier: 1, count: 16, color: 'red' },
  ],
  22: [
    { tier: 3, count: 24, color: 'blue' },
    { tier: 1, count: 20, color: 'red' },
  ],
  23: [
    { tier: 2, count: 20, color: 'red' },
    { tier: 3, count: 24, color: 'blue' },
  ],
  24: [
    { tier: 2, count: 30, color: 'red' },
    { tier: 1, count: 16, color: 'red' },
  ],
  25: [
    { tier: 2, count: 36, color: 'red' },
    { tier: 3, count: 10, color: 'red' },
  ],
  26: [
    { tier: 3, count: 30, color: 'red' },
    { tier: 2, count: 16, color: 'red' },
  ],
  27: [
    { tier: 3, count: 24, color: 'red' },
    { tier: 3, count: 20, color: 'blue' },
  ],
  28: [
    { tier: 3, count: 40, color: 'red' },
    { tier: 2, count: 10, color: 'red' },
  ],
  29: [
    { tier: 3, count: 36, color: 'red' },
    { tier: 3, count: 16, color: 'blue' },
  ],
  // Boss wave (30) = double wave 29
  30: [
    { tier: 3, count: 72, color: 'red' },
    { tier: 3, count: 32, color: 'blue' },
  ],
};

// Generate configs for higher waves dynamically (all counts doubled)
function generateHigherWaves() {
  // Elite waves (31-40) - Yellow (doubled)
  WAVE_CONFIGS[31] = [{ tier: 3, count: 36, color: 'red' }, { tier: 1, count: 16, color: 'yellow' }];
  WAVE_CONFIGS[32] = [{ tier: 3, count: 30, color: 'red' }, { tier: 1, count: 20, color: 'yellow' }];
  WAVE_CONFIGS[33] = [{ tier: 3, count: 24, color: 'red' }, { tier: 2, count: 24, color: 'yellow' }];
  WAVE_CONFIGS[34] = [{ tier: 2, count: 20, color: 'yellow' }, { tier: 3, count: 30, color: 'red' }];
  WAVE_CONFIGS[35] = [{ tier: 2, count: 36, color: 'yellow' }, { tier: 3, count: 16, color: 'yellow' }];
  WAVE_CONFIGS[36] = [{ tier: 3, count: 30, color: 'yellow' }, { tier: 2, count: 20, color: 'yellow' }];
  WAVE_CONFIGS[37] = [{ tier: 3, count: 40, color: 'yellow' }, { tier: 3, count: 16, color: 'red' }];
  WAVE_CONFIGS[38] = [{ tier: 3, count: 36, color: 'yellow' }, { tier: 2, count: 24, color: 'yellow' }];
  WAVE_CONFIGS[39] = [{ tier: 3, count: 44, color: 'yellow' }, { tier: 3, count: 20, color: 'red' }];
  WAVE_CONFIGS[40] = [{ tier: 3, count: 88, color: 'yellow' }, { tier: 3, count: 40, color: 'red' }]; // Boss

  // Master waves (41-50) - Purple (doubled)
  WAVE_CONFIGS[41] = [{ tier: 3, count: 40, color: 'yellow' }, { tier: 1, count: 20, color: 'purple' }];
  WAVE_CONFIGS[42] = [{ tier: 3, count: 30, color: 'yellow' }, { tier: 1, count: 24, color: 'purple' }];
  WAVE_CONFIGS[43] = [{ tier: 3, count: 24, color: 'yellow' }, { tier: 2, count: 30, color: 'purple' }];
  WAVE_CONFIGS[44] = [{ tier: 2, count: 20, color: 'purple' }, { tier: 3, count: 30, color: 'yellow' }];
  WAVE_CONFIGS[45] = [{ tier: 2, count: 40, color: 'purple' }, { tier: 3, count: 20, color: 'purple' }];
  WAVE_CONFIGS[46] = [{ tier: 3, count: 36, color: 'purple' }, { tier: 2, count: 24, color: 'purple' }];
  WAVE_CONFIGS[47] = [{ tier: 3, count: 44, color: 'purple' }, { tier: 3, count: 20, color: 'yellow' }];
  WAVE_CONFIGS[48] = [{ tier: 3, count: 50, color: 'purple' }, { tier: 2, count: 16, color: 'purple' }];
  WAVE_CONFIGS[49] = [{ tier: 3, count: 56, color: 'purple' }, { tier: 3, count: 16, color: 'yellow' }];
  WAVE_CONFIGS[50] = [{ tier: 3, count: 112, color: 'purple' }, { tier: 3, count: 32, color: 'yellow' }]; // Boss

  // Legendary waves (51-60) - Orange (T1+, no T0) (doubled)
  WAVE_CONFIGS[51] = [{ tier: 3, count: 50, color: 'purple' }, { tier: 1, count: 20, color: 'orange' }];
  WAVE_CONFIGS[52] = [{ tier: 3, count: 44, color: 'purple' }, { tier: 1, count: 24, color: 'orange' }];
  WAVE_CONFIGS[53] = [{ tier: 3, count: 40, color: 'purple' }, { tier: 2, count: 30, color: 'orange' }];
  WAVE_CONFIGS[54] = [{ tier: 2, count: 36, color: 'orange' }, { tier: 3, count: 30, color: 'purple' }];
  WAVE_CONFIGS[55] = [{ tier: 2, count: 44, color: 'orange' }, { tier: 3, count: 20, color: 'orange' }];
  WAVE_CONFIGS[56] = [{ tier: 3, count: 40, color: 'orange' }, { tier: 2, count: 24, color: 'orange' }];
  WAVE_CONFIGS[57] = [{ tier: 3, count: 48, color: 'orange' }, { tier: 3, count: 20, color: 'purple' }];
  WAVE_CONFIGS[58] = [{ tier: 3, count: 52, color: 'orange' }, { tier: 2, count: 16, color: 'orange' }];
  WAVE_CONFIGS[59] = [{ tier: 3, count: 56, color: 'orange' }, { tier: 3, count: 20, color: 'purple' }];
  WAVE_CONFIGS[60] = [{ tier: 3, count: 112, color: 'orange' }, { tier: 3, count: 40, color: 'purple' }]; // Boss
}

generateHigherWaves();

/**
 * Get wave configuration for a given wave number
 * Boss waves (every 10th) use double of wave X-1
 */
export function getWaveConfig(waveNumber) {
  if (WAVE_CONFIGS[waveNumber]) {
    return WAVE_CONFIGS[waveNumber];
  }
  
  // For waves beyond 60, scale up wave 59 (doubled base counts)
  if (waveNumber > 60) {
    const scaleFactor = 1 + ((waveNumber - 60) * 0.1);
    return [
      { tier: 3, count: Math.floor(60 * scaleFactor), color: 'orange' },
      { tier: 3, count: Math.floor(30 * scaleFactor), color: 'purple' },
    ];
  }
  
  return null;
}

/**
 * Calculate zombie stats with modifiers
 * Original from design: Base Class: 100 HP, 50 px/s, 10 damage
 * Modified for stash: Health ×2, Speed ×2, Damage ×1.25
 */
export function getZombieStats(tier) {
  // Base stats for stash-targeting zombies (from design doc)
  const baseHealth = 150; // Stash Class: 150 HP (already higher than player-targeting 100 HP)
  const baseSpeed = 40;   // Stash Class: 40 px/s
  const baseDamage = 15;  // Stash Class: 15 damage
  
  // Tier multipliers from design doc
  const tierMultipliers = {
    1: { health: 1.5, speed: 1.2, damage: 1.3 },
    2: { health: 2.0, speed: 1.4, damage: 1.6 },
    3: { health: 3.0, speed: 1.6, damage: 2.0 },
  };
  
  const mult = tierMultipliers[tier] || tierMultipliers[1];
  
  // Apply tier multipliers, then apply user-requested modifications
  return {
    health: Math.floor(baseHealth * mult.health * 2),      // ×2 multiplier
    speed: Math.floor(baseSpeed * mult.speed * 2),         // ×2 multiplier
    damage: Math.floor(baseDamage * mult.damage * 1.25),   // ×1.25 multiplier
  };
}

/**
 * Get asset paths for zombie color and tier
 */
export function getZombieAssetPaths(color, tier) {
  const basePath = `assets/zombies/${color}`;
  return {
    base: `${basePath}/zombie-${color}-t${tier}-base.svg`,
    weapon: `${basePath}/zombie-${color}-t${tier}-weapon.svg`,
  };
}
