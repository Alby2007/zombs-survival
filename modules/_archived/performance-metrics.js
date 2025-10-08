// Production-grade performance monitoring system
// Zero overhead when disabled, comprehensive when enabled

/**
 * Performance Metrics Collector
 * Tracks frame time, entity counts, and system timing with statistical analysis
 */
export class PerformanceMetrics {
  constructor() {
    this.enabled = false;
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
    this.sampleSize = 300; // 5 seconds at 60fps
    this.startTime = 0;
    this.lastGCCheck = 0;
  }

  enable() {
    this.enabled = true;
    this.startTime = performance.now();
    console.log('[Metrics] Performance monitoring enabled');
  }

  disable() {
    this.enabled = false;
    console.log('[Metrics] Performance monitoring disabled');
  }

  /**
   * Record a metric value
   * @param {string} metric - Metric name
   * @param {number} value - Metric value
   */
  record(metric, value) {
    if (!this.enabled) return;
    if (!this.metrics[metric]) {
      console.warn(`[Metrics] Unknown metric: ${metric}`);
      return;
    }

    this.metrics[metric].push({
      value,
      timestamp: performance.now(),
    });

    // Keep only recent samples to avoid memory bloat
    if (this.metrics[metric].length > this.sampleSize) {
      this.metrics[metric].shift();
    }
  }

  /**
   * Get statistical summary for a metric
   * @param {string} metric - Metric name
   * @returns {object} Stats (avg, min, max, p50, p95, p99)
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
   * Generate full performance report
   * @returns {object} Report with all metric stats
   */
  generateReport() {
    if (!this.enabled) {
      return { error: 'Metrics not enabled' };
    }

    const report = {
      timestamp: new Date().toISOString(),
      duration: ((performance.now() - this.startTime) / 1000).toFixed(2) + 's',
      metrics: {},
    };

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

    return report;
  }

  /**
   * Print formatted report to console
   */
  printReport() {
    const report = this.generateReport();
    
    console.log('\n=== Performance Report ===');
    console.log(`Duration: ${report.duration}`);
    console.log(`Timestamp: ${report.timestamp}\n`);

    // Frame time analysis
    const frameStats = report.metrics.frameTime;
    if (frameStats) {
      const avgFPS = (1000 / parseFloat(frameStats.avg)).toFixed(1);
      const minFPS = (1000 / parseFloat(frameStats.max)).toFixed(1);
      
      console.log('Frame Performance:');
      console.log(`  Average FPS: ${avgFPS} (${frameStats.avg}ms/frame)`);
      console.log(`  Min FPS: ${minFPS} (${frameStats.max}ms worst frame)`);
      console.log(`  P95 Frame Time: ${frameStats.p95}ms`);
      console.log(`  P99 Frame Time: ${frameStats.p99}ms`);
      
      // Performance assessment
      const avgFrameTime = parseFloat(frameStats.avg);
      if (avgFrameTime < 16.67) {
        console.log('  ✅ Performance: EXCELLENT (60+ FPS)');
      } else if (avgFrameTime < 22.22) {
        console.log('  ⚠️  Performance: GOOD (45-60 FPS)');
      } else if (avgFrameTime < 33.33) {
        console.log('  ⚠️  Performance: FAIR (30-45 FPS)');
      } else {
        console.log('  ❌ Performance: POOR (<30 FPS)');
      }
      console.log('');
    }

    // Entity metrics
    console.log('Entity Counts:');
    if (report.metrics.entityCount) {
      console.log(`  Total Entities: ${report.metrics.entityCount.avg} (avg)`);
    }
    if (report.metrics.visibleEntities) {
      console.log(`  Visible Entities: ${report.metrics.visibleEntities.avg} (avg)`);
      const visibilityRatio = report.metrics.entityCount && report.metrics.visibleEntities
        ? ((parseFloat(report.metrics.visibleEntities.avg) / parseFloat(report.metrics.entityCount.avg)) * 100).toFixed(1)
        : 'N/A';
      console.log(`  Visibility Ratio: ${visibilityRatio}%`);
    }
    console.log('');

    // System timing
    console.log('System Timing (avg ms):');
    const systems = ['cullTime', 'collisionTime', 'movementTime', 'zombieTime', 'towerTime'];
    for (const system of systems) {
      if (report.metrics[system]) {
        const stats = report.metrics[system];
        const name = system.replace('Time', '').padEnd(12);
        console.log(`  ${name}: ${stats.avg}ms (p95: ${stats.p95}ms, max: ${stats.max}ms)`);
      }
    }
    console.log('');

    // GC pauses
    if (report.metrics.gcPauses && report.metrics.gcPauses.samples > 0) {
      const gcStats = report.metrics.gcPauses;
      console.log('Garbage Collection:');
      console.log(`  Detected Pauses: ${gcStats.samples}`);
      console.log(`  Average Pause: ${gcStats.avg}ms`);
      console.log(`  Max Pause: ${gcStats.max}ms`);
      console.log('');
    }

    // Bottleneck analysis
    console.log('Bottleneck Analysis:');
    const bottlenecks = this.identifyBottlenecks(report.metrics);
    if (bottlenecks.length > 0) {
      bottlenecks.forEach((bottleneck, i) => {
        console.log(`  ${i + 1}. ${bottleneck.system}: ${bottleneck.time}ms (${bottleneck.percentage}% of frame)`);
      });
    } else {
      console.log('  No significant bottlenecks detected');
    }
    console.log('');

    // Recommendations
    console.log('Recommendations:');
    const recommendations = this.generateRecommendations(report.metrics);
    if (recommendations.length > 0) {
      recommendations.forEach((rec, i) => {
        console.log(`  ${i + 1}. ${rec}`);
      });
    } else {
      console.log('  ✅ Performance is optimal');
    }
    console.log('\n=========================\n');
  }

  /**
   * Identify performance bottlenecks
   * @param {object} metrics - Metric stats
   * @returns {Array} Bottlenecks sorted by impact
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
   * @param {object} metrics - Metric stats
   * @returns {Array} Recommendations
   */
  generateRecommendations(metrics) {
    const recommendations = [];
    const frameTime = parseFloat(metrics.frameTime?.avg || 16.67);

    // Frame time recommendations
    if (frameTime > 33.33) {
      recommendations.push('CRITICAL: Frame time >33ms. Consider reducing entity count or simplifying logic.');
    } else if (frameTime > 22.22) {
      recommendations.push('Frame time >22ms. Optimize systems to reach 60 FPS target.');
    }

    // System-specific recommendations
    const cullTime = parseFloat(metrics.cullTime?.avg || 0);
    if (cullTime > 3) {
      recommendations.push(`Culling takes ${cullTime.toFixed(2)}ms. Consider implementing spatial grid or reducing cull frequency.`);
    }

    const collisionTime = parseFloat(metrics.collisionTime?.avg || 0);
    if (collisionTime > 5) {
      recommendations.push(`Collision takes ${collisionTime.toFixed(2)}ms. Spatial hash may need tuning or entity count reduction.`);
    }

    const zombieTime = parseFloat(metrics.zombieTime?.avg || 0);
    if (zombieTime > 10) {
      recommendations.push(`Zombie AI takes ${zombieTime.toFixed(2)}ms. Consider moving to Web Worker or optimizing pathfinding.`);
    }

    // Entity count recommendations
    const totalEntities = parseFloat(metrics.entityCount?.avg || 0);
    const visibleEntities = parseFloat(metrics.visibleEntities?.avg || 0);
    const visibilityRatio = visibleEntities / totalEntities;

    if (visibilityRatio > 0.5) {
      recommendations.push(`${(visibilityRatio * 100).toFixed(1)}% of entities visible. Consider wider world or better entity distribution.`);
    }

    // GC recommendations
    const gcPauses = parseFloat(metrics.gcPauses?.max || 0);
    if (gcPauses > 10) {
      recommendations.push(`GC pauses up to ${gcPauses.toFixed(2)}ms. Implement object pooling to reduce allocations.`);
    }

    return recommendations;
  }

  /**
   * Detect GC pauses by monitoring frame time spikes
   * @param {number} frameTime - Current frame time
   */
  detectGCPause(frameTime) {
    if (!this.enabled) return;

    // GC pause heuristic: frame time >2x average and >50ms
    const avgFrameTime = this.getStats('frameTime')?.avg || 16.67;
    if (frameTime > avgFrameTime * 2 && frameTime > 50) {
      this.record('gcPauses', frameTime);
    }
  }

  /**
   * Reset all metrics
   */
  reset() {
    for (const metric in this.metrics) {
      this.metrics[metric] = [];
    }
    this.startTime = performance.now();
    console.log('[Metrics] Metrics reset');
  }

  /**
   * Export metrics to JSON for external analysis
   * @returns {string} JSON string
   */
  exportJSON() {
    return JSON.stringify(this.generateReport(), null, 2);
  }

  /**
   * Get current snapshot (for real-time display)
   * @returns {object} Current metrics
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
}

// Create singleton instance
const performanceMetrics = new PerformanceMetrics();

export default performanceMetrics;
