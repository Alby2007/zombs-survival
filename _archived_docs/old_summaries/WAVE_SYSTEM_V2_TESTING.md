# Wave System V2 - Testing Checklist

## ✅ Integration Complete!

The new systems have been integrated into `app.js`. Here's what to test:

## 🧪 Testing Steps

### 1. Start Game & Check Console
```
Expected logs on boot:
[Zombs] Day/Night system initialized
[Zombs] Wave system initialized (V2)
[Debug] Wave system commands exposed via window.debugWaves
```

### 2. Place Gold Stash
```
1. Select stash from build menu
2. Place it anywhere in world
3. Check console for: "Stash placed - Wave 1 will spawn at next night"
4. Button should show "Wave 1 at Night"
```

### 3. Wait for First Night
```
1. Wait ~70 seconds for sunset
2. Check console for:
   [DayNight] 🌙 Night 1 has fallen!
   [Wave] ⚔️ Wave 1 started!
   [WaveSystem] All X/X zombies spawned
3. Zombies should appear around stash (NOT in OOB!)
4. Button shows "Wave 1 Active"
```

### 4. Kill Zombies
```
1. Each zombie death should log:
   [Combat] Zombie XXXX killed!
   [WaveSystem] Zombie XXXX killed - Y/Z remaining
2. Last zombie death should log:
   [WaveSystem] ✅ Wave 1 complete!
   [Wave] ✅ Wave 1 complete! Stats: {...}
3. Button shows "Wave 2 at Night"
```

### 5. Test Wave 2
```
1. Wait for next night
2. Wave 2 should auto-spawn (no button click needed)
3. More/stronger zombies should spawn
4. Repeat kill test
```

## 🎮 Debug Commands (in Browser Console)

```javascript
// Check current wave state
debugWaves.getState()
// Returns: {
//   wave: 2,
//   phase: 'active',
//   stashPlaced: true,
//   spawned: 15,
//   expected: 15,
//   alive: 8
// }

// Check day/night state
debugWaves.getDayNightState()
// Returns: { phase: 'night', cycleCount: 1 }

// Check if it's night
debugWaves.isNight()  // true/false

// Check if it's day
debugWaves.isDay()    // true/false

// Get current day number
debugWaves.getDayNumber()  // 1, 2, 3...

// Force complete current wave (for testing)
debugWaves.forceComplete()

// Reset to wave 1 (for testing)
debugWaves.reset()
```

## 🐛 Known Issues Fixed

✅ **Zombies spawning OOB** - Fixed with `x >= worldSize.w` check
✅ **Wave not completing** - Now self-tracks zombies via `onZombieDeath()`
✅ **Night spam** - Event fires exactly once per transition
✅ **Stuck waveActive** - Clear state machine with phases
✅ **Spawn failures** - Gracefully reduces expected count

## 🎯 Expected Behavior

### Phase Transitions (2 min cycle)
- **0-10s**: Sunrise (dark → light)
- **10-60s**: Day (full brightness)
- **60-70s**: Sunset (light → dark)
- **70-120s**: Night (dark + zombies spawn)

### Wave Flow
1. Place stash → System ready
2. Night falls → Wave auto-spawns
3. Zombies spawn with 0.5-1s stagger
4. Kill all zombies → Wave completes
5. Next night → Next wave auto-spawns
6. Repeat

### UI Updates
- Button shows current wave state
- Button disabled during active wave
- Button enabled when wave complete
- No need to click button (auto-advance)

## 🔥 Performance

- **No polling** - Pure event-driven
- **No frame checks** - State transitions only
- **Self-contained** - No external dependencies
- **Garbage-free** - Reuses tracking sets

## 📊 Debug Output Example

```
[DayNight] 🌙 Night 1 has fallen!
[Wave] ⚔️ Wave 1 started!
[WaveSystem] ⚔️ Wave 1 - Spawning 10 zombies
[Spawn] Zombie 123 spawned at (8400, 6200)
[Spawn] Zombie 124 spawned at (8500, 6300)
... (staggered)
[WaveSystem] All 10/10 zombies spawned - Wave 1 active
[Combat] Zombie 123 killed!
[WaveSystem] Zombie 123 killed - 9/10 remaining
[Combat] Zombie 124 killed!
[WaveSystem] Zombie 124 killed - 8/10 remaining
... (continue killing)
[Combat] Zombie 132 killed!
[WaveSystem] Zombie 132 killed - 0/10 remaining
[WaveSystem] ✅ Wave 1 complete!
[Wave] ✅ Wave 1 complete! Stats: { wave: 1, spawned: 10, expected: 10 }
[WaveSystem] 🎯 Ready for Wave 2 - will spawn at next night
[DayNight] ☀️ Day 2 has dawned!
```

## ✨ What's Different from Old System

### Old System
- ❌ Manual `updateDayNightCycle()` polling
- ❌ External `checkWaveComplete()` with zombie counting
- ❌ `lastPhase` never updated → spam
- ❌ OOB spawn bugs
- ❌ Stuck states

### New System
- ✅ Event-driven (onNightStart, onDayStart)
- ✅ Self-tracks zombies via `onZombieDeath(eid)`
- ✅ Phase transitions fire once
- ✅ Strict boundary checks
- ✅ Self-healing state machine

## 🎉 Success Criteria

- [ ] Zombies spawn at night (not OOB)
- [ ] Wave completes when all zombies die
- [ ] Next wave auto-spawns at next night
- [ ] No console errors
- [ ] No stuck states
- [ ] Button updates correctly
- [ ] Debug commands work

If all checkboxes pass, the integration is successful! 🚀
