// ECS scaffolding extracted from game.js
// Provides shared component sets/Maps and a minimal entity ID allocator.
// Uses Maps instead of Arrays to prevent memory leaks from growing entity IDs

export const Has = {
  Position: new Set(),
  Sprite: new Set(),
  Collider: new Set(),
  Harvestable: new Set(),
  Type: new Set(),
  Tower: new Set(), // Towers that need targeting
  Building: new Set(), // All placed buildings (for resource generation, etc.)
};

// Component data storage - Maps for proper garbage collection
export const PositionX = new Map();
export const PositionY = new Map();
export const SpriteEl = new Map();
export const SpriteType = new Map();
export const ColliderCoreR = new Map();
export const HarvestableHits = new Map();
export const HarvestableYieldKind = new Map();
export const HarvestableYieldPerHit = new Map();
export const TypeKind = new Map();
// Tower targeting components
export const TowerTargetEid = new Map(); // Target zombie entity ID
export const TowerTargetX = new Map(); // Target zombie X position
export const TowerTargetY = new Map(); // Target zombie Y position
export const TowerHeadEl = new Map(); // Reference to tower head sprite element
export const TowerHeadBaseTransform = new Map(); // Preserve initial transform string
// Building health components
export const BuildingHealth = new Map(); // Current health
export const BuildingMaxHealth = new Map(); // Max health
export const BuildingHealthBarEl = new Map(); // Health bar DOM element
export const BuildingLastRegenTime = new Map(); // Last time health regenerated
export const BuildingTier = new Map(); // Current tier (1-9)
export const BuildingYaw = new Map(); // Building rotation in degrees (0, 90, 180, 270)

let _nextEid = 1;
const _freedEids = [];

export function ecsCreateEntity() {
  return _freedEids.pop() || _nextEid++;
}

export function ecsDestroyEntity(eid) {
  // Clear all component data first
  Has.Position.delete(eid);
  Has.Sprite.delete(eid);
  Has.Collider.delete(eid);
  Has.Harvestable.delete(eid);
  Has.Type.delete(eid);
  Has.Tower.delete(eid);

  PositionX.delete(eid);
  SpriteEl.delete(eid);
  SpriteType.delete(eid);
  ColliderCoreR.delete(eid);
  HarvestableHits.delete(eid);
  HarvestableYieldKind.delete(eid);
  Has.Harvestable.delete(eid);
  Has.Type.delete(eid);
  Has.Tower.delete(eid);
  Has.Building.delete(eid);
  TowerTargetEid.delete(eid);
  TowerTargetX.delete(eid);
  TowerTargetY.delete(eid);
  TowerHeadEl.delete(eid);
  TowerHeadBaseTransform.delete(eid);
  BuildingHealth.delete(eid);
  BuildingMaxHealth.delete(eid);
  BuildingHealthBarEl.delete(eid);
  BuildingLastRegenTime.delete(eid);

  // Add entity ID back to pool for reuse
  _freedEids.push(eid);
}

// EntityGrid extracted as a standalone class (same API as in game.js)
export class EntityGrid {
  constructor(width, height, cellSize) {
    this.width = width;
    this.height = height;
    this.cellSize = cellSize;
    this.rows = Math.floor(this.height / this.cellSize);
    this.columns = Math.floor(this.width / this.cellSize);
    this.totalCells = this.rows * this.columns;
    this.cellEntities = [];
    this.entityMap = {}; // uid -> indexes[]
    for (let i = 0; i < this.totalCells; i++) {
      this.cellEntities[i] = {};
    }
  }
  getEntitiesInCell(index) {
    if (index in this.cellEntities) return this.cellEntities[index];
    return false;
  }
  getCellIndexes(x, y, gridSize) {
    const indexes = [];
    for (let xOffset = -gridSize.width / 2 + 0.5; xOffset < gridSize.width / 2; xOffset++) {
      for (let yOffset = -gridSize.height / 2 + 0.5; yOffset < gridSize.height / 2; yOffset++) {
        const index = this.columns * Math.floor(y / this.cellSize + yOffset) + Math.floor(x / this.cellSize + xOffset);
        if (index > 0 && index < this.totalCells) {
          indexes.push(index);
        } else {
          indexes.push(false);
        }
      }
    }
    return indexes;
  }
  getCellCoords(index) {
    return { x: index % this.columns, y: Math.floor(index / this.columns) };
  }
  getCellSize() { return this.cellSize; }
  getRows() { return this.rows; }
  getColumns() { return this.columns; }
  removeEntity(uid) {
    const indexes = this.entityMap[uid];
    if (indexes) {
      for (const i of indexes) {
        if (!i) continue;
        delete this.cellEntities[i][uid];
      }
    }
    delete this.entityMap[uid];
  }
  addEntityToCells(uid, indexes) {
    for (const i of indexes) {
      if (!i) continue;
      this.cellEntities[i][uid] = true;
    }
    this.entityMap[uid] = indexes;
  }
  updateEntityByXY(uid, x, y, gridSize) {
    const indexes = this.getCellIndexes(x, y, gridSize);
    const current = this.entityMap[uid];
    if (!current) {
      this.addEntityToCells(uid, indexes);
      return;
    }
    const isDirty = current.length !== indexes.length || !current.every((e, i) => e === indexes[i]);
    if (isDirty) {
      this.removeEntity(uid);
      this.addEntityToCells(uid, indexes);
    }
  }
}
