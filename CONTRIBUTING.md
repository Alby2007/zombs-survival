# 🤝 Contributing to Zombs Campaign

Thank you for considering contributing to Zombs Campaign! This guide will help you understand our codebase and contribution process.

## 📋 Code of Conduct

- Be respectful and constructive
- Follow existing code patterns
- Test your changes thoroughly
- Document your code properly

## 🚀 Getting Started

### 1. Set Up Development Environment

```bash
# Clone the repository
git clone <repository-url>
cd zombs-campaign

# Start local server
python3 -m http.server 8000

# Open browser
# Navigate to http://localhost:8000
```

### 2. Understand the Architecture

Read these files first:
- `README.md` - Project overview
- `ARCHITECTURE.md` - System design and data flow
- `modules/event-bus.js` - Event system
- `modules/ecs.js` - Entity Component System

## 📝 Coding Standards

### Naming Conventions

**Files:**
```javascript
// Module files: kebab-case
zombie-system.js
death-respawn-system.js
build-controller.js
```

**Variables & Functions:**
```javascript
// camelCase for variables and functions
const playerHealth = 100;
function updateZombies() { }

// PascalCase for classes
class EventBus { }
class SpatialHash { }

// UPPER_CASE for constants
const ZOMBIE_ATTACK_RANGE = 50;
const MAX_HEALTH = 100;
```

**Events:**
```javascript
// Use GameEvents constants
eventBus.emit(GameEvents.ZOMBIE_DEATH, { eid });  // ✅ Correct
eventBus.emit('zombieDeath', { eid });            // ❌ Wrong
```

### Function Documentation

**Always add JSDoc for public APIs:**

```javascript
/**
 * Spawn a zombie at the specified location
 * @param {number} x - World X coordinate
 * @param {number} y - World Y coordinate
 * @param {'player'|'stash'} zombieClass - Target class
 * @param {string} color - Zombie color ('green', 'blue', 'red')
 * @param {number} tier - Zombie tier (0-3)
 * @returns {number} Entity ID of spawned zombie
 */
function spawnZombie(x, y, zombieClass, color, tier) {
  // Implementation
}
```

**Private functions can have simpler comments:**

```javascript
// Calculate distance between two points
function distance(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}
```

### Module Structure

**Standard module pattern:**

```javascript
// 1. Imports
import { Has, PositionX, PositionY } from './ecs.js';
import eventBus, { GameEvents } from './event-bus.js';

// 2. Constants
const ATTACK_RANGE = 50;
const COOLDOWN_MS = 1000;

// 3. Module initialization function
export function initMySystem(ctx = {}) {
  const {
    // Destructure dependencies
    getPlayerPosition,
    onEvent,
  } = ctx;
  
  // 4. Private state
  let activeEntities = [];
  
  // 5. Private helper functions
  function helperFunction() { }
  
  // 6. Public API functions
  function publicFunction() { }
  
  // 7. Return public API
  return {
    publicFunction,
    update,
    cleanup,
  };
}
```

### Event-Driven Communication

**Prefer events over callbacks for cross-system communication:**

```javascript
// ❌ Old pattern (tight coupling)
function onZombieDeath(eid) {
  if (WaveSystem) {
    WaveSystem.handleDeath(eid);
  }
  if (UISystem) {
    UISystem.showNotification('Zombie killed!');
  }
}

// ✅ New pattern (loose coupling)
function onZombieDeath(eid) {
  eventBus.emit(GameEvents.ZOMBIE_DEATH, { eid });
  // Systems subscribe independently
}
```

**Standard events to use:**
- `PLAYER_DAMAGE`, `PLAYER_DEATH`, `PLAYER_RESPAWN`
- `ZOMBIE_SPAWN`, `ZOMBIE_DEATH`, `ZOMBIE_ATTACK_PLAYER`
- `BUILDING_PLACE`, `BUILDING_DESTROY`, `BUILDING_UPGRADE`
- `WAVE_START`, `WAVE_COMPLETE`
- `DAY_START`, `NIGHT_START`

### Error Handling

**Use guardCall for potentially failing operations:**

```javascript
// ✅ Safe
guardCall(ZombieSystem, 'updateZombies', dt, player, stash);

// ❌ Unsafe (can crash game)
ZombieSystem.updateZombies(dt, player, stash);
```

**Add try-catch for subsystem boundaries:**

```javascript
try {
  updatePlayerMovement(dt);
  updateCamera();
} catch (err) {
  error('[Movement] Subsystem error:', err);
  // Game continues running
}
```

### Debug Logging

**Use conditional logging:**

```javascript
import { DEV as LOGGER_DEV } from './logger.js';

// ✅ Production-safe
if (LOGGER_DEV) console.log('[System] Debug info:', data);

// ❌ Always logs (spam in production)
console.log('[System] Debug info:', data);
```

**Use appropriate log levels:**

```javascript
debug('[System] Routine operation');     // Development only
warn('[System] Unexpected but handled'); // Always log
error('[System] Critical error:', err);  // Always log
```

## 🔧 Making Changes

### 1. Create a Feature Branch

```bash
git checkout -b feature/my-new-feature
```

### 2. Follow the Module Pattern

If adding a new system:

```javascript
// modules/my-new-system.js
import eventBus, { GameEvents } from './event-bus.js';

export function initMySystem(ctx = {}) {
  const { dependency1, dependency2 } = ctx;
  
  // Subscribe to relevant events
  eventBus.on(GameEvents.GAME_START, () => {
    // Initialize
  });
  
  // Emit events when state changes
  function doSomething() {
    // ... logic
    eventBus.emit(GameEvents.MY_CUSTOM_EVENT, { data });
  }
  
  return {
    doSomething,
    update,
  };
}
```

### 3. Integrate with App.js

```javascript
// In app.js
import { initMySystem } from './modules/my-new-system.js';

// Initialize your system
const MySystem = initMySystem({
  dependency1: value1,
  dependency2: value2,
});

// Add to game loop if needed
function frame(now) {
  // ...
  guardCall(MySystem, 'update', dt);
  // ...
}
```

### 4. Add Event Listeners

```javascript
// In app.js event listeners section
eventBus.on(GameEvents.MY_CUSTOM_EVENT, (data) => {
  if (LOGGER_DEV) console.log('[App] My event received:', data);
  // Handle event
});
```

## 🧪 Testing Your Changes

### Manual Testing Checklist

- [ ] Game loads without errors
- [ ] No console errors during gameplay
- [ ] Maintains 120 FPS (check with F12 Performance tab)
- [ ] No memory leaks (check Memory tab over 5+ minutes)
- [ ] Events fire correctly (check `window.eventBus.getHistory()`)
- [ ] Player can move, build, and interact
- [ ] Zombies spawn and attack correctly
- [ ] Towers target and damage zombies
- [ ] Day/night cycle works
- [ ] Save/load preserves state

### Performance Testing

```javascript
// In browser console
window.profiler.enable();
// Play for 30 seconds
window.profiler.report();

// Check event bus
window.eventBus.getEvents();
window.eventBus.getHistory(20);

// Check ECS
window.ecsManager.getAllZombies().length;
window.ecsManager.getAllTowers().length;
```

## 📊 Common Tasks

### Adding a New Building Type

1. Add to `modules/build-assets.js` - costs and assets
2. Add to `modules/grid-sizes.js` - footprint size
3. Add sprite composition to `modules/dom-sprites.js` if needed
4. Add tier stats to `modules/building-tiers.js`
5. Handle in `app.js` placement logic if special behavior needed

### Adding a New Event

1. Add to `GameEvents` in `modules/event-bus.js`
2. Emit event at appropriate time
3. Add listener in `app.js` or relevant system
4. Document in `ARCHITECTURE.md`

### Adding a New Zombie Type

1. Update `ZOMBIE_CLASS_BASE_STATS` in `modules/zombie-system.js`
2. Add color variant to `getZombieAssets()`
3. Update wave configs in `modules/wave-configs.js`
4. Test spawning and behavior

### Optimizing Performance

1. Profile first: `window.profiler.enable()`
2. Identify bottleneck
3. Consider:
   - Viewport culling (already implemented)
   - Spatial hash for queries (already implemented)
   - Object pooling for frequently created/destroyed objects
   - Batch DOM updates
   - Reduce logging in production

## 🐛 Debugging Tips

### Check Event Flow

```javascript
// Enable event bus debug mode
window.eventBus.enableDebug();

// View recent events
window.eventBus.getHistory(50);

// Check listeners
window.eventBus.getEvents();
window.eventBus.getListenerCount('zombie:death');
```

### Check ECS State

```javascript
// Query entities
window.ecsManager.getAllZombies();
window.ecsManager.query().ofKind('tower').execute();

// Check specific entity
const eid = 12345;
console.log({
  x: PositionX.get(eid),
  y: PositionY.get(eid),
  health: ZombieHealth.get(eid),
});
```

### Common Issues

**Issue: Event not firing**
```javascript
// Check if event name is correct
window.GameEvents.ZOMBIE_DEATH  // Use constant
'zombie:death'                  // ✓ Correct format
```

**Issue: System not receiving event**
```javascript
// Verify listener is registered
window.eventBus.getEvents();           // List all events
window.eventBus.getListenerCount(event); // Count listeners
```

**Issue: Performance drop**
```javascript
// Check entity count
window.ecsManager.getAllZombies().length; // Should be < 200
// Check frame time
window.profiler.enable();
// Play for 30s
window.profiler.report();
```

## 📤 Submitting Changes

### 1. Commit Guidelines

```bash
# Format: <type>: <description>
git commit -m "feat: add new tower type"
git commit -m "fix: resolve zombie pathing issue"
git commit -m "docs: update architecture diagram"
git commit -m "perf: optimize collision detection"
git commit -m "refactor: migrate to event bus"
```

**Types:**
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation only
- `style`: Code style (formatting, no logic change)
- `refactor`: Code restructuring (no behavior change)
- `perf`: Performance improvement
- `test`: Adding tests
- `chore`: Build/tooling changes

### 2. Pull Request Checklist

- [ ] Code follows style guide
- [ ] Functions have JSDoc comments
- [ ] Events use `GameEvents` constants
- [ ] No console errors
- [ ] Game runs at 120 FPS
- [ ] Changes documented in PR description
- [ ] Manual testing completed

### 3. PR Description Template

```markdown
## What does this PR do?
Brief description of changes

## Why is this needed?
Explain the problem being solved

## How was this tested?
- [ ] Manual testing
- [ ] Performance testing
- [ ] No console errors

## Screenshots/Videos (if applicable)
[Add visual proof of changes]

## Checklist
- [ ] Follows coding standards
- [ ] JSDoc added
- [ ] Events documented
- [ ] No performance regression
```

## 🎓 Learning Resources

### Understanding the Codebase

1. Start with `README.md` - High-level overview
2. Read `ARCHITECTURE.md` - System design
3. Study `modules/event-bus.js` - Event system
4. Study `modules/ecs.js` - Entity system
5. Read `modules/zombie-system.js` - Example of complete system

### Key Concepts

- **ECS Pattern**: Entities are IDs, components are data
- **Event Bus**: Pub/sub for loose coupling
- **Spatial Hash**: Fast proximity queries
- **Object Pooling**: Reuse objects instead of create/destroy
- **Viewport Culling**: Only render visible entities

## 💡 Tips for Success

1. **Read existing code first** - Understand patterns before changing
2. **Test incrementally** - Small changes are easier to debug
3. **Use debug tools** - Browser DevTools and game debug commands
4. **Ask questions** - Open an issue if confused
5. **Follow conventions** - Consistency matters

## 🤔 Questions?

- Open an issue for questions
- Check existing issues for similar problems
- Review `ARCHITECTURE.md` for system details

---

**Thank you for contributing to Zombs Campaign!** 🎮✨
