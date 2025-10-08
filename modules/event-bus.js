// Event Bus - Centralized event management system
// Decouples systems by using pub/sub pattern instead of direct callbacks

import { DEV as LOGGER_DEV } from './logger-enhanced.js';

/**
 * Event Bus - Pub/Sub pattern for decoupled communication
 */
export class EventBus {
  constructor() {
    this.listeners = new Map(); // eventName -> Set<callback>
    this.eventHistory = []; // Recent events for debugging
    this.maxHistory = 100;
  }

  /**
   * Subscribe to an event
   * @param {string} eventName - Name of the event
   * @param {Function} callback - Function to call when event fires
   * @returns {Function} Unsubscribe function
   */
  on(eventName, callback) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    
    this.listeners.get(eventName).add(callback);
    
    // Return unsubscribe function
    return () => {
      const listeners = this.listeners.get(eventName);
      if (listeners) {
        listeners.delete(callback);
        if (listeners.size === 0) {
          this.listeners.delete(eventName);
        }
      }
    };
  }

  /**
   * Subscribe to an event, but only fire once
   * @param {string} eventName - Name of the event
   * @param {Function} callback - Function to call when event fires
   * @returns {Function} Unsubscribe function
   */
  once(eventName, callback) {
    const wrappedCallback = (...args) => {
      callback(...args);
      unsubscribe();
    };
    
    const unsubscribe = this.on(eventName, wrappedCallback);
    return unsubscribe;
  }

  /**
   * Emit an event to all subscribers
   * @param {string} eventName - Name of the event
   * @param {*} data - Data to pass to listeners
   */
  emit(eventName, data = null) {
    const listeners = this.listeners.get(eventName);
    
    // Track event history for debugging
    if (this.eventHistory.length >= this.maxHistory) {
      this.eventHistory.shift();
    }
    this.eventHistory.push({
      event: eventName,
      data,
      timestamp: performance.now(),
      listenerCount: listeners ? listeners.size : 0,
    });
    
    if (LOGGER_DEV && listeners && listeners.size > 0) {
      console.log(`[EventBus] ${eventName} → ${listeners.size} listener(s)`, data);
    }
    
    if (!listeners || listeners.size === 0) {
      if (LOGGER_DEV) {
        console.warn(`[EventBus] No listeners for event: ${eventName}`);
      }
      return;
    }
    
    // Call all listeners
    for (const callback of listeners) {
      try {
        callback(data);
      } catch (err) {
        console.error(`[EventBus] Error in listener for ${eventName}:`, err);
      }
    }
  }

  /**
   * Remove all listeners for an event
   * @param {string} eventName - Name of the event
   */
  off(eventName) {
    this.listeners.delete(eventName);
  }

  /**
   * Remove all listeners for all events
   */
  clear() {
    this.listeners.clear();
    this.eventHistory.length = 0;
  }

  /**
   * Get list of all registered events
   * @returns {string[]} Array of event names
   */
  getEvents() {
    return Array.from(this.listeners.keys());
  }

  /**
   * Get number of listeners for an event
   * @param {string} eventName - Name of the event
   * @returns {number} Number of listeners
   */
  getListenerCount(eventName) {
    const listeners = this.listeners.get(eventName);
    return listeners ? listeners.size : 0;
  }

  /**
   * Get recent event history (for debugging)
   * @param {number} count - Number of recent events to return
   * @returns {Array} Recent events
   */
  getHistory(count = 10) {
    return this.eventHistory.slice(-count);
  }

  /**
   * Enable debug mode (logs all events)
   */
  enableDebug() {
    this._debugMode = true;
  }

  /**
   * Disable debug mode
   */
  disableDebug() {
    this._debugMode = false;
  }
}

// Create singleton instance
const eventBus = new EventBus();

// Export singleton and class
export default eventBus;

// Standard game events (for documentation)
export const GameEvents = {
  // Player events
  PLAYER_DAMAGE: 'player:damage',
  PLAYER_DEATH: 'player:death',
  PLAYER_RESPAWN: 'player:respawn',
  PLAYER_HEAL: 'player:heal',
  
  // Zombie events
  ZOMBIE_SPAWN: 'zombie:spawn',
  ZOMBIE_DAMAGE: 'zombie:damage',
  ZOMBIE_DEATH: 'zombie:death',
  ZOMBIE_ATTACK_PLAYER: 'zombie:attack:player',
  ZOMBIE_ATTACK_BUILDING: 'zombie:attack:building',
  
  // Building events
  BUILDING_PLACE: 'building:place',
  BUILDING_DAMAGE: 'building:damage',
  BUILDING_DESTROY: 'building:destroy',
  BUILDING_UPGRADE: 'building:upgrade',
  BUILDING_SELL: 'building:sell',
  
  // Wave events
  WAVE_START: 'wave:start',
  WAVE_COMPLETE: 'wave:complete',
  WAVE_SPAWN: 'wave:spawn',
  
  // Day/Night events
  DAY_START: 'day:start',
  NIGHT_START: 'night:start',
  CYCLE_CHANGE: 'cycle:change',
  
  // Resource events
  RESOURCE_GAIN: 'resource:gain',
  RESOURCE_SPEND: 'resource:spend',
  RESOURCE_CHANGE: 'resource:change',
  
  // Game state events
  GAME_START: 'game:start',
  GAME_OVER: 'game:over',
  GAME_PAUSE: 'game:pause',
  GAME_RESUME: 'game:resume',
  
  // UI events
  UI_BUILD_MODE_ENTER: 'ui:buildmode:enter',
  UI_BUILD_MODE_EXIT: 'ui:buildmode:exit',
  UI_MENU_OPEN: 'ui:menu:open',
  UI_MENU_CLOSE: 'ui:menu:close',
  
  // System events
  LOG_ERROR: 'system:log:error',
  PERFORMANCE_WARNING: 'system:performance:warning',
  PERFORMANCE_MONITORING_START: 'system:performance:start',
  PERFORMANCE_MONITORING_STOP: 'system:performance:stop',
};
