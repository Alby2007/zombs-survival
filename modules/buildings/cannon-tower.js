/**
 * Cannon Tower Building Definition
 * Slow firing, piercing projectile tower
 */

export const cannonTowerConfig = {
  // Building metadata
  id: 'cannon',
  name: 'Cannon Tower',
  tier: 1,
  
  // Visual assets
  assets: {
    base: 'assets/entity/cannon/Base/Tier 1/cannon-tower-t1-base.svg',
    head: 'assets/entity/cannon/Head/Tier 1/cannon-tower-t1-head.svg',
    projectile: 'assets/entity/cannon/Projectile/cannon-tower-projectile.svg',
    inventoryIcon: 'assets/ui/inventory/entities-cannon-tower.svg',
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
    fireRate: 0.5, // shots per second (slower than arrow)
    cooldown: 2000, // 2 seconds between shots
    damage: 20,
    range: 300,
    
    // Projectile properties
    projectile: {
      speed: 300,
      lifetime: 3000,
      size: 16,
      pierce: 1, // Can pierce through 1 enemy (hits 2 total before stopping)
      color: '#333', // Cannon uses colored circle
      rotationOffset: 0,
    },
  },
  
  // UI/Tooltip info
  tooltip: {
    title: 'Cannon Tower',
    subtitle: 'tier I Building',
    description: 'Area of effect damage, slow firing tower',
  },
};
