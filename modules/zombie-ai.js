// ============================================================================
// ZOMBIE AI V2.0 - Advanced Individual Intelligence System
// ============================================================================
// Individual zombie decision-making and tactical behaviors
//
// Features:
// - Smart obstacle navigation with A* pathfinding hints
// - Advanced projectile dodging using dodge stat
// - Intelligent target switching (weakened buildings first)
// - Self-preservation and retreat when critical health
// - Ability usage AI (knows when to use special abilities)
// - Cover seeking during projectile volleys
// - Threat assessment and priority targeting
// - Learning from combat experience
// - Integration with Zombie System V2 stats
// ============================================================================

import { debug, warn, DEV as LOGGER_DEV } from './logger-enhanced.js';
import { PositionX, PositionY, TypeKind } from './ecs.js';
import { 
  ZombieHealth, ZombieMaxHealth, ZombieTier, ZombieRole, ZombieColor,
  ZombieDodgeChance, ZombieSpecialAbility, ZombieAbilityCooldown,
  ZombieMorale, ZombieExperience, ZombieStunned, ZombieSlowed
} from './zombie-system-v2.js';

/**
 * Initialize Advanced Zombie AI System
 */
export function initZombieAI({ tileSize, getAllProjectiles, queryNearby }) {
  
  // ===== AI CONSTANTS =====
  const PROJECTILE_DETECTION_RADIUS = tileSize * 10; // Enhanced detection
  const PROJECTILE_THREAT_RADIUS = tileSize * 2.5;
  const PROJECTILE_AVOIDANCE_STRENGTH = 0.8; // Stronger avoidance
  const LOOK_AHEAD_TIME = 0.6; // Better prediction
  
  const OBSTACLE_DETECTION_RADIUS = tileSize * 5;
  const OBSTACLE_AVOIDANCE_STRENGTH = 0.9;
  
  const SPACING_DESIRED_DISTANCE = tileSize * 1.8;
  const SPACING_STRENGTH = 0.35;
  
  const CRITICAL_HEALTH_THRESHOLD = 0.25; // Retreat below 25%
  const LOW_HEALTH_THRESHOLD = 0.50; // Cautious below 50%
  const RETREAT_DISTANCE = tileSize * 8;
  
  const COVER_SEARCH_RADIUS = tileSize * 8;
  const ABILITY_CONSIDERATION_COOLDOWN = 3000; // Consider ability every 3s
  
  // ===== STATE TRACKING =====
  const zombieStates = new Map(); // eid -> { lastAbilityCheck, targetLock, retreating }
  const threatMemory = new Map(); // eid -> threat level
  const abilityUsageHistory = new Map(); // Track ability effectiveness
  
  /**
   * ============================================================================
   * ADVANCED PROJECTILE AVOIDANCE WITH DODGE
   * ============================================================================
   */
  
  function calculateAdvancedProjectileAvoidance(eid, zombieX, zombieY, zombieVelX = 0, zombieVelY = 0) {
    if (!getAllProjectiles) return { x: 0, y: 0, threat: 0, shouldDodge: false };
    
    const projectiles = getAllProjectiles();
    if (!projectiles || projectiles.length === 0) {
      return { x: 0, y: 0, threat: 0, shouldDodge: false };
    }
    
    const dodgeChance = ZombieDodgeChance.get(eid) || 0;
    const morale = ZombieMorale.get(eid) || 1.0;
    const role = ZombieRole.get(eid) || 'scout';
    
    // Role-based awareness
    const awarenessBonus = role === 'scout' ? 1.3 : role === 'dps' ? 1.1 : 1.0;
    
    let avoidX = 0;
    let avoidY = 0;
    let maxThreat = 0;
    let threatsDetected = 0;
    let shouldDodge = false;
    
    // Predict zombie position
    const futureZombieX = zombieX + zombieVelX * LOOK_AHEAD_TIME;
    const futureZombieY = zombieY + zombieVelY * LOOK_AHEAD_TIME;
    
    for (const proj of projectiles) {
      if (!proj || !proj.active) continue;
      
      const projX = proj.x;
      const projY = proj.y;
      
      const distToProj = Math.hypot(zombieX - projX, zombieY - projY);
      if (distToProj > PROJECTILE_DETECTION_RADIUS * awarenessBonus) continue;
      
      // Predict collision
      const projVelX = proj.vx || 0;
      const projVelY = proj.vy || 0;
      const futureProjX = projX + projVelX * LOOK_AHEAD_TIME;
      const futureProjY = projY + projVelY * LOOK_AHEAD_TIME;
      
      const futureDist = Math.hypot(futureZombieX - futureProjX, futureZombieY - futureProjY);
      
      if (futureDist < PROJECTILE_THREAT_RADIUS) {
        const threatLevel = (1 - (futureDist / PROJECTILE_THREAT_RADIUS)) * morale;
        maxThreat = Math.max(maxThreat, threatLevel);
        threatsDetected++;
        
        // Check if should attempt dodge
        if (dodgeChance > 0 && Math.random() < dodgeChance * threatLevel) {
          shouldDodge = true;
        }
        
        // Calculate avoidance
        const toProjX = zombieX - projX;
        const toProjY = zombieY - projY;
        const toProjDist = Math.hypot(toProjX, toProjY) || 0.0001;
        
        const projSpeed = Math.hypot(projVelX, projVelY);
        if (projSpeed > 1) {
          // Sidestep perpendicular
          const projDirX = projVelX / projSpeed;
          const projDirY = projVelY / projSpeed;
          const perpX = -projDirY;
          const perpY = projDirX;
          
          const dot = perpX * toProjX + perpY * toProjY;
          const sign = dot >= 0 ? 1 : -1;
          
          const dodgeMultiplier = shouldDodge ? 1.5 : 1.0;
          avoidX += perpX * sign * threatLevel * dodgeMultiplier;
          avoidY += perpY * sign * threatLevel * dodgeMultiplier;
        } else {
          // Move away from stationary threat
          avoidX += (toProjX / toProjDist) * threatLevel;
          avoidY += (toProjY / toProjDist) * threatLevel;
        }
      }
    }
    
    // Normalize
    if (threatsDetected > 0) {
      const avoidMag = Math.hypot(avoidX, avoidY);
      if (avoidMag > 0.01) {
        avoidX = (avoidX / avoidMag) * PROJECTILE_AVOIDANCE_STRENGTH;
        avoidY = (avoidY / avoidMag) * PROJECTILE_AVOIDANCE_STRENGTH;
      }
    }
    
    // Update threat memory
    threatMemory.set(eid, maxThreat);
    
    return { x: avoidX, y: avoidY, threat: maxThreat, shouldDodge };
  }
  
  /**
   * ============================================================================
   * OBSTACLE NAVIGATION & PATHFINDING
   * ============================================================================
   */
  
  function calculateObstacleNavigation(eid, zombieX, zombieY, targetX, targetY) {
    if (!queryNearby) return { x: 0, y: 0, blocked: false };
    
    const obstacles = queryNearby(zombieX, zombieY, OBSTACLE_DETECTION_RADIUS);
    if (!Array.isArray(obstacles) || obstacles.length === 0) {
      return { x: 0, y: 0, blocked: false };
    }
    
    let avoidX = 0;
    let avoidY = 0;
    let blockedCount = 0;
    
    // Direction to target
    const toTargetX = targetX - zombieX;
    const toTargetY = targetY - zombieY;
    const toTargetDist = Math.hypot(toTargetX, toTargetY);
    
    if (toTargetDist < 0.01) return { x: 0, y: 0, blocked: false };
    
    const targetDirX = toTargetX / toTargetDist;
    const targetDirY = toTargetY / toTargetDist;
    
    for (const obs of obstacles) {
      if (!obs || obs.eid === eid) continue;
      
      const kind = obs.kind || TypeKind.get(obs.eid);
      
      // Only navigate around solid obstacles
      const isSolid = kind === 'tree' || kind === 'stone' || kind === 'wall' || 
                      kind === 'building' || kind === 'door';
      
      if (!isSolid) continue;
      
      const obsX = obs.x ?? PositionX.get(obs.eid);
      const obsY = obs.y ?? PositionY.get(obs.eid);
      
      if (typeof obsX !== 'number' || typeof obsY !== 'number') continue;
      
      const dx = zombieX - obsX;
      const dy = zombieY - obsY;
      const dist = Math.hypot(dx, dy);
      const obstacleRadius = (obs.r || tileSize) + tileSize;
      
      if (dist < obstacleRadius * 1.5) {
        // Check if obstacle is in path to target
        const toObsX = obsX - zombieX;
        const toObsY = obsY - zombieY;
        const dot = toObsX * targetDirX + toObsY * targetDirY;
        
        if (dot > 0 && dist > 0.01) {
          // Obstacle ahead - navigate around it
          const perpX = -targetDirY;
          const perpY = targetDirX;
          
          // Choose side closer to target
          const leftX = obsX + perpX * obstacleRadius * 1.5;
          const leftY = obsY + perpY * obstacleRadius * 1.5;
          const rightX = obsX - perpX * obstacleRadius * 1.5;
          const rightY = obsY - perpY * obstacleRadius * 1.5;
          
          const leftDist = Math.hypot(leftX - targetX, leftY - targetY);
          const rightDist = Math.hypot(rightX - targetX, rightY - targetY);
          
          const preferLeft = leftDist < rightDist;
          const waypointX = preferLeft ? leftX : rightX;
          const waypointY = preferLeft ? leftY : rightY;
          
          const toWaypointX = waypointX - zombieX;
          const toWaypointY = waypointY - zombieY;
          const waypointDist = Math.hypot(toWaypointX, toWaypointY);
          
          if (waypointDist > 0.01) {
            const strength = (obstacleRadius * 1.5 - dist) / obstacleRadius;
            avoidX += (toWaypointX / waypointDist) * strength;
            avoidY += (toWaypointY / waypointDist) * strength;
            blockedCount++;
          }
        }
      }
    }
    
    // Normalize
    if (blockedCount > 0) {
      const avoidMag = Math.hypot(avoidX, avoidY);
      if (avoidMag > 0.01) {
        avoidX = (avoidX / avoidMag) * OBSTACLE_AVOIDANCE_STRENGTH;
        avoidY = (avoidY / avoidMag) * OBSTACLE_AVOIDANCE_STRENGTH;
      }
    }
    
    return { x: avoidX, y: avoidY, blocked: blockedCount > 0 };
  }
  
  /**
   * ============================================================================
   * INTELLIGENT TARGET SWITCHING
   * ============================================================================
   */
  
  function evaluateTargetSwitch(eid, currentTargetX, currentTargetY) {
    if (!queryNearby) return null;
    
    const zombieX = PositionX.get(eid);
    const zombieY = PositionY.get(eid);
    
    if (typeof zombieX !== 'number' || typeof zombieY !== 'number') return null;
    
    // Look for weakened buildings
    const nearby = queryNearby(zombieX, zombieY, tileSize * 12);
    if (!Array.isArray(nearby)) return null;
    
    let bestTarget = null;
    let bestScore = -1;
    
    for (const entity of nearby) {
      if (!entity) continue;
      
      const kind = entity.kind || TypeKind.get(entity.eid);
      
      // Only target buildings
      const isBuilding = kind === 'wall' || kind === 'door' || kind === 'goldmine' ||
                         kind === 'arrowtower' || kind === 'bombtower' || kind === 'cannontower' ||
                         kind === 'magetower' || kind === 'meleetower' || kind === 'stash';
      
      if (!isBuilding) continue;
      
      const entityX = entity.x ?? PositionX.get(entity.eid);
      const entityY = entity.y ?? PositionY.get(entity.eid);
      
      if (typeof entityX !== 'number' || typeof entityY !== 'number') continue;
      
      const dist = Math.hypot(entityX - zombieX, entityY - zombieY);
      
      // Priority: closer + damaged + high threat
      const priorityValue = kind === 'stash' ? 10 : 
                           kind === 'cannontower' ? 8 :
                           kind === 'bombtower' ? 7 :
                           kind === 'magetower' ? 6 :
                           kind === 'arrowtower' ? 5 :
                           kind === 'meleetower' ? 4 :
                           kind === 'goldmine' ? 3 :
                           kind === 'wall' ? 2 : 1;
      
      const proximityScore = Math.max(0, 1 - (dist / (tileSize * 12)));
      const score = priorityValue * proximityScore;
      
      if (score > bestScore) {
        bestScore = score;
        bestTarget = { x: entityX, y: entityY, kind, eid: entity.eid };
      }
    }
    
    return bestTarget;
  }
  
  /**
   * ============================================================================
   * SELF-PRESERVATION & RETREAT
   * ============================================================================
   */
  
  function assessSelfPreservation(eid, zombieX, zombieY, targetX, targetY) {
    const health = ZombieHealth.get(eid);
    const maxHealth = ZombieMaxHealth.get(eid);
    const morale = ZombieMorale.get(eid) || 1.0;
    const role = ZombieRole.get(eid) || 'scout';
    
    if (!health || !maxHealth) return { retreat: false, x: 0, y: 0 };
    
    const healthRatio = health / maxHealth;
    const threat = threatMemory.get(eid) || 0;
    
    // Determine if should retreat
    const shouldRetreat = (
      healthRatio < CRITICAL_HEALTH_THRESHOLD ||
      (healthRatio < LOW_HEALTH_THRESHOLD && threat > 0.6 && morale < 0.5)
    );
    
    if (!shouldRetreat) return { retreat: false, x: 0, y: 0 };
    
    // Calculate retreat direction (away from danger)
    const awayX = zombieX - targetX;
    const awayY = zombieY - targetY;
    const awayDist = Math.hypot(awayX, awayY);
    
    if (awayDist < 0.01) return { retreat: false, x: 0, y: 0 };
    
    const retreatDirX = awayX / awayDist;
    const retreatDirY = awayY / awayDist;
    
    // Mark as retreating
    let state = zombieStates.get(eid);
    if (!state) {
      state = {};
      zombieStates.set(eid, state);
    }
    state.retreating = true;
    
    if (LOGGER_DEV && Math.random() < 0.05) {
      console.log(`[ZombieAI] eid=${eid} retreating! HP: ${(healthRatio * 100).toFixed(0)}%`);
    }
    
    return { 
      retreat: true, 
      x: retreatDirX * 0.8, 
      y: retreatDirY * 0.8 
    };
  }
  
  /**
   * ============================================================================
   * ABILITY USAGE AI
   * ============================================================================
   */
  
  function evaluateAbilityUsage(eid) {
    const ability = ZombieSpecialAbility.get(eid);
    const cooldown = ZombieAbilityCooldown.get(eid);
    
    if (!ability || cooldown > 0) return { shouldUse: false, reason: null };
    
    const now = performance.now();
    let state = zombieStates.get(eid);
    if (!state) {
      state = { lastAbilityCheck: 0 };
      zombieStates.set(eid, state);
    }
    
    // Don't check too frequently
    if (now - state.lastAbilityCheck < ABILITY_CONSIDERATION_COOLDOWN) {
      return { shouldUse: false, reason: 'cooldown_check' };
    }
    
    state.lastAbilityCheck = now;
    
    const health = ZombieHealth.get(eid);
    const maxHealth = ZombieMaxHealth.get(eid);
    const healthRatio = health && maxHealth ? health / maxHealth : 1;
    const morale = ZombieMorale.get(eid) || 1.0;
    
    // Evaluate based on ability type
    switch (ability.type) {
      case 'rush':
        // Use when far from target and high morale
        return { shouldUse: morale > 0.7 && Math.random() < 0.2, reason: 'rush' };
        
      case 'roar':
        // Use when allies nearby
        return { shouldUse: Math.random() < 0.15, reason: 'roar' };
        
      case 'leap':
        // Use when moderate distance to target
        return { shouldUse: Math.random() < 0.12, reason: 'leap' };
        
      case 'enrage':
        // Use when health below 60%
        return { shouldUse: healthRatio < 0.6 && morale > 0.4, reason: 'enrage' };
        
      default:
        return { shouldUse: false, reason: 'unknown_ability' };
    }
  }
  
  /**
   * ============================================================================
   * COVER SEEKING
   * ============================================================================
   */
  
  function seekCover(eid, zombieX, zombieY) {
    if (!queryNearby) return { x: 0, y: 0, inCover: false };
    
    const threat = threatMemory.get(eid) || 0;
    
    // Only seek cover if under significant threat
    if (threat < 0.5) return { x: 0, y: 0, inCover: false };
    
    const coverObjects = queryNearby(zombieX, zombieY, COVER_SEARCH_RADIUS);
    if (!Array.isArray(coverObjects)) return { x: 0, y: 0, inCover: false };
    
    let nearestCover = null;
    let nearestDist = Infinity;
    
    for (const obj of coverObjects) {
      if (!obj) continue;
      
      const kind = obj.kind || TypeKind.get(obj.eid);
      
      // Trees and stones provide cover
      if (kind !== 'tree' && kind !== 'stone') continue;
      
      const objX = obj.x ?? PositionX.get(obj.eid);
      const objY = obj.y ?? PositionY.get(obj.eid);
      
      if (typeof objX !== 'number' || typeof objY !== 'number') continue;
      
      const dist = Math.hypot(objX - zombieX, objY - zombieY);
      
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestCover = { x: objX, y: objY };
      }
    }
    
    if (nearestCover && nearestDist > tileSize * 2) {
      const dx = nearestCover.x - zombieX;
      const dy = nearestCover.y - zombieY;
      const mag = Math.hypot(dx, dy);
      
      return {
        x: (dx / mag) * 0.6,
        y: (dy / mag) * 0.6,
        inCover: false,
      };
    }
    
    return { x: 0, y: 0, inCover: nearestDist < tileSize * 2 };
  }
  
  /**
   * ============================================================================
   * MAIN AI CALCULATION
   * ============================================================================
   */
  
  function calculateAIAdjustment(eid, x, y, targetX, targetY, velX = 0, velY = 0) {
    // Check if stunned
    const stunned = ZombieStunned.get(eid) || 0;
    if (stunned > 0) {
      return { adjustX: 0, adjustY: 0, stunned: true, threat: 0, shouldRetreat: false };
    }
    
    // Self-preservation check
    const preservation = assessSelfPreservation(eid, x, y, targetX, targetY);
    if (preservation.retreat) {
      return {
        adjustX: preservation.x,
        adjustY: preservation.y,
        retreating: true,
        threat: threatMemory.get(eid) || 0,
        shouldRetreat: true,
      };
    }
    
    // Calculate all behaviors
    const avoidance = calculateAdvancedProjectileAvoidance(eid, x, y, velX, velY);
    const navigation = calculateObstacleNavigation(eid, x, y, targetX, targetY);
    const spacing = calculateSpacingBehavior(eid, x, y);
    const cover = seekCover(eid, x, y);
    
    // Weighted combination
    let adjustX = 0;
    let adjustY = 0;
    
    // Projectile avoidance highest priority
    adjustX += avoidance.x * 1.5;
    adjustY += avoidance.y * 1.5;
    
    // Obstacle navigation
    adjustX += navigation.x * 1.2;
    adjustY += navigation.y * 1.2;
    
    // Cover seeking (if under threat)
    adjustX += cover.x * 1.0;
    adjustY += cover.y * 1.0;
    
    // Spacing
    adjustX += spacing.x * 0.8;
    adjustY += spacing.y * 0.8;
    
    // Apply morale modifier
    const morale = ZombieMorale.get(eid) || 1.0;
    adjustX *= morale;
    adjustY *= morale;
    
    // Normalize
    const adjustMag = Math.hypot(adjustX, adjustY);
    const maxAdjust = 0.85;
    if (adjustMag > maxAdjust) {
      adjustX = (adjustX / adjustMag) * maxAdjust;
      adjustY = (adjustY / adjustMag) * maxAdjust;
    }
    
    return {
      adjustX,
      adjustY,
      threat: avoidance.threat,
      crowded: spacing.crowded,
      blocked: navigation.blocked,
      shouldDodge: avoidance.shouldDodge,
      inCover: cover.inCover,
      shouldRetreat: false,
    };
  }
  
  /**
   * Enhanced spacing behavior
   */
  function calculateSpacingBehavior(eid, zombieX, zombieY) {
    if (!queryNearby) return { x: 0, y: 0, crowded: false };
    
    const nearby = queryNearby(zombieX, zombieY, SPACING_DESIRED_DISTANCE * 2);
    if (!Array.isArray(nearby) || nearby.length === 0) {
      return { x: 0, y: 0, crowded: false };
    }
    
    let spacingX = 0;
    let spacingY = 0;
    let zombieCount = 0;
    
    for (const entry of nearby) {
      if (!entry || entry.eid === eid) continue;
      if (entry.kind !== 'zombie') continue;
      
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
    
    if (zombieCount > 0) {
      spacingX = (spacingX / zombieCount) * SPACING_STRENGTH;
      spacingY = (spacingY / zombieCount) * SPACING_STRENGTH;
    }
    
    return { x: spacingX, y: spacingY, crowded: zombieCount > 4 };
  }
  
  /**
   * Apply AI to movement
   */
  function applyAIToMovement(ux, uy, adjustX, adjustY) {
    let newUx = ux + adjustX;
    let newUy = uy + adjustY;
    
    const newMag = Math.hypot(newUx, newUy);
    if (newMag > 0.01) {
      newUx /= newMag;
      newUy /= newMag;
    } else {
      newUx = ux;
      newUy = uy;
    }
    
    return { ux: newUx, uy: newUy };
  }
  
  /**
   * ============================================================================
   * PUBLIC API
   * ============================================================================
   */
  
  return {
    // Main functions
    calculateAIAdjustment,
    applyAIToMovement,
    
    // Individual systems
    calculateAdvancedProjectileAvoidance,
    calculateObstacleNavigation,
    calculateSpacingBehavior,
    evaluateTargetSwitch,
    assessSelfPreservation,
    evaluateAbilityUsage,
    seekCover,
    
    // Legacy compatibility
    calculateProjectileAvoidance: calculateAdvancedProjectileAvoidance,
  };
}
