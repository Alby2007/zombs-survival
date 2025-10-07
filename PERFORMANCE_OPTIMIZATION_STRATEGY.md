# Performance Optimization Strategy
## Leveraging High-End Hardware for More Assets

### Current Architecture Analysis

**Rendering**: DOM-based with CSS transforms (no Canvas/WebGL)
**World Size**: 850×850 tiles (34,000×34,000px)
**Culling**: Viewport-based, runs every 100ms
**Collision**: Spatial hash (optimized)
**Entity Count**: ~3,400 invisible barriers + nature nodes + buildings + zombies

---

## Optimization Tiers (Implement in Order)

### 🟢 **Tier 1: Quick Wins (Immediate Performance Boost)**

#### 1.1 GPU Acceleration via CSS
**Impact**: 20-30% FPS boost
**Effort**: Low

Add to all moving entities:
```css
.entity {
  will-change: transform;
  transform: translate3d(0, 0, 0); /* Force GPU layer */
  backface-visibility: hidden;
}
```

**Implementation**:
- Modify `styles.v4.css` 
- Add GPU hints to dynamic elements
- Use `translate3d()` instead of `translate()`

#### 1.2 Reduce Culling Interval
**Impact**: 10-15% CPU reduction
**Effort**: Trivial

```javascript
const CULL_INTERVAL_MS = 250; // From 100ms → 250ms
```

Benefits:
- Less frequent DOM queries
- Still smooth enough (4 culls/second)
- Your PC can handle larger batches

#### 1.3 Batch DOM Updates
**Impact**: 5-10% FPS boost
**Effort**: Low

Wrap entity updates in `requestAnimationFrame` batches:
```javascript
const pendingUpdates = new Map();

function scheduleDOMUpdate(el, updates) {
  pendingUpdates.set(el, updates);
}

function flushDOMUpdates() {
  for (const [el, updates] of pendingUpdates) {
    Object.assign(el.style, updates);
  }
  pendingUpdates.clear();
}

// Call once per frame
requestAnimationFrame(flushDOMUpdates);
```

---

### 🟡 **Tier 2: Moderate Optimizations (More Assets)**

#### 2.1 Level of Detail (LOD) System
**Impact**: 40-50% more entities possible
**Effort**: Medium

Distance-based quality reduction:
```javascript
const LOD_DISTANCES = {
  HIGH: tileSize * 15,   // Full detail within 15 tiles
  MEDIUM: tileSize * 30, // Simplified 15-30 tiles away
  LOW: tileSize * 50,    // Minimal beyond 30 tiles
};

function updateEntityLOD(entity, distFromPlayer) {
  if (distFromPlayer < LOD_DISTANCES.HIGH) {
    entity.el.className = 'entity high-detail';
  } else if (distFromPlayer < LOD_DISTANCES.MEDIUM) {
    entity.el.className = 'entity med-detail';
    // Remove shadows, reduce animations
  } else {
    entity.el.className = 'entity low-detail';
    // Simple colored squares
  }
}
```

**CSS**:
```css
.entity.med-detail {
  filter: none !important; /* Remove shadows */
  animation: none !important;
}

.entity.low-detail {
  background: var(--entity-color) !important;
  background-image: none !important;
  width: 20px !important;
  height: 20px !important;
}
```

#### 2.2 Object Pooling for Projectiles/Effects
**Impact**: Reduces GC pauses, smoother FPS
**Effort**: Medium

Already have `DOMPool` in `performance.js` - implement for:
- Projectiles (arrows, cannonballs)
- Damage numbers
- Particle effects

```javascript
import { DOMPool } from './modules/performance.js';

const projectilePool = new DOMPool(
  () => {
    const el = document.createElement('div');
    el.className = 'projectile';
    return el;
  },
  (el) => {
    el.style.display = 'none';
    el.style.transform = '';
  }
);

// Usage
const proj = projectilePool.acquire();
// ... use projectile
projectilePool.release(proj);
```

#### 2.3 Aggressive Spatial Culling
**Impact**: 2-3× more entities in world
**Effort**: Low

```javascript
// Only render entities within viewport + margin
// Current: 3-tile margin
// High-end PC: Can use smaller margin with more frequent culls

const VIEWPORT_MARGIN_TILES = 2; // Reduce from 3 to 2
const CULL_INTERVAL_MS = 50; // More frequent (from 100ms)
```

---

### 🔴 **Tier 3: Advanced (Massive Scale)**

#### 3.1 Web Workers for Game Logic
**Impact**: 60-100% more complex simulations
**Effort**: High

Offload to background threads:
- Zombie pathfinding
- Wave spawning calculations
- Tree regrowth timers
- Building health regeneration

```javascript
// worker-zombie-ai.js
self.addEventListener('message', (e) => {
  const { zombies, playerPos, buildings } = e.data;
  const updates = computeZombiePaths(zombies, playerPos, buildings);
  self.postMessage({ type: 'zombie-updates', updates });
});

// Main thread
const zombieWorker = new Worker('./worker-zombie-ai.js');
zombieWorker.postMessage({ zombies, playerPos, buildings });
```

#### 3.2 Virtual Scrolling for Entities
**Impact**: Handle 100,000+ entities
**Effort**: High

Only create DOM elements for visible entities:
```javascript
class VirtualEntityRenderer {
  constructor(worldW, worldH, chunkSize = 1000) {
    this.chunks = new Map();
    this.activeChunks = new Set();
    this.chunkSize = chunkSize;
  }

  getChunkKey(x, y) {
    const cx = Math.floor(x / this.chunkSize);
    const cy = Math.floor(y / this.chunkSize);
    return `${cx},${cy}`;
  }

  updateViewport(viewX, viewY, viewW, viewH) {
    const neededChunks = this.getVisibleChunks(viewX, viewY, viewW, viewH);
    
    // Unload chunks outside viewport
    for (const key of this.activeChunks) {
      if (!neededChunks.has(key)) {
        this.unloadChunk(key);
      }
    }
    
    // Load chunks in viewport
    for (const key of neededChunks) {
      if (!this.activeChunks.has(key)) {
        this.loadChunk(key);
      }
    }
  }
}
```

#### 3.3 Asset Streaming & Preloading
**Impact**: Support 10× more unique sprites
**Effort**: Medium

```javascript
class AssetStreamer {
  constructor() {
    this.loaded = new Map();
    this.loading = new Map();
    this.priority = ['player', 'ui', 'buildings', 'zombies', 'nature'];
  }

  async preloadAssets(manifest) {
    for (const category of this.priority) {
      const assets = manifest[category];
      await Promise.all(assets.map(url => this.loadAsset(url)));
    }
  }

  loadAsset(url) {
    if (this.loaded.has(url)) return Promise.resolve();
    if (this.loading.has(url)) return this.loading.get(url);

    const promise = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.loaded.set(url, img);
        this.loading.delete(url);
        resolve(img);
      };
      img.onerror = reject;
      img.src = url;
    });

    this.loading.set(url, promise);
    return promise;
  }
}
```

---

## Performance Targets (High-End PC)

| Metric | Current | Optimized Target |
|--------|---------|------------------|
| FPS | 30-45 | 60 (stable) |
| Nature Nodes | ~10,000 | 50,000+ |
| Buildings | ~100 | 500+ |
| Zombies | ~50 | 500+ |
| Projectiles | ~20 | 200+ |
| Total Entities | ~10,000 | 100,000+ |

---

## Implementation Roadmap

### Week 1: Quick Wins
- [ ] Add GPU acceleration CSS
- [ ] Implement DOM update batching  
- [ ] Tune culling intervals
- [ ] Add LOD system basics

### Week 2: Object Pooling
- [ ] Pool projectiles
- [ ] Pool damage numbers
- [ ] Pool particle effects
- [ ] Measure GC improvement

### Week 3: Web Workers
- [ ] Move zombie AI to worker
- [ ] Move pathfinding to worker
- [ ] Benchmark performance gains

### Week 4: Virtual Rendering
- [ ] Implement chunk system
- [ ] Test with 100K entities
- [ ] Add asset streaming

---

## Monitoring Performance

Enable profiler and check:
```javascript
// Press P to enable profiler
// Check console for:
// - Frame time (should be <16.67ms for 60 FPS)
// - Budget violations
// - System bottlenecks

profiler.enable();
profiler.report(); // After 30 seconds
```

Watch for:
- **Frame time > 20ms**: Too many DOM updates
- **Collision > 5ms**: Spatial hash needs tuning
- **Zombies > 10ms**: Move to Web Worker
- **Culling > 3ms**: Reduce cull frequency

---

## Hardware Utilization

Your PC likely has:
- **Multi-core CPU**: Use Web Workers (cores idle!)
- **Dedicated GPU**: Force GPU layers (underutilized!)
- **16GB+ RAM**: Preload all assets (cache aggressively!)
- **Fast SSD**: Stream assets on demand

**Current bottleneck**: Single-threaded JS on main thread doing everything.

**Solution**: Offload work to workers, leverage GPU compositing, batch DOM ops.

---

## Quick Start: Tier 1 Implementation

1. **Add to `styles.v4.css`**:
```css
.entity, .entity > * {
  will-change: transform;
  transform: translate3d(0, 0, 0);
  backface-visibility: hidden;
}
```

2. **Modify `app.js` culling**:
```javascript
const CULL_INTERVAL_MS = 200; // Line ~2303
```

3. **Test**:
- Press F to show FPS
- Press P to enable profiler
- Play for 1 minute
- Press P again to see report

**Expected**: 15-25% FPS improvement immediately.

---

## Next Steps

After implementing Tier 1, profile and identify the new bottleneck:
- If **DOM updates**: Implement batching (Tier 2.3)
- If **entity count**: Implement LOD (Tier 2.1)
- If **zombie AI**: Implement workers (Tier 3.1)
- If **collision**: Already optimized with spatial hash

Let me know which optimization tier you want to implement first!
