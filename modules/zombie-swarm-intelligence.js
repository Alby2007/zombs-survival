// ============================================================================
// ZOMBIE SWARM INTELLIGENCE V2.0 - Advanced Coordination System
// ============================================================================
// Collective intelligence that makes zombie groups act as one organism
//
// Features:
// - Advanced formation morphing (adaptive formations)
// - Cover utilization and tactical positioning
// - Synchronized attacks and flanking maneuvers
// - Pheromone-based communication system
// - Dynamic leader-follower hierarchies
// - Emergent tactical behaviors
// - Threat assessment and priority targeting
// - Wounded ally protection
// - Resource-efficient spatial partitioning
// ============================================================================

import { debug, warn, DEV as LOGGER_DEV } from './logger-enhanced.js';
import { PositionX, PositionY, TypeKind } from './ecs.js';
import { 
  ZombieClass, ZombieTier, ZombieTargetX, ZombieTargetY, ZombieRole,
  ZombieHealth, ZombieMaxHealth, ZombieMorale, ZombieColor
} from './zombie-system-v2.js';

/**
 * Initialize Advanced Swarm Intelligence System
 */
export function initZombieSwarmIntelligence({ tileSize, queryNearby }) {
  
  // ===== SWARM CONSTANTS =====
  const SWARM_COMMUNICATION_RADIUS = tileSize * 8; // Extended range
  const SWARM_UPDATE_INTERVAL = 1500; // Update every 1.5 seconds
  const FLANKING_DISTANCE = tileSize * 5;
  const COVER_DETECTION_RADIUS = tileSize * 6;
  const COVER_EFFECTIVENESS_THRESHOLD = 0.4;
  const PHEROMONE_DECAY_RATE = 0.1; // Per second
  const PHEROMONE_SPREAD_RADIUS = tileSize * 4;
  
  // ===== BOID ALGORITHM PARAMETERS =====
  const COHESION_STRENGTH = 0.25; // Pull to group center
  const SEPARATION_STRENGTH = 0.35; // Push apart
  const ALIGNMENT_STRENGTH = 0.20; // Match velocity
  const SEPARATION_MIN_DISTANCE = tileSize * 2.2;
  const OPTIMAL_SWARM_SIZE = 8; // Target group size
  
  // ===== SWARM STATE =====
  const swarmGroups = new Map(); // groupId -> SwarmGroup
  const zombieGroups = new Map(); // eid -> groupId
  const zombieRoles = new Map(); // eid -> tactical role
  const zombieVelocities = new Map(); // eid -> {vx, vy}
  const leaderHistory = new Map(); // groupId -> leader performance
  
  // ===== PHEROMONE SYSTEM =====
  const pheromoneMap = new Map(); // Spatial grid for pheromones
  const PHEROMONE_TYPES = {
    ATTACK: 'attack',         // Target to attack
    DANGER: 'danger',         // Avoid this area
    REGROUP: 'regroup',       // Meet here
    FLANK_LEFT: 'flank_left', // Flank from left
    FLANK_RIGHT: 'flank_right', // Flank from right
    COVER: 'cover',           // Safe cover position
  };
  
  // ===== DANGER ZONES =====
  const dangerZones = [];
  const DANGER_MEMORY_DURATION = 12000;
  
  // ===== COVER SYSTEM =====
  const knownCoverPositions = new Map(); // coverEid -> {x, y, capacity, occupants}
  const zombieCoverAssignments = new Map(); // eid -> coverEid
  
  let lastUpdate = 0;
  
  /**
   * ============================================================================
   * SWARM GROUP MANAGEMENT
   * ============================================================================
   */
  
  class SwarmGroup {
    constructor(id, leader, members, targetX, targetY, zombieClass) {
      this.id = id;
      this.leader = leader;
      this.members = members;
      this.targetX = targetX;
      this.targetY = targetY;
      this.zombieClass = zombieClass;
      this.centerX = 0;
      this.centerY = 0;
      this.formation = 'standard'; // standard, wedge, line, scattered, defensive
      this.morale = 1.0;
      this.threatLevel = 0;
      this.inCombat = false;
      this.lastFormationChange = 0;
      this.createdAt = performance.now();
      this.cohesionRadius = SWARM_COMMUNICATION_RADIUS;
    }
    
    updateCenter() {
      let sumX = 0, sumY = 0, count = 0;
      for (const eid of this.members) {
        const x = PositionX.get(eid);
        const y = PositionY.get(eid);
        if (typeof x === 'number' && typeof y === 'number') {
          sumX += x;
          sumY += y;
          count++;
        }
      }
      if (count > 0) {
        this.centerX = sumX / count;
        this.centerY = sumY / count;
      }
    }
    
    updateMorale() {
      let totalMorale = 0;
      let count = 0;
      for (const eid of this.members) {
        const morale = ZombieMorale.get(eid);
        if (typeof morale === 'number') {
          totalMorale += morale;
          count++;
        }
      }
      this.morale = count > 0 ? totalMorale / count : 1.0;
    }
    
    assessThreat() {
      // Assess threat based on nearby enemies and danger zones
      let threat = 0;
      for (const eid of this.members) {
        const x = PositionX.get(eid);
        const y = PositionY.get(eid);
        if (x && y) {
          threat += getDangerLevel(x, y);
        }
      }
      this.threatLevel = threat / this.members.length;
    }
    
    shouldMorphFormation() {
      const now = performance.now();
      if (now - this.lastFormationChange < 3000) return false; // Cooldown
      
      // Adaptive formation based on threat and group size
      if (this.threatLevel > 0.6 && this.formation !== 'defensive') {
        return 'defensive';
      }
      if (this.members.length >= 8 && this.formation !== 'wedge') {
        return 'wedge';
      }
      if (this.members.length <= 3 && this.formation !== 'scattered') {
        return 'scattered';
      }
      
      return false;
    }
    
    morphFormation(newFormation) {
      this.formation = newFormation;
      this.lastFormationChange = performance.now();
      
      if (LOGGER_DEV) {
        console.log(`[SwarmAI] Group ${this.id} morphed to ${newFormation} formation`);
      }
    }
  }
  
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
      
      // Find nearby zombies heading to similar target
      const groupMembers = [eid];
      processed.add(eid);
      
      if (queryNearby) {
        const nearby = queryNearby(x, y, SWARM_COMMUNICATION_RADIUS);
        
        if (Array.isArray(nearby)) {
          for (const entry of nearby) {
            if (!entry || processed.has(entry.eid)) continue;
            const kind = entry.kind || TypeKind.get(entry.eid);
            if (kind !== 'zombie') continue;
            
            const otherClass = ZombieClass.get(entry.eid);
            if (otherClass !== zombieClass) continue;
            
            const otherTargetX = ZombieTargetX.get(entry.eid);
            const otherTargetY = ZombieTargetY.get(entry.eid);
            
            if (typeof otherTargetX === 'number' && typeof otherTargetY === 'number') {
              const targetDist = Math.hypot(targetX - otherTargetX, targetY - otherTargetY);
              if (targetDist < tileSize * 4) {
                groupMembers.push(entry.eid);
                processed.add(entry.eid);
              }
            }
          }
        }
      }
      
      // Create group if multiple members
      if (groupMembers.length > 1) {
        // Select leader (highest tier and health)
        const leader = selectGroupLeader(groupMembers);
        
        const group = new SwarmGroup(groupId, leader, groupMembers, targetX, targetY, zombieClass);
        group.updateCenter();
        
        swarmGroups.set(groupId, group);
        for (const member of groupMembers) {
          zombieGroups.set(member, groupId);
        }
        
        groupId++;
      }
    }
    
    if (LOGGER_DEV && swarmGroups.size > 0 && Math.random() < 0.2) {
      console.log(`[SwarmAI] Formed ${swarmGroups.size} swarm groups`);
    }
  }
  
  function selectGroupLeader(members) {
    let bestLeader = members[0];
    let bestScore = 0;
    
    for (const eid of members) {
      const tier = ZombieTier.get(eid) || 1;
      const health = ZombieHealth.get(eid) || 0;
      const maxHealth = ZombieMaxHealth.get(eid) || 1;
      const role = ZombieRole.get(eid) || 'scout';
      
      const healthRatio = health / maxHealth;
      const roleBonus = role === 'elite' ? 2 : role === 'tank' ? 1.5 : 1;
      
      const score = tier * healthRatio * roleBonus;
      
      if (score > bestScore) {
        bestScore = score;
        bestLeader = eid;
      }
    }
    
    return bestLeader;
  }
  
  /**
   * ============================================================================
   * TACTICAL ROLE ASSIGNMENT
   * ============================================================================
   */
  
  function assignAdvancedRoles(groupId) {
    const group = swarmGroups.get(groupId);
    if (!group) return;
    
    const { members, targetX, targetY, centerX, centerY, formation } = group;
    
    // Calculate tactical positions based on formation
    const positions = calculateFormationPositions(formation, members.length, centerX, centerY, targetX, targetY);
    
    members.forEach((eid, index) => {
      const x = PositionX.get(eid);
      const y = PositionY.get(eid);
      const role = ZombieRole.get(eid) || 'scout';
      const tier = ZombieTier.get(eid) || 1;
      
      // Assign tactical role based on base role and formation
      let tacticalRole = 'assault';
      
      if (eid === group.leader) {
        tacticalRole = 'leader';
      } else if (role === 'tank') {
        tacticalRole = 'vanguard';
      } else if (role === 'dps') {
        tacticalRole = 'striker';
      } else if (role === 'scout') {
        tacticalRole = 'flanker';
      } else if (tier >= 7) {
        tacticalRole = 'breacher';
      }
      
      zombieRoles.set(eid, {
        tactical: tacticalRole,
        formation: formation,
        formationPos: positions[index] || { x: centerX, y: centerY },
      });
    });
  }
  
  function calculateFormationPositions(formation, count, centerX, centerY, targetX, targetY) {
    const positions = [];
    const spacing = tileSize * 2;
    
    // Calculate direction to target
    const dx = targetX - centerX;
    const dy = targetY - centerY;
    const angle = Math.atan2(dy, dx);
    
    switch (formation) {
      case 'wedge':
        // V-formation pointing at target
        for (let i = 0; i < count; i++) {
          const row = Math.floor(Math.sqrt(i * 2));
          const col = i - (row * (row + 1)) / 2;
          const offsetX = (col - row / 2) * spacing;
          const offsetY = row * spacing;
          
          // Rotate to face target
          const rotX = offsetX * Math.cos(angle) - offsetY * Math.sin(angle);
          const rotY = offsetX * Math.sin(angle) + offsetY * Math.cos(angle);
          
          positions.push({ x: centerX + rotX, y: centerY + rotY });
        }
        break;
        
      case 'line':
        // Horizontal line perpendicular to target
        const perpAngle = angle + Math.PI / 2;
        for (let i = 0; i < count; i++) {
          const offset = (i - count / 2) * spacing;
          positions.push({
            x: centerX + Math.cos(perpAngle) * offset,
            y: centerY + Math.sin(perpAngle) * offset,
          });
        }
        break;
        
      case 'scattered':
        // Random positions around center
        for (let i = 0; i < count; i++) {
          const randAngle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
          const randRadius = spacing * (1.5 + Math.random());
          positions.push({
            x: centerX + Math.cos(randAngle) * randRadius,
            y: centerY + Math.sin(randAngle) * randRadius,
          });
        }
        break;
        
      case 'defensive':
        // Circle formation
        for (let i = 0; i < count; i++) {
          const circleAngle = (i / count) * Math.PI * 2;
          const radius = spacing * 2.5;
          positions.push({
            x: centerX + Math.cos(circleAngle) * radius,
            y: centerY + Math.sin(circleAngle) * radius,
          });
        }
        break;
        
      default: // 'standard'
        // Basic spread formation
        for (let i = 0; i < count; i++) {
          const spreadAngle = angle + ((i - count / 2) / count) * Math.PI / 3;
          const dist = spacing * (1 + i % 2);
          positions.push({
            x: centerX + Math.cos(spreadAngle) * dist,
            y: centerY + Math.sin(spreadAngle) * dist,
          });
        }
    }
    
    return positions;
  }
  
  /**
   * ============================================================================
   * PHEROMONE COMMUNICATION SYSTEM
   * ============================================================================
   */
  
  function emitPheromone(x, y, type, strength = 1.0, duration = 5000) {
    const gridX = Math.floor(x / (tileSize * 2));
    const gridY = Math.floor(y / (tileSize * 2));
    const key = `${gridX},${gridY}`;
    
    if (!pheromoneMap.has(key)) {
      pheromoneMap.set(key, []);
    }
    
    pheromoneMap.get(key).push({
      type,
      strength,
      x, y,
      expiresAt: performance.now() + duration,
    });
  }
  
  function detectPheromones(x, y, radius) {
    const detected = [];
    const gridRadius = Math.ceil(radius / (tileSize * 2));
    const gridX = Math.floor(x / (tileSize * 2));
    const gridY = Math.floor(y / (tileSize * 2));
    
    for (let dx = -gridRadius; dx <= gridRadius; dx++) {
      for (let dy = -gridRadius; dy <= gridRadius; dy++) {
        const key = `${gridX + dx},${gridY + dy}`;
        const pheromones = pheromoneMap.get(key);
        
        if (pheromones) {
          for (const p of pheromones) {
            const dist = Math.hypot(x - p.x, y - p.y);
            if (dist <= radius) {
              detected.push({ ...p, distance: dist });
            }
          }
        }
      }
    }
    
    return detected;
  }
  
  function updatePheromones() {
    const now = performance.now();
    
    for (const [key, pheromones] of pheromoneMap) {
      // Remove expired
      const active = pheromones.filter(p => p.expiresAt > now);
      
      if (active.length === 0) {
        pheromoneMap.delete(key);
      } else {
        pheromoneMap.set(key, active);
      }
    }
  }
  
  /**
   * ============================================================================
   * COVER SYSTEM
   * ============================================================================
   */
  
  function scanForCover() {
    if (!queryNearby) return;
    
    knownCoverPositions.clear();
    
    // Scan environment for cover (trees, stones)
    const stash = ZombieTargetX.get ? null : null; // Placeholder - need stash reference
    
    // This would scan for trees and stones in the environment
    // For now, placeholder implementation
  }
  
  function findNearestCover(x, y) {
    let nearestCover = null;
    let nearestDist = Infinity;
    
    for (const [coverEid, cover] of knownCoverPositions) {
      if (cover.occupants >= cover.capacity) continue;
      
      const dist = Math.hypot(x - cover.x, y - cover.y);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestCover = coverEid;
      }
    }
    
    return nearestCover;
  }
  
  /**
   * ============================================================================
   * DANGER ZONE SYSTEM
   * ============================================================================
   */
  
  function registerDangerZone(x, y, radius, severity = 1.0) {
    dangerZones.push({
      x, y, radius, severity,
      expiresAt: performance.now() + DANGER_MEMORY_DURATION,
    });
    
    // Emit danger pheromone
    emitPheromone(x, y, PHEROMONE_TYPES.DANGER, severity, DANGER_MEMORY_DURATION);
  }
  
  function updateDangerZones() {
    const now = performance.now();
    for (let i = dangerZones.length - 1; i >= 0; i--) {
      if (dangerZones[i].expiresAt < now) {
        dangerZones.splice(i, 1);
      }
    }
  }
  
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
   * ============================================================================
   * BOID ALGORITHM - FLOCKING BEHAVIOR
   * ============================================================================
   */
  
  function calculateCohesion(eid, group) {
    const x = PositionX.get(eid);
    const y = PositionY.get(eid);
    
    const dx = group.centerX - x;
    const dy = group.centerY - y;
    const dist = Math.hypot(dx, dy);
    
    if (dist < 1) return { x: 0, y: 0 };
    
    return {
      x: (dx / dist) * COHESION_STRENGTH,
      y: (dy / dist) * COHESION_STRENGTH,
    };
  }
  
  function calculateSeparation(eid, group) {
    const x = PositionX.get(eid);
    const y = PositionY.get(eid);
    
    let sepX = 0, sepY = 0, count = 0;
    
    for (const otherEid of group.members) {
      if (otherEid === eid) continue;
      
      const otherX = PositionX.get(otherEid);
      const otherY = PositionY.get(otherEid);
      
      if (typeof otherX !== 'number' || typeof otherY !== 'number') continue;
      
      const dx = x - otherX;
      const dy = y - otherY;
      const dist = Math.hypot(dx, dy);
      
      if (dist < SEPARATION_MIN_DISTANCE && dist > 0.1) {
        const strength = (SEPARATION_MIN_DISTANCE - dist) / SEPARATION_MIN_DISTANCE;
        sepX += (dx / dist) * strength;
        sepY += (dy / dist) * strength;
        count++;
      }
    }
    
    if (count === 0) return { x: 0, y: 0 };
    
    return {
      x: (sepX / count) * SEPARATION_STRENGTH,
      y: (sepY / count) * SEPARATION_STRENGTH,
    };
  }
  
  function calculateAlignment(eid, group) {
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
      y: (avgVy - myVel.vy) * ALIGNMENT_STRENGTH,
    };
  }
  
  /**
   * ============================================================================
   * MAIN SWARM BEHAVIOR CALCULATION
   * ============================================================================
   */
  
  function calculateSwarmBehavior(eid, x, y, targetX, targetY, currentVelX = 0, currentVelY = 0) {
    // Update velocity
    zombieVelocities.set(eid, { vx: currentVelX, vy: currentVelY });
    
    const groupId = zombieGroups.get(eid);
    
    // Solo zombie
    if (groupId === undefined) {
      const danger = calculateDangerAvoidance(x, y);
      return {
        adjustX: danger.x,
        adjustY: danger.y,
        role: 'solo',
        groupSize: 1,
        inDanger: getDangerLevel(x, y) > 0.3,
      };
    }
    
    // Swarm member
    const group = swarmGroups.get(groupId);
    const roleData = zombieRoles.get(eid) || { tactical: 'assault', formation: 'standard' };
    
    // Calculate all behavioral forces
    const cohesion = calculateCohesion(eid, group);
    const separation = calculateSeparation(eid, group);
    const alignment = calculateAlignment(eid, group);
    const danger = calculateDangerAvoidance(x, y);
    const tactical = calculateTacticalMovement(eid, x, y, roleData, group);
    
    // Weighted combination
    let adjustX = 0;
    let adjustY = 0;
    
    adjustX += danger.x * 1.5;        // Highest priority
    adjustY += danger.y * 1.5;
    
    adjustX += tactical.x * 1.2;      // Follow formation
    adjustY += tactical.y * 1.2;
    
    adjustX += separation.x * 1.0;    // Don't overlap
    adjustY += separation.y * 1.0;
    
    adjustX += cohesion.x * 0.7;      // Stay together
    adjustY += cohesion.y * 0.7;
    
    adjustX += alignment.x * 0.5;     // Move together
    adjustY += alignment.y * 0.5;
    
    // Normalize
    const mag = Math.hypot(adjustX, adjustY);
    const maxAdjust = 0.7;
    if (mag > maxAdjust) {
      adjustX = (adjustX / mag) * maxAdjust;
      adjustY = (adjustY / mag) * maxAdjust;
    }
    
    return {
      adjustX,
      adjustY,
      role: roleData.tactical,
      groupSize: group.members.length,
      inDanger: getDangerLevel(x, y) > 0.3,
      groupId,
      formation: group.formation,
    };
  }
  
  function calculateDangerAvoidance(x, y) {
    let avoidX = 0, avoidY = 0;
    
    for (const zone of dangerZones) {
      const dx = x - zone.x;
      const dy = y - zone.y;
      const dist = Math.hypot(dx, dy);
      
      if (dist < zone.radius * 1.5) {
        const danger = zone.severity * (1 - dist / (zone.radius * 1.5));
        if (dist > 0.1) {
          avoidX += (dx / dist) * danger * 0.6;
          avoidY += (dy / dist) * danger * 0.6;
        }
      }
    }
    
    return { x: avoidX, y: avoidY };
  }
  
  function calculateTacticalMovement(eid, x, y, roleData, group) {
    const formationPos = roleData.formationPos;
    if (!formationPos) return { x: 0, y: 0 };
    
    const dx = formationPos.x - x;
    const dy = formationPos.y - y;
    const dist = Math.hypot(dx, dy);
    
    if (dist < tileSize || dist < 1) return { x: 0, y: 0 };
    
    const strength = Math.min(0.4, dist / (tileSize * 3));
    
    return {
      x: (dx / dist) * strength,
      y: (dy / dist) * strength,
    };
  }
  
  /**
   * ============================================================================
   * MAIN UPDATE LOOP
   * ============================================================================
   */
  
  function update(zombieEntities, dt) {
    const now = performance.now();
    
    if (now - lastUpdate < SWARM_UPDATE_INTERVAL) return;
    lastUpdate = now;
    
    // Update systems
    updateDangerZones();
    updatePheromones();
    
    // Form groups
    formSwarmGroups(zombieEntities);
    
    // Update each group
    for (const [groupId, group] of swarmGroups) {
      group.updateCenter();
      group.updateMorale();
      group.assessThreat();
      
      // Check for formation morphing
      const newFormation = group.shouldMorphFormation();
      if (newFormation) {
        group.morphFormation(newFormation);
      }
      
      // Assign roles
      assignAdvancedRoles(groupId);
      
      // Emit pheromones for communication
      if (group.inCombat) {
        emitPheromone(group.centerX, group.centerY, PHEROMONE_TYPES.ATTACK, 0.8, 3000);
      }
    }
  }
  
  /**
   * ============================================================================
   * PUBLIC API
   * ============================================================================
   */
  
  return {
    // Main behavior
    calculateSwarmBehavior,
    update,
    
    // Danger system
    registerDangerZone,
    getDangerLevel,
    
    // Pheromone system
    emitPheromone,
    detectPheromones,
    PHEROMONE_TYPES,
    
    // Group info
    getRole: (eid) => zombieRoles.get(eid)?.tactical || 'solo',
    getGroupSize: (eid) => {
      const groupId = zombieGroups.get(eid);
      const group = swarmGroups.get(groupId);
      return group ? group.members.length : 1;
    },
    getSwarmGroups: () => swarmGroups,
    
    // Velocity tracking
    updateVelocity: (eid, vx, vy) => zombieVelocities.set(eid, { vx, vy }),
    
    // Cover system
    findNearestCover,
  };
}
