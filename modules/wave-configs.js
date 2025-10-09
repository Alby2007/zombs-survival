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
  
  // Mid waves (11-20) - Blue Introduction + T4 appears at wave 15!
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
    { tier: 3, count: 24, color: 'blue' },
  ],
  15: [
    { tier: 3, count: 24, color: 'blue' },
    { tier: 4, count: 8, color: 'green' }, // T4 INTRODUCTION!
  ],
  16: [
    { tier: 4, count: 12, color: 'green' },
    { tier: 3, count: 20, color: 'blue' },
  ],
  17: [
    { tier: 4, count: 16, color: 'green' },
    { tier: 3, count: 16, color: 'blue' },
  ],
  18: [
    { tier: 4, count: 20, color: 'blue' },
    { tier: 3, count: 12, color: 'blue' },
  ],
  19: [
    { tier: 4, count: 24, color: 'blue' },
    { tier: 3, count: 12, color: 'green' },
  ],
  // Boss wave (20) = T4 Boss!
  20: [
    { tier: 4, count: 48, color: 'blue' },
    { tier: 3, count: 24, color: 'blue' },
  ],
  
  // Advanced waves (21-30) - Red Zombies + T5 Introduction
  21: [
    { tier: 4, count: 20, color: 'blue' },
    { tier: 4, count: 12, color: 'red' },
  ],
  22: [
    { tier: 4, count: 24, color: 'red' },
    { tier: 4, count: 10, color: 'blue' },
  ],
  23: [
    { tier: 4, count: 28, color: 'red' },
    { tier: 5, count: 6, color: 'green' }, // T5 INTRODUCTION!
  ],
  24: [
    { tier: 5, count: 10, color: 'green' },
    { tier: 4, count: 20, color: 'red' },
  ],
  25: [
    { tier: 5, count: 14, color: 'green' },
    { tier: 4, count: 16, color: 'red' },
  ],
  26: [
    { tier: 5, count: 18, color: 'blue' },
    { tier: 4, count: 14, color: 'red' },
  ],
  27: [
    { tier: 5, count: 22, color: 'blue' },
    { tier: 5, count: 8, color: 'red' },
  ],
  28: [
    { tier: 5, count: 24, color: 'red' },
    { tier: 4, count: 12, color: 'red' },
  ],
  29: [
    { tier: 5, count: 28, color: 'red' },
    { tier: 5, count: 8, color: 'blue' },
  ],
  // Boss wave (30) = T5 Boss!
  30: [
    { tier: 5, count: 56, color: 'red' },
    { tier: 4, count: 24, color: 'red' },
  ],
};

// Generate configs for higher waves dynamically - T6-T9 with green/blue/red only!
function generateHigherWaves() {
  // Waves (31-40) - T6 Introduction
  WAVE_CONFIGS[31] = [{ tier: 5, count: 24, color: 'red' }, { tier: 6, count: 8, color: 'green' }];
  WAVE_CONFIGS[32] = [{ tier: 6, count: 12, color: 'green' }, { tier: 5, count: 18, color: 'red' }];
  WAVE_CONFIGS[33] = [{ tier: 6, count: 16, color: 'green' }, { tier: 5, count: 14, color: 'red' }];
  WAVE_CONFIGS[34] = [{ tier: 6, count: 18, color: 'blue' }, { tier: 6, count: 8, color: 'green' }];
  WAVE_CONFIGS[35] = [{ tier: 6, count: 20, color: 'blue' }, { tier: 5, count: 10, color: 'red' }];
  WAVE_CONFIGS[36] = [{ tier: 6, count: 22, color: 'blue' }, { tier: 6, count: 6, color: 'red' }];
  WAVE_CONFIGS[37] = [{ tier: 6, count: 24, color: 'red' }, { tier: 7, count: 4, color: 'green' }];
  WAVE_CONFIGS[38] = [{ tier: 7, count: 8, color: 'green' }, { tier: 6, count: 20, color: 'red' }];
  WAVE_CONFIGS[39] = [{ tier: 7, count: 10, color: 'blue' }, { tier: 6, count: 18, color: 'red' }];
  WAVE_CONFIGS[40] = [{ tier: 7, count: 20, color: 'blue' }, { tier: 6, count: 36, color: 'red' }]; // Boss - T6/T7

  // Waves (41-50) - T8 Introduction
  WAVE_CONFIGS[41] = [{ tier: 7, count: 14, color: 'blue' }, { tier: 8, count: 4, color: 'green' }];
  WAVE_CONFIGS[42] = [{ tier: 8, count: 6, color: 'green' }, { tier: 7, count: 12, color: 'blue' }];
  WAVE_CONFIGS[43] = [{ tier: 8, count: 8, color: 'blue' }, { tier: 7, count: 10, color: 'red' }];
  WAVE_CONFIGS[44] = [{ tier: 8, count: 10, color: 'blue' }, { tier: 7, count: 10, color: 'red' }];
  WAVE_CONFIGS[45] = [{ tier: 8, count: 12, color: 'red' }, { tier: 7, count: 8, color: 'red' }];
  WAVE_CONFIGS[46] = [{ tier: 8, count: 14, color: 'red' }, { tier: 8, count: 4, color: 'blue' }];
  WAVE_CONFIGS[47] = [{ tier: 8, count: 16, color: 'red' }, { tier: 9, count: 2, color: 'green' }];
  WAVE_CONFIGS[48] = [{ tier: 9, count: 4, color: 'green' }, { tier: 8, count: 14, color: 'red' }];
  WAVE_CONFIGS[49] = [{ tier: 9, count: 6, color: 'blue' }, { tier: 8, count: 12, color: 'red' }];
  WAVE_CONFIGS[50] = [{ tier: 9, count: 12, color: 'blue' }, { tier: 8, count: 24, color: 'red' }]; // Boss - T8/T9

  // Waves (51-60) - More T9
  WAVE_CONFIGS[51] = [{ tier: 9, count: 8, color: 'blue' }, { tier: 8, count: 10, color: 'red' }];
  WAVE_CONFIGS[52] = [{ tier: 9, count: 10, color: 'blue' }, { tier: 8, count: 10, color: 'red' }];
  WAVE_CONFIGS[53] = [{ tier: 9, count: 12, color: 'red' }, { tier: 8, count: 8, color: 'red' }];
  WAVE_CONFIGS[54] = [{ tier: 9, count: 14, color: 'red' }, { tier: 8, count: 8, color: 'blue' }];
  WAVE_CONFIGS[55] = [{ tier: 9, count: 16, color: 'red' }, { tier: 9, count: 4, color: 'blue' }];
  WAVE_CONFIGS[56] = [{ tier: 9, count: 18, color: 'red' }, { tier: 9, count: 4, color: 'green' }];
  WAVE_CONFIGS[57] = [{ tier: 9, count: 20, color: 'red' }, { tier: 8, count: 6, color: 'red' }];
  WAVE_CONFIGS[58] = [{ tier: 9, count: 22, color: 'red' }, { tier: 9, count: 4, color: 'blue' }];
  WAVE_CONFIGS[59] = [{ tier: 9, count: 24, color: 'red' }, { tier: 9, count: 4, color: 'green' }];
  WAVE_CONFIGS[60] = [{ tier: 9, count: 48, color: 'red' }, { tier: 8, count: 12, color: 'red' }]; // Boss - All T8/T9 red!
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
  
  // For waves beyond 60, scale up with T9 zombies
  if (waveNumber > 60) {
    const scaleFactor = 1 + ((waveNumber - 60) * 0.15);
    return [
      { tier: 9, count: Math.floor(12 * scaleFactor), color: 'red' },
      { tier: 8, count: Math.floor(18 * scaleFactor), color: 'red' },
    ];
  }
  
  return null;
}

/**
 * Calculate zombie stats with modifiers
 * Original from design: Base Class: 100 HP, 50 px/s, 10 damage
 * Modified for stash: Health ×2, Speed ×2, Damage ×1.25
 * NOW SUPPORTS T1-T9!
 */
export function getZombieStats(tier) {
  // Base stats for stash-targeting zombies (from design doc)
  const baseHealth = 150; // Stash Class: 150 HP (already higher than player-targeting 100 HP)
  const baseSpeed = 40;   // Stash Class: 40 px/s
  const baseDamage = 15;  // Stash Class: 15 damage
  
  // Enhanced tier multipliers - progressive scaling
  const tierMultipliers = {
    1: { health: 1.5, speed: 1.2, damage: 1.3 },
    2: { health: 2.0, speed: 1.4, damage: 1.6 },
    3: { health: 3.0, speed: 1.6, damage: 2.0 },
    4: { health: 4.0, speed: 1.8, damage: 2.5 },
    5: { health: 5.5, speed: 2.0, damage: 3.0 },
    6: { health: 7.0, speed: 2.2, damage: 3.6 },
    7: { health: 9.0, speed: 2.4, damage: 4.3 },
    8: { health: 11.5, speed: 2.6, damage: 5.1 },
    9: { health: 14.5, speed: 2.8, damage: 6.0 },
    10: { health: 18.0, speed: 3.0, damage: 7.0 },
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
