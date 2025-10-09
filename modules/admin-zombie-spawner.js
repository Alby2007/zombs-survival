// Admin Zombie Spawner UI System Module
// Provides ghost preview and mouse-based zombie spawning for testing/debug

import { debug } from './logger-enhanced.js';

/**
 * Create the admin zombie spawner system
 * @param {Object} deps - Dependencies
 * @returns {Object} Zombie spawner API
 */
export function createAdminZombieSpawner(deps) {
  const {
    tileSize,
    gameMap,
    getWorldX,
    getWorldY,
    ZombieSystem,
    rebuildCollisionHash,
    btnSpawnBaseZombie,
    btnSpawnStashZombie,
    LOGGER_DEV
  } = deps;

  // State
  let zombieSpawnMode = null; // null, 'player', 'stash', or 'horde'
  let zombieGhost = null;

  /**
   * Create a visual ghost preview for zombie spawning
   * @param {string} zombieClass - Zombie class type ('player', 'stash', or 'horde')
   * @returns {HTMLElement} Ghost element
   */
  function createZombieGhost(zombieClass) {
    const ghost = document.createElement('div');
    ghost.id = 'zombie-ghost';
    ghost.style.position = 'absolute';
    ghost.style.width = '42px'; // Match actual zombie size (ZOMBIE_SIZE = 42)
    ghost.style.height = '42px';
    ghost.style.pointerEvents = 'none';
    ghost.style.zIndex = '99'; // Above everything
    ghost.style.opacity = '0.7';
    const borderColor = zombieClass === 'player' ? '#ffff00' : (zombieClass === 'horde' ? '#ff00ff' : '#00ffff');
    ghost.style.border = '3px solid ' + borderColor; // Yellow for player, magenta for horde, cyan for stash
    ghost.style.borderRadius = '50%';
    ghost.style.backgroundColor = 'rgba(0, 0, 0, 0.3)';
    // Show correct tier: T2 for player, T3 for horde, T1 for stash
    const tier = zombieClass === 'player' ? 2 : (zombieClass === 'horde' ? 3 : 1);
    ghost.style.backgroundImage = `url('assets/zombies/green/zombie-green-t${tier}-base.svg')`;
    ghost.style.backgroundSize = '100% 100%'; // Fill container exactly
    ghost.style.backgroundRepeat = 'no-repeat';
    ghost.style.backgroundPosition = 'center';
    ghost.style.display = 'none';
    ghost.style.boxShadow = '0 0 20px ' + borderColor;
    
    // Add label with tier info
    const label = document.createElement('div');
    const className = zombieClass === 'player' ? 'PLAYER' : (zombieClass === 'horde' ? 'HORDE (10x)' : 'STASH');
    label.textContent = `${className} ZOMBIE (T${tier})`;
    label.style.position = 'absolute';
    label.style.bottom = '-20px';
    label.style.left = '50%';
    label.style.transform = 'translateX(-50%)';
    label.style.whiteSpace = 'nowrap';
    label.style.color = borderColor;
    label.style.fontWeight = 'bold';
    label.style.fontSize = '12px';
    label.style.textShadow = '0 0 4px #000';
    ghost.appendChild(label);
    
    gameMap.appendChild(ghost);
    return ghost;
  }

  /**
   * Start zombie spawn mode
   * @param {string} zombieClass - Zombie class type
   */
  function startZombieSpawnMode(zombieClass) {
    // Exit any existing spawn mode
    if (zombieSpawnMode) {
      endZombieSpawnMode();
    }
    
    zombieSpawnMode = zombieClass;
    zombieGhost = createZombieGhost(zombieClass);
    
    // Activate button
    if (zombieClass === 'player' && btnSpawnBaseZombie) {
      btnSpawnBaseZombie.classList.add('active');
    } else if (zombieClass === 'stash' && btnSpawnStashZombie) {
      btnSpawnStashZombie.classList.add('active');
    } else if (zombieClass === 'horde') {
      const btnSpawnZombieHorde = document.getElementById('btn-spawn-zombie-horde');
      if (btnSpawnZombieHorde) btnSpawnZombieHorde.classList.add('active');
    }
    
    debug(`[Zombie] Spawn mode activated: ${zombieClass}`);
  }

  /**
   * End zombie spawn mode
   */
  function endZombieSpawnMode() {
    if (zombieGhost && zombieGhost.parentElement) {
      zombieGhost.parentElement.removeChild(zombieGhost);
    }
    zombieGhost = null;
    
    // Deactivate buttons
    if (btnSpawnBaseZombie) btnSpawnBaseZombie.classList.remove('active');
    if (btnSpawnStashZombie) btnSpawnStashZombie.classList.remove('active');
    const btnSpawnZombieHorde = document.getElementById('btn-spawn-zombie-horde');
    if (btnSpawnZombieHorde) btnSpawnZombieHorde.classList.remove('active');
    
    if (zombieSpawnMode) {
      debug(`[Zombie] Spawn mode deactivated: ${zombieSpawnMode}`);
    }
    zombieSpawnMode = null;
  }

  /**
   * Update zombie ghost position
   * @param {MouseEvent} e - Mouse event
   */
  function updateZombieGhost(e) {
    if (!zombieSpawnMode || !zombieGhost) return;
    
    const rect = gameMap.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    zombieGhost.style.display = 'block';
    zombieGhost.style.left = `${mouseX - 21}px`; // Center 42px ghost (42/2 = 21)
    zombieGhost.style.top = `${mouseY - 21}px`;
  }

  /**
   * Spawn zombie at mouse position
   * @param {MouseEvent} e - Mouse event
   */
  function spawnZombieAtMouse(e) {
    if (!zombieSpawnMode || !ZombieSystem) return;
    
    const rect = gameMap.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    // Convert screen to world coordinates
    const worldSpawnX = getWorldX() + mouseX;
    const worldSpawnY = getWorldY() + mouseY;
    
    // Horde mode: spawn 10 zombies in a circle
    if (zombieSpawnMode === 'horde') {
      const hordeSize = 10;
      const spawnRadius = tileSize * 3; // 3 tiles radius
      const angleStep = (Math.PI * 2) / hordeSize;
      
      for (let i = 0; i < hordeSize; i++) {
        const angle = i * angleStep;
        const spawnX = worldSpawnX + Math.cos(angle) * spawnRadius;
        const spawnY = worldSpawnY + Math.sin(angle) * spawnRadius;
        
        // Spawn T3 green stash-targeting zombies
        const eid = ZombieSystem.spawnZombie(spawnX, spawnY, 'stash', 'green', 3, 'manual', { hordeSpawn: true });
        if (LOGGER_DEV) {
          debug(`[Horde] Spawned T3 stash zombie ${i + 1}/${hordeSize} at (${Math.round(spawnX)}, ${Math.round(spawnY)}) - eid=${eid}`);
        }
      }
      
      console.log(`[Horde] Spawned ${hordeSize} T3 green stash-targeting zombies at world (${worldSpawnX.toFixed(0)}, ${worldSpawnY.toFixed(0)})`);
    } else {
      // Single zombie spawn
      // Player zombies: T2 green, Stash zombies: T1 green (default wave zombies)
      const color = 'green';
      const tier = zombieSpawnMode === 'player' ? 2 : 1;
      const eid = ZombieSystem.spawnZombie(worldSpawnX, worldSpawnY, zombieSpawnMode, color, tier, 'manual', { buttonSpawn: true });
      
      const className = zombieSpawnMode === 'player' ? 'player zombie' : 'stash zombie';
      console.log(`[Zombie] Spawned ${className} (T${tier} ${color}) at world (${worldSpawnX.toFixed(0)}, ${worldSpawnY.toFixed(0)}) - eid=${eid}`);
    }
    
    // Rebuild collision hash to include the new zombie(s)
    rebuildCollisionHash();
    
    // Optionally keep spawn mode active for continuous spawning
    // endZombieSpawnMode(); // Uncomment to auto-exit after one spawn
  }

  /**
   * Initialize button handlers
   */
  function initializeHandlers() {
    // Wire up zombie spawn buttons
    if (btnSpawnBaseZombie) {
      btnSpawnBaseZombie.addEventListener('click', () => {
        if (zombieSpawnMode === 'player') {
          endZombieSpawnMode();
        } else {
          startZombieSpawnMode('player');
        }
      });
    }

    if (btnSpawnStashZombie) {
      btnSpawnStashZombie.addEventListener('click', () => {
        if (zombieSpawnMode === 'stash') {
          endZombieSpawnMode();
        } else {
          startZombieSpawnMode('stash');
        }
      });
    }

    // Horde spawn button - activates horde spawn mode (LMB to spawn 10 T3 stash zombies)
    const btnSpawnZombieHorde = document.getElementById('btn-spawn-zombie-horde');
    if (btnSpawnZombieHorde) {
      btnSpawnZombieHorde.addEventListener('click', () => {
        if (zombieSpawnMode === 'horde') {
          endZombieSpawnMode();
        } else {
          startZombieSpawnMode('horde');
        }
      });
    }

    // Mouse events for zombie spawning
    if (gameMap) {
      gameMap.addEventListener('mousemove', (e) => {
        if (zombieSpawnMode) {
          updateZombieGhost(e);
          e.preventDefault();
        }
      });

      gameMap.addEventListener('mousedown', (e) => {
        if (zombieSpawnMode && e.button === 0) {
          spawnZombieAtMouse(e);
          e.preventDefault();
          e.stopPropagation();
        } else if (zombieSpawnMode && e.button === 2) {
          // Right click to cancel
          endZombieSpawnMode();
          e.preventDefault();
          e.stopPropagation();
        }
      });
    }
  }

  return {
    initializeHandlers,
    isActive: () => zombieSpawnMode !== null,
    getMode: () => zombieSpawnMode
  };
}
