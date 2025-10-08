# Stable Performance Optimization Plan
## Production-Ready, Battle-Tested Improvements

**Philosophy**: Incremental, measurable, reversible changes with proper testing.

---

## Phase 1: Foundation - Monitoring & Metrics (Week 1)

### Goal: Understand current performance characteristics

#### 1.1 Enhanced Performance Monitoring
**Why**: Can't optimize what you don't measure
**Risk**: Zero (read-only)

```javascript
// modules/performance-metrics.js
export class PerformanceMetrics {
  constructor() {
    this.metrics = {
      frameTime: [],
      entityCount: [],
      visibleEntities: [],
      cullTime: [],
      collisionTime: [],
      renderTime: [],
    };
    this.sampleSize = 300; // 5 seconds at 60fps
  }

  record(metric, value) {
    if (!this.metrics[metric]) return;
    this.metrics[metric].push({
      value,
      timestamp: performance.now(),
    });
    
    // Keep only recent samples
    if (this.metrics[metric].length > this.sampleSize) {
      this.metrics[metric].shift();
    }
  }

  getStats(metric) {
    const values = this.metrics[metric].map(m => m.value);
    if (values.length === 0) return null;

    const sorted = [...values].sort((a, b) => a - b);
    return {
      avg: values.reduce((a, b) => a + b) / values.length,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      p50: sorted[Math.floor(sorted.length * 0.5)],
      p95: sorted[Math.floor(sorted.length * 0.95)],
      p99: sorted[Math.floor(sorted.length * 0.99)],
    };
  }

  generateReport() {
    const report = {};
    for (const metric in this.metrics) {
      report[metric] = this.getStats(metric);
    }
    return report;
  }
}
```

**Action Items**:
- [ ] Add metrics collection to game loop
- [ ] Track frame time, entity counts, system timing
- [ ] Create performance dashboard (show on pressing 'M')
- [ ] Log baseline metrics for 5 minutes of gameplay

**Success Criteria**: Can see real-time performance metrics and identify bottlenecks

---

## Phase 2: Culling Optimization (Week 2)

### Goal: Reduce unnecessary DOM operations

#### 2.1 Smarter Entity Visibility Tracking
**Why**: Current system re-checks all entities every 100ms
**Risk**: Low (well-tested pattern)

```javascript
// modules/viewport-culling.js
export class ViewportCuller {
  constructor(worldW, worldH, gridSize = 1000) {
    this.worldW = worldW;
    this.worldH = worldH;
    this.gridSize = gridSize;
    this.grid = new Map();
    this.visible = new Set();
    this.lastViewport = null;
  }

  // Spatial grid for O(1) queries
  getGridCell(x, y) {
    const cx = Math.floor(x / this.gridSize);
    const cy = Math.floor(y / this.gridSize);
    return `${cx},${cy}`;
  }

  registerEntity(id, x, y) {
    const cell = this.getGridCell(x, y);
    if (!this.grid.has(cell)) {
      this.grid.set(cell, new Set());
    }
    this.grid.get(cell).add({ id, x, y });
  }

  updateVisibility(viewX, viewY, viewW, viewH, margin = 100) {
    // Calculate affected grid cells
    const cells = this.getAffectedCells(viewX, viewY, viewW, viewH, margin);
    
    const newVisible = new Set();
    for (const cell of cells) {
      const entities = this.grid.get(cell);
      if (entities) {
        for (const entity of entities) {
          if (this.isInView(entity, viewX, viewY, viewW, viewH, margin)) {
            newVisible.add(entity.id);
          }
        }
      }
    }

    // Calculate deltas (only update changed entities)
    const toShow = [...newVisible].filter(id => !this.visible.has(id));
    const toHide = [...this.visible].filter(id => !newVisible.has(id));
    
    this.visible = newVisible;
    return { toShow, toHide };
  }

  isInView(entity, viewX, viewY, viewW, viewH, margin) {
    return (
      entity.x >= viewX - margin &&
      entity.x <= viewX + viewW + margin &&
      entity.y >= viewY - margin &&
      entity.y <= viewY + viewH + margin
    );
  }

  getAffectedCells(viewX, viewY, viewW, viewH, margin) {
    const cells = [];
    const startCellX = Math.floor((viewX - margin) / this.gridSize);
    const endCellX = Math.ceil((viewX + viewW + margin) / this.gridSize);
    const startCellY = Math.floor((viewY - margin) / this.gridSize);
    const endCellY = Math.ceil((viewY + viewH + margin) / this.gridSize);

    for (let cy = startCellY; cy <= endCellY; cy++) {
      for (let cx = startCellX; cx <= endCellX; cx++) {
        cells.push(`${cx},${cy}`);
      }
    }
    return cells;
  }
}
```

**Benefits**:
- Only updates entities that changed visibility
- O(viewport entities) instead of O(all entities)
- Grid-based for efficient spatial queries
- Can run every frame with no performance hit

**Action Items**:
- [ ] Create `viewport-culling.js` module
- [ ] Integrate with existing culling in `app.js`
- [ ] Add tests for edge cases (entity movement between cells)
- [ ] Measure before/after culling performance

**Success Criteria**: Culling time < 1ms even with 10K entities

---

## Phase 3: Object Pooling (Week 3)

### Goal: Eliminate garbage collection pauses

#### 3.1 Production-Ready Object Pool
**Why**: Current system creates/destroys objects frequently (GC spikes)
**Risk**: Low (proven pattern, easy to test)

Already have `DOMPool` in `performance.js` - expand it:

```javascript
// modules/object-pool.js
export class ObjectPool {
  constructor(factory, reset, initialSize = 50) {
    this.factory = factory;
    this.reset = reset;
    this.available = [];
    this.inUse = new Set();
    
    // Pre-allocate
    for (let i = 0; i < initialSize; i++) {
      this.available.push(this.factory());
    }
  }

  acquire() {
    let obj;
    if (this.available.length > 0) {
      obj = this.available.pop();
    } else {
      obj = this.factory();
      console.warn('[Pool] Exhausted - creating new object');
    }
    this.inUse.add(obj);
    return obj;
  }

  release(obj) {
    if (!this.inUse.has(obj)) {
      console.warn('[Pool] Releasing object not in use');
      return;
    }
    this.inUse.delete(obj);
    this.reset(obj);
    this.available.push(obj);
  }

  releaseAll() {
    for (const obj of this.inUse) {
      this.reset(obj);
      this.available.push(obj);
    }
    this.inUse.clear();
  }

  getStats() {
    return {
      available: this.available.length,
      inUse: this.inUse.size,
      total: this.available.length + this.inUse.size,
    };
  }
}
```

**What to Pool**:
1. **Projectiles** (arrows, cannonballs) - created/destroyed frequently
2. **Damage numbers** - pop up then disappear
3. **Particle effects** - if you add them
4. **Temporary collision objects** - created during collision checks

**Example: Projectile Pool**:
```javascript
// In tower-combat.js
const projectilePool = new ObjectPool(
  () => {
    const el = document.createElement('div');
    el.className = 'projectile';
    entitiesEl.appendChild(el);
    return { el, active: false };
  },
  (proj) => {
    proj.active = false;
    proj.el.style.display = 'none';
    proj.el.style.transform = '';
  },
  100 // Pre-create 100 projectiles
);

// Instead of creating new projectile:
// const el = document.createElement('div'); // OLD

// Use pool:
const proj = projectilePool.acquire();
proj.active = true;
proj.el.style.display = 'block';
// ... use projectile

// When done:
projectilePool.release(proj);
```

**Action Items**:
- [ ] Audit code for frequently created/destroyed objects
- [ ] Implement pools for top 3 offenders
- [ ] Add pool stats to performance dashboard
- [ ] Monitor GC pauses (should reduce significantly)

**Success Criteria**: GC pauses < 5ms, pool stats show high reuse rate (>90%)

---

## Phase 4: Data Structure Optimization (Week 4)

### Goal: Efficient entity queries and updates

#### 4.1 Consolidated Entity Storage
**Why**: Currently entities scattered across multiple arrays
**Risk**: Medium (requires careful migration)

Current state:
```javascript
// Fragmented storage
const buildings = [];
const natureNodes = [];
const zombies = [];
// Each has own iteration loops
```

Improved:
```javascript
// modules/entity-registry.js
export class EntityRegistry {
  constructor() {
    this.entities = new Map(); // eid -> entity data
    this.byType = new Map(); // type -> Set(eid)
    this.bySpatialCell = new Map(); // cell -> Set(eid)
    this.cellSize = 1000;
  }

  register(eid, type, x, y, data) {
    this.entities.set(eid, { eid, type, x, y, ...data });
    
    // Index by type
    if (!this.byType.has(type)) {
      this.byType.set(type, new Set());
    }
    this.byType.get(type).add(eid);
    
    // Index by spatial cell
    const cell = this.getSpatialCell(x, y);
    if (!this.bySpatialCell.has(cell)) {
      this.bySpatialCell.set(cell, new Set());
    }
    this.bySpatialCell.get(cell).add(eid);
  }

  getByType(type) {
    const eids = this.byType.get(type) || new Set();
    return Array.from(eids).map(eid => this.entities.get(eid));
  }

  getInRadius(x, y, radius) {
    const cells = this.getNearbyCells(x, y, radius);
    const nearby = [];
    
    for (const cell of cells) {
      const eids = this.bySpatialCell.get(cell) || new Set();
      for (const eid of eids) {
        const entity = this.entities.get(eid);
        const dx = entity.x - x;
        const dy = entity.y - y;
        if (dx * dx + dy * dy <= radius * radius) {
          nearby.push(entity);
        }
      }
    }
    
    return nearby;
  }

  updatePosition(eid, newX, newY) {
    const entity = this.entities.get(eid);
    if (!entity) return;

    // Remove from old cell
    const oldCell = this.getSpatialCell(entity.x, entity.y);
    this.bySpatialCell.get(oldCell)?.delete(eid);

    // Add to new cell
    const newCell = this.getSpatialCell(newX, newY);
    if (!this.bySpatialCell.has(newCell)) {
      this.bySpatialCell.set(newCell, new Set());
    }
    this.bySpatialCell.get(newCell).add(eid);

    // Update entity
    entity.x = newX;
    entity.y = newY;
  }

  remove(eid) {
    const entity = this.entities.get(eid);
    if (!entity) return;

    // Remove from all indices
    this.byType.get(entity.type)?.delete(eid);
    const cell = this.getSpatialCell(entity.x, entity.y);
    this.bySpatialCell.get(cell)?.delete(eid);
    this.entities.delete(eid);
  }

  getSpatialCell(x, y) {
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);
    return `${cx},${cy}`;
  }

  getNearbyCells(x, y, radius) {
    const cells = [];
    const cellRadius = Math.ceil(radius / this.cellSize);
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);

    for (let dy = -cellRadius; dy <= cellRadius; dy++) {
      for (let dx = -cellRadius; dx <= cellRadius; dx++) {
        cells.push(`${cx + dx},${cy + dy}`);
      }
    }
    return cells;
  }
}
```

**Benefits**:
- Single source of truth for entity data
- O(1) lookups by ID
- O(1) type filtering
- O(viewport) spatial queries
- Easy to extend with new indices

**Action Items**:
- [ ] Create `entity-registry.js`
- [ ] Add comprehensive unit tests
- [ ] Migrate one entity type at a time (start with buildings)
- [ ] Keep old system running in parallel initially
- [ ] Validate results match before switching

**Success Criteria**: Query time < 0.5ms for any entity type

---

## Phase 5: Progressive Enhancement (Ongoing)

### Goal: Scale quality based on actual performance

#### 5.1 Adaptive Quality System
**Why**: Different PCs have different capabilities
**Risk**: Low (graceful degradation)

```javascript
// modules/adaptive-quality.js
export class AdaptiveQuality {
  constructor() {
    this.targetFPS = 60;
    this.minFPS = 45;
    this.currentQuality = 'high';
    this.frameHistory = [];
    this.historySize = 120; // 2 seconds at 60fps
    this.checkInterval = 2000; // Check every 2 seconds
    this.lastCheck = 0;
  }

  recordFrame(frameTime) {
    this.frameHistory.push(frameTime);
    if (this.frameHistory.length > this.historySize) {
      this.frameHistory.shift();
    }
  }

  shouldAdjustQuality(now) {
    if (now - this.lastCheck < this.checkInterval) return null;
    if (this.frameHistory.length < this.historySize) return null;

    this.lastCheck = now;

    const avgFrameTime = this.frameHistory.reduce((a, b) => a + b) / this.frameHistory.length;
    const avgFPS = 1000 / avgFrameTime;

    // Performance is good - can increase quality
    if (avgFPS > this.targetFPS && this.currentQuality !== 'ultra') {
      return 'increase';
    }

    // Performance is bad - must decrease quality
    if (avgFPS < this.minFPS && this.currentQuality !== 'low') {
      return 'decrease';
    }

    return null;
  }

  adjustQuality(direction) {
    const qualities = ['low', 'medium', 'high', 'ultra'];
    const currentIndex = qualities.indexOf(this.currentQuality);

    if (direction === 'increase' && currentIndex < qualities.length - 1) {
      this.currentQuality = qualities[currentIndex + 1];
      return this.currentQuality;
    }

    if (direction === 'decrease' && currentIndex > 0) {
      this.currentQuality = qualities[currentIndex - 1];
      return this.currentQuality;
    }

    return null;
  }

  getQualitySettings() {
    const settings = {
      low: {
        cullInterval: 200,
        shadowQuality: 'none',
        particleCount: 'minimal',
        maxVisibleEntities: 500,
      },
      medium: {
        cullInterval: 100,
        shadowQuality: 'simple',
        particleCount: 'reduced',
        maxVisibleEntities: 1000,
      },
      high: {
        cullInterval: 100,
        shadowQuality: 'full',
        particleCount: 'normal',
        maxVisibleEntities: 2000,
      },
      ultra: {
        cullInterval: 50,
        shadowQuality: 'full',
        particleCount: 'high',
        maxVisibleEntities: 5000,
      },
    };

    return settings[this.currentQuality];
  }
}
```

**Action Items**:
- [ ] Implement adaptive quality module
- [ ] Define quality presets
- [ ] Hook into game loop
- [ ] Add UI indicator for current quality
- [ ] Test on different hardware

**Success Criteria**: Maintains 45+ FPS on any hardware by auto-adjusting

---

## Testing Strategy

### Unit Tests
```javascript
// tests/viewport-culling.test.mjs
import { ViewportCuller } from '../modules/viewport-culling.js';

describe('ViewportCuller', () => {
  it('should show entities in viewport', () => {
    const culler = new ViewportCuller(10000, 10000);
    culler.registerEntity(1, 500, 500);
    
    const result = culler.updateVisibility(0, 0, 1000, 1000);
    assert(result.toShow.includes(1));
  });

  it('should hide entities outside viewport', () => {
    const culler = new ViewportCuller(10000, 10000);
    culler.registerEntity(1, 5000, 5000);
    
    const result = culler.updateVisibility(0, 0, 1000, 1000);
    assert(result.toHide.includes(1));
  });
});
```

### Integration Tests
- Load test with 10K entities
- Measure performance before/after each phase
- Verify no regressions in gameplay
- Check memory leaks with Chrome DevTools

### Performance Benchmarks
```javascript
// benchmark/entity-queries.bench.js
function benchmarkEntityQueries() {
  const iterations = 1000;
  const entityCount = 10000;
  
  // Setup
  const registry = new EntityRegistry();
  for (let i = 0; i < entityCount; i++) {
    registry.register(i, 'building', Math.random() * 10000, Math.random() * 10000, {});
  }
  
  // Benchmark
  const start = performance.now();
  for (let i = 0; i < iterations; i++) {
    registry.getInRadius(5000, 5000, 1000);
  }
  const end = performance.now();
  
  console.log(`Avg query time: ${(end - start) / iterations}ms`);
}
```

---

## Rollout Plan

### Phase 1: Metrics (Safe)
- Deploy to dev
- Collect baseline metrics
- No gameplay changes
- **Risk**: None

### Phase 2: Culling (Low Risk)
- Deploy to dev
- A/B test performance
- Compare metrics
- **Rollback**: Remove module, revert to old culling

### Phase 3: Pooling (Low Risk)
- Deploy to dev
- Monitor GC pauses
- Check for memory leaks
- **Rollback**: Disable pools, use regular allocation

### Phase 4: Registry (Medium Risk)
- Deploy to dev
- Run both systems in parallel
- Validate results match
- **Rollback**: Switch back to old storage

### Phase 5: Adaptive (Low Risk)
- Deploy to dev
- Monitor quality transitions
- Ensure smooth degradation
- **Rollback**: Fix quality at 'high'

---

## Success Metrics

Track weekly:

| Metric | Baseline | Phase 1 | Phase 2 | Phase 3 | Phase 4 | Phase 5 |
|--------|----------|---------|---------|---------|---------|---------|
| Avg FPS | TBD | - | +5-10 | +0-5 | +0-2 | +0-5 |
| P95 Frame Time | TBD | - | -20% | -10% | -5% | -10% |
| GC Pauses | TBD | - | - | -80% | - | - |
| Memory Usage | TBD | - | - | -20% | -10% | - |
| Entity Cap | TBD | - | +50% | +20% | +30% | +100% |

---

## Why This Approach?

**Incremental**: Each phase is independent
**Measurable**: Clear metrics at each step
**Reversible**: Easy rollback if issues arise
**Testable**: Unit/integration tests for each module
**Production-ready**: Battle-tested patterns
**Maintainable**: Clean, documented code

**No Quick Hacks**: 
- ✅ Proper data structures
- ✅ Profiling and metrics
- ✅ Gradual migration
- ❌ CSS tricks that might break
- ❌ Aggressive optimizations
- ❌ Experimental features

---

## Next Steps

1. **Week 1**: Implement performance metrics
2. **Collect baseline** for 3 days
3. **Review data** and identify top bottleneck
4. **Choose next phase** based on data
5. **Implement, test, measure**
6. **Repeat**

Ready to start with Phase 1 (metrics)?
