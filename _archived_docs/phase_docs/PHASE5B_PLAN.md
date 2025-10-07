# Phase 5B: Combat System V2 - Projectile Pooling

## Optimization Strategy

### Current System (tower-combat.js)
```javascript
function createProjectile(...) {
  const projEid = ecsCreateEntity(); // ❌ Creates new entity every shot
  // ...setup projectile...
}

function destroyProjectile(...) {
  ecsDestroyEntity(projEid); // ❌ Destroys entity, triggers GC
}
```

### Optimized System (tower-combat-v2.js)
```javascript
// Pre-allocate 50 projectile entities
const projectilePool = [];
for (let i = 0; i < 50; i++) {
  projectilePool.push(ecsCreateEntity());
}

function getProjectileFromPool() {
  return projectilePool.pop() || ecsCreateEntity(); // ✅ Reuse or create if needed
}

function returnProjectileToPool(projEid) {
  // Reset all components
  projectilePool.push(projEid); // ✅ No GC, just reuse
}
```

## Benefits

### Memory & GC
- **Before**: Create/destroy 10-50 entities per second
- **After**: Reuse same 50 entities → Zero GC from projectiles

### Performance
- **Before**: Entity creation triggers ECS cache invalidation
- **After**: No cache invalidation, just component updates

### Expected Impact
- 5-10% less GC pressure in heavy combat
- Smoother frame times during large waves
- Same visual behavior

## API Compatibility

✅ 100% compatible - same exports:
- `processTowerAttacks(now)`
- `updateProjectiles(frameDt, now, playerPos)`
- `clearAllProjectiles()`
- `getActiveProjectileCount()`
- `MeleeTowerMiddleEl`
- `MeleeTowerHeadEl`

## Implementation Steps

1. Create `object-pool.js` helper
2. Create `tower-combat-v2.js` with pooling
3. Change import in `app.js`
4. Test

Ready to implement?
