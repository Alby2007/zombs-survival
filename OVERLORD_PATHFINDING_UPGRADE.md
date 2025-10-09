# Overlord Pathfinding Upgrade Plan

## Problem Identified
Zombies look dumb because they:
1. Walk straight into obstacles (trees, stones)
2. Rely on collision physics to push them around
3. Overlord only provides tiny strategic nudges (0.05-0.15 adjustments)
4. No intelligent pathfinding around obstacles

## Solution: Overlord Takes Full Control

The Overlord should control ALL movement intelligence:
- **Obstacle avoidance** (path around trees/stones)
- **Strategic positioning** (flank, retreat, attack)
- **Swarm coordination** (don't crowd allies)

## Implementation Plan

### Step 1: Add Obstacle Avoidance Function
Add this function to `grand-zombie-overlord.js` after `isInCover()`:

```javascript
/**
 * Calculate obstacle avoidance for intelligent pathfinding
 * Overlord guides zombies around trees, stones, and buildings
 */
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
  
  // Calculate direction to target
  const toTargetX = targetX - zombieX;
  const toTargetY = targetY - zombieY;
  const toTargetDist = Math.hypot(toTargetX, toTargetY);
  
  for (const obj of nearby) {
    if (!obj || obj.eid === eid) continue;
    
    const kind = obj.kind;
    // Detect solid obstacles
    const isSolid = kind === 'tree' || kind === 'stone' || kind === 'nature' || 
                    kind === 'wall' || kind === 'building';
    
    if (!isSolid) continue;
    
    const dx = zombieX - obj.x;
    const dy = zombieY - obj.y;
    const dist = Math.hypot(dx, dy);
    const radius = (obj.r || tileSize) + tileSize * 0.8;
    
    if (dist < radius) {
      // COLLISION IMMINENT - Strong push away
      const strength = Math.pow(1 - (dist / radius), 2);
      avoidX += (dx / dist) * strength * 1.2;
      avoidY += (dy / dist) * strength * 1.2;
    } else if (dist < OBSTACLE_DETECTION_RADIUS && toTargetDist > 0) {
      // OBSTACLE AHEAD - Predictive steering
      const toObstX = obj.x - zombieX;
      const toObstY = obj.y - zombieY;
      
      // Is obstacle in path to target?
      const dot = (toTargetX * toObstX + toTargetY * toObstY) / (toTargetDist * dist);
      
      if (dot > 0.6) { // Within ~50 degree cone ahead
        // Steer perpendicular
        const perpX = -dy / dist;
        const perpY = dx / dist;
        
        // Choose direction closer to target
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
```

### Step 2: Enhance getUnifiedAdjustment()
Replace the current `getUnifiedAdjustment()` function:

```javascript
function getUnifiedAdjustment(eid, x, y, targetX, targetY, velX, velY, zombieAI, swarmAI) {
  const command = activeCommands.get(eid);
  
  // Overlord ALWAYS provides intelligent pathing
  let adjustX = 0;
  let adjustY = 0;
  
  // 1. OBSTACLE AVOIDANCE (critical - zombies must be smart)
  const obstacleAvoid = calculateObstacleAvoidance(eid, x, y, targetX, targetY);
  adjustX += obstacleAvoid.x;
  adjustY += obstacleAvoid.y;
  
  // 2. STRATEGIC COMMANDS (overlord's tactics)
  if (command) {
    const strategic = getStrategicAdjustment(eid, x, y, targetX, targetY);
    adjustX += strategic.x;
    adjustY += strategic.y;
  }
  
  // 3. SWARM COORDINATION (optional - avoid crowding)
  if (swarmAI && typeof swarmAI.getSwarmAdjustment === 'function') {
    const swarm = swarmAI.getSwarmAdjustment(eid, x, y, targetX, targetY);
    if (swarm) {
      adjustX += swarm.x * 0.3;
      adjustY += swarm.y * 0.3;
    }
  }
  
  return { x: adjustX, y: adjustY };
}
```

### Step 3: Increase Strategic Adjustment Strengths
Update values in `getStrategicAdjustment()`:

| Command | Old Value | New Value | Reason |
|---------|-----------|-----------|--------|
| FLANK_LEFT/RIGHT | 0.1 | 0.4 | Make flanking visible |
| RETREAT | 0.15 | 0.6 | Strong tactical withdrawal |
| HOLD_POSITION | 0.05 | 0.2 | Clear holding behavior |
| ATTACK_TARGET | 0.08 | 0.3 | Aggressive push |
| PROBE | 0.05 | 0.15 | Still cautious but deliberate |

### Step 4: Implement Cover-Based Commands
Add real functionality for:
- `TAKE_COVER` - Move to nearest cover position
- `STEALTH_ADVANCE` - Use cover while advancing
- `BYPASS_ROUTE` - Take wide arc around defenses
- `REAR_ASSAULT` - Attack from behind

## Expected Behavior After Changes

### Before (Current)
- Zombie walks toward stash
- Hits tree directly
- Collision system pushes it around
- Looks stupid and slow

### After (With Overlord Pathfinding)
- Zombie walks toward stash
- Detects tree ahead
- Smoothly steers around it
- Arrives faster and looks intelligent
- Overlord can coordinate complex flanking maneuvers

## Benefits

1. **Zombies look intelligent** - Natural pathfinding around obstacles
2. **Overlord has full control** - Can execute complex strategies
3. **Better performance** - Less collision processing needed
4. **Emergent behavior** - Complex group tactics become possible

## Testing Checklist

- [ ] Zombies path around single trees
- [ ] Zombies path around clusters of obstacles
- [ ] Flanking maneuvers are visible
- [ ] Retreat command causes zombies to fall back
- [ ] Cover-based strategies use actual cover positions
- [ ] No zombies get stuck in infinite loops
- [ ] Performance remains good with 20+ zombies

## File to Modify

`c:\Users\alber\CascadeProjects\zombs-survival\modules\grand-zombie-overlord.js`

Lines to change:
- Line 1689-1700: Replace `getUnifiedAdjustment()`
- Line 1705-1813: Update `getStrategicAdjustment()` strengths
- After line 1140: Add `calculateObstacleAvoidance()`
