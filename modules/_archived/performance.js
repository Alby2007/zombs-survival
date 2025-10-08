// Performance optimization utilities
// Spatial culling, throttling, and profiling helpers

/**
 * Frustum culling - check if entity is visible in viewport
 * @param {number} x - Entity world X
 * @param {number} y - Entity world Y
 * @param {number} size - Entity size (radius or half-width)
 * @param {number} worldX - Camera world X
 * @param {number} worldY - Camera world Y
 * @param {number} viewW - Viewport width
 * @param {number} viewH - Viewport height
 * @param {number} [margin=100] - Extra margin for smooth transitions
 * @returns {boolean} True if entity is visible
 */
export function isInViewport(x, y, size, worldX, worldY, viewW, viewH, margin = 100) {
  const left = worldX - margin;
  const right = worldX + viewW + margin;
  const top = worldY - margin;
  const bottom = worldY + viewH + margin;
  
  return (
    x + size >= left &&
    x - size <= right &&
    y + size >= top &&
    y - size <= bottom
  );
}

/**
 * Get entities within radius of a point (for collision checks)
 * Uses simple distance check - can be upgraded to spatial hash
 * @param {number} x - Center X
 * @param {number} y - Center Y
 * @param {number} radius - Search radius
 * @param {Array} entities - Array of {x, y, ...} entities
 * @returns {Array} Entities within radius
 */
export function getEntitiesNear(x, y, radius, entities) {
  const radiusSq = radius * radius;
  const nearby = [];
  
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    const dx = e.x - x;
    const dy = e.y - y;
    const distSq = dx * dx + dy * dy;
    
    if (distSq <= radiusSq) {
      nearby.push(e);
    }
  }
  
  return nearby;
}

/**
 * Throttle function execution to max once per interval
 * @param {Function} fn - Function to throttle
 * @param {number} ms - Minimum interval in milliseconds
 * @returns {Function} Throttled function
 */
export function throttle(fn, ms) {
  let lastRun = 0;
  return function(...args) {
    const now = performance.now();
    if (now - lastRun >= ms) {
      lastRun = now;
      return fn.apply(this, args);
    }
  };
}

/**
 * Debounce function execution - only run after quiet period
 * @param {Function} fn - Function to debounce
 * @param {number} ms - Quiet period in milliseconds
 * @returns {Function} Debounced function
 */
export function debounce(fn, ms) {
  let timeout;
  return function(...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn.apply(this, args), ms);
  };
}

/**
 * Enhanced performance profiler with budgets and monitoring
 */
export class PerformanceMonitor {
  constructor() {
    this.timings = new Map();
    this.enabled = false;
    this.frameCount = 0;
    this.lastFrameTime = 0;
    this.frameTimeHistory = [];
    this.maxHistorySize = 60; // Keep last 60 frames

    // Performance budgets (in milliseconds)
    this.budgets = {
      frame: 16.67,      // 60 FPS target
      update: 8,         // Game logic
      render: 8,         // Rendering
      physics: 4,        // Physics/collision
      culling: 2,        // Entity culling
    };

    this.budgetViolations = new Map();
  }

  start(label) {
    if (!this.enabled) return;
    this.timings.set(label, performance.now());
  }

  end(label) {
    if (!this.enabled) return;
    const startTime = this.timings.get(label);
    if (startTime === undefined) return;

    const duration = performance.now() - startTime;
    this.timings.delete(label);

    // Track budget violations
    const budget = this.budgets[label];
    if (budget && duration > budget) {
      const violations = this.budgetViolations.get(label) || 0;
      this.budgetViolations.set(label, violations + 1);

      if (violations % 10 === 0) { // Log every 10th violation
        console.warn(`[Performance] Budget violation: ${label} took ${duration.toFixed(2)}ms (budget: ${budget}ms)`);
      }
    }
  }

  tickFrame(now) {
    if (this.lastFrameTime > 0) {
      const frameTime = now - this.lastFrameTime;
      this.frameTimeHistory.push(frameTime);

      // Keep history size manageable
      if (this.frameTimeHistory.length > this.maxHistorySize) {
        this.frameTimeHistory.shift();
      }

      // Check frame budget
      if (frameTime > this.budgets.frame) {
        const violations = this.budgetViolations.get('frame') || 0;
        this.budgetViolations.set('frame', violations + 1);

        if (violations % 30 === 0) { // Log every 30th frame violation
          console.warn(`[Performance] Frame budget violation: ${frameTime.toFixed(2)}ms (budget: ${this.budgets.frame}ms)`);
        }
      }
    }

    this.lastFrameTime = now;
    this.frameCount++;
  }

  getAverageFrameTime() {
    if (this.frameTimeHistory.length === 0) return 0;
    return this.frameTimeHistory.reduce((sum, time) => sum + time, 0) / this.frameTimeHistory.length;
  }

  getFPS() {
    const avgFrameTime = this.getAverageFrameTime();
    return avgFrameTime > 0 ? 1000 / avgFrameTime : 0;
  }

  getBudgetViolations() {
    return Object.fromEntries(this.budgetViolations);
  }

  setBudget(label, ms) {
    this.budgets[label] = ms;
  }

  reset() {
    this.timings.clear();
    this.frameTimeHistory.length = 0;
    this.budgetViolations.clear();
    this.frameCount = 0;
    this.lastFrameTime = 0;
  }

  enable() {
    this.enabled = true;
  }

  disable() {
    this.enabled = false;
  }

  report() {
    if (!this.enabled) return;

    const avgFrameTime = this.getAverageFrameTime();
    const fps = this.getFPS();
    const violations = this.getBudgetViolations();

    console.log(`[Performance Report]`);
    console.log(`Average Frame Time: ${avgFrameTime.toFixed(2)}ms (${fps.toFixed(1)} FPS)`);
    console.log(`Total Frames: ${this.frameCount}`);
    console.log(`Budget Violations:`, violations);

    if (Object.keys(violations).length > 0) {
      console.warn(`⚠️ Performance Issues Detected - Consider optimization`);
    } else {
      console.log(`✅ Performance within budgets`);
    }
  }
}

/**
 * Simple performance profiler (legacy compatibility)
 */
export class Profiler {
  constructor() {
    this.timings = new Map();
    this.enabled = false;
  }

  start(label) {
    if (!this.enabled) return;
    this.timings.set(label, performance.now());
  }

  end(label) {
    if (!this.enabled) return;
    const start = this.timings.get(label);
    if (start !== undefined) {
      const duration = performance.now() - start;
      const key = `${label}_total`;
      const count = `${label}_count`;
      
      this.timings.set(key, (this.timings.get(key) || 0) + duration);
      this.timings.set(count, (this.timings.get(count) || 0) + 1);
    }
  }

  report() {
    if (!this.enabled) return;
    
    const results = [];
    const labels = new Set();
    
    for (const [key] of this.timings) {
      if (key.endsWith('_total')) {
        labels.add(key.replace('_total', ''));
      }
    }
    
    for (const label of labels) {
      const total = this.timings.get(`${label}_total`) || 0;
      const count = this.timings.get(`${label}_count`) || 1;
      const avg = total / count;
      
      results.push({
        label,
        total: total.toFixed(2),
        count,
        avg: avg.toFixed(2),
      });
    }
    
    console.table(results);
    this.reset();
  }

  reset() {
    this.timings.clear();
  }

  enable() {
    this.enabled = true;
  }

  disable() {
    this.enabled = false;
  }
}

/**
 * Object pool for reusing DOM elements
 */
export class DOMPool {
  constructor(createElement, resetElement) {
    this.pool = [];
    this.active = new Set();
    this.createElement = createElement;
    this.resetElement = resetElement;
  }

  acquire() {
    let el;
    if (this.pool.length > 0) {
      el = this.pool.pop();
    } else {
      el = this.createElement();
    }
    this.active.add(el);
    return el;
  }

  release(el) {
    if (this.active.has(el)) {
      this.active.delete(el);
      this.resetElement(el);
      this.pool.push(el);
    }
  }

  releaseAll() {
    for (const el of this.active) {
      this.resetElement(el);
      this.pool.push(el);
    }
    this.active.clear();
  }

  getStats() {
    return {
      pooled: this.pool.length,
      active: this.active.size,
      total: this.pool.length + this.active.size,
    };
  }
}

/**
 * Batch DOM updates to minimize reflows
 * @param {Function} fn - Function that performs DOM updates
 */
export function batchDOMUpdates(fn) {
  requestAnimationFrame(() => {
    fn();
  });
}

/**
 * Create a spatial hash grid for fast proximity queries
 */
export class SpatialHash {
  constructor(cellSize) {
    this.cellSize = cellSize;
    this.grid = new Map();
    this.entityIndex = new Map(); // eid -> { key, entity }
  }

  _getKey(x, y) {
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);
    return `${cx},${cy}`;
  }

  insert(entity) {
    if (!entity) return;
    const eid = entity.eid;
    if (eid != null) {
      this.remove(eid);
    }

    const key = this._getKey(entity.x, entity.y);
    if (!this.grid.has(key)) {
      this.grid.set(key, []);
    }
    this.grid.get(key).push(entity);

    if (eid != null) {
      this.entityIndex.set(eid, { key, entity });
    }
  }

  query(x, y, radius) {
    const results = [];
    const cellRadius = Math.ceil(radius / this.cellSize);
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);

    for (let dy = -cellRadius; dy <= cellRadius; dy++) {
      for (let dx = -cellRadius; dx <= cellRadius; dx++) {
        const key = `${cx + dx},${cy + dy}`;
        const cell = this.grid.get(key);
        if (cell) {
          results.push(...cell);
        }
      }
    }

    return results;
  }

  clear() {
    this.grid.clear();
    this.entityIndex.clear();
  }

  rebuild(entities) {
    this.clear();
    for (const entity of entities) {
      this.insert(entity);
    }
  }

  remove(eid) {
    if (eid == null) return;
    const entry = this.entityIndex.get(eid);
    if (!entry) return;

    const { key } = entry;
    const cell = this.grid.get(key);
    if (cell) {
      const idx = cell.findIndex((item) => item && item.eid === eid);
      if (idx !== -1) {
        cell.splice(idx, 1);
      }
      if (cell.length === 0) {
        this.grid.delete(key);
      }
    }

    this.entityIndex.delete(eid);
  }

  update(entity) {
    if (!entity) return;
    const eid = entity.eid;
    if (eid == null) {
      this.insert(entity);
      return;
    }

    const entry = this.entityIndex.get(eid);
    if (entry) {
      const { key, entity: existing } = entry;
      const cell = this.grid.get(key);
      if (cell) {
        const idx = cell.findIndex((item) => item && item.eid === eid);
        if (idx !== -1) {
          cell[idx] = entity;
        }
      }
      entry.entity = entity;
      const newKey = this._getKey(entity.x, entity.y);
      if (newKey !== key) {
        this.remove(eid);
        this.insert(entity);
        return;
      }
      entry.key = newKey;
      return;
    }

    this.insert(entity);
  }
}
