// Build asset constants and helpers extracted from game.js

export const BUILD_STASH_ASSET = 'assets/ui/inventory/entities-gold-stash.svg';
export const BUILD_STASH_BASE_ASSET = 'EXAMPLE%20CODE/gold-stash-t1-base.svg'; // use example gold-stash base art

// Stash footprint and scale
export const STASH_TILES_W = 2;
export const STASH_TILES_H = 2;
export const STASH_SPRITE_SCALE = 1.0; // natural proportions, no over-zoom

// Gold Mine assets (base + rotating head)
export const BUILD_GOLDMINE_BASE_ASSET = 'EXAMPLE%20CODE/gold%20stash/gold-mine-t1-base.svg';
export const BUILD_GOLDMINE_HEAD_ASSET = 'EXAMPLE%20CODE/gold%20stash/gold-mine-t1-head.svg';

// Mage Tower assets (base + head)
export const BUILD_MAGETOWER_BASE_ASSET = 'EXAMPLE%20CODE/mage%20tower/mage-tower-t1-base.svg';
export const BUILD_MAGETOWER_HEAD_ASSET = 'EXAMPLE%20CODE/mage%20tower/mage-tower-t1-head.svg';

// Bomb Tower assets (base + head)
export const BUILD_BOMBTOWER_BASE_ASSET = 'EXAMPLE%20CODE/bomb%20tower/bomb-tower-t1-base.svg';
export const BUILD_BOMBTOWER_HEAD_ASSET = 'EXAMPLE%20CODE/bomb%20tower/bomb-tower-t1-head.svg';

// Melee Tower assets (base + head + middle)
export const BUILD_MELEETOWER_BASE_ASSET = 'EXAMPLE%20CODE/melee%20tower/melee-tower-t1-base.svg';
export const BUILD_MELEETOWER_HEAD_ASSET = 'EXAMPLE%20CODE/melee%20tower/melee-tower-t1-head.svg';
export const BUILD_MELEETOWER_MIDDLE_ASSET = 'EXAMPLE%20CODE/melee%20tower/melee-tower-t1-middle.svg';

// Arrow Tower assets (base + head + projectile)
export const BUILD_ARROWTOWER_BASE_ASSET = 'EXAMPLE%20CODE/arrow%20tower/arrow-tower-t1-base.svg';
export const BUILD_ARROWTOWER_HEAD_ASSET = 'EXAMPLE%20CODE/arrow%20tower/arrow-tower-t1-head.svg';
export const BUILD_ARROWTOWER_PROJECTILE_ASSET = 'EXAMPLE%20CODE/arrow%20tower/arrow-tower-projectile.svg';

// Cannon Tower assets (base + head)
export const BUILD_CANNONTOWER_BASE_ASSET = 'EXAMPLE%20CODE/cannon/cannon-tower-t1-base.svg';
export const BUILD_CANNONTOWER_HEAD_ASSET = 'EXAMPLE%20CODE/cannon/cannon-tower-t1-head.svg';

// Wall assets and sizing
export const BUILD_WALL_ASSET = 'assets/ui/inventory/entities-wall.svg';
export const BUILD_WALL_BASE_ASSET_PRIMARY = 'EXAMPLE%20CODE/wall/wall-t1-base.svg';
export const BUILD_WALL_BASE_ASSET_FALLBACK = 'EXAMPLE%20CODE/wall/wall-t1-base.svg';
export const BUILD_WALL_FALLBACK_ASSET = BUILD_WALL_ASSET;
export const WALL_TILES_W = 1;
export const WALL_TILES_H = 1;
export const WALL_WOOD_COST = 2;
// Wall art over-zoom factor to counter internal padding
export const WALL_BASE_ASSET_SCALE = 1.65;

// Uniform over-zoom for selected 2x2 builds (to counter internal SVG padding)
export const BUILD_2X2_ASSET_SCALE = 2.6;
// Keep a secondary constant for compatibility; use the same value
export const BUILD_2X2_ASSET_SCALE_STASH_GM = BUILD_2X2_ASSET_SCALE;

// Costs
export const GOLDMINE_WOOD_COST = 5;
export const GOLDMINE_STONE_COST = 5;
export const MAGE_WOOD_COST = 15;
export const MAGE_STONE_COST = 15;

// Centralized build costs map (extend as needed)
export const BUILD_COSTS = {
  wall: { wood: WALL_WOOD_COST },
  goldmine: { wood: GOLDMINE_WOOD_COST, stone: GOLDMINE_STONE_COST },
  mage: { wood: MAGE_WOOD_COST, stone: MAGE_STONE_COST },
  // Other kinds default to free placement for now
};

// Generic build base assets map (prefer EXAMPLE CODE/use me when available)
export const BUILD_BASE_ASSETS = {
  door: { primary: 'EXAMPLE%20CODE/door/door-t1-base.svg', fallback: 'EXAMPLE%20CODE/door/door-t1-base.svg' },
  slowtrap: { primary: 'EXAMPLE%20CODE/slow%20trap/slow-trap-t1-base.svg', fallback: 'EXAMPLE%20CODE/slow%20trap/slow-trap-t1-base.svg' },
  arrow: { primary: 'EXAMPLE%20CODE/use%20me/entities-arrow-tower.svg', fallback: 'assets/ui/inventory/entities-arrow-tower.svg' },
  cannon: { primary: 'EXAMPLE%20CODE/use%20me/entities-cannon-tower.svg', fallback: 'assets/ui/inventory/entities-cannon-tower.svg' },
  melee: { primary: 'EXAMPLE%20CODE/use%20me/entities-melee-tower.svg', fallback: 'assets/ui/inventory/entities-melee-tower.svg' },
  bomb: { primary: 'EXAMPLE%20CODE/use%20me/entities-bomb-tower.svg', fallback: 'assets/ui/inventory/entities-bomb-tower.svg' },
  mage: { primary: 'EXAMPLE%20CODE/use%20me/entities-mage-tower.svg', fallback: 'assets/ui/inventory/entities-mage-tower.svg' },
  goldmine: { primary: 'EXAMPLE%20CODE/use%20me/entities-gold-mine.svg', fallback: 'assets/ui/inventory/entities-gold-mine.svg' },
  harvester: { primary: 'EXAMPLE%20CODE/use%20me/entities-harvester.svg', fallback: 'assets/ui/inventory/entities-harvester.svg' },
  crafting: { primary: 'assets/ui/inventory/entities-crafting-table.svg', fallback: 'assets/ui/inventory/entities-crafting-table.svg' },
};

// Helper to select the correct base asset for a given build kind
export function getBuildAssetsForKind(kind) {
  if (kind === 'wall') {
    return { primary: BUILD_WALL_BASE_ASSET_PRIMARY, fallback: BUILD_WALL_BASE_ASSET_FALLBACK };
  }
  if (kind === 'arrow') {
    return { primary: BUILD_ARROWTOWER_BASE_ASSET, fallback: BUILD_ARROWTOWER_BASE_ASSET };
  }
  if (kind === 'cannon') {
    return { primary: BUILD_CANNONTOWER_BASE_ASSET, fallback: BUILD_CANNONTOWER_BASE_ASSET };
  }
  if (kind === 'bomb') {
    return { primary: BUILD_BOMBTOWER_BASE_ASSET, fallback: BUILD_BOMBTOWER_BASE_ASSET };
  }
  if (kind === 'mage') {
    return { primary: BUILD_MAGETOWER_BASE_ASSET, fallback: BUILD_MAGETOWER_BASE_ASSET };
  }
  if (kind === 'melee') {
    return { primary: BUILD_MELEETOWER_BASE_ASSET, fallback: BUILD_MELEETOWER_BASE_ASSET };
  }
  if (kind === 'goldmine') {
    // Use placed-building base art so the ghost matches the placed sprite composition
    return { primary: BUILD_GOLDMINE_BASE_ASSET, fallback: BUILD_GOLDMINE_BASE_ASSET };
  }
  if (kind === 'stash') {
    return { primary: BUILD_STASH_BASE_ASSET, fallback: BUILD_STASH_ASSET };
  }
  return BUILD_BASE_ASSETS[kind] || null;
}
