// Build asset constants and helpers extracted from game.js

export const BUILD_STASH_ASSET = 'assets/ui/inventory/entities-gold-stash.svg';
export const BUILD_STASH_BASE_ASSET = 'assets/entity/gold-stash/Base/Tier 1/gold-stash-t1-base.svg'; // use actual gold-stash base art

// Stash footprint and scale
export const STASH_TILES_W = 2;
export const STASH_TILES_H = 2;
export const STASH_SPRITE_SCALE = 1.0; // natural proportions, no over-zoom

// Gold Mine assets (base + rotating head)
export const BUILD_GOLDMINE_BASE_ASSET = 'assets/entity/Gold mine/Base/Tier 1/gold-mine-t1-base.svg';
export const BUILD_GOLDMINE_HEAD_ASSET = 'assets/entity/Gold mine/Head/Tier 1/gold-mine-t1-head.svg';

// Mage Tower assets (base + head + projectile)
export const BUILD_MAGETOWER_BASE_ASSET = 'assets/entity/mage tower/Base/Tier 1/mage-tower-t1-base.svg';
export const BUILD_MAGETOWER_HEAD_ASSET = 'assets/entity/mage tower/Head/Tier 1/mage-tower-t1-head.svg';
export const BUILD_MAGETOWER_PROJECTILE_ASSET = 'assets/entity/mage tower/Projectile/mage-tower-projectile.svg';

// Bomb Tower assets (base + head + projectile)
export const BUILD_BOMBTOWER_BASE_ASSET = 'assets/entity/bomb tower/Base/Tier 1/bomb-tower-t1-base.svg';
export const BUILD_BOMBTOWER_HEAD_ASSET = 'assets/entity/bomb tower/Head/Tier 1/bomb-tower-t1-head.svg';
export const BUILD_BOMBTOWER_PROJECTILE_ASSET = 'assets/entity/bomb tower/Projectile/bomb-tower-projectile.svg';

// Melee Tower assets (base + head + middle)
export const BUILD_MELEETOWER_BASE_ASSET = 'assets/entity/Melee tower/Base/Tier 1/melee-tower-t1-base.svg';
export const BUILD_MELEETOWER_HEAD_ASSET = 'assets/entity/Melee tower/Head/Tier 1/melee-tower-t1-head.svg';
export const BUILD_MELEETOWER_MIDDLE_ASSET = 'assets/entity/Melee tower/Middle/Tier 1/melee-tower-t1-middle.svg';

// Arrow Tower assets (base + head + projectile)
export const BUILD_ARROWTOWER_BASE_ASSET = 'assets/entity/arrow tower/Base/Tier 1/arrow-tower-t1-base.svg';
export const BUILD_ARROWTOWER_HEAD_ASSET = 'assets/entity/arrow tower/Head/Tier 1/arrow-tower-t1-head.svg';
export const BUILD_ARROWTOWER_PROJECTILE_ASSET = 'assets/entity/arrow tower/Projectile/arrow-tower-projectile.svg';

// Cannon Tower assets (base + head + projectile)
export const BUILD_CANNONTOWER_BASE_ASSET = 'assets/entity/cannon/Base/Tier 1/cannon-tower-t1-base.svg';
export const BUILD_CANNONTOWER_HEAD_ASSET = 'assets/entity/cannon/Head/Tier 1/cannon-tower-t1-head.svg';
export const BUILD_CANNONTOWER_PROJECTILE_ASSET = 'assets/entity/cannon/Projectile/cannon-tower-projectile.svg';

// Wall assets and sizing
export const BUILD_WALL_ASSET = 'assets/ui/inventory/entities-wall.svg';
export const BUILD_WALL_BASE_ASSET_PRIMARY = 'assets/entity/wall/Base/wall-t1-base.svg';
export const BUILD_WALL_BASE_ASSET_FALLBACK = 'assets/entity/wall/Base/wall-t1-base.svg';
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

// Costs (doubled base costs except wall)
export const GOLDMINE_WOOD_COST = 10;
export const GOLDMINE_STONE_COST = 10;
export const MAGE_WOOD_COST = 30;
export const MAGE_STONE_COST = 30;

// Nature node assets
export const BUILD_TREE_ASSET = 'assets/map/nature/entities-tree.svg';
export const BUILD_STONE_ASSET = 'assets/map/nature/entities-stone.svg';

// Centralized build costs map (extend as needed)
export const BUILD_COSTS = {
  wall: { wood: WALL_WOOD_COST }, // Not doubled
  goldmine: { wood: GOLDMINE_WOOD_COST, stone: GOLDMINE_STONE_COST },
  mage: { wood: 15, stone: 15 },
  arrow: { wood: 10, stone: 10 },
  cannon: { wood: 15, stone: 15 },
  melee: { wood: 10, stone: 10 },
  bomb: { wood: 10, stone: 10 },
  harvester: { wood: 20, stone: 20 },
  door: { wood: 10, stone: 10 },
  slowtrap: { wood: 5, stone: 5 },
  crafting: { wood: 20, stone: 10 },
  // Nature nodes (admin placement - no cost)
  tree: {},
  stone: {},
};

// Generic build base assets map (prefer EXAMPLE CODE/use me when available)
export const BUILD_BASE_ASSETS = {
  door: { primary: 'assets/entity/Door/Base/Tier 1/door-t1-base.svg', fallback: 'assets/entity/Door/Base/Tier 1/door-t1-base.svg' },
  slowtrap: { primary: 'assets/entity/Slow trap/Base/Tier 1/slow-trap-t1-base.svg', fallback: 'assets/entity/Slow trap/Base/Tier 1/slow-trap-t1-base.svg' },
  arrow: { primary: 'assets/entity/arrow tower/Base/Tier 1/arrow-tower-t1-base.svg', fallback: 'assets/ui/inventory/entities-arrow-tower.svg' },
  cannon: { primary: 'assets/entity/cannon/Base/Tier 1/cannon-tower-t1-base.svg', fallback: 'assets/ui/inventory/entities-cannon-tower.svg' },
  melee: { primary: 'assets/entity/Melee tower/Base/Tier 1/melee-tower-t1-base.svg', fallback: 'assets/ui/inventory/entities-melee-tower.svg' },
  bomb: { primary: 'assets/entity/bomb tower/Base/Tier 1/bomb-tower-t1-base.svg', fallback: 'assets/ui/inventory/entities-bomb-tower.svg' },
  mage: { primary: 'assets/entity/mage tower/Base/Tier 1/mage-tower-t1-base.svg', fallback: 'assets/ui/inventory/entities-mage-tower.svg' },
  goldmine: { primary: 'assets/entity/Gold mine/Base/Tier 1/gold-mine-t1-base.svg', fallback: 'assets/ui/inventory/entities-gold-mine.svg' },
  harvester: { primary: 'EXAMPLE CODE/use me/entities-harvester.svg', fallback: 'assets/ui/inventory/entities-harvester.svg' },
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
  if (kind === 'tree') {
    return { primary: BUILD_TREE_ASSET, fallback: BUILD_TREE_ASSET };
  }
  if (kind === 'stone') {
    return { primary: BUILD_STONE_ASSET, fallback: BUILD_STONE_ASSET };
  }
  return BUILD_BASE_ASSETS[kind] || null;
}
