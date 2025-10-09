// Grid 17 Border Defense System Module
// Manages T9 zombie spawners that guard the Grid 17 exclusion zone borders

import * as CONST from './constants.js';
import { debug } from './logger-enhanced.js';
import { GameEvents } from './event-bus.js';

/**
 * Create the Grid 17 Border Defense System
 * @param {Object} deps - Dependencies
 * @returns {Object} Grid 17 defense API
 */
export function createGrid17BorderDefense(deps) {
  const {
    tileSize,
    getPlayerWorldX,
    getPlayerWorldY,
    getGameStarted,
    ZombieSystem,
    eventBus,
    LOGGER_DEV
  } = deps;

  // Constants
  const GRID17_ZOMBIE_COUNT = 5;
  const GRID17_ZOMBIE_TIER = 9; // T9 (max tier)
  const GRID17_SPAWN_DISTANCE = tileSize * 25; // 25 tiles for first spawn
  const GRID17_RESPAWN_DISTANCE = tileSize * 10; // 10 tiles for respawn (closer!)
  const GRID17_RESPAWN_DELAY = 3000; // 3 second delay before respawn check
  const GRID17_ZOMBIE_SPREAD = 400; // Spread distance around player position
  const GRID17_BUFFER = tileSize * 15; // 15 tiles buffer zone
  const GRID17_TOP_BORDER_Y = 28700; // Custom top border Y position

  // State
  let grid17ZombieEids = new Set(); // Track spawned zombie entity IDs (using Set for O(1) operations)
  let grid17LastSpawnTime = 0;
  let grid17AllDefeated = false; // Cache defeated state to avoid polling

  /**
   * Check if player entered Grid 17 exclusion zone and spawn guardian zombies
   */
  function checkGrid17ExclusionZone() {
    if (!getGameStarted()) return;
    
    const playerWorldX = getPlayerWorldX();
    const playerWorldY = getPlayerWorldY();
    
    // Grid 17 exclusion zone parameters (must match spawnNatureNodes)
    const worldW = CONST.WORLD_COLS * tileSize;
    const worldH = CONST.WORLD_ROWS * tileSize;
    const GRID_BUFFER = tileSize * 15; // 15 tiles buffer
    const minimapCols = 4;
    const gridCellW = worldW / minimapCols;
    const grid17Top = 28700;
    const grid17Bottom = worldH;
    const rightBorderX = gridCellW;
    
    // Check if player is in exclusion zone
    const distToRightBorder = Math.abs(playerWorldX - rightBorderX);
    const distToTopBorder = Math.abs(playerWorldY - grid17Top);
    
    const inRightBorderZone = distToRightBorder <= GRID_BUFFER && 
                               playerWorldY >= grid17Top - GRID_BUFFER && 
                               playerWorldY <= grid17Bottom;
    
    const inTopBorderZone = distToTopBorder <= GRID_BUFFER && 
                            playerWorldX >= 0 && 
                            playerWorldX <= gridCellW + GRID_BUFFER;
    
    // Check respawn conditions
    const now = Date.now();
    const canRespawn = now - grid17LastSpawnTime > GRID17_RESPAWN_DELAY;
    
    // Respawn logic (using cached defeated state instead of polling)
    const shouldSpawn = (inRightBorderZone || inTopBorderZone) && 
                        (grid17ZombieEids.size === 0 || (grid17AllDefeated && canRespawn));
    
    if (shouldSpawn) {
      
      // Determine spawn distance: 25 tiles for first spawn, 10 tiles for respawn
      const isRespawn = grid17ZombieEids.size > 0;
      const spawnDist = isRespawn ? GRID17_RESPAWN_DISTANCE : GRID17_SPAWN_DISTANCE;
      
      // Spawn zombies in front of the border the player crossed (on player's side)
      let spawnPositions = [];
      
      if (inRightBorderZone) {
        // Player crossed RIGHT border from the LEFT, spawn zombies to the LEFT of border
        if (LOGGER_DEV) debug(`[Grid17] Player ${isRespawn ? 'still in' : 'entered'} RIGHT border zone at (${Math.round(playerWorldX)}, ${Math.round(playerWorldY)})`);
        const spawnX = rightBorderX - spawnDist; // 25 tiles (first) or 10 tiles (respawn)
        const spawnYMin = Math.max(grid17Top, playerWorldY - GRID17_ZOMBIE_SPREAD);
        const spawnYMax = Math.min(grid17Bottom, playerWorldY + GRID17_ZOMBIE_SPREAD);
        
        for (let i = 0; i < GRID17_ZOMBIE_COUNT; i++) {
          const spawnY = spawnYMin + (i / (GRID17_ZOMBIE_COUNT - 1)) * (spawnYMax - spawnYMin);
          spawnPositions.push({ x: spawnX, y: spawnY });
        }
      } else if (inTopBorderZone) {
        // Player crossed TOP border from ABOVE, spawn zombies ABOVE the border
        if (LOGGER_DEV) debug(`[Grid17] Player ${isRespawn ? 'still in' : 'entered'} TOP border zone at (${Math.round(playerWorldX)}, ${Math.round(playerWorldY)})`);
        const spawnY = grid17Top - spawnDist; // 25 tiles (first) or 10 tiles (respawn)
        const spawnXMin = Math.max(0, playerWorldX - GRID17_ZOMBIE_SPREAD);
        const spawnXMax = Math.min(gridCellW, playerWorldX + GRID17_ZOMBIE_SPREAD);
        
        for (let i = 0; i < GRID17_ZOMBIE_COUNT; i++) {
          const spawnX = spawnXMin + (i / (GRID17_ZOMBIE_COUNT - 1)) * (spawnXMax - spawnXMin);
          spawnPositions.push({ x: spawnX, y: spawnY });
        }
      }
      
      // Spawn T9 green player-targeting zombies
      if (LOGGER_DEV) debug(`[Grid17] ${isRespawn ? 'Respawning' : 'Spawning'} ${GRID17_ZOMBIE_COUNT} T9 zombies (${isRespawn ? '10' : '25'} tiles away)`);
      
      grid17ZombieEids.clear(); // Clear old EIDs
      grid17AllDefeated = false; // Reset defeated flag
      
      for (const pos of spawnPositions) {
        const eid = ZombieSystem.spawnZombie(pos.x, pos.y, 'player', 'green', GRID17_ZOMBIE_TIER, 'border', { gridCell: 17 });
        grid17ZombieEids.add(eid);
        if (LOGGER_DEV) debug(`[Grid17] ${isRespawn ? 'Respawned' : 'Spawned'} T9 zombie eid=${eid} at (${Math.round(pos.x)}, ${Math.round(pos.y)})`);
      }
      
      grid17LastSpawnTime = now;
    }
    
    // If player left the zone and all zombies are dead, reset for next entry
    if (!inRightBorderZone && !inTopBorderZone && grid17AllDefeated) {
      grid17ZombieEids.clear();
      grid17AllDefeated = false;
    }
  }

  /**
   * Handle zombie death event to track Grid 17 squad
   * @param {Object} data - Death event data with eid
   */
  function onZombieDeath(data) {
    if (data && data.eid && grid17ZombieEids.has(data.eid)) {
      grid17ZombieEids.delete(data.eid);
      if (grid17ZombieEids.size === 0) {
        grid17AllDefeated = true;
        if (LOGGER_DEV) debug('[Grid17] All zombies defeated!');
      }
    }
  }

  // Listen to zombie death events
  eventBus.on(GameEvents.ZOMBIE_DEATH, onZombieDeath);

  return {
    checkGrid17ExclusionZone,
    getActiveZombieCount: () => grid17ZombieEids.size,
    isAllDefeated: () => grid17AllDefeated
  };
}
