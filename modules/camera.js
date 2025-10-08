// Camera positioning and clamping utilities
// Extracted from app.js for better maintainability

/**
 * Create a camera controller for managing camera position and transforms
 * @param {Object} ctx - Configuration context
 * @param {number} [ctx.WORLD_COLS=408] - World width in tiles
 * @param {number} [ctx.WORLD_ROWS=408] - World height in tiles
 * @param {Function} ctx.getWorldX - Get current camera X position
 * @param {Function} ctx.getWorldY - Get current camera Y position
 * @param {Function} ctx.setWorldX - Set camera X position
 * @param {Function} ctx.setWorldY - Set camera Y position
 * @param {Function} ctx.getPlayerWorldX - Get player X position
 * @param {Function} ctx.getPlayerWorldY - Get player Y position
 * @param {Function} ctx.getTileSize - Get current tile size
 * @param {Function} ctx.getGameMap - Get game map DOM element
 * @param {Function} ctx.getEntitiesEl - Get entities container DOM element
 * @returns {Object} Camera controller with clamp, center, and update methods
 */
export function createCameraController(ctx = {}) {
  const {
    WORLD_COLS = 408,
    WORLD_ROWS = 408,
    getWorldX = () => 0,
    getWorldY = () => 0,
    setWorldX = () => {},
    setWorldY = () => {},
    getPlayerWorldX = () => 0,
    getPlayerWorldY = () => 0,
    getTileSize = () => 40,
    getGameMap = () => null,
    getEntitiesEl = () => null,
  } = ctx;

  /**
   * Clamp camera to allow overscroll beyond world boundaries
   * Allows 50% viewport overscroll to show OOB areas
   */
  function clampCamera() {
    const gameMap = getGameMap();
    if (!gameMap) return;
    
    const worldX = getWorldX();
    const worldY = getWorldY();
    const tileSize = getTileSize();
    const viewW = gameMap.clientWidth;
    const viewH = gameMap.clientHeight;
    const worldW = WORLD_COLS * tileSize;
    const worldH = WORLD_ROWS * tileSize;
    
    // Grass texture has 24-tile horizontal offset (doubled for 2x map), so add that to horizontal bounds
    const horizontalOffset = 24 * tileSize;
    
    // Allow camera to extend beyond world to show OOB
    const overscroll = Math.min(viewW, viewH) * 0.5; // Match player overscroll
    const minX = -overscroll - horizontalOffset;  // Extend left by offset
    const minY = -overscroll;
    const maxX = Math.max(0, worldW - viewW) + overscroll - horizontalOffset;  // Extend right by offset
    const maxY = Math.max(0, worldH - viewH) + overscroll;
    
    const clampedX = Math.max(minX, Math.min(maxX, worldX));
    const clampedY = Math.max(minY, Math.min(maxY, worldY));
    
    setWorldX(clampedX);
    setWorldY(clampedY);
  }

  /**
   * Center camera on player position and update entities transform
   * Automatically clamps camera and updates DOM transforms
   */
  function centerCameraOnPlayer() {
    const gameMap = getGameMap();
    const entitiesEl = getEntitiesEl();
    if (!gameMap) return;
    
    const playerWorldX = getPlayerWorldX();
    const playerWorldY = getPlayerWorldY();
    const viewW = gameMap.clientWidth;
    const viewH = gameMap.clientHeight;
    
    // Center camera on player
    setWorldX(playerWorldX - viewW / 2);
    setWorldY(playerWorldY - viewH / 2);
    clampCamera();
    
    // Update entities layer transform
    if (entitiesEl) {
      const worldX = getWorldX();
      const worldY = getWorldY();
      const tx = Math.round(-worldX);
      const ty = Math.round(-worldY);
      entitiesEl.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
    }
  }

  /**
   * Update entities layer position based on current camera
   * Uses translate3d() for GPU acceleration and rounded pixels to prevent subpixel jitter
   */
  function updateEntitiesTransform() {
    const entitiesEl = getEntitiesEl();
    if (!entitiesEl) {
      console.warn('[Camera] No entitiesEl found!');
      return;
    }
    
    const worldX = getWorldX();
    const worldY = getWorldY();
    const tx = Math.round(-worldX);
    const ty = Math.round(-worldY);
    entitiesEl.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
  }

  return {
    clampCamera,
    centerCameraOnPlayer,
    updateEntitiesTransform,
  };
}
