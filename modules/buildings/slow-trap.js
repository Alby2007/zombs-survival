/**
 * Slow Trap Building Definition
 * Slows enemies passing through
 */

export const slowTrapConfig = {
  // Building metadata
  id: 'slowtrap',
  name: 'Slow Trap',
  tier: 1,
  
  // Visual assets
  assets: {
    base: 'assets/entity/Slow trap/Base/Tier 1/slow-trap-t1-base.svg',
    inventoryIcon: 'assets/ui/inventory/entities-slow-trap.svg',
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
    slowEffect: true,
    slowAmount: 0.5, // Reduces enemy speed by 50%
  },
  
  // UI/Tooltip info
  tooltip: {
    title: 'Slow Trap',
    subtitle: 'tier I Building',
    description: 'Slows enemies from entering your base',
  },
};
