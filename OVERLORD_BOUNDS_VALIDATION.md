# Overlord Out-of-Bounds (OOB) Protection

## 🌍 Feature: World Bounds Enforcement

The Overlord now prevents **Out-of-Bounds (OOB) spawns** by enforcing world boundaries with a safety margin.

---

## 📏 The Rules

### World Bounds
```javascript
WORLD_MIN_X = 0
WORLD_MIN_Y = 0
WORLD_MAX_X = 16800 (worldSize.w)
WORLD_MAX_Y = 16800 (worldSize.h)
```

### Safety Margin
```javascript
BOUNDS_MARGIN = tileSize * 2  // 2 tiles = 80px safety margin
```

**Purpose:**
- ✅ Prevents zombies spawning outside playable area
- ✅ 2-tile safety margin from world edges
- ✅ Automatic clamping to valid positions
- ✅ Multi-step correction (bounds + stash distance)

---

## 🔧 How It Works

### Validation Priority

The Overlord validates in this order:

1. **Bounds Check** - Is position inside world?
2. **Safety Margin** - Is position away from edges?
3. **Stash Distance** - Is position 20+ tiles from stash?

### Multi-Step Correction

```
Step 1: Clamp to world bounds
  OOB position (17000, 17000) 
  → Clamped to (16720, 16720)  // 16800 - 80 margin

Step 2: Check stash distance
  If < 20 tiles from stash
  → Push outward to 20 tiles

Step 3: Re-clamp if needed
  If stash push went OOB
  → Re-clamp to bounds
```

---

## 📊 Validation Functions

### 1. `isWithinBounds(x, y)`
Check if position is inside world (hard bounds).

```javascript
const inBounds = controller.isWithinBounds(100, 100);
// true: position is in world

const outOfBounds = controller.isWithinBounds(20000, 20000);
// false: outside world
```

### 2. `isWithinSafeBounds(x, y)`
Check if position respects safety margin from edges.

```javascript
const safe = controller.isWithinSafeBounds(100, 100);
// true: safe distance from edges

const tooClose = controller.isWithinSafeBounds(10, 10);
// false: too close to edge (< 80px margin)
```

### 3. `clampToBounds(x, y)`
Clamp position to safe bounds.

```javascript
const clamped = controller.clampToBounds(20000, 20000);
// {
//   x: 16720,
//   y: 16720,
//   clamped: true,
//   originalX: 20000,
//   originalY: 20000
// }
```

### 4. `getWorldBounds()`
Get world boundary values.

```javascript
const bounds = controller.getWorldBounds();
// {
//   minX: 0,
//   minY: 0,
//   maxX: 16800,
//   maxY: 16800
// }
```

---

## 🧪 Examples

### Example 1: OOB Spawn (Far Outside)
```
Attempted Spawn: (20000, 20000)
World Max: (16800, 16800)
Margin: 80px

→ Clamped to: (16720, 16720)  ✓
```

### Example 2: Near Edge Spawn
```
Attempted Spawn: (16750, 16750)
Too close to edge: 50px from edge (< 80px margin)

→ Clamped to: (16720, 16720)  ✓
```

### Example 3: Combined Correction
```
Attempted Spawn: (17000, 17000) - OOB!
Stash at: (500, 500)

Step 1: Clamp to bounds
  → (16720, 16720)

Step 2: Check stash distance
  Distance: 23,000px ✓ (> 800px required)
  No stash correction needed

Final Position: (16720, 16720)  ✓
```

### Example 4: Stash Push Goes OOB
```
Attempted Spawn: (550, 550) - Too close to stash!
Stash at: (500, 500)
Required distance: 800px
Current distance: 70px

Step 1: Bounds check
  → (550, 550) is in bounds ✓

Step 2: Push away from stash
  Push direction: northeast
  → (1207, 1207) - 800px from stash

Step 3: Re-clamp (no change needed)
  → (1207, 1207) still in bounds ✓

Final Position: (1207, 1207)  ✓
```

### Example 5: Corner Case - Near Edge AND Near Stash
```
Attempted Spawn: (100, 100) - Too close to stash!
Stash at: (500, 500)
World bounds: 0-16800

Step 1: Bounds check
  → (100, 100) is in bounds ✓

Step 2: Push away from stash (southwest direction)
  Direction would go to: (-265, -265) - OOB!

Step 3: Re-clamp to bounds
  → (80, 80) - at edge margin

Final Position: (80, 80)  ✓
Note: Best possible position given constraints
```

---

## 🚨 Console Warnings

### OOB Detection:
```
[OVERLORD-CONTROLLER] ⚠️ Zombie 12345 spawned out of bounds!
[OVERLORD-CONTROLLER] Position: (20000, 20000)
[OVERLORD-CONTROLLER] World bounds: 0-16800 x 0-16800
[OVERLORD-CONTROLLER] 🌍 Position clamped to world bounds
[OVERLORD-CONTROLLER] Original: (20000, 20000)
[OVERLORD-CONTROLLER] Clamped: (16720, 16720)
```

### Edge Proximity:
```
[OVERLORD-CONTROLLER] ⚠️ Zombie 12345 too close to world edge!
[OVERLORD-CONTROLLER] Position: (16750, 16750)
[OVERLORD-CONTROLLER] Required margin: 80px
```

### Multi-Step Correction:
```
[OVERLORD-CONTROLLER] 🌍 Position clamped to world bounds
[OVERLORD-CONTROLLER] Original: (17000, 17000)
[OVERLORD-CONTROLLER] Clamped: (16720, 16720)
[OVERLORD-CONTROLLER] ⚠️ Zombie 12345 spawned too close to stash!
[OVERLORD-CONTROLLER] 📍 Corrected spawn position for zombie 12345
[OVERLORD-CONTROLLER] 🔄 Re-clamped after stash push
```

---

## 🔌 Integration

### Automatic in Registration
```javascript
// Spawn anywhere - Overlord handles validation
ZombieSystem.spawnZombie(
  20000, 20000,  // Way OOB!
  'player',
  'green',
  1,
  'manual',
  { position: { x: 20000, y: 20000 } }
);

// Overlord automatically:
// 1. Clamps to (16720, 16720)
// 2. Checks stash distance
// 3. Logs corrections
// 4. Registers with corrected position
```

### Manual Pre-Validation
```javascript
const controller = ZombieSystem.getController();

// Check if position is safe
const validation = controller.validateSpawnPosition(x, y);

if (validation.reason === 'OUT_OF_BOUNDS') {
  console.log('Position is outside world!');
}

if (validation.reason === 'TOO_CLOSE_TO_EDGE') {
  console.log('Position too close to edge!');
}

// Get corrected position
const corrected = controller.getCorrectedSpawnPosition(x, y);
if (corrected.corrected) {
  console.log(`Position corrected: ${corrected.reasons.join(', ')}`);
  x = corrected.x;
  y = corrected.y;
}
```

---

## 📋 Validation Reasons

### Success Cases
- `VALID_POSITION` - Position is perfect (in bounds + away from stash)
- `NO_STASH` - Position in bounds, no stash to check

### Failure Cases
- `OUT_OF_BOUNDS` - Position outside world
- `TOO_CLOSE_TO_EDGE` - Within safety margin of edge
- `TOO_CLOSE_TO_STASH` - Less than 20 tiles from stash

### Correction Reasons
- `CLAMPED_TO_BOUNDS` - Position was clamped to world
- `SPAWNED_ON_STASH` - Exactly on stash, pushed random direction
- `TOO_CLOSE_TO_STASH` - Pushed away from stash
- `RE_CLAMPED_AFTER_STASH_PUSH` - Stash push went OOB, re-clamped

---

## 🎮 Testing

### Test 1: Far OOB Spawn
```javascript
const controller = ZombieSystem.getController();

// Try spawning way outside
ZombieSystem.spawnZombie(
  50000, 50000,
  'player', 'green', 1,
  'manual',
  { position: { x: 50000, y: 50000 } }
);

// Check console for clamping message
```

### Test 2: Edge Spawn
```javascript
// Try spawning at edge
ZombieSystem.spawnZombie(
  10, 10,
  'player', 'green', 1,
  'manual',
  { position: { x: 10, y: 10 } }
);

// Should clamp to (80, 80) - safety margin
```

### Test 3: Validate API
```javascript
const controller = ZombieSystem.getController();
const bounds = controller.getWorldBounds();

console.log('World bounds:', bounds);
// { minX: 0, minY: 0, maxX: 16800, maxY: 16800 }

console.log('In bounds:', controller.isWithinBounds(1000, 1000));
// true

console.log('In safe bounds:', controller.isWithinSafeBounds(50, 50));
// false (too close to edge)
```

---

## ⚙️ Configuration

### Change World Size
In `zombie-system.js` controller initialization:
```javascript
const zombieController = initOverlordZombieController({
  tileSize,
  getPlayer: () => overlordPlayer,
  getGoldStash: () => overlordStash,
  queryNearby,
  getCurrentWave: () => 1,
  worldSize: { w: 20000, h: 20000 }  // ← Change here
});
```

### Change Safety Margin
In `overlord-zombie-controller.js`:
```javascript
// Current: 2 tiles
const BOUNDS_MARGIN = tileSize * 2;

// Make it 5 tiles:
const BOUNDS_MARGIN = tileSize * 5;

// Make it 1 tile:
const BOUNDS_MARGIN = tileSize * 1;
```

---

## 🔍 Complete Validation Flow

```
Spawn Request (x, y)
      ↓
[1] Check World Bounds
      ↓
  Out of Bounds? → Clamp to bounds
      ↓
[2] Check Safety Margin
      ↓
  Too close to edge? → Clamp inward
      ↓
[3] Check Stash Distance
      ↓
  Too close? → Push outward
      ↓
[4] Re-check Bounds
      ↓
  Went OOB? → Re-clamp
      ↓
Final Valid Position ✓
```

---

## ✅ Summary

**Overlord Bounds Protection:**

✅ **World bounds enforced** (0-16800 x 0-16800)  
✅ **Safety margin** from edges (2 tiles)  
✅ **Automatic clamping** of OOB positions  
✅ **Multi-step correction** (bounds + stash + re-clamp)  
✅ **Clear logging** of all corrections  
✅ **API available** for manual validation  
✅ **Works with** stash distance validation  

**Result:** No more OOB spawns! All zombies spawn within playable area with proper safety margins! 🌍✅
