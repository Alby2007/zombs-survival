/**
 * Building Tier Progression System
 * Official Zombs.io values with 2x upgrade costs
 */

// Arrow Tower - Balanced stats with reduced range (7 tiles at T1), 2x costs
export const ARROW_TOWER_TIERS = [
  { tier: 1, health: 150, damage: 20, range: 300, fireRate: 400, costs: { gold: 0, wood: 10, stone: 10 } },
  { tier: 2, health: 200, damage: 40, range: 300, fireRate: 380, costs: { gold: 200, wood: 50, stone: 40 } },
  { tier: 3, health: 400, damage: 70, range: 325, fireRate: 360, costs: { gold: 400, wood: 60, stone: 60 } },
  { tier: 4, health: 800, damage: 120, range: 350, fireRate: 340, costs: { gold: 1200, wood: 80, stone: 80 } },
  { tier: 5, health: 1200, damage: 180, range: 375, fireRate: 320, costs: { gold: 2400, wood: 100, stone: 120 } },
  { tier: 6, health: 1600, damage: 250, range: 400, fireRate: 300, costs: { gold: 4000, wood: 140, stone: 160 } },
  { tier: 7, health: 2200, damage: 400, range: 425, fireRate: 280, costs: { gold: 16000, wood: 600, stone: 600 } },
  { tier: 8, health: 3600, damage: 500, range: 475, fireRate: 260, costs: { gold: 70000, wood: 1600, stone: 1600 } },
  { tier: 9, health: 5000, damage: 700, range: 950, fireRate: 240, costs: { gold: 200000, wood: 4000, stone: 4000 } },
];

// Cannon Tower - Balanced stats with reduced range (~5.9 tiles at T1), 2x costs
export const CANNON_TOWER_TIERS = [
  { tier: 1, health: 150, damage: 20, range: 300, fireRate: 1000, costs: { gold: 0, wood: 30, stone: 30 } },
  { tier: 2, health: 200, damage: 30, range: 235, fireRate: 950, costs: { gold: 200, wood: 50, stone: 50 } },
  { tier: 3, health: 400, damage: 50, range: 235, fireRate: 900, costs: { gold: 400, wood: 60, stone: 80 } },
  { tier: 4, health: 800, damage: 70, range: 235, fireRate: 850, costs: { gold: 1200, wood: 80, stone: 100 } },
  { tier: 5, health: 1200, damage: 120, range: 280, fireRate: 800, costs: { gold: 2400, wood: 120, stone: 160 } },
  { tier: 6, health: 1600, damage: 150, range: 280, fireRate: 750, costs: { gold: 4000, wood: 160, stone: 240 } },
  { tier: 7, health: 2200, damage: 200, range: 280, fireRate: 700, costs: { gold: 16000, wood: 600, stone: 600 } },
  { tier: 8, health: 3600, damage: 300, range: 280, fireRate: 650, costs: { gold: 70000, wood: 1600, stone: 1600 } },
  { tier: 9, health: 5000, damage: 500, range: 330, fireRate: 600, costs: { gold: 200000, wood: 4000, stone: 4000 } },
];

// Bomb Tower - Balanced stats with reduced range (~11.75 tiles at T1), 2x costs
export const BOMB_TOWER_TIERS = [
  { tier: 1, health: 150, damage: 30, range: 1000, fireRate: 7000, costs: { gold: 0, wood: 20, stone: 20 } },
  { tier: 2, health: 200, damage: 60, range: 470, fireRate: 6700, costs: { gold: 200, wood: 50, stone: 50 } },
  { tier: 3, health: 400, damage: 100, range: 470, fireRate: 6400, costs: { gold: 400, wood: 80, stone: 80 } },
  { tier: 4, health: 800, damage: 140, range: 470, fireRate: 6100, costs: { gold: 1200, wood: 100, stone: 100 } },
  { tier: 5, health: 1200, damage: 200, range: 470, fireRate: 5800, costs: { gold: 2400, wood: 160, stone: 160 } },
  { tier: 6, health: 1600, damage: 600, range: 470, fireRate: 5500, costs: { gold: 4000, wood: 240, stone: 240 } },
  { tier: 7, health: 2200, damage: 1200, range: 470, fireRate: 5200, costs: { gold: 16000, wood: 600, stone: 600 } },
  { tier: 8, health: 3600, damage: 1600, range: 470, fireRate: 4900, costs: { gold: 70000, wood: 1600, stone: 1600 } },
  { tier: 9, health: 5000, damage: 2000, range: 470, fireRate: 4600, costs: { gold: 200000, wood: 4000, stone: 4000 } },
];

// Mage Tower - Balanced stats with reduced range (~4.6 tiles at T1), 2x costs
export const MAGE_TOWER_TIERS = [
  { tier: 1, health: 150, damage: 10, range: 400, fireRate: 7000, costs: { gold: 0, wood: 30, stone: 30 } },
  { tier: 2, health: 200, damage: 20, range: 185, fireRate: 6700, costs: { gold: 200, wood: 50, stone: 50 } },
  { tier: 3, health: 400, damage: 40, range: 185, fireRate: 6400, costs: { gold: 400, wood: 80, stone: 80 } },
  { tier: 4, health: 800, damage: 50, range: 185, fireRate: 6100, costs: { gold: 1200, wood: 100, stone: 100 } },
  { tier: 5, health: 1200, damage: 70, range: 185, fireRate: 5800, costs: { gold: 2400, wood: 140, stone: 140 } },
  { tier: 6, health: 1600, damage: 80, range: 185, fireRate: 5500, costs: { gold: 4000, wood: 200, stone: 200 } },
  { tier: 7, health: 2200, damage: 120, range: 185, fireRate: 5200, costs: { gold: 16000, wood: 600, stone: 600 } },
  { tier: 8, health: 3600, damage: 160, range: 185, fireRate: 4900, costs: { gold: 70000, wood: 1600, stone: 1600 } },
  { tier: 9, health: 5000, damage: 300, range: 185, fireRate: 4600, costs: { gold: 200000, wood: 4000, stone: 4000 } },
];

// Melee Tower - Official stats, 2x costs
export const MELEE_TOWER_TIERS = [
  { tier: 1, health: 200, damage: 80, range: 110, fireRate: 400, costs: { gold: 0, wood: 20, stone: 20 } },
  { tier: 2, health: 400, damage: 120, range: 110, fireRate: 333, costs: { gold: 200, wood: 50, stone: 40 } },
  { tier: 3, health: 800, damage: 200, range: 110, fireRate: 285, costs: { gold: 400, wood: 60, stone: 60 } },
  { tier: 4, health: 1200, damage: 280, range: 110, fireRate: 250, costs: { gold: 1200, wood: 80, stone: 80 } },
  { tier: 5, health: 1600, damage: 500, range: 110, fireRate: 250, costs: { gold: 2400, wood: 100, stone: 120 } },
  { tier: 6, health: 2200, damage: 1000, range: 110, fireRate: 250, costs: { gold: 4000, wood: 140, stone: 160 } },
  { tier: 7, health: 4000, damage: 2000, range: 110, fireRate: 250, costs: { gold: 16000, wood: 600, stone: 600 } },
  { tier: 8, health: 9000, damage: 3000, range: 110, fireRate: 250, costs: { gold: 70000, wood: 1600, stone: 1600 } },
  { tier: 9, health: 10000, damage: 5000, range: 110, fireRate: 200, costs: { gold: 200000, wood: 4000, stone: 4000 } },
];

// Gold Mine - Official stats, 2x costs
export const GOLD_MINE_TIERS = [
  { tier: 1, health: 150, goldPerSecond: 4, costs: { gold: 0, wood: 10, stone: 10 } },
  { tier: 2, health: 250, goldPerSecond: 6, costs: { gold: 400, wood: 30, stone: 30 } },
  { tier: 3, health: 350, goldPerSecond: 7, costs: { gold: 600, wood: 50, stone: 50 } },
  { tier: 4, health: 500, goldPerSecond: 10, costs: { gold: 1200, wood: 70, stone: 70 } },
  { tier: 5, health: 800, goldPerSecond: 12, costs: { gold: 1600, wood: 90, stone: 90 } },
  { tier: 6, health: 1400, goldPerSecond: 15, costs: { gold: 2400, wood: 110, stone: 110 } },
  { tier: 7, health: 1800, goldPerSecond: 25, costs: { gold: 16000, wood: 1400, stone: 1400 } },
  { tier: 8, health: 2800, goldPerSecond: 35, costs: { gold: 60000, wood: 3200, stone: 3200 } },
  { tier: 9, health: 4000, goldPerSecond: 60, costs: { gold: 160000, wood: 4000, stone: 4000 } },
];

// Gold Stash - Official stats, adjusted costs (0.65x scaling)
export const GOLD_STASH_TIERS = [
  { tier: 1, health: 1500, costs: { gold: 0, wood: 0, stone: 0 } },
  { tier: 2, health: 1800, costs: { gold: 6500, wood: 0, stone: 0 } },
  { tier: 3, health: 2300, costs: { gold: 13000, wood: 0, stone: 0 } },
  { tier: 4, health: 3000, costs: { gold: 20800, wood: 0, stone: 0 } },
  { tier: 5, health: 5000, costs: { gold: 26000, wood: 0, stone: 0 } },
  { tier: 6, health: 8000, costs: { gold: 41600, wood: 0, stone: 0 } },
  { tier: 7, health: 12000, costs: { gold: 130000, wood: 0, stone: 0 } },
  { tier: 8, health: 20000, costs: { gold: 520000, wood: 0, stone: 0 } },
  { tier: 9, health: 40000, costs: { gold: 1300000, wood: 0, stone: 0 } },
];

// Wall - Official stats, 2x costs
export const WALL_TIERS = [
  { tier: 1, health: 150, costs: { gold: 0, wood: 4, stone: 0 } },
  { tier: 2, health: 200, costs: { gold: 10, wood: 0, stone: 4 } },
  { tier: 3, health: 300, costs: { gold: 60, wood: 0, stone: 0 } },
  { tier: 4, health: 400, costs: { gold: 120, wood: 0, stone: 0 } },
  { tier: 5, health: 600, costs: { gold: 160, wood: 0, stone: 0 } },
  { tier: 6, health: 800, costs: { gold: 200, wood: 0, stone: 0 } },
  { tier: 7, health: 1500, costs: { gold: 500, wood: 0, stone: 0 } },
  { tier: 8, health: 2500, costs: { gold: 1600, wood: 0, stone: 0 } },
  { tier: 9, health: 5000, costs: { gold: 2000, wood: 0, stone: 0 } },
];

// Door - Official stats, 2x costs
export const DOOR_TIERS = [
  { tier: 1, health: 150, costs: { gold: 0, wood: 10, stone: 10 } },
  { tier: 2, health: 200, costs: { gold: 20, wood: 10, stone: 10 } },
  { tier: 3, health: 300, costs: { gold: 100, wood: 0, stone: 0 } },
  { tier: 4, health: 500, costs: { gold: 140, wood: 0, stone: 0 } },
  { tier: 5, health: 700, costs: { gold: 300, wood: 0, stone: 0 } },
  { tier: 6, health: 1000, costs: { gold: 400, wood: 0, stone: 0 } },
  { tier: 7, health: 1500, costs: { gold: 800, wood: 0, stone: 0 } },
  { tier: 8, health: 2000, costs: { gold: 1600, wood: 0, stone: 0 } },
  { tier: 9, health: 4000, costs: { gold: 2000, wood: 0, stone: 0 } },
];

// Harvester - Resource collection building
export const HARVESTER_TIERS = [
  { tier: 1, health: 150, collectionRadius: 200, harvestYield: 1, costs: { gold: 0, wood: 20, stone: 20 } },
  { tier: 2, health: 250, collectionRadius: 240, harvestYield: 2, costs: { gold: 400, wood: 40, stone: 40 } },
  { tier: 3, health: 350, collectionRadius: 280, harvestYield: 2, costs: { gold: 800, wood: 60, stone: 60 } },
  { tier: 4, health: 500, collectionRadius: 320, harvestYield: 3, costs: { gold: 1600, wood: 80, stone: 80 } },
  { tier: 5, health: 800, collectionRadius: 360, harvestYield: 3, costs: { gold: 3200, wood: 100, stone: 100 } },
  { tier: 6, health: 1400, collectionRadius: 400, harvestYield: 4, costs: { gold: 6400, wood: 120, stone: 120 } },
  { tier: 7, health: 1800, collectionRadius: 450, harvestYield: 5, costs: { gold: 16000, wood: 1400, stone: 1400 } },
  { tier: 8, health: 2800, collectionRadius: 500, harvestYield: 6, costs: { gold: 60000, wood: 3200, stone: 3200 } },
  { tier: 9, health: 4000, collectionRadius: 600, harvestYield: 8, costs: { gold: 160000, wood: 4000, stone: 4000 } },
];

// Slow Trap - Official stats, 2x costs
export const SLOW_TRAP_TIERS = [
  { tier: 1, health: 150, slowAmount: 0.4, slowDuration: 2500, costs: { gold: 0, wood: 10, stone: 10 } },
  { tier: 2, health: 200, slowAmount: 0.45, slowDuration: 2500, costs: { gold: 200, wood: 50, stone: 40 } },
  { tier: 3, health: 400, slowAmount: 0.5, slowDuration: 2500, costs: { gold: 400, wood: 60, stone: 60 } },
  { tier: 4, health: 800, slowAmount: 0.55, slowDuration: 3000, costs: { gold: 800, wood: 80, stone: 80 } },
  { tier: 5, health: 1200, slowAmount: 0.6, slowDuration: 3000, costs: { gold: 1200, wood: 100, stone: 120 } },
  { tier: 6, health: 1600, slowAmount: 0.65, slowDuration: 3250, costs: { gold: 1600, wood: 140, stone: 160 } },
  { tier: 7, health: 2200, slowAmount: 0.7, slowDuration: 3500, costs: { gold: 2000, wood: 600, stone: 600 } },
  { tier: 8, health: 3000, slowAmount: 0.7, slowDuration: 4000, costs: { gold: 3000, wood: 1600, stone: 1600 } },
  { tier: 9, health: 5000, slowAmount: 1.0, slowDuration: 5000, costs: { gold: 4000, wood: 4000, stone: 4000 } },
];

// Helper to get tier stats for a building
export function getBuildingTierStats(buildingId, tier = 1) {
  const tierMap = {
    arrow: ARROW_TOWER_TIERS,
    cannon: CANNON_TOWER_TIERS,
    mage: MAGE_TOWER_TIERS,
    bomb: BOMB_TOWER_TIERS,
    melee: MELEE_TOWER_TIERS,
    goldmine: GOLD_MINE_TIERS,
    harvester: HARVESTER_TIERS,
    stash: GOLD_STASH_TIERS,
    wall: WALL_TIERS,
    door: DOOR_TIERS,
    slowtrap: SLOW_TRAP_TIERS,
  };
  
  const tiers = tierMap[buildingId];
  if (!tiers) return null;
  
  return tiers[tier - 1] || tiers[0];
}

// Helper to get asset path for a building at a specific tier
export function getBuildingAssetPath(buildingId, assetType, tier = 1) {
  // Buildings that only have Tier 1 assets (fallback to tier 1 for all tiers)
  const tier1OnlyBuildings = [];
  const effectiveTier = tier1OnlyBuildings.includes(buildingId) ? 1 : tier;
  
  const assetPaths = {
    arrow: {
      base: `assets/entity/arrow tower/Base/Tier ${effectiveTier}/arrow-tower-t${effectiveTier}-base.svg`,
      head: `assets/entity/arrow tower/Head/Tier ${effectiveTier}/arrow-tower-t${effectiveTier}-head.svg`,
      projectile: `assets/entity/arrow tower/Projectile/arrow-tower-projectile.svg`,
    },
    cannon: {
      base: `assets/entity/cannon/Base/Tier ${effectiveTier}/cannon-tower-t${effectiveTier}-base.svg`,
      head: `assets/entity/cannon/Head/Tier ${effectiveTier}/cannon-tower-t${effectiveTier}-head.svg`,
      projectile: `assets/entity/cannon/Projectile/cannon-tower-projectile.svg`,
    },
    bomb: {
      base: `assets/entity/bomb tower/Base/Tier ${effectiveTier}/bomb-tower-t${effectiveTier}-base.svg`,
      head: `assets/entity/bomb tower/Head/Tier ${effectiveTier}/bomb-tower-t${effectiveTier}-head.svg`,
      projectile: `assets/entity/bomb tower/Projectile/bomb-tower-projectile.svg`,
    },
    mage: {
      base: `assets/entity/mage tower/Base/Tier ${effectiveTier}/mage-tower-t${effectiveTier}-base.svg`,
      head: `assets/entity/mage tower/Head/Tier ${effectiveTier}/mage-tower-t${effectiveTier}-head.svg`,
      projectile: `assets/entity/mage tower/Projectile/mage-tower-projectile.svg`,
    },
    melee: {
      base: `assets/entity/Melee tower/Base/Tier ${effectiveTier}/melee-tower-t${effectiveTier}-base.svg`,
      head: `assets/entity/Melee tower/Head/Tier ${effectiveTier}/melee-tower-t${effectiveTier}-head.svg`,
      middle: `assets/entity/Melee tower/Middle/Tier ${effectiveTier}/melee-tower-t${effectiveTier}-middle.svg`,
    },
    goldmine: {
      base: `assets/entity/Gold mine/Base/Tier ${effectiveTier}/gold-mine-t${effectiveTier}-base.svg`,
      head: `assets/entity/Gold mine/Head/Tier ${effectiveTier}/gold-mine-t${effectiveTier}-head.svg`,
    },
    stash: {
      base: `assets/entity/gold-stash/Base/Tier ${effectiveTier}/gold-stash-t${effectiveTier}-base.svg`,
    },
    wall: {
      base: `assets/entity/wall/Base/Tier ${effectiveTier}/wall-t${effectiveTier}-base.svg`,
    },
    door: {
      base: `assets/entity/Door/Base/Tier ${effectiveTier}/door-t${effectiveTier}-base.svg`,
    },
    slowtrap: {
      base: `assets/entity/Slow trap/Base/Tier ${effectiveTier}/slow-trap-t${effectiveTier}-base.svg`,
    },
  };
  
  const building = assetPaths[buildingId];
  if (!building) return null;
  
  return building[assetType] || null;
}

// Check if building can be upgraded
export function canUpgradeBuilding(buildingId, currentTier) {
  return currentTier < 9;
}

// Get upgrade cost for a building
export function getUpgradeCost(buildingId, currentTier) {
  const nextTier = currentTier + 1;
  if (nextTier > 9) return null;
  
  const stats = getBuildingTierStats(buildingId, nextTier);
  return stats?.costs || null;
}
