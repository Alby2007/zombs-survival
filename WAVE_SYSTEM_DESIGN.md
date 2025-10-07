# Wave System Design Reference

## Zombie Types Overview

### Zombie Colors (Difficulty Progression)
1. 🟢 **Green** - Basic/Starter zombies
2. 🔵 **Blue** - Medium difficulty
3. 🔴 **Red** - High difficulty
4. 🟡 **Yellow** - Advanced difficulty
5. 🟣 **Purple** - Elite difficulty
6. 🟠 **Orange** - Maximum difficulty (Tier 1+ only, no T0)

### Zombie Classes
- **Melee Zombies** - `ZombieModel` - All colors, Tier 1-10
  - Target: Player or Gold Stash
  - Attack: Close-range melee
  - Assets: base.svg + weapon.svg

- **Ranged Zombies** - `ZombieRangedModel` - Green only (T1+)
  - Target: Player or buildings
  - Attack: Bow projectiles at range
  - Assets: base.svg + bow.svg + bow-hands.svg
  - Health bar: Orange color (r:184, g:70, b:20)

### Zombie Tier Stats (Current Implementation)

| Tier | Health Mult | Speed Mult | Damage Mult |
|------|-------------|------------|-------------|
| T0   | 1.0×        | 1.0×       | 1.0×        |
| T1   | 1.5×        | 1.2×       | 1.3×        |
| T2   | 2.0×        | 1.4×       | 1.6×        |
| T3   | 3.0×        | 1.6×       | 2.0×        |

**Base Stats:**
- Base Class: 100 HP, 50 px/s, 10 damage
- Stash Class: 150 HP, 40 px/s, 15 damage

---

## Wave Progression Table

### Early Waves (1-10) - Green Zombies

| Wave | Zombie Composition | Total Count | Duration | Notes |
|------|-------------------|-------------|----------|-------|
| 1    | 5× Green T1       | 5           | ~30s     | Tutorial wave |
| 2    | 8× Green T1       | 8           | ~35s     | Basic combat |
| 3    | 10× Green T1, 2× Green T2 | 12  | ~45s     | First T2 introduction |
| 4    | 8× Green T2, 4× Green T1 | 12   | ~50s     | More T2 |
| 5    | 15× Green T2      | 15          | ~60s     | Pure T2 wave |
| 6    | 12× Green T2, 4× Green T3 | 16 | ~70s     | First T3 zombies |
| 7    | 10× Green T3, 8× Green T2 | 18 | ~75s     | Mixed difficulty |
| 8    | 15× Green T3, 5× Green T2 | 20 | ~80s     | Mostly T3 |
| 9    | 18× Green T3, 4× Green T2 | 22 | ~85s     | Heavy T3 |
| 10   | 20× Green T3, 1× Ranged Green T1 | 21 | ~2min | **BOSS WAVE** - First ranged zombie! |

### Mid Waves (11-20) - Blue Introduction

| Wave | Zombie Composition | Total Count | Duration | Notes |
|------|-------------------|-------------|----------|-------|
| 11   | 15× Green T3, 5× Blue T1 | 20 | ~90s     | Blue zombies introduced |
| 12   | 12× Green T3, 8× Blue T1 | 20 | ~95s     | More blues |
| 13   | 10× Green T3, 10× Blue T2 | 20 | ~100s    | Blue T2 appears |
| 14   | 8× Blue T2, 12× Blue T1 | 20 | ~105s    | Blue majority |
| 15   | 15× Blue T2, 5× Blue T3, 2× Ranged Green T1 | 22 | ~2.5min  | **MID-BOSS** - Multiple ranged |
| 16   | 12× Blue T3, 8× Blue T2 | 20 | ~110s    | Blue T3 heavy |
| 17   | 15× Blue T3, 5× Green T3 | 20 | ~115s    | Full blue wave |
| 18   | 10× Blue T3, 10× Blue T2 | 20 | ~115s    | Mixed blue |
| 19   | 18× Blue T3, 4× Blue T2 | 22 | ~120s    | Mostly T3 |
| 20   | 20× Blue T3, 3× Ranged Green T1 | 23 | ~3min    | **BOSS WAVE** - Ranged support |

### Advanced Waves (21-30) - Red Zombies

| Wave | Zombie Composition | Total Count | Duration | Notes |
|------|-------------------|-------------|----------|-------|
| 21   | 15× Blue T3, 8× Red T1 | 23 | ~2min    | Red zombies introduced |
| 22   | 12× Blue T3, 10× Red T1 | 22 | ~2min    | Mixed red/blue |
| 23   | 10× Red T2, 12× Blue T3 | 22 | ~2.2min  | Red T2 appears |
| 24   | 15× Red T2, 8× Red T1 | 23 | ~2.3min  | Red majority |
| 25   | 18× Red T2, 5× Red T3, 3× Ranged Green T1 | 26 | ~3.5min  | **MID-BOSS** - Red T3 intro |
| 26   | 15× Red T3, 8× Red T2 | 23 | ~2.5min  | Heavy T3 reds |
| 27   | 12× Red T3, 10× Blue T3 | 22 | ~2.5min  | Mixed elite |
| 28   | 20× Red T3, 5× Red T2 | 25 | ~2.7min  | Red dominance |
| 29   | 18× Red T3, 8× Blue T3 | 26 | ~2.8min  | Elite mix |
| 30   | 22× Red T3, 5× Ranged Green T1 | 27 | ~4min    | **BOSS WAVE** - Mass elite |

### Elite Waves (31-40) - Yellow Zombies

| Wave | Zombie Composition | Total Count | Duration | Notes |
|------|-------------------|-------------|----------|-------|
| 31   | 18× Red T3, 8× Yellow T1 | 26 | ~3min    | Yellow introduced |
| 32   | 15× Red T3, 10× Yellow T1 | 25 | ~3min    | More yellows |
| 33   | 12× Red T3, 12× Yellow T2 | 24 | ~3.2min  | Yellow T2 |
| 34   | 10× Yellow T2, 15× Red T3 | 25 | ~3.3min  | Yellow growing |
| 35   | 18× Yellow T2, 8× Yellow T3, 4× Ranged Green T1 | 30 | ~4.5min  | **MID-BOSS** - Yellow T3 |
| 36   | 15× Yellow T3, 10× Yellow T2 | 25 | ~3.5min  | Yellow majority |
| 37   | 20× Yellow T3, 8× Red T3 | 28 | ~3.7min  | Heavy yellows |
| 38   | 18× Yellow T3, 12× Yellow T2 | 30 | ~3.8min  | Full yellow |
| 39   | 22× Yellow T3, 10× Red T3 | 32 | ~4min    | Elite swarm |
| 40   | 25× Yellow T3, 6× Ranged Green T1 | 31 | ~5min    | **BOSS WAVE** - Massive wave |

### Master Waves (41-50) - Purple Zombies

| Wave | Zombie Composition | Total Count | Duration | Notes |
|------|-------------------|-------------|----------|-------|
| 41   | 20× Yellow T3, 10× Purple T1 | 30 | ~4min    | Purple introduced |
| 42   | 15× Yellow T3, 12× Purple T1 | 27 | ~4min    | More purples |
| 43   | 12× Yellow T3, 15× Purple T2 | 27 | ~4.2min  | Purple T2 |
| 44   | 10× Purple T2, 15× Yellow T3 | 25 | ~4.3min  | Purple growing |
| 45   | 20× Purple T2, 10× Purple T3, 5× Ranged Green T1 | 35 | ~5.5min  | **MID-BOSS** - Purple T3 |
| 46   | 18× Purple T3, 12× Purple T2 | 30 | ~4.5min  | Purple majority |
| 47   | 22× Purple T3, 10× Yellow T3 | 32 | ~4.7min  | Elite purples |
| 48   | 25× Purple T3, 8× Purple T2 | 33 | ~5min    | Heavy purples |
| 49   | 28× Purple T3, 8× Yellow T3 | 36 | ~5.2min  | Purple swarm |
| 50   | 30× Purple T3, 8× Ranged Green T1 | 38 | ~6min    | **MAJOR BOSS** - Milestone |

### Legendary Waves (51-75) - Orange Zombies

| Wave | Zombie Composition | Total Count | Duration | Notes |
|------|-------------------|-------------|----------|-------|
| 51   | 25× Purple T3, 10× Orange T1 | 35 | ~5min    | **ORANGE INTRODUCED!** |
| 52   | 22× Purple T3, 12× Orange T1 | 34 | ~5min    | More orange |
| 53   | 20× Purple T3, 15× Orange T2 | 35 | ~5.3min  | Orange T2 |
| 54   | 18× Orange T2, 15× Purple T3 | 33 | ~5.5min  | Orange growing |
| 55   | 22× Orange T2, 10× Orange T3, 6× Ranged Green T1 | 38 | ~6.5min  | **MID-BOSS** - Orange T3 |
| 56   | 20× Orange T3, 12× Orange T2 | 32 | ~5.7min  | Orange majority |
| 57   | 24× Orange T3, 10× Purple T3 | 34 | ~6min    | Heavy orange |
| 58   | 26× Orange T3, 8× Orange T2 | 34 | ~6.2min  | Elite orange |
| 59   | 28× Orange T3, 10× Purple T3 | 38 | ~6.5min  | Orange swarm |
| 60   | 32× Orange T3, 10× Ranged Green T1 | 42 | ~7min    | **MAJOR BOSS** - Milestone |
| 61-74 | Scaling orange waves... | 35-45 | 6-8min   | Progressive difficulty |
| 75   | 40× Orange T3, 15× Ranged Green T1 | 55 | ~10min   | **MEGA BOSS** - Massive endgame |

### Nightmare Waves (76-100+) - Maximum Difficulty

| Wave | Zombie Composition | Total Count | Duration | Notes |
|------|-------------------|-------------|----------|-------|
| 76-79 | 35-45× Orange T3 + 10-15× Ranged | 45-60 | 8-10min  | Constant pressure |
| 80   | 50× Orange T3, 20× Ranged Green T1 | 70 | ~12min   | **MAJOR BOSS** |
| 81-89 | 40-50× Orange T3 + 12-18× Ranged | 52-68 | 9-11min  | Escalating |
| 90   | 60× Orange T3, 25× Ranged Green T1 | 85 | ~15min   | **MAJOR BOSS** |
| 91-99 | 45-60× Orange T3 + 15-25× Ranged | 60-85 | 10-13min | Maximum difficulty |
| 100  | 75× Orange T3, 35× Ranged Green T1 | 110 | ~20min   | **FINAL BOSS** |
| 100+ | Infinite scaling... | 60-120+ | 10-20min | Endless mode |

---

## Wave Mechanics

### Spawn Patterns
- **Initial spawn:** All zombies at wave start from large distance away from base
- **Spawn locations:** Random positions around perimeter 
- **Spawn delay:** 0.5-1 second stagger between individual zombies


### Special Wave Types
- **Boss Waves (every 5th):** Include ranged zombies + higher counts
- **Major Boss (every 10th):** Significantly harder, extra rewards
- **Speed Waves (random):** 1.5× zombie speed multiplier
- **Tank Waves (random):** 2.0× zombie health multiplier
- **Swarm Waves (random):** 2× zombie count, 0.7× health

### Wave Rewards
```javascript
// Base rewards per wave clear
woodReward = 10 + (wave × 2);
stoneReward = 5 + wave;
goldReward = 20 + (wave × 5);

// Boss wave multiplier: ×2
// Major boss multiplier: ×3
```

### Difficulty Scaling Formulas
```javascript
// Zombie count per wave
baseCount = 5;
countIncrease = Math.floor(wave / 2);
totalCount = baseCount + countIncrease;

// Zombie tier distribution
if (wave <= 10) {
  // Green only, gradually introduce T1→T2→T3
}
else if (wave <= 20) {
  // Transition to blue zombies
}
// ... etc per color progression table above
```

---

## Implementation Notes

### Current Status
- ✅ Zombie spawning system functional
- ✅ Multiple colors supported (green/blue/red/etc.)
- ✅ Tier system with stat multipliers (T0-T3)
- ❌ **Wave system not yet implemented**
- ❌ Wave counter exists but non-functional
- ❌ No automatic wave progression
- ❌ No wave rewards

### Required Files to Create
1. **`modules/wave-system.js`** - Core wave logic
   - Track current wave number
   - Spawn zombies per wave configuration
   - Wave timer/countdown
   - Wave completion detection
   - Reward distribution

2. **`modules/wave-configs.js`** - Wave definitions
   - Define zombie composition per wave
   - Special wave modifiers
   - Reward tables

3. **Wave UI Updates** - Update existing UI
   - Wave countdown timer
   - "Wave X approaching..." notification
   - Wave completion celebration
   - Rewards popup

### Asset Requirements
Currently have:
- ✅ Green zombie T0-T3 assets
- ✅ Ranged green zombie assets
- ❓ Blue/Red/Yellow/Purple/Orange zombie assets (need to verify)

### Testing Checklist
- [ ] Wave 1 spawns correctly
- [ ] Wave completion detection works
- [ ] Wave cooldown timer functions
- [ ] Rewards granted on wave clear
- [ ] Boss waves spawn ranged zombies
- [ ] Orange zombies only spawn T1+ (no T0)
- [ ] Wave counter increments properly
- [ ] Game over on gold stash destruction
- [ ] Save/load preserves wave number

---

## Zombie Asset Paths (Official Format)

### Melee Zombies
```
/asset/image/entity/zombie-{color}/zombie-{color}-t{tier}-base.svg
/asset/image/entity/zombie-{color}/zombie-{color}-t{tier}-weapon.svg
```

Examples:
- `zombie-green/zombie-green-t1-base.svg`
- `zombie-blue/zombie-blue-t2-weapon.svg`
- `zombie-orange/zombie-orange-t5-base.svg`

### Ranged Zombies
```
/asset/image/entity/zombie-ranged-{color}/zombie-ranged-{color}-t{tier}-base.svg
/asset/image/entity/zombie-ranged-{color}/zombie-ranged-{color}-t{tier}-bow.svg
/asset/image/entity/zombie-ranged-{color}/zombie-ranged-{color}-t{tier}-bow-hands.svg
```

Example:
- `zombie-ranged-green/zombie-ranged-green-t1-base.svg`
- `zombie-ranged-green/zombie-ranged-green-t1-bow.svg`
- `zombie-ranged-green/zombie-ranged-green-t1-bow-hands.svg`

---

## Balance Considerations

### Early Game (Waves 1-10)
- **Goal:** Tutorial, learn mechanics
- **Challenge:** Low - Players build basic defenses
- **Tower tier needed:** T1-T2 towers sufficient
- **Economy:** Enough resources to build 3-4 towers

### Mid Game (Waves 11-30)
- **Goal:** Establish strong defense
- **Challenge:** Medium - Need tower upgrades
- **Tower tier needed:** T3-T5 recommended
- **Economy:** Resource generation becomes important (gold mines)

### Late Game (Waves 31-60)
- **Goal:** Optimize and max out defenses
- **Challenge:** High - Requires T6-T8 towers
- **Tower tier needed:** T7+ with strategic placement
- **Economy:** Need multiple gold mines for expensive upgrades

### End Game (Waves 61-100+)
- **Goal:** Survival, min-max strategy
- **Challenge:** Extreme - T9 towers essential
- **Tower tier needed:** T9 towers, perfect positioning
- **Economy:** Full resource infrastructure required

---

## Future Enhancements

### Planned Features
1. **Boss Zombies** - Special zombie types on milestone waves (10, 20, 30, etc.)
   - 5× health, 2× damage, 1.5× size
   - Special abilities (AOE damage, healing others, etc.)

2. **Night Waves** - Harder versions during night cycle
   - 1.3× zombie stats
   - Reduced tower range
   - Higher rewards

3. **Elite Modifiers** - Random wave mutations
   - Speed boost
   - Health boost
   - Regeneration
   - Split on death

4. **Survival Mode** - Endless waves
   - Infinite scaling difficulty
   - Leaderboard competition
   - Special cosmetic rewards

5. **Custom Waves** - Player-defined
   - Wave editor
   - Community sharing
   - Challenge mode
