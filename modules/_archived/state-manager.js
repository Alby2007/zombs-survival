/**
 * Simple State Management System for game state
 * Provides centralized state management with change notifications
 */

export class GameState {
  constructor(initialState = {}) {
    this.state = { ...initialState };
    this.listeners = new Map();
    this.history = [];
    this.maxHistorySize = 50;
    this.enabled = true;
  }

  /**
   * Get current state value
   * @param {string} key - State key
   * @param {*} defaultValue - Default value if key doesn't exist
   * @returns {*} State value
   */
  get(key, defaultValue = undefined) {
    return this.state[key] ?? defaultValue;
  }

  /**
   * Set state value and notify listeners
   * @param {string} key - State key
   * @param {*} value - New value
   * @param {boolean} recordHistory - Whether to record in history
   */
  set(key, value, recordHistory = false) {
    if (!this.enabled) return;

    const oldValue = this.state[key];
    if (oldValue === value) return; // No change

    this.state[key] = value;

    // Record in history if requested
    if (recordHistory) {
      this.history.push({ key, oldValue, newValue: value, timestamp: Date.now() });
      if (this.history.length > this.maxHistorySize) {
        this.history.shift();
      }
    }

    // Notify listeners
    this.notifyListeners(key, value, oldValue);
  }

  /**
   * Update multiple state values at once
   * @param {Object} updates - Object with key-value pairs to update
   * @param {boolean} recordHistory - Whether to record in history
   */
  update(updates, recordHistory = false) {
    if (!this.enabled) return;

    const changes = {};
    for (const [key, value] of Object.entries(updates)) {
      const oldValue = this.state[key];
      if (oldValue !== value) {
        this.state[key] = value;
        changes[key] = { oldValue, newValue: value };
      }
    }

    // Record in history if any changes
    if (recordHistory && Object.keys(changes).length > 0) {
      this.history.push({
        changes,
        timestamp: Date.now()
      });
      if (this.history.length > this.maxHistorySize) {
        this.history.shift();
      }
    }

    // Notify listeners for each change
    for (const [key, { newValue, oldValue }] of Object.entries(changes)) {
      this.notifyListeners(key, newValue, oldValue);
    }
  }

  /**
   * Subscribe to state changes
   * @param {string} key - State key to listen for
   * @param {Function} callback - Callback function (newValue, oldValue)
   * @returns {Function} Unsubscribe function
   */
  subscribe(key, callback) {
    if (!this.listeners.has(key)) {
      this.listeners.set(key, new Set());
    }

    this.listeners.get(key).add(callback);

    // Return unsubscribe function
    return () => {
      const callbacks = this.listeners.get(key);
      if (callbacks) {
        callbacks.delete(callback);
        if (callbacks.size === 0) {
          this.listeners.delete(key);
        }
      }
    };
  }

  /**
   * Subscribe to all state changes
   * @param {Function} callback - Callback function (key, newValue, oldValue)
   * @returns {Function} Unsubscribe function
   */
  subscribeAll(callback) {
    if (!this.listeners.has('*')) {
      this.listeners.set('*', new Set());
    }

    this.listeners.get('*').add(callback);

    return () => {
      const callbacks = this.listeners.get('*');
      if (callbacks) {
        callbacks.delete(callback);
        if (callbacks.size === 0) {
          this.listeners.delete('*');
        }
      }
    };
  }

  /**
   * Notify listeners of state change
   * @param {string} key - Changed key
   * @param {*} newValue - New value
   * @param {*} oldValue - Old value
   */
  notifyListeners(key, newValue, oldValue) {
    // Notify key-specific listeners
    const keyListeners = this.listeners.get(key);
    if (keyListeners) {
      for (const callback of keyListeners) {
        try {
          callback(newValue, oldValue);
        } catch (error) {
          console.error(`[GameState] Error in listener for ${key}:`, error);
        }
      }
    }

    // Notify wildcard listeners
    const allListeners = this.listeners.get('*');
    if (allListeners) {
      for (const callback of allListeners) {
        try {
          callback(key, newValue, oldValue);
        } catch (error) {
          console.error(`[GameState] Error in wildcard listener:`, error);
        }
      }
    }
  }

  /**
   * Get current state snapshot
   * @returns {Object} State snapshot
   */
  snapshot() {
    return { ...this.state };
  }

  /**
   * Load state from snapshot
   * @param {Object} snapshot - State snapshot
   * @param {boolean} recordHistory - Whether to record in history
   */
  loadSnapshot(snapshot, recordHistory = false) {
    if (!this.enabled) return;

    const oldState = this.snapshot();
    this.state = { ...snapshot };

    if (recordHistory) {
      this.history.push({
        type: 'snapshot',
        oldState,
        newState: this.snapshot(),
        timestamp: Date.now()
      });
      if (this.history.length > this.maxHistorySize) {
        this.history.shift();
      }
    }

    // Notify all listeners of changes
    for (const [key, value] of Object.entries(this.state)) {
      if (oldState[key] !== value) {
        this.notifyListeners(key, value, oldState[key]);
      }
    }
  }

  /**
   * Get state change history
   * @param {number} limit - Maximum number of entries to return
   * @returns {Array} History entries
   */
  getHistory(limit = 10) {
    return this.history.slice(-limit);
  }

  /**
   * Clear state history
   */
  clearHistory() {
    this.history.length = 0;
  }

  /**
   * Reset state to initial values
   * @param {boolean} recordHistory - Whether to record in history
   */
  reset(recordHistory = false) {
    const oldState = this.snapshot();
    this.state = {};
    this.history.length = 0;

    if (recordHistory) {
      this.history.push({
        type: 'reset',
        oldState,
        timestamp: Date.now()
      });
    }

    // Notify listeners that everything was reset
    const allListeners = this.listeners.get('*');
    if (allListeners) {
      for (const callback of allListeners) {
        try {
          callback('__RESET__', null, oldState);
        } catch (error) {
          console.error(`[GameState] Error in reset listener:`, error);
        }
      }
    }
  }

  /**
   * Enable or disable state management
   * @param {boolean} enabled - Whether state management is enabled
   */
  setEnabled(enabled) {
    this.enabled = enabled;
  }

  /**
   * Get state statistics
   * @returns {Object} Statistics
   */
  getStats() {
    return {
      keys: Object.keys(this.state).length,
      historySize: this.history.length,
      listeners: Array.from(this.listeners.entries()).map(([key, callbacks]) => ({
        key,
        listenerCount: callbacks.size
      })),
      enabled: this.enabled
    };
  }
}

/**
 * Global game state instance
 */
export const gameState = new GameState();

/**
 * Create a namespaced state manager for a specific module
 * @param {string} namespace - Namespace prefix for keys
 * @param {Object} initialState - Initial state values
 * @returns {Object} Namespaced state manager
 */
export function createNamespacedState(namespace, initialState = {}) {
  const namespacedState = new GameState(initialState);

  return {
    get: (key, defaultValue) => namespacedState.get(`${namespace}.${key}`, defaultValue),
    set: (key, value, recordHistory) => namespacedState.set(`${namespace}.${key}`, value, recordHistory),
    update: (updates, recordHistory) => {
      const namespacedUpdates = {};
      for (const [key, value] of Object.entries(updates)) {
        namespacedUpdates[`${namespace}.${key}`] = value;
      }
      namespacedState.update(namespacedUpdates, recordHistory);
    },
    subscribe: (key, callback) => namespacedState.subscribe(`${namespace}.${key}`, callback),
    snapshot: () => namespacedState.snapshot(),
    loadSnapshot: (snapshot, recordHistory) => namespacedState.loadSnapshot(snapshot, recordHistory),
    getHistory: (limit) => namespacedState.getHistory(limit),
    reset: (recordHistory) => namespacedState.reset(recordHistory),
    getStats: () => namespacedState.getStats()
  };
}
