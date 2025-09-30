// FPS monitoring and performance tracking module
// Provides real-time frame rate monitoring and performance metrics

/**
 * FPS Monitor - Tracks frame rate and performance metrics
 */
export class FPSMonitor {
  constructor(options = {}) {
    const {
      sampleSize = 60,        // Number of frames to average
      updateInterval = 500,   // UI update interval in ms
      lowFpsThreshold = 30,   // Warning threshold for low FPS
      showWarnings = false,   // Show console warnings for low FPS
    } = options;

    this.sampleSize = sampleSize;
    this.updateInterval = updateInterval;
    this.lowFpsThreshold = lowFpsThreshold;
    this.showWarnings = showWarnings;

    // Frame timing data
    this.frameTimes = [];
    this.lastFrameTime = performance.now();
    this.lastUpdateTime = performance.now();
    
    // Metrics
    this.fps = 60;
    this.avgFps = 60;
    this.minFps = 60;
    this.maxFps = 60;
    this.frameCount = 0;
    
    // Performance tracking
    this.lowFpsFrames = 0;
    this.totalFrames = 0;
  }

  /**
   * Record a frame and calculate FPS
   * Should be called every frame in requestAnimationFrame
   * @param {number} [nowMs] - Current timestamp (defaults to performance.now())
   */
  tick(nowMs = performance.now()) {
    const dt = nowMs - this.lastFrameTime;
    this.lastFrameTime = nowMs;
    
    // Add frame time to rolling buffer
    this.frameTimes.push(dt);
    if (this.frameTimes.length > this.sampleSize) {
      this.frameTimes.shift();
    }
    
    this.frameCount++;
    this.totalFrames++;
    
    // Calculate current FPS from delta time
    this.fps = dt > 0 ? 1000 / dt : 60;
    
    // Track low FPS occurrences
    if (this.fps < this.lowFpsThreshold) {
      this.lowFpsFrames++;
      
      if (this.showWarnings && this.frameCount % 60 === 0) {
        console.warn(`[FPS] Low frame rate detected: ${this.fps.toFixed(1)} FPS`);
      }
    }
    
    // Update metrics periodically
    if (nowMs - this.lastUpdateTime >= this.updateInterval) {
      this.updateMetrics();
      this.lastUpdateTime = nowMs;
      this.frameCount = 0;
    }
  }

  /**
   * Calculate average, min, and max FPS from recent frames
   * @private
   */
  updateMetrics() {
    if (this.frameTimes.length === 0) return;
    
    // Average FPS
    const avgDt = this.frameTimes.reduce((sum, dt) => sum + dt, 0) / this.frameTimes.length;
    this.avgFps = avgDt > 0 ? 1000 / avgDt : 60;
    
    // Min/Max FPS
    const minDt = Math.max(...this.frameTimes);
    const maxDt = Math.min(...this.frameTimes);
    this.minFps = minDt > 0 ? 1000 / minDt : 60;
    this.maxFps = maxDt > 0 ? 1000 / maxDt : 60;
  }

  /**
   * Get current performance metrics
   * @returns {{fps: number, avgFps: number, minFps: number, maxFps: number, lowFpsPercent: number}}
   */
  getMetrics() {
    const lowFpsPercent = this.totalFrames > 0 
      ? (this.lowFpsFrames / this.totalFrames) * 100 
      : 0;
    
    return {
      fps: Math.round(this.fps),
      avgFps: Math.round(this.avgFps),
      minFps: Math.round(this.minFps),
      maxFps: Math.round(this.maxFps),
      lowFpsPercent: lowFpsPercent.toFixed(1),
      totalFrames: this.totalFrames,
      lowFpsFrames: this.lowFpsFrames,
    };
  }

  /**
   * Reset all metrics
   */
  reset() {
    this.frameTimes = [];
    this.lastFrameTime = performance.now();
    this.lastUpdateTime = performance.now();
    this.fps = 60;
    this.avgFps = 60;
    this.minFps = 60;
    this.maxFps = 60;
    this.frameCount = 0;
    this.lowFpsFrames = 0;
    this.totalFrames = 0;
  }

  /**
   * Get a formatted string of metrics for display
   * @returns {string}
   */
  getDisplayString() {
    const m = this.getMetrics();
    return `FPS: ${m.fps} (avg: ${m.avgFps}, min: ${m.minFps}, max: ${m.maxFps})`;
  }

  /**
   * Log metrics to console
   */
  logMetrics() {
    const m = this.getMetrics();
    console.group('[FPS Monitor] Performance Metrics');
    console.log(`Current FPS: ${m.fps}`);
    console.log(`Average FPS: ${m.avgFps}`);
    console.log(`Min FPS: ${m.minFps}`);
    console.log(`Max FPS: ${m.maxFps}`);
    console.log(`Total Frames: ${m.totalFrames}`);
    console.log(`Low FPS Frames: ${m.lowFpsFrames} (${m.lowFpsPercent}%)`);
    console.groupEnd();
  }
}

/**
 * Create an FPS monitor with optional on-screen display
 * @param {Object} [options] - Configuration options
 * @param {number} [options.sampleSize=60] - Number of frames to average
 * @param {number} [options.updateInterval=500] - UI update interval in ms
 * @param {number} [options.lowFpsThreshold=30] - Warning threshold for low FPS
 * @param {boolean} [options.showWarnings=false] - Show console warnings for low FPS
 * @param {HTMLElement} [options.displayElement] - Optional DOM element to display FPS
 * @param {string} [options.displayPosition='top-right'] - Position for display ('top-left', 'top-right', 'bottom-left', 'bottom-right')
 * @returns {{tick: Function, getMetrics: Function, reset: Function, logMetrics: Function, show: Function, hide: Function}}
 */
export function createFPSMonitor(options = {}) {
  const monitor = new FPSMonitor(options);
  
  let displayEl = options.displayElement || null;
  let autoCreatedDisplay = false;
  
  /**
   * Create and attach on-screen FPS display
   */
  function show() {
    if (!displayEl) {
      // Create display element
      displayEl = document.createElement('div');
      displayEl.id = 'fps-monitor';
      displayEl.style.cssText = `
        position: fixed;
        z-index: 9999;
        background: rgba(0, 0, 0, 0.7);
        color: #0f0;
        font-family: 'Courier New', monospace;
        font-size: 12px;
        padding: 8px 12px;
        border-radius: 4px;
        pointer-events: none;
        user-select: none;
        line-height: 1.4;
      `;
      
      // Position
      const pos = options.displayPosition || 'top-right';
      switch (pos) {
        case 'top-left':
          displayEl.style.top = '10px';
          displayEl.style.left = '10px';
          break;
        case 'top-right':
          displayEl.style.top = '10px';
          displayEl.style.right = '10px';
          break;
        case 'bottom-left':
          displayEl.style.bottom = '10px';
          displayEl.style.left = '10px';
          break;
        case 'bottom-right':
          displayEl.style.bottom = '10px';
          displayEl.style.right = '10px';
          break;
      }
      
      document.body.appendChild(displayEl);
      autoCreatedDisplay = true;
    }
    
    if (displayEl) {
      displayEl.style.display = 'block';
    }
  }
  
  /**
   * Hide on-screen FPS display
   */
  function hide() {
    if (displayEl) {
      displayEl.style.display = 'none';
    }
  }
  
  /**
   * Remove on-screen FPS display
   */
  function remove() {
    if (displayEl && autoCreatedDisplay) {
      displayEl.remove();
      displayEl = null;
      autoCreatedDisplay = false;
    }
  }
  
  /**
   * Update display element with current metrics
   * @private
   */
  function updateDisplay() {
    if (!displayEl || displayEl.style.display === 'none') return;
    
    const m = monitor.getMetrics();
    const color = m.fps < 30 ? '#f00' : m.fps < 50 ? '#ff0' : '#0f0';
    
    displayEl.style.color = color;
    displayEl.innerHTML = `
      <div><strong>FPS:</strong> ${m.fps}</div>
      <div><strong>Avg:</strong> ${m.avgFps}</div>
      <div><strong>Min:</strong> ${m.minFps}</div>
      <div><strong>Max:</strong> ${m.maxFps}</div>
    `.trim().replace(/\n\s+/g, '\n');
  }
  
  // Override tick to update display
  const originalTick = monitor.tick.bind(monitor);
  monitor.tick = (nowMs) => {
    originalTick(nowMs);
    updateDisplay();
  };
  
  return {
    /**
     * Record a frame (call every frame in requestAnimationFrame)
     * @param {number} [nowMs] - Current timestamp
     */
    tick: (nowMs) => monitor.tick(nowMs),
    
    /**
     * Get current performance metrics
     * @returns {Object}
     */
    getMetrics: () => monitor.getMetrics(),
    
    /**
     * Reset all metrics
     */
    reset: () => monitor.reset(),
    
    /**
     * Log metrics to console
     */
    logMetrics: () => monitor.logMetrics(),
    
    /**
     * Show on-screen display
     */
    show,
    
    /**
     * Hide on-screen display
     */
    hide,
    
    /**
     * Remove on-screen display
     */
    remove,
    
    /**
     * Get formatted string for display
     * @returns {string}
     */
    getDisplayString: () => monitor.getDisplayString(),
  };
}
