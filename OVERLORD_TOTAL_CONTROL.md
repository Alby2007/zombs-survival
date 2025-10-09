# Overlord Total Control - Design Document

## 🎯 Goal
**Remove all individual zombie decision-making. The Overlord is the only intelligence.**

## Current Problem
Zombies currently decide their own targets based on `ZombieClass`:
- `zombieClass === 'player'` → chase player
- `zombieClass === 'stash'` → chase stash

This is **decentralized** and limits Overlord's tactical flexibility.

## New Architecture

### Zombies = Mindless Bodies
Zombies have:
- ❌ NO target selection logic
- ❌ NO pathfinding decisions  
- ✅ ONLY position and movement

### Overlord = The Brain
Overlord controls:
- ✅ Target assignment (who should I attack?)
- ✅ Pathfinding (how do I get there?)
- ✅ Strategic positioning (where should I be?)

## Implementation Plan

### Step 1: Overlord Tracks Spawn Context

Add to `grand-zombie-overlord.js`:

```javascript
// Zombie registry - Overlord's knowledge of every zombie
const zombieRegistry = new Map(); // eid -> { spawnType, assignedTarget, spawnTime }

/**
 * Notify Overlord that a zombie was spawned
 * @param {number} eid - Zombie entity ID
 * @param {string} spawnType - 'wave' | 'border' | 'manual' | 'unknown'
 * @param {object} spawnContext - Additional context (position, tier, etc.)
 */
function registerZombie(eid, spawnType, spawnContext) {
  zombieRegistry.set(eid, {
    spawnType,
    assignedTarget: determineTargetForSpawnType(spawnType),
    spawnTime: performance.now(),
    context: spawnContext
  });
  
  if (LOGGER_DEV) {
    console.log(`[OVERLORD] Registered zombie ${eid} (${spawnType}) → Target: ${assignedTarget}`);
  }
}

/**
 * Determine target based on spawn type
 */
function determineTargetForSpawnType(spawnType) {
  switch (spawnType) {
    case 'wave':
      return 'stash'; // Wave zombies attack base
    case 'border':
      return 'player'; // Grid 17 border zombies hunt player
    case 'manual':
      return 'player'; // Button-spawned zombies hunt player
    default:
      return 'stash'; // Default to stash if unknown
  }
}

/**
 * Get target for a specific zombie
 */
function getZombieTarget(eid) {
  const zombie = zombieRegistry.get(eid);
  if (!zombie) {
    // Zombie not registered - assign default
    return { type: 'stash', override: false };
  }
  
  // Check if Overlord wants to override for tactical reasons
  const strategicOverride = shouldOverrideTarget(eid, zombie);
  if (strategicOverride) {
    return strategicOverride;
  }
  
  return { type: zombie.assignedTarget, override: false };
}

/**
 * Strategic target override
 * Overlord can change targets mid-battle for tactical advantage
 */
function shouldOverrideTarget(eid, zombie) {
  // Example: If player is vulnerable, redirect stash zombies to player
  if (zombie.assignedTarget === 'stash' && currentStrategy === 'HUNT') {
    return { type: 'player', override: true, reason: 'HUNT_STRATEGY' };
  }
  
  // Example: If stash is exposed, redirect all zombies to stash
  if (zombie.assignedTarget === 'player' && isStashVulnerable()) {
    return { type: 'stash', override: true, reason: 'STASH_VULNERABLE' };
  }
  
  return null;
}

/**
 * Unregister zombie when killed
 */
function unregisterZombie(eid) {
  zombieRegistry.delete(eid);
  coverCache.delete(eid);
  activeCommands.delete(eid);
}
```

### Step 2: Modify Zombie System to Ask Overlord

In `zombie-system.js`, change target determination:

**OLD CODE (Lines 535-550):**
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

**NEW CODE:**
```javascript
// Ask Overlord for target (Overlord controls ALL decisions)
let targetX, targetY;
if (overlord) {
  const target = overlord.getZombieTarget(eid);
  if (target.type === 'player') {
    targetX = player.x;
    targetY = player.y;
  } else {
    targetX = goldStash.x;
    targetY = goldStash.y;
  }
} else {
  // Fallback if no overlord
  targetX = goldStash.x;
  targetY = goldStash.y;
}
```

### Step 3: Update Spawn Functions

Each spawn location needs to tell Overlord the context:

#### Wave System (`wave-system-v2.js`)
```javascript
function spawnSingleZombie(data) {
  const eid = createZombie(/* ... */);
  
  // Notify Overlord
  const overlord = getOverlord();
  if (overlord) {
    overlord.registerZombie(eid, 'wave', {
      waveNumber: currentWave,
      position: { x: spawnPos.x, y: spawnPos.y },
      tier: data.tier
    });
  }
  
  return eid;
}
```

#### Border Spawner
```javascript
function spawnBorderZombie(x, y, tier) {
  const eid = createZombie(/* ... */);
  
  // Notify Overlord - this is a player hunter
  const overlord = getOverlord();
  if (overlord) {
    overlord.registerZombie(eid, 'border', {
      gridCell: 17,
      position: { x, y },
      tier
    });
  }
  
  return eid;
}
```

#### Manual Button
```javascript
function spawnManualZombie(x, y) {
  const eid = createZombie(/* ... */);
  
  // Notify Overlord - button spawns hunt player
  const overlord = getOverlord();
  if (overlord) {
    overlord.registerZombie(eid, 'manual', {
      position: { x, y },
      playerInitiated: true
    });
  }
  
  return eid;
}
```

### Step 4: Overlord Provides Complete Instructions

Update `getUnifiedAdjustment()` to provide full path:

```javascript
function getUnifiedAdjustment(eid, x, y, targetX, targetY, velX, velY, zombieAI, swarmAI) {
  // Verify zombie is registered
  if (!zombieRegistry.has(eid)) {
    registerZombie(eid, 'unknown', { x, y });
  }
  
  const command = activeCommands.get(eid);
  let adjustX = 0;
  let adjustY = 0;
  
  // 1. OBSTACLE AVOIDANCE - Navigate around obstacles
  const obstacleAvoid = calculateObstacleAvoidance(eid, x, y, targetX, targetY);
  adjustX += obstacleAvoid.x;
  adjustY += obstacleAvoid.y;
  
  // 2. STRATEGIC COMMANDS - Tactical positioning
  if (command) {
    const strategic = getStrategicAdjustment(eid, x, y, targetX, targetY);
    adjustX += strategic.x;
    adjustY += strategic.y;
  }
  
  // 3. SWARM COORDINATION - Group tactics
  if (swarmAI && typeof swarmAI.getSwarmAdjustment === 'function') {
    const swarm = swarmAI.getSwarmAdjustment(eid, x, y, targetX, targetY);
    if (swarm) {
      adjustX += swarm.x * 0.3;
      adjustY += swarm.y * 0.3;
    }
  }
  
  return { x: adjustX, y: adjustY };
}
```

## Benefits

### 1. **Pure Centralized Intelligence**
- Overlord knows every zombie's purpose
- Can override targets tactically
- Full battlefield awareness

### 2. **Tactical Flexibility**
- Wave zombies can switch to player if vulnerable
- Border zombies can assist with stash assault
- Dynamic target reassignment

### 3. **Strategic Coordination**
- "Send 5 wave zombies to distract player while main force hits stash"
- "All zombies converge on player for HUNT strategy"
- "Protect high-tier zombies by surrounding them with low-tier"

### 4. **Cleaner Architecture**
- Zombies = dumb bodies
- Overlord = smart brain
- Clear separation of concerns

## Testing

### Test 1: Wave Zombies Target Stash
```javascript
// Spawn wave zombie
const waveZombie = spawnZombie(x, y, 'stash', 'green', 1);
// Verify: Overlord assigned 'stash' target
// Verify: Zombie moves toward stash
```

### Test 2: Border Zombies Target Player
```javascript
// Spawn border zombie at grid 17
const borderZombie = spawnBorderZombie(x, y, 2);
// Verify: Overlord assigned 'player' target
// Verify: Zombie chases player
```

### Test 3: Manual Zombies Target Player
```javascript
// Click spawn zombie button
// Verify: Overlord assigned 'player' target
// Verify: Zombie hunts player
```

### Test 4: Strategic Override
```javascript
// HUNT strategy active
// Wave zombies should temporarily target player
// Verify: Overlord overrides stash → player
```

## Migration Path

1. ✅ **Phase 1:** Add zombie registry to Overlord
2. ✅ **Phase 2:** Implement `getZombieTarget()` and `registerZombie()`
3. ✅ **Phase 3:** Update zombie-system.js target determination
4. ✅ **Phase 4:** Update all spawn locations to register with Overlord
5. ✅ **Phase 5:** Test each spawn type
6. ✅ **Phase 6:** Implement strategic overrides

## Files to Modify

1. `modules/grand-zombie-overlord.js` - Add registry system
2. `modules/zombie-system.js` - Ask Overlord for targets
3. `modules/wave-system-v2.js` - Register wave spawns
4. `app.js` or relevant - Register border/manual spawns

---

**Result:** Overlord becomes the singular intelligence controlling all zombie behavior. Zombies are just bodies executing Overlord's instructions.
