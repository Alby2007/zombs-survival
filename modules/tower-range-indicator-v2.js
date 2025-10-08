/**
 * Tower Range Indicator System V2 - OPTIMIZED
 * 
 * Performance improvements:
 * - CSS transforms instead of left/top (GPU accelerated)
 * - Cached tower stats (range, kind, tier)
 * - No setTimeout callbacks
 * - Batched DOM updates via requestAnimationFrame
 * - Pre-built tooltip strings
 * 
 * API is 100% backward compatible with tower-range-indicator.js
 */

import { Has, PositionX, PositionY, TypeKind, BuildingTier } from './ecs.js';
import { getBuildingTierStats } from './buildings/index.js';

export function initTowerRangeIndicator(ctx = {}) {
  const {
    gameMap = null,
    getWorldX = () => 0,
    getWorldY = () => 0,
    getTileSize = () => 40,
    getPlayerPosition = null,
  } = ctx;

  let rangeOverlay = null;
  let currentTowerEid = null;
  
  // Cached tower data
  let cachedRange = 0;
  let cachedTooltipText = '';
  let pendingUpdate = false;

  /**
   * Create the range overlay element (uses CSS transforms for performance)
   */
  function createRangeOverlay() {
    if (rangeOverlay) return rangeOverlay;

    rangeOverlay = document.createElement('div');
    rangeOverlay.className = 'tower-range-indicator';
    rangeOverlay.style.cssText = `
      position: absolute;
      left: 0;
      top: 0;
      pointer-events: none;
      border-radius: 50%;
      border: 3px solid rgba(255, 220, 0, 0.8);
      background: radial-gradient(circle, rgba(255, 220, 0, 0.15) 0%, rgba(255, 220, 0, 0.08) 50%, transparent 100%);
      box-shadow: 0 0 25px rgba(255, 220, 0, 0.5), inset 0 0 25px rgba(255, 220, 0, 0.25);
      transform-origin: center center;
      transition: opacity 0.2s ease-in-out;
      opacity: 0;
      z-index: 100;
      will-change: transform;
    `;
    
    // Add range info tooltip
    const tooltip = document.createElement('div');
    tooltip.className = 'tower-range-tooltip';
    tooltip.style.cssText = `
      position: absolute;
      top: -35px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(0, 0, 0, 0.85);
      color: white;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
      border: 1px solid rgba(255, 255, 255, 0.2);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    `;
    rangeOverlay.appendChild(tooltip);

    if (gameMap) {
      gameMap.appendChild(rangeOverlay);
    }

    return rangeOverlay;
  }

  /**
   * Get tower's current range and cache it
   */
  function cacheTowerData(towerEid) {
    const kind = TypeKind.get(towerEid);
    const tier = BuildingTier.get(towerEid) || 1;
    const tierStats = getBuildingTierStats(kind, tier);
    const range = tierStats ? tierStats.range : 300;
    
    cachedRange = range;
    
    // Pre-build tooltip string
    const tileSize = getTileSize();
    const rangeInTiles = Math.round(range / tileSize * 10) / 10;
    const kindName = kind.charAt(0).toUpperCase() + kind.slice(1);
    cachedTooltipText = `${kindName} T${tier} • Range: ${rangeInTiles} tiles (${range}px)`;
  }

  /**
   * Update position using CSS transform (GPU accelerated)
   */
  function updateTransform() {
    if (!currentTowerEid || !rangeOverlay) return;

    const towerX = PositionX.get(currentTowerEid);
    const towerY = PositionY.get(currentTowerEid);

    if (typeof towerX !== 'number' || typeof towerY !== 'number') {
      hideRange();
      return;
    }
    
    // Auto-hide if player is too far from tower
    if (getPlayerPosition) {
      const playerPos = getPlayerPosition();
      if (playerPos) {
        const dx = towerX - playerPos.x;
        const dy = towerY - playerPos.y;
        const distance = Math.hypot(dx, dy);
        const MAX_RANGE_DISTANCE = 400; // Hide range indicator if player is 400px away
        
        if (distance > MAX_RANGE_DISTANCE) {
          hideRange();
          return;
        }
      }
    }

    const worldX = getWorldX();
    const worldY = getWorldY();
    const screenX = towerX - worldX;
    const screenY = towerY - worldY;

    // Use transform for GPU acceleration (much faster than left/top)
    rangeOverlay.style.transform = `translate(${screenX}px, ${screenY}px) translate(-50%, -50%)`;
  }

  /**
   * Show range indicator for a tower
   */
  function showRange(towerEid) {
    if (!towerEid || !Has.Tower || !Has.Tower.has(towerEid)) return;

    // If clicking the same tower, hide it
    if (currentTowerEid === towerEid) {
      hideRange();
      return;
    }

    const overlay = createRangeOverlay();
    
    // Cache tower data
    cacheTowerData(towerEid);
    
    const towerX = PositionX.get(towerEid);
    const towerY = PositionY.get(towerEid);

    if (typeof towerX !== 'number' || typeof towerY !== 'number') return;

    // If switching to a different tower, instant hide
    const switchingTowers = currentTowerEid !== null && currentTowerEid !== towerEid;
    if (switchingTowers) {
      overlay.style.transition = 'none';
      overlay.style.opacity = '0';
    }

    currentTowerEid = towerEid;

    // Size is diameter (2 * range) - set once
    const diameter = cachedRange * 2;
    overlay.style.width = `${diameter}px`;
    overlay.style.height = `${diameter}px`;

    // Update tooltip text (pre-cached)
    const tooltip = overlay.querySelector('.tower-range-tooltip');
    if (tooltip) {
      tooltip.textContent = cachedTooltipText;
    }

    // Position using transform (GPU accelerated)
    updateTransform();

    // Re-enable transitions and show with fade-in
    if (switchingTowers) {
      void overlay.offsetHeight; // Force reflow
      overlay.style.transition = 'opacity 0.2s ease-in-out';
    }
    
    overlay.style.opacity = '1';
  }

  /**
   * Hide range indicator
   */
  function hideRange() {
    if (!rangeOverlay) return;
    
    // Clear tower tracking
    currentTowerEid = null;
    cachedRange = 0;
    cachedTooltipText = '';
    
    // Fade out
    rangeOverlay.style.transition = 'opacity 0.2s ease-in-out';
    rangeOverlay.style.opacity = '0';
  }

  /**
   * Update range indicator position (call on camera move)
   * Uses requestAnimationFrame batching for smooth updates
   */
  function updatePosition() {
    if (!currentTowerEid || !rangeOverlay) return;

    // Batch updates using RAF (only schedule one at a time)
    if (!pendingUpdate) {
      pendingUpdate = true;
      requestAnimationFrame(() => {
        updateTransform();
        pendingUpdate = false;
      });
    }
  }

  /**
   * Check if a tower was clicked
   */
  function handleClick(x, y) {
    if (!Has.Tower) return false;

    const worldX = getWorldX();
    const worldY = getWorldY();
    const clickWorldX = worldX + x;
    const clickWorldY = worldY + y;

    // Find clicked tower
    for (const towerEid of Has.Tower) {
      const towerX = PositionX.get(towerEid);
      const towerY = PositionY.get(towerEid);

      if (typeof towerX !== 'number' || typeof towerY !== 'number') continue;

      // Check if click is within tower bounds (2x2 tile building)
      const tileSize = getTileSize();
      const buildingSize = tileSize * 2;
      const halfSize = buildingSize / 2;

      const dx = Math.abs(clickWorldX - towerX);
      const dy = Math.abs(clickWorldY - towerY);

      if (dx < halfSize && dy < halfSize) {
        showRange(towerEid);
        return true;
      }
    }

    return false;
  }

  /**
   * Clear range indicator when tower is destroyed
   */
  function onTowerDestroyed(towerEid) {
    if (currentTowerEid === towerEid) {
      hideRange();
    }
  }

  /**
   * Get currently selected tower
   */
  function getSelectedTower() {
    return currentTowerEid;
  }

  return {
    showRange,
    hideRange,
    updatePosition,
    handleClick,
    onTowerDestroyed,
    getSelectedTower,
  };
}
