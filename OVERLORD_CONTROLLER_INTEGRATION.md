# Overlord Zombie Controller - Integration Guide

## ✨ New Module Created
**File:** `modules/overlord-zombie-controller.js`

Clean, modern architecture for pure Overlord control.

## 🏗️ Architecture

### The Controller's Role
- **Zombie Registry:** Tracks every zombie and their spawn context
- **Target Assignment:** Decides who each zombie should attack
- **Strategic Overrides:** Can redirect zombies mid-battle
- **Movement Instructions:** Provides pathfinding and tactical positioning
- **Command System:** Issues tactical commands to zombies

### Spawn Type → Target Mapping
- 🌊 **WAVE** spawns → Attack **stash** (night waves)
- 🎯 **BORDER** spawns → Hunt **player** (grid 17 border)
- 🔘 **MANUAL** spawns → Hunt **player** (button spawns)
- ❓ **UNKNOWN** → Attack **stash** (fallback)

## 📋 Integration Steps

### Step 1: Initialize Controller in zombie-system.js

Add import:
```javascript
import { initOverlordZombieController } from './overlord-zombie-controller.js';
```

Initialize alongside existing Overlord:
```javascript
// After line 247 (after existing overlord init)
const zombieController = initOverlordZombieController({
  tileSize,
  getPlayer: () => overlordPlayer,
  getGoldStash: () => overlordStash,
  queryNearby,
  getCurrentWave: () => {
    // TODO: Get current wave from wave system
    return 1;
  }
});

debug('[OVERLORD-CONTROLLER] ✓ Zombie Controller initialized');
```

### Step 2: Register Zombies on Spawn

In `spawnZombie()` function (around line 304), add registration:

```javascript
export function spawnZombie(x, y, zombieClass, color, tier, spawnType = 'unknown', spawnContext = {}) {
  // ... existing spawn code ...
  
  // Register with Overlord Controller
  if (zombieController) {
    zombieController.registerZombie(eid, spawnType, {
      ...spawnContext,
      position: { x, y },
      tier,
      color
    });
  }
  
  return eid;
}
```

### Step 3: Replace Target Determination

Find target determination code (around line 535):

**OLD:**
```javascript
// Determine target based on zombie class
let targetX, targetY;
if (zombieClass === 'player') {
  targetX = player.x;
  targetY = player.y;
} else {
  targetX = goldStash.x;
  targetY = goldStash.y;
}
```

**NEW:**
```javascript
// Ask Overlord Controller for target (pure centralized control)
let targetX, targetY;
if (zombieController) {
  const targetInfo = zombieController.getZombieTarget(eid);
  if (targetInfo.type === 'player') {
    targetX = player.x;
    targetY = player.y;
  } else {
    targetX = goldStash.x;
    targetY = goldStash.y;
  }
  
  // Debug log strategic overrides
  if (LOGGER_DEV && targetInfo.override && Math.random() < 0.05) {
    console.log(`[ZOMBIE] eid=${eid} target override: ${targetInfo.reason}`);
  }
} else {
  // Fallback if no controller
  targetX = goldStash.x;
  targetY = goldStash.y;
}
```

### Step 4: Use Controller for Movement Instructions

Replace Overlord AI call (around line 764):

**OLD:**
```javascript
const overlordAdjust = overlord.getUnifiedAdjustment(eid, x, y, targetX, targetY, velX, velY, zombieAI, swarmAI);
```

**NEW:**
```javascript
const overlordAdjust = zombieController 
  ? zombieController.getMovementInstructions(eid, x, y, targetX, targetY)
  : { x: 0, y: 0 };
```

### Step 5: Unregister on Death

In `killZombie()` or death handling (find where zombies are removed):

```javascript
function killZombie(eid) {
  // ... existing death code ...
  
  // Unregister from Controller
  if (zombieController) {
    zombieController.unregisterZombie(eid);
  }
  
  // ... rest of death code ...
}
```

### Step 6: Call Controller Update

In main update loop (around line 489):

```javascript
// Update Overlord Controller
if (zombieController) {
  const zombieEids = zombies.map(z => z.eid);
  zombieController.update(zombieEids, dt);
}
```

### Step 7: Update Wave System Spawns

In `wave-system-v2.js`, modify `spawnSingleZombie()`:

```javascript
function spawnSingleZombie(data) {
  const { tier, color, stats, stashPos, overlordPosition } = data;
  
  // Spawn zombie with WAVE type
  const eid = ZombieSystem.spawnZombie(
    spawnPos.x,
    spawnPos.y,
    'stash',  // Still pass class for compatibility
    color,
    tier,
    'wave',   // NEW: Spawn type
    {         // NEW: Context
      waveNumber: currentWave,
      fromWaveSystem: true
    }
  );
  
  return eid;
}
```

### Step 8: Update Border Spawns

Find border spawn code (might be in app.js or grid system):

```javascript
function spawnBorderZombie(x, y, tier) {
  const eid = ZombieSystem.spawnZombie(
    x,
    y,
    'player',  // Still pass class for compatibility
    'red',
    tier,
    'border',  // NEW: Spawn type
    {          // NEW: Context
      gridCell: 17,
      fromBorder: true
    }
  );
  
  return eid;
}
```

### Step 9: Update Manual Spawns

Find manual spawn button code:

```javascript
function spawnManualZombie(x, y) {
  const eid = ZombieSystem.spawnZombie(
    x,
    y,
    'player',  // Class
    'green',
    1,
    'manual',  // NEW: Spawn type
    {          // NEW: Context
      playerInitiated: true,
      spawnTime: Date.now()
    }
  );
  
  return eid;
}
```

### Step 10: Export Controller

In zombie-system.js, add to return object:

```javascript
return {
  // ... existing exports ...
  getController: () => zombieController,  // NEW
};
```

## 🧪 Testing Checklist

### Test 1: Wave Zombies Attack Stash
- [ ] Start night wave
- [ ] Check console: zombies registered as 'wave'
- [ ] Verify: zombies move toward stash
- [ ] Console should show: `Registered zombie X (wave) → Target: stash`

### Test 2: Border Zombies Hunt Player
- [ ] Spawn zombie at grid 17 border
- [ ] Check console: zombie registered as 'border'
- [ ] Verify: zombie chases player
- [ ] Console should show: `Registered zombie X (border) → Target: player`

### Test 3: Manual Button Zombies Hunt Player
- [ ] Click spawn zombie button
- [ ] Check console: zombie registered as 'manual'
- [ ] Verify: zombie chases player
- [ ] Console should show: `Registered zombie X (manual) → Target: player`

### Test 4: Strategic Override
- [ ] Spawn many zombies (15+)
- [ ] Strategy should change to OVERWHELM
- [ ] ALL zombies converge on stash
- [ ] Border zombies should override to stash

### Test 5: Obstacle Avoidance
- [ ] Place trees between zombies and target
- [ ] Zombies should path around smoothly
- [ ] No getting stuck on obstacles

## 📊 Debug Commands

In browser console:

```javascript
// Get controller status
const controller = ZombieSystem.getController();
console.log(controller.getStatus());

// Check current strategy
console.log(controller.getCurrentStrategy());

// Manual registration test
controller.registerZombie(99999, 'manual', { test: true });
```

## 🎯 Benefits of New Module

### Clean Separation
- ✅ Controller handles logic
- ✅ zombie-system handles rendering/physics
- ✅ Clear API boundaries

### Flexibility
- ✅ Easy to add new spawn types
- ✅ Strategic overrides are simple
- ✅ Can extend without touching old code

### Maintainability
- ✅ Well-documented
- ✅ Single responsibility
- ✅ Easy to test in isolation

### Future Extensions
- Add new spawn types easily
- Implement complex strategies
- Add machine learning
- Create squad system
- Implement zombie communication

## 🚀 Migration Path

1. ✅ Create new module
2. ⏳ Initialize in zombie-system.js
3. ⏳ Update spawnZombie() to accept spawn type
4. ⏳ Replace target determination
5. ⏳ Replace movement instructions
6. ⏳ Update all spawn locations
7. ⏳ Test each spawn type
8. ⏳ Test strategic overrides
9. ⏳ Performance testing
10. ✅ Gradually deprecate old overlord (optional)

## 📝 Notes

- Old overlord can coexist during migration
- Controller is independent - won't break existing code
- Can enable/disable by checking `if (zombieController)`
- Gradual migration is safe

---

**Result:** Pure centralized AI with clean, modern architecture aligned with your modularization goals!
