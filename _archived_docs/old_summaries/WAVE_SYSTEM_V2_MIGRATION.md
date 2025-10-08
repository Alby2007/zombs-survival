# Wave System V2 Migration Guide

## Overview

The new system consists of two modules designed to work perfectly together:

- **`day-night-system.js`** - State machine for day/night cycle with event emissions
- **`wave-system-v2.js`** - Robust wave management with self-healing state tracking

## Key Improvements

### Day/Night System
- ✅ Clear state machine with phase transitions
- ✅ Event-based architecture (onNightStart, onDayStart, onPhaseChange)
- ✅ No polling - events fire exactly once per transition
- ✅ Cycle counter for tracking days

### Wave System V2
- ✅ Tracks spawned vs expected zombies
- ✅ Handles spawn failures gracefully (reduces expected count)
- ✅ Self-contained zombie tracking via `onZombieDeath(entityId)`
- ✅ Clear state machine: idle → spawning → active → complete
- ✅ Automatic cleanup of timeouts
- ✅ No external dependencies for zombie counting

## Integration in app.js

### Step 1: Import New Modules

```javascript
import { initDayNightSystem } from './modules/day-night-system.js';
import { initWaveSystem } from './modules/wave-system-v2.js';
```

### Step 2: Initialize Day/Night System

```javascript
// Initialize Day/Night Cycle
const DayNightSystem = initDayNightSystem({
  onNightStart: (cycleCount) => {
    console.log(`Night ${cycleCount + 1} started`);
    if (WaveSystem) {
      WaveSystem.onNightStart();
    }
  },
  onDayStart: (cycleCount) => {
    console.log(`Day ${cycleCount + 1} started`);
  },
  onPhaseChange: (oldPhase, newPhase, cycleCount) => {
    // Optional: track all phase transitions
  },
  CYCLE_MS: CONST.CYCLE_MS,
  FADE_MS: CONST.FADE_MS,
});
```

### Step 3: Initialize Wave System

```javascript
// Initialize Wave System
const WaveSystem = initWaveSystem({
  spawnZombie: (config) => {
    if (ZombieSystem && ZombieSystem.spawnZombie) {
      const eid = ZombieSystem.spawnZombie(
        config.x, 
        config.y, 
        config.class, 
        config.color, 
        config.tier
      );
      return eid; // IMPORTANT: Return entity ID for tracking
    }
    return null;
  },
  worldSize: { w: 16800, h: 16800 },
  getGoldStashPosition: () => {
    if (!goldStashEid) return null;
    return { x: WorldX.get(goldStashEid), y: WorldY.get(goldStashEid) };
  },
  getTileSize: () => 40,
  onWaveStart: (waveNumber) => {
    console.log(`Wave ${waveNumber} started!`);
    // Update UI
  },
  onWaveComplete: (waveNumber, stats) => {
    console.log(`Wave ${waveNumber} complete! Stats:`, stats);
    // Update UI, give rewards, etc.
  },
  onZombieSpawned: (zombieData) => {
    // Optional: track individual spawns
  },
});
```

### Step 4: Update Game Loop

```javascript
function gameLoop(nowWall) {
  // Update day/night cycle
  const cycleState = DayNightSystem.update(nowWall, t0);
  
  // Update world visuals with cycle state
  updateWorldTOD(nowWall);
  updateTimebar(nowPerf);
  
  // ... rest of game loop
}
```

### Step 5: Wire Zombie Deaths

```javascript
// In your zombie death handler
function onZombieKilled(zombieEid) {
  console.log(`[Combat] Zombie ${zombieEid} killed!`);
  
  // Notify wave system
  if (WaveSystem) {
    WaveSystem.onZombieDeath(zombieEid);
  }
  
  // Clean up zombie entity
  if (ZombieSystem) {
    ZombieSystem.removeZombie(zombieEid);
  }
}
```

### Step 6: Wire Stash Placement

```javascript
// When gold stash is placed
function onGoldStashPlaced() {
  goldStashEid = /* ... */;
  
  if (WaveSystem) {
    WaveSystem.onStashPlaced();
  }
}
```

## Removing Old System

Once integrated, you can remove:
- The old `updateDayNightCycle()` call in wave-system.js
- External zombie counting in `checkWaveComplete()`
- Manual wave state management

## Debugging

Check wave state anytime:
```javascript
console.log(WaveSystem.getState());
// {
//   wave: 3,
//   phase: 'active',
//   stashPlaced: true,
//   spawned: 15,
//   expected: 15,
//   alive: 8
// }
```

Check day/night state:
```javascript
console.log(DayNightSystem.getState());
// { phase: 'night', cycleCount: 2 }
```

## Benefits

1. **Robust State Management** - No more stuck states
2. **Self-Healing** - Handles spawn failures automatically
3. **Clear Events** - No polling or frame-by-frame checks
4. **Easy Debugging** - `getState()` shows everything
5. **Zero External Dependencies** - Wave system tracks its own zombies

## Testing

```javascript
// Force complete a wave (for testing)
WaveSystem.forceCompleteWave();

// Reset to wave 1
WaveSystem.reset();

// Check if it's night
if (DayNightSystem.isNight()) {
  console.log('It is currently night');
}
```
