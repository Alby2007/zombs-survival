/**
 * Unified Performance System
 * Consolidates performance.js and performance-metrics.js into a single comprehensive system
 * 
 * Features:
 * - Budget tracking with violation warnings
 * - Statistical analysis (avg, min, max, percentiles)
 * - Bottleneck identification
 * - Optimization recommendations
 * - GC pause detection
 * - Spatial optimization utilities
 * - Zero overhead when disabled
 */

import eventBus, { GameEvents } from './event-bus.js';
import { MetricEntryPool } from './object-pool.js';

/**
 * Main Performance System
 * Combines profiling, metrics, and budget tracking
 */
export class PerformanceSystem {
  constructor(options = {}) {
    this.enabled = false;
    this.options = {
      sampleSize: options.sampleSize || 300, // 5 seconds at 60fps
      budgetWarnings: options.budgetWarnings !== false,
      autoReport: options.autoReport || false,
      reportInterval: options.reportInterval || 60000, // 1 minute
      ...options
    };

    // Object pool for metric entries (reduces GC pressure)
    this.metricPool = new MetricEntryPool(300, 1000);

    // Metrics storage
    this.metrics = {
      frameTime: [],
      entityCount: [],
      visibleEntities: [],
      cullTime: [],
      collisionTime: [],
      movementTime: [],
      zombieTime: [],
      towerTime: [],
      gcPauses: [],
    };

    // Budget tracking
    this.budgets = {
      frame: 16.67,      // 60 FPS target
      update: 8,         // Game logic
      render: 8,         // Rendering
      physics: 4,        // Physics/collision
      culling: 2,        // Entity culling
      collision: 5,      // Collision detection
      movement: 3,       // Movement updates
      zombies: 10,       // Zombie AI
      towers: 5,         // Tower targeting/combat
    };

    this.budgetViolations = new Map();
    this.timings = new Map(); // Active timing sessions
    this.frameCount = 0;
    this.startTime = 0;
    this.lastReportTime = 0;
    this.lastFrameTime = 0;

    console.log('[PerformanceSystem] Initialized (unified system)');
  }

  /**
   * Enable performance monitoring
   */
  enable() {
    this.enabled = true;
    this.startTime = performance.now();
    this.lastReportTime = this.startTime;
    console.log('[PerformanceSystem] Monitoring enabled');
    
    // Emit event
    if (eventBus) {
      eventBus.emit(GameEvents.PERFORMANCE_MONITORING_START, { timestamp: this.startTime });
    }
  }

  /**
   * Disable performance monitoring
   */
  disable() {
    this.enabled = false;
    console.log('[PerformanceSystem] Monitoring disabled');
    
    // Emit event
    if (eventBus) {
      eventBus.emit(GameEvents.PERFORMANCE_MONITORING_STOP, { 
        duration: performance.now() - this.startTime 
      });
    }
  }

  /**
   * Start timing a labeled operation
   * @param {string} label - Operation label
   */
  start(label) {
    if (!this.enabled) return;
    this.timings.set(label, performance.now());
  }

  /**
   * End timing and record metric
   * @param {string} label - Operation label
   * @returns {number} Duration in milliseconds
   */
  end(label) {
    if (!this.enabled) return 0;
    
    const startTime = this.timings.get(label);
    if (startTime === undefined) return 0;

    const duration = performance.now() - startTime;
    this.timings.delete(label);

    // Record metric if it exists
    const metricKey = `${label}Time`;
    if (this.metrics[metricKey]) {
      this.record(metricKey, duration);
    }

    // Check budget violation
    const budget = this.budgets[label];
    if (budget && duration > budget) {
      this.recordBudgetViolation(label, duration, budget);
    }

    return duration;
  }

  /**
   * Record a metric value
   * @param {string} metric - Metric name
   * @param {number} value - Metric value
   */
  record(metric, value) {
    if (!this.enabled) return;

    if (!this.metrics[metric]) {
      // Auto-create metric if it doesn't exist
      this.metrics[metric] = [];
    }

    // Use object pool to reduce GC pressure
    const entry = this.metricPool.get();
    entry.value = value;
    entry.timestamp = performance.now();
    
    this.metrics[metric].push(entry);

    // Keep only recent samples and return old entries to pool
    if (this.metrics[metric].length > this.options.sampleSize) {
      const oldEntry = this.metrics[metric].shift();
      this.metricPool.release(oldEntry);
    }
  }

  /**
   * Record budget violation
   */
  recordBudgetViolation(label, duration, budget) {
    const violations = this.budgetViolations.get(label) || 0;
    this.budgetViolations.set(label, violations + 1);

    // Warn periodically
    if (this.options.budgetWarnings && violations % 10 === 0) {
      console.warn(`[Performance] Budget violation: ${label} took ${duration.toFixed(2)}ms (budget: ${budget}ms)`);
      
      // Emit event
      if (eventBus) {
        eventBus.emit(GameEvents.PERFORMANCE_WARNING, {
          system: label,
          duration,
          budget,
          violations: violations + 1
        });
      }
    }
  }

  /**
   * Tick frame - call once per frame
   * @param {number} now - Current timestamp
   */
  tickFrame(now) {
    if (!this.enabled) return;

    if (this.lastFrameTime > 0) {
      const frameTime = now - this.lastFrameTime;
      this.record('frameTime', frameTime);

      // Check frame budget
      if (frameTime > this.budgets.frame) {
        this.recordBudgetViolation('frame', frameTime, this.budgets.frame);
      }

      // Detect GC pauses
      this.detectGCPause(frameTime);
    }

    this.lastFrameTime = now;
    this.frameCount++;

    // Auto-report if enabled
    if (this.options.autoReport && now - this.lastReportTime >= this.options.reportInterval) {
      this.printReport();
      this.lastReportTime = now;
    }
  }

  /**
   * Detect GC pauses by monitoring frame time spikes
   */
  detectGCPause(frameTime) {
    const avgFrameTime = this.getStats('frameTime')?.avg || 16.67;
    
    // GC pause heuristic: frame time >2x average and >50ms
    if (frameTime > avgFrameTime * 2 && frameTime > 50) {
      this.record('gcPauses', frameTime);
      
      if (this.options.budgetWarnings) {
        console.warn(`[Performance] Possible GC pause detected: ${frameTime.toFixed(2)}ms`);
      }
    }
  }

  /**
   * Get statistical summary for a metric
   * @param {string} metric - Metric name
   * @returns {object|null} Stats (avg, min, max, p50, p95, p99)
   */
  getStats(metric) {
    if (!this.metrics[metric] || this.metrics[metric].length === 0) {
      return null;
    }

    const values = this.metrics[metric].map(m => m.value);
    const sorted = [...values].sort((a, b) => a - b);
    const sum = values.reduce((a, b) => a + b, 0);

    return {
      count: values.length,
      avg: sum / values.length,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      p50: sorted[Math.floor(sorted.length * 0.50)], // Median
      p95: sorted[Math.floor(sorted.length * 0.95)], // 95th percentile
      p99: sorted[Math.floor(sorted.length * 0.99)], // 99th percentile
    };
  }

  /**
   * Get current FPS
   * @returns {number} Current FPS
   */
  getFPS() {
    const stats = this.getStats('frameTime');
    if (!stats) return 0;
    return stats.avg > 0 ? 1000 / stats.avg : 0;
  }

  /**
   * Get current snapshot (for real-time display)
   * @returns {object|null} Current metrics
   */
  getSnapshot() {
    if (!this.enabled) return null;

    const snapshot = {};
    for (const metric in this.metrics) {
      const recent = this.metrics[metric].slice(-60); // Last 1 second at 60fps
      if (recent.length > 0) {
        const sum = recent.reduce((a, b) => a + b.value, 0);
        snapshot[metric] = (sum / recent.length).toFixed(2);
      }
    }

    // Calculate FPS
    if (snapshot.frameTime) {
      snapshot.fps = (1000 / parseFloat(snapshot.frameTime)).toFixed(1);
    }

    return snapshot;
  }

  /**
   * Generate full performance report
   * @returns {object} Report with all metric stats
   */
  generateReport() {
    if (!this.enabled) {
      return { error: 'Performance monitoring not enabled' };
    }

    const report = {
      timestamp: new Date().toISOString(),
      duration: ((performance.now() - this.startTime) / 1000).toFixed(2) + 's',
      frameCount: this.frameCount,
      metrics: {},
      budgetViolations: Object.fromEntries(this.budgetViolations),
    };

    // Collect all metric stats
    for (const metric in this.metrics) {
      const stats = this.getStats(metric);
      if (stats) {
        report.metrics[metric] = {
          avg: stats.avg.toFixed(2),
          min: stats.min.toFixed(2),
          max: stats.max.toFixed(2),
          p50: stats.p50.toFixed(2),
          p95: stats.p95.toFixed(2),
          p99: stats.p99.toFixed(2),
          samples: stats.count,
        };
      }
    }

    // Add analysis
    report.bottlenecks = this.identifyBottlenecks(report.metrics);
    report.recommendations = this.generateRecommendations(report.metrics);

    return report;
  }

  /**
   * Print formatted report to console
   */
  printReport() {
    const report = this.generateReport();
    
    console.log('\n╔═══════════════════════════════════════════════════════════╗');
    console.log('║           PERFORMANCE SYSTEM REPORT                       ║');
    console.log('╚═══════════════════════════════════════════════════════════╝');
    console.log(`Duration: ${report.duration} | Frames: ${report.frameCount}`);
    console.log(`Timestamp: ${report.timestamp}\n`);

    // Frame performance
    const frameStats = report.metrics.frameTime;
    if (frameStats) {
      const avgFPS = (1000 / parseFloat(frameStats.avg)).toFixed(1);
      const minFPS = (1000 / parseFloat(frameStats.max)).toFixed(1);
      
      console.log('┌─ Frame Performance ─────────────────────────────────────┐');
      console.log(`│ Average FPS: ${avgFPS.padEnd(8)} (${frameStats.avg}ms/frame)`);
      console.log(`│ Min FPS:     ${minFPS.padEnd(8)} (${frameStats.max}ms worst frame)`);
      console.log(`│ P95:         ${frameStats.p95}ms`);
      console.log(`│ P99:         ${frameStats.p99}ms`);
      
      // Performance assessment
      const avgFrameTime = parseFloat(frameStats.avg);
      let assessment = '';
      if (avgFrameTime < 16.67) assessment = '✅ EXCELLENT (60+ FPS)';
      else if (avgFrameTime < 22.22) assessment = '⚠️  GOOD (45-60 FPS)';
      else if (avgFrameTime < 33.33) assessment = '⚠️  FAIR (30-45 FPS)';
      else assessment = '❌ POOR (<30 FPS)';
      console.log(`│ Status:      ${assessment}`);
      console.log('└─────────────────────────────────────────────────────────┘\n');
    }

    // Entity metrics
    console.log('┌─ Entity Metrics ────────────────────────────────────────┐');
    if (report.metrics.entityCount) {
      console.log(`│ Total Entities:   ${report.metrics.entityCount.avg} (avg)`);
    }
    if (report.metrics.visibleEntities) {
      console.log(`│ Visible Entities: ${report.metrics.visibleEntities.avg} (avg)`);
      const visibilityRatio = report.metrics.entityCount && report.metrics.visibleEntities
        ? ((parseFloat(report.metrics.visibleEntities.avg) / parseFloat(report.metrics.entityCount.avg)) * 100).toFixed(1)
        : 'N/A';
      console.log(`│ Visibility Ratio: ${visibilityRatio}%`);
    }
    console.log('└─────────────────────────────────────────────────────────┘\n');

    // System timing
    console.log('┌─ System Timing (avg ms) ────────────────────────────────┐');
    const systems = ['cullTime', 'collisionTime', 'movementTime', 'zombieTime', 'towerTime'];
    for (const system of systems) {
      if (report.metrics[system]) {
        const stats = report.metrics[system];
        const name = system.replace('Time', '').padEnd(12);
        console.log(`│ ${name}: ${stats.avg}ms (p95: ${stats.p95}ms, max: ${stats.max}ms)`);
      }
    }
    console.log('└─────────────────────────────────────────────────────────┘\n');

    // Budget violations
    if (Object.keys(report.budgetViolations).length > 0) {
      console.log('┌─ Budget Violations ─────────────────────────────────────┐');
      for (const [label, count] of Object.entries(report.budgetViolations)) {
        console.log(`│ ${label.padEnd(15)}: ${count} violations`);
      }
      console.log('└─────────────────────────────────────────────────────────┘\n');
    }

    // Bottlenecks
    if (report.bottlenecks.length > 0) {
      console.log('┌─ Bottleneck Analysis ───────────────────────────────────┐');
      report.bottlenecks.forEach((bottleneck, i) => {
        console.log(`│ ${i + 1}. ${bottleneck.system.padEnd(12)}: ${bottleneck.time}ms (${bottleneck.percentage}% of frame)`);
      });
      console.log('└─────────────────────────────────────────────────────────┘\n');
    }

    // Recommendations
    console.log('┌─ Recommendations ───────────────────────────────────────┐');
    if (report.recommendations.length > 0) {
      report.recommendations.forEach((rec, i) => {
        const lines = this.wrapText(rec, 55);
        lines.forEach((line, j) => {
          if (j === 0) {
            console.log(`│ ${(i + 1) + '.'} ${line.padEnd(55)} │`);
          } else {
            console.log(`│    ${line.padEnd(55)} │`);
          }
        });
      });
    } else {
      console.log('│ ✅ Performance is optimal                               │');
    }
    console.log('└─────────────────────────────────────────────────────────┘\n');
  }

  /**
   * Wrap text to fit in console box
   */
  wrapText(text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let currentLine = '';

    for (const word of words) {
      if ((currentLine + word).length <= maxWidth) {
        currentLine += (currentLine ? ' ' : '') + word;
      } else {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) lines.push(currentLine);

    return lines;
  }

  /**
   * Identify performance bottlenecks
   */
  identifyBottlenecks(metrics) {
    const bottlenecks = [];
    const frameTime = parseFloat(metrics.frameTime?.avg || 16.67);

    const systems = [
      { name: 'Culling', key: 'cullTime' },
      { name: 'Collision', key: 'collisionTime' },
      { name: 'Movement', key: 'movementTime' },
      { name: 'Zombies', key: 'zombieTime' },
      { name: 'Towers', key: 'towerTime' },
    ];

    for (const system of systems) {
      const time = parseFloat(metrics[system.key]?.avg || 0);
      const percentage = ((time / frameTime) * 100).toFixed(1);
      
      // Consider it a bottleneck if it takes >10% of frame time or >2ms
      if (time > 2 || percentage > 10) {
        bottlenecks.push({
          system: system.name,
          time: time.toFixed(2),
          percentage,
        });
      }
    }

    // Sort by impact
    bottlenecks.sort((a, b) => parseFloat(b.time) - parseFloat(a.time));
    
    return bottlenecks;
  }

  /**
   * Generate optimization recommendations
   */
  generateRecommendations(metrics) {
    const recommendations = [];
    const frameTime = parseFloat(metrics.frameTime?.avg || 16.67);

    // Frame time recommendations
    if (frameTime > 33.33) {
      recommendations.push('CRITICAL: Frame time >33ms. Reduce entity count or simplify logic.');
    } else if (frameTime > 22.22) {
      recommendations.push('Frame time >22ms. Optimize systems to reach 60 FPS target.');
    }

    // System-specific recommendations
    const cullTime = parseFloat(metrics.cullTime?.avg || 0);
    if (cullTime > 3) {
      recommendations.push(`Culling takes ${cullTime.toFixed(2)}ms. Implement spatial grid or reduce frequency.`);
    }

    const collisionTime = parseFloat(metrics.collisionTime?.avg || 0);
    if (collisionTime > 5) {
      recommendations.push(`Collision takes ${collisionTime.toFixed(2)}ms. Tune spatial hash or reduce entities.`);
    }

    const zombieTime = parseFloat(metrics.zombieTime?.avg || 0);
    if (zombieTime > 10) {
      recommendations.push(`Zombie AI takes ${zombieTime.toFixed(2)}ms. Consider Web Worker or optimize pathfinding.`);
    }

    // Entity count recommendations
    const totalEntities = parseFloat(metrics.entityCount?.avg || 0);
    const visibleEntities = parseFloat(metrics.visibleEntities?.avg || 0);
    const visibilityRatio = visibleEntities / totalEntities;

    if (visibilityRatio > 0.5 && totalEntities > 100) {
      recommendations.push(`${(visibilityRatio * 100).toFixed(1)}% entities visible. Spread entities across larger world.`);
    }

    // GC recommendations
    const gcPauses = parseFloat(metrics.gcPauses?.max || 0);
    if (gcPauses > 10) {
      recommendations.push(`GC pauses up to ${gcPauses.toFixed(2)}ms. Implement object pooling.`);
    }

    return recommendations;
  }

  /**
   * Set budget for a system
   * @param {string} label - System label
   * @param {number} ms - Budget in milliseconds
   */
  setBudget(label, ms) {
    this.budgets[label] = ms;
  }

  /**
   * Reset all metrics and counters
   */
  reset() {
    for (const metric in this.metrics) {
      this.metrics[metric] = [];
    }
    this.budgetViolations.clear();
    this.timings.clear();
    this.frameCount = 0;
    this.startTime = performance.now();
    this.lastReportTime = this.startTime;
    console.log('[PerformanceSystem] Metrics reset');
  }

  /**
   * Export metrics to JSON
   * @returns {string} JSON string
   */
  exportJSON() {
    return JSON.stringify(this.generateReport(), null, 2);
  }

  /**
   * Get budget violations summary
   * @returns {object} Violations by system
   */
  getBudgetViolations() {
    return Object.fromEntries(this.budgetViolations);
  }
}

// ============================================================================
// Spatial Optimization Utilities (from performance.js)
// ============================================================================

/**
 * Frustum culling - check if entity is visible in viewport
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
 * Get entities within radius (simple distance check)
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
 * Spatial hash grid for fast proximity queries
 */
export class SpatialHash {
  constructor(cellSize) {
    this.cellSize = cellSize;
    this.grid = new Map();
    this.entityIndex = new Map();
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
    if (!entity) {
      console.log('[SpatialHash.update] Entity is null/undefined');
      return;
    }
    const eid = entity.eid;
    if (eid == null) {
      console.log('[SpatialHash.update] Entity has no eid, inserting anyway');
      this.insert(entity);
      return;
    }

    const entry = this.entityIndex.get(eid);
    if (entry) {
      const newKey = this._getKey(entity.x, entity.y);
      if (newKey !== entry.key) {
        this.remove(eid);
        this.insert(entity);
        return;
      }
      entry.entity = entity;
      return;
    }

    this.insert(entity);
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
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Throttle function execution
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
 * Debounce function execution
 */
export function debounce(fn, ms) {
  let timeout;
  return function(...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn.apply(this, args), ms);
  };
}

/**
 * Batch DOM updates
 */
export function batchDOMUpdates(fn) {
  requestAnimationFrame(() => {
    fn();
  });
}

// ============================================================================
// Factory Function
// ============================================================================

/**
 * Create a PerformanceSystem instance
 * @param {object} options - Configuration options
 * @returns {PerformanceSystem}
 */
export function createPerformanceSystem(options = {}) {
  return new PerformanceSystem(options);
}

// Create singleton instance for backward compatibility
export const performanceSystem = new PerformanceSystem();
export default performanceSystem;
