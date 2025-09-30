// Event listener management system
// Provides automatic cleanup and tracking of event listeners

/**
 * EventManager - Centralized event listener registration and cleanup
 * Prevents memory leaks by tracking all registered listeners
 */
export class EventManager {
  constructor() {
    /** @type {Array<{target: EventTarget, type: string, handler: Function, options: any}>} */
    this.listeners = [];
  }

  /**
   * Register an event listener with automatic tracking
   * @param {EventTarget} target - DOM element or window
   * @param {string} type - Event type (e.g., 'click', 'keydown')
   * @param {Function} handler - Event handler function
   * @param {Object|boolean} [options] - Event options (capture, passive, once, etc.)
   * @returns {Function} Cleanup function to remove just this listener
   */
  on(target, type, handler, options = false) {
    if (!target || !type || !handler) {
      console.warn('[EventManager] Invalid parameters:', { target, type, handler });
      return () => {};
    }

    // Add listener to target
    target.addEventListener(type, handler, options);

    // Track for cleanup
    const entry = { target, type, handler, options };
    this.listeners.push(entry);

    // Return individual cleanup function
    return () => {
      this.off(target, type, handler);
    };
  }

  /**
   * Remove a specific event listener
   * @param {EventTarget} target - DOM element or window
   * @param {string} type - Event type
   * @param {Function} handler - Event handler function
   */
  off(target, type, handler) {
    const index = this.listeners.findIndex(
      (entry) => entry.target === target && entry.type === type && entry.handler === handler
    );

    if (index !== -1) {
      const entry = this.listeners[index];
      entry.target.removeEventListener(entry.type, entry.handler, entry.options);
      this.listeners.splice(index, 1);
    }
  }

  /**
   * Remove all event listeners registered through this manager
   */
  removeAll() {
    for (const entry of this.listeners) {
      entry.target.removeEventListener(entry.type, entry.handler, entry.options);
    }
    this.listeners.length = 0;
  }

  /**
   * Get count of registered listeners
   * @returns {number}
   */
  count() {
    return this.listeners.length;
  }

  /**
   * Get summary of registered listeners by event type
   * @returns {Object} Object with event types as keys and counts as values
   */
  getSummary() {
    const summary = {};
    for (const entry of this.listeners) {
      const key = `${entry.type}`;
      summary[key] = (summary[key] || 0) + 1;
    }
    return summary;
  }

  /**
   * Log all registered listeners to console (for debugging)
   */
  debugLog() {
    console.group('[EventManager] Registered Listeners');
    console.log(`Total: ${this.listeners.length}`);
    console.table(
      this.listeners.map((entry, i) => ({
        index: i,
        target: entry.target.constructor.name,
        type: entry.type,
        options: JSON.stringify(entry.options),
      }))
    );
    console.log('Summary:', this.getSummary());
    console.groupEnd();
  }
}

/**
 * Create a scoped event manager that auto-cleans on module shutdown
 * Useful for modules that need to register events and clean them up
 * 
 * @param {string} [moduleName] - Optional module name for debugging
 * @returns {{on: Function, off: Function, removeAll: Function, count: Function, debugLog: Function}}
 */
export function createEventManager(moduleName = 'Anonymous') {
  const manager = new EventManager();
  
  // Log creation in dev mode
  if (typeof window !== 'undefined' && window.__DEV__) {
    console.log(`[EventManager] Created for module: ${moduleName}`);
  }

  return {
    /**
     * Register an event listener
     * @param {EventTarget} target - DOM element or window
     * @param {string} type - Event type (e.g., 'click', 'keydown')
     * @param {Function} handler - Event handler function
     * @param {Object|boolean} [options] - Event options
     * @returns {Function} Cleanup function
     */
    on: (target, type, handler, options) => manager.on(target, type, handler, options),

    /**
     * Remove a specific event listener
     * @param {EventTarget} target - DOM element or window
     * @param {string} type - Event type
     * @param {Function} handler - Event handler function
     */
    off: (target, type, handler) => manager.off(target, type, handler),

    /**
     * Remove all event listeners for this manager
     */
    removeAll: () => manager.removeAll(),

    /**
     * Get count of registered listeners
     * @returns {number}
     */
    count: () => manager.count(),

    /**
     * Log all registered listeners (debugging)
     */
    debugLog: () => {
      console.group(`[EventManager:${moduleName}]`);
      manager.debugLog();
      console.groupEnd();
    },
  };
}

/**
 * Global event manager singleton
 * Use this for app-level events that should persist
 */
export const globalEvents = createEventManager('Global');
