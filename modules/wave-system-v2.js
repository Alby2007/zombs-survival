// ============================================================================
// WAVE SYSTEM V2.0 - Adaptive Strategic Spawning System
// ============================================================================
// Intelligent wave management deeply integrated with Grand Overlord AI
//
// Features:
// - Overlord-driven wave composition (AI requests specific zombie types)
// - Adaptive spawning counters player's defense setup
// - Mini-boss waves with elite commanders
// - Reinforcement system (overlord calls for backup when losing)
// - Specialized strike teams (all-scout, all-tank breakthrough)
// - Dynamic difficulty scaling based on overlord performance
// - Multi-phase waves (probe, assault, overwhelm phases)
// - Wave memory (learns what worked in previous waves)
// ============================================================================

import { getWaveConfig, getZombieStats } from './wave-configs.js';
import { debug, warn, DEV as LOGGER_DEV } from './logger-enhanced.js';

export function initWaveSystem(ctx = {}) {
  const {
    spawnZombie = null,
    worldSize = { w: 16800, h: 16800 },
    getGoldStashPosition = () => null,
    getTileSize = () => 40,
    onWaveStart = null,
    onWaveComplete = null,
    onZombieSpawned = null,
    getOverlord = null,
    queryNearby = null,
  } = ctx;

  // ===== WAVE STATE =====
  let currentWave = 0;
  let nextWave = 1;
  let stashPlaced = false;
  let wavePhase = 'idle'; // 'idle' | 'spawning' | 'active' | 'overwhelm' | 'complete'
  let canQueueWave = false;
  
  // ===== SPAWN TRACKING =====
  let expectedZombies = 0;
  let spawnedZombies = 0;
  let activeZombies = new Set();
  let spawnQueue = [];
  let spawnTimeouts = [];
  
  // ===== ADAPTIVE SYSTEMS =====
  let waveMemory = []; // Track wave outcomes
  let defenseProfile = null; // Cached defense analysis
  let difficultyMultiplier = 1.0; // Dynamic scaling
  let reinforcementPool = 0; // Available reinforcements
  let lastDefenseScan = 0;
  
  // ===== WAVE TYPES =====
  const WAVE_TYPES = {
    STANDARD: 'standard',       // Normal mixed wave
    BOSS: 'boss',               // Elite commander with minions
    RUSH: 'rush',               // Fast scouts
    SIEGE: 'siege',             // Heavy tanks
    SWARM: 'swarm',             // Overwhelming numbers
    TACTICAL: 'tactical',       // Specialized counter-comp
    REINFORCEMENT: 'reinforcement', // Mid-wave backup
  };
  
  // ===== CONFIGURATION =====
  const SPAWN_DISTANCE_MIN = 20; // tiles
  const SPAWN_DISTANCE_MAX = 35; // tiles
  const SPAWN_VARIANCE = 2; // tiles
  const SPAWN_STAGGER_MS = 800;
  const DEFENSE_SCAN_INTERVAL = 10000; // 10 seconds
  const REINFORCEMENT_THRESHOLD = 0.7; // Call reinforcements if 70% killed
  const BOSS_WAVE_INTERVAL = 5; // Every 5 waves
  const MAX_SPAWN_ATTEMPTS = 150;
  
  /**
   * ============================================================================
   * WAVE INITIALIZATION & LIFECYCLE
   * ============================================================================
   */
  
  function onStashPlaced() {
    stashPlaced = true;
    currentWave = 0;
    nextWave = 1;
    wavePhase = 'idle';
    canQueueWave = false;
    difficultyMultiplier = 1.0;
    waveMemory = [];
    
    console.log('[WaveSystem] 🏰 Gold stash placed. Wave 1 queued for night.');
  }

  function onNightStart() {
    if (!stashPlaced) return;

    if (wavePhase === 'spawning' || wavePhase === 'active' || wavePhase === 'overwhelm') {
      console.log(`[WaveSystem] Wave ${nextWave} already in progress`);
      return;
    }

    console.log(`[WaveSystem] 🌙 Night - Starting Wave ${nextWave}`);
    startWave();
  }

  /**
   * Start wave with intelligent composition
   */
  function startWave() {
    const stashPos = getGoldStashPosition();
    if (!stashPos) return false;

    // Analyze defense setup
    scanDefenseProfile(stashPos);
    
    // Determine wave type and composition
    const waveType = determineWaveType();
    let waveConfig = null;
    
    switch (waveType) {
      case WAVE_TYPES.BOSS:
        waveConfig = composeBossWave();
        break;
      case WAVE_TYPES.RUSH:
        waveConfig = composeRushWave();
        break;
      case WAVE_TYPES.SIEGE:
        waveConfig = composeSiegeWave();
        break;
      case WAVE_TYPES.TACTICAL:
        waveConfig = composeTacticalWave(defenseProfile);
        break;
      case WAVE_TYPES.SWARM:
        waveConfig = composeSwarmWave();
        break;
      default:
        waveConfig = getWaveConfig(nextWave);
    }
    
    // Apply difficulty scaling
    waveConfig = applyDifficultyScaling(waveConfig);
    
    // Reset tracking
    expectedZombies = getTotalZombieCount(waveConfig);
    spawnedZombies = 0;
    activeZombies.clear();
    spawnQueue = [];
    clearSpawnTimeouts();
    reinforcementPool = Math.floor(expectedZombies * 0.3); // 30% reserve

    wavePhase = 'spawning';
    console.log(`[WaveSystem] ⚔️ Wave ${nextWave} (${waveType}) - ${expectedZombies} zombies + ${reinforcementPool} reinforcements`);

    // Notify overlord
    const overlord = getOverlord ? getOverlord() : null;
    if (overlord && overlord.onWaveStart) {
      overlord.onWaveStart(nextWave, expectedZombies);
    }
    
    if (onWaveStart) {
      onWaveStart(nextWave, expectedZombies);
    }

    // Build and execute spawn
    buildAdvancedSpawnQueue(waveConfig, stashPos, waveType);
    executeSpawnQueue();

    return true;
  }

  /**
   * ============================================================================
   * INTELLIGENT WAVE COMPOSITION
   * ============================================================================
   */
  
  function determineWaveType() {
    // Boss wave every 5 waves
    if (nextWave % BOSS_WAVE_INTERVAL === 0 && nextWave >= 5) {
      return WAVE_TYPES.BOSS;
    }
    
    // Analyze recent performance
    const recentWaves = waveMemory.slice(-3);
    if (recentWaves.length >= 2) {
      const avgSurvival = recentWaves.reduce((sum, w) => sum + w.survivalRate, 0) / recentWaves.length;
      
      // If doing poorly, try different tactics
      if (avgSurvival > 0.7) {
        // High casualties - try tactical approach
        return Math.random() < 0.5 ? WAVE_TYPES.TACTICAL : WAVE_TYPES.RUSH;
      } else if (avgSurvival < 0.3) {
        // Winning - increase pressure
        return WAVE_TYPES.SWARM;
      }
    }
    
    // Random special waves
    if (nextWave >= 3 && Math.random() < 0.25) {
      const specials = [WAVE_TYPES.RUSH, WAVE_TYPES.SIEGE, WAVE_TYPES.TACTICAL];
      return specials[Math.floor(Math.random() * specials.length)];
    }
    
    return WAVE_TYPES.STANDARD;
  }

  function composeBossWave() {
    const baseTier = Math.min(9, Math.floor(nextWave / 2) + 3);
    
    return [
      { tier: baseTier, count: 1, color: 'red' },      // Boss
      { tier: baseTier - 1, count: 3, color: 'blue' }, // Elite guards
      { tier: baseTier - 2, count: 8, color: 'green' }, // Minions
    ];
  }

  function composeRushWave() {
    const baseTier = Math.floor(nextWave / 3) + 1;
    const count = Math.floor(15 + nextWave * 2.5); // More zombies but lower tier
    
    return [
      { tier: baseTier, count: Math.floor(count * 0.7), color: 'green' },
      { tier: baseTier + 1, count: Math.floor(count * 0.3), color: 'green' },
    ];
  }

  function composeSiegeWave() {
    const baseTier = Math.floor(nextWave / 2) + 2;
    const count = Math.floor(8 + nextWave * 1.2); // Fewer but tankier
    
    return [
      { tier: baseTier, count: Math.floor(count * 0.4), color: 'blue' },
      { tier: baseTier + 1, count: Math.floor(count * 0.4), color: 'blue' },
      { tier: baseTier + 2, count: Math.floor(count * 0.2), color: 'red' },
    ];
  }

  function composeSwarmWave() {
    const baseTier = Math.floor(nextWave / 3) + 1;
    const count = Math.floor(20 + nextWave * 3); // Maximum numbers
    
    return [
      { tier: baseTier, count: Math.floor(count * 0.6), color: 'green' },
      { tier: baseTier + 1, count: Math.floor(count * 0.3), color: 'green' },
      { tier: baseTier + 2, count: Math.floor(count * 0.1), color: 'blue' },
    ];
  }

  function composeTacticalWave(defenseProfile) {
    if (!defenseProfile) return getWaveConfig(nextWave);
    
    const baseTier = Math.floor(nextWave / 2) + 2;
    const count = Math.floor(10 + nextWave * 1.8);
    
    // Counter player's strongest defenses
    const strongestDefense = defenseProfile.dominantType;
    
    if (strongestDefense === 'cannon' || strongestDefense === 'bomb') {
      // Fast scouts to dodge AOE
      return composeRushWave();
    } else if (strongestDefense === 'arrow') {
      // Tanks to absorb single-target
      return composeSiegeWave();
    } else {
      // Balanced approach
      return getWaveConfig(nextWave);
    }
  }

  function applyDifficultyScaling(waveConfig) {
    if (difficultyMultiplier === 1.0) return waveConfig;
    
    return waveConfig.map(group => ({
      ...group,
      count: Math.ceil(group.count * difficultyMultiplier),
    }));
  }

  /**
   * ============================================================================
   * DEFENSE ANALYSIS
   * ============================================================================
   */
  
  function scanDefenseProfile(stashPos) {
    const now = performance.now();
    if (now - lastDefenseScan < DEFENSE_SCAN_INTERVAL && defenseProfile) {
      return defenseProfile;
    }
    
    lastDefenseScan = now;
    
    if (!queryNearby) {
      defenseProfile = null;
      return null;
    }
    
    const tileSize = getTileSize();
    const scanRadius = tileSize * 30;
    const nearby = queryNearby(stashPos.x, stashPos.y, scanRadius);
    
    if (!Array.isArray(nearby)) {
      defenseProfile = null;
      return null;
    }
    
    const defenses = {
      arrow: 0,
      bomb: 0,
      cannon: 0,
      mage: 0,
      melee: 0,
      wall: 0,
      total: 0,
    };
    
    for (const entity of nearby) {
      const kind = entity.kind;
      if (kind === 'arrowtower') defenses.arrow++;
      else if (kind === 'bombtower') defenses.bomb++;
      else if (kind === 'cannontower') defenses.cannon++;
      else if (kind === 'magetower') defenses.mage++;
      else if (kind === 'meleetower') defenses.melee++;
      else if (kind === 'wall') defenses.wall++;
    }
    
    defenses.total = defenses.arrow + defenses.bomb + defenses.cannon + defenses.mage + defenses.melee;
    
    // Determine dominant defense type
    let dominantType = 'none';
    let maxCount = 0;
    for (const [type, count] of Object.entries(defenses)) {
      if (type !== 'total' && type !== 'wall' && count > maxCount) {
        maxCount = count;
        dominantType = type;
      }
    }
    
    defenseProfile = {
      ...defenses,
      dominantType,
      threatLevel: Math.min(1, defenses.total / 15), // 15+ buildings = max threat
    };
    
    if (LOGGER_DEV) {
      console.log(`[WaveSystem] 🛡️ Defense Profile: ${defenses.total} buildings (dominant: ${dominantType})`);
    }
    
    return defenseProfile;
  }

  /**
   * ============================================================================
   * ADVANCED SPAWN QUEUE & EXECUTION
   * ============================================================================
   */
  
  function buildAdvancedSpawnQueue(waveConfig, stashPos, waveType) {
    const overlord = getOverlord ? getOverlord() : null;
    const spawnPlan = overlord?.getSpawnPlan?.() || null;
    
    if (spawnPlan?.spawnPoints?.length > 0) {
      buildOverlordSpawnQueue(waveConfig, spawnPlan);
    } else {
      buildDefaultSpawnQueue(waveConfig, stashPos);
    }
    
    // Special boss handling
    if (waveType === WAVE_TYPES.BOSS) {
      // Boss spawns first with fanfare
      const bossIndex = spawnQueue.findIndex(z => z.color === 'red');
      if (bossIndex > 0) {
        const boss = spawnQueue.splice(bossIndex, 1)[0];
        spawnQueue.unshift(boss);
      }
    }
  }

  function buildOverlordSpawnQueue(waveConfig, spawnPlan) {
    let spawnPointIndex = 0;
    let zombiesAtPoint = 0;
    
    for (const group of waveConfig) {
      const { tier, count, color } = group;
      
      for (let i = 0; i < count; i++) {
        const point = spawnPlan.spawnPoints[spawnPointIndex];
        
        spawnQueue.push({
          tier,
          color,
          overlordPosition: { x: point.x, y: point.y },
          isBoss: color === 'red' && tier >= 7,
        });
        
        zombiesAtPoint++;
        if (zombiesAtPoint >= point.count && spawnPointIndex < spawnPlan.spawnPoints.length - 1) {
          spawnPointIndex++;
          zombiesAtPoint = 0;
        }
      }
    }
  }

  function buildDefaultSpawnQueue(waveConfig, stashPos) {
    for (const group of waveConfig) {
      const { tier, count, color } = group;
      
      for (let i = 0; i < count; i++) {
        spawnQueue.push({
          tier,
          color,
          stashPos: { ...stashPos },
          isBoss: color === 'red' && tier >= 7,
        });
      }
    }
  }

  function executeSpawnQueue() {
    let delay = 0;

    for (let i = 0; i < spawnQueue.length; i++) {
      const zombieData = spawnQueue[i];
      
      const timeoutId = setTimeout(() => {
        spawnSingleZombie(zombieData);
        
        if (spawnedZombies >= expectedZombies) {
          wavePhase = 'active';
          console.log(`[WaveSystem] ✓ All ${spawnedZombies} zombies spawned - Wave active`);
        }
      }, delay);

      spawnTimeouts.push(timeoutId);
      
      // Boss gets longer delay for dramatic entrance
      delay += zombieData.isBoss ? SPAWN_STAGGER_MS * 2 : SPAWN_STAGGER_MS;
    }
  }

  function spawnSingleZombie(data) {
    const { tier, color, overlordPosition, stashPos, isBoss } = data;
    
    let spawnPos;
    if (overlordPosition) {
      spawnPos = addSpawnVariance(overlordPosition);
    } else {
      spawnPos = findValidSpawnPosition(stashPos || getGoldStashPosition());
    }
    
    if (!spawnPos) {
      expectedZombies--;
      return;
    }

    if (spawnZombie) {
      const entityId = spawnZombie(spawnPos.x, spawnPos.y, 'stash', color, tier, 'wave', {
        waveNumber: nextWave,
        isBoss,
        position: spawnPos,
      });
      
      if (entityId) {
        spawnedZombies++;
        activeZombies.add(entityId);
        
        if (isBoss && LOGGER_DEV) {
          console.log(`[WaveSystem] 👹 BOSS SPAWNED: ${color} T${tier} zombie ${entityId}`);
        }
        
        if (onZombieSpawned) {
          onZombieSpawned({ entityId, tier, color, isBoss, waveNumber: nextWave });
        }
      }
    }
  }

  function addSpawnVariance(pos) {
    const tileSize = getTileSize();
    const variance = tileSize * SPAWN_VARIANCE;
    
    return {
      x: Math.max(0, Math.min(worldSize.w, pos.x + (Math.random() - 0.5) * variance)),
      y: Math.max(0, Math.min(worldSize.h, pos.y + (Math.random() - 0.5) * variance)),
    };
  }

  /**
   * ============================================================================
   * REINFORCEMENT SYSTEM
   * ============================================================================
   */
  
  function checkReinforcementTrigger() {
    if (wavePhase !== 'active' || reinforcementPool <= 0) return;
    
    const survivalRate = spawnedZombies > 0 ? activeZombies.size / spawnedZombies : 1;
    
    if (survivalRate < (1 - REINFORCEMENT_THRESHOLD)) {
      triggerReinforcements();
    }
  }

  function triggerReinforcements() {
    const reinforcementCount = Math.min(reinforcementPool, Math.ceil(expectedZombies * 0.2));
    reinforcementPool -= reinforcementCount;
    
    wavePhase = 'overwhelm';
    
    console.log(`[WaveSystem] 🚨 REINFORCEMENTS! ${reinforcementCount} additional zombies incoming`);
    
    const tier = Math.floor(nextWave / 2) + 2;
    const reinforcementWave = [{ tier, count: reinforcementCount, color: 'green' }];
    
    const stashPos = getGoldStashPosition();
    buildDefaultSpawnQueue(reinforcementWave, stashPos);
    executeSpawnQueue();
  }

  /**
   * ============================================================================
   * WAVE COMPLETION & LEARNING
   * ============================================================================
   */
  
  function onZombieDeath(entityId) {
    if (!activeZombies.has(entityId)) return;

    activeZombies.delete(entityId);
    
    // Check reinforcement trigger
    checkReinforcementTrigger();

    // Check completion
    if ((wavePhase === 'active' || wavePhase === 'overwhelm') && activeZombies.size === 0) {
      completeWave();
    }
  }

  function completeWave() {
    const survivalRate = spawnedZombies > 0 ? 1 - (activeZombies.size / spawnedZombies) : 1;
    const success = survivalRate < 0.5; // More survived = success
    
    // Record wave outcome
    waveMemory.push({
      wave: nextWave,
      spawned: spawnedZombies,
      survived: activeZombies.size,
      survivalRate,
      success,
      defenseStrength: defenseProfile?.threatLevel || 0,
      reinforcementsUsed: reinforcementPool < Math.floor(expectedZombies * 0.3),
    });
    
    // Keep last 10 waves
    if (waveMemory.length > 10) {
      waveMemory.shift();
    }
    
    // Adjust difficulty
    adjustDifficulty(success);
    
    currentWave = nextWave;
    wavePhase = 'complete';
    canQueueWave = false;

    console.log(`[WaveSystem] ✅ Wave ${nextWave} complete! Survival: ${(survivalRate * 100).toFixed(0)}%`);
    
    // Notify overlord
    const overlord = getOverlord ? getOverlord() : null;
    if (overlord?.onWaveComplete) {
      overlord.onWaveComplete(nextWave, { spawned: spawnedZombies, survived: activeZombies.size, success });
    }
    
    if (onWaveComplete) {
      onWaveComplete(currentWave, { spawned: spawnedZombies, expected: expectedZombies });
    }
  }

  function adjustDifficulty(overlordSuccess) {
    if (overlordSuccess) {
      difficultyMultiplier = Math.min(1.5, difficultyMultiplier + 0.05);
    } else {
      difficultyMultiplier = Math.max(0.8, difficultyMultiplier - 0.03);
    }
    
    if (LOGGER_DEV) {
      console.log(`[WaveSystem] 📊 Difficulty: ${(difficultyMultiplier * 100).toFixed(0)}%`);
    }
  }

  /**
   * ============================================================================
   * SPAWN POSITION FINDING
   * ============================================================================
   */
  
  function findValidSpawnPosition(stashPos) {
    if (!stashPos) return null;
    
    const tileSize = getTileSize();
    // Use pixel distances directly, not tile-based (tileSize is already in pixels)
    const minDist = SPAWN_DISTANCE_MIN; // Already in tiles, so 20 tiles = 800px at 40px/tile
    const maxDist = SPAWN_DISTANCE_MAX; // 35 tiles = 1400px
    
    for (let attempt = 0; attempt < MAX_SPAWN_ATTEMPTS; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = (minDist + Math.random() * (maxDist - minDist)) * tileSize;
      
      const x = stashPos.x + Math.cos(angle) * dist;
      const y = stashPos.y + Math.sin(angle) * dist;
      
      console.log(`[WaveSystem] Spawn attempt ${attempt}: stash=(${stashPos.x}, ${stashPos.y}), spawn=(${Math.floor(x)}, ${Math.floor(y)}), dist=${Math.floor(dist)}, tileSize=${tileSize}`);
      
      if (x >= 0 && y >= 0 && x < worldSize.w && y < worldSize.h) {
        return { x, y };
      }
    }
    
    console.warn(`[WaveSystem] Failed to find valid spawn position after ${MAX_SPAWN_ATTEMPTS} attempts`);
    return null;
  }

  /**
   * ============================================================================
   * UTILITY FUNCTIONS
   * ============================================================================
   */
  
  function getTotalZombieCount(waveConfig) {
    return waveConfig.reduce((sum, group) => sum + group.count, 0);
  }

  function clearSpawnTimeouts() {
    spawnTimeouts.forEach(id => clearTimeout(id));
    spawnTimeouts = [];
  }

  function advanceWave() {
    if (!canQueueWave) return false;
    
    nextWave = currentWave + 1;
    wavePhase = 'idle';
    canQueueWave = false;
    
    console.log(`[WaveSystem] 🎯 Advanced to Wave ${nextWave}`);
    return true;
  }

  function onDayStart() {
    if (wavePhase === 'complete') {
      canQueueWave = true;
      console.log(`[WaveSystem] ☀️ Wave ${nextWave} button enabled`);
    }
  }

  function getState() {
    return {
      wave: nextWave,
      lastCompleted: currentWave,
      phase: wavePhase,
      stashPlaced,
      spawned: spawnedZombies,
      expected: expectedZombies,
      alive: activeZombies.size,
      canQueue: canQueueWave,
      difficulty: difficultyMultiplier,
      reinforcements: reinforcementPool,
    };
  }

  function reset() {
    currentWave = 1;
    nextWave = 1;
    wavePhase = 'idle';
    activeZombies.clear();
    clearSpawnTimeouts();
    waveMemory = [];
    difficultyMultiplier = 1.0;
  }

  function cleanup() {
    clearSpawnTimeouts();
  }

  function getCurrentWave() {
    return nextWave;
  }

  return {
    onStashPlaced,
    onNightStart,
    onDayStart,
    onZombieDeath,
    advanceWave,
    reset,
    getState,
    getCurrentWave,
    cleanup,
    // Debug
    forceCompleteWave: () => { activeZombies.clear(); completeWave(); },
  };
}
