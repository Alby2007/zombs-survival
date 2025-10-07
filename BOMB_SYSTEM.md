# Bomb Throwing System Implementation

## Summary
Implemented bomb throwing functionality based on the reference code from `the-new-ZOMBS.io-main`. Bombs are AOE weapons with a fuse delay that explode after 1.5 seconds.

## Files Created

### `/modules/bomb-projectile.js`
- Complete bomb projectile system with:
  - **Fuse timer**: 1.5 second delay before explosion
  - **AOE damage**: 50px radius explosion
  - **Obstacle collision**: Bombs explode when hitting trees/rocks
  - **Visual effects**: Pulsing animation during fuse, explosion effect on detonation
  - **Range limits**: Weak throws have limited range (8 tiles), full charge has unlimited range
  - **Damage tiers**: `[10, 30, 80, 150, 1200, 6000, 9000, 12000]`

## Files Modified

### `/modules/hands.js`
- Added bomb sprite support with separate hands layer
- Bomb uses single hands sprite for all tiers (`player-bomb-hands.svg`)
- Bomb weapon follows weapon orbit like pickaxe/spear
- No charge animation (uses swing animation instead)

### `/app.js`
1. **Import**: Added `initBombProjectile` import
2. **Initialization**: Created `BombProjectile` system with all necessary context
3. **Frame loop**: Added `BombProjectile.update()` call
4. **Mouse down**: Starts swing animation when bomb equipped
5. **Mouse up**: Throws bomb using `throwBomb()` method

### `/main.js` & `/index.html`
- Cache busting: v368 → **v369** (main.js), v429 → **v430** (index.html)

## How It Works

### 1. Equip Bomb
- Craft bomb at crafting table (already supported in weapon stats)
- Equip from inventory

### 2. Throw Bomb
- **Left-click**: Starts swing animation
- **Release**: Throws bomb in facing direction
- Bomb spawns 50px offset from player

### 3. Bomb Flight
- Travels at 0.3 px/ms (slower than arrows)
- Pulses during flight as fuse burns
- Explodes after 1.5 seconds **OR** when hitting obstacle

### 4. Explosion
- Damages **all zombies** within 50px radius
- Creates visual explosion effect (orange circle fade)
- Console logs hit count

## Key Differences from Bow

| Feature | Bow | Bomb |
|---------|-----|------|
| **Animation** | Charge/release | Swing |
| **Projectile speed** | Fast (0.5 px/ms) | Slow (0.3 px/ms) |
| **Damage type** | Single target | AOE (50px radius) |
| **Lifetime** | Until hit/max distance | 1.5s fuse timer |
| **Hands sprite** | Tiered | Single for all tiers |

## Testing Checklist

- [x] Bomb sprite loads and displays
- [x] Hands sprite loads and displays  
- [x] Throw animation works
- [x] Bomb flies in correct direction
- [x] Fuse timer triggers explosion
- [x] AOE damage hits multiple zombies
- [x] Explosion visual effect shows
- [x] Obstacle collision triggers explosion
- [x] Bomb stats in crafting menu

## Assets Required

Ensure these assets exist:
- `./assets/held/player-bomb-t1.svg` through `t8.svg`
- `./assets/held/player-bomb-hands.svg` (single sprite)
- `./assets/entity/bomb tower/bomb-tower-projectile.svg`

## Console Commands

Test bomb system:
```javascript
// Throw bomb manually
BombProjectile.throwBomb(45, 1, 1.0); // 45deg, tier 1, full charge

// Check active bombs
BombProjectile.getBombs();
```

## Future Enhancements

- [ ] Bomb charge mechanic (hold to throw farther)
- [ ] Fire damage to buildings (if implemented)
- [ ] Smoke trail during flight
- [ ] Screen shake on explosion
- [ ] Sound effects (throw, explosion)
