# Resource UI Manager - Upgrade Specification

## Overview
Upgrade the basic `resource-ui.js` (14 lines) into a comprehensive `ResourceUIManager` class that provides event-driven, animated resource updates with better performance and UX.

---

## Current Implementation Analysis

### Existing Code (`modules/resource-ui.js`)
```javascript
export function updateResourceUI(ui, state, waveLevel = 0) {
  if (!ui) return;
  const { valWood, valStone, valGold, valTokens, valWave } = ui;
  const fmt = (n) => (Math.max(0, Math.floor(n || 0))).toLocaleString('en-US');
  if (valWood) valWood.textContent = fmt(state && state.wood);
  if (valStone) valStone.textContent = fmt(state && state.stone);
  if (valGold) valGold.textContent = fmt(state && state.gold);
  if (valTokens) valTokens.textContent = fmt(state && state.tokens);
  if (valWave) valWave.textContent = String(Math.max(0, Math.floor(waveLevel || 0)));
}
```

### Problems
1. **Performance**: Updates DOM every frame regardless of changes
2. **No Caching**: Formats numbers repeatedly even when unchanged
3. **No Feedback**: No visual indication of resource changes
4. **Not Event-Driven**: Caller must manually trigger updates
5. **Limited**: No support for resource gain/loss notifications

### Current Usage in `app.js`
```javascript
// Called every frame in render loop
RU_updateResourceUI(resourceUI, resources, WaveSystem?.getCurrentWave?.() || 0);
```

---

## New Implementation Design

### Class Structure
```javascript
/**
 * ResourceUIManager - Event-driven resource display with animations
 * 
 * Features:
 * - Change detection (only update when values change)
 * - Cached formatting (avoid repeated toLocaleString calls)
 * - Visual feedback (flash green on gain, red on loss)
 * - Event-driven updates (subscribe to resource events)
 * - Floating notifications for large changes
 */
export class ResourceUIManager {
  constructor(ctx = {}) {
    this.ctx = ctx;
    this.elements = null;
    this.lastValues = {};
    this.cachedStrings = {};
    this.animationTimers = {};
    this.enabled = true;
  }

  // Initialize with DOM elements
  init(elements) { }

  // Update a single resource (with change detection)
  updateResource(resourceName, newValue) { }

  // Update all resources at once
  updateAll(resources) { }

  // Show floating notification for resource gain/loss
  showNotification(resourceName, delta) { }

  // Subscribe to resource events
  subscribeToEvents(eventBus) { }

  // Cleanup
  destroy() { }
}
```

---

## Detailed API Specification

### Constructor
```javascript
constructor(ctx = {})
```
**Parameters**:
- `ctx.eventBus` - EventBus instance for subscribing to events
- `ctx.formatNumber` - Optional custom number formatter

**Example**:
```javascript
const resourceUI = new ResourceUIManager({
  eventBus: eventBus,
  formatNumber: (n) => n.toLocaleString('en-US')
});
```

---

### init(elements)
```javascript
init(elements)
```
**Parameters**:
- `elements.valWood` - DOM element for wood display
- `elements.valStone` - DOM element for stone display
- `elements.valGold` - DOM element for gold display
- `elements.valTokens` - DOM element for tokens display
- `elements.valWave` - DOM element for wave display
- `elements.valDays` - DOM element for days display
- `elements.container` - Container element for notifications (optional)

**Example**:
```javascript
resourceUI.init({
  valWood: document.getElementById('val-wood'),
  valStone: document.getElementById('val-stone'),
  valGold: document.getElementById('val-gold'),
  valTokens: document.getElementById('val-tokens'),
  valWave: document.getElementById('val-wave'),
  valDays: document.getElementById('val-days'),
  container: document.getElementById('resource-panel')
});
```

---

### updateResource(resourceName, newValue, options)
```javascript
updateResource(resourceName, newValue, options = {})
```
**Parameters**:
- `resourceName` - 'wood', 'stone', 'gold', 'tokens', 'wave', 'days'
- `newValue` - New numeric value
- `options.animate` - Show flash animation (default: true)
- `options.notify` - Show floating notification (default: false)

**Returns**: `boolean` - True if value changed

**Example**:
```javascript
// Simple update
resourceUI.updateResource('wood', 150);

// Update with notification for large gain
resourceUI.updateResource('gold', 500, { notify: true });
```

**Implementation Details**:
1. Check if value actually changed (compare with `lastValues`)
2. If unchanged, return false (skip DOM update)
3. If changed:
   - Calculate delta (newValue - oldValue)
   - Update cached string if needed
   - Update DOM element textContent
   - Apply flash animation if enabled
   - Show notification if requested and delta is significant
   - Update lastValues cache
   - Return true

---

### updateAll(resources, options)
```javascript
updateAll(resources, options = {})
```
**Parameters**:
- `resources` - Object with resource values: `{ wood, stone, gold, tokens, wave, days }`
- `options.animate` - Show animations (default: true)
- `options.notify` - Show notifications for large changes (default: false)

**Returns**: `string[]` - Array of resource names that changed

**Example**:
```javascript
resourceUI.updateAll({
  wood: 100,
  stone: 50,
  gold: 200,
  tokens: 5,
  wave: 3,
  days: 2
});
```

---

### showNotification(resourceName, delta, duration)
```javascript
showNotification(resourceName, delta, duration = 1500)
```
**Parameters**:
- `resourceName` - Resource that changed
- `delta` - Amount of change (positive = gain, negative = loss)
- `duration` - How long to show notification (ms)

**Example**:
```javascript
// Show "+50 Wood" floating notification
resourceUI.showNotification('wood', 50);

// Show "-20 Gold" floating notification
resourceUI.showNotification('gold', -20);
```

**Visual Design**:
- Floating text that appears above resource cell
- Green for gains (+), red for losses (-)
- Fades out over duration
- Slides upward slightly during fade

---

### subscribeToEvents(eventBus)
```javascript
subscribeToEvents(eventBus)
```
**Parameters**:
- `eventBus` - EventBus instance

**Subscribes to**:
- `GameEvents.RESOURCE_GAIN` - Auto-update with notification
- `GameEvents.RESOURCE_SPEND` - Auto-update with animation
- `GameEvents.RESOURCE_CHANGE` - Auto-update
- `GameEvents.WAVE_START` - Update wave counter
- `GameEvents.DAY_START` - Update day counter

**Example**:
```javascript
resourceUI.subscribeToEvents(eventBus);

// Now resource changes automatically trigger UI updates
eventBus.emit(GameEvents.RESOURCE_GAIN, { 
  resource: 'wood', 
  amount: 10, 
  total: 110 
});
```

---

### destroy()
```javascript
destroy()
```
Cleanup method - removes event listeners and clears timers.

**Example**:
```javascript
resourceUI.destroy();
```

---

## CSS Additions

### Flash Animation
```css
/* Add to styles.v4.css */

@keyframes resource-flash-gain {
  0% { background-color: rgba(76, 175, 80, 0); }
  50% { background-color: rgba(76, 175, 80, 0.3); }
  100% { background-color: rgba(76, 175, 80, 0); }
}

@keyframes resource-flash-loss {
  0% { background-color: rgba(244, 67, 54, 0); }
  50% { background-color: rgba(244, 67, 54, 0.3); }
  100% { background-color: rgba(244, 67, 54, 0); }
}

.res-cell.flash-gain {
  animation: resource-flash-gain 0.5s ease-out;
}

.res-cell.flash-loss {
  animation: resource-flash-loss 0.5s ease-out;
}

/* Floating notification */
.resource-notification {
  position: absolute;
  font-size: 14px;
  font-weight: bold;
  pointer-events: none;
  z-index: 100;
  animation: resource-float 1.5s ease-out forwards;
}

.resource-notification.gain {
  color: #4CAF50;
}

.resource-notification.loss {
  color: #f44336;
}

@keyframes resource-float {
  0% {
    opacity: 1;
    transform: translateY(0);
  }
  100% {
    opacity: 0;
    transform: translateY(-30px);
  }
}
```

---

## Integration with app.js

### Before (Current)
```javascript
// Called every frame
RU_updateResourceUI(resourceUI, resources, WaveSystem?.getCurrentWave?.() || 0);
```

### After (Event-Driven)
```javascript
// Initialize once at startup
const resourceUIManager = new ResourceUIManager({ eventBus });
resourceUIManager.init({
  valWood: document.getElementById('val-wood'),
  valStone: document.getElementById('val-stone'),
  valGold: document.getElementById('val-gold'),
  valTokens: document.getElementById('val-tokens'),
  valWave: document.getElementById('val-wave'),
  valDays: document.getElementById('val-days'),
  container: document.getElementById('resource-panel')
});
resourceUIManager.subscribeToEvents(eventBus);

// Manual updates only when resources actually change
function gainResource(resourceName, amount) {
  resources[resourceName] += amount;
  eventBus.emit(GameEvents.RESOURCE_GAIN, {
    resource: resourceName,
    amount: amount,
    total: resources[resourceName]
  });
}

function spendResource(resourceName, amount) {
  resources[resourceName] -= amount;
  eventBus.emit(GameEvents.RESOURCE_SPEND, {
    resource: resourceName,
    amount: amount,
    total: resources[resourceName]
  });
}

// No more frame-by-frame updates needed!
```

---

## Performance Improvements

### Before
- **DOM Updates**: 6 per frame (wood, stone, gold, tokens, wave, days)
- **Number Formatting**: 6 `toLocaleString()` calls per frame
- **At 60 FPS**: 360 DOM updates/sec, 360 format calls/sec

### After
- **DOM Updates**: Only when values change (typically 0-2 per second)
- **Number Formatting**: Cached, only recalculated on change
- **At 60 FPS**: ~2 DOM updates/sec, ~2 format calls/sec

**Result**: ~99% reduction in DOM operations

---

## Event Integration

### New Events to Emit
```javascript
// In app.js, replace direct resource modifications with events

// When harvesting
eventBus.emit(GameEvents.RESOURCE_GAIN, {
  resource: 'wood',
  amount: 5,
  total: resources.wood,
  source: 'harvesting'
});

// When building
eventBus.emit(GameEvents.RESOURCE_SPEND, {
  resource: 'wood',
  amount: 10,
  total: resources.wood,
  reason: 'building_wall'
});

// When selling building
eventBus.emit(GameEvents.RESOURCE_GAIN, {
  resource: 'gold',
  amount: 50,
  total: resources.gold,
  source: 'building_sale'
});
```

---

## Testing Plan

### Unit Tests (`tests/resource-ui.test.mjs`)
```javascript
import { ResourceUIManager } from '../modules/resource-ui.js';

describe('ResourceUIManager', () => {
  test('detects value changes', () => {
    const manager = new ResourceUIManager();
    // Mock DOM elements
    const mockEl = { textContent: '' };
    manager.init({ valWood: mockEl });
    
    // First update should return true (changed)
    expect(manager.updateResource('wood', 100)).toBe(true);
    expect(mockEl.textContent).toBe('100');
    
    // Same value should return false (no change)
    expect(manager.updateResource('wood', 100)).toBe(false);
    
    // Different value should return true
    expect(manager.updateResource('wood', 150)).toBe(true);
    expect(mockEl.textContent).toBe('150');
  });

  test('caches formatted strings', () => {
    // Test that formatting is only done once per unique value
  });

  test('emits correct animations', () => {
    // Test that gain/loss animations are applied correctly
  });

  test('responds to events', () => {
    // Test event subscription and handling
  });
});
```

### Manual Testing
1. Start game and harvest trees - verify wood counter updates with green flash
2. Build structure - verify resources decrease with red flash
3. Gain large amount of gold - verify floating notification appears
4. Check console for reduced DOM update frequency
5. Verify performance improvement with FPS monitor

---

## Migration Path

### Step 1: Create New Module
- Create `modules/resource-ui-manager.js` with new class
- Keep old `modules/resource-ui.js` for backward compatibility

### Step 2: Add CSS
- Add animation styles to `styles.v4.css`
- Increment CSS version: `?v=18`

### Step 3: Update app.js
- Import new ResourceUIManager
- Initialize at startup
- Replace frame-by-frame updates with event-driven updates
- Emit events when resources change

### Step 4: Update Cache Busting
- Increment version in `index.html`: `main.js?v=222`
- Increment version in `main.js`: `app.js?v=222`

### Step 5: Test
- Run manual tests
- Check performance metrics
- Verify all resource updates work correctly

### Step 6: Cleanup
- Remove old `resource-ui.js` if no longer needed
- Update documentation

---

## Success Metrics

- ✅ DOM updates reduced by >95%
- ✅ Visual feedback on all resource changes
- ✅ No performance regression
- ✅ All existing functionality preserved
- ✅ Code is cleaner and more maintainable

---

**Specification Version**: 1.0  
**Ready for Implementation**: Yes  
**Estimated Time**: 2-3 hours  
**Priority**: High
