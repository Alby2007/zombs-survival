// Tree lifecycle management - regrowth and growth animations
// Handles tree harvesting, regrowth timers, and size scaling

/**
 * Tree states
 */
export const TreeState = {
  ALIVE: 'alive',           // Full grown, can be harvested
  HARVESTED: 'harvested',   // Just harvested, waiting to respawn
  REGROWING: 'regrowing',   // Small sapling growing to full size
  BORDER: 'border',         // Border tree, cannot be harvested
};

/**
 * Tree lifecycle configuration
 */
export const TREE_CONFIG = {
  RESPAWN_DELAY_MS: 60000,    // 60 seconds before sapling appears
  GROWTH_DURATION_MS: 120000, // 2 minutes to grow from sapling to full
  SAPLING_SCALE: 0.3,         // Sapling starts at 30% size
  FULL_SCALE: 1.0,            // Full grown tree at 100% size
};

/**
 * Tree lifecycle manager
 */
export class TreeLifecycleManager {
  constructor() {
    this.trees = new Map(); // eid -> treeData
  }

  /**
   * Register a tree for lifecycle management
   * @param {number} eid - Entity ID
   * @param {boolean} isBorder - Is this a border tree?
   */
  registerTree(eid, isBorder = false) {
    this.trees.set(eid, {
      eid,
      state: isBorder ? TreeState.BORDER : TreeState.ALIVE,
      isBorder,
      harvestedAt: null,
      regrowStartedAt: null,
      scale: TREE_CONFIG.FULL_SCALE,
    });
  }

  /**
   * Check if a tree can be harvested
   * @param {number} eid - Entity ID
   * @returns {boolean}
   */
  canHarvest(eid) {
    const tree = this.trees.get(eid);
    if (!tree) return false;
    return tree.state === TreeState.ALIVE && !tree.isBorder;
  }

  /**
   * Mark tree as harvested
   * @param {number} eid - Entity ID
   * @returns {boolean} Success
   */
  harvestTree(eid, nowMs) {
    const tree = this.trees.get(eid);
    if (!tree) {
      console.warn(`[TreeLifecycle] Tree ${eid} not found in lifecycle manager`);
      return false;
    }
    if (!this.canHarvest(eid)) {
      console.warn(`[TreeLifecycle] Tree ${eid} cannot be harvested (border=${tree.isBorder}, state=${tree.state})`);
      return false;
    }

    tree.state = TreeState.HARVESTED;
    tree.harvestedAt = nowMs || performance.now();
    tree.scale = 0; // Hide tree
    console.log(`[TreeLifecycle] Tree ${eid} marked as HARVESTED at ${tree.harvestedAt}`);
    return true;
  }

  /**
   * Update tree lifecycle states
   * Called every frame to handle regrowth timers and growth animation
   * @param {number} nowMs - Current timestamp
   * @returns {Array<{eid: number, state: string, scale: number}>} Trees that changed
   */
  update(nowMs) {
    const changes = [];

    for (const tree of this.trees.values()) {
      // Skip border trees and alive trees
      if (tree.state === TreeState.BORDER || tree.state === TreeState.ALIVE) {
        continue;
      }

      // HARVESTED -> REGROWING (after respawn delay)
      if (tree.state === TreeState.HARVESTED) {
        const timeSinceHarvest = nowMs - tree.harvestedAt;
        // Debug: log every 10 seconds while waiting
        if (Math.floor(timeSinceHarvest / 10000) !== Math.floor((timeSinceHarvest - 16) / 10000)) {
          console.log(`[TreeLifecycle] Tree ${tree.eid} waiting to respawn: ${(timeSinceHarvest/1000).toFixed(1)}s / 60s`);
        }
        if (timeSinceHarvest >= TREE_CONFIG.RESPAWN_DELAY_MS) {
          tree.state = TreeState.REGROWING;
          tree.regrowStartedAt = nowMs;
          tree.scale = TREE_CONFIG.SAPLING_SCALE;
          console.log(`[TreeLifecycle] Tree ${tree.eid} spawned as SAPLING (30% size) after ${(timeSinceHarvest/1000).toFixed(1)}s`);
          changes.push({ eid: tree.eid, state: tree.state, scale: tree.scale });
        }
      }
      // REGROWING -> ALIVE (growth animation)
      else if (tree.state === TreeState.REGROWING) {
        const growthTime = nowMs - tree.regrowStartedAt;
        const growthProgress = Math.min(1, growthTime / TREE_CONFIG.GROWTH_DURATION_MS);
        
        // Lerp from sapling to full size
        const newScale = TREE_CONFIG.SAPLING_SCALE + 
          (TREE_CONFIG.FULL_SCALE - TREE_CONFIG.SAPLING_SCALE) * growthProgress;
        
        if (Math.abs(newScale - tree.scale) > 0.01) {
          tree.scale = newScale;
          changes.push({ eid: tree.eid, state: tree.state, scale: tree.scale });
        }

        // Fully grown
        if (growthProgress >= 1.0) {
          tree.state = TreeState.ALIVE;
          tree.scale = TREE_CONFIG.FULL_SCALE;
          tree.regrowStartedAt = null;
          console.log(`[TreeLifecycle] Tree ${tree.eid} fully GROWN to 100% size`);
          changes.push({ eid: tree.eid, state: tree.state, scale: tree.scale });
        }
      }
    }

    return changes;
  }

  /**
   * Get tree data
   * @param {number} eid - Entity ID
   * @returns {Object|null}
   */
  getTree(eid) {
    return this.trees.get(eid) || null;
  }

  /**
   * Remove tree from lifecycle management
   * @param {number} eid - Entity ID
   */
  unregisterTree(eid) {
    this.trees.delete(eid);
  }

  /**
   * Get lifecycle stats
   * @returns {Object}
   */
  getStats() {
    const stats = {
      total: this.trees.size,
      alive: 0,
      harvested: 0,
      regrowing: 0,
      border: 0,
    };

    for (const tree of this.trees.values()) {
      if (tree.state === TreeState.ALIVE) stats.alive++;
      else if (tree.state === TreeState.HARVESTED) stats.harvested++;
      else if (tree.state === TreeState.REGROWING) stats.regrowing++;
      else if (tree.state === TreeState.BORDER) stats.border++;
    }

    return stats;
  }

  /**
   * Serialize tree states for save/load
   * @returns {Array}
   */
  serialize() {
    const data = [];
    for (const tree of this.trees.values()) {
      // Only save non-border trees with state
      if (!tree.isBorder && tree.state !== TreeState.ALIVE) {
        data.push({
          eid: tree.eid,
          state: tree.state,
          harvestedAt: tree.harvestedAt,
          regrowStartedAt: tree.regrowStartedAt,
          scale: tree.scale,
        });
      }
    }
    return data;
  }

  /**
   * Restore tree states from save data
   * @param {Array} data - Serialized tree data
   */
  deserialize(data) {
    if (!Array.isArray(data)) return;

    for (const item of data) {
      const tree = this.trees.get(item.eid);
      if (tree && !tree.isBorder) {
        tree.state = item.state || TreeState.ALIVE;
        tree.harvestedAt = item.harvestedAt;
        tree.regrowStartedAt = item.regrowStartedAt;
        tree.scale = item.scale || TREE_CONFIG.FULL_SCALE;
      }
    }
  }
}
