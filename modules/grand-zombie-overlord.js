// Grand Zombie Overlord - Strategic AI Commander
// Controls all zombies as a unified intelligence trying to defeat the player
import { debug, warn, DEV as LOGGER_DEV } from './logger-enhanced.js';
import { PositionX, PositionY } from './ecs.js';
import { ZombieClass, ZombieTier, ZombieHealth, ZombieMaxHealth } from './zombie-system-v2.js';

/**
 * Grand Zombie Overlord
 * A strategic AI that commands all zombies like a general commanding an army
 * Learns player tactics, adapts strategy, and coordinates attacks
 */
export function initGrandZombieOverlord({ tileSize, getPlayer, getGoldStash, queryNearby, worldSize = { w: 16800, h: 16800 } }) {
  
  // Strategic Constants
  const STRATEGY_UPDATE_INTERVAL = 5000; // Re-evaluate strategy every 5 seconds
  const LEARNING_MEMORY_SIZE = 20; // Remember last 20 player actions
  const PRESSURE_POINT_RADIUS = tileSize * 8; // Area to concentrate attacks
  const RETREAT_THRESHOLD = 0.3; // Retreat when group health < 30%
  const REGROUP_DISTANCE = tileSize * 12; // Fall back distance
  
  // Overlord State
  let currentStrategy = 'PROBE'; // PROBE, PRESSURE, OVERWHELM, RETREAT, FLANK
  let primaryTarget = null; // 'player' or 'stash'
  let pressurePoint = { x: 0, y: 0 }; // Where to concentrate forces
  let lastStrategyUpdate = 0;
  let threatLevel = 0; // 0-1: How threatened the overlord feels
  let aggressionLevel = 0.5; // 0-1: How aggressive to be
  
  // Player patterns (actively tracked)
  const playerPatterns = {
    avgDamagePerSecond: 0,
    buildingDensity: 0, // How many buildings player has
    recentDeaths: 0, // Zombies killed recently
  };
  
  const combatHistory = []; // Recent combat events
  const strategyHistory = []; // Which strategies worked/failed
  
  // Advanced Learning System
  const strategyEffectiveness = new Map(); // strategy -> { attempts, successes, failures, avgProgress, lastUsed }
  const learnedStrategies = new Map(); // Custom strategies created by Overlord
  const experimentalTactics = []; // Novel approaches being tested
  const knowledgeBase = {
    effectiveApproaches: [], // What worked well
    ineffectiveApproaches: [], // What failed badly
    playerWeaknesses: [], // Discovered vulnerabilities
    optimalTimings: [], // Best times to attack
  };
  
  let isExperimenting = false;
  let currentExperiment = null;
  let learningPhase = 'OBSERVE'; // OBSERVE, ANALYZE, EXPERIMENT, EXPLOIT
  let totalBattles = 0;
  let victoriesEarned = 0;
  
  // Wave tracking
  let currentWave = 0;
  let waveStartTime = 0;
  let waveZombiesSpawned = 0;
  let waveZombiesKilled = 0;
  let waveStrategyAtStart = null;
  const waveHistory = []; // Track outcome of each wave
  
  // Terrain knowledge - cover positions
  const coverPositions = []; // Known cover spots (behind trees/stones)
  const coverUsageStats = new Map(); // Track effectiveness of cover positions
  const coverCache = new Map(); // Cache nearest cover for zombies (zombieEid -> {cover, timestamp})
  const COVER_CACHE_DURATION = 3000; // Cache cover lookups for 3 seconds
  let lastTerrainScan = 0;
  const TERRAIN_SCAN_INTERVAL = 10000; // Scan terrain every 10 seconds
  
  // Spawn control - Dynamic distance based on base size
  const BASE_MIN_SPAWN_DISTANCE = tileSize * 20; // Base minimum (20 tiles)
  const MAX_BASE_EXTENSION = tileSize * 20; // Maximum additional distance from base size (20 tiles)
  const MAX_SPAWN_DISTANCE = tileSize * 35; // Maximum distance from stash
  let currentSpawnPlan = null; // Current wave spawn plan
  let cachedMinSpawnDistance = BASE_MIN_SPAWN_DISTANCE; // Cached dynamic minimum distance
  let lastBaseDistanceCheck = 0;
  const BASE_DISTANCE_CHECK_INTERVAL = 5000; // Recalculate every 5 seconds
  
  // World bounds (with safety margin to prevent OOB spawns)
  const WORLD_MIN_X = 0;
  const WORLD_MIN_Y = 0;
  const WORLD_MAX_X = worldSize.w;
  const WORLD_MAX_Y = worldSize.h;
  const BOUNDS_MARGIN = tileSize * 2; // 2 tiles safety margin from edge
  
  // Persistent storage
  const STORAGE_KEY = 'zombs_overlord_memory';
  const CURRENT_VERSION = 2; // Increment when making breaking changes
  
  // Strategic Commands
  const activeCommands = new Map(); // zombieEid -> command
  
  /**
   * Strategic Commands the Overlord can issue
   */
  const Commands = {
    ATTACK_TARGET: 'attack_target', // Direct assault on target
    HOLD_POSITION: 'hold_position', // Defensive stance
    FLANK_LEFT: 'flank_left', // Attack from left
    FLANK_RIGHT: 'flank_right', // Attack from right
    RETREAT: 'retreat', // Fall back and regroup
    PROBE: 'probe', // Test defenses
    SACRIFICE: 'sacrifice', // Suicide run to create opening
    GUARD: 'guard', // Protect other zombies
    DISTRACT: 'distract', // Draw player attention (feint)
    TAKE_COVER: 'take_cover', // Move to cover behind nature objects
    ADVANCE_COVER_TO_COVER: 'advance_cover', // Move from cover to cover
    STEALTH_ADVANCE: 'stealth_advance', // Move slowly using cover
    COORDINATE_STRIKE: 'coordinate_strike', // Wait then strike simultaneously
    BYPASS_ROUTE: 'bypass_route', // Take wide route around defenses
    REAR_ASSAULT: 'rear_assault', // Attack from behind target
    FRONTAL_FIX: 'frontal_fix', // Engage frontally to fix enemy position
  };
  
  /**
   * Strategies the Overlord can employ
   */
  const Strategies = {
    PROBE: {
      name: 'Probing Defenses',
      description: 'Send small groups to test player defenses',
      aggression: 0.3,
      primaryTarget: 'stash',
      tactics: ['send scouts', 'test weakpoints', 'gather intel'],
      military: false
    },
    PRESSURE: {
      name: 'Sustained Pressure',
      description: 'Constant attacks to wear down defenses',
      aggression: 0.6,
      primaryTarget: 'stash',
      tactics: ['continuous waves', 'no respite', 'force mistakes'],
      military: false
    },
    OVERWHELM: {
      name: 'Overwhelming Force',
      description: 'Mass assault with all available forces',
      aggression: 0.9,
      primaryTarget: 'stash',
      tactics: ['all-out attack', 'ignore losses', 'break through'],
      military: false
    },
    FLANK: {
      name: 'Flanking Maneuver',
      description: 'Attack from multiple angles simultaneously',
      aggression: 0.7,
      primaryTarget: 'stash',
      tactics: ['split forces', 'surround', 'divide attention'],
      military: true
    },
    HUNT: {
      name: 'Hunter Protocol',
      description: 'Actively hunt and kill the player',
      aggression: 0.8,
      primaryTarget: 'player',
      tactics: ['chase player', 'cut off escape', 'corner target'],
      military: false
    },
    RETREAT: {
      name: 'Tactical Retreat',
      description: 'Fall back and regroup for next assault',
      aggression: 0.2,
      primaryTarget: null,
      tactics: ['preserve forces', 'regroup', 'plan next move'],
      military: true
    },
    // Advanced Military Strategies
    STEALTH_INFILTRATION: {
      name: 'Stealth Infiltration',
      description: 'Sneak attack using cover and distraction',
      aggression: 0.5,
      primaryTarget: 'stash',
      tactics: ['use cover', 'move silently', 'avoid detection', 'strike suddenly'],
      military: true,
      requiresCover: true
    },
    DIRECT_ACTION_RAID: {
      name: 'Direct Action Raid',
      description: 'Swift, overwhelming strike on key target',
      aggression: 0.85,
      primaryTarget: 'stash',
      tactics: ['speed over stealth', 'overwhelming force', 'extract quickly'],
      military: true,
      requiresCoordination: true
    },
    FEINT_AND_STRIKE: {
      name: 'Feint and Strike',
      description: 'Distraction force draws attention, main force strikes elsewhere',
      aggression: 0.75,
      primaryTarget: 'stash',
      tactics: ['create distraction', 'misdirect enemy', 'exploit opening'],
      military: true,
      requiresCoordination: true
    },
    PINCER_MOVEMENT: {
      name: 'Pincer Movement',
      description: 'Envelop target from multiple directions simultaneously',
      aggression: 0.8,
      primaryTarget: 'stash',
      tactics: ['coordinate timing', 'converge from sides', 'trap enemy'],
      military: true,
      requiresCoordination: true
    },
    HAMMER_AND_ANVIL: {
      name: 'Hammer and Anvil',
      description: 'One force fixes enemy, another crushes from behind',
      aggression: 0.85,
      primaryTarget: 'stash',
      tactics: ['frontal engagement', 'rear assault', 'crushing blow'],
      military: true,
      requiresCoordination: true
    },
    RECONNAISSANCE_FORCE: {
      name: 'Reconnaissance in Force',
      description: 'Aggressive probing to force enemy to reveal positions',
      aggression: 0.4,
      primaryTarget: 'stash',
      tactics: ['aggressive probing', 'force reaction', 'gather intelligence'],
      military: true
    },
    DEEP_STRIKE: {
      name: 'Deep Strike',
      description: 'Bypass defenses to attack rear objectives',
      aggression: 0.7,
      primaryTarget: 'stash',
      tactics: ['bypass defenses', 'hit rear targets', 'create chaos'],
      military: true,
      requiresCover: true
    }
  };
  
  /**
   * Migrate old memory format to current version
   */
  function migrateMemory(memory) {
    const oldVersion = memory.version || 1;
    
    if (oldVersion === CURRENT_VERSION) {
      return memory; // Already current version
    }
    
    if (LOGGER_DEV) {
      console.log(`[OVERLORD] 🔄 Migrating memory from v${oldVersion} to v${CURRENT_VERSION}`);
    }
    
    // Migration v1 -> v2: Add any new fields
    if (oldVersion === 1) {
      // Ensure new fields exist with defaults
      memory.version = 2;
      memory.adaptiveFlags = memory.adaptiveFlags || {
        newContentDetected: false,
        unknownStrategiesEncountered: []
      };
    }
    
    // Future migrations: Add more if-blocks for v2->v3, etc.
    
    return memory;
  }
  
  /**
   * Validate and clean memory data to handle new content
   */
  function validateMemory(memory) {
    // Remove strategies that no longer exist in current game version
    if (memory.strategyEffectiveness) {
      const validStrategies = Object.keys(Strategies);
      memory.strategyEffectiveness = memory.strategyEffectiveness.filter(
        ([name]) => validStrategies.includes(name) || name.startsWith('LEARNED_')
      );
    }
    
    // Add missing strategies (new content added to game)
    const existingStrategies = new Set(
      (memory.strategyEffectiveness || []).map(([name]) => name)
    );
    for (const strategyName in Strategies) {
      if (!existingStrategies.has(strategyName)) {
        if (LOGGER_DEV) {
          console.log(`[OVERLORD] 🆕 New strategy detected: ${strategyName}`);
        }
        // Will be initialized with default stats
      }
    }
    
    // Validate learned strategies have valid structure
    if (memory.learnedStrategies) {
      memory.learnedStrategies = memory.learnedStrategies.filter(([name, strategy]) => {
        return strategy.name && strategy.tactics && strategy.aggression !== undefined;
      });
    }
    
    return memory;
  }
  
  /**
   * Save Overlord's memory to localStorage with quota handling
   */
  function saveMemory(isRetry = false) {
    try {
      const memory = {
        version: CURRENT_VERSION,
        timestamp: Date.now(),
        
        // Learning data
        strategyEffectiveness: Array.from(strategyEffectiveness.entries()),
        learnedStrategies: Array.from(learnedStrategies.entries()),
        knowledgeBase: {
          effectiveApproaches: knowledgeBase.effectiveApproaches,
          ineffectiveApproaches: knowledgeBase.ineffectiveApproaches,
          playerWeaknesses: knowledgeBase.playerWeaknesses,
          optimalTimings: knowledgeBase.optimalTimings
        },
        
        // Progress tracking
        learningPhase,
        totalBattles,
        victoriesEarned,
        
        // Recent history (last 20 waves)
        waveHistory: waveHistory.slice(-20),
        strategyHistory: strategyHistory.slice(-30),
        
        // Player patterns
        playerPatterns: {
          avgDamagePerSecond: playerPatterns.avgDamagePerSecond,
          buildingDensity: playerPatterns.buildingDensity,
          recentDeaths: playerPatterns.recentDeaths
        }
      };
      
      localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
      
      if (LOGGER_DEV) {
        console.log(`[OVERLORD] 💾 Memory saved: ${totalBattles} battles, Phase: ${learningPhase}`);
      }
    } catch (error) {
      if (error.name === 'QuotaExceededError' && !isRetry) {
        console.warn('[OVERLORD] localStorage quota exceeded, trimming data...');
        // Trim history to make room
        waveHistory.length = Math.min(10, waveHistory.length);
        strategyHistory.length = Math.min(15, strategyHistory.length);
        knowledgeBase.effectiveApproaches = knowledgeBase.effectiveApproaches.slice(-10);
        knowledgeBase.ineffectiveApproaches = knowledgeBase.ineffectiveApproaches.slice(-10);
        // Retry once
        saveMemory(true);
      } else {
        console.warn('[OVERLORD] Failed to save memory:', error);
      }
    }
  }
  
  /**
   * Load Overlord's memory from localStorage
   */
  function loadMemory() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return false;
      
      let memory = JSON.parse(stored);
      
      // Migrate to current version if needed
      memory = migrateMemory(memory);
      
      // Validate and clean data for new content
      memory = validateMemory(memory);
      
      // Restore strategy effectiveness
      if (memory.strategyEffectiveness) {
        strategyEffectiveness.clear();
        for (const [name, stats] of memory.strategyEffectiveness) {
          strategyEffectiveness.set(name, stats);
        }
      }
      
      // Restore learned strategies
      if (memory.learnedStrategies) {
        learnedStrategies.clear();
        for (const [name, strategy] of memory.learnedStrategies) {
          learnedStrategies.set(name, strategy);
        }
      }
      
      // Restore knowledge base
      if (memory.knowledgeBase) {
        knowledgeBase.effectiveApproaches = memory.knowledgeBase.effectiveApproaches || [];
        knowledgeBase.ineffectiveApproaches = memory.knowledgeBase.ineffectiveApproaches || [];
        knowledgeBase.playerWeaknesses = memory.knowledgeBase.playerWeaknesses || [];
        knowledgeBase.optimalTimings = memory.knowledgeBase.optimalTimings || [];
      }
      
      // Restore progress
      if (memory.learningPhase) learningPhase = memory.learningPhase;
      if (memory.totalBattles) totalBattles = memory.totalBattles;
      if (memory.victoriesEarned) victoriesEarned = memory.victoriesEarned;
      
      // Restore history
      if (memory.waveHistory) {
        waveHistory.length = 0;
        waveHistory.push(...memory.waveHistory);
      }
      if (memory.strategyHistory) {
        strategyHistory.length = 0;
        strategyHistory.push(...memory.strategyHistory);
      }
      
      // Restore player patterns
      if (memory.playerPatterns) {
        playerPatterns.avgDamagePerSecond = memory.playerPatterns.avgDamagePerSecond || 0;
        playerPatterns.buildingDensity = memory.playerPatterns.buildingDensity || 0;
        playerPatterns.recentDeaths = memory.playerPatterns.recentDeaths || 0;
      }
      
      if (LOGGER_DEV) {
        console.log(`[OVERLORD] 💾 Memory loaded: ${totalBattles} battles, Phase: ${learningPhase}`);
        console.log(`[OVERLORD] 🎓 Learned strategies: ${learnedStrategies.size}`);
        console.log(`[OVERLORD] 📚 Knowledge: ${knowledgeBase.effectiveApproaches.length} effective, ${knowledgeBase.ineffectiveApproaches.length} ineffective`);
      }
      
      return true;
    } catch (error) {
      console.warn('[OVERLORD] Failed to load memory:', error);
      return false;
    }
  }
  
  /**
   * Clear Overlord's memory (reset learning)
   */
  function clearMemory() {
    try {
      localStorage.removeItem(STORAGE_KEY);
      
      // Reset all learning data
      strategyEffectiveness.clear();
      learnedStrategies.clear();
      knowledgeBase.effectiveApproaches = [];
      knowledgeBase.ineffectiveApproaches = [];
      knowledgeBase.playerWeaknesses = [];
      knowledgeBase.optimalTimings = [];
      learningPhase = 'OBSERVE';
      totalBattles = 0;
      victoriesEarned = 0;
      waveHistory.length = 0;
      strategyHistory.length = 0;
      
      if (LOGGER_DEV) {
        console.log('[OVERLORD] 🧹 Memory cleared - Learning reset');
      }
    } catch (error) {
      console.warn('[OVERLORD] Failed to clear memory:', error);
    }
  }
  
  /**
   * Initialize strategy effectiveness tracking
   */
  function initializeStrategyTracking() {
    // Try to load saved memory first
    const loaded = loadMemory();
    
    if (loaded) {
      // Memory loaded - Overlord remembers!
      if (LOGGER_DEV) {
        console.log(`[OVERLORD] 🧠 Awakening with ${totalBattles} battles of experience...`);
      }
    } else {
      // No memory - fresh start
      if (LOGGER_DEV) {
        console.log('[OVERLORD] 🧠 Fresh awakening - No previous memories');
      }
    }
    
    // Ensure all base strategies have tracking entries
    for (const strategyName in Strategies) {
      if (!strategyEffectiveness.has(strategyName)) {
        strategyEffectiveness.set(strategyName, {
          attempts: 0,
          successes: 0,
          failures: 0,
          avgProgress: 0,
          lastUsed: 0,
          damageDealt: 0,
          zombiesLost: 0
        });
      }
    }
  }
  
  /**
   * Record outcome of a strategy
   */
  function recordStrategyOutcome(strategy, success, progress, damageDealt = 0, zombiesLost = 0) {
    const stats = strategyEffectiveness.get(strategy);
    if (!stats) return;
    
    stats.attempts++;
    if (success) {
      stats.successes++;
    } else {
      stats.failures++;
    }
    
    // Running average of progress
    stats.avgProgress = (stats.avgProgress * (stats.attempts - 1) + progress) / stats.attempts;
    stats.damageDealt += damageDealt;
    stats.zombiesLost += zombiesLost;
    stats.lastUsed = performance.now();
    
    // Store in strategy history
    strategyHistory.push({
      strategy,
      success,
      progress,
      timestamp: performance.now(),
      zombiesLost,
      damageDealt
    });
    
    // Keep history manageable
    if (strategyHistory.length > 50) {
      strategyHistory.shift();
    }
    
    if (LOGGER_DEV) {
      const successRate = ((stats.successes / stats.attempts) * 100).toFixed(0);
      console.log(`[OVERLORD] 📊 ${strategy} recorded: ${success ? 'SUCCESS' : 'FAILURE'} (${successRate}% win rate, ${stats.attempts} attempts)`);
    }
  }
  
  /**
   * Analyze which strategies are working
   */
  function analyzeStrategicEffectiveness() {
    const effectiveness = [];
    
    for (const [strategy, stats] of strategyEffectiveness.entries()) {
      if (stats.attempts === 0) continue;
      
      // Clean up invalid strategies (removed in game update)
      if (!isValidStrategy(strategy)) {
        if (LOGGER_DEV && Math.random() < 0.05) {
          console.log(`[OVERLORD] ⚠️ Removing obsolete strategy: ${strategy}`);
        }
        strategyEffectiveness.delete(strategy);
        continue;
      }
      
      const successRate = stats.successes / stats.attempts;
      const efficiency = stats.damageDealt / Math.max(1, stats.zombiesLost);
      const recentUse = performance.now() - stats.lastUsed < 60000; // Used in last minute
      
      const score = (successRate * 0.5) + (stats.avgProgress * 0.3) + (efficiency * 0.2);
      
      effectiveness.push({
        strategy,
        score,
        successRate,
        attempts: stats.attempts,
        avgProgress: stats.avgProgress,
        efficiency
      });
    }
    
    // Sort by effectiveness score
    effectiveness.sort((a, b) => b.score - a.score);
    
    return effectiveness;
  }
  
  /**
   * Create a new experimental strategy by combining successful tactics
   */
  function createExperimentalStrategy(name) {
    // Analyze what's working
    const effectiveness = analyzeStrategicEffectiveness();
    
    if (effectiveness.length < 2) return null;
    
    // Take best tactics from top 2 strategies
    const best1 = Strategies[effectiveness[0].strategy];
    const best2 = Strategies[effectiveness[1].strategy];
    
    if (!best1 || !best2) return null;
    
    // Combine tactics
    const combinedTactics = [
      ...best1.tactics.slice(0, 2),
      ...best2.tactics.slice(0, 1)
    ];
    
    // Average aggression with slight randomization
    const avgAggression = (best1.aggression + best2.aggression) / 2;
    const aggression = Math.min(1, Math.max(0, avgAggression + (Math.random() - 0.5) * 0.2));
    
    // Choose target based on what's working
    const primaryTarget = effectiveness[0].successRate > 0.5 ? best1.primaryTarget : best2.primaryTarget;
    
    const newStrategy = {
      name: name || `Adaptive Strategy ${learnedStrategies.size + 1}`,
      description: `Learned strategy combining ${best1.name} and ${best2.name}`,
      aggression,
      primaryTarget,
      tactics: combinedTactics,
      experimental: true,
      createdAt: performance.now(),
      basedOn: [effectiveness[0].strategy, effectiveness[1].strategy]
    };
    
    learnedStrategies.set(name || `LEARNED_${learnedStrategies.size}`, newStrategy);
    
    if (LOGGER_DEV) {
      console.log(`[OVERLORD] 🧪 Created new strategy: "${newStrategy.name}"`);
      console.log(`[OVERLORD] Based on: ${newStrategy.basedOn.join(' + ')}`);
      console.log(`[OVERLORD] Tactics: ${newStrategy.tactics.join(', ')}`);
    }
    
    return newStrategy;
  }
  
  /**
   * Start an experiment with a novel tactic
   */
  function beginExperiment(experimentType) {
    isExperimenting = true;
    currentExperiment = {
      type: experimentType,
      startTime: performance.now(),
      startZombieCount: 0,
      startThreat: threatLevel,
      observations: [],
      hypothesis: null,
      conclusion: null
    };
    
    switch (experimentType) {
      case 'REVERSE_TACTIC':
        currentExperiment.hypothesis = 'Try opposite of what normally works';
        break;
      case 'RANDOM_CHAOS':
        currentExperiment.hypothesis = 'Random unpredictable behavior confuses player';
        break;
      case 'PATIENCE':
        currentExperiment.hypothesis = 'Waiting and building forces leads to victory';
        break;
      case 'AGGRESSION':
        currentExperiment.hypothesis = 'Maximum aggression overwhelms defenses';
        break;
    }
    
    if (LOGGER_DEV) {
      console.log(`[OVERLORD] 🔬 Beginning experiment: ${experimentType}`);
      console.log(`[OVERLORD] Hypothesis: ${currentExperiment.hypothesis}`);
    }
  }
  
  /**
   * Record observation during experiment
   */
  function recordObservation(observation) {
    if (!isExperimenting || !currentExperiment) return;
    
    currentExperiment.observations.push({
      timestamp: performance.now(),
      ...observation
    });
  }
  
  /**
   * Conclude experiment and learn from results
   */
  function concludeExperiment(success) {
    if (!isExperimenting || !currentExperiment) return;
    
    const duration = performance.now() - currentExperiment.startTime;
    const observations = currentExperiment.observations.length;
    
    currentExperiment.conclusion = success ? 'VALIDATED' : 'REJECTED';
    
    if (success) {
      // Learn from successful experiment
      knowledgeBase.effectiveApproaches.push({
        type: currentExperiment.type,
        hypothesis: currentExperiment.hypothesis,
        observations: currentExperiment.observations.slice(-5), // Keep last 5
        learnedAt: performance.now()
      });
      
      // Create a new strategy based on this learning
      if (Math.random() < 0.5) {
        createExperimentalStrategy(`Experimental ${currentExperiment.type}`);
      }
    } else {
      // Learn what NOT to do
      knowledgeBase.ineffectiveApproaches.push({
        type: currentExperiment.type,
        hypothesis: currentExperiment.hypothesis,
        learnedAt: performance.now()
      });
    }
    
    if (LOGGER_DEV) {
      console.log(`[OVERLORD] 🔬 Experiment concluded: ${currentExperiment.conclusion}`);
      console.log(`[OVERLORD] Duration: ${(duration / 1000).toFixed(1)}s, Observations: ${observations}`);
      if (success) {
        console.log(`[OVERLORD] ✅ Learning integrated into knowledge base`);
      } else {
        console.log(`[OVERLORD] ❌ Approach marked as ineffective`);
      }
    }
    
    // Keep knowledge base manageable
    if (knowledgeBase.effectiveApproaches.length > 20) {
      knowledgeBase.effectiveApproaches.shift();
    }
    if (knowledgeBase.ineffectiveApproaches.length > 20) {
      knowledgeBase.ineffectiveApproaches.shift();
    }
    
    isExperimenting = false;
    currentExperiment = null;
  }
  
  /**
   * Determine learning phase based on experience
   */
  function updateLearningPhase() {
    if (totalBattles < 3) {
      learningPhase = 'OBSERVE';
    } else if (totalBattles < 10) {
      learningPhase = 'ANALYZE';
    } else if (totalBattles < 20) {
      learningPhase = 'EXPERIMENT';
    } else {
      // Occasionally experiment even when exploiting (every 10 battles, 20% chance)
      if (totalBattles % 10 === 0 && Math.random() < 0.2) {
        learningPhase = 'EXPERIMENT';
      } else {
        learningPhase = 'EXPLOIT';
      }
    }
  }
  
  /**
   * Notify Overlord that a wave has started
   */
  function onWaveStart(waveNumber, totalZombies) {
    currentWave = waveNumber;
    waveStartTime = performance.now();
    waveZombiesSpawned = 0;
    waveZombiesKilled = 0;
    
    // ADVANCED AI: Use sophisticated strategy selection after wave 3
    if (waveNumber > 3) {
      currentStrategy = chooseAdvancedStrategy();
    }
    
    waveStrategyAtStart = currentStrategy;
    
    // Plan spawn locations for this wave
    if (totalZombies) {
      planWaveSpawns(waveNumber, totalZombies, currentStrategy);
    }
    
    if (LOGGER_DEV) {
      console.log(`[OVERLORD] 🌊 Wave ${waveNumber} begins - Strategy: ${currentStrategy}`);
      console.log(`[OVERLORD] Learning Phase: ${learningPhase}, Total Experience: ${totalBattles} battles`);
      console.log(`[OVERLORD] Aggression Level: ${(aggressionLevel * 100).toFixed(0)}%`);
    }
  }
  
  /**
   * Notify Overlord that a zombie was spawned (part of wave)
   */
  function onZombieSpawned(eid, waveNumber) {
    if (waveNumber === currentWave) {
      waveZombiesSpawned++;
    }
  }
  
  /**
   * Notify Overlord that a zombie was killed (part of wave)
   */
  function onZombieKilled(eid, waveNumber) {
    if (waveNumber === currentWave) {
      waveZombiesKilled++;
      
      // Record for learning
      recordCombatEvent({
        type: 'zombie_killed',
        eid,
        wave: waveNumber,
        strategy: currentStrategy
      });
    }
  }
  
  /**
   * Notify Overlord that a wave has completed
   */
  function onWaveComplete(waveNumber, stats) {
    const waveDuration = performance.now() - waveStartTime;
    const survivalRate = waveZombiesSpawned > 0 ? waveZombiesKilled / waveZombiesSpawned : 0;
    const success = survivalRate < 0.5; // Success if <50% killed (more zombies survived)
    
    // Calculate progress (how close we got to killing player/stash)
    const progress = Math.max(0, 1 - survivalRate);
    
    // Record wave outcome
    const waveOutcome = {
      wave: waveNumber,
      strategy: waveStrategyAtStart,
      success,
      progress,
      zombiesSpawned: waveZombiesSpawned,
      zombiesKilled: waveZombiesKilled,
      survivalRate,
      duration: waveDuration,
      timestamp: performance.now()
    };
    
    waveHistory.push(waveOutcome);
    
    // Keep history manageable
    if (waveHistory.length > 50) {
      waveHistory.shift();
    }
    
    // Record strategy outcome for this wave
    if (waveStrategyAtStart) {
      recordStrategyOutcome(
        waveStrategyAtStart,
        success,
        progress,
        waveZombiesKilled * 10, // Estimate damage dealt
        waveZombiesSpawned - waveZombiesKilled // Zombies lost
      );
    }
    
    if (LOGGER_DEV) {
      console.log(`[OVERLORD] 🌊 Wave ${waveNumber} ended - ${success ? '✅ SUCCESS' : '❌ DEFEAT'}`);
      console.log(`[OVERLORD] Strategy: ${waveStrategyAtStart}, Survival: ${(survivalRate * 100).toFixed(0)}%, Progress: ${(progress * 100).toFixed(0)}%`);
      console.log(`[OVERLORD] Spawned: ${waveZombiesSpawned}, Killed: ${waveZombiesKilled}, Duration: ${(waveDuration / 1000).toFixed(1)}s`);
      
      if (success) {
        console.log(`[OVERLORD] 🎓 Learning: ${waveStrategyAtStart} was effective this wave`);
      } else {
        console.log(`[OVERLORD] 📚 Learning: ${waveStrategyAtStart} needs improvement`);
      }
    }
    
    // Increment battle counter (each wave is a battle)
    totalBattles++;
    if (success) victoriesEarned++;
    
    // Update learning phase
    updateLearningPhase();
    
    // After wave ends, analyze and potentially create new strategies
    if (totalBattles % 5 === 0 && learningPhase !== 'OBSERVE') {
      const effectiveness = analyzeStrategicEffectiveness();
      if (effectiveness.length >= 2) {
        if (LOGGER_DEV) {
          console.log(`[OVERLORD] 📊 Analysis after ${totalBattles} battles:`);
          effectiveness.slice(0, 3).forEach((e, i) => {
            console.log(`  ${i + 1}. ${e.strategy}: ${(e.successRate * 100).toFixed(0)}% success (${e.attempts} attempts)`);
          });
        }
      }
    }
    
    // Save memory periodically (every 5 waves to avoid performance hit)
    if (waveNumber % 5 === 0 || success) {
      saveMemory();
    }
  }
  
  // ===== ADVANCED AI SYSTEMS =====
  
  /**
   * ADVANCED: Analyze player's defensive layout for weaknesses
   * Returns array of defensive gaps that can be exploited
   */
  function analyzeDefensiveWeaknesses() {
    const stash = getGoldStash();
    if (!stash || !queryNearby) return [];
    
    const weaknesses = [];
    const scanRadius = tileSize * 30; // Scan 30 tiles around stash
    const nearbyEntities = queryNearby(stash.x, stash.y, scanRadius);
    
    if (!Array.isArray(nearbyEntities)) return weaknesses;
    
    // Find all defensive buildings
    const defenses = nearbyEntities.filter(e => {
      const kind = e.kind;
      return kind === 'arrowtower' || kind === 'bombtower' || kind === 'cannontower' ||
             kind === 'magetower' || kind === 'meleetower' || kind === 'wall';
    });
    
    // Analyze coverage by direction (8 cardinal/diagonal directions)
    const directions = [
      { angle: 0, name: 'east', coverage: 0 },
      { angle: Math.PI/4, name: 'northeast', coverage: 0 },
      { angle: Math.PI/2, name: 'north', coverage: 0 },
      { angle: 3*Math.PI/4, name: 'northwest', coverage: 0 },
      { angle: Math.PI, name: 'west', coverage: 0 },
      { angle: 5*Math.PI/4, name: 'southwest', coverage: 0 },
      { angle: 3*Math.PI/2, name: 'south', coverage: 0 },
      { angle: 7*Math.PI/4, name: 'southeast', coverage: 0 }
    ];
    
    // Score each direction based on defensive coverage
    for (const dir of directions) {
      const testX = stash.x + Math.cos(dir.angle) * tileSize * 15;
      const testY = stash.y + Math.sin(dir.angle) * tileSize * 15;
      
      // Count defenses in this direction
      for (const defense of defenses) {
        const defAngle = Math.atan2(defense.y - stash.y, defense.x - stash.x);
        const angleDiff = Math.abs(defAngle - dir.angle);
        
        // If defense is in this direction quadrant
        if (angleDiff < Math.PI/4 || angleDiff > 7*Math.PI/4) {
          const distToDefense = Math.hypot(defense.x - stash.x, defense.y - stash.y);
          const coverageValue = defense.kind === 'wall' ? 0.5 : 1.0;
          dir.coverage += coverageValue / (distToDefense / (tileSize * 10));
        }
      }
    }
    
    // Identify weak directions (low coverage)
    const avgCoverage = directions.reduce((sum, d) => sum + d.coverage, 0) / directions.length;
    
    for (const dir of directions) {
      if (dir.coverage < avgCoverage * 0.6) {
        // This is a weak direction
        const attackX = stash.x + Math.cos(dir.angle) * tileSize * 25;
        const attackY = stash.y + Math.sin(dir.angle) * tileSize * 25;
        
        weaknesses.push({
          direction: dir.name,
          angle: dir.angle,
          coverage: dir.coverage,
          severity: 1 - (dir.coverage / (avgCoverage || 1)),
          attackPosition: { x: attackX, y: attackY },
          description: `${dir.name} side has weak defenses`
        });
      }
    }
    
    // Sort by severity (most vulnerable first)
    weaknesses.sort((a, b) => b.severity - a.severity);
    
    if (LOGGER_DEV && weaknesses.length > 0) {
      console.log(`[OVERLORD] 🎯 Detected ${weaknesses.length} defensive weaknesses:`);
      weaknesses.slice(0, 3).forEach(w => {
        console.log(`[OVERLORD]   - ${w.direction}: ${(w.severity * 100).toFixed(0)}% vulnerable`);
      });
    }
    
    return weaknesses;
  }
  
  /**
   * ADVANCED: Calculate optimal attack vector based on multiple factors
   * Returns best angle to spawn zombies for maximum effectiveness
   */
  function calculateOptimalAttackVector() {
    const stash = getGoldStash();
    const player = getPlayer();
    if (!stash) return Math.random() * Math.PI * 2;
    
    const weaknesses = analyzeDefensiveWeaknesses();
    
    // If we found significant weaknesses, exploit them
    if (weaknesses.length > 0 && weaknesses[0].severity > 0.4) {
      if (LOGGER_DEV) {
        console.log(`[OVERLORD] 🎯 Exploiting weak ${weaknesses[0].direction} side (${(weaknesses[0].severity * 100).toFixed(0)}% vulnerable)`);
      }
      return weaknesses[0].angle;
    }
    
    // If player is visible and far from stash, attack from their direction
    if (player && stash) {
      const playerDist = Math.hypot(player.x - stash.x, player.y - stash.y);
      if (playerDist > tileSize * 15) {
        const playerAngle = Math.atan2(player.y - stash.y, player.x - stash.x);
        if (LOGGER_DEV) {
          console.log(`[OVERLORD] 🎯 Player is isolated - attacking from their direction`);
        }
        return playerAngle;
      }
    }
    
    // Default: random with bias toward known effective angles
    return Math.random() * Math.PI * 2;
  }
  
  /**
   * ADVANCED: Predict player's likely position in next few seconds
   * Used for coordinated attacks and cut-off maneuvers
   */
  function predictPlayerPosition(secondsAhead = 3) {
    const player = getPlayer();
    if (!player) return null;
    
    // Simple prediction: assume player continues current trajectory
    // In a real implementation, this could use velocity or recent movement history
    return {
      x: player.x,
      y: player.y,
      confidence: 0.5 // Low confidence without velocity data
    };
  }
  
  /**
   * ADVANCED: Assess threat level from player's buildings
   * Returns threat score 0-1 (higher = more dangerous)
   */
  function assessBuildingThreat() {
    const stash = getGoldStash();
    if (!stash || !queryNearby) return 0;
    
    const scanRadius = tileSize * 30;
    const nearbyEntities = queryNearby(stash.x, stash.y, scanRadius);
    
    if (!Array.isArray(nearbyEntities)) return 0;
    
    let threatScore = 0;
    const threatValues = {
      arrowtower: 1.0,
      bombtower: 1.5,
      cannontower: 2.0,
      magetower: 1.8,
      meleetower: 0.8,
      wall: 0.3,
      goldmine: 0.1
    };
    
    for (const entity of nearbyEntities) {
      const threat = threatValues[entity.kind] || 0;
      if (threat > 0) {
        // Closer buildings are more threatening
        const dist = Math.hypot(entity.x - stash.x, entity.y - stash.y);
        const distanceMultiplier = Math.max(0.3, 1 - (dist / (tileSize * 30)));
        threatScore += threat * distanceMultiplier;
      }
    }
    
    // Normalize to 0-1 range (assuming max threat ~20)
    const normalized = Math.min(1, threatScore / 20);
    
    if (LOGGER_DEV && totalBattles % 3 === 0) {
      console.log(`[OVERLORD] ⚔️ Building threat level: ${(normalized * 100).toFixed(0)}%`);
    }
    
    return normalized;
  }
  
  /**
   * ADVANCED: Choose strategy with sophisticated multi-factor analysis
   * Much smarter than previous simple rules
   */
  function chooseAdvancedStrategy() {
    const stash = getGoldStash();
    const player = getPlayer();
    
    if (!stash) return 'PRESSURE';
    
    // Multi-factor analysis
    const buildingThreat = assessBuildingThreat();
    const weaknesses = analyzeDefensiveWeaknesses();
    const hasSignificantWeakness = weaknesses.length > 0 && weaknesses[0].severity > 0.5;
    
    // Historical performance analysis
    const recentWaves = waveHistory.slice(-5);
    const recentSuccessRate = recentWaves.length > 0 
      ? recentWaves.filter(w => w.success).length / recentWaves.length 
      : 0;
    
    const avgSurvivalRate = recentWaves.length > 0
      ? recentWaves.reduce((sum, w) => sum + w.survivalRate, 0) / recentWaves.length
      : 0.5;
    
    // Adaptive aggression based on performance
    if (recentSuccessRate > 0.6) {
      aggressionLevel = Math.min(1, aggressionLevel + 0.1);
    } else if (recentSuccessRate < 0.3) {
      aggressionLevel = Math.max(0.3, aggressionLevel - 0.1);
    }
    
    // Decision tree with sophisticated logic
    
    // If we're getting destroyed, be more cautious
    if (avgSurvivalRate > 0.8 && buildingThreat > 0.7) {
      if (LOGGER_DEV) {
        console.log(`[OVERLORD] 🛡️ Heavy casualties and strong defenses - using PROBE to test`);
      }
      return 'PROBE';
    }
    
    // If we found a major weakness, exploit it aggressively
    if (hasSignificantWeakness && currentWave > 3) {
      if (LOGGER_DEV) {
        console.log(`[OVERLORD] 🎯 Major weakness detected - EXPLOITING with FLANK`);
      }
      return 'FLANK';
    }
    
    // If we're doing well, keep pressure up
    if (recentSuccessRate > 0.5 && aggressionLevel > 0.6) {
      if (LOGGER_DEV) {
        console.log(`[OVERLORD] 💪 Winning streak - increasing pressure with OVERWHELM`);
      }
      return 'OVERWHELM';
    }
    
    // If buildings are weak but we're taking losses, use guerrilla tactics
    if (buildingThreat < 0.4 && avgSurvivalRate > 0.6) {
      if (LOGGER_DEV) {
        console.log(`[OVERLORD] 🌙 Weak defenses detected - using HUNT to apply pressure`);
      }
      return 'HUNT';
    }
    
    // Adaptive learning: use what's worked recently
    const strategyScores = new Map();
    for (const wave of recentWaves) {
      const score = strategyScores.get(wave.strategy) || { total: 0, count: 0 };
      score.total += wave.progress;
      score.count++;
      strategyScores.set(wave.strategy, score);
    }
    
    let bestStrategy = null;
    let bestScore = 0;
    for (const [strategy, data] of strategyScores) {
      const avgScore = data.total / data.count;
      if (avgScore > bestScore && data.count >= 2) {
        bestScore = avgScore;
        bestStrategy = strategy;
      }
    }
    
    if (bestStrategy && bestScore > 0.4) {
      if (LOGGER_DEV) {
        console.log(`[OVERLORD] 📊 Using proven strategy: ${bestStrategy} (score: ${bestScore.toFixed(2)})`);
      }
      return bestStrategy;
    }
    
    // Default: balanced pressure
    return 'PRESSURE';
  }
  
  /**
   * Calculate dynamic minimum spawn distance based on base size
   * Formula: 20 tiles + distance to furthest building (max +20 tiles)
   */
  function calculateMinSpawnDistance() {
    const now = performance.now();
    
    // Use cached value if recently calculated
    if (now - lastBaseDistanceCheck < BASE_DISTANCE_CHECK_INTERVAL) {
      return cachedMinSpawnDistance;
    }
    
    lastBaseDistanceCheck = now;
    
    const stash = getGoldStash();
    if (!stash || !queryNearby) {
      cachedMinSpawnDistance = BASE_MIN_SPAWN_DISTANCE;
      return cachedMinSpawnDistance;
    }
    
    // Query all entities in a large radius around stash
    const searchRadius = tileSize * 50; // Search up to 50 tiles
    const nearbyEntities = queryNearby(stash.x, stash.y, searchRadius);
    
    if (!Array.isArray(nearbyEntities) || nearbyEntities.length === 0) {
      cachedMinSpawnDistance = BASE_MIN_SPAWN_DISTANCE;
      return cachedMinSpawnDistance;
    }
    
    let maxBuildingDistance = 0;
    
    // Find furthest player-placed building from stash
    for (const entity of nearbyEntities) {
      if (!entity) continue;
      
      const kind = entity.kind;
      
      // Only count player-placed buildings (not trees, stones, zombies, etc.)
      const isBuilding = kind === 'wall' || kind === 'door' || kind === 'goldmine' || 
                        kind === 'arrowtower' || kind === 'bombtower' || kind === 'cannontower' ||
                        kind === 'magetower' || kind === 'meleetower' || kind === 'slowtrap';
      
      if (!isBuilding) continue;
      
      const dx = entity.x - stash.x;
      const dy = entity.y - stash.y;
      const distance = Math.hypot(dx, dy);
      
      if (distance > maxBuildingDistance) {
        maxBuildingDistance = distance;
      }
    }
    
    // Calculate dynamic minimum: 20 tiles + building distance (capped at +20 tiles)
    const baseExtension = Math.min(maxBuildingDistance, MAX_BASE_EXTENSION);
    const dynamicMinDistance = BASE_MIN_SPAWN_DISTANCE + baseExtension;
    
    cachedMinSpawnDistance = dynamicMinDistance;
    
    if (LOGGER_DEV && maxBuildingDistance > 0) {
      console.log(`[OVERLORD] 📏 Dynamic spawn distance: ${(dynamicMinDistance / tileSize).toFixed(1)} tiles (base: 20 + buildings: ${(baseExtension / tileSize).toFixed(1)})`);
    }
    
    return cachedMinSpawnDistance;
  }
  
  /**
   * Validate and correct spawn position to ensure it's within world bounds
   * AND maintains minimum distance from stash
   */
  function validateSpawnPosition(x, y, stashX, stashY) {
    // Get dynamic minimum spawn distance based on base size
    const MIN_SPAWN_DISTANCE = calculateMinSpawnDistance();
    
    // Check if position is within safe bounds
    const withinBounds = x >= (WORLD_MIN_X + BOUNDS_MARGIN) && 
                         x <= (WORLD_MAX_X - BOUNDS_MARGIN) &&
                         y >= (WORLD_MIN_Y + BOUNDS_MARGIN) && 
                         y <= (WORLD_MAX_Y - BOUNDS_MARGIN);
    
    // Check distance from stash
    const dx = x - stashX;
    const dy = y - stashY;
    const distToStash = Math.hypot(dx, dy);
    const validDistance = distToStash >= MIN_SPAWN_DISTANCE && distToStash <= MAX_SPAWN_DISTANCE;
    
    if (withinBounds && validDistance) {
      return { x, y, corrected: false };
    }
    
    // Position is invalid - need to correct it
    // Strategy: Find a valid spawn position by adjusting the angle while maintaining distance
    const originalDist = distToStash;
    const originalAngle = Math.atan2(dy, dx);
    
    // Try to find a valid position by adjusting the angle
    // Test angles in increments, starting from the original and spiraling outward
    const angleStep = Math.PI / 8; // 22.5 degree increments
    const maxAttempts = 16; // Full circle
    
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      // Alternate between positive and negative offsets
      const offset = Math.ceil(attempt / 2) * angleStep * (attempt % 2 === 0 ? 1 : -1);
      const testAngle = originalAngle + offset;
      
      const testX = stashX + Math.cos(testAngle) * originalDist;
      const testY = stashY + Math.sin(testAngle) * originalDist;
      
      // Check if this position is valid (within bounds AND correct distance)
      const testDist = Math.hypot(testX - stashX, testY - stashY);
      if (testX >= (WORLD_MIN_X + BOUNDS_MARGIN) && 
          testX <= (WORLD_MAX_X - BOUNDS_MARGIN) &&
          testY >= (WORLD_MIN_Y + BOUNDS_MARGIN) && 
          testY <= (WORLD_MAX_Y - BOUNDS_MARGIN) &&
          testDist >= MIN_SPAWN_DISTANCE && testDist <= MAX_SPAWN_DISTANCE) {
        
        if (LOGGER_DEV) {
          console.log(`[OVERLORD] ⚠️ Spawn position corrected: (${Math.round(x)}, ${Math.round(y)}) → (${Math.round(testX)}, ${Math.round(testY)})`);
        }
        
        return { x: testX, y: testY, corrected: true, reason: 'ANGLE_ADJUSTED' };
      }
    }
    
    // If no valid angle found at original distance, try different distances
    // Test multiple distance values between MIN and MAX
    const distanceTests = [MIN_SPAWN_DISTANCE, MIN_SPAWN_DISTANCE * 1.2, MIN_SPAWN_DISTANCE * 1.5, MAX_SPAWN_DISTANCE * 0.8];
    
    for (const testDist of distanceTests) {
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const offset = Math.ceil(attempt / 2) * angleStep * (attempt % 2 === 0 ? 1 : -1);
        const testAngle = originalAngle + offset;
        
        const testX = stashX + Math.cos(testAngle) * testDist;
        const testY = stashY + Math.sin(testAngle) * testDist;
        
        const actualDist = Math.hypot(testX - stashX, testY - stashY);
        if (testX >= (WORLD_MIN_X + BOUNDS_MARGIN) && 
            testX <= (WORLD_MAX_X - BOUNDS_MARGIN) &&
            testY >= (WORLD_MIN_Y + BOUNDS_MARGIN) && 
            testY <= (WORLD_MAX_Y - BOUNDS_MARGIN) &&
            actualDist >= MIN_SPAWN_DISTANCE && actualDist <= MAX_SPAWN_DISTANCE) {
          
          if (LOGGER_DEV) {
            console.log(`[OVERLORD] ⚠️ Spawn position corrected with adjusted distance: (${Math.round(x)}, ${Math.round(y)}) → (${Math.round(testX)}, ${Math.round(testY)}) dist=${Math.round(actualDist)}`);
          }
          
          return { x: testX, y: testY, corrected: true, reason: 'DISTANCE_AND_ANGLE_ADJUSTED' };
        }
      }
    }
    
    // Last resort: If stash is in a corner with no valid spawn positions,
    // find ANY valid position in the world that respects distance
    if (LOGGER_DEV) {
      console.warn(`[OVERLORD] ⚠️ Could not find valid spawn near original position (${Math.round(x)}, ${Math.round(y)}). Searching entire valid area...`);
    }
    
    // Try spawning from center of world at minimum distance
    const worldCenterX = (WORLD_MIN_X + WORLD_MAX_X) / 2;
    const worldCenterY = (WORLD_MIN_Y + WORLD_MAX_Y) / 2;
    
    // Try 8 cardinal/diagonal directions from stash at minimum distance
    const fallbackAngles = [0, Math.PI/4, Math.PI/2, 3*Math.PI/4, Math.PI, 5*Math.PI/4, 3*Math.PI/2, 7*Math.PI/4];
    for (const angle of fallbackAngles) {
      const testX = stashX + Math.cos(angle) * MIN_SPAWN_DISTANCE;
      const testY = stashY + Math.sin(angle) * MIN_SPAWN_DISTANCE;
      
      if (testX >= (WORLD_MIN_X + BOUNDS_MARGIN) && 
          testX <= (WORLD_MAX_X - BOUNDS_MARGIN) &&
          testY >= (WORLD_MIN_Y + BOUNDS_MARGIN) && 
          testY <= (WORLD_MAX_Y - BOUNDS_MARGIN)) {
        
        if (LOGGER_DEV) {
          console.log(`[OVERLORD] ✓ Found fallback position at (${Math.round(testX)}, ${Math.round(testY)})`);
        }
        
        return { x: testX, y: testY, corrected: true, reason: 'FALLBACK_CARDINAL' };
      }
    }
    
    // Absolute last resort: return null to skip this spawn point
    console.error(`[OVERLORD] ❌ CRITICAL: Cannot find valid spawn position for stash at (${Math.round(stashX)}, ${Math.round(stashY)}). Stash may be in impossible corner!`);
    return null;
  }
  
  /**
   * Plan where and how to spawn zombies for a wave
   */
  function planWaveSpawns(waveNumber, totalZombies, waveStrategy) {
    const stash = getGoldStash();
    if (!stash) return null;
    
    const stashX = stash.x;
    const stashY = stash.y;
    
    // ADVANCED AI: Analyze defenses and find optimal attack vectors
    const weaknesses = analyzeDefensiveWeaknesses();
    const optimalAngle = calculateOptimalAttackVector();
    const hasWeakness = weaknesses.length > 0 && weaknesses[0].severity > 0.3;
    
    // Determine number of spawn groups based on strategy
    let spawnGroups = [];
    
    switch (waveStrategy) {
      case 'PINCER_MOVEMENT':
      case 'HAMMER_AND_ANVIL':
        // ENHANCED: If we found weaknesses, bias toward them
        if (hasWeakness) {
          const weakAngle = weaknesses[0].angle;
          spawnGroups = [
            { direction: 'weak_side', percent: 0.50, angle: weakAngle },
            { direction: 'left_flank', percent: 0.25, angle: weakAngle - Math.PI/3 },
            { direction: 'right_flank', percent: 0.25, angle: weakAngle + Math.PI/3 }
          ];
        } else {
          // Standard pincer
          spawnGroups = [
            { direction: 'left', percent: 0.35, angle: Math.PI * 0.75 },
            { direction: 'right', percent: 0.35, angle: Math.PI * 0.25 },
            { direction: 'rear', percent: 0.30, angle: Math.PI }
          ];
        }
        break;
        
      case 'FEINT_AND_STRIKE':
        // ENHANCED: Distraction from strong side, attack from weak side
        if (hasWeakness) {
          const weakAngle = weaknesses[0].angle;
          const strongAngle = weakAngle + Math.PI; // Opposite side
          spawnGroups = [
            { direction: 'distraction', percent: 0.25, angle: strongAngle },
            { direction: 'main_assault', percent: 0.75, angle: weakAngle }
          ];
        } else {
          spawnGroups = [
            { direction: 'distraction', percent: 0.30, angle: Math.random() * Math.PI * 2 },
            { direction: 'main', percent: 0.70, angle: Math.random() * Math.PI * 2 }
          ];
        }
        break;
        
      case 'FLANK':
        // ENHANCED: Flank from optimal angle
        const baseAngle = hasWeakness ? weaknesses[0].angle : optimalAngle;
        spawnGroups = [
          { direction: 'left', percent: 0.50, angle: baseAngle - Math.PI/6 },
          { direction: 'right', percent: 0.50, angle: baseAngle + Math.PI/6 }
        ];
        break;
        
      case 'STEALTH_INFILTRATION':
      case 'DEEP_STRIKE':
        // ENHANCED: Focus on top 2 weaknesses if found
        if (weaknesses.length >= 2) {
          spawnGroups = [
            { direction: 'weakness_1', percent: 0.40, angle: weaknesses[0].angle },
            { direction: 'weakness_2', percent: 0.40, angle: weaknesses[1].angle },
            { direction: 'decoy', percent: 0.20, angle: Math.random() * Math.PI * 2 }
          ];
        } else if (hasWeakness) {
          spawnGroups = [
            { direction: 'primary', percent: 0.60, angle: weaknesses[0].angle },
            { direction: 'secondary', percent: 0.40, angle: weaknesses[0].angle + Math.PI/2 }
          ];
        } else {
          // Multiple small groups from different angles
          spawnGroups = [
            { direction: 'alpha', percent: 0.25, angle: Math.random() * Math.PI * 2 },
            { direction: 'bravo', percent: 0.25, angle: Math.random() * Math.PI * 2 },
            { direction: 'charlie', percent: 0.25, angle: Math.random() * Math.PI * 2 },
            { direction: 'delta', percent: 0.25, angle: Math.random() * Math.PI * 2 }
          ];
        }
        break;
        
      case 'DIRECT_ACTION_RAID':
      case 'OVERWHELM':
        // ENHANCED: All-in on optimal angle
        spawnGroups = [
          { direction: 'main', percent: 1.0, angle: optimalAngle }
        ];
        break;
        
      default:
        // ENHANCED: Default uses optimal angle as primary
        spawnGroups = [
          { direction: 'primary', percent: 0.60, angle: optimalAngle },
          { direction: 'secondary', percent: 0.40, angle: optimalAngle + Math.PI }
        ];
        break;
    }
    
    // Calculate actual spawn positions and counts
    const spawnPlan = {
      waveNumber,
      strategy: waveStrategy,
      totalZombies,
      spawnPoints: []
    };
    
    // Get dynamic minimum spawn distance based on base size
    const MIN_SPAWN_DISTANCE = calculateMinSpawnDistance();
    
    for (const group of spawnGroups) {
      const count = Math.ceil(totalZombies * group.percent);
      
      // Calculate spawn position outside visible area (using dynamic distance)
      const distance = MIN_SPAWN_DISTANCE + Math.random() * (MAX_SPAWN_DISTANCE - MIN_SPAWN_DISTANCE);
      const rawX = stashX + Math.cos(group.angle) * distance;
      const rawY = stashY + Math.sin(group.angle) * distance;
      
      // Validate and correct spawn position to ensure it's within world bounds
      const validatedPos = validateSpawnPosition(rawX, rawY, stashX, stashY);
      
      // Skip this spawn point if no valid position found (should be extremely rare)
      if (!validatedPos) {
        console.warn(`[OVERLORD] ⚠️ Skipping spawn point ${group.direction} - no valid position found`);
        continue;
      }
      
      spawnPlan.spawnPoints.push({
        x: validatedPos.x,
        y: validatedPos.y,
        count,
        direction: group.direction,
        angle: group.angle,
        corrected: validatedPos.corrected,
        originalX: rawX,
        originalY: rawY
      });
    }
    
    currentSpawnPlan = spawnPlan;
    
    if (LOGGER_DEV) {
      console.log(`[OVERLORD] 📍 Spawn Plan for Wave ${waveNumber}:`);
      console.log(`[OVERLORD] Strategy: ${waveStrategy}, Total: ${totalZombies} zombies`);
      spawnPlan.spawnPoints.forEach((pt, i) => {
        const correctedNote = pt.corrected ? ' [CORRECTED - was OOB]' : '';
        console.log(`[OVERLORD]   Point ${i + 1} (${pt.direction}): ${pt.count} zombies at (${Math.round(pt.x)}, ${Math.round(pt.y)})${correctedNote}`);
      });
    }
    
    return spawnPlan;
  }
  
  /**
   * Get current spawn plan
   */
  function getSpawnPlan() {
    return currentSpawnPlan;
  }
  
  /**
   * Scan terrain to identify cover positions
   */
  function scanTerrainForCover() {
    if (!queryNearby) return;
    
    const player = getPlayer();
    const stash = getGoldStash();
    if (!player || !stash) return;
    
    // Clear old cover positions
    coverPositions.length = 0;
    
    // Scan area between stash and likely attack vectors
    const scanRadius = tileSize * 20;
    const stashX = stash.x;
    const stashY = stash.y;
    
    // Query all entities in scan area
    const entities = queryNearby(stashX, stashY, scanRadius);
    if (!Array.isArray(entities)) return;
    
    // Find nature objects (trees, stones)
    const natureObjects = entities.filter(e => {
      const kind = e.kind;
      return kind === 'tree' || kind === 'stone' || kind === 'nature';
    });
    
    // For each nature object, calculate cover positions
    for (const nature of natureObjects) {
      const nx = nature.x;
      const ny = nature.y;
      const radius = nature.r || tileSize;
      
      // Calculate direction from stash to nature object
      const dx = nx - stashX;
      const dy = ny - stashY;
      const dist = Math.hypot(dx, dy);
      
      if (dist < 1) continue;
      
      // Cover position is on the far side of nature from stash
      // This blocks line of sight from stash direction
      const coverDist = radius + tileSize * 0.5; // Just behind the object
      const coverX = nx + (dx / dist) * coverDist;
      const coverY = ny + (dy / dist) * coverDist;
      
      // Also calculate approach angles (left and right of nature)
      const perpX = -dy / dist;
      const perpY = dx / dist;
      
      const leftCoverX = nx + perpX * (radius + tileSize * 0.3);
      const leftCoverY = ny + perpY * (radius + tileSize * 0.3);
      
      const rightCoverX = nx - perpX * (radius + tileSize * 0.3);
      const rightCoverY = ny - perpY * (radius + tileSize * 0.3);
      
      coverPositions.push({
        x: coverX,
        y: coverY,
        natureX: nx,
        natureY: ny,
        natureRadius: radius,
        distanceToStash: dist,
        type: 'behind', // Behind nature from stash perspective
        quality: calculateCoverQuality(coverX, coverY, nx, ny, stashX, stashY)
      });
      
      // Add flanking cover positions
      coverPositions.push({
        x: leftCoverX,
        y: leftCoverY,
        natureX: nx,
        natureY: ny,
        natureRadius: radius,
        distanceToStash: Math.hypot(leftCoverX - stashX, leftCoverY - stashY),
        type: 'left_flank',
        quality: calculateCoverQuality(leftCoverX, leftCoverY, nx, ny, stashX, stashY) * 0.8
      });
      
      coverPositions.push({
        x: rightCoverX,
        y: rightCoverY,
        natureX: nx,
        natureY: ny,
        natureRadius: radius,
        distanceToStash: Math.hypot(rightCoverX - stashX, rightCoverY - stashY),
        type: 'right_flank',
        quality: calculateCoverQuality(rightCoverX, rightCoverY, nx, ny, stashX, stashY) * 0.8
      });
    }
    
    // Sort by quality (best cover first)
    coverPositions.sort((a, b) => b.quality - a.quality);
    
    // Keep top 50 positions
    if (coverPositions.length > 50) {
      coverPositions.length = 50;
    }
    
    if (LOGGER_DEV && coverPositions.length > 0) {
      console.log(`[OVERLORD] 🌳 Terrain scan: Found ${coverPositions.length} cover positions`);
      console.log(`[OVERLORD] Best cover: distance ${coverPositions[0].distanceToStash.toFixed(0)}px, quality ${coverPositions[0].quality.toFixed(2)}`);
    }
  }
  
  /**
   * Calculate quality of a cover position (0-1)
   */
  function calculateCoverQuality(coverX, coverY, natureX, natureY, stashX, stashY) {
    // Distance to stash (closer to stash = better for attacking)
    const distToStash = Math.hypot(coverX - stashX, coverY - stashY);
    const distScore = Math.max(0, 1 - distToStash / (tileSize * 20)); // Normalize to 0-1
    
    // Check if nature object is actually between cover and stash
    const coverToStashDx = stashX - coverX;
    const coverToStashDy = stashY - coverY;
    const coverToStashDist = Math.hypot(coverToStashDx, coverToStashDy);
    
    const coverToNatureDx = natureX - coverX;
    const coverToNatureDy = natureY - coverY;
    const coverToNatureDist = Math.hypot(coverToNatureDx, coverToNatureDy);
    
    // Dot product to check alignment
    const dot = (coverToStashDx * coverToNatureDx + coverToStashDy * coverToNatureDy) / 
                (coverToStashDist * coverToNatureDist);
    
    const alignmentScore = Math.max(0, dot); // 1 = perfectly aligned, 0 = perpendicular
    
    // Combined score
    return (distScore * 0.4) + (alignmentScore * 0.6);
  }
  
  /**
   * Find nearest cover position for a zombie
   */
  function findNearestCover(zombieX, zombieY, preferredType = null) {
    if (coverPositions.length === 0) return null;
    
    let bestCover = null;
    let bestScore = -1;
    
    for (const cover of coverPositions) {
      // Type preference
      if (preferredType && cover.type !== preferredType) continue;
      
      const dist = Math.hypot(cover.x - zombieX, cover.y - zombieY);
      
      // Score based on distance and quality
      const distScore = Math.max(0, 1 - dist / (tileSize * 10));
      const score = (distScore * 0.4) + (cover.quality * 0.6);
      
      if (score > bestScore) {
        bestScore = score;
        bestCover = cover;
      }
    }
    
    return bestCover;
  }
  
  /**
   * Check if zombie is currently in cover
   */
  function isInCover(zombieX, zombieY) {
    for (const cover of coverPositions) {
      const dist = Math.hypot(cover.x - zombieX, cover.y - zombieY);
      if (dist < tileSize * 0.5) {
        return true;
      }
    }
    return false;
  }
  
   
  /**
   * Calculate obstacle avoidance for intelligent pathfinding
   * Overlord guides zombies around trees, stones, and buildings
   */
  function calculateObstacleAvoidance(eid, zombieX, zombieY, targetX, targetY) {
    if (!queryNearby || typeof queryNearby !== 'function') {
      return { x: 0, y: 0 };
    }
    
    const OBSTACLE_DETECTION_RADIUS = tileSize * 4;
    const nearby = queryNearby(zombieX, zombieY, OBSTACLE_DETECTION_RADIUS);
    
    if (!Array.isArray(nearby) || nearby.length === 0) {
      return { x: 0, y: 0 };
    }
    
    let avoidX = 0;
    let avoidY = 0;
    
    const toTargetX = targetX - zombieX;
    const toTargetY = targetY - zombieY;
    const toTargetDist = Math.hypot(toTargetX, toTargetY);
    
    for (const obj of nearby) {
      if (!obj || obj.eid === eid) continue;
      
      const kind = obj.kind;
      const isSolidObstacle = kind === 'tree' || kind === 'stone' || kind === 'nature' || 
                              kind === 'wall' || kind === 'building';
      
      if (!isSolidObstacle) continue;
      
      const dx = zombieX - obj.x;
      const dy = zombieY - obj.y;
      const dist = Math.hypot(dx, dy);
      const radius = (obj.r || tileSize) + tileSize * 0.8;
      
      if (dist < radius) {
        const strength = Math.pow(1 - (dist / radius), 2);
        avoidX += (dx / dist) * strength * 1.2;
        avoidY += (dy / dist) * strength * 1.2;
      } else if (dist < OBSTACLE_DETECTION_RADIUS && toTargetDist > 0) {
        const toObstacleX = obj.x - zombieX;
        const toObstacleY = obj.y - zombieY;
        
        const dot = (toTargetX * toObstacleX + toTargetY * toObstacleY) / (toTargetDist * dist);
        
        if (dot > 0.6) {
          const perpX = -dy / dist;
          const perpY = dx / dist;
          
          const targetPerpDot = perpX * toTargetX + perpY * toTargetY;
          const sign = targetPerpDot >= 0 ? 1 : -1;
          
          const avoidStrength = (dot - 0.6) * 0.7;
          avoidX += perpX * sign * avoidStrength;
          avoidY += perpY * sign * avoidStrength;
        }
      }
    }
    
    return { x: avoidX, y: avoidY };
  } /**
   * Record effectiveness of cover usage
   */
  function recordCoverEffectiveness(coverId, survived) {
    if (!coverUsageStats.has(coverId)) {
      coverUsageStats.set(coverId, { uses: 0, survivals: 0 });
    }
    
    const stats = coverUsageStats.get(coverId);
    stats.uses++;
    if (survived) stats.survivals++;
  }
  
  /**
   * Analyze current battlefield situation
   */
  function analyzeBattlefield(zombies, player, goldStash) {
    const analysis = {
      totalZombies: zombies.length,
      zombiesByClass: { player: 0, stash: 0 },
      avgZombieHealth: 0,
      zombiePositions: [],
      playerPosition: null,
      stashPosition: null,
      weakestZombie: null,
      strongestZombie: null,
      mostIsolatedZombie: null
    };
    
    if (!player || !goldStash) return analysis;
    
    let totalHealth = 0;
    let minHealth = Infinity;
    let maxHealthValue = 0;
    
    for (const eid of zombies) {
      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      const zombieClass = ZombieClass.get(eid);
      const health = ZombieHealth.get(eid) || 0;
      const maxHealthForZombie = ZombieMaxHealth.get(eid) || 1;
      const tier = ZombieTier.get(eid) || 1;
      
      if (typeof x !== 'number') continue;
      
      analysis.zombiePositions.push({ eid, x, y, health, tier, class: zombieClass });
      
      if (zombieClass === 'player') analysis.zombiesByClass.player++;
      if (zombieClass === 'stash') analysis.zombiesByClass.stash++;
      
      totalHealth += health;
      
      if (health < minHealth) {
        minHealth = health;
        analysis.weakestZombie = eid;
      }
      if (health > maxHealthValue) {
        maxHealthValue = health;
        analysis.strongestZombie = eid;
      }
    }
    
    analysis.avgZombieHealth = zombies.length > 0 ? totalHealth / zombies.length : 0;
    analysis.playerPosition = { x: player.x, y: player.y };
    analysis.stashPosition = { x: goldStash.x, y: goldStash.y };
    
    return analysis;
  }
  
  /**
   * Calculate threat level (how much danger the overlord is in)
   * Now scales with wave number for better accuracy
   */
  function calculateThreatLevel(analysis) {
    let threat = 0;
    
    // Expected zombie count scales with wave (roughly wave * 2)
    const expectedZombies = Math.max(5, currentWave * 2);
    const zombieRatio = analysis.totalZombies / expectedZombies;
    
    // Low zombie count relative to expected = high threat
    if (zombieRatio < 0.3) threat += 0.3;
    else if (zombieRatio < 0.6) threat += 0.15;
    
    // Low health = high threat
    const healthRatio = analysis.avgZombieHealth / 100; // Assuming max 100 HP
    if (healthRatio < 0.3) threat += 0.3;
    else if (healthRatio < 0.6) threat += 0.15;
    
    // Player damage output (from history)
    if (playerPatterns.avgDamagePerSecond > 50) threat += 0.2;
    else if (playerPatterns.avgDamagePerSecond > 30) threat += 0.1;
    
    // Building density (more buildings = harder to attack)
    if (playerPatterns.buildingDensity > 10) threat += 0.2;
    else if (playerPatterns.buildingDensity > 5) threat += 0.1;
    
    return Math.min(1, threat);
  }
  
  /**
   * Select appropriate military strategy based on battlefield conditions
   */
  function selectMilitaryStrategy(analysis, threat) {
    const { totalZombies } = analysis;
    const hasCover = coverPositions.length > 10;
    const hasCoordination = totalZombies >= 8; // Need enough zombies for coordination
    
    // Stealth Infiltration - good when high threat and cover available
    if (hasCover && threat > 0.5 && totalZombies >= 5) {
      if (Math.random() < 0.4) return 'STEALTH_INFILTRATION';
    }
    
    // Direct Action Raid - high zombies, medium threat, need speed
    if (hasCoordination && totalZombies >= 12 && threat < 0.6) {
      if (Math.random() < 0.3) return 'DIRECT_ACTION_RAID';
    }
    
    // Feint and Strike - requires coordination
    if (hasCoordination && totalZombies >= 10 && threat < 0.7) {
      if (Math.random() < 0.25) return 'FEINT_AND_STRIKE';
    }
    
    // Pincer Movement - large force, medium threat
    if (hasCoordination && totalZombies >= 15 && threat < 0.6) {
      if (Math.random() < 0.3) return 'PINCER_MOVEMENT';
    }
    
    // Hammer and Anvil - very large force
    if (hasCoordination && totalZombies >= 18 && threat < 0.5) {
      if (Math.random() < 0.2) return 'HAMMER_AND_ANVIL';
    }
    
    // Reconnaissance in Force - when need intel
    if (totalZombies >= 6 && totalBattles % 3 === 0) {
      if (Math.random() < 0.3) return 'RECONNAISSANCE_FORCE';
    }
    
    // Deep Strike - bypass defenses with cover
    if (hasCover && totalZombies >= 8 && threat > 0.4) {
      if (Math.random() < 0.25) return 'DEEP_STRIKE';
    }
    
    return null; // No military strategy selected, use normal strategy
  }
  
  /**
   * Validate that a strategy exists in current game version
   */
  function isValidStrategy(strategyName) {
    return Strategies.hasOwnProperty(strategyName) || learnedStrategies.has(strategyName);
  }
  
  /**
   * Choose optimal strategy based on situation AND LEARNING
   */
  function chooseStrategy(analysis, threat) {
    updateLearningPhase();
    
    // LEARNING PHASE: OBSERVE - Use basic strategies to gather data
    if (learningPhase === 'OBSERVE') {
      if (threat > 0.7) return 'RETREAT';
      if (analysis.totalZombies > 15) return 'OVERWHELM';
      if (analysis.totalZombies > 8) return 'PRESSURE';
      if (analysis.totalZombies < 5) return 'PROBE';
      return 'PRESSURE';
    }
    
    // LEARNING PHASE: ANALYZE - Start using effectiveness data
    if (learningPhase === 'ANALYZE') {
      const effectiveness = analyzeStrategicEffectiveness();
      
      // Emergency: Retreat if high threat
      if (threat > 0.7) return 'RETREAT';
      
      // Use most effective strategy if available
      if (effectiveness.length > 0 && effectiveness[0].attempts > 2) {
        const bestStrategy = effectiveness[0].strategy;
        const bestScore = effectiveness[0].score;
        
        // Only use if significantly better than random
        if (bestScore > 0.4) {
          if (LOGGER_DEV && Math.random() < 0.1) {
            console.log(`[OVERLORD] 📊 Using learned best: ${bestStrategy} (score: ${bestScore.toFixed(2)})`);
          }
          return bestStrategy;
        }
      }
      
      // Fallback to basic logic
      if (analysis.totalZombies > 15) return 'OVERWHELM';
      if (analysis.totalZombies > 8) return Math.random() > 0.5 ? 'FLANK' : 'PRESSURE';
      if (analysis.totalZombies < 5) return playerPatterns.avgDamagePerSecond < 20 ? 'HUNT' : 'PROBE';
      return 'PRESSURE';
    }
    
    // LEARNING PHASE: EXPERIMENT - Try novel approaches
    if (learningPhase === 'EXPERIMENT') {
      // Start experiment 20% of the time
      if (!isExperimenting && Math.random() < 0.2) {
        const experiments = ['REVERSE_TACTIC', 'RANDOM_CHAOS', 'PATIENCE', 'AGGRESSION'];
        const experimentType = experiments[Math.floor(Math.random() * experiments.length)];
        beginExperiment(experimentType);
      }
      
      // If experimenting, use experimental behavior
      if (isExperimenting) {
        recordObservation({
          zombieCount: analysis.totalZombies,
          threat: threat,
          action: 'ongoing_experiment'
        });
        
        // Experimental strategy choice based on experiment type
        if (currentExperiment.type === 'REVERSE_TACTIC') {
          // Do opposite of what's working
          const effectiveness = analyzeStrategicEffectiveness();
          if (effectiveness.length > 0) {
            const worstStrategy = effectiveness[effectiveness.length - 1].strategy;
            return worstStrategy;
          }
        } else if (currentExperiment.type === 'RANDOM_CHAOS') {
          // Completely random
          const strategies = ['PROBE', 'PRESSURE', 'OVERWHELM', 'FLANK', 'HUNT'];
          return strategies[Math.floor(Math.random() * strategies.length)];
        } else if (currentExperiment.type === 'PATIENCE') {
          // Always retreat/probe
          return threat > 0.5 ? 'RETREAT' : 'PROBE';
        } else if (currentExperiment.type === 'AGGRESSION') {
          // Always attack
          return analysis.totalZombies > 10 ? 'OVERWHELM' : 'HUNT';
        }
      }
      
      // Not experimenting: use learned strategies
      const effectiveness = analyzeStrategicEffectiveness();
      if (effectiveness.length > 0 && effectiveness[0].attempts > 3) {
        return effectiveness[0].strategy;
      }
      
      // Fallback
      return analysis.totalZombies > 8 ? 'PRESSURE' : 'PROBE';
    }
    
    // LEARNING PHASE: EXPLOIT - Use best learned strategies + military tactics
    if (learningPhase === 'EXPLOIT') {
      const effectiveness = analyzeStrategicEffectiveness();
      
      // Emergency retreat
      if (threat > 0.7) return 'RETREAT';
      
      // Consider advanced military strategies (30% chance)
      if (Math.random() < 0.3 && totalBattles > 15) {
        const militaryStrategy = selectMilitaryStrategy(analysis, threat);
        if (militaryStrategy && isValidStrategy(militaryStrategy)) {
          if (LOGGER_DEV) {
            const stratInfo = Strategies[militaryStrategy];
            if (stratInfo) {
              console.log(`[OVERLORD] ⚔️ Military Strategy: ${stratInfo.name}`);
              console.log(`[OVERLORD] Tactics: ${stratInfo.tactics.join(', ')}`);
            }
          }
          return militaryStrategy;
        }
      }
      
      // Try learned/custom strategies first (validate they still exist)
      if (learnedStrategies.size > 0 && Math.random() < 0.3) {
        const learnedKeys = Array.from(learnedStrategies.keys());
        const validLearned = learnedKeys.filter(key => isValidStrategy(key));
        
        if (validLearned.length > 0) {
          const randomLearned = validLearned[Math.floor(Math.random() * validLearned.length)];
          
          if (LOGGER_DEV) {
            const strategy = learnedStrategies.get(randomLearned);
            console.log(`[OVERLORD] 🎓 Using learned strategy: "${strategy.name}"`);
          }
          
          return randomLearned;
        }
      }
      
      // Use top 3 most effective strategies with weighted random
      if (effectiveness.length >= 3) {
        const top3 = effectiveness.slice(0, 3);
        const totalScore = top3.reduce((sum, e) => sum + e.score, 0);
        const rand = Math.random() * totalScore;
        
        let cumulative = 0;
        for (const e of top3) {
          cumulative += e.score;
          if (rand <= cumulative) {
            if (LOGGER_DEV && Math.random() < 0.1) {
              console.log(`[OVERLORD] 🎯 Exploiting learned: ${e.strategy} (${(e.successRate * 100).toFixed(0)}% success)`);
            }
            return e.strategy;
          }
        }
        
        return top3[0].strategy;
      }
      
      // Fallback to best known strategy
      if (effectiveness.length > 0) {
        return effectiveness[0].strategy;
      }
      
      // Ultimate fallback
      return analysis.totalZombies > 8 ? 'PRESSURE' : 'PROBE';
    }
    
    // Fallback (should never reach)
    const fallbackStrategy = 'PRESSURE';
    return isValidStrategy(fallbackStrategy) ? fallbackStrategy : 'PROBE';
  }
  
  /**
   * Determine pressure point (where to concentrate forces)
   */
  function calculatePressurePoint(analysis, strategy) {
    const { playerPosition, stashPosition } = analysis;
    
    if (!playerPosition || !stashPosition) return { x: 0, y: 0 };
    
    switch (strategy) {
      case 'HUNT':
        // Attack player directly
        return { x: playerPosition.x, y: playerPosition.y };
        
      case 'FLANK':
        // Position between player and stash
        return {
          x: (playerPosition.x + stashPosition.x) / 2,
          y: (playerPosition.y + stashPosition.y) / 2
        };
        
      case 'RETREAT':
        // Fall back from both player and stash
        const dx = stashPosition.x - playerPosition.x;
        const dy = stashPosition.y - playerPosition.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0) {
          return {
            x: stashPosition.x + (dx / dist) * REGROUP_DISTANCE,
            y: stashPosition.y + (dy / dist) * REGROUP_DISTANCE
          };
        }
        return stashPosition;
        
      case 'OVERWHELM':
      case 'PRESSURE':
      case 'PROBE':
      default:
        // Focus on stash
        return { x: stashPosition.x, y: stashPosition.y };
    }
  }
  
  /**
   * Issue commands to individual zombies based on strategy
   */
  function issueCommands(zombies, analysis, strategy) {
    const commands = new Map();
    const { zombiePositions } = analysis;
    
    if (zombiePositions.length === 0) return commands;
    
    // Determine if cover tactics should be used
    const useCoverTactics = coverPositions.length > 5 && (
      threatLevel > 0.6 || // High threat - use cover
      learningPhase === 'EXPLOIT' || // Learned phase - use advanced tactics
      strategy === 'PROBE' || // Probing - be cautious
      strategy === 'RETREAT' // Retreating - use cover
    );
    
    switch (strategy) {
      case 'PROBE':
        // Send scouts one at a time, using cover if available
        for (let i = 0; i < zombiePositions.length; i++) {
          const z = zombiePositions[i];
          let cmd = Commands.HOLD_POSITION;
          
          if (i % 3 === 0) {
            cmd = useCoverTactics ? Commands.ADVANCE_COVER_TO_COVER : Commands.PROBE;
          }
          
          commands.set(z.eid, {
            command: cmd,
            priority: 0.5
          });
        }
        break;
        
      case 'FLANK':
        // Split into left and right flankers
        for (let i = 0; i < zombiePositions.length; i++) {
          const z = zombiePositions[i];
          const cmd = i % 2 === 0 ? Commands.FLANK_LEFT : Commands.FLANK_RIGHT;
          commands.set(z.eid, {
            command: cmd,
            priority: 0.7
          });
        }
        break;
        
      case 'OVERWHELM':
        // Everyone attacks at once
        for (const z of zombiePositions) {
          commands.set(z.eid, {
            command: Commands.ATTACK_TARGET,
            priority: 0.9
          });
        }
        break;
        
      case 'HUNT':
        // All focus on player
        for (const z of zombiePositions) {
          commands.set(z.eid, {
            command: Commands.ATTACK_TARGET,
            target: 'player',
            priority: 0.8
          });
        }
        break;
        
      case 'RETREAT':
        // Fall back and regroup, use cover if available
        for (const z of zombiePositions) {
          commands.set(z.eid, {
            command: useCoverTactics ? Commands.TAKE_COVER : Commands.RETREAT,
            priority: 0.6
          });
        }
        break;
        
      case 'STEALTH_INFILTRATION':
        // Use cover to sneak attack
        for (const z of zombiePositions) {
          commands.set(z.eid, {
            command: Commands.STEALTH_ADVANCE,
            priority: 0.65
          });
        }
        break;
        
      case 'DIRECT_ACTION_RAID':
        // Swift overwhelming strike
        for (const z of zombiePositions) {
          const priority = z.tier >= 3 ? 0.95 : 0.85;
          commands.set(z.eid, {
            command: Commands.ATTACK_TARGET,
            priority
          });
        }
        break;
        
      case 'FEINT_AND_STRIKE':
        // 30% distraction force, 70% main strike
        for (let i = 0; i < zombiePositions.length; i++) {
          const z = zombiePositions[i];
          const isDistraction = i < zombiePositions.length * 0.3;
          commands.set(z.eid, {
            command: isDistraction ? Commands.DISTRACT : Commands.COORDINATE_STRIKE,
            priority: isDistraction ? 0.5 : 0.85
          });
        }
        break;
        
      case 'PINCER_MOVEMENT':
        // Three groups: left, right, center
        for (let i = 0; i < zombiePositions.length; i++) {
          const z = zombiePositions[i];
          let cmd;
          if (i % 3 === 0) cmd = Commands.FLANK_LEFT;
          else if (i % 3 === 1) cmd = Commands.FLANK_RIGHT;
          else cmd = Commands.COORDINATE_STRIKE;
          
          commands.set(z.eid, {
            command: cmd,
            priority: 0.8
          });
        }
        break;
        
      case 'HAMMER_AND_ANVIL':
        // 60% frontal fix, 40% rear assault
        for (let i = 0; i < zombiePositions.length; i++) {
          const z = zombiePositions[i];
          const isFrontal = i < zombiePositions.length * 0.6;
          commands.set(z.eid, {
            command: isFrontal ? Commands.FRONTAL_FIX : Commands.REAR_ASSAULT,
            priority: isFrontal ? 0.7 : 0.9
          });
        }
        break;
        
      case 'RECONNAISSANCE_FORCE':
        // Aggressive probing with most zombies
        for (let i = 0; i < zombiePositions.length; i++) {
          const z = zombiePositions[i];
          commands.set(z.eid, {
            command: i % 2 === 0 ? Commands.PROBE : Commands.ATTACK_TARGET,
            priority: 0.6
          });
        }
        break;
        
      case 'DEEP_STRIKE':
        // Bypass route then strike
        for (const z of zombiePositions) {
          commands.set(z.eid, {
            command: Commands.BYPASS_ROUTE,
            priority: 0.75
          });
        }
        break;
        
      case 'PRESSURE':
      default:
        // Continuous assault, high tier zombies lead
        for (const z of zombiePositions) {
          const priority = z.tier >= 3 ? 0.8 : 0.6;
          commands.set(z.eid, {
            command: Commands.ATTACK_TARGET,
            priority
          });
        }
        break;
    }
    
    return commands;
  }
  
  /**
   * UNIFIED AI CONTROL: Direct zombie control - single clear decision
   * The Overlord decides exactly how this zombie should move
   */
  function getUnifiedAdjustment(eid, x, y, targetX, targetY, velX, velY, zombieAI, swarmAI) {
    const command = activeCommands.get(eid);
    
    let adjustX = 0;
    let adjustY = 0;
    
    // 1. OBSTACLE AVOIDANCE - Overlord guides zombies around obstacles
    const obstacleAvoid = calculateObstacleAvoidance(eid, x, y, targetX, targetY);
    adjustX += obstacleAvoid.x;
    adjustY += obstacleAvoid.y;
    
    // 2. STRATEGIC COMMANDS - Tactical positioning
    if (command) {
      const strategic = getStrategicAdjustment(eid, x, y, targetX, targetY);
      adjustX += strategic.x;
      adjustY += strategic.y;
    }
    
    // 3. SWARM COORDINATION - Avoid crowding allies
    if (swarmAI && typeof swarmAI.getSwarmAdjustment === 'function') {
      const swarm = swarmAI.getSwarmAdjustment(eid, x, y, targetX, targetY);
      if (swarm) {
        adjustX += swarm.x * 0.3;
        adjustY += swarm.y * 0.3;
      }
    }
    
    return { x: adjustX, y: adjustY };
  }
  
  /**
   * Calculate strategic adjustment for a zombie based on overlord command
   */
  function getStrategicAdjustment(eid, x, y, targetX, targetY) {
    const command = activeCommands.get(eid);
    if (!command) return { x: 0, y: 0 };
    
    const player = getPlayer();
    const stash = getGoldStash();
    
    if (!player || !stash) return { x: 0, y: 0 };
    
    let adjustX = 0;
    let adjustY = 0;
    
    switch (command.command) {
      case Commands.FLANK_LEFT:
        // Subtle left bias
        {
          const dx = pressurePoint.x - x;
          const dy = pressurePoint.y - y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0) {
            const perpX = -dy / dist;
            const perpY = dx / dist;
            adjustX = perpX * 0.4;
            adjustY = perpY * 0.4;
          }
        }
        break;
        
      case Commands.FLANK_RIGHT:
        // Subtle right bias
        {
          const dx = pressurePoint.x - x;
          const dy = pressurePoint.y - y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0) {
            const perpX = dy / dist;
            const perpY = -dx / dist;
            adjustX = perpX * 0.4;
            adjustY = perpY * 0.4;
          }
        }
        break;
        
      case Commands.RETREAT:
        // Gentle retreat
        {
          const dx = x - pressurePoint.x;
          const dy = y - pressurePoint.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0 && dist < REGROUP_DISTANCE) {
            adjustX = (dx / dist) * 0.6;
            adjustY = (dy / dist) * 0.6;
          }
        }
        break;
        
      case Commands.HOLD_POSITION:
        // Just slow down slightly near target
        {
          const dx = x - pressurePoint.x;
          const dy = y - pressurePoint.y;
          const dist = Math.hypot(dx, dy);
          if (dist < PRESSURE_POINT_RADIUS) {
            adjustX = -(dx / dist) * 0.2;
            adjustY = -(dy / dist) * 0.2;
          }
        }
        break;
        
      case Commands.ATTACK_TARGET:
        // Subtle urgency toward target
        {
          const dx = pressurePoint.x - x;
          const dy = pressurePoint.y - y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0) {
            adjustX = (dx / dist) * 0.3 * command.priority;
            adjustY = (dy / dist) * 0.3 * command.priority;
          }
        }
        break;
        
      case Commands.PROBE:
        // Very cautious
        {
          const dx = pressurePoint.x - x;
          const dy = pressurePoint.y - y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0) {
            adjustX = (dx / dist) * 0.15;
            adjustY = (dy / dist) * 0.15;
          }
        }
        break;
        
      case Commands.TAKE_COVER:
      case Commands.ADVANCE_COVER_TO_COVER:
      case Commands.STEALTH_ADVANCE:
      case Commands.COORDINATE_STRIKE:
      case Commands.BYPASS_ROUTE:
      case Commands.REAR_ASSAULT:
      case Commands.FRONTAL_FIX:
      case Commands.DISTRACT:
        // All special commands: zombies just go to their target
        // No adjustment needed - let them move naturally
        adjustX = 0;
        adjustY = 0;
        break;
    }
    
    return { x: adjustX, y: adjustY };
  }
  
  /**
   * Main update function - the overlord thinks
   */
  function update(zombies, dt) {
    const now = performance.now();
    
    // Initialize strategy tracking (first run only)
    if (strategyEffectiveness.size === 0) {
      initializeStrategyTracking();
      if (LOGGER_DEV) {
        console.log(`[OVERLORD] 🎓 Learning system initialized - Phase: ${learningPhase}`);
      }
    }
    
    // Check if experiment needs to conclude (even between strategy updates)
    if (isExperimenting && currentExperiment) {
      const experimentDuration = now - currentExperiment.startTime;
      const player = getPlayer();
      const goldStash = getGoldStash();
      if (player && goldStash) {
        const quickAnalysis = analyzeBattlefield(zombies, player, goldStash);
        const currentThreat = calculateThreatLevel(quickAnalysis);
        // Conclude if duration exceeded or threat changed significantly
        if (experimentDuration > 30000 || Math.abs(currentThreat - currentExperiment.startThreat) > 0.3) {
          const success = currentThreat < currentExperiment.startThreat;
          concludeExperiment(success);
        }
      }
    }
    
    // Scan terrain for cover positions periodically
    if (now - lastTerrainScan > TERRAIN_SCAN_INTERVAL) {
      scanTerrainForCover();
      lastTerrainScan = now;
    }
    
    // Update strategy periodically
    if (now - lastStrategyUpdate < STRATEGY_UPDATE_INTERVAL) {
      return; // Not time to re-evaluate yet
    }
    
    lastStrategyUpdate = now;
    
    const player = getPlayer();
    const goldStash = getGoldStash();
    
    if (!player || !goldStash) return;
    
    // Analyze battlefield
    const analysis = analyzeBattlefield(zombies, player, goldStash);
    const previousZombieCount = zombies.length;
    
    // Calculate threat level
    const previousThreat = threatLevel;
    threatLevel = calculateThreatLevel(analysis);
    
    // Record strategy outcome if strategy is changing
    if (currentStrategy && totalBattles > 1) {
      // Determine if previous strategy was successful
      const threatDecreased = threatLevel < previousThreat;
      const madeProgress = previousZombieCount > 0 && zombies.length > 0;
      const success = threatDecreased && madeProgress;
      const progress = Math.max(0, Math.min(1, 1 - threatLevel));
      
      recordStrategyOutcome(currentStrategy, success, progress, 0, 0);
    }
    
    // Choose strategy (with learning)
    const newStrategy = chooseStrategy(analysis, threatLevel);
    
    // Log strategy changes
    if (newStrategy !== currentStrategy) {
      const strategyInfo = Strategies[newStrategy] || learnedStrategies.get(newStrategy);
      if (strategyInfo) {
        if (LOGGER_DEV) {
          console.log(`[OVERLORD] 🧠 Strategy Change: ${currentStrategy} → ${newStrategy}`);
          console.log(`[OVERLORD] "${strategyInfo.name}" - ${strategyInfo.description}`);
          console.log(`[OVERLORD] Learning Phase: ${learningPhase}, Battles: ${totalBattles}`);
          console.log(`[OVERLORD] Threat: ${(threatLevel * 100).toFixed(0)}%, Zombies: ${analysis.totalZombies}, Aggression: ${(strategyInfo.aggression * 100).toFixed(0)}%`);
          
          if (isExperimenting) {
            console.log(`[OVERLORD] 🔬 EXPERIMENTING: ${currentExperiment.type}`);
          }
        }
        
        currentStrategy = newStrategy;
        aggressionLevel = strategyInfo.aggression;
        primaryTarget = strategyInfo.primaryTarget;
      }
    }
    
    // Calculate pressure point
    pressurePoint = calculatePressurePoint(analysis, currentStrategy);
    
    // Issue commands to zombies
    const newCommands = issueCommands(zombies, analysis, currentStrategy);
    
    // Update active commands
    activeCommands.clear();
    for (const [eid, cmd] of newCommands.entries()) {
      activeCommands.set(eid, cmd);
    }
    
    // Periodically create new strategies from learning
    if (totalBattles % 15 === 0 && totalBattles > 10 && learningPhase === 'EXPLOIT') {
      const effectiveness = analyzeStrategicEffectiveness();
      if (effectiveness.length >= 2 && effectiveness[0].attempts > 3) {
        createExperimentalStrategy();
      }
    }
    
    // Log active tactics and learning status
    if (LOGGER_DEV && Math.random() < 0.2) {
      const strategyInfo = Strategies[currentStrategy] || learnedStrategies.get(currentStrategy);
      if (strategyInfo) {
        const tactics = strategyInfo.tactics;
        debug(`[OVERLORD] Active Tactics: ${tactics.join(', ')}`);
      }
      
      if (totalBattles % 5 === 0) {
        console.log(`[OVERLORD] 📚 Knowledge: ${knowledgeBase.effectiveApproaches.length} effective, ${knowledgeBase.ineffectiveApproaches.length} ineffective`);
        console.log(`[OVERLORD] 🎓 Learned Strategies: ${learnedStrategies.size}`);
      }
    }
  }
  
  /**
   * Record combat event for learning
   */
  function recordCombatEvent(event) {
    combatHistory.push({
      timestamp: performance.now(),
      ...event
    });
    
    // Keep only recent history
    if (combatHistory.length > LEARNING_MEMORY_SIZE) {
      combatHistory.shift();
    }
    
    // Update patterns
    if (event.type === 'zombie_killed') {
      playerPatterns.recentDeaths++;
      
      // Calculate average damage per second from recent deaths
      const recentEvents = combatHistory.filter(e => e.type === 'zombie_killed');
      if (recentEvents.length > 1) {
        const timeSpan = (combatHistory[combatHistory.length - 1].timestamp - combatHistory[0].timestamp) / 1000;
        // Estimate DPS based on zombie kill rate
        playerPatterns.avgDamagePerSecond = timeSpan > 0 ? (recentEvents.length * 50) / timeSpan : 0;
      }
    }
  }
  
  /**
   * Get current overlord status for display
   */
  function getStatus() {
    const strategyInfo = Strategies[currentStrategy] || learnedStrategies.get(currentStrategy);
    return {
      strategy: currentStrategy,
      strategyName: strategyInfo?.name || 'Unknown',
      threatLevel,
      aggressionLevel,
      primaryTarget,
      pressurePoint,
      activeCommands: activeCommands.size,
      combatHistory: combatHistory.length,
      learningPhase,
      totalBattles,
      victoriesEarned,
      learnedStrategies: learnedStrategies.size,
      isExperimenting,
      experimentType: currentExperiment?.type || null,
      knowledgeEffective: knowledgeBase.effectiveApproaches.length,
      knowledgeIneffective: knowledgeBase.ineffectiveApproaches.length,
      currentWave,
      waveHistory: waveHistory.length,
      waveZombiesSpawned,
      waveZombiesKilled
    };
  }
  
  return {
    update,
    getUnifiedAdjustment, // UNIFIED AI: Single source of control
    getStrategicAdjustment, // Legacy: for debugging only
    recordCombatEvent,
    getStatus,
    getCurrentStrategy: () => currentStrategy,
    getThreatLevel: () => threatLevel,
    getPressurePoint: () => pressurePoint,
    getCommand: (eid) => activeCommands.get(eid),
    getLearningPhase: () => learningPhase,
    getStrategyEffectiveness: () => analyzeStrategicEffectiveness(),
    getLearnedStrategies: () => learnedStrategies,
    getKnowledgeBase: () => knowledgeBase,
    // Wave tracking
    onWaveStart,
    onZombieSpawned,
    onZombieKilled,
    onWaveComplete,
    getWaveHistory: () => waveHistory,
    // Cover system
    getCoverPositions: () => coverPositions,
    getCoverStats: () => coverUsageStats,
    findNearestCover,
    isInCover,
    // Spawn control
    planWaveSpawns,
    getSpawnPlan,
    // Memory persistence
    saveMemory,
    loadMemory,
    clearMemory,
    getTotalBattles: () => totalBattles,
    getVictories: () => victoriesEarned
  };
}





