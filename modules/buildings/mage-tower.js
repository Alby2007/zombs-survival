/**
 * Mage Tower Building Definition
 * Spread shot projectile tower
 */

export const mageTowerConfig = {
  // Building metadata
  id: 'mage',
  name: 'Mage Tower',
  tier: 1,
  
  // Visual assets
  assets: {
    base: 'assets/entity/mage tower/Base/Tier 1/mage-tower-t1-base.svg',
    head: 'assets/entity/mage tower/Head/Tier 1/mage-tower-t1-head.svg',
    projectile: 'assets/entity/mage tower/Projectile/mage-tower-projectile.svg',
    inventoryIcon: 'assets/ui/inventory/entities-mage-tower.svg',
  },
  
  // Building properties
  footprint: {
    tilesW: 2,
    tilesH: 2,
  },
  
  // Resource costs
  costs: {
    wood: 30,
    stone: 30,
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
    damage: 10, // Per projectile
    range: 400, // Longer range
    
    // Projectile properties
    projectile: {
      speed: 450, // Fast projectiles
      lifetime: 2000, // 2 seconds max
      size: 20,
      pierce: 0,
      rotationOffset: 90,
      
      // Spread shot configuration
      spread: true, // Fires 3 projectiles in a spread
      spreadAngle: 25, // Degrees between projectiles (center, +25, -25)
    },
  },
  
  // UI/Tooltip info
  tooltip: {
    title: 'Mage Tower',
    subtitle: 'tier I Building',
    description: 'Multiple projectile, short range, fast firing tower.',
  },
};
