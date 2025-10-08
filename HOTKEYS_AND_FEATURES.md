# Hotkeys & Debug Features - Quick Reference

## 🎮 Game Controls

### Movement
- **WASD** - Move player
- **Mouse** - Aim/attack direction
- **LMB** - Attack (combat mode) / Place building (build mode)
- **RMB** - Cancel build mode

### Mode Toggle
- **Q** - Toggle between Combat and Build mode
- **1-9** - Build mode: Select building slot
- **1-7** - Combat mode: Select inventory slot

### Building
- **[** / **]** - Adjust placement grid size (calibration)
- **Shift + [/]** - Adjust grid by 5px instead of 2px

---

## 🛠️ Debug & Monitoring Tools

### Performance Monitoring
- **F** - Toggle FPS monitor (top-left corner)
- **P** - Toggle performance system
  - First press: Enable monitoring
  - Second press: Show comprehensive report with:
    - Frame performance & FPS
    - Entity metrics
    - System timing breakdown
    - Bottleneck analysis
    - Optimization recommendations

### Logger System (NEW in v224)
- **L** - Show logger statistics
  - Log counts by level (DEBUG, INFO, WARN, ERROR)
  - Log counts by category
  - Uptime and history size
- **Shift+L** - Export logs to clipboard (for bug reports)
- **Ctrl+L** - Download logs as JSON file

### Admin Tools (Dev Only)
- **Pause Time** - Pause/resume day/night cycle
- **Give 9999** - Add 9999 wood/stone/gold/tokens (with notifications!)
- **Place Tree** - Admin tree placement mode
- **Place Stone** - Admin stone placement mode
- **🧟 Base** - Spawn base zombie (targets player)
- **🧟 Stash** - Spawn stash zombie (targets gold stash)
- **Export** - Export player-placed nature nodes
- **🗑** - Toggle delete mode for player-placed objects
- **Clear Saves** - Clear all saved games

---

## 🎨 Visual Feedback (NEW in v222)

### Resource Changes
- **Green Flash** - Resource gained (harvesting, selling, admin)
- **Red Flash** - Resource spent (building, upgrading)
- **Floating Notifications** - Large resource changes show animated numbers

### Examples
- Harvest tree → Wood counter flashes **green**
- Build wall → Wood counter flashes **red**
- Sell building → Resources flash **green** with **+50 Gold** notification
- Click "Give 9999" → All resources flash with **+9999** notifications

---

## 📊 Performance Reports

### Sample Performance Report (Press P twice)
```
╔═══════════════════════════════════════════════════════════╗
║           PERFORMANCE SYSTEM REPORT                       ║
╚═══════════════════════════════════════════════════════════╝
Duration: 60.5s | Frames: 3630

┌─ Frame Performance ─────────────────────────────────────┐
│ Average FPS: 60.2     (16.61ms/frame)
│ Status:      ✅ EXCELLENT (60+ FPS)
└─────────────────────────────────────────────────────────┘

┌─ System Timing (avg ms) ────────────────────────────────┐
│ zombies     : 4.2ms (p95: 6.8ms, max: 12.1ms)
│ towers      : 2.8ms (p95: 4.2ms, max: 7.3ms)
│ collision   : 2.1ms (p95: 3.5ms, max: 5.8ms)
└─────────────────────────────────────────────────────────┘

┌─ Recommendations ───────────────────────────────────────┐
│ ✅ Performance is optimal                               │
└─────────────────────────────────────────────────────────┘
```

### Sample Logger Statistics (Press L)
```
╔═══════════════════════════════════════════════════════════╗
║              LOGGER STATISTICS                            ║
╚═══════════════════════════════════════════════════════════╝
Total Logs: 847 / 1000
Uptime: 125.3s

┌─ Log Levels ────────────────────────────────────────────┐
│ DEBUG   : 523
│ INFO    : 245
│ WARN    : 67
│ ERROR   : 12
└─────────────────────────────────────────────────────────┘

┌─ Top Categories ────────────────────────────────────────┐
│ Combat              : 145
│ Zombie              : 89
│ Building            : 45
└─────────────────────────────────────────────────────────┘
```

---

## 🔧 Advanced Logger Usage (For Developers)

### Categorized Logging
```javascript
import { createLogger } from './modules/logger-enhanced.js';

const combatLogger = createLogger('Combat');
combatLogger.debug('Player attacked zombie');
combatLogger.warn('Low health detected');
combatLogger.error('Combat system failure');
```

### Timing Operations
```javascript
import logger from './modules/logger-enhanced.js';

const endTimer = logger.time('expensive-operation', 'performance');
// ... do expensive work ...
const duration = endTimer(); // Auto-logs: "expensive-operation took 15.23ms"
```

### Filtering Logs
```javascript
// Set global log level
logger.setLevel(LogLevel.WARN); // Only show WARN, ERROR, FATAL

// Override for specific category
logger.setCategoryLevel('Combat', LogLevel.DEBUG); // Show all Combat logs

// Get filtered history
const errors = logger.getHistory({ level: LogLevel.ERROR });
const combatLogs = logger.getHistory({ category: 'Combat' });
const zombieLogs = logger.getHistory({ search: 'zombie' });
```

### Exporting Logs
```javascript
// Export to clipboard
await logger.exportToClipboard();

// Download as file
logger.downloadLogs('my-game-logs.json');

// Get JSON string
const json = logger.exportJSON({ level: LogLevel.ERROR }); // Only errors
```

---

## 🎯 Quick Troubleshooting

### Performance Issues
1. Press **P** to enable monitoring
2. Play for 60 seconds
3. Press **P** again
4. Check "Bottleneck Analysis" section
5. Follow recommendations

### Bug Reporting
1. Press **Shift+L** to copy logs
2. Paste into bug report
3. Include performance report (press P twice)
4. Include screenshot if visual bug

### Resource UI Not Updating
1. Check console for errors
2. Verify EventBus is working
3. Check that resource changes emit events
4. Try hard refresh (Ctrl+Shift+R)

---

## 📦 Version History

| Version | Changes |
|---------|---------|
| v221 | Starting point (tooltip system complete) |
| v222 | ✅ Resource UI Manager (event-driven, animated) |
| v223 | ✅ Performance System (unified, comprehensive) |
| v224 | ✅ Logger Enhanced (levels, history, export) |

---

## 🔗 Related Documentation

- `MODULE_INTEGRATION_ANALYSIS.md` - Full module analysis
- `UPGRADE_PHASE1_COMPLETE.md` - Resource UI details
- `UPGRADE_PHASE2_COMPLETE.md` - Performance System details
- `UPGRADE_PHASE3_COMPLETE.md` - Logger details
- `MODULE_UPGRADES_COMPLETE.md` - Overall summary

---

## 💡 Tips

### For Players
- Watch for **green/red flashes** on resource counters
- Large resource gains show **floating numbers**
- Press **F** to see your FPS

### For Developers
- Press **L** regularly to check log statistics
- Use **Shift+L** before reporting bugs
- Press **P** to identify performance bottlenecks
- Check console for helpful debug messages

### For Bug Reports
Include:
1. Logs (Shift+L to copy)
2. Performance report (P twice)
3. Screenshot
4. Steps to reproduce

---

**Last Updated**: 2025-10-05  
**Game Version**: v224  
**Status**: All systems operational ✅
