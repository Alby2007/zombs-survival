// World tiles, OOB mask, minimap, and debug bounds
// Usage: const WT = initWorldTiles(ctx); then call WT.buildTiles(), WT.updateTilesPosition(), etc.

export function initWorldTiles(ctx = {}) {
  const {
    gameMap,
    tilesEl,
    oobMask, oobTop, oobRight, oobBottom, oobLeft,
    debugBounds, crosshair, boundH, boundV,
    minimap, minimapDot,
    WORLD_COLS, WORLD_ROWS, BUFFER,
    tileSizeRef, getWorldX, getWorldY,
    GRASS_SRC,
  } = ctx;

  function computeVisibleGrid() {
    const tileSize = tileSizeRef();
    const colsVisible = Math.ceil(gameMap.clientWidth / tileSize);
    const rowsVisible = Math.ceil(gameMap.clientHeight / tileSize);
    return { colsVisible, rowsVisible, tileSize };
  }

  function buildTiles() {
    if (!tilesEl || !gameMap) return;
    tilesEl.innerHTML = '';
    const { colsVisible, rowsVisible, tileSize } = computeVisibleGrid();
    for (let r = -BUFFER; r < rowsVisible + BUFFER; r++) {
      for (let c = -BUFFER; c < colsVisible + BUFFER; c++) {
        const t = document.createElement('div');
        t.className = 'tile';
        t.style.left = `${c * tileSize}px`;
        t.style.top = `${r * tileSize}px`;
        t.dataset.row = String(r);
        t.dataset.col = String(c);
        try {
          t.style.backgroundImage = `url('${GRASS_SRC}')`;
          t.style.backgroundSize = `${tileSize}px ${tileSize}px`;
          t.style.backgroundRepeat = 'no-repeat';
        } catch {}
        tilesEl.appendChild(t);
      }
    }
  }

  function updateTilesPosition() {
    const tileSize = tileSizeRef();
    const worldX = getWorldX();
    const worldY = getWorldY();
    tilesEl.style.transform = `translate(${ -((worldX % tileSize) + tileSize) % tileSize }px, ${ -((worldY % tileSize) + tileSize) % tileSize }px)`;
    tilesEl.style.setProperty('--tile-size', `${tileSize}px`);
    updateOOBMask();
  }

  function updateOOBMask() {
    if (!oobMask || !oobTop || !oobRight || !oobBottom || !oobLeft) return;
    const tileSize = tileSizeRef();
    const worldX = getWorldX();
    const worldY = getWorldY();
    const viewW = gameMap.clientWidth;
    const viewH = gameMap.clientHeight;
    const worldW = WORLD_COLS * tileSize;
    const worldH = WORLD_ROWS * tileSize;

    // Distances from viewport edges to world edges in world px
    const leftDist = worldX;
    const topDist = worldY;
    const rightDist = worldW - (worldX + viewW);
    const bottomDist = worldH - (worldY + viewH);

    // Show OOB only when distance is negative (viewport extends beyond world)
    const pad = 0;
    const leftW = Math.max(0, -Math.floor(leftDist));
    const rightW = Math.max(0, -Math.floor(rightDist));
    const topH = Math.max(0, -Math.floor(topDist));
    const bottomH = Math.max(0, -Math.floor(bottomDist));

    oobMask.style.display = (leftW || rightW || topH || bottomH) ? 'block' : 'none';

    oobTop.style.left = '0px';
    oobTop.style.top = '0px';
    oobTop.style.width = `${viewW}px`;
    oobTop.style.height = `${topH}px`;

    oobBottom.style.left = '0px';
    oobBottom.style.top = `${Math.max(0, viewH - bottomH)}px`;
    oobBottom.style.width = `${viewW}px`;
    oobBottom.style.height = `${bottomH}px`;

    oobLeft.style.left = '0px';
    oobLeft.style.top = `${topH}px`;
    oobLeft.style.width = `${leftW}px`;
    oobLeft.style.height = `${Math.max(0, viewH - topH - bottomH)}px`;

    oobRight.style.left = `${Math.max(0, viewW - rightW)}px`;
    oobRight.style.top = `${topH}px`;
    oobRight.style.width = `${rightW}px`;
    oobRight.style.height = `${Math.max(0, viewH - topH - bottomH)}px`;
  }

  function updateMinimapSize() {
    if (!minimap) return;
    const tileSize = tileSizeRef();
    const sz = Math.max(1, Math.round(3 * tileSize));
    try {
      minimap.style.width = `${sz}px`;
      minimap.style.height = `${sz}px`;
    } catch {}
  }

  function updateMinimapPosition(playerWorldX, playerWorldY) {
    if (!minimap || !minimapDot) return;
    const tileSize = tileSizeRef();
    const worldW = WORLD_COLS * tileSize;
    const worldH = WORLD_ROWS * tileSize;
    if (worldW <= 0 || worldH <= 0) return;
    const nx = Math.min(1, Math.max(0, playerWorldX / worldW));
    const ny = Math.min(1, Math.max(0, playerWorldY / worldH));
    const dotX = Math.round(nx * (minimap.clientWidth - minimapDot.clientWidth));
    const dotY = Math.round(ny * (minimap.clientHeight - minimapDot.clientHeight));
    minimapDot.style.left = `${dotX}px`;
    minimapDot.style.top = `${dotY}px`;
  }

  function updateDebugBounds() {
    if (!debugBounds || !crosshair || !boundH || !boundV) return;
    const tileSize = tileSizeRef();
    const viewW = gameMap.clientWidth;
    const viewH = gameMap.clientHeight;
    // Center crosshair
    const cx = Math.floor(viewW / 2);
    const cy = Math.floor(viewH / 2);
    boundH.style.left = '0px';
    boundH.style.top = `${cy}px`;
    boundH.style.width = `${viewW}px`;
    boundV.style.left = `${cx}px`;
    boundV.style.top = '0px';
    boundV.style.height = `${viewH}px`;
  }

  return {
    buildTiles,
    updateTilesPosition,
    updateOOBMask,
    updateMinimapSize,
    updateMinimapPosition,
    updateDebugBounds,
  };
}
