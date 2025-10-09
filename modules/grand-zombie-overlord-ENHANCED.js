// This is the ENHANCED version with full pathfinding control
// To use: Rename this to grand-zombie-overlord.js (backup the old one first)

// INSTRUCTIONS:
// 1. Backup current grand-zombie-overlord.js
// 2. Rename this file to grand-zombie-overlord.js
// 3. Test the game - zombies should now path intelligently around obstacles

// KEY CHANGES NEEDED:
// 1. Add calculateObstacleAvoidance() function after isInCover() (around line 1148)
// 2. Replace getUnifiedAdjustment() to call obstacle avoidance (line 1689)
// 3. Increase strategic adjustment values in getStrategicAdjustment() (line 1705)

// Copy this function and add it after the isInCover() function:

/*
function calculateObstacleAvoidance(eid, zombieX, zombieY, targetX, targetY) {
  if (!queryNearby || typeof queryNearby !== 'function') {
    return { x: 0, y: 0 };
  }
  
  const OBSTACLE_DETECTION_RADIUS = tileSize * 4;
  const nearby = queryNearby(zombieX, zombieY, OBSTACLE_DETECTION_RADIUS);
  
  if (!Array.isArray(nearby) || nearby.length === 0) {
    return { x: 0, y: 0 };
  }
  
  let avoidX = 0;
  let avoidY = 0;
  
  const toTargetX = targetX - zombieX;
  const toTargetY = targetY - zombieY;
  const toTargetDist = Math.hypot(toTargetX, toTargetY);
  
  for (const obj of nearby) {
    if (!obj || obj.eid === eid) continue;
    
    const kind = obj.kind;
    const isSolidObstacle = kind === 'tree' || kind === 'stone' || kind === 'nature' || 
                            kind === 'wall' || kind === 'building';
    
    if (!isSolidObstacle) continue;
    
    const dx = zombieX - obj.x;
    const dy = zombieY - obj.y;
    const dist = Math.hypot(dx, dy);
    const radius = (obj.r || tileSize) + tileSize * 0.8;
    
    if (dist < radius) {
      // Too close - push away strongly
      const strength = Math.pow(1 - (dist / radius), 2);
      avoidX += (dx / dist) * strength * 1.2;
      avoidY += (dy / dist) * strength * 1.2;
    } else if (dist < OBSTACLE_DETECTION_RADIUS && toTargetDist > 0) {
      // Obstacle ahead - steer around
      const toObstacleX = obj.x - zombieX;
      const toObstacleY = obj.y - zombieY;
      
      const dot = (toTargetX * toObstacleX + toTargetY * toObstacleY) / (toTargetDist * dist);
      
      if (dot > 0.6) {
        const perpX = -dy / dist;
        const perpY = dx / dist;
        
        const targetPerpDot = perpX * toTargetX + perpY * toTargetY;
        const sign = targetPerpDot >= 0 ? 1 : -1;
        
        const avoidStrength = (dot - 0.6) * 0.7;
        avoidX += perpX * sign * avoidStrength;
        avoidY += perpY * sign * avoidStrength;
      }
    }
  }
  
  return { x: avoidX, y: avoidY };
}
*/

// Replace getUnifiedAdjustment() with this:

/*
function getUnifiedAdjustment(eid, x, y, targetX, targetY, velX, velY, zombieAI, swarmAI) {
  const command = activeCommands.get(eid);
  
  let adjustX = 0;
  let adjustY = 0;
  
  // 1. OBSTACLE AVOIDANCE - Overlord guides zombies around obstacles
  const obstacleAvoid = calculateObstacleAvoidance(eid, x, y, targetX, targetY);
  adjustX += obstacleAvoid.x;
  adjustY += obstacleAvoid.y;
  
  // 2. STRATEGIC COMMANDS - Tactical positioning
  if (command) {
    const strategic = getStrategicAdjustment(eid, x, y, targetX, targetY);
    adjustX += strategic.x;
    adjustY += strategic.y;
  }
  
  // 3. SWARM COORDINATION - Avoid crowding
  if (swarmAI && typeof swarmAI.getSwarmAdjustment === 'function') {
    const swarm = swarmAI.getSwarmAdjustment(eid, x, y, targetX, targetY);
    if (swarm) {
      adjustX += swarm.x * 0.3;
      adjustY += swarm.y * 0.3;
    }
  }
  
  return { x: adjustX, y: adjustY };
}
*/

// In getStrategicAdjustment(), change these values:
// Line 1727: adjustX = perpX * 0.1;  ->  adjustX = perpX * 0.4;
// Line 1728: adjustY = perpY * 0.1;  ->  adjustY = perpY * 0.4;
// Line 1742: adjustX = perpX * 0.1;  ->  adjustX = perpX * 0.4;
// Line 1743: adjustY = perpY * 0.1;  ->  adjustY = perpY * 0.4;
// Line 1755: adjustX = (dx / dist) * 0.15;  ->  adjustX = (dx / dist) * 0.6;
// Line 1756: adjustY = (dy / dist) * 0.15;  ->  adjustY = (dy / dist) * 0.6;
// Line 1768: adjustX = -(dx / dist) * 0.05;  ->  adjustX = -(dx / dist) * 0.2;
// Line 1769: adjustY = -(dy / dist) * 0.05;  ->  adjustY = -(dy / dist) * 0.2;
// Line 1781: adjustX = (dx / dist) * 0.08 * command.priority;  ->  adjustX = (dx / dist) * 0.3 * command.priority;
// Line 1782: adjustY = (dy / dist) * 0.08 * command.priority;  ->  adjustY = (dy / dist) * 0.3 * command.priority;
// Line 1794: adjustX = (dx / dist) * 0.05;  ->  adjustX = (dx / dist) * 0.15;
// Line 1795: adjustY = (dy / dist) * 0.05;  ->  adjustY = (dy / dist) * 0.15;
