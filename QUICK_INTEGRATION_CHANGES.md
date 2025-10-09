# Quick Integration Changes - Copy & Paste Ready

## File 1: zombie-system.js

### Add Import (top of file, around line 7)
```javascript
import { initOverlordZombieController } from './overlord-zombie-controller.js';
```

### Initialize Controller (around line 253, after overlord init)
```javascript
const zombieController = initOverlordZombieController({
  tileSize,
  getPlayer: () => overlordPlayer,
  getGoldStash: () => overlordStash,
  queryNearby,
  getCurrentWave: () => 1  // TODO: Get from wave system
});
debug('[OVERLORD-CONTROLLER] ✓ Zombie Controller initialized');
```

### Update spawnZombie function signature (line 304)
**Change:**
```javascript
export function spawnZombie(x, y, zombieClass, color, tier) {
```
**To:**
```javascript
export function spawnZombie(x, y, zombieClass, color, tier, spawnType = 'unknown', spawnContext = {}) {
```

### Register zombie after creation (add after eid is created, around line 450)
```javascript
// Register with Overlord Controller
if (zombieController) {
  zombieController.registerZombie(eid, spawnType, {
    ...spawnContext,
    position: { x, y },
    tier,
    color
  });
}
```

### Replace target determination (around line 535)
**Replace this:**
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

**With this:**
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
} else {
  targetX = goldStash.x;
  targetY = goldStash.y;
}
```

### Update AI control (around line 764)
**Replace this:**
```javascript
const overlordAdjust = overlord.getUnifiedAdjustment(eid, x, y, targetX, targetY, velX, velY, zombieAI, swarmAI);
```

**With this:**
```javascript
const overlordAdjust = zombieController 
  ? zombieController.getMovementInstructions(eid, x, y, targetX, targetY)
  : { x: 0, y: 0 };
```

### Add controller update (around line 489, in main update)
```javascript
// Update Overlord Controller
if (zombieController) {
  const zombieEids = zombies.map(z => z.eid);
  zombieController.update(zombieEids, dt);
}
```

### Export controller (add to return object)
```javascript
return {
  // ... existing exports ...
  getController: () => zombieController,
};
```

---

## File 2: wave-system-v2.js

### Update spawnSingleZombie (around line 224)
**Add spawn type and context:**
```javascript
function spawnSingleZombie(data) {
  const { tier, color, stats, stashPos, overlordPosition } = data;

  // ... existing spawn position code ...

  const eid = spawnZombie(
    spawnPos.x,
    spawnPos.y,
    'stash',
    color,
    tier,
    'wave',      // ← ADD THIS: spawn type
    {            // ← ADD THIS: context
      waveNumber: currentWave,
      fromWaveSystem: true
    }
  );

  // ... rest of function ...
}
```

---

## File 3: Border/Manual Spawns (find relevant file)

### Border Spawns
```javascript
// When spawning from grid 17 border:
const eid = ZombieSystem.spawnZombie(
  x, y,
  'player',
  'red',
  tier,
  'border',    // ← Spawn type
  { gridCell: 17 }
);
```

### Manual Button Spawns
```javascript
// When spawning from button:
const eid = ZombieSystem.spawnZombie(
  x, y,
  'player',
  'green',
  1,
  'manual',    // ← Spawn type
  { playerInitiated: true }
);
```

---

## Quick Test

After making changes, in browser console:
```javascript
// Check controller is working
const controller = ZombieSystem.getController();
console.log(controller.getStatus());

// Expected output:
// {
//   strategy: 'ASSAULT_STASH',
//   registeredZombies: 5,
//   activeCommands: 5,
//   spawnTypeCounts: { wave: 3, border: 1, manual: 1 }
// }
```

---

## Summary of Changes

| File | Lines Changed | What Changed |
|------|---------------|--------------|
| `zombie-system.js` | ~50 lines | Import, init, target logic, AI control |
| `wave-system-v2.js` | ~5 lines | Add spawn type/context |
| Border spawns | ~3 lines | Add spawn type |
| Manual spawns | ~3 lines | Add spawn type |

**Total:** ~60 lines of code changes for complete Overlord control!
