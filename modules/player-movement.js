// Player Movement & Collision System Module
// Handles player movement physics and collision resolution

import * as CONST from './constants.js';
import { guardCall, debug } from './logger-enhanced.js';

/**
 * Create the player movement system
 * @param {Object} deps - Dependencies
 * @returns {Object} Movement system API
 */
export function createPlayerMovementSystem(deps) {
  const {
    tileSize,
    gameMap,
    getPlayerWorldX,
    getPlayerWorldY,
    setPlayerWorldX,
    setPlayerWorldY,
    getWorldX,
    getWorldY,
    setWorldX,
    setWorldY,
    inputDir,
    getBaseSpeedPps,
    lastMoveDir,
    getGlideActive,
    setGlideActive,
    getGlideEndTime,
    getGlideStartSpeedPps,
    DeathRespawnSystem,
    getCollisionHash,
    Has,
    ColliderCoreR,
    PositionX,
    PositionY,
    TypeKind,
    SpriteEl,
    Camera,
    TowerRangeIndicator,
    perfSystem,
    LOGGER_DEV
  } = deps;

  /**
   * Resolve soft collisions against ECS colliders
   * Buildings: solid collision (0% penetration)
   * Nature: soft collision (12% penetration allowed)
   * OPTIMIZED: Uses spatial hash for nearby entity queries
   * @param {number} px - Player X position
   * @param {number} py - Player Y position
   * @returns {{x: number, y: number}} Resolved position
   */
  function resolveSoftCollisions(px, py) {
    const colliderCount = Has.Collider ? Has.Collider.size : 0;
    if (!Has.Collider || colliderCount === 0) {
      return { x: px, y: py };
    }
    
    perfSystem.start('collision');
    const collisionStart = performance.now();
    
    let x = px, y = py;
    const checkRadius = tileSize * 8; // Only check entities within 8 tiles
    
    for (let iter = 0; iter < 2; iter++) { // two passes to reduce tunneling
      // Use spatial hash for O(1) proximity queries (no fallback - always efficient!)
      const collisionHash = getCollisionHash();
      const nearby = collisionHash ? collisionHash.query(x, y, checkRadius) : [];
      
      // Process only nearby entities (spatial hash optimization)
      for (const entry of nearby) {
        const eid = entry.eid;
        const core = ColliderCoreR.get(eid);
        const ex = PositionX.get(eid);
        const ey = PositionY.get(eid);
        const kind = TypeKind.get(eid);
        
        // Defensive checks: skip invalid entities
        if (typeof core !== 'number' || typeof ex !== 'number' || typeof ey !== 'number') continue;
        if (!kind) continue; // Skip entities without type (corrupted data)
        
        const isBuilding = kind !== 'tree' && kind !== 'stone';
        const isZombie = kind === 'zombie';
        const isInvisibleBarrier = kind === 'invisible-barrier';
        // Doors and slow traps are passable for players (zombies collide with doors, slow traps slow zombies)
        const isDoor = kind === 'door';
        const isSlowTrap = kind === 'slowtrap';
        
        // Check if this is an OOB border tree (100% collision, no penetration)
        const el = SpriteEl.get(eid);
        const isOOBTree = kind === 'tree' && el?.dataset?.isOOB === 'true';
        
        // Buildings & zombies & invisible barriers: solid collision (0% penetration). 
        // OOB border trees: solid collision (0% penetration).
        // Regular nature: soft collision (12% penetration). 
        // Doors & slow traps: 100% passable for players
        const allowPen = (isDoor || isSlowTrap) ? 1 : ((isBuilding || isOOBTree || isInvisibleBarrier) ? 0 : CONST.ALLOW_PEN_FRAC);
        
        const dx = x - ex;
        const dy = y - ey;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const required = Math.max(1, (core + CONST.PLAYER_CORE_R) * (1 - allowPen));
        if (dist < required) {
          const push = (required - dist);
          const ux = dx / dist, uy = dy / dist;
          x += ux * push;
          y += uy * push;
          
          // Debug: log zombie collisions
          if (LOGGER_DEV && isZombie && push > 0.1) {
            debug(`[Collision] Zombie collision: dist=${dist.toFixed(1)}, required=${required.toFixed(1)}, push=${push.toFixed(1)}, core=${core}`);
          }
        }
      }
    }
    
    perfSystem.record('collisionTime', performance.now() - collisionStart);
    perfSystem.end('collision');
    return { x, y };
  }

  /**
   * Step player movement with collision resolution
   * @param {number} now - Current timestamp
   * @param {number} dt - Delta time in seconds
   */
  function stepMovement(now, dt) {
    if (!dt || dt === 0) {
      return;
    }
    
    // Don't allow movement when dead
    if (DeathRespawnSystem && DeathRespawnSystem.isDead && DeathRespawnSystem.isDead()) {
      if (LOGGER_DEV) debug('[Movement] Skipped - player is dead');
      return;
    }
    
    let vx = 0, vy = 0;
    const anyInput = (inputDir.x !== 0 || inputDir.y !== 0);
    const baseSpeed = getBaseSpeedPps(); // Get live value
    
    if (LOGGER_DEV && anyInput) {
      debug(`[Movement] Input detected: dir=(${inputDir.x}, ${inputDir.y}), speed=${baseSpeed}`);
    }
    
    if (anyInput) {
      // Normalize diagonal movement to prevent faster diagonal speed
      let dirX = inputDir.x;
      let dirY = inputDir.y;
      const magnitude = Math.sqrt(dirX * dirX + dirY * dirY);
      if (magnitude > 0) {
        dirX /= magnitude;
        dirY /= magnitude;
      }
      vx = dirX * baseSpeed;
      vy = dirY * baseSpeed;
      lastMoveDir.x = dirX; lastMoveDir.y = dirY;
      setGlideActive(false);
    } else if (getGlideActive()) {
      const t = Math.max(0, getGlideEndTime() - now) / CONST.GLIDE_DURATION_MS; // 1..0
      if (t <= 0) {
        setGlideActive(false);
      } else {
        const factor = 1 - (1 - t) * (1 - t); // easeOutQuad
        const speed = getGlideStartSpeedPps() * factor;
        vx = lastMoveDir.x * speed;
        vy = lastMoveDir.y * speed;
      }
    }
    const dx = vx * dt;
    const dy = vy * dt;
    // Always update camera position, even if player is at boundary
    // Allow player to move slightly beyond world edge so camera can show OOB
    const worldW = CONST.WORLD_COLS * tileSize;
    const worldH = CONST.WORLD_ROWS * tileSize;
    const viewW = gameMap.clientWidth;
    const viewH = gameMap.clientHeight;
    const overscroll = Math.min(viewW, viewH) * 0.5; // 50% of smaller viewport dimension - enough to see OOB
    // Desired position before collision
    const desiredX = getPlayerWorldX() + dx;
    const desiredY = getPlayerWorldY() + dy;
    // Clamp to world bounds with overscroll
    const clampedX = Math.max(-overscroll, Math.min(worldW + overscroll, desiredX));
    const clampedY = Math.max(-overscroll, Math.min(worldH + overscroll, desiredY));
    // Resolve collisions with trees/stones and invisible barriers
    const resolved = resolveSoftCollisions(clampedX, clampedY);
    
    setPlayerWorldX(resolved.x);
    setPlayerWorldY(resolved.y);
    // Camera follows player, can show beyond world to reveal OOB
    setWorldX(resolved.x - viewW / 2);
    setWorldY(resolved.y - viewH / 2);
    Camera.clampCamera();
    Camera.updateEntitiesTransform();
    
    // Update tower range indicator position if visible
    if (TowerRangeIndicator) {
      guardCall(TowerRangeIndicator, 'updatePosition');
    }
  }

  return {
    stepMovement,
    resolveSoftCollisions
  };
}
