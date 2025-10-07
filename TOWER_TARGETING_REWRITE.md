# Tower Targeting System - Complete Rewrite

## Overview
Completely rewrote the arrow and cannon tower targeting system. The head portion (separate SVG) now rotates on the base to track zombies in real-time.

## Changes Made

### 1. `modules/tower-targeting.js` - Complete Rewrite
**Previous Implementation:**
- Complex state management with debugging features
- Multiple transform layers and CSS variable manipulation
- Convoluted head element resolution logic

**New Implementation:**
- **Clean, focused targeting**: Finds closest zombie within 300px range
- **Periodic target updates**: Updates target selection every 300ms (performance optimized)
- **Frame-by-frame rotation**: Rotates head every frame to track moving zombies smoothly
- **Simple transform**: Uses `translate(-50%, -50%) rotate(angle)` for clean rotation

**Key Functions:**
- `findClosestZombie(x, y)` - Returns closest living zombie within range
- `updateTowerTargeting(now)` - Periodic target acquisition (every 300ms)
- `rotateTowerHead(eid)` - Per-frame head rotation to track current target
- `updateAllTowerRotations()` - Updates all tower heads each frame

### 2. `modules/dom-sprites.js` - Arrow & Cannon Composition
**Updated:**
- `composeArrow(el)` - Arrow tower composition
- `composeCannon(el)` - Cannon tower composition

**Changes:**
- Head wrapper now uses `width: 100%` and `height: 100%` (was 120%)
- Initial transform set to `translate(-50%, -50%)` for proper centering
- Added `pointerEvents: 'none'` to prevent interference with clicks
- Removed redundant `tower-aim-head` class and CSS variables
- Clean comments explaining base (stationary) vs head (rotates)

### 3. `app.js` - Initialization Cleanup
**Updated:**
- Removed unused parameters from `initTowerTargeting()` call
- Removed: `getAdminFlag`, `recordDebugDraw`, `flushDebugDraw`, `clearDebugDraw`
- Kept only essential: `getAllZombies`, `getZombiePosition`, `getZombieHealth`

## How It Works

### Architecture
```
Tower Entity (ECS)
├── Base SVG (stationary)
└── Head Wrapper (.head-wrap.arrow-head-wrap or .head-wrap.cannon-head-wrap)
    └── Head SVG (rotates)
```

### Rotation Flow
1. **Target Acquisition** (every 300ms):
   - Find all zombies with `getAllZombies()`
   - Calculate distance to each living zombie
   - Store closest zombie EID in `TowerTargetEid` map

2. **Head Rotation** (every frame):
   - Get current target from `TowerTargetEid`
   - Verify target is still alive
   - Get live zombie position (updates as zombie moves)
   - Calculate angle: `atan2(dy, dx) * 180/π`
   - Apply transform: `translate(-50%, -50%) rotate(angle)`

### ECS Components Used
- `TowerTargetEid` - Current target zombie entity ID
- `TowerHeadEl` - Reference to head wrapper DOM element
- `Has.Tower` - Set of all registered tower entity IDs
- `PositionX/PositionY` - Tower and zombie positions
- `TypeKind` - Entity type ('arrow', 'cannon', 'zombie')

## Testing
To test the system:
1. Start the game
2. Build arrow or cannon towers
3. Spawn zombies near towers (use zombie spawn mode if available)
4. Watch tower heads rotate to track nearest zombie
5. Tower heads should smoothly follow zombie movement
6. When zombie dies or moves out of range, tower should switch targets

## Configuration
Edit `modules/tower-targeting.js` to adjust:
- `TARGETING_RANGE` - Range in pixels (default: 300)
- `TARGET_UPDATE_INTERVAL` - How often to search for targets in ms (default: 300)
- `TARGETING_TOWERS` - Set of tower types that rotate (default: 'cannon', 'arrow')

## Performance
- Target selection: O(n) every 300ms (n = number of zombies)
- Head rotation: O(m) every frame (m = number of targeting towers)
- Optimized to avoid unnecessary DOM queries (caches head elements)
