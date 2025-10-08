/**
 * Gold Stash Building Definition
 * Base building, stores gold, required to place other buildings
 */

export const goldStashConfig = {
  // Building metadata
  id: 'stash',
  name: 'Gold Stash',
  tier: 1,
  
  // Visual assets
  assets: {
    base: 'assets/entity/gold-stash/Base/Tier 1/gold-stash-t1-base.svg',
    inventoryIcon: 'assets/ui/inventory/entities-gold-stash.svg',
  },
  
  // Building properties
  footprint: {
    tilesW: 2,
    tilesH: 2,
  },
  
  // Resource costs
  costs: {
    wood: 0,
    stone: 0,
    // Free to place (first building)
  },
  
  // Building stats
  stats: {
    maxHealth: 500, // Higher health than other buildings
  },
  
  // Special properties
  special: {
    isBase: true, // Required building
    uniqueLimit: 1, // Can only place one
    mustPlaceFirst: true, // Must be placed before other buildings
  },
  
  // UI/Tooltip info
  tooltip: {
    title: 'Gold Stash',
    subtitle: 'tier I Building',
    description: 'Establishes your base and holds your gold. Protect this!',
  },
};
