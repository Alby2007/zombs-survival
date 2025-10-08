/**
 * Harvester Building Definition
 * Resource collection building
 */

export const harvesterConfig = {
  // Building metadata
  id: 'harvester',
  name: 'Harvester',
  tier: 1,
  
  // Visual assets
  assets: {
    base: 'EXAMPLE CODE/use me/entities-harvester.svg',
    inventoryIcon: 'assets/ui/inventory/entities-harvester.svg',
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
  
  // Economy properties
  economy: {
    type: 'collector',
    radius: 200, // Collection radius
  },
  
  // UI/Tooltip info
  tooltip: {
    title: 'Harvester',
    subtitle: 'tier I Building',
    description: 'Collects resources automatically',
  },
};
