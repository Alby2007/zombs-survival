/**
 * Door Building Definition
 * Allows entry/exit from base
 */

export const doorConfig = {
  // Building metadata
  id: 'door',
  name: 'Door',
  tier: 1,
  
  // Visual assets
  assets: {
    base: 'assets/entity/Door/Base/Tier 1/door-t1-base.svg',
    inventoryIcon: 'assets/ui/inventory/entities-door.svg',
  },
  
  // Building properties
  footprint: {
    tilesW: 1,
    tilesH: 1,
  },
  
  // Resource costs
  costs: {
    wood: 10,
    stone: 10,
  },
  
  // Building stats
  stats: {
    maxHealth: 150,
  },
  
  // Special properties
  special: {
    isPassable: true, // Player can walk through
  },
  
  // UI/Tooltip info
  tooltip: {
    title: 'Door',
    subtitle: 'tier I Building',
    description: 'allows you to enter and exit your base',
  },
};
