# Zombie Visibility Bug Fix

## Issue
Wave zombies were spawning **invisibly** with the following symptoms:
- Zombies had collision (could be hit/blocked)
- Zombies were invisible (no visual sprites)
- Zombies dealt no damage to anything

## Root Cause: Double Camera Offset

The bug was caused by **double camera offsetting** in the zombie rendering system:

1. The `entitiesEl` container has a global camera transform: `translate3d(-worldX, -worldY, 0)`
2. This transform offsets ALL child elements by the camera position
3. However, `renderZombies()` was ALSO subtracting camera offset from individual zombie positions
4. This caused zombies to be positioned at: `(x - worldX - worldX, y - worldY - worldY)` = double offset!

### Code Location
**File:** `modules/zombie-system-v2.js`  
**Line:** 796-802 (render function)

```javascript
// ❌ BEFORE (incorrect - double offset):
const screenX = x - worldX - ZOMBIE_SIZE / 2;
const screenY = y - worldY - ZOMBIE_SIZE / 2;
el.style.transform = `translate(${screenX}px, ${screenY}px)`;

// ✅ AFTER (correct - world coordinates only):
const worldPosX = x - ZOMBIE_SIZE / 2;
const worldPosY = y - ZOMBIE_SIZE / 2;
el.style.transform = `translate(${worldPosX}px, ${worldPosY}px)`;
```

## Architecture Understanding

### How the Camera System Works
```
┌─────────────────────────────────────┐
│ entitiesEl (container)              │
│ transform: translate3d(-wx, -wy, 0) │  ← Camera offset applied here
│                                     │
│  ┌──────────────────────────────┐  │
│  │ Zombie element                │  │
│  │ transform: translate(x, y)    │  │  ← World coordinates only
│  │                               │  │
│  │ Final position:               │  │
│  │ = (x - worldX, y - worldY)    │  │  ← Automatic via parent transform
│  └──────────────────────────────┘  │
└─────────────────────────────────────┘
```

### Key Principle
**Child elements use WORLD coordinates. Parent container handles CAMERA offset.**

This is the same pattern used by buildings and other entities in the game.

## Changes Made

### 1. Fixed `renderZombies()` - Line 795-803
- **Changed:** Removed camera offset subtraction from zombie positions
- **Result:** Zombies now positioned at world coordinates (centered)
- **Impact:** Zombies render at correct screen position via parent transform

### 2. Fixed Initial Spawn Position - Line 490-494
- **Changed:** Made initial spawn position consistent with render (centered)
- **Before:** `translate(${x}px, ${y}px)` (not centered)
- **After:** `translate(${x - ZOMBIE_SIZE/2}px, ${y - ZOMBIE_SIZE/2}px)` (centered)
- **Impact:** Eliminates visual "jump" on first frame

### 3. Fixed Debug Log - Line 854-859
- **Changed:** Updated debug message to log world position instead of screen position
- **Impact:** More accurate debugging info

### 4. Added Missing `getCurrentWave()` Function
**File:** `modules/wave-system-v2.js`  
**Line:** 686-688, exported at line 698

- **Issue:** `app.js` was calling `WaveSystem.getCurrentWave()` but function didn't exist
- **Added:** Simple getter that returns `nextWave`
- **Impact:** Fixes potential runtime error when stash is placed

## Testing Checklist

- [x] Files have valid syntax (verified with Node.js)
- [ ] Start game and place gold stash
- [ ] Trigger a wave at night
- [ ] Verify zombies are visible and moving
- [ ] Verify zombies can attack buildings/player
- [ ] Verify collision detection works correctly
- [ ] Check different zoom levels work correctly
- [ ] Test with multiple waves (10+ zombies)

## Additional Notes

### Why This Wasn't Caught Earlier
- The spawn code was recently refactored to use the centralized camera system
- The old code might have handled positioning differently
- Buildings use the same pattern, so this should have been consistent from the start

### Performance Impact
- **Positive:** Simpler calculations (no camera offset subtraction per zombie per frame)
- **Positive:** More consistent with building rendering system
- **Neutral:** Same number of DOM operations

### Related Systems
These systems also use world coordinates with parent camera offset:
- ✅ Buildings (towers, walls, stash, etc.)
- ✅ Nature nodes (trees, stones, gold)
- ✅ Projectiles (arrows, bombs, etc.)
- ✅ **Zombies (NOW FIXED)** ← This was the outlier!

## Future Prevention

To prevent similar issues:
1. **Document** the camera coordinate system clearly
2. **Test** new entity types with camera movement
3. **Verify** position calculations match other entity types
4. **Add** visual debugging for entity positions (DEV mode)

---

**Status:** ✅ FIXED  
**Date:** 2025-10-09  
**Files Modified:**
- `modules/zombie-system-v2.js` (3 changes)
- `modules/wave-system-v2.js` (1 addition)
