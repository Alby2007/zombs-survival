// Build placement helpers extracted from game.js
// These are pure helpers that operate on an explicit context object.
// ctx must include the following fields used by these functions:
// {
//   WORLD_COLS, WORLD_ROWS, tileSize,
//   PLAYER_PLACE_MAX_TILES, STASH_PLACE_MAX_TILES, NO_BUILD_MARGIN_TILES,
//   playerWorldX, playerWorldY,
//   buildings, entityGrid,
//   getGridSizeForType,
//   Has, PositionX, PositionY, ColliderCoreR
// }

export function evaluateFootprintAt(ctx, kind, snapX, snapY, tilesW, tilesH, footW, footH) {
  const { WORLD_COLS, WORLD_ROWS, tileSize, playerWorldX, playerWorldY, buildings, entityGrid, Has, PositionX, PositionY, ColliderCoreR } = ctx;
  // Fallback defaults to perfect example when not provided by caller
  const PLAYER_PLACE_MAX_TILES = Math.max(12, Number.isFinite(ctx.PLAYER_PLACE_MAX_TILES) ? ctx.PLAYER_PLACE_MAX_TILES : 12);
  const STASH_PLACE_MAX_TILES = Math.max(18, Number.isFinite(ctx.STASH_PLACE_MAX_TILES) ? ctx.STASH_PLACE_MAX_TILES : 18);
  const NO_BUILD_MARGIN_TILES = Math.max(4, Number.isFinite(ctx.NO_BUILD_MARGIN_TILES) ? ctx.NO_BUILD_MARGIN_TILES : 4);
  const worldW = WORLD_COLS * tileSize;
  const worldH = WORLD_ROWS * tileSize;
  // Use uniform margin for all kinds (matches perfect example)
  const marginTiles = NO_BUILD_MARGIN_TILES;
  const marginPx = marginTiles * tileSize;
  const cx = snapX + footW / 2;
  const cy = snapY + footH / 2;
  // World bounds for whole footprint
  if (snapX < 0 || snapY < 0 || snapX + footW > worldW || snapY + footH > worldH) {
    return { overall: false, perCell: new Array(tilesW * tilesH).fill(false), reason: 'oob' };
  }
  // Edge margin gate
  if (snapX < marginPx || snapY < marginPx || (snapX + footW) > (worldW - marginPx) || (snapY + footH) > (worldH - marginPx)) {
    return { overall: false, perCell: new Array(tilesW * tilesH).fill(false), reason: 'edge' };
  }
  // Player distance gate
  const playerMaxDist = PLAYER_PLACE_MAX_TILES * tileSize;
  const pdx = cx - playerWorldX;
  const pdy = cy - playerWorldY;
  if (Math.hypot(pdx, pdy) > playerMaxDist) {
    return { overall: false, perCell: new Array(tilesW * tilesH).fill(false), reason: 'player_dist' };
  }
  // Stash distance gate (skip for placing stash itself and harvester)
  if (kind !== 'stash' && kind !== 'harvester') {
    let nearestStash = null;
    for (const b of buildings) { if (b.type === 'stash') { nearestStash = b; break; } }
    if (nearestStash) {
      const sdx = cx - nearestStash.x;
      const sdy = cy - nearestStash.y;
      if (Math.hypot(sdx, sdy) > STASH_PLACE_MAX_TILES * tileSize) {
        return { overall: false, perCell: new Array(tilesW * tilesH).fill(false), reason: 'stash_dist' };
      }
    }
  }
  // Grid occupancy per cell
  const perCell = new Array(tilesW * tilesH).fill(true);
  if (entityGrid) {
    let anyBlocked = false; let idx = 0;
    for (let ty = 0; ty < tilesH; ty++) {
      for (let tx = 0; tx < tilesW; tx++, idx++) {
        const ccx = snapX + (tx + 0.5) * tileSize;
        const ccy = snapY + (ty + 0.5) * tileSize;
        const idxs = entityGrid.getCellIndexes(ccx, ccy, { width: 1, height: 1 });
        const cIndex = idxs && idxs.length ? idxs[0] : false;
        if (!cIndex) { perCell[idx] = false; anyBlocked = true; continue; }
        const cell = entityGrid.getEntitiesInCell(cIndex);
        if (cell && Object.keys(cell).length > 0) { perCell[idx] = false; anyBlocked = true; }
      }
    }
    return { overall: !anyBlocked, perCell };
  }
  // Fallback: collider approximation (global)
  let ok = true;
  const core = Math.round(Math.max(footW, footH) * (kind === 'stash' ? 0.62 : 0.45));
  for (const eid of Has.Collider) {
    const ex = PositionX[eid];
    const ey = PositionY[eid];
    const other = ColliderCoreR[eid];
    if (typeof ex !== 'number' || typeof ey !== 'number' || typeof other !== 'number') continue;
    const dx = cx - ex;
    const dy = cy - ey;
    if (Math.hypot(dx, dy) < (core + other) * 0.98) { ok = false; break; }
  }
  return { overall: ok, perCell: new Array(tilesW * tilesH).fill(ok) };
}

export function adjustSnapToNeighbors(ctx, kind, snapX, snapY, tilesW, tilesH) {
  const { tileSize, buildings, getGridSizeForType } = ctx;
  try {
    if (!buildings || buildings.length === 0) return { x: snapX, y: snapY };
    const footW = tilesW * tileSize;
    const footH = tilesH * tileSize;
    // Proposed rect
    let bestDX = 1e9, bestDY = 1e9;
    let bestX = snapX, bestY = snapY;
    const myLeft = snapX;
    const myTop = snapY;
    const myRight = snapX + footW;
    const myBottom = snapY + footH;
    const SNAP_NEIGHBOR_TOL_PX = 6;
    for (const b of buildings) {
      const sz = getGridSizeForType(b.type || 'wall');
      const bw = sz.width * tileSize;
      const bh = sz.height * tileSize;
      const left = Math.round(b.x - bw / 2);
      const top = Math.round(b.y - bh / 2);
      const right = left + bw;
      const bottom = top + bh;
      // Horizontal snap if vertical ranges overlap
      const vOverlap = !(myBottom <= top || myTop >= bottom);
      if (vOverlap) {
        // Snap our left to neighbor right
        const dxL = Math.abs(myLeft - right);
        if (dxL <= SNAP_NEIGHBOR_TOL_PX && dxL < Math.abs(bestDX)) {
          bestDX = myLeft - right;
          bestX = right;
        }
        // Snap our right to neighbor left
        const dxR = Math.abs(myRight - left);
        if (dxR <= SNAP_NEIGHBOR_TOL_PX && dxR < Math.abs(bestDX)) {
          bestDX = myRight - left;
          bestX = left - footW;
        }
      }
      // Vertical snap if horizontal ranges overlap
      const hOverlap = !(myRight <= left || myLeft >= right);
      if (hOverlap) {
        // Snap our top to neighbor bottom
        const dyT = Math.abs(myTop - bottom);
        if (dyT <= SNAP_NEIGHBOR_TOL_PX && dyT < Math.abs(bestDY)) {
          bestDY = myTop - bottom;
          bestY = bottom;
        }
        // Snap our bottom to neighbor top
        const dyB = Math.abs(myBottom - top);
        if (dyB <= SNAP_NEIGHBOR_TOL_PX && dyB < Math.abs(bestDY)) {
          bestDY = myBottom - top;
          bestY = top - footH;
        }
      }
    }
    return { x: bestX, y: bestY };
  } catch (e) {
    return { x: snapX, y: snapY };
  }
}
