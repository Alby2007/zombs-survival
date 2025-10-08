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
    GRASS_OOB_SRC,
  } = ctx;

  // Get stash marker element
  const minimapStash = document.getElementById('minimap-stash');

  function computeVisibleGrid() {
    const tileSize = tileSizeRef();
    const colsVisible = Math.ceil(gameMap.clientWidth / tileSize);
    const rowsVisible = Math.ceil(gameMap.clientHeight / tileSize);
    return { colsVisible, rowsVisible, tileSize };
  }

  // Mark tiles outside the world bounds and set their background to OOB texture
  let tileNodes = [];

  function buildTiles() {
    if (!tilesEl || !gameMap) return;
    tilesEl.innerHTML = '';
    tileNodes = [];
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
        tileNodes.push(t);
      }
    }
  }

  function updateTilesPosition() {
    const tileSize = tileSizeRef();
    const worldX = getWorldX();
    const worldY = getWorldY();
    // Round to prevent subpixel jitter and use translate3d for GPU acceleration
    const offsetX = Math.round(-((worldX % tileSize) + tileSize) % tileSize);
    const offsetY = Math.round(-((worldY % tileSize) + tileSize) % tileSize);
    tilesEl.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0)`;
    tilesEl.style.setProperty('--tile-size', `${tileSize}px`);
    updateOOBMask();
    updateTileTextures();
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

    // Grass texture has 12-tile horizontal offset (480px at 40px/tile)
    // But we've adjusted WORLD_COLS to account for this, so no offset needed for OOB mask
    const horizontalOffset = 0;  // Was: 12 * tileSize
    
    // OOB mask shows where world boundary is within viewport
    // World rect in viewport coordinates:
    const worldLeftInView = -worldX + horizontalOffset;
    const worldTopInView = -worldY;
    const worldRightInView = worldW - worldX + horizontalOffset;
    const worldBottomInView = worldH - worldY;
    
    // OOB regions are parts of viewport outside world rect:
    // Left OOB: from viewport left (0) to world left boundary
    // Top OOB: from viewport top (0) to world top boundary
    // Right OOB: from world right boundary to viewport right (viewW)
    // Bottom OOB: from world bottom boundary to viewport bottom (viewH)
    
    const topH = Math.max(0, Math.min(worldTopInView, viewH));
    const leftW = Math.max(0, Math.min(worldLeftInView, viewW));
    const bottomTop = Math.max(0, Math.min(worldBottomInView, viewH));
    const bottomH = Math.max(0, viewH - bottomTop);
    const rightLeft = Math.max(0, Math.min(worldRightInView, viewW));
    const rightW = Math.max(0, viewW - rightLeft);
    const midH = viewH - topH - bottomH;

    const any = (topH || bottomH || leftW || rightW);
    oobMask.style.display = any ? 'block' : 'none';
    

    // Align repeating OOB texture with tile grid
    // Background needs to account for each region's position in viewport
    const bgBaseX = -((worldX % tileSize) + tileSize) % tileSize;
    const bgBaseY = -((worldY % tileSize) + tileSize) % tileSize;
    const applyBg = (el, offsetX, offsetY) => {
      if (!el) return;
      if (GRASS_OOB_SRC) {
        el.style.backgroundImage = `url('${GRASS_OOB_SRC}')`;
        el.style.backgroundSize = `${tileSize}px ${tileSize}px`;
        el.style.backgroundRepeat = 'repeat';
        // Adjust background position for region's viewport offset
        el.style.backgroundPosition = `${bgBaseX - offsetX}px ${bgBaseY - offsetY}px`;
      } else {
        // fallback tint if no texture provided
        el.style.backgroundImage = 'none';
        el.style.backgroundColor = 'rgba(0,0,0,0.35)';
      }
    };

    // Top region
    oobTop.style.left = '0px';
    oobTop.style.top = '0px';
    oobTop.style.width = `${viewW}px`;
    oobTop.style.height = `${topH}px`;
    applyBg(oobTop, 0, 0);
    // Bottom region
    oobBottom.style.left = '0px';
    oobBottom.style.top = `${bottomTop}px`;
    oobBottom.style.width = `${viewW}px`;
    oobBottom.style.height = `${bottomH}px`;
    applyBg(oobBottom, 0, bottomTop);
    // Left region
    oobLeft.style.left = '0px';
    oobLeft.style.top = `${topH}px`;
    oobLeft.style.width = `${leftW}px`;
    oobLeft.style.height = `${midH}px`;
    applyBg(oobLeft, 0, topH);
    // Right region
    oobRight.style.left = `${rightLeft}px`;
    oobRight.style.top = `${topH}px`;
    oobRight.style.width = `${rightW}px`;
    oobRight.style.height = `${midH}px`;
    applyBg(oobRight, rightLeft, topH);
  }

  function updateTileTextures() {
    if (!tilesEl) return;
    const tileSize = tileSizeRef();
    const worldX = getWorldX();
    const worldY = getWorldY();
    const baseCol = Math.floor(worldX / tileSize);
    const baseRow = Math.floor(worldY / tileSize);
    let oobCount = 0;
    for (const t of tileNodes) {
      const gridC = parseInt(t.dataset.col, 10);
      const gridR = parseInt(t.dataset.row, 10);
      const tileIndexCol = baseCol + gridC;
      const tileIndexRow = baseRow + gridR;
      const inCols = (tileIndexCol >= 0 && tileIndexCol < WORLD_COLS);
      const inRows = (tileIndexRow >= 0 && tileIndexRow < WORLD_ROWS);
      const isOOB = !(inCols && inRows);
      t.style.display = 'block';
      // All tiles show normal grass - OOB area shown via mask overlay
      const cur = t.style.backgroundImage || '';
      const want = `url('${GRASS_SRC}')`;
      if (cur !== want) {
        t.style.backgroundImage = want;
        t.style.backgroundSize = `${tileSize}px ${tileSize}px`;
        t.style.backgroundRepeat = 'no-repeat';
      }
    }
  }

  function updateMinimapSize() {
    if (!minimap) return;
    const tileSize = tileSizeRef();
    const sz = Math.max(1, Math.round(3 * tileSize));
    minimap.style.width = `${sz}px`;
    minimap.style.height = `${sz}px`;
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

  function updateMinimapStash(stashWorldX, stashWorldY) {
    if (!minimap || !minimapStash) return;
    const tileSize = tileSizeRef();
    const worldW = WORLD_COLS * tileSize;
    const worldH = WORLD_ROWS * tileSize;
    if (worldW <= 0 || worldH <= 0) return;
    
    // Convert stash world position to minimap coordinates
    const nx = Math.min(1, Math.max(0, stashWorldX / worldW));
    const ny = Math.min(1, Math.max(0, stashWorldY / worldH));
    const stashX = Math.round(nx * minimap.clientWidth);
    const stashY = Math.round(ny * minimap.clientHeight);
    
    minimapStash.style.left = `${stashX}px`;
    minimapStash.style.top = `${stashY}px`;
    minimapStash.style.display = 'block'; // Make visible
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
    updateMinimapStash,
    updateDebugBounds,
  };
}
