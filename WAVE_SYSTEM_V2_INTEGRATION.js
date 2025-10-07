/**
 * Wave System V2 - Complete Integration Example
 * 
 * This file shows exactly how to integrate the new day/night and wave systems
 * into app.js. Copy the relevant sections into your actual app.js file.
 */

// ============================================================================
// STEP 1: IMPORTS (add to top of app.js)
// ============================================================================

import { initDayNightSystem } from './modules/day-night-system.js';
import { initWaveSystem } from './modules/wave-system-v2.js';

// ============================================================================
// STEP 2: INITIALIZE SYSTEMS (after ECS and ZombieSystem are initialized)
// ============================================================================

// Day/Night System
const DayNightSystem = initDayNightSystem({
  onNightStart: (cycleCount) => {
    console.log(`🌙 Night ${cycleCount + 1} has fallen!`);
    
    // Trigger wave spawning
    if (WaveSystem) {
      WaveSystem.onNightStart();
    }
    
    // Optional: Play night sound effect, show UI notification, etc.
  },
  
  onDayStart: (cycleCount) => {
    console.log(`☀️ Day ${cycleCount + 1} has dawned!`);
    
    // Optional: Update UI, play sound, etc.
  },
  
  onPhaseChange: (oldPhase, newPhase, cycleCount) => {
    // Optional: Track all phase transitions
    // Useful for twilight-specific logic
  },
  
  CYCLE_MS: CONST.CYCLE_MS,
  FADE_MS: CONST.FADE_MS,
});

// Wave System
const WaveSystem = initWaveSystem({
  // Spawn function - MUST return entity ID
  spawnZombie: (config) => {
    if (!ZombieSystem || !ZombieSystem.spawnZombie) return null;
    
    const eid = ZombieSystem.spawnZombie(
      config.x,
      config.y,
      config.class,
      config.color,
      config.tier
    );
    
    console.log(`[Spawn] Zombie ${eid} spawned at (${config.x.toFixed(0)}, ${config.y.toFixed(0)})`);
    return eid; // CRITICAL: Must return entity ID for tracking
  },
  
  // World configuration
  worldSize: { w: 16800, h: 16800 },
  
  // Stash position getter
  getGoldStashPosition: () => {
    if (!goldStashEid) return null;
    return {
      x: WorldX.get(goldStashEid),
      y: WorldY.get(goldStashEid)
    };
  },
  
  getTileSize: () => 40,
  
  // Wave lifecycle callbacks
  onWaveStart: (waveNumber) => {
    console.log(`⚔️ Wave ${waveNumber} has begun!`);
    
    // Update UI
    if (waveNumberDisplay) {
      waveNumberDisplay.textContent = `Wave ${waveNumber}`;
    }
    
    // Optional: Play sound, show notification, etc.
  },
  
  onWaveComplete: (waveNumber, stats) => {
    console.log(`✅ Wave ${waveNumber} complete!`, stats);
    
    // Give rewards
    // Show completion UI
    // Play victory sound
    
    // Example: Give gold reward
    if (goldStashEid) {
      const reward = waveNumber * 100;
      addGold(reward);
      console.log(`Earned ${reward} gold!`);
    }
  },
  
  onZombieSpawned: (zombieData) => {
    // Optional: Track individual spawns
    // Useful for achievements, statistics, etc.
  },
});

// ============================================================================
// STEP 3: UPDATE GAME LOOP (inside your main requestAnimationFrame loop)
// ============================================================================

function gameLoop(nowWall) {
  const nowPerf = performance.now();
  
  // ... existing game loop code ...
  
  // Update day/night cycle - returns current state
  if (DayNightSystem && t0 !== null) {
    const cycleState = DayNightSystem.update(nowWall, t0);
    
    // Optional: Use cycle state for other systems
    // cycleState = {
    //   phase: 'night',
    //   elapsed: 85000,
    //   seconds: 85,
    //   nightAlpha: 1,
    //   cycleCount: 2,
    //   progress: 0.708
    // }
  }
  
  // Update visuals (timebar and darkness overlay)
  guard(true, () => updateTimebar(nowPerf), 'updateTimebar');
  guard(true, () => updateWorldTOD(nowWall), 'updateWorldTOD');
  
  // ... rest of game loop ...
}

// ============================================================================
// STEP 4: WIRE ZOMBIE DEATHS (in your combat/damage system)
// ============================================================================

function handleZombieDeath(zombieEid) {
  console.log(`[Combat] Zombie ${zombieEid} killed!`);
  
  // Notify wave system - CRITICAL for wave completion
  if (WaveSystem) {
    WaveSystem.onZombieDeath(zombieEid);
  }
  
  // Cleanup zombie entity
  if (ZombieSystem && ZombieSystem.removeZombie) {
    ZombieSystem.removeZombie(zombieEid);
  }
  
  // Give kill reward
  addGold(10);
  
  // Optional: Show death animation, sound, etc.
}

// Example: Wire into your existing damage system
function applyDamageToZombie(zombieEid, damage) {
  const health = ZombieHealth.get(zombieEid);
  if (health === undefined) return;
  
  const newHealth = Math.max(0, health - damage);
  ZombieHealth.set(zombieEid, newHealth);
  
  if (newHealth <= 0) {
    handleZombieDeath(zombieEid); // Call death handler
  }
}

// ============================================================================
// STEP 5: WIRE STASH PLACEMENT
// ============================================================================

function placeGoldStash(tileX, tileY) {
  const tileSize = 40;
  const worldX = (tileX + 0.5) * tileSize;
  const worldY = (tileY + 0.5) * tileSize;
  
  // Create stash entity
  goldStashEid = createGoldStash(worldX, worldY);
  
  // Notify wave system
  if (WaveSystem) {
    WaveSystem.onStashPlaced();
    console.log('[WaveSystem] Stash placed - Wave 1 will spawn at next night');
  }
  
  // Update UI
  if (stashStatus) {
    stashStatus.textContent = 'Ready';
    stashStatus.style.color = '#4ade80';
  }
}

// ============================================================================
// STEP 6: DEBUG COMMANDS (useful for testing)
// ============================================================================

// Add to window for console access
window.debugWaves = {
  getState: () => WaveSystem?.getState(),
  getDayNightState: () => DayNightSystem?.getState(),
  forceComplete: () => WaveSystem?.forceCompleteWave(),
  reset: () => WaveSystem?.reset(),
  isNight: () => DayNightSystem?.isNight(),
  getDayNumber: () => DayNightSystem?.getDayNumber(),
};

// Usage in console:
// debugWaves.getState()      // Check wave status
// debugWaves.forceComplete() // Skip wave
// debugWaves.isNight()       // Check if night

// ============================================================================
// STEP 7: UI UPDATES (show wave info to player)
// ============================================================================

// Update wave display every frame or on state change
function updateWaveUI() {
  if (!WaveSystem) return;
  
  const state = WaveSystem.getState();
  
  if (waveNumberDisplay) {
    waveNumberDisplay.textContent = `Wave ${state.wave}`;
  }
  
  if (wavePhaseDisplay) {
    wavePhaseDisplay.textContent = state.phase;
  }
  
  if (zombieCountDisplay) {
    zombieCountDisplay.textContent = `${state.alive}/${state.spawned}`;
  }
  
  if (dayNumberDisplay) {
    const dayNum = DayNightSystem?.getDayNumber() || 1;
    dayNumberDisplay.textContent = `Day ${dayNum}`;
  }
}

// ============================================================================
// CLEANUP: REMOVE OLD CODE
// ============================================================================

// After integration is working, you can remove:
// 1. Old wave-system.js imports and initialization
// 2. Manual updateDayNightCycle() calls
// 3. Manual checkWaveComplete() calls
// 4. External zombie counting logic
// 5. Old stash placement hooks

// The new system is completely self-contained and event-driven!

// ============================================================================
// SUMMARY
// ============================================================================

/*
FLOW:
1. Player places stash → WaveSystem.onStashPlaced()
2. Night falls → DayNightSystem.onNightStart → WaveSystem.onNightStart()
3. Wave spawns zombies → WaveSystem tracks them
4. Zombie dies → WaveSystem.onZombieDeath(eid)
5. Last zombie dies → WaveSystem auto-completes and advances
6. Next night → Process repeats

BENEFITS:
- No polling or frame-by-frame checks
- Event-driven architecture
- Self-healing state management
- Zero external dependencies
- Easy debugging with getState()
- Handles edge cases gracefully

TESTING:
1. Place stash
2. Wait for night (or fast-forward time)
3. Watch zombies spawn with stagger
4. Kill zombies - watch completion
5. Check console logs for clear flow
*/
