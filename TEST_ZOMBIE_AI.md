# Testing Zombie AI System

## Quick Test Steps

### 1. Start the Game
```bash
npm start
```
Open `http://localhost:5173`

### 2. Enable Dev Mode
Open console (F12) and check for:
```
[ZombieSystem] AI system initialized
```

### 3. Spawn Stash Zombies
- Open admin console (press H if hidden)
- Click **"🧟 Horde (10)"** button
- Click on map to spawn 10 T3 stash-targeting zombies

### 4. Build Defenses
- Place your **Gold Stash**
- Build **Arrow Towers** (Tier 1 or higher) near the zombies' path
- Watch for arrows being fired

### 5. Observe AI Behavior

**What you should see:**
- ✅ Zombies **dodge** when arrows come near them
- ✅ Zombies move **perpendicular** to arrow trajectory
- ✅ Zombies maintain **spacing** (not overlapping)
- ✅ Console logs showing AI activity (if dev mode)

**Console Output (Dev Mode):**
```
[ZombieAI] Checking 3 projectiles for avoidance
[ZombieAI] eid=123 class=stash avoiding (threat: 0.75, adjust: 0.45, -0.32)
[ZombieAI] Detected 2 projectile threats, max threat: 0.85
```

### 6. Test Different Scenarios

**Scenario A: Single Arrow Tower**
- 1 arrow tower shooting at zombies
- Zombies should dodge individual arrows

**Scenario B: Multiple Towers**
- 3-4 arrow towers creating crossfire
- Zombies should navigate between projectiles

**Scenario C: Crowded Path**
- Narrow corridor with towers on sides
- Zombies should maintain formation while dodging

## Troubleshooting

### "I don't see any dodging behavior"

**Check 1: Are zombies stash-targeting?**
- AI only works on stash zombies (not player-targeting)
- Horde button spawns stash zombies correctly

**Check 2: Are arrows being fired?**
- Arrow towers need to be in range
- Check console for arrow creation

**Check 3: Check console for errors**
```
[ZombieAI] getAllProjectiles is not available  ❌ BAD
[ZombieSystem] AI system initialized           ✅ GOOD
```

**Check 4: Verify arrow velocity**
Open console and run:
```javascript
ArrowProjectile.getArrows()[0]
// Should show: {x, y, vx, vy, active: true, ...}
```

### "Zombies still stack on each other"

The AI **spacing** is gentle (30% force). It works with the collision system:
- **Collision system**: Prevents overlap (strong force)
- **AI spacing**: Maintains formation (gentle force)
- **Swarming spread**: Spreads at target (lateral force)

All three work together!

### "Console shows warnings"

**Warning: `getAllProjectiles is not available`**
- ArrowProjectile or BombProjectile not initialized yet
- This is normal at startup, should resolve after game starts

**Warning: Multiple times per second**
- If this persists during gameplay, there's an initialization order issue

## Performance Check

Run in console:
```javascript
// Check number of zombies
ZombieSystem.getZombies().length

// Check number of arrows
ArrowProjectile.getArrows().length

// Both together for AI workload
console.log(`AI Load: ${ZombieSystem.getZombies().length} zombies × ${ArrowProjectile.getArrows().length} arrows`)
```

**Expected Performance:**
- 10 zombies + 5 arrows = ~0.2ms per frame
- 50 zombies + 20 arrows = ~1.5ms per frame

## Visual Indicators

### Good AI Behavior
```
Before (no AI):
🧟→→→ ⚡ [arrow hits zombie directly]

After (with AI):  
🧟
  ↘→→ ⚡ [zombie dodges down/up]
    🧟
```

### Spacing Behavior
```
Before (collision only):
🧟🧟🧟 [touching but not overlapping]

After (AI spacing):
🧟  🧟  🧟 [comfortable spacing]
```

### Multiple Threats
```
Arrow 1: ↓↓↓
         🧟 [dodges diagonally]
Arrow 2: →→→
```

## Debug Commands

### Enable/Disable AI Logging
In console:
```javascript
// More verbose logging (modify LOGGER_DEV checks)
localStorage.setItem('debugZombieAI', 'true')

// Check if AI is active
console.log('AI Active:', ZombieSystem.toString().includes('zombieAI'))
```

### Manual AI Test
```javascript
// Get a zombie
const zombies = ZombieSystem.getZombies()
const zombie = zombies.find(z => ZombieClass.get(z) === 'stash')

// Check AI is calculating
console.log('Zombie class:', ZombieClass.get(zombie))
console.log('Projectiles:', ArrowProjectile.getArrows().length)
```

## Success Criteria

✅ **AI is working if:**
1. Console shows `[ZombieSystem] AI system initialized`
2. Stash zombies change direction when arrows approach
3. Zombies don't move in perfectly straight lines toward stash
4. Multiple zombies maintain visible spacing
5. Console shows `[ZombieAI]` debug messages when arrows are near

❌ **AI is NOT working if:**
1. Zombies walk straight through arrows
2. All zombies stack perfectly on stash
3. No `[ZombieAI]` messages in console even with many arrows
4. Console shows `getAllProjectiles is not available` during gameplay

## Next Steps

Once AI is confirmed working:
1. Tune parameters in `/modules/zombie-ai.js`
2. Adjust detection radius, avoidance strength, etc.
3. Test with waves (not just manual spawns)
4. Try different tower arrangements
