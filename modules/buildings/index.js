/**
 * Buildings Index
 * Central registry for all building definitions
 */

import { arrowTowerConfig } from './arrow-tower.js';
import { cannonTowerConfig } from './cannon-tower.js';
import { mageTowerConfig } from './mage-tower.js';
import { bombTowerConfig } from './bomb-tower.js';
import { meleeTowerConfig } from './melee-tower.js';
import { goldMineConfig } from './gold-mine.js';
import { goldStashConfig } from './gold-stash.js';
import { wallConfig } from './wall.js';
import { doorConfig } from './door.js';
import { slowTrapConfig } from './slow-trap.js';
import { craftingTableConfig } from './crafting-table.js';
import { harvesterConfig } from './harvester.js';
import { 
  getBuildingTierStats, 
  getBuildingAssetPath, 
  canUpgradeBuilding, 
  getUpgradeCost 
} from '../building-tiers.js';

// Export all building configs
export {
  arrowTowerConfig,
  cannonTowerConfig,
  mageTowerConfig,
  bombTowerConfig,
  meleeTowerConfig,
  goldMineConfig,
  goldStashConfig,
  wallConfig,
  doorConfig,
  slowTrapConfig,
  craftingTableConfig,
  harvesterConfig,
};

// Building registry - map of building ID to config
export const BUILDINGS = {
  arrow: arrowTowerConfig,
  cannon: cannonTowerConfig,
  mage: mageTowerConfig,
  bomb: bombTowerConfig,
  melee: meleeTowerConfig,
  goldmine: goldMineConfig,
  stash: goldStashConfig,
  wall: wallConfig,
  door: doorConfig,
  slowtrap: slowTrapConfig,
  crafting: craftingTableConfig,
  harvester: harvesterConfig,
};

// Helper functions

/**
 * Get building config by ID
 */
export function getBuildingConfig(buildingId) {
  return BUILDINGS[buildingId] || null;
}

/**
 * Get all tower buildings (buildings with combat config)
 */
export function getTowerBuildings() {
  return Object.values(BUILDINGS).filter(b => b.combat && b.combat.type);
}

/**
 * Get building costs
 */
export function getBuildingCosts(buildingId) {
  const config = getBuildingConfig(buildingId);
  return config?.costs || {};
}

/**
 * Get building footprint (tiles width and height)
 */
export function getBuildingFootprint(buildingId) {
  const config = getBuildingConfig(buildingId);
  return config?.footprint || { tilesW: 1, tilesH: 1 };
}

/**
 * Get building assets
 */
export function getBuildingAssets(buildingId) {
  const config = getBuildingConfig(buildingId);
  return config?.assets || {};
}

/**
 * Check if building is a tower (has combat capability)
 */
export function isTowerBuilding(buildingId) {
  const config = getBuildingConfig(buildingId);
  return !!(config?.combat);
}

/**
 * Get tower combat config (for tower-combat.js)
 */
export function getTowerCombatConfig(buildingId) {
  const config = getBuildingConfig(buildingId);
  if (!config?.combat) return null;
  
  const combat = config.combat;
  
  // Convert to format expected by tower-combat.js
  const combatConfig = {
    fireRate: combat.fireRate,
    cooldown: combat.cooldown,
    damage: combat.damage,
    range: combat.range,
    isMelee: combat.type === 'melee',
  };
  
  // Add projectile properties
  if (combat.projectile) {
    combatConfig.projectileSpeed = combat.projectile.speed;
    combatConfig.projectileLifetime = combat.projectile.lifetime;
    combatConfig.projectileSize = combat.projectile.size;
    combatConfig.pierce = combat.projectile.pierce || 0;
    combatConfig.rotationOffset = combat.projectile.rotationOffset || 0;
    
    // Asset or color
    if (config.assets.projectile) {
      combatConfig.projectileAsset = config.assets.projectile;
    } else if (combat.projectile.color) {
      combatConfig.projectileColor = combat.projectile.color;
    }
    
    // Spread shot for mage
    if (combat.projectile.spread) {
      combatConfig.spread = true;
      combatConfig.spreadAngle = combat.projectile.spreadAngle;
    }
  }
  
  // Add AOE properties for bomb tower
  if (combat.aoe?.enabled) {
    combatConfig.isAOE = true;
    combatConfig.aoeDamage = combat.aoe.damage;
    combatConfig.aoeRadius = combat.aoe.radius;
  }
  
  // Add melee properties
  if (combat.melee) {
    combatConfig.targetingRange = combat.targetingRange;
    combatConfig.coneAngle = combat.melee.coneAngle;
    combatConfig.pushDuration = combat.melee.pushDuration;
    combatConfig.pushDistance = combat.melee.pushDistance;
  }
  
  return combatConfig;
}

/**
 * Get all tower combat configs as a map (for tower-combat.js TOWER_CONFIGS)
 */
export function getAllTowerCombatConfigs() {
  const configs = {};
  const towers = getTowerBuildings();
  
  for (const tower of towers) {
    configs[tower.id] = getTowerCombatConfig(tower.id);
  }
  
  return configs;
}

/**
 * Get build costs map (for backward compatibility)
 */
export function getAllBuildCosts() {
  const costs = {};
  
  for (const [id, config] of Object.entries(BUILDINGS)) {
    costs[id] = config.costs;
  }
  
  return costs;
}

// Re-export tier system functions
export {
  getBuildingTierStats,
  getBuildingAssetPath,
  canUpgradeBuilding,
  getUpgradeCost,
};
