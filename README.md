# 🧟 Zombs Campaign

A browser-based tower defense game with strategic depth, built using modern JavaScript architecture patterns.

[![Performance](https://img.shields.io/badge/performance-120%20FPS-brightgreen)]()
[![Architecture](https://img.shields.io/badge/architecture-ECS%20%2B%20EventBus-blue)]()
[![Code Style](https://img.shields.io/badge/code%20style-modular-orange)]()

## 🎮 Game Features

- **Tower Defense Mechanics**: Place defensive towers to protect your gold stash
- **Day/Night Cycle**: Strategic wave spawning during night phases
- **Building System**: 12+ building types (walls, towers, resource generators)
- **Zombie Classes**: Player-targeting and stash-targeting zombie variants with tier progression
- **Resource Management**: Collect wood, stone, and gold to build your defenses
- **Save System**: Auto-save with multiple save slots
- **Death/Respawn System**: Player respawns while zombies persist
- **Tower Upgrades**: Upgrade buildings through 8 tiers for enhanced stats

## 🚀 Quick Start

### Prerequisites
- Modern web browser (Chrome, Firefox, Edge)
- Local web server (for ES modules)

### Run Locally
```bash
# Option 1: Python
python3 -m http.server 8000

# Option 2: Node.js
npx http-server -p 8000

# Option 3: PHP
php -S localhost:8000
```

Then open: **http://localhost:8000**

## 🏗️ Architecture

### Design Patterns
- **Entity Component System (ECS)**: Custom ECS for game entities
- **Event Bus**: Pub/sub pattern for decoupled system communication
- **Spatial Hash**: O(1) collision detection and proximity queries
- **Object Pooling**: Reusable DOM elements for performance
- **Module Pattern**: ~30+ isolated, single-responsibility modules

### Performance Optimizations
- **Viewport Culling**: Only render visible entities (50-70% reduction)
- **120 FPS Cap**: Battery-friendly frame limiting
- **Spatial Indexing**: O(1) collision queries instead of O(n²)
- **Batch DOM Updates**: Minimize reflows and repaints
- **Error Boundaries**: Graceful degradation per subsystem

## 📁 Project Structure

```
zombs-campaign/
├── index.html              # Main HTML entry point
├── main.js                 # ES module bootstrapper
├── app.js                  # Main application logic & game loop
├── styles.v4.css           # Game styles
├── modules/                # Core game systems
│   ├── ecs.js             # Entity Component System
│   ├── ecs-enhanced.js    # Advanced ECS queries
│   ├── event-bus.js       # Event system (pub/sub)
│   ├── zombie-system.js   # Zombie AI and spawning
│   ├── wave-system-v2.js  # Wave management
│   ├── tower-targeting.js # Tower AI
│   ├── tower-combat.js    # Tower damage & projectiles
│   ├── build-controller.js# Building placement
│   ├── death-respawn-system.js # Player death handling
│   ├── day-night-system.js# Day/night cycle
│   ├── performance.js     # Optimization utilities
│   ├── camera.js          # Viewport control
│   └── ... (30+ modules)
├── assets/                 # Game assets
│   ├── map/               # Tiles and terrain
│   ├── entities/          # Buildings and units
│   └── icon/              # UI icons
└── placed-tooltips.js     # Building tooltips & UI
```

## 🎯 Core Systems

### 1. Entity Component System (ECS)
```javascript
// Create entity
const eid = ecsCreateEntity();

// Add components
Has.Position.add(eid);
PositionX.set(eid, 100);
PositionY.set(eid, 200);

// Query entities
const zombies = ecsManager.getAllZombies();
```

### 2. Event Bus
```javascript
// Subscribe to events
eventBus.on(GameEvents.ZOMBIE_DEATH, (data) => {
  console.log(`Zombie ${data.eid} eliminated!`);
});

// Emit events
eventBus.emit(GameEvents.WAVE_START, { waveNumber: 5 });
```

### 3. Spatial Hash
```javascript
// Fast proximity queries
const collisionHash = new SpatialHash(cellSize);
collisionHash.insert({ eid, x, y, r });
const nearby = collisionHash.query(x, y, radius);
```

## 🎨 Game Loop

```
┌─────────────────────────────────────┐
│  Frame (120 FPS capped)             │
├─────────────────────────────────────┤
│  1. Process Input                   │
│  2. Update Player Movement          │
│  3. Update Camera                   │
│  4. Update Day/Night Cycle          │
│  5. Update Wave System              │
│  6. Update Zombies (AI + Movement)  │
│  7. Update Towers (Targeting)       │
│  8. Process Combat                  │
│  9. Update Building Health          │
│  10. Check Death Conditions         │
│  11. Cull Off-screen Entities       │
│  12. Render All Visible Entities    │
│  13. Update UI                      │
└─────────────────────────────────────┘
```

## 🔧 Development

### Key Technologies
- **Vanilla JavaScript** (ES6 modules)
- **Custom ECS** (no framework)
- **SVG Assets** (scalable graphics)
- **CSS Grid/Flexbox** (responsive UI)

### Code Style
- **Module Pattern**: Each system is isolated
- **Functional Programming**: Pure functions where possible
- **Guard Clauses**: Early returns for readability
- **Event-Driven**: Decoupled systems via event bus

### Debug Tools
Open browser console for debugging:
```javascript
// Event system
window.eventBus.getEvents();      // List all events
window.eventBus.getHistory(10);   // Recent events

// ECS queries
window.ecsManager.getAllZombies();
window.ecsManager.getAllTowers();

// Game state
window.DayNightSystem.getState();
```

## 📊 Performance Metrics

| Metric | Value | Notes |
|--------|-------|-------|
| **Target FPS** | 120 | Battery-friendly cap |
| **Frame Time** | 8-15ms | Smooth gameplay |
| **Entity Capacity** | 500+ | Before performance drop |
| **Memory Usage** | Stable | No leaks detected |
| **Startup Time** | ~2s | With loading screen |

## 🐛 Known Issues

- Tree regrowth system needs balancing
- Mobile controls not implemented
- No sound effects yet
- Wave difficulty scaling needs tuning

## 🛣️ Roadmap

### v1.1 (Next Release)
- [ ] Add audio system (sound effects + music)
- [ ] Implement building hotkeys
- [ ] Add pause menu
- [ ] Mobile touch controls
- [ ] Achievement system

### v1.2 (Future)
- [ ] Multiplayer co-op
- [ ] More zombie types
- [ ] Boss zombies
- [ ] Building tech tree
- [ ] Endless mode

## 📝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Follow existing code style (modular, commented, event-driven)
4. Test thoroughly
5. Submit pull request

### Coding Standards
- Use JSDoc for public APIs
- Keep modules under 800 lines
- Emit events for cross-system communication
- Use `guardCall()` for error-prone operations
- Wrap debug logs in `if (LOGGER_DEV)`

## 📜 License

This project is open source. Feel free to use, modify, and distribute.

## 🙏 Acknowledgments

- Inspired by Zombs.io
- Built with love for tower defense games
- Thanks to the JavaScript community for ECS patterns

## 📫 Contact

- GitHub Issues: For bug reports and feature requests
- Pull Requests: Welcome and appreciated!

---

**Current Version:** v179  
**Last Updated:** 2025-01-05  
**Status:** Active Development 🚀
