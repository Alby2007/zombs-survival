# Code Audit Report - Zombs Survival
*Generated: 2025-10-08*

## 🔴 Critical Issues

### 1. **Zombie System Was Completely Broken**
- **Status**: ✅ FIXED
- **Location**: `modules/zombie-system.js`
- **Issue**: File was gutted to 166 lines with empty stub functions
- **Impact**: Zombies couldn't spawn, breaking wave system
- **Fix Applied**: Restored from backup (1,135 lines with full implementation)

### 2. **Console.log Pollution**
- **Status**: ⚠️ PARTIALLY FIXED
- **Severity**: High (performance impact)
- **Files Affected**: 
  - `modules/zombie-system.js` (15+ console.log statements)
  - `app.js` (64+ console.log statements)
  - `modules/grand-zombie-overlord.js` (69+ console.log statements)
  - `modules/wave-system-v2.js` (12+ console.log statements)
  
**Recommendation**: Replace ALL `console.log/warn/error` with `debug()`, `warn()`, `error()` from `logger-enhanced.js`

```javascript
// ❌ BAD
console.log('[Zombie] spawnZombie called:', eid);

// ✅ GOOD
debug('[Zombie] spawnZombie called:', eid);
```

### 3. **Performance Issues with Debug Logging**
- **Location**: `modules/zombie-system.js` lines 306-308, 314
- **Issue**: Logging inside hot paths (spawn/update functions)
```javascript
if (LOGGER_DEV) {
  console.log(`[Zombie] spawnZombie called:`, ...);  // ❌ Still using console
}
```

**Fix**: Even with LOGGER_DEV check, should use `debug()`:
```javascript
debug(`[Zombie] spawnZombie called:`, ...);  // ✅ Logger handles the check
```

---

## ⚠️ High Priority Issues

### 4. **Memory Leak Risk: Timers Not Cleaned Up**
**Files Affected**:
- `modules/resource-generation.js` - `setInterval` (line 164)
- `modules/save-system.js` - `setInterval` (line 234)
- `modules/death-respawn-system.js` - Multiple `setTimeout` and `setInterval` (lines 134-140, 219-225)
- `modules/resource-ui-manager.js` - `setTimeout` for animations (line 207)
- `modules/wave-system-v2.js` - `setTimeout` in spawn queue (line 425)

**Issue**: Timers created but not always cleared on cleanup

**Recommendation**: Track and clear all timers
```javascript
// ❌ BAD
setInterval(() => tick(), 1000);

// ✅ GOOD
let intervalId = null;
function start() {
  stop();  // Clear previous
  intervalId = setInterval(() => tick(), 1000);
}
function stop() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
}
```

### 5. **Missing Null Checks**
**Pattern Found**: Extensive use of `|| 0` and `??` suggesting defensive coding needed
```javascript
// Found 50+ instances like:
const health = ZombieHealth.get(eid) || 0;
const tier = BuildingTier.get(eid) || 1;
```

**Recommendation**: Add validation at Map access points or use TypeScript/JSDoc

### 6. **Error Handling: Excessive Try-Catch Blocks**
**Location**: `app.js` lines 287-349 (multiple nested try-catch)
```javascript
try {
  try {
    if (node.el && node.el.parentElement) node.el.parentElement.removeChild(node.el);
  } catch (err) { warn('[Stone] Failed to remove stone element:', err); }
} catch (err) { warn('[Stone] removeCollider error:', err); }
```

**Issue**: Over-defensive error handling creates noise and hides real issues

**Recommendation**: Let errors bubble up to error boundary, use try-catch only for expected failures

---

## 🟡 Medium Priority Issues

### 7. **Inconsistent Logging Patterns**
- Some modules use `console.log`
- Others use `debug()`
- Mix of prefixes: `[Module]`, `[CATEGORY]`, emoji prefixes

**Recommendation**: Standardize on `debug()` with consistent category format

### 8. **Magic Numbers Throughout Code**
Examples:
```javascript
const ZOMBIE_SIZE = 42;  // Why 42?
const ZOMBIE_COLLISION_RADIUS = 28;  // Why 28?
const checkRadius = tileSize * 8;  // Why 8 tiles?
```

**Recommendation**: Add comments explaining rationale or move to config

### 9. **Zombie Maps Not Cleaned Up**
26+ exported Maps in `zombie-system.js`:
```javascript
export const ZombieColor = new Map();
export const ZombieClass = new Map();
export const ZombieTier = new Map();
// ... 23 more
```

**Issue**: When zombie is removed, need to ensure ALL maps are cleared

**Current removeZombie()**: Only clears some maps
**Recommendation**: Create helper function to clear all zombie data:
```javascript
function clearAllZombieData(eid) {
  ZombieColor.delete(eid);
  ZombieClass.delete(eid);
  ZombieTier.delete(eid);
  // ... all 26 maps
}
```

### 10. **Potential Race Conditions**
**Location**: `modules/wave-system-v2.js` lines 422-428
```javascript
for (let i = 0; i < spawnQueue.length; i++) {
  const zombieData = spawnQueue[i];
  
  const timeoutId = setTimeout(() => {
    spawnSingleZombie(zombieData);
    // Race: spawnQueue might be cleared before all timeouts fire
  }, zombieData.delay);
}
```

**Recommendation**: Track timeout IDs and clear on wave reset

---

## 🟢 Low Priority / Improvements

### 11. **Dead Code in Archived Modules**
- `modules/_archived/` contains old implementations
- Some still have references in comments

**Recommendation**: Either delete or document why archived

### 12. **TODO/FIXME Comments**
Found minimal TODOs (good sign!), mostly in node_modules

### 13. **Missing JSDoc Documentation**
Many functions lack proper JSDoc:
```javascript
// ❌ BAD
function spawnZombie(x, y, zombieClass, color, tier) {

// ✅ GOOD
/**
 * Spawns a zombie at the specified position
 * @param {number} x - World X coordinate
 * @param {number} y - World Y coordinate
 * @param {'player'|'stash'} zombieClass - Target type
 * @param {string} color - Zombie color (green/blue/red)
 * @param {number} tier - Zombie tier (1-10)
 * @returns {number|null} Entity ID or null on failure
 */
function spawnZombie(x, y, zombieClass, color, tier) {
```

### 14. **Performance: DOM Operations in Loops**
**Location**: Multiple files
```javascript
// Found in zombie-system.js update loop
el.style.transform = `translate(${screenX}px, ${screenY}px)`;
```

**Recommendation**: Batch DOM updates, use CSS transforms, consider `requestAnimationFrame` batching

### 15. **Event Listener Cleanup**
**Location**: `app.js` - Many `addEventListener` calls
- Some tracked via event-manager ✅
- Others might not be cleaned up ⚠️

**Recommendation**: Audit all event listeners, ensure cleanup on page unload

---

## 📊 Code Quality Metrics

| Metric | Status | Notes |
|--------|--------|-------|
| **Modularization** | 🟢 Good | Clear module separation |
| **Error Handling** | 🟡 Mixed | Too defensive in places, lacking in others |
| **Memory Management** | 🔴 Needs Work | Timer cleanup, Map cleanup |
| **Performance** | 🟡 Mixed | Some optimizations, but debug logging overhead |
| **Documentation** | 🟡 Partial | Some JSDoc, many functions undocumented |
| **Testing** | 🔴 Missing | No unit tests found |
| **Logging** | 🔴 Inconsistent | Mix of console.log and debug() |

---

## 🎯 Recommended Action Plan

### Phase 1: Critical Fixes (Immediate)
1. ✅ Fix zombie system (DONE)
2. 🔄 Replace all console.log with debug() in modules/
3. 🔄 Replace all console.log with debug() in app.js
4. Add timer cleanup to all setInterval/setTimeout usage

### Phase 2: Stability (Week 1)
1. Implement comprehensive zombie Map cleanup
2. Audit and fix memory leaks
3. Add error boundary at module level
4. Add cleanup functions to all systems

### Phase 3: Quality (Week 2-3)
1. Add JSDoc to all public functions
2. Standardize logging categories
3. Remove dead code from _archived/
4. Add configuration file for magic numbers

### Phase 4: Performance (Week 4)
1. Implement DOM batching for zombie updates
2. Profile and optimize hot paths
3. Add performance budgets
4. Implement frame rate throttling for low-end devices

---

## 🛠️ Quick Wins (Can do now)

1. **Global Search & Replace**:
   ```bash
   # Replace console.log with debug
   Find: console\.log\(
   Replace: debug(
   ```

2. **Add cleanup template to all modules**:
   ```javascript
   export function init() {
     const timers = [];
     const listeners = [];
     
     function cleanup() {
       timers.forEach(id => clearTimeout(id) || clearInterval(id));
       listeners.forEach(({el, event, handler}) => el.removeEventListener(event, handler));
       timers.length = 0;
       listeners.length = 0;
     }
     
     return { /* ... */, cleanup };
   }
   ```

3. **Add zombie cleanup helper**:
   ```javascript
   export function clearZombieData(eid) {
     // Delete from all 26 maps
     ZombieColor.delete(eid);
     ZombieClass.delete(eid);
     // ... all other maps
   }
   ```

---

## 📈 Progress Tracking

- [x] Zombie system restored
- [x] Collision logging cleaned
- [ ] Console.log → debug() conversion (0% complete)
- [ ] Timer cleanup implementation (0% complete)
- [ ] Memory leak fixes (0% complete)
- [ ] JSDoc documentation (10% complete)
- [ ] Unit tests (0% complete)

---

## 🎓 Best Practices Observed

✅ **Good things already in place**:
1. Modular architecture with clear separation
2. ECS pattern for game entities
3. Event bus for decoupled communication
4. Logger system with dev flag
5. Performance monitoring system
6. Error boundary system
7. Save/load system
8. Resource management

---

## 💡 Suggested New Features

1. **Health Check System**: Periodic validation of game state
2. **Performance Dashboard**: In-game FPS, entity count, memory usage
3. **Debug Overlay**: Toggle-able debug info (already partially exists)
4. **Replay System**: Record/playback for bug reproduction
5. **Unit Tests**: Jest tests for critical systems

---

*End of Report*
