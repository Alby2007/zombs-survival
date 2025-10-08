/**
 * Tower Range Indicator System
 * Shows visual range circles when towers are clicked
 */

import { Has, PositionX, PositionY, TypeKind, BuildingTier } from './ecs.js';
import { getBuildingTierStats } from './buildings/index.js';

export function initTowerRangeIndicator(ctx = {}) {
  const {
    gameMap = null,
    getWorldX = () => 0,
    getWorldY = () => 0,
    getTileSize = () => 40,
  } = ctx;

  let rangeOverlay = null;
  let currentTowerEid = null;

  /**
   * Create the range overlay element
   */
  function createRangeOverlay() {
    if (rangeOverlay) return rangeOverlay;

    rangeOverlay = document.createElement('div');
    rangeOverlay.className = 'tower-range-indicator';
    rangeOverlay.style.cssText = `
      position: absolute;
      pointer-events: none;
      border-radius: 50%;
      border: 3px solid rgba(255, 220, 0, 0.8);
      background: radial-gradient(circle, rgba(255, 220, 0, 0.15) 0%, rgba(255, 220, 0, 0.08) 50%, transparent 100%);
      box-shadow: 0 0 25px rgba(255, 220, 0, 0.5), inset 0 0 25px rgba(255, 220, 0, 0.25);
      transform: translate(-50%, -50%);
      transition: opacity 0.2s ease-in-out;
      opacity: 0;
      z-index: 100;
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
   * Get tower's current range based on type and tier
   */
  function getTowerRange(towerEid) {
    const kind = TypeKind.get(towerEid);
    const tier = BuildingTier.get(towerEid) || 1;
    const tierStats = getBuildingTierStats(kind, tier);
    return tierStats ? tierStats.range : 300;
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
    const range = getTowerRange(towerEid);
    const towerX = PositionX.get(towerEid);
    const towerY = PositionY.get(towerEid);

    if (typeof towerX !== 'number' || typeof towerY !== 'number') return;

    // If switching to a different tower, instantly hide and reposition
    const switchingTowers = currentTowerEid !== null && currentTowerEid !== towerEid;
    if (switchingTowers) {
      // Disable transitions temporarily
      overlay.style.transition = 'none';
      overlay.style.opacity = '0';
    }

    currentTowerEid = towerEid;

    // Calculate screen position
    const worldX = getWorldX();
    const worldY = getWorldY();
    const screenX = towerX - worldX;
    const screenY = towerY - worldY;

    // Size is diameter (2 * range)
    const diameter = range * 2;

    // Position and size the overlay (without transition)
    overlay.style.left = `${screenX}px`;
    overlay.style.top = `${screenY}px`;
    overlay.style.width = `${diameter}px`;
    overlay.style.height = `${diameter}px`;

    // Get tower info
    const kind = TypeKind.get(towerEid);
    const tier = BuildingTier.get(towerEid) || 1;

    // Update tooltip text
    const tileSize = getTileSize();
    const rangeInTiles = Math.round(range / tileSize * 10) / 10;
    const tooltip = overlay.querySelector('.tower-range-tooltip');
    if (tooltip) {
      const kindName = kind.charAt(0).toUpperCase() + kind.slice(1);
      tooltip.textContent = `${kindName} T${tier} • Range: ${rangeInTiles} tiles (${range}px)`;
    }

    // Re-enable transitions and show with fade-in
    if (switchingTowers) {
      // Force reflow to apply the instant position change
      void overlay.offsetHeight;
      overlay.style.transition = 'opacity 0.2s ease-in-out';
    }
    
    overlay.style.opacity = '1';
  }

  /**
   * Hide range indicator
   */
  function hideRange() {
    if (!rangeOverlay) return;
    
    // Freeze position immediately - disable ALL transitions first
    rangeOverlay.style.transition = 'none';
    
    // Force reflow to apply the transition:none immediately
    void rangeOverlay.offsetHeight;
    
    // Clear tower tracking to prevent updatePosition() from running
    currentTowerEid = null;
    
    // Re-enable ONLY opacity transition (position stays frozen)
    rangeOverlay.style.transition = 'opacity 0.2s ease-in-out';
    
    // Fade out (position won't move)
    rangeOverlay.style.opacity = '0';
  }

  /**
   * Update range indicator position (call on camera move)
   */
  function updatePosition() {
    if (!currentTowerEid || !rangeOverlay) return;

    const towerX = PositionX.get(currentTowerEid);
    const towerY = PositionY.get(currentTowerEid);

    if (typeof towerX !== 'number' || typeof towerY !== 'number') {
      hideRange();
      return;
    }

    const worldX = getWorldX();
    const worldY = getWorldY();
    const screenX = towerX - worldX;
    const screenY = towerY - worldY;

    // Disable transitions for smooth camera following (no animation lag)
    rangeOverlay.style.transition = 'none';
    rangeOverlay.style.left = `${screenX}px`;
    rangeOverlay.style.top = `${screenY}px`;
    
    // Re-enable opacity transition only (not position)
    // Use setTimeout to avoid reflow issues
    setTimeout(() => {
      if (rangeOverlay) {
        rangeOverlay.style.transition = 'opacity 0.2s ease-in-out';
      }
    }, 0);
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

      // Check if click is within tower bounds (assume 2x2 tile building)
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
