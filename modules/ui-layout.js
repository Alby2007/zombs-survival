// UI layout and mode helpers extracted from game.js
// Usage: const UI = initUILayout(ctx)
// ctx: { tileSizeRef, inventory, buildMenu, resourcePanel, modeToggle, timebar, timebarBg, timebarFill, timebarCenter, timebarNight, healthbar, healthbarFill, healthbarLabel, healthbarBg,
//        getMode, setMode, isStashPlaced }

export function initUILayout(ctx = {}) {
  const {
    tileSizeRef,
    inventory,
    buildMenu,
    resourcePanel,
    modeToggle,
    timebar,
    timebarBg,
    timebarFill,
    timebarCenter,
    timebarNight,
    healthbar,
    healthbarFill,
    healthbarLabel,
    healthbarBg,
    getMode,
    setMode,
    isStashPlaced,
  } = ctx;

  function updateTimebarSizeAndPos() {
    if (!timebar) return;
    const tileSize = tileSizeRef();
    const totalW = Math.max(3, 3 * tileSize);
    const h = Math.max(8, Math.round(tileSize * 0.32));
    const minimapLeft = 12;
    const gap = Math.max(14, Math.round(tileSize * 0.5));
    const bottomVal = 12 + (3 * tileSize) + gap;
    const protrudeX = Math.max(4, Math.round(h * 0.2));
    const protrudeY = Math.max(10, Math.round(h * 0.6));
    // Background box (behind bar)
    if (timebarBg) {
      timebarBg.style.width = `${totalW}px`;
      timebarBg.style.height = `${h + protrudeY}px`;
      timebarBg.style.left = `${minimapLeft}px`;
      timebarBg.style.bottom = `${bottomVal - Math.round(protrudeY * 0.5)}px`;
      timebarBg.style.display = 'block';
    }
    // Inner bar
    const barW = Math.max(9, Math.round(totalW - protrudeX * 2));
    timebar.style.width = `${barW}px`;
    timebar.style.height = `${h}px`;
    timebar.style.left = `${minimapLeft + protrudeX}px`;
    timebar.style.bottom = `${bottomVal}px`;
    timebar.style.display = 'block';
    if (timebarFill) timebarFill.style.height = `${h}px`;
    if (timebarCenter) { timebarCenter.style.left = `${Math.round(barW / 2)}px`; timebarCenter.style.height = `${h}px`; }
    if (timebarNight) { timebarNight.style.height = `${h}px`; }
  }

  function updateHealthbarBgSizeAndPos() {
    if (!healthbarBg) return;
    const tileSize = tileSizeRef();
    // Use healthbar metrics (not timebar) for background sizing
    const hHB = Math.max(10, Math.round(0.62 * tileSize));
    // Resource panel outer width: prefer measured width for pixel-perfect match
    let panelOuterW = 0;
    try { if (resourcePanel) panelOuterW = resourcePanel.offsetWidth | 0; } catch {}
    if (!panelOuterW) {
      // Fallback to formula if measurement not available yet
      const panelContentW = Math.max(10, Math.round(4.0 * tileSize));
      const panelPaddingX = 10; // styles.v4.css padding-left/right
      const panelBorderX = 1;   // styles.v4.css border width
      panelOuterW = panelContentW + 2 * panelPaddingX + 2 * panelBorderX;
    }
    // Desired protrusion of black background around green bar
    const bgPadX = Math.max(6, Math.round(tileSize * 0.14));
    const bgPadY = Math.max(6, Math.round(tileSize * 0.18));
    const hbBaseBottom = 12; // bottom-right corner anchor
    healthbarBg.style.width = `${panelOuterW + 2 * bgPadX}px`;
    healthbarBg.style.height = `${hHB + 2 * bgPadY}px`;
    // Shift background right inset left by bgPadX so it protrudes equally on both sides relative to bar
    healthbarBg.style.right = `${12 - bgPadX}px`;
    healthbarBg.style.bottom = `${hbBaseBottom - bgPadY}px`;
    healthbarBg.style.display = 'block';
  }

  function updateHealthbarSizeAndPos() {
    if (!healthbar) return;
    const tileSize = tileSizeRef();
    // Match timebar vertical placement and inner width
    const hHB = Math.max(10, Math.round(0.62 * tileSize));
    // Compute panel outer width so the bar matches the panel above (prefer measurement)
    let panelOuterW = 0;
    try { if (resourcePanel) panelOuterW = resourcePanel.offsetWidth | 0; } catch {}
    if (!panelOuterW) {
      const panelContentW = Math.max(10, Math.round(4.0 * tileSize));
      const panelPaddingX = 10; // styles.v4.css padding-left/right
      const panelBorderX = 1;   // styles.v4.css border width
      panelOuterW = panelContentW + 2 * panelPaddingX + 2 * panelBorderX;
    }
    // Background protrusion (must match bg function)
    const bgPadX = Math.max(6, Math.round(tileSize * 0.14));
    const hbBaseBottom = 12; // bottom-right corner anchor
    // Bar should match the resource panel outer width exactly
    healthbar.style.width = `${Math.max(1, panelOuterW)}px`;
    healthbar.style.height = `${hHB}px`;
    // Align bar with resource panel (same right inset)
    healthbar.style.right = `12px`;
    healthbar.style.bottom = `${hbBaseBottom}px`;
    if (healthbarFill) healthbarFill.style.height = `${hHB}px`;
    if (healthbarLabel) { try { healthbarLabel.style.left = '8px'; healthbarLabel.style.right = 'auto'; } catch {} }
  }

  function updateResourcePanelSizeAndPos() {
    if (!resourcePanel) return;
    const tileSize = tileSizeRef();
    // Match healthbar background horizontal metrics (4 tiles)
    const totalW = Math.max(10, Math.round(4.0 * tileSize));
    const hHB = Math.max(10, Math.round(tileSize * 0.62));
    const protrudeYHB = Math.max(8, Math.round(hHB * 0.50));
    const minimapRight = 12;
    const panelH = Math.max(10, Math.round(2.15 * tileSize));
    const gapRP = Math.max(10, Math.round(tileSize * 0.20));
    // Stack panel directly above healthbar background, anchored to bottom-right corner
    const hbBaseBottom = 12; // healthbar bar bottom
    const hbBgBottom = hbBaseBottom - Math.round(protrudeYHB * 0.5);
    const hbBgHeight = hHB + protrudeYHB;
    const bottom = hbBgBottom + hbBgHeight + gapRP;
    resourcePanel.style.width = `${totalW}px`;
    resourcePanel.style.height = `${panelH}px`;
    resourcePanel.style.right = `${minimapRight}px`;
    resourcePanel.style.bottom = `${bottom}px`;
    resourcePanel.style.display = 'grid';
  }

  function updateInventoryLayout() {
    if (!inventory) return;
    const tileSize = tileSizeRef();
    const slot = Math.max(8, tileSize);
    const gap = Math.max(4, Math.round(tileSize * 0.1));
    const totalW = 7 * slot + 6 * gap;
    inventory.style.width = `${totalW}px`;
    inventory.style.gap = `${gap}px`;
    const bottom = Math.max(4, Math.round(tileSize * 2.0));
    inventory.style.bottom = `${bottom}px`;
    const slots = inventory.querySelectorAll('.inv-slot');
    slots.forEach((el) => { el.style.width = `${slot}px`; el.style.height = `${slot}px`; });
    if (modeToggle) { const toggleW = Math.max(12, Math.round(slot * 0.44)); modeToggle.style.width = `${toggleW}px`; modeToggle.style.height = `${slot}px`; }
  }

  function updateBuildMenuLayout() {
    if (!buildMenu) return;
    const tileSize = tileSizeRef();
    const slot = Math.max(10, Math.round(tileSize * 1.25));
    const gap = Math.max(4, Math.round(tileSize * 0.12));
    const slots = buildMenu.querySelectorAll('.build-slot');
    slots.forEach((el) => { el.style.width = `${slot}px`; el.style.height = `${slot}px`; });
    buildMenu.style.gap = `${gap}px`;
    // Lower the build menu closer to the bottom to create more space from the inventory row above
    const bottom = Math.max(4, Math.round(tileSize * 0.2));
    buildMenu.style.bottom = `${bottom}px`;
    const totalW = 11 * slot + 10 * gap;
    buildMenu.style.width = `${totalW}px`;
    try { updateBuildMenuGating(); } catch {}
  }

  function updateBuildMenuGating() {
    if (!buildMenu) return;
    const slots = buildMenu.querySelectorAll('.build-slot');
    const stashPlaced = !!(isStashPlaced && isStashPlaced());
    slots.forEach((el) => {
      const isStash = el.classList.contains('stash');
      if (!stashPlaced) {
        if (!isStash) {
          el.classList.add('disabled');
          el.setAttribute('aria-disabled', 'true');
          el.style.pointerEvents = 'auto';
          el.style.opacity = '0.45';
          el.style.filter = 'grayscale(1) brightness(0.75)';
        } else {
          el.classList.remove('disabled');
          el.removeAttribute('aria-disabled');
          el.style.pointerEvents = 'auto';
          el.style.opacity = '';
          el.style.filter = '';
        }
      } else {
        if (isStash) {
          el.classList.add('disabled');
          el.setAttribute('aria-disabled', 'true');
          el.style.pointerEvents = 'auto';
          el.style.opacity = '0.45';
          el.style.filter = 'grayscale(1) brightness(0.75)';
        } else {
          el.classList.remove('disabled');
          el.removeAttribute('aria-disabled');
          el.style.pointerEvents = 'auto';
          el.style.opacity = '';
          el.style.filter = '';
        }
      }
    });
    try {
      const disabled = buildMenu.querySelectorAll('.build-slot.disabled').length;
      const total = buildMenu.querySelectorAll('.build-slot').length;
      console.log(`[BuildMenu] Gating applied. stashPlaced=${stashPlaced} disabled=${disabled}/${total}`);
    } catch {}
  }

  function setSelectedBuild(index, hintFn) {
    if (!buildMenu) return;
    const all = Array.from(buildMenu.querySelectorAll('.build-slot'));
    const filtered = all.filter(el => !el.classList.contains('harvester') && !el.classList.contains('stash'));
    const clamped = Math.max(0, Math.min(filtered.length - 1, index | 0));
    const target = filtered[clamped];
    if (!target) return;
    // Gating: require stash first
    if (!(isStashPlaced && isStashPlaced()) && !target.classList.contains('stash')) {
      if (typeof hintFn === 'function') hintFn('Place your Gold Stash first');
      return;
    }
    all.forEach(el => el.classList.remove('selected'));
    target.classList.add('selected');
  }

  function applyMode(next) {
    const nextMode = (next === 'build') ? 'build' : 'combat';
    if (typeof setMode === 'function') setMode(nextMode);
    if (modeToggle) modeToggle.dataset.mode = nextMode;
  }

  return {
    updateTimebarSizeAndPos,
    updateHealthbarSizeAndPos,
    updateHealthbarBgSizeAndPos,
    updateResourcePanelSizeAndPos,
    updateInventoryLayout,
    updateBuildMenuLayout,
    updateBuildMenuGating,
    setSelectedBuild,
    applyMode,
  };
}
