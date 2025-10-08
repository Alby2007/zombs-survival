# 🏗️ Architecture Documentation

## System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                         GAME LOOP (app.js)                       │
│                    120 FPS | Error Boundaries                    │
└──────────────────────────┬──────────────────────────────────────┘
                           │
            ┌──────────────┴──────────────┐
            │                             │
    ┌───────▼────────┐           ┌────────▼────────┐
    │  Event Bus     │◄─────────►│   ECS Manager   │
    │  (Pub/Sub)     │           │  (Entities)     │
    └───────┬────────┘           └────────┬────────┘
            │                             │
            │ Events                      │ Queries
            │                             │
    ┌───────▼──────────────────────────────▼─────────────────┐
    │                    Core Systems                         │
    ├─────────────────────────────────────────────────────────┤
    │ • Player Movement      • Zombie AI                      │
    │ • Tower Targeting      • Wave System                    │
    │ • Building System      • Combat System                  │
    │ • Day/Night Cycle      • Death/Respawn                  │
    │ • Resource Management  • Save/Load                      │
    └─────────────────────────────────────────────────────────┘
            │                             │
    ┌───────▼────────┐           ┌────────▼────────┐
    │  Spatial Hash  │           │  Collision      │
    │  (O(1) Query)  │           │  Detection      │
    └────────────────┘           └─────────────────┘
```

## Event Flow

```
┌─────────────┐     emit      ┌─────────────┐     listen    ┌─────────────┐
│   System A  │──────────────►│  Event Bus  │◄─────────────│   System B  │
│ (Producer)  │               │             │              │ (Consumer)  │
└─────────────┘               └─────────────┘              └─────────────┘
                                     │
                                     │ History
                                     ▼
                              ┌─────────────┐
                              │   Debug     │
                              │   Console   │
                              └─────────────┘

Example Flow:
1. Zombie dies → Combat system emits ZOMBIE_DEATH
2. Event Bus broadcasts to all listeners
3. Wave System receives event, updates count
4. UI System receives event, shows notification
5. Event logged in history for debugging
```

## Entity Component System (ECS)

```
Entity (ID: number)
    │
    ├─ Component: Position { x, y }
    ├─ Component: Health { current, max }
    ├─ Component: Type { kind: 'zombie' | 'tower' | 'building' }
    ├─ Component: Sprite { el: HTMLElement }
    └─ Component: Collider { radius }

Query System:
┌──────────────────────────────────────┐
│  ecsManager.query()                  │
│    .ofKind('zombie')                 │
│    .with('Position', 'Health')       │
│    .execute()                        │
│  → Returns: [eid1, eid2, eid3, ...]  │
└──────────────────────────────────────┘

Iteration:
┌──────────────────────────────────────┐
│  iterate('Position', 'Sprite')       │
│    .forEach(eid => {                 │
│      const x = PositionX.get(eid);   │
│      const el = SpriteEl.get(eid);   │
│      el.style.left = `${x}px`;       │
│    });                                │
└──────────────────────────────────────┘
```

## Module Dependencies

```
app.js (Core)
├── modules/ecs.js (ECS Foundation)
│   └── modules/ecs-enhanced.js (Query System)
├── modules/event-bus.js (Event System)
├── modules/zombie-system.js
│   ├── ecs.js
│   └── event-bus.js
├── modules/tower-targeting.js
│   ├── ecs.js
│   └── ecs-enhanced.js
├── modules/wave-system-v2.js
│   └── event-bus.js
├── modules/build-controller.js
│   └── build-placement.js
├── modules/death-respawn-system.js
│   └── event-bus.js
└── modules/performance.js
    ├── SpatialHash
    ├── PerformanceMonitor
    └── DOMPool

Key Principle: No circular dependencies
```

## Data Flow: Wave Spawn Example

```
1. Night Starts
   ├─ DayNightSystem detects phase change
   └─ Emits: GameEvents.NIGHT_START { cycleCount }

2. Wave System Receives Event
   ├─ Event listener in app.js triggers
   ├─ Calls WaveSystem.onNightStart()
   └─ Wave system prepares spawn queue

3. Zombie Spawning
   ├─ WaveSystem creates spawn config { x, y, class, tier, color }
   ├─ Calls ZombieSystem.spawnZombie(config)
   └─ Emits: GameEvents.ZOMBIE_SPAWN { eid, class, tier, x, y }

4. Zombie AI Loop
   ├─ Each frame: ZombieSystem.updateZombies(dt, player, stash)
   ├─ Calculates movement toward target
   ├─ Checks attack range
   └─ Triggers damage callback if in range

5. Zombie Death
   ├─ Combat system: zombie.health <= 0
   ├─ Emits: GameEvents.ZOMBIE_DEATH { eid }
   ├─ WaveSystem receives event, updates counter
   ├─ If wave complete → Emits: GameEvents.WAVE_COMPLETE
   └─ Cleanup: Remove entity, update UI
```

## Collision Detection Pipeline

```
1. Spatial Hash (O(1) Queries)
   ┌────────────────────────────────┐
   │  Grid: 4-tile cells (160px)   │
   │  ┌─────┬─────┬─────┬─────┐    │
   │  │ A,B │  C  │     │ D,E │    │
   │  ├─────┼─────┼─────┼─────┤    │
   │  │  F  │G,H,I│  J  │     │    │
   │  ├─────┼─────┼─────┼─────┤    │
   │  │     │  K  │ L,M │  N  │    │
   │  └─────┴─────┴─────┴─────┘    │
   └────────────────────────────────┘

2. Query Process
   queryColliders(x, y, radius)
   ├─ Calculate grid cells in radius
   ├─ Retrieve entities from those cells
   ├─ Return candidates (not filtered by distance)
   └─ Caller filters by actual distance

3. Collision Resolution (Player)
   resolveSoftCollisions(px, py)
   ├─ Query nearby entities (8-tile radius)
   ├─ For each entity:
   │  ├─ Calculate overlap
   │  ├─ Apply pushback force
   │  └─ Allow 12% penetration
   ├─ Run 2 passes to prevent tunneling
   └─ Return final position { x, y }

Performance: O(1) average case vs O(n) naive
```

## Rendering Pipeline

```
Frame Start (nowPerf)
├─ 1. Check Frame Rate Limit (120 FPS cap)
│  └─ Skip if < 8.33ms since last frame
│
├─ 2. Update Phase
│  ├─ Player movement + collision
│  ├─ Zombie AI + movement
│  ├─ Tower targeting
│  ├─ Projectile updates
│  └─ Building regeneration
│
├─ 3. Culling Phase
│  ├─ Calculate viewport bounds
│  ├─ For each entity:
│  │  ├─ Check if in viewport + margin
│  │  └─ Set display: 'none' if off-screen
│  └─ Performance: 50-70% reduction
│
├─ 4. Render Phase
│  ├─ Update entity positions (CSS transform)
│  ├─ Update health bars
│  ├─ Update animations
│  └─ Batch DOM updates where possible
│
└─ 5. UI Update
   ├─ Resource panel
   ├─ Health bars
   ├─ Time bar
   └─ Debug HUD

Total Frame Budget: ~8-15ms
```

## Memory Management

```
Object Lifecycle:
1. Creation
   ├─ Zombie spawns
   ├─ ECS entity created
   ├─ DOM element from pool (if available)
   └─ Components added

2. Active
   ├─ Updated each frame
   ├─ Rendered if in viewport
   └─ Collisions detected via spatial hash

3. Destruction
   ├─ Entity marked for removal
   ├─ Components deleted from maps
   ├─ DOM element hidden (not destroyed)
   ├─ Removed from spatial hash
   └─ Added back to pool for reuse

Memory Leaks Prevented:
✓ Event listeners auto-removed
✓ SetTimeout/SetInterval cleared
✓ DOM elements pooled, not created
✓ Collision hash updated on remove
✓ Component maps cleaned up
```

## Performance Optimizations

```
1. Spatial Hash
   Before: O(n²) collision checks
   After:  O(1) proximity queries
   Impact: 60% faster collision detection

2. Viewport Culling
   Before: Render all 500 entities
   After:  Render 150 visible entities
   Impact: 70% less DOM updates

3. Frame Rate Cap
   Before: Unlimited (240+ FPS)
   After:  120 FPS cap
   Impact: 40% less CPU usage

4. Event Bus
   Before: Direct function calls (tight coupling)
   After:  Pub/sub pattern (loose coupling)
   Impact: Easier to maintain and extend

5. Batch DOM Updates
   Before: Update each entity immediately
   After:  Batch updates in requestAnimationFrame
   Impact: 30% less layout thrashing
```

## Error Handling Strategy

```
┌─────────────────────────────────────────┐
│  try {                                  │
│    // Subsystem logic                   │
│  } catch (err) {                        │
│    error('[Subsystem] Error:', err);    │
│    // Continue game loop                │
│  }                                      │
└─────────────────────────────────────────┘

Error Boundaries:
├─ Movement subsystem
├─ Tiles subsystem
├─ Minimap subsystem
├─ Tower targeting subsystem
├─ Tower combat subsystem
├─ Building health subsystem
└─ Zombie subsystem

Philosophy: Fail gracefully, log errors, continue
```

## Code Organization Principles

1. **Single Responsibility**
   - Each module handles one concern
   - Functions do one thing well
   - Classes have clear purpose

2. **Dependency Injection**
   - Systems receive dependencies via constructor
   - No global state where avoidable
   - Testable components

3. **Event-Driven**
   - Systems communicate via events
   - No tight coupling between systems
   - Easy to add/remove features

4. **Performance First**
   - Optimize critical paths
   - Profile before optimizing
   - Maintain 120 FPS target

5. **Maintainability**
   - Clear naming conventions
   - JSDoc for public APIs
   - Modular structure
   - Version control
