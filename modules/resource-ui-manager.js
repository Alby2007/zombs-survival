/**
 * Resource UI Manager - Event-driven resource display with animations
 * 
 * Features:
 * - Change detection (only update when values change)
 * - Cached formatting (avoid repeated toLocaleString calls)
 * - Visual feedback (flash green on gain, red on loss)
 * - Event-driven updates (subscribe to resource events)
 * - Floating notifications for large changes
 * 
 * Performance: Reduces DOM updates by ~99% compared to per-frame updates
 */

import { GameEvents } from './event-bus.js';

export class ResourceUIManager {
  constructor(ctx = {}) {
    this.ctx = ctx;
    this.elements = null;
    this.lastValues = {
      wood: null,
      stone: null,
      gold: null,
      tokens: null,
      wave: null,
      days: null
    };
    this.cachedStrings = {};
    this.animationTimers = {};
    this.unsubscribers = [];
    this.enabled = true;
    
    // Notification settings
    this.notificationThreshold = {
      wood: 10,
      stone: 10,
      gold: 50,
      tokens: 1,
      wave: 1,
      days: 1
    };
    
    console.log('[ResourceUI] Manager initialized');
  }

  /**
   * Initialize with DOM elements
   * @param {Object} elements - DOM element references
   */
  init(elements) {
    this.elements = elements;
    
    // Initialize all values to current DOM content
    if (elements.valWood) this.lastValues.wood = this.parseValue(elements.valWood.textContent);
    if (elements.valStone) this.lastValues.stone = this.parseValue(elements.valStone.textContent);
    if (elements.valGold) this.lastValues.gold = this.parseValue(elements.valGold.textContent);
    if (elements.valTokens) this.lastValues.tokens = this.parseValue(elements.valTokens.textContent);
    if (elements.valWave) this.lastValues.wave = this.parseValue(elements.valWave.textContent);
    if (elements.valDays) this.lastValues.days = this.parseValue(elements.valDays.textContent);
    
    console.log('[ResourceUI] Initialized with elements:', Object.keys(elements));
  }

  /**
   * Parse numeric value from string (handles formatted numbers)
   */
  parseValue(str) {
    if (!str) return 0;
    return parseInt(str.replace(/,/g, ''), 10) || 0;
  }

  /**
   * Format number for display
   */
  formatNumber(n) {
    if (this.ctx.formatNumber) {
      return this.ctx.formatNumber(n);
    }
    return Math.max(0, Math.floor(n || 0)).toLocaleString('en-US');
  }

  /**
   * Get cached formatted string (or create if not cached)
   */
  getCachedString(resourceName, value) {
    const key = `${resourceName}_${value}`;
    if (!this.cachedStrings[key]) {
      this.cachedStrings[key] = this.formatNumber(value);
      
      // Limit cache size to prevent memory bloat
      const cacheKeys = Object.keys(this.cachedStrings);
      if (cacheKeys.length > 100) {
        // Remove oldest entries (first 20)
        for (let i = 0; i < 20; i++) {
          delete this.cachedStrings[cacheKeys[i]];
        }
      }
    }
    return this.cachedStrings[key];
  }

  /**
   * Update a single resource with change detection
   * @param {string} resourceName - 'wood', 'stone', 'gold', 'tokens', 'wave', 'days'
   * @param {number} newValue - New numeric value
   * @param {Object} options - Update options
   * @returns {boolean} True if value changed
   */
  updateResource(resourceName, newValue, options = {}) {
    if (!this.enabled || !this.elements) return false;

    const {
      animate = false, // Disabled by default (user preference)
      notify = false,
      force = false
    } = options;

    const elementKey = `val${resourceName.charAt(0).toUpperCase()}${resourceName.slice(1)}`;
    const element = this.elements[elementKey];
    
    if (!element) return false;

    const oldValue = this.lastValues[resourceName];
    const value = Math.max(0, Math.floor(newValue || 0));

    // Check if value actually changed
    if (!force && oldValue === value) {
      return false; // No change, skip update
    }

    const delta = value - (oldValue || 0);

    // Update DOM
    const formattedValue = this.getCachedString(resourceName, value);
    element.textContent = formattedValue;

    // Update cache
    this.lastValues[resourceName] = value;

    // Apply animation
    if (animate && delta !== 0) {
      this.applyFlashAnimation(element, delta > 0 ? 'gain' : 'loss');
    }

    // Show notification for significant changes
    if (notify && Math.abs(delta) >= this.notificationThreshold[resourceName]) {
      this.showNotification(resourceName, delta);
    }

    return true;
  }

  /**
   * Update all resources at once
   * @param {Object} resources - Resource values
   * @param {Object} options - Update options
   * @returns {string[]} Array of resource names that changed
   */
  updateAll(resources, options = {}) {
    const changed = [];

    if (resources.wood !== undefined && this.updateResource('wood', resources.wood, options)) {
      changed.push('wood');
    }
    if (resources.stone !== undefined && this.updateResource('stone', resources.stone, options)) {
      changed.push('stone');
    }
    if (resources.gold !== undefined && this.updateResource('gold', resources.gold, options)) {
      changed.push('gold');
    }
    if (resources.tokens !== undefined && this.updateResource('tokens', resources.tokens, options)) {
      changed.push('tokens');
    }
    if (resources.wave !== undefined && this.updateResource('wave', resources.wave, options)) {
      changed.push('wave');
    }
    if (resources.days !== undefined && this.updateResource('days', resources.days, options)) {
      changed.push('days');
    }

    return changed;
  }

  /**
   * Apply flash animation to element
   */
  applyFlashAnimation(element, type) {
    if (!element) return;

    // Clear existing animation
    element.classList.remove('flash-gain', 'flash-loss');
    
    // Get parent cell for animation
    const cell = element.closest('.res-cell');
    if (!cell) return;

    // Clear existing timer
    if (this.animationTimers[element.id]) {
      clearTimeout(this.animationTimers[element.id]);
    }

    // Add animation class
    const className = type === 'gain' ? 'flash-gain' : 'flash-loss';
    cell.classList.add(className);

    // Remove class after animation
    this.animationTimers[element.id] = setTimeout(() => {
      cell.classList.remove(className);
      delete this.animationTimers[element.id];
    }, 500);
  }

  /**
   * Show floating notification for resource change
   * @param {string} resourceName - Resource that changed
   * @param {number} delta - Amount of change (positive = gain, negative = loss)
   * @param {number} duration - How long to show notification (ms)
   */
  showNotification(resourceName, delta, duration = 1500) {
    if (!this.elements || !this.elements.container) return;

    const elementKey = `val${resourceName.charAt(0).toUpperCase()}${resourceName.slice(1)}`;
    const element = this.elements[elementKey];
    if (!element) return;

    // Create notification element
    const notification = document.createElement('div');
    notification.className = `resource-notification ${delta > 0 ? 'gain' : 'loss'}`;
    notification.textContent = `${delta > 0 ? '+' : ''}${this.formatNumber(Math.abs(delta))}`;

    // Position relative to resource cell
    const cell = element.closest('.res-cell');
    if (!cell) return;

    const rect = cell.getBoundingClientRect();
    const containerRect = this.elements.container.getBoundingClientRect();

    notification.style.position = 'absolute';
    notification.style.left = `${rect.left - containerRect.left + rect.width / 2}px`;
    notification.style.top = `${rect.top - containerRect.top}px`;
    notification.style.transform = 'translateX(-50%)';
    notification.style.pointerEvents = 'none';

    // Add to container (don't change container's position - it's already absolute in CSS)
    this.elements.container.appendChild(notification);

    // Remove after animation
    setTimeout(() => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification);
      }
    }, duration);
  }

  /**
   * Subscribe to resource events from EventBus
   * @param {EventBus} eventBus - EventBus instance
   */
  subscribeToEvents(eventBus) {
    if (!eventBus) {
      console.warn('[ResourceUI] No eventBus provided for subscription');
      return;
    }

    // Resource gain events (with notification)
    const unsubGain = eventBus.on(GameEvents.RESOURCE_GAIN, (data) => {
      if (data && data.resource && data.total !== undefined) {
        this.updateResource(data.resource, data.total, {
          animate: true,
          notify: data.amount >= this.notificationThreshold[data.resource]
        });
      }
    });
    this.unsubscribers.push(unsubGain);

    // Resource spend events (with animation, no notification)
    const unsubSpend = eventBus.on(GameEvents.RESOURCE_SPEND, (data) => {
      if (data && data.resource && data.total !== undefined) {
        this.updateResource(data.resource, data.total, {
          animate: true,
          notify: false
        });
      }
    });
    this.unsubscribers.push(unsubSpend);

    // Generic resource change events
    const unsubChange = eventBus.on(GameEvents.RESOURCE_CHANGE, (data) => {
      console.log('[ResourceUI] RESOURCE_CHANGE event received:', data);
      if (data && data.resources) {
        console.log('[ResourceUI] Updating resources:', data.resources);
        const changed = this.updateAll(data.resources, { animate: false });
        console.log('[ResourceUI] Changed resources:', changed);
      } else {
        console.warn('[ResourceUI] RESOURCE_CHANGE event missing resources property:', data);
      }
    });
    this.unsubscribers.push(unsubChange);

    // Wave start events
    const unsubWave = eventBus.on(GameEvents.WAVE_START, (data) => {
      if (data && data.waveNumber !== undefined) {
        this.updateResource('wave', data.waveNumber, { animate: true });
      }
    });
    this.unsubscribers.push(unsubWave);

    // Day start events
    const unsubDay = eventBus.on(GameEvents.DAY_START, (data) => {
      if (data && data.cycleCount !== undefined) {
        this.updateResource('days', data.cycleCount + 1, { animate: false });
      }
    });
    this.unsubscribers.push(unsubDay);

    console.log('[ResourceUI] Subscribed to events');
  }

  /**
   * Enable/disable the manager
   */
  setEnabled(enabled) {
    this.enabled = enabled;
  }

  /**
   * Cleanup - remove event listeners and clear timers
   */
  destroy() {
    // Unsubscribe from all events
    for (const unsub of this.unsubscribers) {
      if (typeof unsub === 'function') {
        unsub();
      }
    }
    this.unsubscribers = [];

    // Clear animation timers
    for (const timerId of Object.values(this.animationTimers)) {
      clearTimeout(timerId);
    }
    this.animationTimers = {};

    // Clear cache
    this.cachedStrings = {};
    this.lastValues = {};

    console.log('[ResourceUI] Destroyed');
  }
}

/**
 * Factory function to create ResourceUIManager
 * @param {Object} ctx - Context object with dependencies
 * @returns {ResourceUIManager}
 */
export function createResourceUIManager(ctx = {}) {
  return new ResourceUIManager(ctx);
}
