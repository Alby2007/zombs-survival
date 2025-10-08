/**
 * Enhanced Game State Management System
 * 
 * Features:
 * - Centralized state management for all game variables
 * - EventBus integration for state changes
 * - Type-safe state accessors
 * - State validation and constraints
 * - Save/load integration
 * - Change history tracking
 * - Performance optimized (minimal overhead)
 */

import eventBus, { GameEvents } from './event-bus.js';
import logger, { createLogger } from './logger-enhanced.js';

const stateLogger = createLogger('GameState');

/**
 * Game State Manager
 * Manages all game state with validation, events, and persistence
 */
export class GameStateManager {
  constructor(options = {}) {
    this.options = {
      enableHistory: options.enableHistory !== false,
      historySize: options.historySize || 50,
      enableValidation: options.enableValidation !== false,
      enableEvents: options.enableEvents !== false,
      ...options
    };

    // Core state
    this.state = {
      // Game flow
      gameStarted: false,
      mode: 'combat', // 'combat' | 'build'
      timePaused: false,
      currentSaveName: '',
      
      // Player
      playerWorldX: 0,
      playerWorldY: 0,
      playerHealth: 750,
      playerMaxHealth: 750,
      playerLastDamageTime: 0,
      selectedInvIndex: 0,
      
      // Resources
      wood: 0,
      stone: 0,
      gold: 0,
      tokens: 0,
      
      // Wave/Day
      waveLevel: 0,
      dayNumber: 1,
      
      // Buildings
      stashPlaced: false,
      
      // World
      worldX: 0,
      worldY: 0,
      tileSize: 40,
      placementGridSize: 64,
      
      // Time
      savedTodElapsedMs: null,
      timebarT0: null,
      t0: null,
    };

    // State validators (optional constraints)
    this.validators = {
      playerHealth: (value) => Math.max(0, Math.min(value, this.state.playerMaxHealth)),
      wood: (value) => Math.max(0, Math.min(value, 250000)),
      stone: (value) => Math.max(0, Math.min(value, 250000)),
      gold: (value) => Math.max(0, Math.min(value, 250000)),
      tokens: (value) => Math.max(0, Math.min(value, 250000)),
      waveLevel: (value) => Math.max(0, value),
      dayNumber: (value) => Math.max(1, value),
      mode: (value) => ['combat', 'build'].includes(value) ? value : 'combat',
    };

    // Change listeners
    this.listeners = new Map();
    
    // Change history
    this.history = [];
    
    stateLogger.debug('GameStateManager initialized');
  }

  /**
   * Get state value
   * @param {string} key - State key
   * @param {*} defaultValue - Default if not found
   * @returns {*} State value
   */
  get(key, defaultValue = undefined) {
    return this.state[key] ?? defaultValue;
  }

  /**
   * Set state value with validation and events
   * @param {string} key - State key
   * @param {*} value - New value
   * @param {object} options - Options
   * @returns {boolean} True if value changed
   */
  set(key, value, options = {}) {
    const {
      validate = this.options.enableValidation,
      emitEvent = this.options.enableEvents,
      recordHistory = this.options.enableHistory,
      silent = false
    } = options;

    const oldValue = this.state[key];

    // Apply validator if exists
    let newValue = value;
    if (validate && this.validators[key]) {
      newValue = this.validators[key](value);
    }

    // Check if value actually changed
    if (oldValue === newValue) {
      return false;
    }

    // Update state
    this.state[key] = newValue;

    // Record in history
    if (recordHistory) {
      this.addToHistory({ key, oldValue, newValue, timestamp: performance.now() });
    }

    // Emit event
    if (emitEvent && eventBus) {
      this.emitStateChange(key, newValue, oldValue);
    }

    // Notify listeners
    if (!silent) {
      this.notifyListeners(key, newValue, oldValue);
    }

    return true;
  }

  /**
   * Update multiple state values at once
   * @param {object} updates - Key-value pairs to update
   * @param {object} options - Options
   * @returns {string[]} Array of changed keys
   */
  update(updates, options = {}) {
    const changed = [];

    for (const [key, value] of Object.entries(updates)) {
      if (this.set(key, value, { ...options, silent: true })) {
        changed.push(key);
      }
    }

    // Batch notify listeners
    if (!options.silent) {
      for (const key of changed) {
        this.notifyListeners(key, this.state[key], updates[key]);
      }
    }

    return changed;
  }

  /**
   * Increment a numeric state value
   * @param {string} key - State key
   * @param {number} amount - Amount to add
   * @param {object} options - Options
   * @returns {number} New value
   */
  increment(key, amount, options = {}) {
    const current = this.get(key, 0);
    const newValue = current + amount;
    this.set(key, newValue, options);
    return this.get(key);
  }

  /**
   * Decrement a numeric state value
   * @param {string} key - State key
   * @param {number} amount - Amount to subtract
   * @param {object} options - Options
   * @returns {number} New value
   */
  decrement(key, amount, options = {}) {
    return this.increment(key, -amount, options);
  }

  /**
   * Subscribe to state changes
   * @param {string} key - State key to watch
   * @param {function} callback - Callback (newValue, oldValue)
   * @returns {function} Unsubscribe function
   */
  subscribe(key, callback) {
    if (!this.listeners.has(key)) {
      this.listeners.set(key, new Set());
    }

    this.listeners.get(key).add(callback);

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
   * @param {function} callback - Callback (key, newValue, oldValue)
   * @returns {function} Unsubscribe function
   */
  subscribeAll(callback) {
    return this.subscribe('*', callback);
  }

  /**
   * Notify listeners of state change
   */
  notifyListeners(key, newValue, oldValue) {
    // Key-specific listeners
    const keyListeners = this.listeners.get(key);
    if (keyListeners) {
      for (const callback of keyListeners) {
        try {
          callback(newValue, oldValue);
        } catch (error) {
          stateLogger.error('Error in state listener:', error);
        }
      }
    }

    // Wildcard listeners
    const allListeners = this.listeners.get('*');
    if (allListeners) {
      for (const callback of allListeners) {
        try {
          callback(key, newValue, oldValue);
        } catch (error) {
          stateLogger.error('Error in wildcard listener:', error);
        }
      }
    }
  }

  /**
   * Emit state change event to EventBus
   */
  emitStateChange(key, newValue, oldValue) {
    // Map state keys to specific events
    const eventMap = {
      playerHealth: GameEvents.PLAYER_HEAL,
      waveLevel: GameEvents.WAVE_START,
      mode: key === 'mode' && newValue === 'build' ? GameEvents.UI_BUILD_MODE_ENTER : GameEvents.UI_BUILD_MODE_EXIT,
    };

    const event = eventMap[key];
    if (event) {
      eventBus.emit(event, { key, newValue, oldValue });
    }
  }

  /**
   * Add entry to history
   */
  addToHistory(entry) {
    this.history.push(entry);
    if (this.history.length > this.options.historySize) {
      this.history.shift();
    }
  }

  /**
   * Get state snapshot for saving
   * @returns {object} State snapshot
   */
  snapshot() {
    return { ...this.state };
  }

  /**
   * Load state from snapshot
   * @param {object} snapshot - State snapshot
   * @param {object} options - Options
   */
  loadSnapshot(snapshot, options = {}) {
    const oldState = this.snapshot();

    // Update state
    for (const [key, value] of Object.entries(snapshot)) {
      if (this.state.hasOwnProperty(key)) {
        this.state[key] = value;
      }
    }

    // Record in history
    if (options.recordHistory) {
      this.addToHistory({
        type: 'snapshot',
        oldState,
        newState: this.snapshot(),
        timestamp: performance.now()
      });
    }

    // Notify listeners of all changes
    if (!options.silent) {
      for (const [key, value] of Object.entries(this.state)) {
        if (oldState[key] !== value) {
          this.notifyListeners(key, value, oldState[key]);
        }
      }
    }

    stateLogger.info('State loaded from snapshot');
  }

  /**
   * Reset state to defaults
   * @param {object} options - Options
   */
  reset(options = {}) {
    const oldState = this.snapshot();

    // Reset to initial values
    this.state = {
      gameStarted: false,
      mode: 'combat',
      timePaused: false,
      currentSaveName: '',
      playerWorldX: 0,
      playerWorldY: 0,
      playerHealth: 750,
      playerMaxHealth: 750,
      playerLastDamageTime: 0,
      selectedInvIndex: 0,
      wood: 0,
      stone: 0,
      gold: 0,
      tokens: 0,
      waveLevel: 0,
      dayNumber: 1,
      stashPlaced: false,
      worldX: 0,
      worldY: 0,
      tileSize: 40,
      placementGridSize: 64,
      savedTodElapsedMs: null,
      timebarT0: null,
      t0: null,
    };

    if (options.recordHistory) {
      this.addToHistory({
        type: 'reset',
        oldState,
        timestamp: performance.now()
      });
    }

    // Notify wildcard listeners
    const allListeners = this.listeners.get('*');
    if (allListeners) {
      for (const callback of allListeners) {
        try {
          callback('__RESET__', null, oldState);
        } catch (error) {
          stateLogger.error('Error in reset listener:', error);
        }
      }
    }

    stateLogger.info('State reset to defaults');
  }

  /**
   * Get change history
   * @param {number} limit - Max entries to return
   * @returns {array} History entries
   */
  getHistory(limit = 10) {
    return this.history.slice(-limit);
  }

  /**
   * Clear history
   */
  clearHistory() {
    this.history.length = 0;
  }

  /**
   * Get statistics
   * @returns {object} Stats
   */
  getStats() {
    return {
      keys: Object.keys(this.state).length,
      historySize: this.history.length,
      listeners: Array.from(this.listeners.entries()).map(([key, callbacks]) => ({
        key,
        count: callbacks.size
      })),
      options: this.options
    };
  }

  /**
   * Print state to console
   */
  printState() {
    console.log('\n╔═══════════════════════════════════════════════════════════╗');
    console.log('║              GAME STATE                                   ║');
    console.log('╚═══════════════════════════════════════════════════════════╝');
    
    console.log('\n┌─ Game Flow ─────────────────────────────────────────────┐');
    console.log(`│ Started:     ${this.state.gameStarted}`);
    console.log(`│ Mode:        ${this.state.mode}`);
    console.log(`│ Paused:      ${this.state.timePaused}`);
    console.log(`│ Save:        ${this.state.currentSaveName || '(none)'}`);
    console.log('└─────────────────────────────────────────────────────────┘\n');

    console.log('┌─ Player ────────────────────────────────────────────────┐');
    console.log(`│ Position:    (${this.state.playerWorldX}, ${this.state.playerWorldY})`);
    console.log(`│ Health:      ${this.state.playerHealth} / ${this.state.playerMaxHealth}`);
    console.log(`│ Inventory:   Slot ${this.state.selectedInvIndex}`);
    console.log('└─────────────────────────────────────────────────────────┘\n');

    console.log('┌─ Resources ─────────────────────────────────────────────┐');
    console.log(`│ Wood:        ${this.state.wood}`);
    console.log(`│ Stone:       ${this.state.stone}`);
    console.log(`│ Gold:        ${this.state.gold}`);
    console.log(`│ Tokens:      ${this.state.tokens}`);
    console.log('└─────────────────────────────────────────────────────────┘\n');

    console.log('┌─ Progress ──────────────────────────────────────────────┐');
    console.log(`│ Wave:        ${this.state.waveLevel}`);
    console.log(`│ Day:         ${this.state.dayNumber}`);
    console.log(`│ Stash:       ${this.state.stashPlaced ? 'Placed' : 'Not placed'}`);
    console.log('└─────────────────────────────────────────────────────────┘\n');
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Create a GameStateManager instance
 * @param {object} options - Configuration options
 * @returns {GameStateManager}
 */
export function createGameState(options = {}) {
  return new GameStateManager(options);
}

// Create singleton instance
export const gameState = new GameStateManager();
export default gameState;
