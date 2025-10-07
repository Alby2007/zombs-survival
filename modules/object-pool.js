/**
 * Generic Object Pool for frequently created/destroyed objects
 * Reduces garbage collection pressure and improves performance
 */
export class ObjectPool {
  constructor(factory, resetFn, initialSize = 10, maxSize = 100) {
    this.factory = factory;
    this.resetFn = resetFn;
    this.pool = [];
    this.initialSize = initialSize;
    this.maxSize = maxSize;
    this.created = 0;
    this.reused = 0;

    // Pre-populate pool
    this.expand(initialSize);
  }

  expand(count) {
    for (let i = 0; i < count; i++) {
      if (this.pool.length < this.maxSize) {
        this.pool.push(this.factory());
        this.created++;
      }
    }
  }

  get() {
    let obj = this.pool.pop();
    if (!obj) {
      // Pool exhausted, create new object
      obj = this.factory();
      this.created++;
      this.expand(Math.min(this.initialSize, this.maxSize - this.pool.length));
    } else {
      this.reused++;
    }

    // Reset object state if reset function provided
    if (this.resetFn) {
      this.resetFn(obj);
    }

    return obj;
  }

  release(obj) {
    if (this.pool.length < this.maxSize) {
      this.pool.push(obj);
    }
    // If pool is full, let object be garbage collected
  }

  getStats() {
    return {
      available: this.pool.length,
      created: this.created,
      reused: this.reused,
      efficiency: this.created > 0 ? (this.reused / (this.created + this.reused) * 100).toFixed(1) + '%' : '0%'
    };
  }

  clear() {
    this.pool.length = 0;
    this.created = 0;
    this.reused = 0;
  }
}

/**
 * DOM Element Pool for frequently created entity elements
 */
export class DOMElementPool extends ObjectPool {
  constructor(tagName = 'div', className = '', initialSize = 20, maxSize = 200) {
    super(
      () => {
        const el = document.createElement(tagName);
        if (className) el.className = className;
        return el;
      },
      (el) => {
        // Reset element for reuse
        el.style.cssText = '';
        el.className = className;
        el.innerHTML = '';
        // Remove from DOM if attached (prevents memory leaks)
        if (el.parentNode) {
          el.parentNode.removeChild(el);
        }
        // Note: Event listeners are cleaned up when element is removed from DOM
        return el;
      },
      initialSize,
      maxSize
    );
  }
}

/**
 * Vector2 Pool for 2D coordinates
 */
export class Vector2Pool extends ObjectPool {
  constructor(initialSize = 50, maxSize = 500) {
    super(
      () => ({ x: 0, y: 0 }),
      (vec) => { vec.x = 0; vec.y = 0; },
      initialSize,
      maxSize
    );
  }
}

/**
 * Collision Result Pool for collision detection results
 */
export class CollisionResultPool extends ObjectPool {
  constructor(initialSize = 30, maxSize = 300) {
    super(
      () => ({ entity: null, distance: 0, normalX: 0, normalY: 0 }),
      (result) => { result.entity = null; result.distance = 0; result.normalX = 0; result.normalY = 0; },
      initialSize,
      maxSize
    );
  }
}

/**
 * Notification Pool for resource UI notifications
 */
export class NotificationPool extends ObjectPool {
  constructor(initialSize = 10, maxSize = 50) {
    super(
      () => {
        const el = document.createElement('div');
        el.className = 'resource-notification';
        return el;
      },
      (el) => {
        el.textContent = '';
        el.style.cssText = '';
        el.className = 'resource-notification';
        if (el.parentNode) el.parentNode.removeChild(el);
      },
      initialSize,
      maxSize
    );
  }
}

/**
 * Performance Metric Pool for reducing object creation in performance tracking
 */
export class MetricEntryPool extends ObjectPool {
  constructor(initialSize = 100, maxSize = 1000) {
    super(
      () => ({ value: 0, timestamp: 0 }),
      (entry) => { entry.value = 0; entry.timestamp = 0; },
      initialSize,
      maxSize
    );
  }
}
