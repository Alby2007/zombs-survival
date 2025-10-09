# Overlord Spawn Validation System

## 🎯 Feature: Minimum Spawn Distance Enforcement

The Overlord now enforces a **20-tile minimum distance** from the Gold Stash for all zombie spawns.

---

## 📏 The Rule

```javascript
MIN_SPAWN_DISTANCE_FROM_STASH = tileSize * 20
```

**Default:** 20 tiles = 800 pixels (with 40px tiles)

**Purpose:** 
- Prevents zombies spawning directly on top of the stash
- Gives player time to react to spawns
- Creates strategic spawn positioning
- Maintains game balance

---

## 🔧 How It Works

### 1. **Validation on Registration**

When a zombie is registered with the Overlord:

```javascript
zombieController.registerZombie(eid, 'wave', {
  position: { x: 100, y: 100 },  // Spawn position
  tier: 2
});
```

The Overlord automatically:
1. Checks distance from stash
2. If too close (< 20 tiles), logs warning
3. Calculates corrected position
4. Updates spawn context with corrected position

### 2. **Validation Function**

```javascript
const validation = controller.validateSpawnPosition(x, y);

// Returns:
{
  valid: true/false,
  reason: 'VALID_DISTANCE' | 'TOO_CLOSE_TO_STASH' | 'NO_STASH',
  distance: 850.5,           // Actual distance
  required: 800,             // Minimum required
  stashPos: { x: 500, y: 500 } // Stash location
}
```

### 3. **Correction Function**

```javascript
const corrected = controller.getCorrectedSpawnPosition(x, y);

// Returns:
{
  x: 600,                  // Corrected X
  y: 700,                  // Corrected Y
  corrected: true,         // Was correction needed?
  reason: 'TOO_CLOSE',     // Why corrected
  originalDistance: 450    // Original distance
}
```

---

## 📊 Correction Logic

### Case 1: Too Close to Stash
```
Original Position: (520, 550)
Stash Position: (500, 500)
Distance: 50px (< 800px required)

Action: Push outward along same direction
Corrected Position: (620, 700)
Distance: 800px ✓
```

### Case 2: Exactly on Stash
```
Original Position: (500, 500)
Stash Position: (500, 500)
Distance: 0px

Action: Push in random direction
Corrected Position: (500 + cos(θ) * 800, 500 + sin(θ) * 800)
Distance: 800px ✓
```

### Case 3: Already Valid
```
Original Position: (1500, 1500)
Stash Position: (500, 500)
Distance: 1414px (> 800px required)

Action: None needed
Position Unchanged ✓
```

---

## 🧪 Console Logs

### When Validation Fails:
```
[OVERLORD-CONTROLLER] ⚠️ Zombie 12345 spawned too close to stash!
[OVERLORD-CONTROLLER] Distance: 450px, Required: 800px
[OVERLORD-CONTROLLER] 📍 Corrected spawn position for zombie 12345
[OVERLORD-CONTROLLER] Original: (520, 550)
[OVERLORD-CONTROLLER] Corrected: (620, 700)
[OVERLORD-CONTROLLER] ✓ Registered zombie 12345 (wave) → Target: stash
```

### When Validation Passes:
```
[OVERLORD-CONTROLLER] ✓ Registered zombie 12345 (wave) → Target: stash
```

---

## 🔌 Integration Examples

### Example 1: Wave System
```javascript
// wave-system-v2.js
function spawnSingleZombie(data) {
  const spawnPos = calculateSpawnPosition();
  
  // Spawn with position in context
  const eid = spawnZombie(
    spawnPos.x,
    spawnPos.y,
    'stash',
    'green',
    tier,
    'wave',
    {
      waveNumber: currentWave,
      position: { x: spawnPos.x, y: spawnPos.y } // ← Overlord validates this
    }
  );
}
```

### Example 2: Pre-validation Before Spawn
```javascript
// Check before spawning
const controller = ZombieSystem.getController();
const validation = controller.validateSpawnPosition(x, y);

if (!validation.valid) {
  // Get corrected position
  const corrected = controller.getCorrectedSpawnPosition(x, y);
  x = corrected.x;
  y = corrected.y;
  console.log('Spawn position corrected!');
}

// Now spawn at valid position
const eid = ZombieSystem.spawnZombie(x, y, 'player', 'green', 1);
```

### Example 3: Check Minimum Distance
```javascript
const controller = ZombieSystem.getController();
const minDist = controller.getMinSpawnDistance();
console.log(`Minimum spawn distance: ${minDist}px`);
// Output: Minimum spawn distance: 800px
```

---

## 🎮 Testing

### Test 1: Spawn Near Stash
```javascript
const controller = ZombieSystem.getController();

// Try to spawn very close to stash (assume stash at 500, 500)
ZombieSystem.spawnZombie(
  520, 520,  // Only 28px away
  'player',
  'green',
  1,
  'manual',
  { position: { x: 520, y: 520 } }
);

// Console will show:
// ⚠️ Zombie X spawned too close to stash!
// Distance: 28px, Required: 800px
// 📍 Corrected spawn position...
```

### Test 2: Spawn at Valid Distance
```javascript
// Spawn far from stash
ZombieSystem.spawnZombie(
  1500, 1500,  // Far away
  'player',
  'green',
  1,
  'manual',
  { position: { x: 1500, y: 1500 } }
);

// Console will show:
// ✓ Registered zombie X (manual) → Target: player
// (No warning)
```

### Test 3: Check Validation API
```javascript
const controller = ZombieSystem.getController();

// Test various positions
const tests = [
  { x: 520, y: 520, label: 'Near stash' },
  { x: 1500, y: 1500, label: 'Far away' },
  { x: 500, y: 500, label: 'On stash' }
];

tests.forEach(test => {
  const result = controller.validateSpawnPosition(test.x, test.y);
  console.log(`${test.label}: ${result.valid ? 'VALID' : 'INVALID'}`);
  console.log(`  Distance: ${result.distance?.toFixed(0)}px`);
});
```

---

## 🚀 Benefits

### 1. **Game Balance**
- Players get reaction time to incoming zombies
- No instant stash damage from spawns
- Fair gameplay mechanics

### 2. **Strategic Positioning**
- Overlord enforces smart spawn locations
- Zombies approach from distance
- Creates engaging combat scenarios

### 3. **Automatic Correction**
- Bad spawn positions auto-corrected
- No manual validation needed in spawn code
- Consistent enforcement across all spawn types

### 4. **Debug Visibility**
- Clear console warnings when corrections happen
- Easy to spot spawn positioning issues
- Helpful for balancing

---

## 📝 Spawn Context Data

When corrected, the spawn context stores:

```javascript
{
  position: { x: 620, y: 700 },     // Corrected position
  positionCorrected: true,          // Was correction applied?
  originalDistance: 450,            // How far it was originally
  tier: 2,                          // Other context data
  waveNumber: 5
}
```

This allows tracking of spawn corrections for analytics or debugging.

---

## ⚙️ Configuration

### Change Minimum Distance

To change the 20-tile requirement, modify in `overlord-zombie-controller.js`:

```javascript
// Current
const MIN_SPAWN_DISTANCE_FROM_STASH = tileSize * 20;

// Make it 30 tiles
const MIN_SPAWN_DISTANCE_FROM_STASH = tileSize * 30;

// Make it 15 tiles
const MIN_SPAWN_DISTANCE_FROM_STASH = tileSize * 15;
```

---

## 🔍 API Reference

### Controller Methods

#### `validateSpawnPosition(x, y)`
Returns validation result object.

**Returns:**
```typescript
{
  valid: boolean,
  reason: string,
  distance?: number,
  required?: number,
  stashPos?: { x: number, y: number }
}
```

#### `getCorrectedSpawnPosition(x, y)`
Returns corrected position if needed.

**Returns:**
```typescript
{
  x: number,
  y: number,
  corrected: boolean,
  reason?: string,
  originalDistance?: number
}
```

#### `getMinSpawnDistance()`
Returns minimum spawn distance constant.

**Returns:** `number` (e.g., 800)

---

## ✅ Summary

- ✅ **20-tile minimum** enforced automatically
- ✅ **Automatic correction** of bad positions
- ✅ **Clear logging** of violations
- ✅ **API available** for pre-validation
- ✅ **Works across** all spawn types (wave, border, manual)
- ✅ **Zero manual work** required in spawn code
- ✅ **Maintains game balance** and fairness

The Overlord now ensures strategic, fair zombie spawn positioning!
