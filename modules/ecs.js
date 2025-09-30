// ECS scaffolding extracted from game.js
// Provides shared component sets/arrays and a minimal entity ID allocator.

export const Has = {
  Position: new Set(),
  Sprite: new Set(),
  Collider: new Set(),
  Harvestable: new Set(),
  Type: new Set(),
};

export const PositionX = [];
export const PositionY = [];
export const SpriteEl = [];
export const SpriteType = [];
export const ColliderCoreR = [];
export const HarvestableHits = [];
export const HarvestableYieldKind = [];
export const HarvestableYieldPerHit = [];
export const TypeKind = [];

let _nextEid = 1;
export function ecsCreateEntity() { return _nextEid++; }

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
