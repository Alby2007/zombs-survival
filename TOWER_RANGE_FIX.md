# Tower Range Fix

## Problem
All towers were targeting zombies at 1000px range (25 tiles), regardless of tower type or tier. This made tier 1 towers way too powerful.

## Root Cause
`modules/tower-targeting.js` had a hardcoded `TARGETING_RANGE = 1000` that was used for all non-melee towers. This was originally set high to accommodate bomb towers, but it made all towers (arrow, cannon, mage) have the same massive range.

## Solution
Made the targeting system use **actual tier-based range values** from `building-tiers.js`:

### Official Zombs.io Ranges (Tier 1)
- **Arrow Tower**: 600px (15 tiles)
- **Cannon Tower**: 500px (12.5 tiles)
- **Mage Tower**: 400px (10 tiles)
- **Bomb Tower**: 1000px (25 tiles)
- **Melee Tower**: 110px (2.75 tiles)

### Changes Made

#### `modules/tower-targeting.js`
1. Removed hardcoded `TARGETING_RANGE = 1000`
2. Added `getTowerRange` function parameter
3. Updated `updateTowerTargeting()` to call `getTowerRange(towerEid, kind)` for each tower
4. Falls back to 300px if no range function provided

#### `app.js`
Added `getTowerRange` function to `TowerTargeting` initialization:
```javascript
getTowerRange: (towerEid, towerKind) => {
  const tier = BuildingTier.get(towerEid) || 1;
  const tierStats = getBuildingTierStats(towerKind, tier);
  return tierStats ? tierStats.range : 300;
}
```

## Impact

### Before Fix
- Arrow T1: 1000px range ❌
- Cannon T1: 1000px range ❌
- Mage T1: 1000px range ❌
- Bomb T1: 1000px range ✅ (correct by accident)

### After Fix
- Arrow T1: 600px range ✅
- Cannon T1: 500px range ✅
- Mage T1: 400px range ✅
- Bomb T1: 1000px range ✅
- **Upgrades now increase range properly** ✅

## Tier Range Progression

### Arrow Tower
- T1: 600px
- T2: 650px
- T3: 700px
- T4: 750px
- T5: 800px
- T6: 850px
- T7: 900px
- T8: 1000px
- T9: 2000px

### Cannon Tower
- T1-T4: 500px
- T5-T8: 600px
- T9: 700px

### Mage Tower
- T1-T9: 400px (constant)

### Bomb Tower
- T1-T9: 1000px (constant)

## Testing
1. Place a T1 arrow tower
2. Spawn zombies at various distances
3. Verify tower only targets within 600px (15 tiles)
4. Upgrade tower to T2
5. Verify range increases to 650px
6. Repeat for other tower types

## Notes
- Range is measured in pixels from tower center to zombie center
- Targeting updates every 300ms (defined by `TARGET_UPDATE_INTERVAL`)
- Melee towers not affected (they always used a separate range value)
- Range indicators in UI should now match actual targeting ranges
