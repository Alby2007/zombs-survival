/**
 * Resource Generation System
 * 
 * Handles automatic resource generation from buildings:
 * - Gold Mines: Generate gold periodically
 * - Harvesters: Collect wood/stone from nearby trees/stones
 * 
 * Performance optimizations:
 * - Batched updates once per second
 * - Cached building lists (updated on build/destroy)
 * - Efficient radius checks for harvesters
 * - Single interval timer for all generators
 */

import { Has, PositionX, PositionY, TypeKind, BuildingTier } from './ecs.js';
import { getBuildingTierStats } from './buildings/index.js';
import { debug, warn, DEV as LOGGER_DEV } from './logger-enhanced.js';

export function initResourceGeneration(ctx = {}) {
  const {
    onResourceGenerated = null, // Callback: (buildingEid, resourceType, amount) => void
    queryNearby = null, // Spatial query function
    onHarvest = null, // Callback when harvester harvests a node
  } = ctx;

  // Cached lists of resource buildings (updated on build/destroy)
  let goldMines = []; // [eid, eid, ...]
  let harvesters = []; // [eid, eid, ...]
  
  // Generation state
  let generationTimer = null;
  let running = false;

  /**
   * Rebuild cached building lists
   */
  function rebuildCache() {
    if (!Has.Building) {
      goldMines = [];
      harvesters = [];
      return;
    }

    goldMines = [];
    harvesters = [];

    for (const eid of Has.Building) {
      const kind = TypeKind.get(eid);
      if (kind === 'goldmine') {
        goldMines.push(eid);
      } else if (kind === 'harvester') {
        harvesters.push(eid);
      }
    }
  }

  /**
   * Process goldmine generation (all goldmines generate at once)
   */
  function processGoldMines() {
    if (LOGGER_DEV) debug(`[ResourceGen] Processing ${goldMines.length} goldmines`);
    
    for (const eid of goldMines) {
      // Verify building still exists
      if (!Has.Building || !Has.Building.has(eid)) {
        warn(`[ResourceGen] Goldmine ${eid} not in Has.Building, skipping`);
        continue;
      }

      const tier = BuildingTier.get(eid) || 1;
      const stats = getBuildingTierStats('goldmine', tier);
      
      // Get generation amount (tier-based)
      const amount = stats?.goldPerSecond || 1;

      if (onResourceGenerated) {
        onResourceGenerated(eid, 'gold', amount);
      } else {
        warn(`[ResourceGen] No onResourceGenerated callback!`);
      }
    }
  }

  /**
   * Process harvester collection (gather nearby resources)
   */
  function processHarvesters() {
    if (!queryNearby) return;

    for (const eid of harvesters) {
      // Verify building still exists
      if (!Has.Building || !Has.Building.has(eid)) continue;

      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      if (typeof x !== 'number' || typeof y !== 'number') continue;

      const tier = BuildingTier.get(eid) || 1;
      const stats = getBuildingTierStats('harvester', tier);
      
      // Get collection radius (tier-based)
      const radius = stats?.collectionRadius || 200;

      // Query nearby harvestable entities (trees/stones)
      const nearby = queryNearby(x, y, radius);
      
      // Find nearest harvestable node
      let nearestNode = null;
      let nearestDist = Infinity;

      for (const entry of nearby) {
        const nodeEid = entry.eid;
        
        // Check if harvestable
        if (!Has.Harvestable || !Has.Harvestable.has(nodeEid)) continue;
        
        const nodeKind = TypeKind.get(nodeEid);
        if (nodeKind !== 'tree' && nodeKind !== 'stone') continue;

        const nodeX = entry.x ?? PositionX.get(nodeEid);
        const nodeY = entry.y ?? PositionY.get(nodeEid);
        if (typeof nodeX !== 'number' || typeof nodeY !== 'number') continue;

        // Calculate distance
        const dx = nodeX - x;
        const dy = nodeY - y;
        const dist = Math.hypot(dx, dy);

        if (dist < nearestDist) {
          nearestDist = dist;
          nearestNode = { eid: nodeEid, kind: nodeKind, x: nodeX, y: nodeY };
        }
      }

      // Harvest nearest node
      if (nearestNode && onHarvest) {
        // Calculate yield based on tier
        const yieldAmount = stats?.harvestYield || 1;
        
        // Trigger harvest callback (which will handle hits, resource addition, etc.)
        onHarvest(eid, nearestNode.eid, nearestNode.kind, yieldAmount);
      }
    }
  }

  /**
   * Main generation tick (runs every second)
   */
  function tick() {
    processGoldMines();
    processHarvesters();
  }

  /**
   * Start the generation system
   */
  function start() {
    if (running) return;
    
    running = true;
    rebuildCache();
    
    // Run generation every second
    generationTimer = setInterval(tick, 1000);
    
    debug(`[ResourceGeneration] Started - Goldmines: ${goldMines.length}, Harvesters: ${harvesters.length}`);
  }

  /**
   * Stop the generation system
   */
  function stop() {
    if (!running) return;
    
    running = false;
    
    if (generationTimer) {
      clearInterval(generationTimer);
      generationTimer = null;
    }
    
    debug('[ResourceGeneration] Stopped');
  }

  /**
   * Notify system that a building was placed
   */
  function onBuildingPlaced(eid) {
    const kind = TypeKind.get(eid);
    
    if (kind === 'goldmine') {
      goldMines.push(eid);
      debug(`[ResourceGeneration] Goldmine added (eid=${eid}), total: ${goldMines.length}`);
    } else if (kind === 'harvester') {
      harvesters.push(eid);
      debug(`[ResourceGeneration] Harvester added (eid=${eid}), total: ${harvesters.length}`);
    }
  }

  /**
   * Notify system that a building was destroyed
   */
  function onBuildingDestroyed(eid) {
    const kind = TypeKind.get(eid);
    
    if (kind === 'goldmine') {
      const idx = goldMines.indexOf(eid);
      if (idx !== -1) {
        goldMines.splice(idx, 1);
        debug(`[ResourceGeneration] Goldmine removed (eid=${eid}), total: ${goldMines.length}`);
      }
    } else if (kind === 'harvester') {
      const idx = harvesters.indexOf(eid);
      if (idx !== -1) {
        harvesters.splice(idx, 1);
        debug(`[ResourceGeneration] Harvester removed (eid=${eid}), total: ${harvesters.length}`);
      }
    }
  }

  /**
   * Get stats for debugging
   */
  function getStats() {
    return {
      running,
      goldMinesCount: goldMines.length,
      harvestersCount: harvesters.length,
      goldMines: [...goldMines],
      harvesters: [...harvesters],
    };
  }

  return {
    start,
    stop,
    onBuildingPlaced,
    onBuildingDestroyed,
    getStats,
    rebuildCache, // Exposed for manual cache refresh
    cleanup: stop, // Alias for cleanup (stops and clears timer)
  };
}
