/**
 * Wave System V2 - Production Grade
 * 
 * Manages zombie wave spawning and completion with robust state tracking.
 * Designed to work seamlessly with day-night-system.js
 * 
 * Features:
 * - Tracks spawned vs expected zombies
 * - Handles spawn failures gracefully
 * - Self-healing state management
 * - Clear event emissions
 * - No reliance on external zombie counting
 */

import { getWaveConfig, getZombieStats } from './wave-configs.js';
import { debug, warn } from './logger-enhanced.js';

export function initWaveSystem(ctx = {}) {
  const {
    spawnZombie = null,
    worldSize = { w: 16800, h: 16800 },
    getGoldStashPosition = () => null,
    getTileSize = () => 40,
    onWaveStart = null,         // (waveNumber, totalZombies) => {}
    onWaveComplete = null,      // (waveNumber, stats) => {}
    onZombieSpawned = null,     // (zombieData) => {}
    getOverlord = null,         // () => Overlord instance for spawn control
  } = ctx;

  // === Wave State ===
  let currentWave = 0; // Last completed wave (0 = none yet)
  let nextWave = 1; // Next wave that will spawn
  let stashPlaced = false;
  let wavePhase = 'idle'; // 'idle' | 'spawning' | 'active' | 'complete'
  let waveQueued = false; // Is next wave queued for night?
  let canQueueWave = false; // Can player queue next wave?
  
  // === Spawn Tracking ===
  let expectedZombies = 0;      // Total zombies config says should spawn
  let spawnedZombies = 0;       // Zombies we actually spawned
  let activeZombies = new Set(); // Entity IDs of alive zombies
  let spawnQueue = [];          // Pending spawns
  let spawnTimeouts = [];       // Track timeouts for cleanup

  // === Configuration ===
  const SPAWN_DISTANCE_TILES = 50;
  const SPAWN_CLUSTER_VARIANCE = 6;
  const SPAWN_STAGGER_MIN_MS = 500;
  const SPAWN_STAGGER_MAX_MS = 1000;
  const STASH_AREA_RADIUS_TILES = 20;
  const MAX_SPAWN_ATTEMPTS = 100;

  /**
   * Initialize wave system when stash is placed
   * Wave 1 is automatically queued
   */
  function onStashPlaced() {
    stashPlaced = true;
    currentWave = 0;
    nextWave = 1;
    wavePhase = 'idle';
    waveQueued = true; // Auto-queue Wave 1
    canQueueWave = false;
    console.log('[WaveSystem] Gold stash placed. Wave 1 queued for next night.');
  }

  /**
   * Called by day/night system when night starts
   */
  function onNightStart() {
    if (!stashPlaced) {
      console.log('[WaveSystem] Skipping wave - stash not placed');
      return;
    }

    if (wavePhase === 'spawning' || wavePhase === 'active') {
      console.log(`[WaveSystem] Wave ${nextWave} already in progress (phase: ${wavePhase})`);
      return;
    }

    // Only start wave if one is queued
    if (waveQueued) {
      console.log(`[WaveSystem] 🌙 Night started - Starting Wave ${nextWave}`);
      waveQueued = false;
      startWave();
    } else {
      console.log('[WaveSystem] 🌙 Night started - No wave queued');
    }
  }

  /**
   * Start next wave
   */
  function startWave() {
    const waveConfig = getWaveConfig(nextWave);
    if (!waveConfig) {
      console.error(`[WaveSystem] No config for wave ${nextWave}`);
      return false;
    }

    const stashPos = getGoldStashPosition();
    if (!stashPos) {
      console.error('[WaveSystem] No gold stash position found');
      return false;
    }

    // Reset tracking
    expectedZombies = getTotalZombieCount(waveConfig);
    spawnedZombies = 0;
    activeZombies.clear();
    spawnQueue = [];
    clearSpawnTimeouts();

    wavePhase = 'spawning';
    console.log(`[WaveSystem] ⚔️ Wave ${nextWave} - Spawning ${expectedZombies} zombies`);

    // Notify listeners (including Overlord)
    if (onWaveStart) {
      onWaveStart(nextWave, expectedZombies);
    }

    // Build spawn queue (Overlord controls locations if available)
    buildSpawnQueue(waveConfig, stashPos);
    
    // Execute spawn queue
    executeSpawnQueue();

    return true;
  }

  /**
   * Build queue of zombies to spawn
   * @private
   */
  function buildSpawnQueue(waveConfig, stashPos) {
    // Get Overlord's spawn plan if available
    const overlord = getOverlord ? getOverlord() : null;
    const spawnPlan = overlord ? overlord.getSpawnPlan() : null;
    
    if (spawnPlan && spawnPlan.spawnPoints && spawnPlan.spawnPoints.length > 0) {
      // Use Overlord's spawn plan
      console.log(`[WaveSystem] Using Overlord spawn plan with ${spawnPlan.spawnPoints.length} points`);
      
      let spawnPointIndex = 0;
      let zombiesAtCurrentPoint = 0;
      
      for (const group of waveConfig) {
        const { tier, count, color } = group;
        const stats = getZombieStats(tier);

        for (let i = 0; i < count; i++) {
          const currentPoint = spawnPlan.spawnPoints[spawnPointIndex];
          
          spawnQueue.push({
            tier,
            color,
            stats,
            stashPos: { ...stashPos },
            overlordPosition: { x: currentPoint.x, y: currentPoint.y }, // Overlord-designated position
          });
          
          zombiesAtCurrentPoint++;
          
          // Move to next spawn point when current one is full
          if (zombiesAtCurrentPoint >= currentPoint.count && spawnPointIndex < spawnPlan.spawnPoints.length - 1) {
            spawnPointIndex++;
            zombiesAtCurrentPoint = 0;
          }
        }
      }
    } else {
      // Default behavior: spawn randomly
      for (const group of waveConfig) {
        const { tier, count, color } = group;
        const stats = getZombieStats(tier);

        for (let i = 0; i < count; i++) {
          spawnQueue.push({
            tier,
            color,
            stats,
            stashPos: { ...stashPos }, // Copy position
          });
        }
      }
    }
  }

  /**
   * Execute spawn queue with staggered timing
   * @private
   */
  function executeSpawnQueue() {
    console.log(`[WaveSystem] Executing spawn queue: ${spawnQueue.length} zombies queued`);
    let delay = 0;

    for (let i = 0; i < spawnQueue.length; i++) {
      const zombieData = spawnQueue[i];
      const currentDelay = delay; // Capture delay by value, not reference
      const zombieIndex = i + 1;
      
      const timeoutId = setTimeout(() => {
        console.log(`[WaveSystem] Spawning zombie ${zombieIndex}/${spawnQueue.length} after ${currentDelay}ms delay`);
        spawnSingleZombie(zombieData);
        
        // Check if spawning is complete
        if (spawnedZombies >= expectedZombies) {
          wavePhase = 'active';
          console.log(`[WaveSystem] All ${spawnedZombies}/${expectedZombies} zombies spawned - Wave ${nextWave} active`);
        }
      }, currentDelay);

      spawnTimeouts.push(timeoutId);

      // Random stagger between spawns
      delay += SPAWN_STAGGER_MIN_MS + Math.random() * (SPAWN_STAGGER_MAX_MS - SPAWN_STAGGER_MIN_MS);
    }
  }

  /**
   * Spawn a single zombie
   * @private
   */
  function spawnSingleZombie(data) {
    const { tier, color, stats, stashPos, overlordPosition } = data;

    // Use Overlord position if available, otherwise find random position
    let spawnPos;
    if (overlordPosition) {
      // Add small variance around Overlord's designated position
      const tileSize = getTileSize();
      const variance = tileSize * 2; // 2 tile variance
      spawnPos = {
        x: overlordPosition.x + (Math.random() - 0.5) * variance,
        y: overlordPosition.y + (Math.random() - 0.5) * variance
      };
      
      // Clamp to world bounds
      spawnPos.x = Math.max(0, Math.min(worldSize.w, spawnPos.x));
      spawnPos.y = Math.max(0, Math.min(worldSize.h, spawnPos.y));
    } else {
      // Find valid spawn position randomly
      spawnPos = findValidSpawnPosition(stashPos);
    }
    
    if (!spawnPos) {
      console.warn(`[WaveSystem] Failed to find spawn for ${color} T${tier} zombie - skipping`);
      expectedZombies--; // Reduce expected count if we can't spawn
      return;
    }

    // Spawn zombie
    if (spawnZombie) {
      // ALL wave zombies attack the stash (not the player)
      const zombieClass = 'stash';
      
      // Call spawnZombie with config object
      const entityId = spawnZombie({
        x: spawnPos.x,
        y: spawnPos.y,
        class: zombieClass,
        color: color,
        tier: tier
      });
      
      if (entityId) {
        spawnedZombies++;
        activeZombies.add(entityId); // Track this zombie
        console.log(`[WaveSystem] Spawned ${color} T${tier} zombie ${entityId} (class: ${zombieClass}) at (${spawnPos.x.toFixed(0)}, ${spawnPos.y.toFixed(0)})`);
        if (onZombieSpawned) {
          onZombieSpawned({ 
            entityId, 
            x: spawnPos.x, 
            y: spawnPos.y, 
            class: zombieClass, 
            color, 
            tier,
            health: stats.health,
            speed: stats.speed,
            damage: stats.damage
          });
        }
      }
    }
  }

  /**
   * Register zombie death - called by combat system
   */
  function onZombieDeath(entityId) {
    if (!activeZombies.has(entityId)) {
      console.log(`[WaveSystem] ⚠️ Zombie ${entityId} death reported but not tracked`);
      return;
    }

    activeZombies.delete(entityId);
    const remaining = activeZombies.size;

    console.log(`[WaveSystem] 💀 Zombie ${entityId} killed - ${remaining}/${spawnedZombies} remaining`);

    // Check wave completion
    if (wavePhase === 'active' && remaining === 0) {
      console.log(`[WaveSystem] 🎊 All zombies killed! Completing wave...`);
      completeWave();
    }
  }

  /**
   * Complete current wave
   * @private
   */
  function completeWave() {
    console.log(`[WaveSystem] ✅ Wave ${nextWave} complete!`);
    
    // Update wave counters
    currentWave = nextWave;
    nextWave = currentWave + 1;
    
    const stats = {
      wave: currentWave,
      spawned: spawnedZombies,
      expected: expectedZombies,
    };

    wavePhase = 'complete';
    canQueueWave = false; // Can't queue until cycle ends

    // Notify listeners
    if (onWaveComplete) {
      onWaveComplete(currentWave, stats);
    }

    console.log(`[WaveSystem] 🎯 Next wave will be ${nextWave}. Phase set to 'complete'. Button will enable at next day start.`);
  }

  /**
   * Queue next wave (called by player button click)
   * Can only be called after wave completion and cycle end
   * @returns {boolean} True if queued, false if not allowed
   */
  function advanceWave() {
    if (!canQueueWave) {
      console.log('[WaveSystem] Cannot queue wave - not available yet');
      return false;
    }

    if (waveQueued) {
      console.log('[WaveSystem] Wave already queued');
      return false;
    }

    waveQueued = true;
    wavePhase = 'idle';
    canQueueWave = false; // Can't queue again until next completion
    console.log(`[WaveSystem] 🎯 Wave ${nextWave} queued - will spawn at next night`);
    return true;
  }

  /**
   * Find valid spawn position
   * @private
   */
  function findValidSpawnPosition(stashPos) {
    const tileSize = getTileSize();
    const spawnDistance = SPAWN_DISTANCE_TILES * tileSize;
    const clusterVariance = SPAWN_CLUSTER_VARIANCE * tileSize;
    const buffer = spawnDistance + clusterVariance;

    // Determine valid spawn directions
    const validAngles = [];
    if (stashPos.y - buffer >= 0) validAngles.push(Math.PI * 1.5); // North
    if (stashPos.x + buffer < worldSize.w) validAngles.push(0); // East
    if (stashPos.y + buffer < worldSize.h) validAngles.push(Math.PI * 0.5); // South
    if (stashPos.x - buffer >= 0) validAngles.push(Math.PI); // West

    if (validAngles.length === 0) {
      console.warn('[WaveSystem] Stash too close to edges!');
      validAngles.push(0, Math.PI * 0.5, Math.PI, Math.PI * 1.5);
    }

    // Try to find valid position
    for (let attempt = 0; attempt < MAX_SPAWN_ATTEMPTS; attempt++) {
      const angle = validAngles[Math.floor(Math.random() * validAngles.length)];
      const angleVariance = (Math.random() - 0.5) * Math.PI * 0.5; // ±45°
      const distanceOffset = (Math.random() - 0.5) * clusterVariance;

      const finalAngle = angle + angleVariance;
      const finalDistance = spawnDistance + distanceOffset;

      const x = stashPos.x + Math.cos(finalAngle) * finalDistance;
      const y = stashPos.y + Math.sin(finalAngle) * finalDistance;

      if (isValidSpawnPosition(x, y, stashPos)) {
        return { x, y };
      }
    }

    return null;
  }

  /**
   * Check if spawn position is valid
   * @private
   */
  function isValidSpawnPosition(x, y, stashPos) {
    // Check world bounds
    if (x < 0 || y < 0 || x >= worldSize.w || y >= worldSize.h) {
      return false;
    }

    // Check placeable area around stash
    const tileSize = getTileSize();
    const areaRadius = STASH_AREA_RADIUS_TILES * tileSize;
    const dx = x - stashPos.x;
    const dy = y - stashPos.y;

    if (Math.abs(dx) < areaRadius && Math.abs(dy) < areaRadius) {
      return false;
    }

    return true;
  }

  /**
   * Get total zombie count from config
   * @private
   */
  function getTotalZombieCount(waveConfig) {
    return waveConfig.reduce((sum, group) => sum + group.count, 0);
  }

  /**
   * Clear all spawn timeouts
   * @private
   */
  function clearSpawnTimeouts() {
    spawnTimeouts.forEach(id => clearTimeout(id));
    spawnTimeouts = [];
  }

  /**
   * Reset wave system
   */
  function reset() {
    currentWave = 1;
    wavePhase = 'idle';
    activeZombies.clear();
    clearSpawnTimeouts();
    console.log('[WaveSystem] Reset to Wave 1');
  }

  /**
   * Called by day/night system when day starts (cycle end)
   */
  function onDayStart() {
    console.log(`[WaveSystem] ☀️ onDayStart called - phase: ${wavePhase}, canQueue: ${canQueueWave}`);
    
    // If wave is complete, enable button at start of new day
    if (wavePhase === 'complete') {
      canQueueWave = true;
      console.log(`[WaveSystem] ✅ Wave ${nextWave} button enabled`);
    } else {
      console.log(`[WaveSystem] ⚠️ Button not enabled - wave phase is '${wavePhase}' (need 'complete')`);
    }
  }

  /**
   * Get current wave state
   */
  function getState() {
    return {
      wave: nextWave, // Show next wave number for button
      lastCompleted: currentWave,
      phase: wavePhase,
      stashPlaced,
      spawned: spawnedZombies,
      expected: expectedZombies,
      alive: activeZombies.size,
      canQueue: canQueueWave,
      isQueued: waveQueued,
    };
  }

  /**
   * Force complete wave (debug/admin)
   */
  function forceCompleteWave() {
    if (wavePhase === 'active') {
      activeZombies.clear();
      completeWave();
      return true;
    }
    return false;
  }

  /**
   * Cleanup all active timers
   */
  function cleanup() {
    for (const timeout of spawnTimeouts) {
      clearTimeout(timeout);
    }
    spawnTimeouts.length = 0;
    debug('[WaveSystem] Cleaned up all spawn timers');
  }

  return {
    onStashPlaced,
    onNightStart,
    onDayStart,
    onZombieDeath,
    advanceWave,
    reset,
    getState,
    forceCompleteWave,
    cleanup,
  };
}
