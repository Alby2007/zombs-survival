/**
 * Melee Tower Building Definition
 * Close-range directional melee attack tower
 */

export const meleeTowerConfig = {
  // Building metadata
  id: 'melee',
  name: 'Melee Tower',
  tier: 1,
  
  // Visual assets
  assets: {
    base: 'assets/entity/Melee tower/Base/Tier 1/melee-tower-t1-base.svg',
    head: 'assets/entity/Melee tower/Head/Tier 1/melee-tower-t1-head.svg',
    middle: 'assets/entity/Melee tower/Middle/Tier 1/melee-tower-t1-middle.svg',
    inventoryIcon: 'assets/ui/inventory/entities-melee-tower.svg',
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
    type: 'melee',
    fireRate: 0.75, // 0.75 attacks per second
    cooldown: 1333, // ~1.33 seconds between attacks
    damage: 80, // High damage per hit
    range: 80, // 1 tile attack range (80px)
    targetingRange: 160, // 2 tiles for targeting/rotation (160px)
    
    // Melee-specific properties
    melee: {
      coneAngle: 90, // 90 degree cone in front of tower
      pushDuration: 200, // Duration of push animation in ms
      pushDistance: 0.3, // How far to push (as fraction of tower size)
    },
  },
  
  // UI/Tooltip info
  tooltip: {
    title: 'Melee Tower',
    subtitle: 'tier I Building',
    description: 'High Damage, single target, close-range directional tower',
  },
};
