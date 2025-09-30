# Combat System Guide

## Overview
The combat module (`modules/combat.js`) handles all weapon attacks, damage calculation, and combat mechanics. It's separate from harvesting to support pure combat weapons (like spears) while allowing dual-use weapons (like pickaxes).

## Architecture

### Modules
- **`combat.js`**: Pure combat logic (damage, target detection, attack patterns)
- **`harvesting.js`**: Resource collection logic + dual-use weapon integration
- **`zombie-system.js`**: Zombie AI, health, attacks

### Dual-Use Weapons
Weapons like the pickaxe can harvest resources AND deal combat damage:
1. Player swings pickaxe
2. Harvesting module checks for harvestable entities (trees/stones)
3. Combat module checks for zombies in attack area
4. Both systems apply their effects simultaneously

## Weapon Stats

### Pickaxe (Dual-Use: Harvesting + Combat)
- **Tier 1**: 25 damage, 2.0 tile range, 3-tile sweep, max 3 targets
- **Tier 2**: 40 damage, 2.2 tile range, 3-tile sweep, max 3 targets
- **Tier 3**: 60 damage, 2.5 tile range, 3-tile sweep, max 3 targets

Pattern: **Sweep** - 3x1 area in facing direction

### Spear (Combat Only)
- **Tier 1**: 35 damage, 3.0 tile range, 1-tile width, max 1 target
- **Tier 2**: 55 damage, 3.5 tile range, 1-tile width, max 1 target
- **Tier 3**: 80 damage, 4.0 tile range, 1-tile width, max 1 target

Pattern: **Thrust** - Direct line attack

## Attack Patterns

### Sweep Pattern
- Area: 3 tiles wide × facing direction
- Angle check: `dot > 0.3` (facing forward)
- Perpendicular check: Target must be within sweep width
- Best for: Multiple enemies, close combat

### Thrust Pattern
- Area: 1 tile wide × facing direction
- Angle check: `dot > 0.7` (very precise aim)
- Best for: Single target, longer range

## Adding New Weapons

### 1. Define Stats in `combat.js`
```javascript
const WEAPON_STATS = {
  sword: {
    tier1: { damage: 30, pattern: 'sweep', range: 1.8, width: 2, maxTargets: 2 },
    tier2: { damage: 50, pattern: 'sweep', range: 2.0, width: 2, maxTargets: 3 },
  },
};
```

### 2. For Dual-Use Weapons
If the weapon should also harvest:
- Add to harvesting module's equipped item check
- Ensure `onCombatSwing` callback is triggered

### 3. For Combat-Only Weapons
- Create separate swing animation/system
- Call `Combat.applyCombatAttack()` directly
- No integration with harvesting module needed

## Combat Flow

### Pickaxe Attack
1. Player clicks (LMB)
2. Harvesting module starts swing animation
3. At swing peak (end of forward arc):
   - Harvest check runs (trees/stones)
   - Combat callback fires: `onCombatSwing(facingDeg)`
   - Combat module checks for zombies in 3x1 sweep
   - Up to 3 zombies take 25 damage (tier 1)

### Target Detection
```javascript
// Check if zombie is in range
dist <= reachPx + core

// Check if zombie is in sweep area
dot > 0.3 && perpDist <= sweepWidth

// Sort by distance and limit targets
targets = zombiesInRange.sort(by distance).slice(0, maxTargets)
```

### Damage Application
```javascript
newHealth = max(0, currentHealth - damage)
ZombieHealth.set(eid, newHealth)

// Visual feedback
animateCombatHit(zombieElement)

// Check death
if (newHealth <= 0) {
  onZombieKilled(eid)
}
```

## Integration Points

### app.js
- Initializes both Combat and Harvesting modules
- Passes `onCombatSwing` callback to Harvesting
- Handles zombie removal on death
- Rebuilds collision hash after zombie death

### harvesting.js
- Manages swing timing and animation
- Calls `onCombatSwing` at swing peak
- Remains focused on resource collection

### combat.js
- Pure combat logic (no UI, no animation control)
- Receives facing direction and weapon info
- Returns hit count for feedback

## Future Expansion

### Easy to Add
- ✅ New weapon types (bow, sword, hammer, etc.)
- ✅ New attack patterns (cone, circle, line, etc.)
- ✅ Weapon special effects (knockback, stun, bleed, etc.)
- ✅ Combo systems (chain attacks)
- ✅ Critical hits
- ✅ Damage types (physical, magical, etc.)

### Architecture Benefits
- Combat logic isolated from UI/animation
- Easy to test weapon balance
- Can add weapons without touching harvesting
- Dual-use weapons supported naturally
- Extensible pattern system

## Current Stats

- **Player Health**: 750 HP
- **Zombie Health**: 100 HP (tier 0 base)
- **Zombie Speed**: 200 px/s (player is 280 px/s)
- **Zombie Damage**: 10 per attack
- **Pickaxe T1**: 25 damage → 4 hits to kill tier 0 zombie
