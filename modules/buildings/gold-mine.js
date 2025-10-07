/**
 * Gold Mine Building Definition
 * Generates gold over time
 */

export const goldMineConfig = {
  // Building metadata
  id: 'goldmine',
  name: 'Gold Mine',
  tier: 1,
  
  // Visual assets
  assets: {
    base: 'assets/entity/Gold mine/Base/Tier 1/gold-mine-t1-base.svg',
    head: 'assets/entity/Gold mine/Head/Tier 1/gold-mine-t1-head.svg',
    inventoryIcon: 'assets/ui/inventory/entities-gold-mine.svg',
  },
  
  // Building properties
  footprint: {
    tilesW: 2,
    tilesH: 2,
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
  
  // Economy properties
  economy: {
    type: 'generator',
    resource: 'gold',
    rate: 1, // Gold per interval
    interval: 1000, // Generate every 1 second
  },
  
  // UI/Tooltip info
  tooltip: {
    title: 'Gold Mine',
    subtitle: 'tier I Building',
    description: 'Generates gold every second, upgrade to generate more gold!',
  },
};
