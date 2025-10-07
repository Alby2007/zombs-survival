/**
 * Building Upgrade System
 * Handles building tier upgrades
 */
import { BuildingTier, BuildingHealth, BuildingMaxHealth, TypeKind } from './ecs.js';
import { getBuildingTierStats, getUpgradeCost, canUpgradeBuilding, getBuildingAssetPath } from './buildings/index.js';

export function initBuildingUpgrade(ctx = {}) {
  const {
    updateBuildingVisuals,
    deductResources = (costs) => {},
    canAffordUpgrade,
    onStashUpgrade,
    getResources = () => ({ gold: 0, wood: 0, stone: 0 }),
    getBuildings = () => [],
  } = ctx;
  
  /**
   * Buildings can only be upgraded to the stash's tier
   */
  function getStashTier() {
    const buildings = getBuildings();
    const stash = buildings.find(b => b.type === 'stash');
    if (!stash) return 1; // No stash = tier 1 limit
    return BuildingTier.get(stash.eid) || 1;
  }

  /**
   * Attempt to upgrade a building
   * Returns true if successful, false otherwise
   */
  function upgradeBuilding(buildingEid, buildingKind) {
    const currentTier = BuildingTier.get(buildingEid) || 1;
    
    // Check if can upgrade (base max tier check)
    if (!canUpgradeBuilding(buildingKind, currentTier)) {
      console.log(`[Upgrade] ${buildingKind} already at max tier ${currentTier}`);
      return false;
    }
    
    // Check stash tier gating (non-stash buildings can't exceed stash tier)
    if (buildingKind !== 'stash') {
      const stashTier = getStashTier();
      if (currentTier >= stashTier) {
        console.log(`[Upgrade] ${buildingKind} cannot upgrade beyond stash tier ${stashTier}. Upgrade stash first!`);
        return false;
      }
    }
    
    // Get upgrade cost
    const upgradeCost = getUpgradeCost(buildingKind, currentTier);
    if (!upgradeCost) {
      console.log(`[Upgrade] No upgrade cost found for ${buildingKind} tier ${currentTier}`);
      return false;
    }
    
    // Check resources
    const resources = getResources();
    const canAfford = (
      resources.gold >= (upgradeCost.gold || 0) &&
      resources.wood >= (upgradeCost.wood || 0) &&
      resources.stone >= (upgradeCost.stone || 0)
    );
    
    if (!canAfford) {
      console.log(`[Upgrade] Cannot afford upgrade for ${buildingKind}:`, {
        need: upgradeCost,
        have: resources
      });
      return false;
    }
    
    // Deduct resources
    deductResources(upgradeCost);
    
    // Upgrade tier
    const newTier = currentTier + 1;
    BuildingTier.set(buildingEid, newTier);
    
    // Get new stats
    const newStats = getBuildingTierStats(buildingKind, newTier);
    if (newStats) {
      // Update health (maintain health percentage)
      const currentHealth = BuildingHealth.get(buildingEid) || newStats.health;
      const currentMaxHealth = BuildingMaxHealth.get(buildingEid) || currentHealth;
      const healthPercent = currentHealth / currentMaxHealth;
      const newHealth = Math.ceil(newStats.health * healthPercent);
      
      BuildingMaxHealth.set(buildingEid, newStats.health);
      BuildingHealth.set(buildingEid, Math.min(newHealth, newStats.health));
    }
    
    // Update visuals (assets)
    updateBuildingVisuals(buildingEid, buildingKind, newTier);
    
    // If stash was upgraded, notify callback
    if (buildingKind === 'stash' && onStashUpgrade) {
      onStashUpgrade(newTier);
    }
    
    console.log(`[Upgrade] ${buildingKind} upgraded to tier ${newTier}`, newStats);
    
    return true;
  }

  return {
    upgradeBuilding,
    getStashTier,
  };
}
