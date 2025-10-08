/**
 * Wall Building Definition
 * Defensive structure
 */

export const wallConfig = {
  // Building metadata
  id: 'wall',
  name: 'Wall',
  tier: 1,
  
  // Visual assets
  assets: {
    base: 'assets/entity/wall/Base/wall-t1-base.svg',
    inventoryIcon: 'assets/ui/inventory/entities-wall.svg',
    scale: 1.65, // Wall art over-zoom factor to counter internal padding
  },
  
  // Building properties
  footprint: {
    tilesW: 1,
    tilesH: 1,
  },
  
  // Resource costs
  costs: {
    wood: 2,
  },
  
  // Building stats
  stats: {
    maxHealth: 150,
  },
  
  // Special properties
  special: {
    fastPlace: true, // Hold LMB to place multiple walls quickly
  },
  
  // UI/Tooltip info
  tooltip: {
    title: 'Wall',
    subtitle: 'tier I Building',
    description: 'Defensive structure with 150 HP. Hold LMB to place multiple walls quickly.',
  },
};
