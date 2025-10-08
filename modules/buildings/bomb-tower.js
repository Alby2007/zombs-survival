/**
 * Bomb Tower Building Definition
 * AOE explosive projectile tower
 */

export const bombTowerConfig = {
  // Building metadata
  id: 'bomb',
  name: 'Bomb Tower',
  tier: 1,
  
  // Visual assets
  assets: {
    base: 'assets/entity/bomb tower/Base/Tier 1/bomb-tower-t1-base.svg',
    head: 'assets/entity/bomb tower/Head/Tier 1/bomb-tower-t1-head.svg',
    projectile: 'assets/entity/bomb tower/Projectile/bomb-tower-projectile.svg',
    inventoryIcon: 'assets/ui/inventory/entities-bomb-tower.svg',
  },
  
  // Building properties
  footprint: {
    tilesW: 2,
    tilesH: 2,
  },
  
  // Resource costs
  costs: {
    wood: 20,
    stone: 20,
  },
  
  // Building stats
  stats: {
    maxHealth: 150,
  },
  
  // Combat configuration
  combat: {
    type: 'projectile',
    fireRate: 1.0, // 1 shot per second
    cooldown: 1000,
    damage: 30, // Direct hit damage
    range: 1000, // Very long range
    
    // AOE properties
    aoe: {
      enabled: true,
      damage: 15, // Splash damage
      radius: 80, // Explosion radius in pixels
    },
    
    // Projectile properties
    projectile: {
      speed: 350, // Slower than arrows
      lifetime: 4000, // 4 seconds max
      size: 24,
      pierce: 0,
      rotationOffset: 90,
    },
  },
  
  // UI/Tooltip info
  tooltip: {
    title: 'Bomb Tower',
    subtitle: 'tier I Building',
    description: 'Large area of affect damage, veryslow firing tower',
  },
};
