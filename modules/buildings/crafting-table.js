/**
 * Crafting Table Building Definition
 * Allows crafting advanced items
 */

export const craftingTableConfig = {
  // Building metadata
  id: 'crafting',
  name: 'Crafting Table',
  tier: 1,
  
  // Visual assets
  assets: {
    base: 'assets/ui/inventory/entities-crafting-table.svg',
    inventoryIcon: 'assets/ui/inventory/entities-crafting-table.svg',
  },
  
  // Building properties
  footprint: {
    tilesW: 1,
    tilesH: 1,
  },
  
  // Resource costs
  costs: {
    wood: 20,
    stone: 10,
  },
  
  // Building stats
  stats: {
    maxHealth: 150,
  },
  
  // Special properties
  special: {
    enablesCrafting: true,
  },
  
  // UI/Tooltip info
  tooltip: {
    title: 'Crafting Table',
    subtitle: 'tier I Building',
    description: 'An area to craft advanced items!',
  },
};
