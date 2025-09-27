// Minimap 20-zone overlay (4x5)
(function () {
  function ensureMinimapZones() {
    const minimap = document.getElementById('minimap');
    if (!minimap) return;
    if (minimap.querySelector('#minimap-zones')) return; // already exists

    const cols = 4;
    const rows = 5;

    const container = document.createElement('div');
    container.id = 'minimap-zones';
    container.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    container.style.gridTemplateRows = `repeat(${rows}, 1fr)`;

    const total = cols * rows;
    for (let i = 0; i < total; i++) {
      const cell = document.createElement('div');
      cell.className = 'minimap-zone';
      const label = document.createElement('div');
      label.className = 'minimap-zone-label';
      label.textContent = String(i + 1); // row-major numbering
      cell.appendChild(label);
      container.appendChild(cell);
    }

    // Insert above dot so the grid is visible; keep pointer-events disabled via CSS
    minimap.appendChild(container);
  }

  function onReady(fn) {
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      setTimeout(fn, 0);
    } else {
      document.addEventListener('DOMContentLoaded', fn, { once: true });
    }
  }

  onReady(() => {
    ensureMinimapZones();

    // React to #minimap being resized by the game (tile size changes) using ResizeObserver
    const minimap = document.getElementById('minimap');
    if (minimap && 'ResizeObserver' in window) {
      const ro = new ResizeObserver(() => {
        // The overlay uses inset:0 to stretch; no action needed other than ensuring it exists
        ensureMinimapZones();
      });
      ro.observe(minimap);
    }
  });
})();
