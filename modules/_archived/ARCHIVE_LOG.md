# Archived Modules Log

This directory contains obsolete JavaScript modules that have been replaced by newer, optimized versions.

## Archived on 2025-10-05

### Tower System V1 → V2 Migration

**Replaced Files:**
- `tower-combat.js` → `tower-combat-v2.js` (Phase 5B optimization)
- `tower-targeting.js` → `tower-targeting-v2.js` (Phase 5A optimization)
- `tower-range-indicator.js` → `tower-range-indicator-v2.js` (Phase 5C optimization)

**Reason for Archive:**
The V2 modules provide significant performance improvements:
- **tower-combat-v2.js**: Projectile pooling, set pooling, reduced GC pressure
- **tower-targeting-v2.js**: Range caching, reduced per-frame allocations, optimized ECS queries
- **tower-range-indicator-v2.js**: GPU-accelerated CSS transforms, batched DOM updates, cached stats

All V2 modules maintain 100% backward-compatible APIs with V1.

### Tooltip System Migration

**Replaced File:**
- `placed-tooltips.js` → `canvas-tooltip-system.js`

**Reason for Archive:**
The new canvas-based tooltip system provides:
- Better integration with game rendering
- No DOM overhead for tooltip rendering
- Automatic distance-based closing
- Integrated range indicators for towers
- Better performance with many buildings

---

## Previously Archived Files

These files were archived in earlier cleanup sessions:

- `logger.js` → `logger-enhanced.js`
- `performance-metrics.js` → `performance-system.js`
- `performance.js` → `performance-system.js`
- `resource-ui.js` → `resource-ui-manager.js`
- `state-manager.js` → `game-state.js`
- `tooltip-system.js` → `canvas-tooltip-system.js`
- `wave-system.js` → `wave-system-v2.js`

---

## Restoration Instructions

If you need to restore an archived module:

1. Copy the file from `modules/_archived/` back to `modules/`
2. Update imports in `app.js` to use the old module name
3. Remove or disable the corresponding V2 module
4. Hard refresh (Ctrl+Shift+R) to clear cache

**Note:** Restoring old modules is NOT recommended as they lack the performance optimizations of V2 versions.

---

## Safe to Delete?

These archived files are **safe to delete** if you're confident the V2 modules work correctly in production. They are kept for:
- Historical reference
- Emergency rollback scenarios
- Code comparison/learning

Recommended retention: 2-4 weeks after V2 deployment to production.
