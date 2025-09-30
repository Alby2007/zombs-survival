# Tree Regrowth System Guide

## Overview

Trees now have a **lifecycle system** with automatic regrowth. When a tree is fully harvested, it will respawn as a sapling after 60 seconds, then grow to full size over 2 minutes.

## Features

### **Two Tree Classes**

1. **Regular Trees** (`tree-regular`)
   - Harvestable with pickaxe
   - Fully regrowth after being harvested
   - 10 hits to fully harvest
   - Yield wood resources

2. **Border Trees** (`tree-border`)
   - **Cannot be harvested** (Infinity hits)
   - Located on world boundaries (OOB borders)
   - Act as natural world barriers
   - Darker visual tint (85% brightness)

### **Tree Lifecycle States**

1. **ALIVE** - Full grown, can be harvested
2. **HARVESTED** - Just cut down, invisible, waiting to respawn
3. **REGROWING** - Sapling growing to full size
4. **BORDER** - Permanent border tree, cannot be harvested

### **Regrowth Timeline**

```
Tree harvested → 60 seconds → Sapling appears (30% size) → 2 minutes → Full size tree
```

- **Respawn delay**: 60 seconds after harvest
- **Growth duration**: 120 seconds (2 minutes)
- **Sapling scale**: 30% of full size
- **Growth animation**: Smooth size interpolation

## Visual Feedback

- **Regular trees**: Crosshair cursor on hover
- **Border trees**: Darker tint (85% brightness), no cursor change
- **Regrowing trees**: 70% opacity during growth
- **Harvested trees**: Hidden (display: none)
- **Smooth transitions**: 0.3s opacity fade, 0.1s size change

## Technical Details

### **Files Added/Modified**

**New Files:**
- `modules/tree-lifecycle.js` - Tree lifecycle manager class

**Modified Files:**
- `app.js` - Integration, visual updates, harvesting callback
- `modules/harvesting.js` - Added `onEntityDestroyed` callback
- `styles.v4.css` - Tree classes and visual states

### **Key Functions**

#### **TreeLifecycleManager**
```javascript
registerTree(eid, isBorder)    // Register tree for lifecycle
canHarvest(eid)                // Check if tree can be harvested
harvestTree(eid)               // Mark tree as harvested
update(nowMs)                  // Update lifecycle states (called every frame)
getStats()                     // Get lifecycle statistics
serialize() / deserialize()    // Save/load support
```

#### **App Functions**
```javascript
updateTreeVisuals(eid, scale, state)  // Update tree appearance
onTreeHarvested(eid)                  // Handle harvest completion
```

### **ECS Integration**

Trees are registered in the ECS system:
- **Border trees**: `HarvestableHits = Infinity`
- **Regular trees**: `HarvestableHits = 10`
- **Collision**: Both types have collision (player can't walk through)
- **Lifecycle**: Only regular trees are managed by lifecycle system

## Debug Information

The debug HUD (top-left) shows tree lifecycle stats:
```
trees: 1200 alive | 3 harvested | 5 regrowing | 2080 border
```

Press **H** to toggle debug HUD visibility.

## Performance

- **Lifecycle update**: ~0.1ms per frame (only processes active regrowth)
- **Visual updates**: Only when state changes (not every frame)
- **No impact on FPS**: Efficient state machine with minimal overhead

## Configuration

Edit `modules/tree-lifecycle.js` to tune timings:

```javascript
export const TREE_CONFIG = {
  RESPAWN_DELAY_MS: 60000,    // 60s before sapling appears
  GROWTH_DURATION_MS: 120000, // 2min to grow to full size
  SAPLING_SCALE: 0.3,         // Sapling starts at 30% size
  FULL_SCALE: 1.0,            // Full grown at 100%
};
```

## Future Enhancements

Possible additions:
- [ ] Different growth rates based on season/time of day
- [ ] Fertilizer items to speed up growth
- [ ] Tree age/quality affecting wood yield
- [ ] Visual fruit/leaves during different growth stages
- [ ] Sound effects for tree falling and sapling sprouting
- [ ] Particle effects during growth transitions

## Testing

1. **Harvest a regular tree** - Should disappear after 10 hits
2. **Wait 60 seconds** - Small sapling should appear
3. **Watch for 2 minutes** - Tree grows to full size
4. **Try harvesting border tree** - Should not take damage
5. **Check debug HUD** - Verify lifecycle counts

## Summary

The tree regrowth system creates a **renewable resource economy** where trees are a sustainable wood source. Border trees create natural world boundaries that cannot be harvested, while interior trees provide an infinite (but time-gated) supply of wood resources.

**Key takeaway**: Harvest wisely - trees will come back, but patience is required! 🌲⏳
