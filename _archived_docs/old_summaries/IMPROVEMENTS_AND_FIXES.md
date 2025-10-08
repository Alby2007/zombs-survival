# Game Improvements & Fixes Needed

## 🔴 CRITICAL - Missing Core Features

### 1. **Tower Combat System - NOT IMPLEMENTED**
**Priority: HIGHEST**
- ✅ Towers rotate heads to track zombies (DONE)
- ❌ **Towers don't shoot projectiles**
- ❌ **Towers don't deal damage to zombies**
- ❌ **No attack cooldown/fire rate system**
- ❌ **No projectile visual effects**

**Impact:** Towers are purely decorative. Game is unplayable as intended.

**Assets Available:**
- Arrow projectile: `assets/entity/arrow tower/Projectile/arrow-tower-projectile.svg`
- Cannon projectile: `assets/entity/cannon/Projectile/cannon-tower-projectile.svg`
- Bomb projectile: `assets/entity/bomb tower/Projectile/bomb-tower-projectile.svg`

**Recommended Implementation:**
1. Create `modules/tower-combat.js` with projectile system
2. Add projectile ECS components: `ProjectileOwner`, `ProjectileTarget`, `ProjectileSpeed`, `ProjectileLifetime`
3. Integrate with existing targeting system
4. Tower fire rates: Arrow (fast), Cannon (slow, AOE), Bomb (very slow, large AOE)

---

### 2. **Melee Tower - No Rotation System**
**Priority: HIGH**
- Arrow/Cannon towers rotate ✅
- Melee tower has head + middle segments but no rotation logic
- Melee should swing/rotate to attack nearby zombies

**Required:**
- Add melee tower to `TARGETING_TOWERS` set
- Implement swing animation (rotate head + middle together)
- Close-range damage dealing (no projectile)

---

### 3. **Mage Tower - Not Implemented**
**Priority: MEDIUM**
- Head rotation needed
- Multi-projectile system (fires 3-5 projectiles in spread pattern)
- Assets exist: `mage-tower-t1-base.svg`, `mage-tower-t1-head.svg`

---

### 4. **Bomb Tower - No AOE Damage**
**Priority: MEDIUM**
- Currently targets single zombie
- Should deal area-of-effect damage on impact
- Needs explosion radius and damage falloff

---

## 🟡 HIGH PRIORITY - Gameplay Issues

### 5. **Wave System - Not Implemented**
- Wave counter exists in UI but doesn't do anything
- No zombie spawning waves
- No difficulty progression

**Recommended:**
- Create `modules/wave-system.js`
- Spawn zombies in waves with increasing difficulty
- Wave clear rewards (tokens/resources)

---

### 6. **Gold Stash - No Zombie Targeting Logic**
- "Stash" zombies exist but AI may not properly pathfind to stash
- Stash damage/destruction not implemented
- Game over condition not defined

**Required:**
- Verify zombie pathfinding to gold stash
- Implement stash health system
- Game over when stash destroyed

---

### 7. **Resource Generation - Incomplete**
- Gold Mine placed but doesn't generate gold
- No passive income system

**Required:**
- Create `modules/resource-generation.js`
- Gold Mine: generates gold per second based on tier
- Update UI to show generation rates

---

### 8. **Tower Upgrades - Not Implemented**
- Towers can be placed but not upgraded
- No tier 2/3 systems
- Upgrade costs not integrated

**Required:**
- Tower upgrade UI (right-click or button)
- Swap sprites on upgrade
- Increase damage/range/fire rate per tier

---

### 9. **Building Sell System - Partial**
- Sell event handler exists but refund logic unclear
- No confirmation dialog

**Recommended:**
- Add sell confirmation
- Refund 50-75% of building cost
- Visual feedback on sell

---

## 🟢 MEDIUM PRIORITY - Quality of Life

### 10. **Performance - Frame Budget Violations**
- Console shows frequent frame budget violations (>16.67ms)
- Likely from culling/rendering every nature node

**Optimization Targets:**
- Reduce collision hash queries
- Batch DOM updates
- Optimize zombie pathfinding (run less frequently)
- Use object pooling for projectiles

---

### 11. **Save System - Incomplete**
- Autosave implemented
- Tower data may not save correctly (missing targeting state)
- Zombie state not saved

**Fix:**
- Ensure tower registration survives load
- Don't save zombie positions (spawn fresh on load)
- Save wave progress

---

### 12. **Zombie Pathfinding - Basic**
- Zombies walk straight to target
- No obstacle avoidance around walls
- Can get stuck on buildings

**Enhancement:**
- Add wall collision detection for zombies
- Simple pathfinding (wall avoidance)
- Unstuck logic if zombie doesn't move for N seconds

---

### 13. **Health Bars - Missing for Player**
- Zombie health bars ✅ (shows on damage)
- Player health bar exists but hard to see/understand
- Building health bars don't exist

**Enhancement:**
- Make player health bar more prominent
- Add health bars for Gold Stash
- Show tower health if towers can be damaged

---

### 14. **Inventory System - Incomplete**
- Pickaxe (slot 0) works
- Slots 1-6 empty, no items
- Spear exists in code but not placeable in inventory

**Required:**
- Add spear to inventory (slot 1)
- Add other weapons/tools
- Item unlocking/crafting (use crafting table building)

---

### 15. **Day/Night Cycle - Visual Only**
- Time-of-day overlay works
- No gameplay effects (zombies stronger at night, etc.)

**Enhancement:**
- Zombie spawn rates increase at night
- Zombie stats boost at night
- Player vision reduced at night

---

## 🔵 LOW PRIORITY - Polish

### 16. **UI Tooltips - Basic**
- Build menu tooltips exist
- Missing tooltips for:
  - Placed buildings (show stats on hover)
  - Inventory items
  - Resources (show generation rates)

---

### 17. **Audio - Not Implemented**
- No sound effects
- No music

**Recommended:**
- Add tower firing sounds
- Zombie damage/death sounds
- Ambient music
- UI click sounds

---

### 18. **Visual Effects - Minimal**
- Combat hit animation exists (flash + scale)
- Missing:
  - Projectile trails
  - Explosion effects
  - Blood/damage particles
  - Building placement effects

---

### 19. **Minimap - Basic**
- Shows player position
- Doesn't show zombies, buildings, or stash

**Enhancement:**
- Show gold stash (yellow dot)
- Show zombies (red dots)
- Show towers (blue dots)

---

### 20. **Tutorial/Help - Missing**
- No in-game tutorial
- No help menu
- New players won't know controls

**Required:**
- Landing screen instructions
- In-game hint system
- Controls reference (H key?)

---

## 📋 Code Quality Issues

### 21. **Unused Imports**
- `TowerTargetX`, `TowerTargetY` imported but unused (in `app.js`)
- Clean up ECS component imports

### 22. **Console.log Cleanup**
- Remove production console.log statements
- Keep only debug/warn/error through logger

### 23. **Error Handling**
- Many `guardCall` wrappers exist ✅
- Add more try-catch in critical paths (save/load)

### 24. **Code Documentation**
- Most modules have JSDoc ✅
- Add inline comments for complex algorithms (pathfinding, targeting)

---

## 🎯 Recommended Implementation Order

### Phase 1: Make Game Playable (Week 1)
1. **Tower Combat System** - Shoot projectiles, deal damage
2. **Wave System** - Spawn zombie waves
3. **Gold Stash Targeting** - Ensure stash zombies attack stash
4. **Game Over** - Stash destroyed = game over

### Phase 2: Core Gameplay Loop (Week 2)
5. **Resource Generation** - Gold mine generates gold
6. **Tower Upgrades** - Upgrade to tier 2/3
7. **Melee Tower Combat** - Swing and damage
8. **Inventory Items** - Add spear and other weapons

### Phase 3: Polish & Balance (Week 3)
9. **Performance Optimization** - Fix frame drops
10. **Visual Effects** - Projectile trails, explosions
11. **Audio** - Sound effects and music
12. **Tutorial** - Help new players

### Phase 4: Advanced Features (Week 4+)
13. **Mage Tower** - Multi-projectile system
14. **Zombie Pathfinding** - Smart obstacle avoidance
15. **Day/Night Gameplay** - Night difficulty increase
16. **Advanced Minimap** - Show all entities

---

## 🐛 Known Bugs

1. **Console Warnings on Tower Placement**
   - `[Tower] No headEl found` occasionally appears
   - Head element query may fail on rapid placement
   - **Fix:** Add retry logic or delay query

2. **Zombie Health Calculation**
   - Missing `ZombieHealth` import was causing targeting to fail (FIXED ✅)
   - Verify all zombie stats calculate correctly

3. **Tree Lifecycle**
   - Border trees marked as "Infinity" hits but may still be harvestable
   - **Fix:** Add proper border tree protection

4. **Building Overlap**
   - Entity grid prevents overlap, but edge cases exist
   - 2x2 buildings near borders may clip

5. **Save/Load State**
   - Tower targeting state lost on load
   - Zombies not cleared before load
   - **Fix:** Clear all zombies on game start from save

---

## 📊 Performance Metrics

Current performance issues logged:
- Frame budget violations: 20-30ms (target: 16.67ms)
- Main culprits:
  - Tree lifecycle updates
  - Zombie pathfinding every frame
  - Collision hash queries

**Target Metrics:**
- 60 FPS sustained with 50 zombies + 20 towers
- Load time < 2 seconds
- Save/Load < 500ms

---

## Summary

**Total Issues Identified:** 24
- Critical (P0): 4
- High Priority (P1): 6  
- Medium Priority (P2): 5
- Low Priority (P3): 4
- Code Quality: 4
- Bugs: 5

**Most Critical:**
1. Tower combat system (shoot + damage)
2. Wave spawning system
3. Resource generation
4. Tower upgrades

**Next Steps:**
1. Implement tower projectile system
2. Create wave manager
3. Add resource generation
4. Performance profiling and optimization
