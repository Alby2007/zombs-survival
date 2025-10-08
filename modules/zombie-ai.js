// Advanced AI system for stash-targeting zombies
// Provides intelligent behaviors: projectile avoidance, spacing, pathfinding
import { debug, warn, DEV as LOGGER_DEV } from './logger-enhanced.js';
import { PositionX, PositionY } from './ecs.js';

/**
 * Zombie AI System
 * Manages intelligent behaviors for stash-targeting zombies
 */
export function initZombieAI({ tileSize, getAllProjectiles, queryNearby }) {
  
  // AI Constants
  const PROJECTILE_DETECTION_RADIUS = tileSize * 8; // How far zombies can "see" projectiles
  const PROJECTILE_AVOIDANCE_STRENGTH = 0.7; // How strongly zombies avoid projectiles (0-1)
  const PROJECTILE_THREAT_RADIUS = tileSize * 2; // Danger zone around projectile
  const SPACING_DESIRED_DISTANCE = tileSize * 1.5; // Ideal spacing between zombies
  const SPACING_STRENGTH = 0.3; // How strongly zombies maintain spacing (0-1)
  const LOOK_AHEAD_TIME = 0.5; // Seconds to predict projectile position
  
  /**
   * Calculate avoidance vector for a zombie to dodge projectiles
   * @param {number} zombieX - Zombie X position
   * @param {number} zombieY - Zombie Y position
   * @param {number} zombieVelX - Zombie X velocity (for prediction)
   * @param {number} zombieVelY - Zombie Y velocity (for prediction)
   * @returns {{x: number, y: number, threat: number}} Avoidance vector and threat level
   */
  function calculateProjectileAvoidance(zombieX, zombieY, zombieVelX = 0, zombieVelY = 0) {
    if (!getAllProjectiles || typeof getAllProjectiles !== 'function') {
      if (LOGGER_DEV) {
        console.warn('[ZombieAI] getAllProjectiles is not available');
      }
      return { x: 0, y: 0, threat: 0 };
    }
    
    const projectiles = getAllProjectiles();
    if (!projectiles || projectiles.length === 0) {
      return { x: 0, y: 0, threat: 0 };
    }
    
    if (LOGGER_DEV && projectiles.length > 0) {
      debug(`[ZombieAI] Checking ${projectiles.length} projectiles for avoidance`);
    }
    
    let avoidX = 0;
    let avoidY = 0;
    let maxThreat = 0;
    let threatsDetected = 0;
    
    // Predict zombie position
    const futureZombieX = zombieX + zombieVelX * LOOK_AHEAD_TIME;
    const futureZombieY = zombieY + zombieVelY * LOOK_AHEAD_TIME;
    
    for (const proj of projectiles) {
      if (!proj || !proj.active) continue;
      
      const projX = proj.x;
      const projY = proj.y;
      
      // Check if projectile is within detection range
      const distToProj = Math.hypot(zombieX - projX, zombieY - projY);
      if (distToProj > PROJECTILE_DETECTION_RADIUS) continue;
      
      // Predict projectile position based on velocity
      const projVelX = proj.vx || 0;
      const projVelY = proj.vy || 0;
      const futureProjX = projX + projVelX * LOOK_AHEAD_TIME;
      const futureProjY = projY + projVelY * LOOK_AHEAD_TIME;
      
      // Check distance to predicted collision point
      const futureDist = Math.hypot(futureZombieX - futureProjX, futureZombieY - futureProjY);
      
      // Calculate threat level (higher when closer and moving toward zombie)
      const threatRadius = PROJECTILE_THREAT_RADIUS;
      if (futureDist < threatRadius) {
        const threatLevel = 1 - (futureDist / threatRadius);
        maxThreat = Math.max(maxThreat, threatLevel);
        threatsDetected++;
        
        // Calculate avoidance vector (perpendicular to projectile direction)
        const toProjX = zombieX - projX;
        const toProjY = zombieY - projY;
        const toProjDist = Math.hypot(toProjX, toProjY) || 0.0001;
        
        // Move perpendicular to projectile trajectory
        const projSpeed = Math.hypot(projVelX, projVelY);
        if (projSpeed > 1) {
          // Move perpendicular to projectile direction
          const projDirX = projVelX / projSpeed;
          const projDirY = projVelY / projSpeed;
          const perpX = -projDirY; // Perpendicular
          const perpY = projDirX;
          
          // Choose perpendicular direction that moves away from projectile
          const dot = perpX * toProjX + perpY * toProjY;
          const sign = dot >= 0 ? 1 : -1;
          
          avoidX += perpX * sign * threatLevel;
          avoidY += perpY * sign * threatLevel;
        } else {
          // Projectile is slow/stationary, just move away from it
          avoidX += (toProjX / toProjDist) * threatLevel;
          avoidY += (toProjY / toProjDist) * threatLevel;
        }
      }
    }
    
    // Normalize avoidance vector
    if (threatsDetected > 0) {
      const avoidMag = Math.hypot(avoidX, avoidY);
      if (avoidMag > 0.01) {
        avoidX = (avoidX / avoidMag) * PROJECTILE_AVOIDANCE_STRENGTH;
        avoidY = (avoidY / avoidMag) * PROJECTILE_AVOIDANCE_STRENGTH;
      }
      
      if (LOGGER_DEV && maxThreat > 0.5) {
        debug(`[ZombieAI] Detected ${threatsDetected} projectile threats, max threat: ${maxThreat.toFixed(2)}`);
      }
    }
    
    return { x: avoidX, y: avoidY, threat: maxThreat };
  }
  
  /**
   * Calculate spacing vector to maintain distance from other zombies
   * @param {number} eid - This zombie's entity ID
   * @param {number} zombieX - Zombie X position
   * @param {number} zombieY - Zombie Y position
   * @returns {{x: number, y: number, crowded: boolean}} Spacing vector and crowded status
   */
  function calculateSpacingBehavior(eid, zombieX, zombieY) {
    if (!queryNearby || typeof queryNearby !== 'function') {
      return { x: 0, y: 0, crowded: false };
    }
    
    const nearby = queryNearby(zombieX, zombieY, SPACING_DESIRED_DISTANCE * 2);
    if (!Array.isArray(nearby) || nearby.length === 0) {
      return { x: 0, y: 0, crowded: false };
    }
    
    let spacingX = 0;
    let spacingY = 0;
    let zombieCount = 0;
    
    for (const entry of nearby) {
      if (!entry || entry.eid === eid) continue;
      const kind = entry.kind;
      
      // Only avoid other zombies
      if (kind !== 'zombie') continue;
      
      const otherX = entry.x ?? PositionX.get(entry.eid);
      const otherY = entry.y ?? PositionY.get(entry.eid);
      if (typeof otherX !== 'number' || typeof otherY !== 'number') continue;
      
      const dx = zombieX - otherX;
      const dy = zombieY - otherY;
      const dist = Math.hypot(dx, dy);
      
      if (dist < SPACING_DESIRED_DISTANCE && dist > 0.01) {
        const spacingForce = (SPACING_DESIRED_DISTANCE - dist) / SPACING_DESIRED_DISTANCE;
        spacingX += (dx / dist) * spacingForce;
        spacingY += (dy / dist) * spacingForce;
        zombieCount++;
      }
    }
    
    // Average and apply spacing strength
    if (zombieCount > 0) {
      spacingX = (spacingX / zombieCount) * SPACING_STRENGTH;
      spacingY = (spacingY / zombieCount) * SPACING_STRENGTH;
    }
    
    return { 
      x: spacingX, 
      y: spacingY, 
      crowded: zombieCount > 3 
    };
  }
  
  /**
   * Calculate AI-driven movement adjustment for a stash zombie
   * Combines projectile avoidance and spacing behavior
   * @param {number} eid - Zombie entity ID
   * @param {number} x - Current X position
   * @param {number} y - Current Y position
   * @param {number} targetX - Target X position
   * @param {number} targetY - Target Y position
   * @param {number} velX - Current X velocity
   * @param {number} velY - Current Y velocity
   * @returns {{adjustX: number, adjustY: number, threat: number, crowded: boolean}}
   */
  function calculateAIAdjustment(eid, x, y, targetX, targetY, velX = 0, velY = 0) {
    // Calculate projectile avoidance
    const avoidance = calculateProjectileAvoidance(x, y, velX, velY);
    
    // Calculate spacing behavior
    const spacing = calculateSpacingBehavior(eid, x, y);
    
    // Combine behaviors
    let adjustX = avoidance.x + spacing.x;
    let adjustY = avoidance.y + spacing.y;
    
    // Normalize combined vector to prevent excessive adjustment
    const adjustMag = Math.hypot(adjustX, adjustY);
    const maxAdjust = 0.8; // Maximum adjustment strength
    if (adjustMag > maxAdjust) {
      adjustX = (adjustX / adjustMag) * maxAdjust;
      adjustY = (adjustY / adjustMag) * maxAdjust;
    }
    
    return {
      adjustX,
      adjustY,
      threat: avoidance.threat,
      crowded: spacing.crowded
    };
  }
  
  /**
   * Apply AI adjustment to zombie movement direction
   * @param {number} ux - Current unit direction X
   * @param {number} uy - Current unit direction Y
   * @param {number} adjustX - AI adjustment X
   * @param {number} adjustY - AI adjustment Y
   * @returns {{ux: number, uy: number}} Adjusted unit direction
   */
  function applyAIToMovement(ux, uy, adjustX, adjustY) {
    // Blend original direction with AI adjustment
    let newUx = ux + adjustX;
    let newUy = uy + adjustY;
    
    // Re-normalize to maintain movement speed
    const newMag = Math.hypot(newUx, newUy);
    if (newMag > 0.01) {
      newUx /= newMag;
      newUy /= newMag;
    } else {
      // Fallback to original direction if adjustment cancels out movement
      newUx = ux;
      newUy = uy;
    }
    
    return { ux: newUx, uy: newUy };
  }
  
  return {
    calculateAIAdjustment,
    applyAIToMovement,
    calculateProjectileAvoidance,
    calculateSpacingBehavior
  };
}
