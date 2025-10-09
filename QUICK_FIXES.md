# Quick Fixes - Priority Actions

## 🚀 Fix #1: Console.log Cleanup (15 minutes)

### Files to Update (in order of priority):

1. **modules/zombie-system.js** (15 instances)
2. **modules/grand-zombie-overlord.js** (69 instances)  
3. **app.js** (64 instances)
4. **modules/wave-system-v2.js** (12 instances)

### Find & Replace Pattern:

```regex
Find:    console\.(log|error|warn)\(
Replace: debug(
```

**IMPORTANT**: Make sure `debug()` is imported at top:
```javascript
import { debug, warn } from './logger-enhanced.js';
```

---

## 🚀 Fix #2: Zombie Cleanup Helper (5 minutes)

Add to `modules/zombie-system.js` after the Map declarations:

```javascript
/**
 * Clears all zombie data from ECS maps
 * @param {number} eid - Entity ID to clear
 */
export function clearAllZombieData(eid) {
  ZombieColor.delete(eid);
  ZombieClass.delete(eid);
  ZombieTier.delete(eid);
  ZombieHealth.delete(eid);
  ZombieMaxHealth.delete(eid);
  ZombieDamage.delete(eid);
  ZombieSpeed.delete(eid);
  ZombieAttacking.delete(eid);
  ZombieAttackProgress.delete(eid);
  ZombieLastAttackTime.delete(eid);
  ZombieVelocityX.delete(eid);
  ZombieVelocityY.delete(eid);
  ZombiePrevX.delete(eid);
  ZombiePrevY.delete(eid);
  ZombieTargetX.delete(eid);
  ZombieTargetY.delete(eid);
  ZombieWeaponEl.delete(eid);
}
```

Then update `removeZombie()` function to call it:

```javascript
function removeZombie(eid) {
  // ... existing code ...
  
  // Clear ALL zombie data
  clearAllZombieData(eid);
  
  // ... rest of cleanup ...
}
```

---

## 🚀 Fix #3: Timer Cleanup in Resource Generation (10 minutes)

**File**: `modules/resource-generation.js`

Current code (line 164):
```javascript
generationTimer = setInterval(tick, 1000);
```

**Issue**: Timer not cleared on stop

**Fix**:
```javascript
let generationTimer = null;

function start() {
  stop(); // Clear any existing timer
  rebuildCache();
  generationTimer = setInterval(tick, 1000);
  debug(`[ResourceGeneration] Started`);
}

function stop() {
  if (generationTimer) {
    clearInterval(generationTimer);
    generationTimer = null;
    debug(`[ResourceGeneration] Stopped`);
  }
}

return { start, stop, /* ... */ };
```

---

## 🚀 Fix #4: Wave System Timeout Cleanup (10 minutes)

**File**: `modules/wave-system-v2.js`

Add timeout tracking:

```javascript
// At top of module
let activeTimeouts = [];

// In spawn function (around line 425):
const timeoutId = setTimeout(() => {
  spawnSingleZombie(zombieData);
  // Remove from tracking
  const idx = activeTimeouts.indexOf(timeoutId);
  if (idx !== -1) activeTimeouts.splice(idx, 1);
}, zombieData.delay);

activeTimeouts.push(timeoutId);

// Add cleanup function:
function clearAllSpawnTimeouts() {
  activeTimeouts.forEach(id => clearTimeout(id));
  activeTimeouts = [];
}

// Call on wave reset/cancel:
function reset() {
  clearAllSpawnTimeouts();
  // ... rest of reset code ...
}
```

---

## 🚀 Fix #5: Death System Timer Cleanup (5 minutes)

**File**: `modules/death-respawn-system.js`

Track timers at module level:

```javascript
let activeTimers = {
  deathTimeout: null,
  countdownInterval: null,
  gameOverTimeout: null,
  gameOverInterval: null
};

function clearAllTimers() {
  Object.keys(activeTimers).forEach(key => {
    if (activeTimers[key]) {
      clearTimeout(activeTimers[key]);
      clearInterval(activeTimers[key]);
      activeTimers[key] = null;
    }
  });
}

// In playerDeath():
clearAllTimers(); // Clear any existing timers first
activeTimers.deathTimeout = setTimeout(() => {
  // countdown logic
  activeTimers.countdownInterval = setInterval(() => {
    // ...
  }, 1000);
}, 2000);

// In gameOver():
clearAllTimers(); // Clear any existing timers first
activeTimers.gameOverTimeout = setTimeout(() => {
  // countdown logic
  activeTimers.gameOverInterval = setInterval(() => {
    // ...
  }, 1000);
}, 2000);
```

---

## 🎯 Testing Checklist

After applying fixes, test:

- [ ] Zombies spawn correctly during waves
- [ ] Console is clean (no spam)
- [ ] Zombies die and cleanup properly (check DevTools memory)
- [ ] Resource generation starts/stops without memory leaks
- [ ] Wave system resets properly
- [ ] Player death/respawn works without timer issues
- [ ] Game Over sequence works properly

---

## 📊 Expected Impact

| Fix | Time | Impact | Risk |
|-----|------|--------|------|
| Console.log cleanup | 15 min | High performance gain | Low |
| Zombie cleanup | 5 min | Prevents memory leaks | Low |
| Resource timer | 10 min | Prevents memory leaks | Low |
| Wave timeout | 10 min | Prevents orphaned timers | Low |
| Death timer | 5 min | Prevents timer conflicts | Low |

**Total Time**: ~45 minutes for all fixes
**Total Impact**: Significant performance and stability improvement

---

## 🔍 Verification Commands

After fixes, check console for:

```javascript
// Should see NO console.log output during gameplay
// Only debug() output if LOGGER_DEV = true

// Check for memory leaks in DevTools:
// 1. Open DevTools → Memory tab
// 2. Take heap snapshot before wave
// 3. Complete wave and cleanup
// 4. Force GC (trash icon)
// 5. Take second snapshot
// 6. Compare - should not see growing Map instances
```

---

## 💡 Pro Tips

1. **Test in Dev Mode First**: Set `DEV = true` in `logger-enhanced.js` to see all debug output

2. **Use Git Branches**: Create branch for each fix:
   ```bash
   git checkout -b fix/console-log-cleanup
   # Make changes
   git commit -am "fix: replace console.log with debug()"
   ```

3. **Check Before/After**: 
   - Before: Count console.log in files
   - After: Verify all replaced

4. **Performance Testing**:
   - Open DevTools Performance tab
   - Record during wave
   - Check "Scripting" time before/after fixes

---

*Apply these fixes in order for maximum safety*
