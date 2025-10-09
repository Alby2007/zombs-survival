// Viewport Culling System Module
// Optimizes rendering by hiding off-screen entities

import { isInViewport } from './performance-system.js';

/**
 * Create the viewport culling system
 * @param {Object} deps - Dependencies
 * @returns {Object} Culling system API
 */
export function createViewportCullingSystem(deps) {
  const {
    tileSize,
    getWorldX,
    getWorldY,
    gameMap,
    natureNodes,
    perfSystem
  } = deps;

  // State
  let visibleNatureNodes = new Set();
  let lastCullTime = 0;
  const CULL_INTERVAL_MS = 100; // Cull every 100ms instead of every frame

  /**
   * Cull off-screen entities to improve performance
   * @param {number} now - Current timestamp
   */
  function cullEntities(now) {
    if (now - lastCullTime < CULL_INTERVAL_MS) return;
    lastCullTime = now;
    
    perfSystem.start('culling');
    const cullStart = performance.now();
    
    const worldX = getWorldX();
    const worldY = getWorldY();
    const viewW = gameMap.clientWidth;
    const viewH = gameMap.clientHeight;
    const margin = tileSize * 3; // 3-tile margin for smooth transitions
    
    visibleNatureNodes.clear();
    
    for (const n of natureNodes) {
      const size = n.size || tileSize * 2;
      const visible = isInViewport(n.x, n.y, size, worldX, worldY, viewW, viewH, margin);
      
      if (visible) {
        visibleNatureNodes.add(n);
        if (n.el.style.display !== 'block') {
          n.el.style.display = 'block';
        }
      } else {
        if (n.el.style.display !== 'none') {
          n.el.style.display = 'none';
        }
      }
    }
    
    perfSystem.record('cullTime', performance.now() - cullStart);
    perfSystem.end('culling');
  }

  return {
    cullEntities,
    getVisibleNatureNodes: () => visibleNatureNodes
  };
}
