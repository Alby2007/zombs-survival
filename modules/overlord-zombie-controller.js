// ============================================================================
// OVERLORD ZOMBIE CONTROLLER V2.0 - Advanced Command Execution System
// ============================================================================
// The "Nervous System" - Translates overlord strategy into precise zombie actions
// 
// Features:
// - Formation execution and coordination
// - Ability triggering and synchronization  
// - Target prioritization and focus fire
// - Dynamic role management
// - Morale and experience tracking
// - Retreat and regroup mechanics
// - Enhanced tactical commands
// - Deep integration with Zombie System V2 and Grand Overlord
// ============================================================================

import { debug, warn, DEV as LOGGER_DEV } from './logger-enhanced.js';
import { PositionX, PositionY } from './ecs.js';
import { 
  ZombieRole, ZombieClass, ZombieTier, ZombieColor, ZombieHealth, ZombieMaxHealth,
  ZombieSpeed, ZombieSpecialAbility, ZombieAbilityCooldown, ZombieCommandOverride,
  ZombieMorale, ZombieExperience, ZombieStunned, ZombieSlowed, ZombieKillCount
} from './zombie-system-v2.js';

/**
 * Initialize Advanced Overlord Zombie Controller
 */
export function initOverlordZombieController({ 
  tileSize, 
  getPlayer, 
  getGoldStash, 
  queryNearby,
  getOverlord,
  getSwarmAI,
  getZombieAI,
  worldSize = { w: 16800, h: 16800 }
}) {
  
  // ===== WORLD BOUNDS =====
  const WORLD_MIN_X = 0;
  const WORLD_MIN_Y = 0;
  const WORLD_MAX_X = worldSize.w;
  const WORLD_MAX_Y = worldSize.h;
  const BOUNDS_MARGIN = tileSize * 2;
  
  // ===== ZOMBIE REGISTRY =====
  const zombieRegistry = new Map(); // eid -> { role, formation, squad, priority, stats }
  const squadRegistry = new Map(); // squadId -> { zombies[], leader, objective }
  
  // ===== FORMATION SYSTEM =====
  const activeFormations = new Map(); // formationId -> { type, zombies[], center, facing }
  const FORMATION_TYPES = {
    WEDGE: 'wedge',           // Breakthrough formation
    LINE: 'line',             // Broad front assault
    COLUMN: 'column',         // Deep penetration
    SCATTERED: 'scattered',   // Guerrilla tactics
    PINCER: 'pincer',         // Flanking maneuver
    DEFENSIVE: 'defensive',   // Protective circle
  };
  
  // ===== TACTICAL PRIORITIES =====
  const TARGET_PRIORITIES = {
    cannon: 10,      // Highest threat
    bomb: 9,
    mage: 8,
    arrow: 7,
    melee: 6,
    goldmine: 5,
    wall: 3,
    door: 2,
    stash: 15,       // Ultimate objective
    player: 12,      // High value
  };
  
  // ===== COMMAND SYSTEM =====
  const activeCommands = new Map(); // eid -> Command
  const Commands = {
    ATTACK: 'attack',
    FOCUS_FIRE: 'focus_fire',
    FLANK: 'flank',
    RETREAT: 'retreat',
    REGROUP: 'regroup',
    HOLD: 'hold',
    ABILITY_READY: 'ability_ready',
    SUPPORT_ALLY: 'support_ally',
    INTERCEPT: 'intercept',
    BREACH: 'breach',
  };
  
  // ===== ABILITY COORDINATION =====
  const abilityQueue = []; // Scheduled abilities
  const abilityHistory = new Map(); // Track ability effectiveness
  
  // ===== STRATEGIC STATE =====
  let currentTactic = 'ASSAULT';
  let tacticChangeTime = 0;
  let focusTargets = new Set(); // Current focus fire targets
  let retreatPoint = null;
  let lastPerformanceReview = 0;
  
  const TACTIC_UPDATE_INTERVAL = 6000;
  const PERFORMANCE_REVIEW_INTERVAL = 10000;
  const MORALE_DECAY_RATE = 0.05; // Per death
  const MORALE_BOOST_RATE = 0.08; // Per kill
  const EXPERIENCE_PER_DAMAGE = 0.1;
  const FORMATION_BONUS_SPEED = 1.15;
  const FORMATION_BONUS_DAMAGE = 1.10;
  
  /**
   * ============================================================================
   * REGISTRATION & TRACKING
   * ============================================================================
   */
  
  function registerZombie(eid, spawnType, context = {}) {
    const role = ZombieRole.get(eid) || 'scout';
    const tier = context.tier || 1;
    const color = context.color || 'green';
    
    zombieRegistry.set(eid, {
      eid,
      role,
      spawnType,
      tier,
      color,
      squad: null,
      formation: null,
      priority: calculateInitialPriority(role, tier),
      assignedTarget: determineInitialTarget(spawnType),
      kills: 0,
      damageDealt: 0,
      timeAlive: 0,
      lastCommandTime: 0,
      performanceRating: 1.0,
    });
    
    // Auto-assign to squad
    autoAssignToSquad(eid);
    
    if (LOGGER_DEV && Math.random() < 0.2) {
      console.log(`[CONTROLLER] ✓ Registered ${role} zombie ${eid} (T${tier} ${color})`);
    }
  }
  
  function unregisterZombie(eid) {
    const zombie = zombieRegistry.get(eid);
    if (zombie) {
      // Remove from squad
      if (zombie.squad) {
        removeFromSquad(eid, zombie.squad);
      }
      
      // Remove from formation
      if (zombie.formation) {
        removeFromFormation(eid, zombie.formation);
      }
      
      // Update morale of nearby allies (death affects morale)
      affectNearbyMorale(eid, -MORALE_DECAY_RATE);
    }
    
    zombieRegistry.delete(eid);
    activeCommands.delete(eid);
  }
  
  function calculateInitialPriority(role, tier) {
    const rolePriority = {
      elite: 4,
      tank: 3,
      dps: 2,
      scout: 1,
    };
    return (rolePriority[role] || 1) * (1 + tier * 0.1);
  }
  
  function determineInitialTarget(spawnType) {
    return spawnType === 'wave' ? 'stash' : 'player';
  }
  
  /**
   * ============================================================================
   * SQUAD MANAGEMENT
   * ============================================================================
   */
  
  function autoAssignToSquad(eid) {
    const zombie = zombieRegistry.get(eid);
    if (!zombie) return;
    
    // Find existing squad with space, or create new one
    let targetSquad = null;
    const MAX_SQUAD_SIZE = 8;
    
    for (const [squadId, squad] of squadRegistry) {
      if (squad.zombies.length < MAX_SQUAD_SIZE && squad.role === zombie.role) {
        targetSquad = squadId;
        break;
      }
    }
    
    if (!targetSquad) {
      targetSquad = createSquad(zombie.role);
    }
    
    addToSquad(eid, targetSquad);
  }
  
  function createSquad(role) {
    const squadId = `squad_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    squadRegistry.set(squadId, {
      id: squadId,
      role,
      zombies: [],
      leader: null,
      objective: null,
      formation: null,
      morale: 1.0,
    });
    return squadId;
  }
  
  function addToSquad(eid, squadId) {
    const squad = squadRegistry.get(squadId);
    const zombie = zombieRegistry.get(eid);
    
    if (!squad || !zombie) return;
    
    squad.zombies.push(eid);
    zombie.squad = squadId;
    
    // Assign leader if none or if this zombie is higher priority
    if (!squad.leader || zombie.priority > zombieRegistry.get(squad.leader)?.priority) {
      squad.leader = eid;
    }
  }
  
  function removeFromSquad(eid, squadId) {
    const squad = squadRegistry.get(squadId);
    if (!squad) return;
    
    squad.zombies = squad.zombies.filter(z => z !== eid);
    
    // Reassign leader if removed
    if (squad.leader === eid) {
      squad.leader = squad.zombies[0] || null;
    }
    
    // Delete empty squads
    if (squad.zombies.length === 0) {
      squadRegistry.delete(squadId);
    }
  }
  
  /**
   * ============================================================================
   * FORMATION EXECUTION
   * ============================================================================
   */
  
  function executeFormation(formationType, zombieGroup, targetPos) {
    const formationId = `form_${Date.now()}`;
    
    activeFormations.set(formationId, {
      id: formationId,
      type: formationType,
      zombies: [...zombieGroup],
      center: targetPos,
      facing: calculateFacingAngle(zombieGroup, targetPos),
      active: true,
      createdAt: performance.now(),
    });
    
    // Assign formation positions
    assignFormationPositions(formationId);
    
    return formationId;
  }
  
  function assignFormationPositions(formationId) {
    const formation = activeFormations.get(formationId);
    if (!formation) return;
    
    const positions = calculateFormationPositions(formation);
    
    positions.forEach((pos, index) => {
      const eid = formation.zombies[index];
      if (!eid) return;
      
      const zombie = zombieRegistry.get(eid);
      if (zombie) {
        zombie.formation = formationId;
        zombie.formationPos = pos;
      }
    });
  }
  
  function calculateFormationPositions(formation) {
    const positions = [];
    const spacing = tileSize * 1.5;
    const count = formation.zombies.length;
    
    switch (formation.type) {
      case FORMATION_TYPES.WEDGE:
        // Triangle/arrow formation
        for (let i = 0; i < count; i++) {
          const row = Math.floor(Math.sqrt(i * 2));
          const col = i - (row * (row + 1)) / 2;
          positions.push({
            x: formation.center.x + (col - row / 2) * spacing,
            y: formation.center.y + row * spacing,
          });
        }
        break;
        
      case FORMATION_TYPES.LINE:
        // Horizontal line
        for (let i = 0; i < count; i++) {
          positions.push({
            x: formation.center.x + (i - count / 2) * spacing,
            y: formation.center.y,
          });
        }
        break;
        
      case FORMATION_TYPES.COLUMN:
        // Vertical column
        for (let i = 0; i < count; i++) {
          positions.push({
            x: formation.center.x,
            y: formation.center.y + i * spacing,
          });
        }
        break;
        
      case FORMATION_TYPES.SCATTERED:
        // Random scatter around center
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2;
          const radius = spacing * (1 + Math.random() * 2);
          positions.push({
            x: formation.center.x + Math.cos(angle) * radius,
            y: formation.center.y + Math.sin(angle) * radius,
          });
        }
        break;
        
      case FORMATION_TYPES.PINCER:
        // Two curved lines
        const half = Math.floor(count / 2);
        for (let i = 0; i < count; i++) {
          const side = i < half ? -1 : 1;
          const idx = i < half ? i : i - half;
          positions.push({
            x: formation.center.x + side * spacing * 3,
            y: formation.center.y + (idx - half / 2) * spacing,
          });
        }
        break;
        
      case FORMATION_TYPES.DEFENSIVE:
        // Circle formation
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2;
          const radius = spacing * 2;
          positions.push({
            x: formation.center.x + Math.cos(angle) * radius,
            y: formation.center.y + Math.sin(angle) * radius,
          });
        }
        break;
        
      default:
        // Default to scattered
        for (let i = 0; i < count; i++) {
          positions.push(formation.center);
        }
    }
    
    return positions;
  }
  
  function calculateFacingAngle(zombieGroup, targetPos) {
    if (zombieGroup.length === 0) return 0;
    
    const firstZombie = zombieGroup[0];
    const x = PositionX.get(firstZombie) || 0;
    const y = PositionY.get(firstZombie) || 0;
    
    return Math.atan2(targetPos.y - y, targetPos.x - x);
  }
  
  function removeFromFormation(eid, formationId) {
    const formation = activeFormations.get(formationId);
    if (!formation) return;
    
    formation.zombies = formation.zombies.filter(z => z !== eid);
    
    if (formation.zombies.length === 0) {
      activeFormations.delete(formationId);
    }
  }
  
  /**
   * ============================================================================
   * ABILITY COORDINATION
   * ============================================================================
   */
  
  function coordinateAbilities(zombies, dt) {
    const now = performance.now();
    
    for (const eid of zombies) {
      const ability = ZombieSpecialAbility.get(eid);
      const cooldown = ZombieAbilityCooldown.get(eid);
      
      if (!ability || cooldown > 0) continue;
      
      // Check if strategic moment to use ability
      const shouldTrigger = evaluateAbilityTrigger(eid, ability);
      
      if (shouldTrigger) {
        triggerAbility(eid, ability);
      }
    }
  }
  
  function evaluateAbilityTrigger(eid, ability) {
    const overlord = getOverlord ? getOverlord() : null;
    const zombie = zombieRegistry.get(eid);
    
    if (!zombie) return false;
    
    switch (ability.type) {
      case 'rush':
        // Trigger when attacking and far from target
        return zombie.assignedTarget && Math.random() < 0.15;
        
      case 'roar':
        // Trigger when many allies nearby
        return zombie.squad && squadRegistry.get(zombie.squad)?.zombies.length >= 4;
        
      case 'leap':
        // Trigger when target in range
        return zombie.assignedTarget && Math.random() < 0.1;
        
      case 'enrage':
        // Trigger when health below 50%
        const health = ZombieHealth.get(eid);
        const maxHealth = ZombieMaxHealth.get(eid);
        return health && maxHealth && (health / maxHealth) < 0.5;
        
      default:
        return false;
    }
  }
  
  function triggerAbility(eid, ability) {
    ZombieAbilityCooldown.set(eid, ability.cooldown);
    
    if (LOGGER_DEV) {
      console.log(`[CONTROLLER] ⚡ Zombie ${eid} triggered ${ability.name}!`);
    }
    
    // Track ability usage
    abilityHistory.set(eid, {
      ability: ability.name,
      triggeredAt: performance.now(),
    });
  }
  
  /**
   * ============================================================================
   * TARGET PRIORITIZATION & FOCUS FIRE
   * ============================================================================
   */
  
  function updateTargetPriorities(zombies) {
    const stash = getGoldStash();
    if (!stash || !queryNearby) return;
    
    // Find all buildings in threat range
    const threats = queryNearby(stash.x, stash.y, tileSize * 25);
    if (!Array.isArray(threats)) return;
    
    // Score each building
    const scoredTargets = threats
      .filter(t => t.kind !== 'zombie' && t.kind !== 'player')
      .map(t => ({
        eid: t.eid,
        kind: t.kind,
        x: t.x,
        y: t.y,
        score: calculateThreatScore(t, stash),
      }))
      .sort((a, b) => b.score - a.score);
    
    // Assign focus targets (top 3)
    focusTargets.clear();
    scoredTargets.slice(0, 3).forEach(t => focusTargets.add(t.eid));
    
    // Issue focus fire commands to nearest zombies
    if (focusTargets.size > 0) {
      assignFocusFireSquads(zombies, scoredTargets.slice(0, 3));
    }
  }
  
  function calculateThreatScore(building, stash) {
    const basePriority = TARGET_PRIORITIES[building.kind] || 1;
    const distToStash = Math.hypot(building.x - stash.x, building.y - stash.y);
    const distanceMultiplier = Math.max(0.2, 1 - (distToStash / (tileSize * 25)));
    
    return basePriority * distanceMultiplier * 10;
  }
  
  function assignFocusFireSquads(zombies, targets) {
    const zombiesPerTarget = Math.ceil(zombies.length / targets.length);
    
    let targetIndex = 0;
    for (let i = 0; i < zombies.length; i++) {
      const eid = zombies[i];
      const target = targets[targetIndex];
      
      if (target) {
        issueCommand(eid, Commands.FOCUS_FIRE, { targetEid: target.eid });
      }
      
      if ((i + 1) % zombiesPerTarget === 0) {
        targetIndex++;
      }
    }
  }
  
  /**
   * ============================================================================
   * MORALE & PERFORMANCE MANAGEMENT
   * ============================================================================
   */
  
  function affectNearbyMorale(eid, moraleChange) {
    const x = PositionX.get(eid);
    const y = PositionY.get(eid);
    
    if (!x || !y || !queryNearby) return;
    
    const nearby = queryNearby(x, y, tileSize * 8);
    if (!Array.isArray(nearby)) return;
    
    for (const entity of nearby) {
      if (entity.kind !== 'zombie' || entity.eid === eid) continue;
      
      const currentMorale = ZombieMorale.get(entity.eid) || 1.0;
      const newMorale = Math.max(0, Math.min(1, currentMorale + moraleChange));
      ZombieMorale.set(entity.eid, newMorale);
    }
  }
  
  function updatePerformanceMetrics(zombies) {
    for (const eid of zombies) {
      const zombie = zombieRegistry.get(eid);
      if (!zombie) continue;
      
      zombie.timeAlive += 1;
      
      // Calculate performance rating
      const killValue = zombie.kills * 10;
      const damageValue = zombie.damageDealt;
      const survivalBonus = zombie.timeAlive * 0.1;
      
      zombie.performanceRating = (killValue + damageValue + survivalBonus) / 100;
      
      // Update experience
      const currentXP = ZombieExperience.get(eid) || 0;
      ZombieExperience.set(eid, currentXP + zombie.damageDealt * EXPERIENCE_PER_DAMAGE);
    }
  }
  
  /**
   * ============================================================================
   * COMMAND EXECUTION
   * ============================================================================
   */
  
  function issueCommand(eid, commandType, params = {}) {
    activeCommands.set(eid, {
      type: commandType,
      params,
      issuedAt: performance.now(),
      priority: params.priority || 1.0,
    });
    
    ZombieCommandOverride.set(eid, commandType);
  }
  
  function getMovementInstructions(eid, x, y, targetX, targetY) {
    const command = activeCommands.get(eid);
    const zombie = zombieRegistry.get(eid);
    
    let adjustX = 0;
    let adjustY = 0;
    
    // Formation positioning
    if (zombie && zombie.formationPos) {
      const toFormX = zombie.formationPos.x - x;
      const toFormY = zombie.formationPos.y - y;
      const distToForm = Math.hypot(toFormX, toFormY);
      
      if (distToForm > tileSize) {
        adjustX += (toFormX / distToForm) * 0.4;
        adjustY += (toFormY / distToForm) * 0.4;
      }
    }
    
    // Command-based movement
    if (command) {
      const cmdAdjust = calculateCommandMovement(eid, x, y, targetX, targetY, command);
      adjustX += cmdAdjust.x;
      adjustY += cmdAdjust.y;
    }
    
    // Morale affects movement (low morale = hesitation)
    const morale = ZombieMorale.get(eid) || 1.0;
    adjustX *= morale;
    adjustY *= morale;
    
    return { x: adjustX, y: adjustY };
  }
  
  function calculateCommandMovement(eid, x, y, targetX, targetY, command) {
    const dx = targetX - x;
    const dy = targetY - y;
    const dist = Math.hypot(dx, dy);
    
    if (dist === 0) return { x: 0, y: 0 };
    
    const dirX = dx / dist;
    const dirY = dy / dist;
    
    switch (command.type) {
      case Commands.ATTACK:
        return { x: dirX * 0.3, y: dirY * 0.3 };
        
      case Commands.FOCUS_FIRE:
        return { x: dirX * 0.5, y: dirY * 0.5 };
        
      case Commands.FLANK:
        return { x: -dirY * 0.4, y: dirX * 0.4 };
        
      case Commands.RETREAT:
        return { x: -dirX * 0.6, y: -dirY * 0.6 };
        
      case Commands.REGROUP:
        return { x: dirX * 0.3, y: dirY * 0.3 };
        
      case Commands.BREACH:
        return { x: dirX * 0.7, y: dirY * 0.7 };
        
      default:
        return { x: 0, y: 0 };
    }
  }
  
  /**
   * ============================================================================
   * MAIN UPDATE LOOP
   * ============================================================================
   */
  
  function update(zombies, dt) {
    const now = performance.now();
    
    // Update ability coordination
    coordinateAbilities(zombies, dt);
    
    // Update target priorities (less frequently)
    if (now - lastPerformanceReview > PERFORMANCE_REVIEW_INTERVAL) {
      updateTargetPriorities(zombies);
      updatePerformanceMetrics(zombies);
      lastPerformanceReview = now;
    }
    
    // Update tactical commands
    updateTactics(zombies);
  }
  
  function updateTactics(zombies) {
    const overlord = getOverlord ? getOverlord() : null;
    if (!overlord) return;
    
    const strategy = overlord.getCurrentStrategy ? overlord.getCurrentStrategy() : 'PRESSURE';
    
    // Translate overlord strategy to controller tactics
    switch (strategy) {
      case 'FLANK':
        executePincerFormation(zombies);
        break;
        
      case 'OVERWHELM':
        executeWedgeFormation(zombies);
        break;
        
      case 'PROBE':
        executeScatteredFormation(zombies);
        break;
        
      default:
        executeLineFormation(zombies);
    }
  }
  
  function executeWedgeFormation(zombies) {
    const stash = getGoldStash();
    if (!stash) return;
    
    executeFormation(FORMATION_TYPES.WEDGE, zombies.slice(0, 10), { x: stash.x, y: stash.y });
  }
  
  function executeLineFormation(zombies) {
    const stash = getGoldStash();
    if (!stash) return;
    
    executeFormation(FORMATION_TYPES.LINE, zombies, { x: stash.x, y: stash.y });
  }
  
  function executePincerFormation(zombies) {
    const stash = getGoldStash();
    if (!stash) return;
    
    executeFormation(FORMATION_TYPES.PINCER, zombies, { x: stash.x, y: stash.y });
  }
  
  function executeScatteredFormation(zombies) {
    const stash = getGoldStash();
    if (!stash) return;
    
    executeFormation(FORMATION_TYPES.SCATTERED, zombies, { x: stash.x, y: stash.y });
  }
  
  /**
   * ============================================================================
   * PUBLIC API
   * ============================================================================
   */
  
  return {
    // Registration
    registerZombie,
    unregisterZombie,
    
    // Movement control
    getMovementInstructions,
    
    // Ability system
    triggerAbility,
    coordinateAbilities,
    
    // Formation system
    executeFormation,
    
    // Command system
    issueCommand,
    
    // Main update
    update,
    
    // Debug/Status
    getStatus: () => ({
      tactic: currentTactic,
      registered: zombieRegistry.size,
      squads: squadRegistry.size,
      formations: activeFormations.size,
      focusTargets: focusTargets.size,
    }),
    
    // Constants
    Commands,
    FORMATION_TYPES,
  };
}
