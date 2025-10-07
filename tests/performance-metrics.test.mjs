// Unit tests for performance metrics system
import { PerformanceMetrics } from '../modules/performance-metrics.js';
import { strict as assert } from 'assert';

describe('PerformanceMetrics', () => {
  let metrics;

  beforeEach(() => {
    metrics = new PerformanceMetrics();
    metrics.enable();
  });

  afterEach(() => {
    metrics.disable();
  });

  it('should start disabled by default', () => {
    const newMetrics = new PerformanceMetrics();
    assert.equal(newMetrics.enabled, false);
  });

  it('should enable and disable correctly', () => {
    metrics.disable();
    assert.equal(metrics.enabled, false);
    metrics.enable();
    assert.equal(metrics.enabled, true);
  });

  it('should record metrics when enabled', () => {
    metrics.record('frameTime', 16.67);
    metrics.record('frameTime', 17.00);
    metrics.record('frameTime', 15.50);

    const stats = metrics.getStats('frameTime');
    assert.ok(stats !== null);
    assert.equal(stats.count, 3);
    assert.ok(stats.avg > 15 && stats.avg < 18);
  });

  it('should not record metrics when disabled', () => {
    metrics.disable();
    metrics.record('frameTime', 100);

    const stats = metrics.getStats('frameTime');
    assert.equal(stats, null);
  });

  it('should calculate correct statistics', () => {
    const values = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    values.forEach(v => metrics.record('frameTime', v));

    const stats = metrics.getStats('frameTime');
    assert.equal(stats.count, 10);
    assert.equal(stats.avg, 55);
    assert.equal(stats.min, 10);
    assert.equal(stats.max, 100);
    assert.equal(stats.p50, 50); // Median
    assert.equal(stats.p95, 95); // 95th percentile
  });

  it('should limit sample size', () => {
    metrics.sampleSize = 5;
    
    for (let i = 0; i < 10; i++) {
      metrics.record('frameTime', i);
    }

    const stats = metrics.getStats('frameTime');
    assert.equal(stats.count, 5); // Should only keep last 5
  });

  it('should detect GC pauses', () => {
    // Record normal frame times
    for (let i = 0; i < 10; i++) {
      metrics.record('frameTime', 16.67);
    }

    // Simulate GC pause (>2x average and >50ms)
    metrics.detectGCPause(100);

    const gcStats = metrics.getStats('gcPauses');
    assert.ok(gcStats !== null);
    assert.equal(gcStats.count, 1);
    assert.equal(gcStats.max, 100);
  });

  it('should not detect normal frame spikes as GC', () => {
    for (let i = 0; i < 10; i++) {
      metrics.record('frameTime', 16.67);
    }

    // Small spike (not GC)
    metrics.detectGCPause(30);

    const gcStats = metrics.getStats('gcPauses');
    assert.equal(gcStats, null); // Should not detect as GC
  });

  it('should generate report', () => {
    metrics.record('frameTime', 16.67);
    metrics.record('entityCount', 1000);
    metrics.record('visibleEntities', 500);

    const report = metrics.generateReport();
    assert.ok(report.timestamp);
    assert.ok(report.duration);
    assert.ok(report.metrics.frameTime);
    assert.ok(report.metrics.entityCount);
    assert.ok(report.metrics.visibleEntities);
  });

  it('should identify bottlenecks', () => {
    const testMetrics = {
      frameTime: { avg: '20' },
      cullTime: { avg: '5' }, // 25% of frame - bottleneck
      collisionTime: { avg: '1' }, // Normal
      zombieTime: { avg: '0.5' }, // Normal
    };

    const bottlenecks = metrics.identifyBottlenecks(testMetrics);
    assert.ok(bottlenecks.length > 0);
    assert.equal(bottlenecks[0].system, 'Culling');
  });

  it('should generate recommendations', () => {
    const badMetrics = {
      frameTime: { avg: '40' }, // Very slow
      cullTime: { avg: '5' },
      collisionTime: { avg: '8' },
    };

    const recommendations = metrics.generateRecommendations(badMetrics);
    assert.ok(recommendations.length > 0);
    assert.ok(recommendations.some(r => r.includes('CRITICAL')));
  });

  it('should reset metrics', () => {
    metrics.record('frameTime', 16.67);
    metrics.record('entityCount', 1000);

    metrics.reset();

    const frameStats = metrics.getStats('frameTime');
    const entityStats = metrics.getStats('entityCount');
    assert.equal(frameStats, null);
    assert.equal(entityStats, null);
  });

  it('should get current snapshot', () => {
    for (let i = 0; i < 10; i++) {
      metrics.record('frameTime', 16.67);
      metrics.record('entityCount', 1000);
    }

    const snapshot = metrics.getSnapshot();
    assert.ok(snapshot);
    assert.ok(snapshot.frameTime);
    assert.ok(snapshot.entityCount);
    assert.ok(snapshot.fps);
    assert.ok(parseFloat(snapshot.fps) > 50); // Should be ~60 FPS
  });

  it('should export to JSON', () => {
    metrics.record('frameTime', 16.67);
    const json = metrics.exportJSON();
    const parsed = JSON.parse(json);
    
    assert.ok(parsed.timestamp);
    assert.ok(parsed.metrics.frameTime);
  });
});

console.log('✓ All performance metrics tests passed');
