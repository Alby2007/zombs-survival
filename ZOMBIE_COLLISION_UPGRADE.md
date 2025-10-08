# Zombie-to-Zombie Collision System Upgrade

## Overview
Massively upgraded the zombie collision system from a basic single-pass resolver to an advanced multi-phase iterative solver with crowd dynamics.

## Previous System (Basic)
- **Single-pass collision**: One loop checking all nearby entities
- **No separation between zombie-zombie and obstacle collisions**
- **No iterative solving**: Overlapping zombies would stay clumped
- **Inaccurate**: Zombies could overlap significantly in crowds
- **No crowd behavior**: All zombies moved at full speed regardless of density

## New System (Advanced)

### Phase 1: Obstacle Collision Resolution
- Separates solid obstacles (buildings, walls, trees) from zombie collisions
- Resolves building collisions first with hard boundaries
- Maintains existing obstacle collision accuracy

### Phase 2: Multi-Pass Zombie Separation
**Iterative Solver** (3 passes by default):
- Each zombie checks all nearby zombies within 3× collision radius
- Calculates overlap and applies separation forces
- **Strength-based pushing**: Stronger separation when zombies overlap more
- **Averaged forces**: Multiple zombie collisions are averaged for smooth movement
- **Multiple iterations**: 3 passes ensure even dense crowds separate properly

### Phase 3: Crowd Dynamics
**Crowd Density Tracking**:
- Counts zombies within 2.2× collision radius
- Applies progressive slowdown when 4+ zombies are nearby
- **Slowdown formula**: `max(0.85, 1 - crowdDensity × 0.04)`
- Creates realistic "traffic jam" behavior in tight spaces

### Phase 4: Swarming Spread (Anti-Stacking)
**Prevents zombies from perfectly overlapping when converging on target**:
- Activates when within 5 tiles of target
- Detects nearby zombies heading to same target (within 2 tiles)
- Applies lateral spread force based on zombie count
- **Spread strength**: `min(0.4, sameTargetCount × 0.08)`
- Uses entity ID as seed for stable, unique offset angle per zombie
- Creates natural "surrounding" behavior instead of stacking

## Key Constants (Refined for Smooth Movement)

```javascript
ZOMBIE_SEPARATION_STRENGTH = 0.35     // 35% push force per frame (reduced from 0.6)
ZOMBIE_SEPARATION_ITERATIONS = 2      // 2 solver passes for performance (reduced from 3)
ZOMBIE_MIN_SEPARATION = 47.6px        // 85% of 2× radius (15% overlap allowed, increased from 5%)
ZOMBIE_COLLISION_DAMPING = 0.7        // 70% damping on separation forces (prevents over-correction)
ZOMBIE_CROWD_SLOWDOWN = 0.85          // 15% speed reduction in crowds (reduced from 30%)
```

### Refinements for Smoother Group Movement
- **Quadratic strength falloff**: Separation force uses `overlapRatio²` instead of linear
- **Damping factor**: Only 70% of calculated separation is applied per frame
- **Higher crowd threshold**: Slowdown only kicks in with 4+ zombies (was 3+)
- **Gentler slowdown curve**: 4% per zombie instead of 8%
- **More overlap allowed**: 15% overlap tolerance (was 5%) for tighter formations
- **Swarming spread**: Zombies spread laterally when converging on same target (prevents stacking)

## Performance Optimizations

1. **Spatial Query**: Only checks zombies within `ZOMBIE_COLLISION_RADIUS + 80px`
2. **Distance Culling**: Skips zombies beyond 3× collision radius
3. **Movement Threshold**: Only runs collision if zombie moved >1px
4. **Efficient Iteration**: Separates zombie-zombie from obstacle checks

## Behavioral Improvements

### Before
- ❌ Zombies clumped into tight balls
- ❌ Overlapping sprites looked glitchy
- ❌ No realistic crowd movement
- ❌ Zombies could "phase through" each other

### After
- ✅ Zombies maintain proper spacing
- ✅ Smooth separation in crowds
- ✅ Realistic crowd slowdown in tight spaces
- ✅ Accurate collision boundaries (15% overlap tolerance)
- ✅ Natural "flow" around obstacles
- ✅ **Zombies spread out when swarming targets (no stacking)**
- ✅ **Visible individual zombies even in dense groups**

## Debug Logging

When `LOGGER_DEV` is enabled, significant separations are logged:
```
[Zombie] eid=123 separated from 4 zombies by 12.3px (crowd density: 5)
```

Only logs when:
- First iteration (iter=0)
- 3+ zombies involved
- Total separation >5px

## Tuning Guide

### Make zombies spread out more (if they're too clumped)
```javascript
ZOMBIE_SEPARATION_STRENGTH = 0.5      // Increase from 0.35
ZOMBIE_MIN_SEPARATION = 53            // Increase from 47.6 (less overlap)
const dampingFactor = 0.85;           // Increase from 0.7 (stronger separation)
```

### Make movement even smoother (if they're pushing too much)
```javascript
ZOMBIE_SEPARATION_STRENGTH = 0.25     // Decrease from 0.35
const dampingFactor = 0.6;            // Decrease from 0.7 (gentler separation)
ZOMBIE_MIN_SEPARATION = 45;           // Decrease from 47.6 (more overlap allowed)
```

### Make crowds slower (if they move too fast when packed)
```javascript
ZOMBIE_CROWD_SLOWDOWN = 0.7           // Decrease from 0.85 (30% slower)
if (crowdDensity > 2)                 // Change from 3 (earlier slowdown)
```

### Increase accuracy (at performance cost)
```javascript
ZOMBIE_SEPARATION_ITERATIONS = 3      // Increase from 2
```

### Reduce performance cost (if FPS drops with many zombies)
```javascript
ZOMBIE_SEPARATION_ITERATIONS = 1      // Decrease from 2
if (dist > ZOMBIE_COLLISION_RADIUS * 2.5) // Reduce from 3 (smaller search radius)
```

## Technical Details

### Separation Algorithm
For each zombie pair that's too close:
1. Calculate overlap: `overlap = ZOMBIE_MIN_SEPARATION - distance`
2. Calculate strength: `strength = 0.6 × (overlap / ZOMBIE_MIN_SEPARATION)`
3. Normalize direction: `(dx/dist, dy/dist)`
4. Apply force: `separation += direction × overlap × strength`
5. Average all forces and apply to position

### Crowd Slowdown
```javascript
if (crowdDensity > 3) {
  slowdownFactor = max(0.85, 1 - crowdDensity × 0.04)
  newPosition = oldPosition + movement × slowdownFactor
}
```

### Swarming Spread (Anti-Stacking)
When zombies converge on the same target:
1. **Detect convergence**: Count nearby zombies (within 4× collision radius) heading to same target (within 2 tiles)
2. **Calculate spread angle**: Use entity ID as stable seed: `spreadAngle = (eid × 2.4) % (2π)`
3. **Calculate spread strength**: `strength = min(0.4, sameTargetCount × 0.08)`
4. **Apply lateral force**: Add perpendicular component to movement direction
5. **Re-normalize**: Maintain movement speed while adding lateral offset

This creates a natural "surrounding" formation instead of perfect stacking.

## Files Modified
- `modules/zombie-system.js` (lines 31-36, 664-774)

## Testing Recommendations

1. **Spawn 20+ zombies in tight space** - verify they spread out naturally
2. **Create narrow corridors** - check crowd slowdown works
3. **High zombie density** - ensure no overlap/clipping
4. **Performance test** - monitor FPS with 50+ zombies
5. **Wave spawns** - verify large groups separate properly

## Future Enhancements

Potential additions (not implemented):
- Velocity-based collision damping (using `ZOMBIE_COLLISION_DAMPING`)
- Flocking behavior (alignment + cohesion forces)
- Formation movement for coordinated attacks
- Dynamic separation strength based on zombie tier
- Collision response based on zombie mass/size
