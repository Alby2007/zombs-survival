/**
 * Building Limits System
 * Tracks building counts and enforces tier-based limits
 */

// Building limits by stash tier
// Limits increase at T3 and T5 stash
const BUILDING_LIMITS = {
  1: { // Tier 1 (default)
    wall: 100,
    door: 15,
    slowtrap: 6,
    arrow: 4,
    cannon: 4,
    melee: 4,
    bomb: 4,
    mage: 4,
    goldmine: 8,
    harvester: 8,
    crafting: 1,
    stash: 1,
  },
  3: { // Tier 3 stash upgrade
    wall: 200,
    door: 25,
    slowtrap: 10,
    arrow: 6,
    cannon: 6,
    melee: 6,
    bomb: 6,
    mage: 6,
    goldmine: 8,
    harvester: 8,
    crafting: 1,
    stash: 1,
  },
  5: { // Tier 5 stash upgrade
    wall: 300,
    door: 35,
    slowtrap: 14,
    arrow: 8,
    cannon: 8,
    melee: 8,
    bomb: 8,
    mage: 8,
    goldmine: 8,
    harvester: 8,
    crafting: 1,
    stash: 1,
  },
};

// Track current building counts
const buildingCounts = {};

// Initialize counts
for (const kind in BUILDING_LIMITS[1]) {
  buildingCounts[kind] = 0;
}

// Track current stash tier for limit scaling
let currentStashTier = 1;

export function initBuildingLimits() {
  /**
   * Get the limit for a building type based on current stash tier
   */
  function getLimit(kind) {
    // Use the appropriate tier limits based on stash tier
    // T1-T2: Use T1 limits
    // T3-T4: Use T3 limits
    // T5+: Use T5 limits
    let tierToUse = 1;
    if (currentStashTier >= 5) {
      tierToUse = 5;
    } else if (currentStashTier >= 3) {
      tierToUse = 3;
    }
    
    return BUILDING_LIMITS[tierToUse][kind] || 0;
  }

  /**
   * Set the stash tier (called when stash is upgraded)
   */
  function setStashTier(tier) {
    const oldTier = currentStashTier;
    currentStashTier = tier;
    console.log(`[BuildingLimits] Stash tier updated: ${oldTier} -> ${tier}`);
    
    // Log new limits if tier crossed a threshold (T3 or T5)
    if ((oldTier < 3 && tier >= 3) || (oldTier < 5 && tier >= 5)) {
      console.log('[BuildingLimits] Building limits increased!');
      for (const kind in BUILDING_LIMITS[1]) {
        const limit = getLimit(kind);
        console.log(`  ${kind}: ${limit}`);
      }
    }
  }

  /**
   * Get current count for a building type
   */
  function getCount(kind) {
    return buildingCounts[kind] || 0;
  }

  /**
   * Check if a building can be placed
   */
  function canPlace(kind) {
    const current = getCount(kind);
    const limit = getLimit(kind);
    return current < limit;
  }

  /**
   * Increment building count
   */
  function incrementCount(kind) {
    if (!buildingCounts.hasOwnProperty(kind)) {
      buildingCounts[kind] = 0;
    }
    buildingCounts[kind]++;
    console.log(`[BuildingLimits] ${kind} count: ${buildingCounts[kind]}/${getLimit(kind)}`);
  }

  /**
   * Decrement building count (when building is destroyed/sold)
   */
  function decrementCount(kind) {
    if (!buildingCounts.hasOwnProperty(kind)) {
      buildingCounts[kind] = 0;
      return;
    }
    buildingCounts[kind] = Math.max(0, buildingCounts[kind] - 1);
    console.log(`[BuildingLimits] ${kind} count: ${buildingCounts[kind]}/${getLimit(kind)}`);
  }

  /**
   * Reset all counts (for new game)
   */
  function resetCounts() {
    for (const kind in buildingCounts) {
      buildingCounts[kind] = 0;
    }
    currentStashTier = 1; // Reset stash tier to T1
    console.log('[BuildingLimits] All counts reset, stash tier reset to 1');
  }

  /**
   * Get all counts (for save/load)
   */
  function getAllCounts() {
    return { ...buildingCounts };
  }

  /**
   * Set all counts (for save/load)
   */
  function setAllCounts(counts) {
    for (const kind in counts) {
      buildingCounts[kind] = counts[kind];
    }
  }

  /**
   * Get current stash tier
   */
  function getStashTier() {
    return currentStashTier;
  }

  return {
    getLimit,
    getCount,
    canPlace,
    incrementCount,
    decrementCount,
    resetCounts,
    getAllCounts,
    setAllCounts,
    setStashTier,
    getStashTier,
  };
}
