// Enhanced ECS System - Improved component management and queries
// Builds on top of existing ECS with better querying and iteration

import { Has, PositionX, PositionY, TypeKind } from './ecs.js';

/**
 * Global cache invalidation trigger
 * Incremented whenever ECS state changes to bust all query caches
 */
let globalCacheVersion = 0;

/**
 * Invalidate all ECS query caches
 * Call this whenever entities are created/destroyed or components added/removed
 */
export function invalidateECSCaches() {
  globalCacheVersion++;
}

/**
 * Component Query Builder - Fluent API for entity queries
 */
export class Query {
  constructor() {
    this.filters = [];
    this.cached = false;
    this.cacheResults = null;
    this.cacheVersion = -1; // Track which version this cache is from
  }

  /**
   * Filter entities that have all specified components
   * @param {...string} componentNames - Names of components to check
   * @returns {Query} this (for chaining)
   */
  with(...componentNames) {
    this.filters.push({
      type: 'with',
      components: componentNames,
    });
    return this;
  }

  /**
   * Filter entities that don't have any of the specified components
   * @param {...string} componentNames - Names of components to exclude
   * @returns {Query} this (for chaining)
   */
  without(...componentNames) {
    this.filters.push({
      type: 'without',
      components: componentNames,
    });
    return this;
  }

  /**
   * Filter entities by TypeKind
   * @param {string} kind - Type kind to match
   * @returns {Query} this (for chaining)
   */
  ofKind(kind) {
    this.filters.push({
      type: 'kind',
      value: kind,
    });
    return this;
  }

  /**
   * Execute the query and return matching entities
   * @returns {number[]} Array of entity IDs
   */
  execute() {
    // Auto-bust cache if global version has changed
    if (this.cached && this.cacheResults && this.cacheVersion === globalCacheVersion) {
      return this.cacheResults;
    }

    // Start with all entities that have Type component
    let results = Has.Type ? Array.from(Has.Type) : [];

    // Apply filters
    for (const filter of this.filters) {
      if (filter.type === 'with') {
        for (const componentName of filter.components) {
          const componentSet = this.getComponentSet(componentName);
          if (componentSet) {
            results = results.filter(eid => componentSet.has(eid));
          } else {
            results = []; // Component doesn't exist, no results
            break;
          }
        }
      } else if (filter.type === 'without') {
        for (const componentName of filter.components) {
          const componentSet = this.getComponentSet(componentName);
          if (componentSet) {
            results = results.filter(eid => !componentSet.has(eid));
          }
        }
      } else if (filter.type === 'kind') {
        results = results.filter(eid => {
          const kind = TypeKind.get(eid);
          return kind === filter.value;
        });
      }
    }

    if (this.cached) {
      this.cacheResults = results;
      this.cacheVersion = globalCacheVersion; // Mark cache with current version
    }

    return results;
  }

  /**
   * Get the component set for a component name
   * @param {string} name - Component name
   * @returns {Set|null} Component set or null
   */
  getComponentSet(name) {
    // Map component names to their Sets
    const componentMap = {
      Position: Has.Position,
      Sprite: Has.Sprite,
      Type: Has.Type,
      Collider: Has.Collider,
      Tower: Has.Tower,
    };

    return componentMap[name] || null;
  }

  /**
   * Enable caching for this query (for frequently-used queries)
   * @returns {Query} this (for chaining)
   */
  cache() {
    this.cached = true;
    return this;
  }

  /**
   * Clear cache
   */
  clearCache() {
    this.cacheResults = null;
  }
}

/**
 * Entity Iterator - Iterate over entities with specific components
 */
export class EntityIterator {
  constructor(componentNames) {
    this.componentNames = componentNames;
    this.entities = this.getMatchingEntities();
    this.index = 0;
  }

  getMatchingEntities() {
    if (this.componentNames.length === 0) {
      return Has.Type ? Array.from(Has.Type) : [];
    }

    // Start with entities that have the first component
    const firstComponent = this.componentNames[0];
    const firstSet = this.getComponentSet(firstComponent);
    if (!firstSet) return [];

    let entities = Array.from(firstSet);

    // Filter by remaining components
    for (let i = 1; i < this.componentNames.length; i++) {
      const componentSet = this.getComponentSet(this.componentNames[i]);
      if (componentSet) {
        entities = entities.filter(eid => componentSet.has(eid));
      } else {
        return [];
      }
    }

    return entities;
  }

  getComponentSet(name) {
    const componentMap = {
      Position: Has.Position,
      Sprite: Has.Sprite,
      Type: Has.Type,
      Collider: Has.Collider,
      Tower: Has.Tower,
    };

    return componentMap[name] || null;
  }

  /**
   * Iterate with a callback
   * @param {Function} callback - Function to call for each entity (eid) => {}
   */
  forEach(callback) {
    for (const eid of this.entities) {
      callback(eid);
    }
  }

  /**
   * Map entities to new values
   * @param {Function} callback - Function to call for each entity (eid) => value
   * @returns {Array} Mapped values
   */
  map(callback) {
    return this.entities.map(callback);
  }

  /**
   * Filter entities
   * @param {Function} callback - Function to call for each entity (eid) => boolean
   * @returns {EntityIterator} New iterator with filtered entities
   */
  filter(callback) {
    const filtered = this.entities.filter(callback);
    const iterator = new EntityIterator([]);
    iterator.entities = filtered;
    return iterator;
  }

  /**
   * Get count of matching entities
   * @returns {number} Number of entities
   */
  count() {
    return this.entities.length;
  }
}

/**
 * Component System Manager - High-level ECS utilities
 */
export class ECSManager {
  constructor() {
    this.queries = new Map();
  }

  /**
   * Create a new query
   * @returns {Query} New query builder
   */
  query() {
    return new Query();
  }

  /**
   * Get or create a cached query
   * @param {string} name - Query name
   * @param {Function} builder - Function that builds the query
   * @returns {number[]} Query results
   */
  cachedQuery(name, builder) {
    if (!this.queries.has(name)) {
      const query = builder();
      query.cache();
      this.queries.set(name, query);
    }

    return this.queries.get(name).execute();
  }

  /**
   * Clear all cached queries
   */
  clearCaches() {
    for (const query of this.queries.values()) {
      query.clearCache();
    }
  }

  /**
   * Clear a specific cached query
   * @param {string} name - Query name
   */
  clearCache(name) {
    const query = this.queries.get(name);
    if (query) {
      query.clearCache();
    }
  }

  /**
   * Iterate over entities with specific components
   * @param {...string} componentNames - Component names
   * @returns {EntityIterator} Iterator
   */
  iterate(...componentNames) {
    return new EntityIterator(componentNames);
  }

  /**
   * Get all zombies (convenience method)
   * @returns {number[]} Array of zombie entity IDs
   */
  getAllZombies() {
    return this.query().ofKind('zombie').execute();
  }

  /**
   * Get all towers (convenience method)
   * @returns {number[]} Array of tower entity IDs
   */
  getAllTowers() {
    return this.query().with('Tower').execute();
  }

  /**
   * Get all buildings (convenience method)
   * @returns {number[]} Array of building entity IDs
   */
  getAllBuildings() {
    return this.query()
      .with('Type')
      .without('Sprite') // Buildings don't have Sprite? Adjust as needed
      .execute()
      .filter(eid => {
        const kind = TypeKind.get(eid);
        return kind && kind !== 'zombie' && kind !== 'tree' && kind !== 'stone';
      });
  }

  /**
   * Get entities in radius (with Position component)
   * @param {number} x - Center X
   * @param {number} y - Center Y
   * @param {number} radius - Search radius
   * @returns {number[]} Entity IDs within radius
   */
  getInRadius(x, y, radius) {
    const radiusSq = radius * radius;
    return this.iterate('Position').filter(eid => {
      const ex = PositionX.get(eid);
      const ey = PositionY.get(eid);
      if (typeof ex !== 'number' || typeof ey !== 'number') return false;
      const dx = ex - x;
      const dy = ey - y;
      return (dx * dx + dy * dy) <= radiusSq;
    }).entities;
  }
}

// Create singleton instance
const ecsManager = new ECSManager();

export default ecsManager;

// Export helper functions
export function query() {
  return ecsManager.query();
}

export function iterate(...componentNames) {
  return ecsManager.iterate(...componentNames);
}
