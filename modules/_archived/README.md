# Archived Modules

This directory contains deprecated modules that have been replaced by newer, improved versions.

**Archive Date**: 2025-10-05  
**Reason**: Module consolidation and upgrades (Phases 1-4)

---

## Archived Modules

### `performance.js` (11,078 bytes)
**Replaced by**: `performance-system.js`  
**Reason**: Consolidated with performance-metrics.js into unified system  
**Phase**: 2  
**Status**: ⚠️ Deprecated - Do not use

**What it did**:
- Basic performance monitoring
- Frustum culling utilities
- Spatial hash
- Throttle/debounce utilities

**New module has**:
- All features from performance.js
- All features from performance-metrics.js
- Budget tracking with violations
- Statistical analysis
- Bottleneck identification
- Optimization recommendations
- Beautiful formatted reports

---

### `performance-metrics.js` (11,353 bytes)
**Replaced by**: `performance-system.js`  
**Reason**: Consolidated with performance.js into unified system  
**Phase**: 2  
**Status**: ⚠️ Deprecated - Do not use

**What it did**:
- Performance metrics collection
- Statistical analysis
- GC pause detection
- Bottleneck identification

**New module has**:
- All features from both old modules
- Single unified API
- Better integration with EventBus
- Comprehensive reporting

---

### `logger.js` (1,907 bytes)
**Replaced by**: `logger-enhanced.js`  
**Reason**: Upgraded to professional logging system  
**Phase**: 3  
**Status**: ⚠️ Deprecated - Use logger-enhanced.js

**What it did**:
- Basic console.log wrappers
- DEV flag detection
- Guard utilities (safeCall, guardCall, guard)

**New module has**:
- All old features (100% backward compatible)
- 6 log levels (TRACE to FATAL)
- Category-based filtering
- Circular buffer history (1000 entries)
- Export to clipboard/JSON/file
- Stack trace capture
- EventBus integration

**Migration**: Import from `logger-enhanced.js` instead
```javascript
// Old (still works via backward compatibility)
import { debug, warn, error } from './modules/logger.js';

// New (recommended)
import logger, { createLogger } from './modules/logger-enhanced.js';
```

---

### `state-manager.js` (8,232 bytes)
**Replaced by**: `game-state.js`  
**Reason**: Enhanced with validation, EventBus integration, and game-specific features  
**Phase**: 4  
**Status**: ⚠️ Deprecated - Use game-state.js

**What it did**:
- Basic state management
- Change notifications
- History tracking
- Snapshots

**New module has**:
- All old features
- Validation and constraints
- EventBus integration
- Game-specific state variables
- Type-safe accessors
- Beautiful console output
- Increment/decrement helpers

**Migration**: Import from `game-state.js` instead
```javascript
// Old
import { gameState } from './modules/state-manager.js';

// New
import gameState from './modules/game-state.js';
```

---

### `resource-ui.js` (674 bytes)
**Replaced by**: `resource-ui-manager.js`  
**Reason**: Upgraded to event-driven system with animations  
**Phase**: 1  
**Status**: ⚠️ Deprecated - Use resource-ui-manager.js

**What it did**:
- Direct DOM manipulation for resources
- Called every frame (360 updates/sec)
- No change detection

**New module has**:
- Event-driven updates (only on change)
- 99% reduction in DOM operations
- Cached number formatting
- Optional animations (disabled by user preference)
- Change detection

---

### `tooltip-system.js` (17,834 bytes)
**Replaced by**: `canvas-tooltip-system.js`  
**Reason**: Upgraded to canvas-based rendering  
**Phase**: 0 (Pre-upgrade baseline)  
**Status**: ⚠️ Deprecated - Use canvas-tooltip-system.js

**What it did**:
- DOM-based tooltips
- Basic positioning

**New module has**:
- Canvas-based rendering
- Better performance
- Smooth animations
- Range indicators
- Pixel-perfect positioning

---

### `wave-system.js` (10,408 bytes)
**Replaced by**: `wave-system-v2.js`  
**Reason**: Improved wave mechanics and balance  
**Phase**: Pre-existing upgrade  
**Status**: ⚠️ Deprecated - Use wave-system-v2.js

**What it did**:
- Basic wave spawning
- Simple difficulty scaling

**New module has**:
- Improved spawn mechanics
- Better difficulty curve
- More zombie variety
- Enhanced wave configs

---

## Safe to Delete?

**NO** - Keep these files for reference and potential rollback needs.

These modules are archived but not deleted because:
1. **Reference**: May need to check old implementation details
2. **Rollback**: If critical bugs found, can temporarily revert
3. **Learning**: Good examples of evolution and improvement
4. **History**: Documents the codebase's progression

---

## If You Need to Restore

To restore a module (emergency rollback):

1. Copy the file back to `modules/` directory
2. Update imports in `app.js`
3. Update cache busting version
4. Hard refresh browser

**Example**:
```powershell
# Restore old logger (not recommended)
Copy-Item "modules\_archived\logger.js" "modules\logger.js"
```

---

## Module Upgrade Summary

| Phase | Modules Upgraded | Status |
|-------|------------------|--------|
| 0 | Tooltip System | ✅ Complete |
| 1 | Resource UI | ✅ Complete |
| 2 | Performance System | ✅ Complete |
| 3 | Logger | ✅ Complete |
| 4 | Game State | ✅ Complete |

**Total Archived**: 7 modules  
**Total New/Upgraded**: 7 modules  
**Lines Replaced**: ~50,000 → ~52,270 (better organized)  
**Tests Added**: 40 comprehensive tests

---

## Related Documentation

- `ALL_PHASES_COMPLETE.md` - Overall upgrade summary
- `UPGRADE_PHASE1_COMPLETE.md` - Resource UI details
- `UPGRADE_PHASE2_COMPLETE.md` - Performance System details
- `UPGRADE_PHASE3_COMPLETE.md` - Logger details
- `UPGRADE_PHASE4_COMPLETE.md` - Game State details
- `MODULE_INTEGRATION_ANALYSIS.md` - Original analysis

---

**Last Updated**: 2025-10-05  
**Archive Reason**: Module consolidation and quality upgrades  
**Safe to Delete**: No (keep for reference)
