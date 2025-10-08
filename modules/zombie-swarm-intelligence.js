// Zombie Swarm Intelligence System
// Provides group coordination, tactical behaviors, and emergent intelligence
import { debug, warn, DEV as LOGGER_DEV } from './logger-enhanced.js';
import { PositionX, PositionY, TypeKind } from './ecs.js';
import { ZombieClass, ZombieTier, ZombieTargetX, ZombieTargetY } from './zombie-system.js';

/**
 * Swarm Intelligence System
 * Makes zombies coordinate, share information, and exhibit team behaviors
 */
export function initZombieSwarmIntelligence({ tileSize, queryNearby }) {
  
  // Swarm Intelligence Constants
  const SWARM_COMMUNICATION_RADIUS = tileSize * 6; // How far zombies can "communicate"
  const SWARM_ROLE_UPDATE_INTERVAL = 2000; // Update roles every 2 seconds
  const FLANKING_DISTANCE = tileSize * 4; // Distance to flank from target
  const DANGER_MEMORY_DURATION = 10000; // Remember dangerous areas for 10 seconds
  const COHESION_STRENGTH = 0.2; // Pull toward group center
  const SEPARATION_MIN_DISTANCE = tileSize * 2; // Desired spacing in swarm
  const ALIGNMENT_STRENGTH = 0.15; // Match velocity with nearby zombies
  
  // Shared swarm knowledge
  const dangerZones = []; // Areas to avoid (high damage, traps, etc.)
  const swarmGroups = new Map(); // groupId -> {leader, members, center, target}
  const zombieRoles = new Map(); // eid -> 'scout' | 'flanker' | 'frontal' | 'support'
  const zombieGroups = new Map(); // eid -> groupId
  const zombieVelocities = new Map(); // eid -> {vx, vy} for alignment
  
  let lastRoleUpdate = 0;
  
  /**
   * Register a danger zone (high damage area, trap, etc.)
   */
  function registerDangerZone(x, y, radius, duration = DANGER_MEMORY_DURATION) {
    dangerZones.push({
      x, y, radius,
      expiresAt: performance.now() + duration,
      severity: 1.0
    });
    
    if (LOGGER_DEV) {
      debug(`[SwarmAI] Danger zone registered at (${Math.round(x)}, ${Math.round(y)}) radius ${radius}px`);
    }
  }
  
  /**
   * Clean up expired danger zones
   */
  function updateDangerZones() {
    const now = performance.now();
    for (let i = dangerZones.length - 1; i >= 0; i--) {
      if (dangerZones[i].expiresAt < now) {
        dangerZones.splice(i, 1);
      }
    }
  }
  
  /**
   * Check if a position is in a danger zone
   */
  function getDangerLevel(x, y) {
    let maxDanger = 0;
    for (const zone of dangerZones) {
      const dist = Math.hypot(x - zone.x, y - zone.y);
      if (dist < zone.radius) {
        const danger = zone.severity * (1 - dist / zone.radius);
        maxDanger = Math.max(maxDanger, danger);
      }
    }
    return maxDanger;
  }
  
  /**
   * Form swarm groups - zombies heading to same target form a group
   */
  function formSwarmGroups(zombieEntities) {
    swarmGroups.clear();
    zombieGroups.clear();
    
    const processed = new Set();
    let groupId = 0;
    
    for (const eid of zombieEntities) {
      if (processed.has(eid)) continue;
      
      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      const targetX = ZombieTargetX.get(eid);
      const targetY = ZombieTargetY.get(eid);
      const zombieClass = ZombieClass.get(eid);
      
      if (typeof x !== 'number' || typeof targetX !== 'number') continue;
      
      // Find nearby zombies with same target
      const groupMembers = [eid];
      const nearby = queryNearby(x, y, SWARM_COMMUNICATION_RADIUS);
      
      if (Array.isArray(nearby)) {
        for (const entry of nearby) {
          if (!entry || processed.has(entry.eid)) continue;
          const kind = entry.kind || TypeKind.get(entry.eid);
          if (kind !== 'zombie') continue;
          
          const otherClass = ZombieClass.get(entry.eid);
          if (otherClass !== zombieClass) continue; // Only group same class
          
          const otherTargetX = ZombieTargetX.get(entry.eid);
          const otherTargetY = ZombieTargetY.get(entry.eid);
          
          if (typeof otherTargetX === 'number' && typeof otherTargetY === 'number') {
            const targetDist = Math.hypot(targetX - otherTargetX, targetY - otherTargetY);
            if (targetDist < tileSize * 3) { // Same target (within 3 tiles)
              groupMembers.push(entry.eid);
              processed.add(entry.eid);
            }
          }
        }
      }
      
      processed.add(eid);
      
      // Create group if multiple members
      if (groupMembers.length > 1) {
        const groupData = {
          id: groupId,
          members: groupMembers,
          leader: groupMembers[0], // First zombie is leader
          targetX,
          targetY,
          centerX: x,
          centerY: y,
          class: zombieClass
        };
        
        swarmGroups.set(groupId, groupData);
        for (const member of groupMembers) {
          zombieGroups.set(member, groupId);
        }
        
        groupId++;
      }
    }
    
    if (LOGGER_DEV && swarmGroups.size > 0) {
      debug(`[SwarmAI] Formed ${swarmGroups.size} swarm groups`);
    }
  }
  
  /**
   * Assign tactical roles to zombies in a group
   */
  function assignSwarmRoles(groupId) {
    const group = swarmGroups.get(groupId);
    if (!group) return;
    
    const { members, targetX, targetY } = group;
    
    // Calculate group center
    let centerX = 0, centerY = 0;
    for (const eid of members) {
      centerX += PositionX.get(eid) || 0;
      centerY += PositionY.get(eid) || 0;
    }
    centerX /= members.length;
    centerY /= members.length;
    
    group.centerX = centerX;
    group.centerY = centerY;
    
    // Assign roles based on position and tier
    for (let i = 0; i < members.length; i++) {
      const eid = members[i];
      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      const tier = ZombieTier.get(eid) || 1;
      
      // Calculate angle to target from group center
      const angleToTarget = Math.atan2(targetY - centerY, targetX - centerX);
      const angleFromCenter = Math.atan2(y - centerY, x - centerX);
      const angleDiff = Math.abs(angleToTarget - angleFromCenter);
      
      // Assign roles
      if (members.length < 3) {
        // Small groups: everyone attacks
        zombieRoles.set(eid, 'frontal');
      } else if (i === 0) {
        // Leader/Scout: first zombie leads
        zombieRoles.set(eid, 'scout');
      } else if (tier >= 3) {
        // High tier: frontal assault
        zombieRoles.set(eid, 'frontal');
      } else if (angleDiff > Math.PI / 3) {
        // Zombies on sides: flankers
        zombieRoles.set(eid, 'flanker');
      } else {
        // Support from behind
        zombieRoles.set(eid, 'support');
      }
    }
  }
  
  /**
   * Calculate cohesion force - pull toward group center
   */
  function calculateCohesion(eid, groupId) {
    const group = swarmGroups.get(groupId);
    if (!group) return { x: 0, y: 0 };
    
    const x = PositionX.get(eid);
    const y = PositionY.get(eid);
    
    const dx = group.centerX - x;
    const dy = group.centerY - y;
    const dist = Math.hypot(dx, dy);
    
    if (dist < 0.01) return { x: 0, y: 0 };
    
    return {
      x: (dx / dist) * COHESION_STRENGTH,
      y: (dy / dist) * COHESION_STRENGTH
    };
  }
  
  /**
   * Calculate alignment force - match velocity with nearby zombies
   */
  function calculateAlignment(eid, groupId) {
    const group = swarmGroups.get(groupId);
    if (!group) return { x: 0, y: 0 };
    
    const myVel = zombieVelocities.get(eid) || { vx: 0, vy: 0 };
    let avgVx = 0, avgVy = 0, count = 0;
    
    for (const otherEid of group.members) {
      if (otherEid === eid) continue;
      const vel = zombieVelocities.get(otherEid);
      if (vel) {
        avgVx += vel.vx;
        avgVy += vel.vy;
        count++;
      }
    }
    
    if (count === 0) return { x: 0, y: 0 };
    
    avgVx /= count;
    avgVy /= count;
    
    return {
      x: (avgVx - myVel.vx) * ALIGNMENT_STRENGTH,
      y: (avgVy - myVel.vy) * ALIGNMENT_STRENGTH
    };
  }
  
  /**
   * Calculate tactical positioning based on role
   */
  function calculateTacticalPosition(eid, role, groupId) {
    const group = swarmGroups.get(groupId);
    if (!group) return { x: 0, y: 0 };
    
    const x = PositionX.get(eid);
    const y = PositionY.get(eid);
    const { targetX, targetY, centerX, centerY } = group;
    
    // Direction to target from group center
    const toTargetX = targetX - centerX;
    const toTargetY = targetY - centerY;
    const toTargetDist = Math.hypot(toTargetX, toTargetY);
    
    if (toTargetDist < 0.01) return { x: 0, y: 0 };
    
    const toTargetNormX = toTargetX / toTargetDist;
    const toTargetNormY = toTargetY / toTargetDist;
    
    let desiredX = targetX;
    let desiredY = targetY;
    
    switch (role) {
      case 'scout':
        // Scouts go ahead of group
        desiredX = centerX + toTargetNormX * (toTargetDist * 0.7);
        desiredY = centerY + toTargetNormY * (toTargetDist * 0.7);
        break;
        
      case 'flanker':
        // Flankers move to sides
        const perpX = -toTargetNormY;
        const perpY = toTargetNormX;
        const side = (eid % 2 === 0) ? 1 : -1; // Alternate sides
        desiredX = centerX + toTargetNormX * (toTargetDist * 0.5) + perpX * side * FLANKING_DISTANCE;
        desiredY = centerY + toTargetNormY * (toTargetDist * 0.5) + perpY * side * FLANKING_DISTANCE;
        break;
        
      case 'support':
        // Support stays behind
        desiredX = centerX + toTargetNormX * (toTargetDist * 0.3);
        desiredY = centerY + toTargetNormY * (toTargetDist * 0.3);
        break;
        
      case 'frontal':
      default:
        // Direct assault
        desiredX = targetX;
        desiredY = targetY;
        break;
    }
    
    // Calculate direction toward desired position
    const dx = desiredX - x;
    const dy = desiredY - y;
    const dist = Math.hypot(dx, dy);
    
    if (dist < 0.01) return { x: 0, y: 0 };
    
    // Gentle pull toward tactical position (20% strength)
    return {
      x: (dx / dist) * 0.2,
      y: (dy / dist) * 0.2
    };
  }
  
  /**
   * Calculate danger avoidance force
   */
  function calculateDangerAvoidance(x, y) {
    let avoidX = 0, avoidY = 0;
    
    for (const zone of dangerZones) {
      const dx = x - zone.x;
      const dy = y - zone.y;
      const dist = Math.hypot(dx, dy);
      
      if (dist < zone.radius * 1.5) {
        const danger = zone.severity * (1 - dist / (zone.radius * 1.5));
        avoidX += (dx / dist) * danger * 0.5;
        avoidY += (dy / dist) * danger * 0.5;
      }
    }
    
    return { x: avoidX, y: avoidY };
  }
  
  /**
   * Update zombie velocity tracking
   */
  function updateVelocity(eid, vx, vy) {
    zombieVelocities.set(eid, { vx, vy });
  }
  
  /**
   * Main swarm AI calculation for a zombie
   */
  function calculateSwarmBehavior(eid, x, y, targetX, targetY, currentVelX = 0, currentVelY = 0) {
    // Update velocity tracking
    updateVelocity(eid, currentVelX, currentVelY);
    
    // Check if zombie is part of a swarm
    const groupId = zombieGroups.get(eid);
    if (groupId === undefined) {
      // Solo zombie - just avoid danger
      const danger = calculateDangerAvoidance(x, y);
      return {
        adjustX: danger.x,
        adjustY: danger.y,
        role: 'solo',
        groupSize: 1,
        inDanger: getDangerLevel(x, y) > 0.3
      };
    }
    
    // Get role
    const role = zombieRoles.get(eid) || 'frontal';
    const group = swarmGroups.get(groupId);
    
    // Calculate swarm forces
    const cohesion = calculateCohesion(eid, groupId);
    const alignment = calculateAlignment(eid, groupId);
    const tactical = calculateTacticalPosition(eid, role, groupId);
    const danger = calculateDangerAvoidance(x, y);
    
    // Combine forces with priorities
    let adjustX = 0;
    let adjustY = 0;
    
    // Danger avoidance is highest priority
    adjustX += danger.x * 1.5;
    adjustY += danger.y * 1.5;
    
    // Tactical positioning (role-based)
    adjustX += tactical.x * 1.0;
    adjustY += tactical.y * 1.0;
    
    // Cohesion (stay with group)
    adjustX += cohesion.x * 0.8;
    adjustY += cohesion.y * 0.8;
    
    // Alignment (move together)
    adjustX += alignment.x * 0.6;
    adjustY += alignment.y * 0.6;
    
    // Normalize to prevent excessive adjustment
    const adjustMag = Math.hypot(adjustX, adjustY);
    const maxAdjust = 0.6;
    if (adjustMag > maxAdjust) {
      adjustX = (adjustX / adjustMag) * maxAdjust;
      adjustY = (adjustY / adjustMag) * maxAdjust;
    }
    
    return {
      adjustX,
      adjustY,
      role,
      groupSize: group ? group.members.length : 1,
      inDanger: getDangerLevel(x, y) > 0.3,
      groupId
    };
  }
  
  /**
   * Update swarm intelligence (call once per frame)
   */
  function update(zombieEntities, dt) {
    const now = performance.now();
    
    // Clean up expired danger zones
    updateDangerZones();
    
    // Update roles periodically
    if (now - lastRoleUpdate > SWARM_ROLE_UPDATE_INTERVAL) {
      formSwarmGroups(zombieEntities);
      
      for (const [groupId, group] of swarmGroups.entries()) {
        assignSwarmRoles(groupId);
      }
      
      lastRoleUpdate = now;
    }
  }
  
  return {
    calculateSwarmBehavior,
    update,
    registerDangerZone,
    getDangerLevel,
    getRole: (eid) => zombieRoles.get(eid) || 'solo',
    getGroupSize: (eid) => {
      const groupId = zombieGroups.get(eid);
      if (groupId === undefined) return 1;
      const group = swarmGroups.get(groupId);
      return group ? group.members.length : 1;
    },
    getSwarmGroups: () => swarmGroups,
    updateVelocity
  };
}
