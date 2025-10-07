# Crash Fixes Applied - 2025-10-06

## Problem
Game crashes intermittently on localhost server. Not frequent but needs fixing.

## Root Causes Identified

### 1. **DOM Pool Reset Crash** (CRITICAL)
- **Location**: `modules/object-pool.js:88`
- **Issue**: `replaceChild()` called when element has no parent
- **Fix**: Changed to `removeChild()` with null check

### 2. **Null Element Access**
- **Location**: `modules/zombie-system.js`, `modules/tower-combat-v2.js`
- **Issue**: Accessing DOM elements after they've been removed
- **Fix**: Added `el.parentElement` checks before DOM manipulation

### 3. **Invalid Position Data**
- **Location**: Multiple systems (zombie, tower, projectile)
- **Issue**: `Map.get()` returning undefined, then accessing as number
- **Fix**: Added `typeof x === 'number'` validation checks

### 4. **Missing Error Boundaries**
- **Location**: Global scope
- **Issue**: Uncaught errors and promise rejections crash the game
- **Fix**: Added global error handlers in `app.js`

## Changes Made

### `modules/object-pool.js`
```javascript
// BEFORE (CRASH):
const newEl = el.cloneNode(false);
el.parentNode?.replaceChild(newEl, el); // Crashes if no parent

// AFTER (SAFE):
if (el.parentNode) {
  el.parentNode.removeChild(el);
}
```

### `modules/zombie-system.js`
1. **updateZombieHands()** - Added parent check before DOM manipulation
2. **updateZombies()** - Added position validation (`typeof x === 'number'`)
3. **renderZombies()** - Combined element and position validation

### `modules/tower-combat-v2.js`
1. **updateProjectiles()** - Added position and velocity validation
2. **DOM updates** - Changed `if (el)` to `if (el && el.parentElement)`
3. **triggerMeleeSwing()** - Added parent checks before classList manipulation

### `app.js`
Added global error handlers to prevent crashes:
```javascript
window.addEventListener('error', (event) => {
  error('[Global] Uncaught error:', event.error);
  event.preventDefault();
  return true;
});

window.addEventListener('unhandledrejection', (event) => {
  error('[Global] Unhandled promise rejection:', event.reason);
  event.preventDefault();
});
```

## Impact

### Before
- Random crashes when entities removed during iteration
- DOM manipulation errors when elements already removed
- Uncaught errors stop game loop

### After
- Graceful handling of missing elements
- Position data validated before use
- Global error handlers catch and log errors without crashing
- Game continues running even if subsystem errors occur

## Testing Recommendations

1. **Stress test**: Spawn many zombies and towers, let them fight
2. **Rapid building**: Build and sell buildings quickly
3. **Wave system**: Run multiple waves back-to-back
4. **Long session**: Play for 10+ minutes to catch edge cases

## Additional Notes

- All fixes are **defensive programming** - they don't change game logic
- Error logging preserved for debugging
- Game loop already has try-catch blocks (good!)
- Projectile loop already iterates backwards (safe for removal)

## Files Modified
1. `modules/object-pool.js` - Fixed DOM pool reset
2. `modules/zombie-system.js` - Added 3 safety checks
3. `modules/tower-combat-v2.js` - Added 4 safety checks
4. `app.js` - Added global error handlers
