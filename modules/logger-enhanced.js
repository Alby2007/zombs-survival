/**
 * Enhanced Logger System
 * 
 * Features:
 * - Log levels (TRACE, DEBUG, INFO, WARN, ERROR, FATAL)
 * - Category/module filtering
 * - Log history with circular buffer
 * - Export logs to clipboard/file
 * - Stack trace capture for errors
 * - Performance timing integration
 * - Structured logging with metadata
 * - Zero overhead when disabled
 * - Backward compatible with old logger API
 */

import eventBus, { GameEvents } from './event-bus.js';

// Log levels
export const LogLevel = {
  TRACE: 0,
  DEBUG: 1,
  INFO: 2,
  WARN: 3,
  ERROR: 4,
  FATAL: 5,
  OFF: 999
};

const LogLevelNames = ['TRACE', 'DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL'];

/**
 * Enhanced Logger Class
 */
export class Logger {
  constructor(options = {}) {
    this.options = {
      level: options.level !== undefined ? options.level : LogLevel.DEBUG,
      historySize: options.historySize || 1000,
      enableTimestamps: options.enableTimestamps !== false,
      enableStackTrace: options.enableStackTrace !== false,
      enableColors: options.enableColors !== false,
      categories: options.categories || {}, // category -> level overrides
      ...options
    };

    this.history = [];
    this.categories = new Map(); // category -> count
    this.startTime = performance.now();
    this.enabled = true;

    // Dev mode detection
    this.isDev = this.detectDev();

    console.log('[Logger] Enhanced logger initialized', {
      level: LogLevelNames[this.options.level],
      historySize: this.options.historySize,
      isDev: this.isDev
    });
  }

  /**
   * Detect dev mode
   */
  detectDev() {
    try { if (typeof window !== 'undefined' && window.__DEV__) return true; } catch {}
    try { if (typeof localStorage !== 'undefined' && localStorage.getItem('dev') === '1') return true; } catch {}
    return false;
  }

  /**
   * Check if a log should be output based on level and category
   */
  shouldLog(level, category) {
    if (!this.enabled) return false;
    if (level === LogLevel.OFF) return false;

    // Check category-specific level override
    if (category && this.options.categories[category] !== undefined) {
      return level >= this.options.categories[category];
    }

    // Check global level
    return level >= this.options.level;
  }

  /**
   * Format log entry
   */
  formatEntry(level, category, args, metadata = {}) {
    const timestamp = this.options.enableTimestamps 
      ? new Date().toISOString() 
      : null;

    const elapsed = ((performance.now() - this.startTime) / 1000).toFixed(3);

    const entry = {
      timestamp,
      elapsed: `+${elapsed}s`,
      level: LogLevelNames[level],
      category: category || 'default',
      message: args.map(arg => {
        if (typeof arg === 'object') {
          try {
            return JSON.stringify(arg);
          } catch {
            return String(arg);
          }
        }
        return String(arg);
      }).join(' '),
      metadata,
    };

    // Capture stack trace for errors
    if (level >= LogLevel.ERROR && this.options.enableStackTrace) {
      try {
        const stack = new Error().stack;
        entry.stack = stack ? stack.split('\n').slice(3).join('\n') : null;
      } catch {}
    }

    return entry;
  }

  /**
   * Add entry to history
   */
  addToHistory(entry) {
    this.history.push(entry);

    // Maintain circular buffer
    if (this.history.length > this.options.historySize) {
      this.history.shift();
    }

    // Track category usage
    const count = this.categories.get(entry.category) || 0;
    this.categories.set(entry.category, count + 1);
  }

  /**
   * Output log to console
   */
  outputToConsole(level, entry) {
    const prefix = `[${entry.level}]`;
    const categoryTag = entry.category !== 'default' ? `[${entry.category}]` : '';
    const timeTag = this.options.enableTimestamps ? `[${entry.elapsed}]` : '';
    
    const fullPrefix = [prefix, categoryTag, timeTag].filter(Boolean).join(' ');

    // Choose console method based on level
    const consoleMethod = {
      [LogLevel.TRACE]: 'log',
      [LogLevel.DEBUG]: 'log',
      [LogLevel.INFO]: 'info',
      [LogLevel.WARN]: 'warn',
      [LogLevel.ERROR]: 'error',
      [LogLevel.FATAL]: 'error',
    }[level] || 'log';

    try {
      console[consoleMethod](fullPrefix, entry.message, entry.metadata);
      
      // Output stack trace for errors
      if (entry.stack && level >= LogLevel.ERROR) {
        console.error('Stack trace:', entry.stack);
      }
    } catch (err) {
      // Fallback if console method fails
      console.log(fullPrefix, entry.message);
    }
  }

  /**
   * Core logging method
   */
  log(level, category, args, metadata = {}) {
    if (!this.shouldLog(level, category)) return;

    const entry = this.formatEntry(level, category, args, metadata);
    this.addToHistory(entry);
    this.outputToConsole(level, entry);

    // Emit event for critical logs
    if (level >= LogLevel.ERROR && eventBus) {
      eventBus.emit(GameEvents.LOG_ERROR, {
        level: entry.level,
        category: entry.category,
        message: entry.message,
        timestamp: entry.timestamp
      });
    }
  }

  /**
   * Convenience methods
   */
  trace(category, ...args) {
    this.log(LogLevel.TRACE, category, args);
  }

  debug(category, ...args) {
    this.log(LogLevel.DEBUG, category, args);
  }

  info(category, ...args) {
    this.log(LogLevel.INFO, category, args);
  }

  warn(category, ...args) {
    this.log(LogLevel.WARN, category, args);
  }

  error(category, ...args) {
    this.log(LogLevel.ERROR, category, args);
  }

  fatal(category, ...args) {
    this.log(LogLevel.FATAL, category, args);
  }

  /**
   * Timed operation logging
   */
  time(label, category = 'timing') {
    const startTime = performance.now();
    return () => {
      const duration = performance.now() - startTime;
      this.debug(category, `${label} took ${duration.toFixed(2)}ms`);
      return duration;
    };
  }

  /**
   * Group logging
   */
  group(label, category = 'default') {
    if (!this.shouldLog(LogLevel.DEBUG, category)) return;
    console.group(`[${category}] ${label}`);
  }

  groupEnd() {
    console.groupEnd();
  }

  /**
   * Set log level
   */
  setLevel(level) {
    this.options.level = level;
    console.log('[Logger] Level changed to', LogLevelNames[level]);
  }

  /**
   * Set category level override
   */
  setCategoryLevel(category, level) {
    this.options.categories[category] = level;
    console.log(`[Logger] Category '${category}' level set to`, LogLevelNames[level]);
  }

  /**
   * Enable/disable logger
   */
  setEnabled(enabled) {
    this.enabled = enabled;
    console.log('[Logger]', enabled ? 'Enabled' : 'Disabled');
  }

  /**
   * Get log history
   */
  getHistory(options = {}) {
    const {
      level = null,
      category = null,
      limit = 100,
      search = null
    } = options;

    let filtered = this.history;

    // Filter by level
    if (level !== null) {
      filtered = filtered.filter(entry => 
        LogLevelNames.indexOf(entry.level) >= level
      );
    }

    // Filter by category
    if (category) {
      filtered = filtered.filter(entry => entry.category === category);
    }

    // Search in message
    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(entry => 
        entry.message.toLowerCase().includes(searchLower)
      );
    }

    // Limit results
    return filtered.slice(-limit);
  }

  /**
   * Get statistics
   */
  getStats() {
    const levelCounts = {};
    for (const level of LogLevelNames) {
      levelCounts[level] = 0;
    }

    for (const entry of this.history) {
      levelCounts[entry.level]++;
    }

    const categoryCounts = Object.fromEntries(this.categories);

    return {
      totalLogs: this.history.length,
      historySize: this.options.historySize,
      levelCounts,
      categoryCounts,
      categories: Array.from(this.categories.keys()),
      uptime: ((performance.now() - this.startTime) / 1000).toFixed(2) + 's'
    };
  }

  /**
   * Print statistics
   */
  printStats() {
    const stats = this.getStats();
    
    console.log('\n╔═══════════════════════════════════════════════════════════╗');
    console.log('║              LOGGER STATISTICS                            ║');
    console.log('╚═══════════════════════════════════════════════════════════╝');
    console.log(`Total Logs: ${stats.totalLogs} / ${stats.historySize}`);
    console.log(`Uptime: ${stats.uptime}\n`);

    console.log('┌─ Log Levels ────────────────────────────────────────────┐');
    for (const [level, count] of Object.entries(stats.levelCounts)) {
      if (count > 0) {
        console.log(`│ ${level.padEnd(8)}: ${count}`);
      }
    }
    console.log('└─────────────────────────────────────────────────────────┘\n');

    console.log('┌─ Top Categories ────────────────────────────────────────┐');
    const sortedCategories = Object.entries(stats.categoryCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
    for (const [category, count] of sortedCategories) {
      console.log(`│ ${category.padEnd(20)}: ${count}`);
    }
    console.log('└─────────────────────────────────────────────────────────┘\n');
  }

  /**
   * Export logs as JSON
   */
  exportJSON(options = {}) {
    const history = this.getHistory(options);
    return JSON.stringify({
      exported: new Date().toISOString(),
      stats: this.getStats(),
      logs: history
    }, null, 2);
  }

  /**
   * Export logs to clipboard
   */
  async exportToClipboard(options = {}) {
    try {
      const json = this.exportJSON(options);
      await navigator.clipboard.writeText(json);
      console.log('[Logger] Logs exported to clipboard');
      return true;
    } catch (err) {
      console.error('[Logger] Failed to export to clipboard:', err);
      return false;
    }
  }

  /**
   * Download logs as file
   */
  downloadLogs(filename = null, options = {}) {
    const json = this.exportJSON(options);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || `logs-${Date.now()}.json`;
    a.click();
    
    URL.revokeObjectURL(url);
    console.log('[Logger] Logs downloaded as', a.download);
  }

  /**
   * Clear history
   */
  clearHistory() {
    const count = this.history.length;
    this.history = [];
    this.categories.clear();
    console.log(`[Logger] Cleared ${count} log entries`);
  }
}

// ============================================================================
// Backward Compatibility Layer
// ============================================================================

// Create singleton instance
const logger = new Logger({
  level: LogLevel.DEBUG,
  historySize: 1000
});

// Export singleton
export default logger;

// Backward compatible exports (match old logger.js API)
export const DEV = logger.isDev;

export function debug(...args) {
  if (DEV) logger.debug('default', ...args);
}

export function info(...args) {
  if (DEV) logger.info('default', ...args);
}

export function warn(...args) {
  if (DEV) logger.warn('default', ...args);
}

export function error(...args) {
  logger.error('default', ...args); // Always log errors
}

// Guard utilities (preserved from old logger)
export function safeCall(fn, label = 'safeCall') {
  try {
    return fn();
  } catch (e) {
    warn(label, e);
    return undefined;
  }
}

export function guardCall(obj, method, ...args) {
  if (!obj) return undefined;
  const fn = obj[method];
  if (typeof fn !== 'function') return undefined;
  return safeCall(() => fn.apply(obj, args), `guardCall:${method}`);
}

export function guard(conditionOrFn, fnOrLabel, maybeLabel) {
  if (typeof conditionOrFn === 'function') {
    const fn = conditionOrFn;
    const label = typeof fnOrLabel === 'string' ? fnOrLabel : 'guard';
    return safeCall(fn, label);
  }
  const condition = !!conditionOrFn;
  if (!condition) return undefined;
  const fn = typeof fnOrLabel === 'function' ? fnOrLabel : () => {};
  const label = typeof maybeLabel === 'string' ? maybeLabel : 'guard';
  return safeCall(fn, label);
}

// ============================================================================
// Factory Function
// ============================================================================

/**
 * Create a categorized logger
 * @param {string} category - Category name
 * @param {object} options - Logger options
 * @returns {object} Logger interface
 */
export function createLogger(category, options = {}) {
  return {
    trace: (...args) => logger.trace(category, ...args),
    debug: (...args) => logger.debug(category, ...args),
    info: (...args) => logger.info(category, ...args),
    warn: (...args) => logger.warn(category, ...args),
    error: (...args) => logger.error(category, ...args),
    fatal: (...args) => logger.fatal(category, ...args),
    time: (label) => logger.time(label, category),
    group: (label) => logger.group(label, category),
    groupEnd: () => logger.groupEnd(),
  };
}
