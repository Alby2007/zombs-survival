/**
 * Arrow Tower Building Definition
 * Fast firing single-target tower
 */

export const arrowTowerConfig = {
  // Building metadata
  id: 'arrow',
  name: 'Arrow Tower',
  tier: 1,
  
  // Visual assets
  assets: {
    base: 'assets/entity/arrow tower/Base/Tier 1/arrow-tower-t1-base.svg',
    head: 'assets/entity/arrow tower/Head/Tier 1/arrow-tower-t1-head.svg',
    projectile: 'assets/entity/arrow tower/Projectile/arrow-tower-projectile.svg',
    inventoryIcon: 'assets/ui/inventory/entities-arrow-tower.svg',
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
    fireRate: 4.0, // shots per second
    cooldown: 250, // milliseconds between shots (1000 / 4)
    damage: 20,
    range: 300, // Attack range in pixels
    
    // Projectile properties
    projectile: {
      speed: 400, // pixels per second
      lifetime: 3000, // 3 seconds max
      size: 38,
      pierce: 0, // No pierce
      rotationOffset: 90, // Arrow SVG faces up by default, rotate to point right
    },
  },
  
  // UI/Tooltip info
  tooltip: {
    title: 'Arrow Tower',
    subtitle: 'tier I Building',
    description: 'Single target, fast firing tower',
  },
};
