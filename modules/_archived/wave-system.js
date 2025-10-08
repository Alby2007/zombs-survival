/**
 * Wave System
 * Manages wave progression, spawning, and state
 */
import { getWaveConfig, getZombieStats } from './wave-configs.js';

export function initWaveSystem(ctx = {}) {
  const {
    spawnZombie = null,
    worldSize = { w: 16800, h: 16800 },
    getGoldStashPosition = () => null,
    getTileSize = () => 40,
    onWaveCompleteCallback = null,
  } = ctx;

  let currentWave = 0;
  let waveActive = false;
  let waveReady = false; // Player is ready to advance to next wave
  let stashPlaced = false;
  let lastPhase = null; // Track day/night phase for auto-spawn

  // Spawn configuration
  const SPAWN_DISTANCE_TILES = 50; // Distance in tiles from stash (safe distance from placeable area)
  const SPAWN_CLUSTER_VARIANCE = 6; // Tiles of variance for clustering (zombies spawn close together)
  const SPAWN_STAGGER_MIN_MS = 500; // Min delay between spawns
  const SPAWN_STAGGER_MAX_MS = 1000; // Max delay between spawns
  const STASH_AREA_RADIUS_TILES = 20; // 40x40 tile placeable area (20 tiles each direction)
  const MAX_SPAWN_ATTEMPTS = 100; // Max attempts to find valid spawn position

  /**
   * Check if a spawn position is valid (not in placeable area, not OOB)
   */
  function isValidSpawnPosition(x, y, stashPos) {
    // Check world bounds (OOB) - must be strictly inside world boundaries
    if (x < 0 || y < 0 || x >= worldSize.w || y >= worldSize.h) {
      return false;
    }

    // Check if inside stash placeable area (40x40 tiles centered on stash)
    const tileSize = getTileSize();
    const areaRadius = STASH_AREA_RADIUS_TILES * tileSize; // Convert tiles to pixels
    const dx = x - stashPos.x;
    const dy = y - stashPos.y;
    
    // Use square bounds for placeable area (not circular)
    if (Math.abs(dx) < areaRadius && Math.abs(dy) < areaRadius) {
      return false; // Inside placeable area
    }

    return true;
  }

  /**
   * Find valid spawn position around stash with clustering
   * Smart edge handling: if stash is near world edge, picks valid directions
   * Returns null if no valid position found after MAX_SPAWN_ATTEMPTS
   */
  function findValidSpawnPosition(stashPos, baseAngle = null) {
    const tileSize = getTileSize();
    const spawnDistance = SPAWN_DISTANCE_TILES * tileSize;
    const clusterVariance = SPAWN_CLUSTER_VARIANCE * tileSize;
    const buffer = spawnDistance + clusterVariance;
    
    // Determine valid angle ranges based on stash position (edge detection)
    const validAngles = [];
    
    // Check each cardinal direction for validity
    // North (angle ≈ 3π/2 or -π/2): negative Y
    if (stashPos.y - buffer >= 0) validAngles.push(Math.PI * 1.5);
    // East (angle ≈ 0): positive X  
    if (stashPos.x + buffer <= worldSize.w) validAngles.push(0);
    // South (angle ≈ π/2): positive Y
    if (stashPos.y + buffer <= worldSize.h) validAngles.push(Math.PI * 0.5);
    // West (angle ≈ π): negative X
    if (stashPos.x - buffer >= 0) validAngles.push(Math.PI);
    
    // If no valid angles (shouldn't happen), fall back to trying all
    if (validAngles.length === 0) {
      console.warn('[WaveSystem] Stash too close to all edges! Trying random spawns anyway.');
      validAngles.push(0, Math.PI * 0.5, Math.PI, Math.PI * 1.5);
    }
    
    for (let attempt = 0; attempt < MAX_SPAWN_ATTEMPTS; attempt++) {
      // Pick from valid angles or use base angle with variance
      let angle;
      if (baseAngle !== null) {
        // For clustering: use base angle but ensure it's in valid range
        angle = baseAngle;
      } else {
        // Pick a random valid cardinal direction
        angle = validAngles[Math.floor(Math.random() * validAngles.length)];
      }
      
      // Add random variance for clustering and natural spread
      const angleVariance = (Math.random() - 0.5) * Math.PI * 0.5; // ±45 degrees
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
   * Mark that gold stash has been placed
   */
  function onStashPlaced() {
    stashPlaced = true;
    currentWave = 1;
    waveReady = true; // Auto-ready for first wave
    console.log('[WaveSystem] Gold stash placed. Wave 1 will spawn at next night.');
  }

  /**
   * Called when night starts (from day/night cycle)
   * Spawns current wave automatically if stash is placed
   */
  function onNightStart() {
    console.log(`[WaveSystem] onNightStart called: stashPlaced=${stashPlaced}, waveActive=${waveActive}, currentWave=${currentWave}`);
    
    if (!stashPlaced) {
      console.log(`[WaveSystem] Skipping wave - stash not placed`);
      return;
    }
    
    if (waveActive) {
      console.log(`[WaveSystem] Skipping wave - wave already active!`);
      return;
    }
    
    if (currentWave === 0) {
      console.log(`[WaveSystem] Skipping wave - currentWave is 0`);
      return;
    }

    console.log(`[WaveSystem] 🌙 Night started - Spawning Wave ${currentWave}`);
    startWave();
  }

  /**
   * Update day/night cycle tracker
   * Call this every frame with current phase name
   */
  function updateDayNightCycle(phaseName) {
    // Debug: log phase transitions
    if (lastPhase !== phaseName && (phaseName === 'night' || phaseName === 'day')) {
      console.log(`[WaveSystem] Phase changed: ${lastPhase} -> ${phaseName}`);
    }
    
    if (lastPhase !== 'night' && phaseName === 'night') {
      console.log(`[WaveSystem] Night detected! stashPlaced=${stashPlaced}, waveActive=${waveActive}, currentWave=${currentWave}`);
      onNightStart();
    }
    
    // CRITICAL: Update lastPhase so we don't trigger every frame!
    lastPhase = phaseName;
  }

  /**
   * Check if ready to start wave
   */
  function startWave() {
    if (!stashPlaced || !waveReady) {
      console.warn('[WaveSystem] Cannot start wave - stashPlaced=' + stashPlaced + ', waveReady=' + waveReady);
      return false;
    }

    const waveConfig = getWaveConfig(currentWave);
    if (!waveConfig) {
      console.error(`[WaveSystem] No config for wave ${currentWave}`);
      return false;
    }

    console.log(`[WaveSystem] >>> Setting waveActive=true, waveReady=false`);
    waveActive = true;
    waveReady = false;

    console.log(`[WaveSystem] ⚔️ Starting Wave ${currentWave} - ${getTotalZombieCount(waveConfig)} zombies incoming`);

    // Spawn all zombies for this wave
    spawnWaveZombies(waveConfig);

    return true;
  }

  function getTotalZombieCount(waveConfig) {
    return waveConfig.reduce((sum, group) => sum + group.count, 0);
  }

  /**
   * Spawn zombies for current wave
   * Automatically handles edge placement - zombies spawn from valid directions
   */
  function spawnWaveZombies(waveConfig) {
    const stashPos = getGoldStashPosition();
    if (!stashPos) {
      console.error('[WaveSystem] No gold stash position found');
      return;
    }

    let spawnDelay = 0;
    
    for (const group of waveConfig) {
      const { tier, count, color } = group;
      const stats = getZombieStats(tier);

      for (let i = 0; i < count; i++) {
        setTimeout(() => {
          // Find valid spawn position (smart edge handling - no base angle)
          const spawnPos = findValidSpawnPosition(stashPos, null);
          
          if (!spawnPos) {
            console.warn(`[WaveSystem] Failed to find valid spawn for ${color} T${tier} zombie after ${MAX_SPAWN_ATTEMPTS} attempts`);
            return;
          }

          if (spawnZombie) {
            spawnZombie({
              x: spawnPos.x,
              y: spawnPos.y,
              color,
              tier,
              class: 'stash', // All zombies target stash
              health: stats.health,
              maxHealth: stats.health,
              speed: stats.speed,
              damage: stats.damage,
            });
          }
        }, spawnDelay);

        // Random delay between 0.5-1s for each spawn
        spawnDelay += SPAWN_STAGGER_MIN_MS + Math.random() * (SPAWN_STAGGER_MAX_MS - SPAWN_STAGGER_MIN_MS);
      }
    }
  }

  /**
   * Check if wave is complete (all zombies dead)
   * Called from app.js when zombie dies
   */
  function checkWaveComplete(getAllZombies) {
    if (!waveActive) return;

    const zombies = getAllZombies ? getAllZombies() : [];
    console.log(`[WaveSystem] checkWaveComplete: ${zombies.length} zombies remaining`);
    if (zombies.length === 0) {
      onWaveComplete();
    }
  }

  /**
   * Wave completed
   */
  function onWaveComplete() {
    console.log(`[WaveSystem] ✅ Wave ${currentWave} complete! Click "Ready for Next Wave" to advance or it will repeat.`);
    console.log(`[WaveSystem] Setting waveActive=false, waveReady=true`);
    waveActive = false;
    waveReady = true; // Keep ready so wave can repeat at next night (unless player advances)
    
    // Notify callback (for UI updates)
    if (onWaveCompleteCallback) {
      onWaveCompleteCallback(currentWave);
    }
  }

  /**
   * Player clicked "Ready for Next Wave" - advance to next wave
   * Wave will spawn automatically at the start of next night
   */
  function advanceToNextWave() {
    if (waveActive || waveReady) {
      return false;
    }
    
    currentWave++;
    waveReady = true; // Mark ready so wave spawns at next night
    console.log(`[WaveSystem] 🎯 Ready for Wave ${currentWave} - will spawn at next night!`);
    return true;
  }

  /**
   * Reset to wave 1 (for testing or game restart)
   */
  function resetWaves() {
    currentWave = 1;
    waveActive = false;
    waveReady = stashPlaced;
    console.log('[WaveSystem] Reset to Wave 1');
  }

  /**
   * Get current wave number
   */
  function getCurrentWave() {
    return currentWave;
  }

  /**
   * Check if wave is active
   */
  function isWaveActive() {
    return waveActive;
  }

  /**
   * Check if ready for next wave
   */
  function isWaveReady() {
    return waveReady;
  }

  return {
    onStashPlaced,
    startWave,
    checkWaveComplete,
    advanceToNextWave,
    resetWaves,
    getCurrentWave,
    isWaveActive,
    isWaveReady,
    updateDayNightCycle,
  };
}
