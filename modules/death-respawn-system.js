// Death and Respawn System
// Handles player death, death screen UI, and respawning

import eventBus, { GameEvents } from './event-bus.js';
import { debug, warn } from './logger-enhanced.js';

export function initDeathRespawnSystem(ctx) {
  const {
    playerEl,
    handsEl,
    getPlayerHealth,
    setPlayerHealth,
    getMaxPlayerHealth,
    getStashPosition,
    setPlayerPosition,
    getOriginalSpawnPosition,
    tileSize,
    worldW,
    worldH,
    onPlayerDeath: onPlayerDeathCallback, // Callback to notify external systems
  } = ctx || {};

  if (!playerEl || !getPlayerHealth || !setPlayerHealth) {
    warn('[DeathRespawn] Missing required context');
    return null;
  }

  let isDead = false;
  let isGameOver = false;
  let deathScreenEl = null;
  let activeTimers = []; // Track all active timers for cleanup

  /**
   * Create the death screen UI
   */
  function createDeathScreen() {
    if (deathScreenEl) return deathScreenEl;

    const screen = document.createElement('div');
    screen.id = 'death-screen';
    screen.style.position = 'fixed';
    screen.style.left = '0';
    screen.style.top = '50%';
    screen.style.transform = 'translateY(-50%)';
    screen.style.width = '100%';
    screen.style.height = '200px';
    screen.style.background = 'rgba(0, 0, 0, 0.85)';
    screen.style.display = 'none';
    screen.style.alignItems = 'center';
    screen.style.justifyContent = 'center';
    screen.style.zIndex = '10000';
    screen.style.pointerEvents = 'none';

    const text = document.createElement('div');
    text.id = 'death-text';
    text.style.color = '#ff4444';
    text.style.fontSize = '48px';
    text.style.fontWeight = 'bold';
    text.style.fontFamily = 'system-ui, sans-serif';
    text.style.textAlign = 'center';
    text.style.textShadow = '0 4px 8px rgba(0,0,0,0.8)';
    text.textContent = 'You Died';

    screen.appendChild(text);
    document.body.appendChild(screen);

    deathScreenEl = screen;
    return screen;
  }

  /**
   * Find a valid respawn position near the stash
   */
  function findRespawnPosition() {
    const stash = getStashPosition ? getStashPosition() : null;
    if (!stash) {
      // No stash, respawn at original spawn position
      if (getOriginalSpawnPosition) {
        return getOriginalSpawnPosition();
      }
      // Fallback: world center
      return { x: worldW / 2, y: worldH / 2 };
    }

    const maxRadius = tileSize * 18; // Stash placement radius
    const minDistance = tileSize * 2; // At least 2 tiles from stash center
    const hardBoundary = tileSize * 1; // Stay within world bounds

    // Try up to 50 random positions
    for (let i = 0; i < 50; i++) {
      const angle = Math.random() * Math.PI * 2;
      const distance = minDistance + Math.random() * (maxRadius - minDistance);
      const x = stash.x + Math.cos(angle) * distance;
      const y = stash.y + Math.sin(angle) * distance;

      // Check if within world bounds (not OOB)
      if (x >= hardBoundary && x <= worldW - hardBoundary &&
          y >= hardBoundary && y <= worldH - hardBoundary) {
        return { x, y };
      }
    }

    // Fallback: respawn at stash position
    return { x: stash.x, y: stash.y };
  }

  /**
   * Handle player death
   */
  function onPlayerDeath() {
    if (isDead) return;
    isDead = true;

    debug('[DeathRespawn] Player died!');
    eventBus.emit(GameEvents.PLAYER_DEATH, {});
    
    // Notify external systems (e.g., kill player-targeting zombies)
    if (onPlayerDeathCallback) {
      onPlayerDeathCallback();
    }

    // Hide player and hands
    if (playerEl) playerEl.style.opacity = '0';
    if (handsEl) handsEl.style.opacity = '0';

    // Show death screen
    const screen = createDeathScreen();
    const textEl = screen.querySelector('#death-text');
    screen.style.display = 'flex';
    textEl.textContent = 'You Died';
    textEl.style.color = '#ff4444';

    // After 2 seconds, start countdown
    const deathTimeout = setTimeout(() => {
      textEl.textContent = 'Respawning in...';
      textEl.style.color = '#ffaa44';

      let countdown = 3;
      const countdownInterval = setInterval(() => {
        textEl.textContent = countdown.toString();
        textEl.style.color = '#ffff44';
        countdown--;

        if (countdown < 0) {
          clearInterval(countdownInterval);
          const idx = activeTimers.indexOf(countdownInterval);
          if (idx !== -1) activeTimers.splice(idx, 1);
          respawnPlayer();
        }
      }, 1000);
      
      activeTimers.push(countdownInterval);
    }, 2000);
    
    activeTimers.push(deathTimeout);
  }

  /**
   * Respawn the player
   */
  function respawnPlayer() {
    debug('[DeathRespawn] Respawning player...');

    // Find respawn position
    const respawnPos = findRespawnPosition();

    // Restore full health
    const maxHealth = getMaxPlayerHealth ? getMaxPlayerHealth() : 100;
    setPlayerHealth(maxHealth);

    // Set player position
    if (setPlayerPosition) {
      setPlayerPosition(respawnPos.x, respawnPos.y);
    }

    // Show player and hands
    if (playerEl) playerEl.style.opacity = '1';
    if (handsEl) handsEl.style.opacity = '1';
    
    eventBus.emit(GameEvents.PLAYER_RESPAWN, { x: respawnPos.x, y: respawnPos.y });

    // Hide death screen
    if (deathScreenEl) {
      deathScreenEl.style.display = 'none';
    }

    isDead = false;
    debug(`[DeathRespawn] Player respawned at (${respawnPos.x.toFixed(0)}, ${respawnPos.y.toFixed(0)})`);
  }

  /**
   * Handle gold stash destruction (game over)
   */
  function onStashDestroyed() {
    if (isGameOver || isDead) return;
    isGameOver = true;
    isDead = true; // Prevent player death from also triggering

    debug('[DeathRespawn] Gold stash destroyed! Game over!');
    eventBus.emit(GameEvents.GAME_OVER, { reason: 'stash_destroyed' });
    
    // Call cleanup callback to clear timers/intervals
    if (onPlayerDeathCallback) {
      onPlayerDeathCallback(); // Reuse same cleanup (kills zombies, clears timers)
    }

    // Hide player and hands
    if (playerEl) playerEl.style.opacity = '0';
    if (handsEl) handsEl.style.opacity = '0';

    // Show game over screen
    const screen = createDeathScreen();
    const textEl = screen.querySelector('#death-text');
    screen.style.display = 'flex';
    textEl.textContent = 'Your gold stash was destroyed';
    textEl.style.color = '#ff4444';

    // After 2 seconds, start countdown
    const gameOverTimeout = setTimeout(() => {
      textEl.textContent = 'Returning to menu in...';
      textEl.style.color = '#ffaa44';

      let countdown = 3;
      const countdownInterval = setInterval(() => {
        textEl.textContent = countdown.toString();
        textEl.style.color = '#ffff44';
        countdown--;

        if (countdown < 0) {
          clearInterval(countdownInterval);
          const idx = activeTimers.indexOf(countdownInterval);
          if (idx !== -1) activeTimers.splice(idx, 1);
          returnToMenu();
        }
      }, 1000);
      
      activeTimers.push(countdownInterval);
    }, 2000);
    
    activeTimers.push(gameOverTimeout);
  }

  /**
   * Return to menu and delete save
   */
  function returnToMenu() {
    debug('[DeathRespawn] Returning to menu and deleting save...');

    // Clear all localStorage save data
    try {
      localStorage.clear();
      debug('[DeathRespawn] Save data cleared');
    } catch (e) {
      warn('[DeathRespawn] Failed to clear save data:', e);
    }

    // Redirect to landing page
    window.location.href = '/';
  }

  /**
   * Check if player should die (call this every frame)
   */
  function checkPlayerDeath() {
    if (isDead || isGameOver) return;

    const health = getPlayerHealth();
    if (health <= 0) {
      onPlayerDeath();
    }
  }

  /**
   * Cleanup all active timers
   */
  function cleanup() {
    for (const timer of activeTimers) {
      clearTimeout(timer);
      clearInterval(timer);
    }
    activeTimers.length = 0;
    debug('[DeathRespawn] Cleaned up all timers');
  }

  return {
    checkPlayerDeath,
    isDead: () => isDead,
    isGameOver: () => isGameOver,
    onStashDestroyed,
    cleanup,
  };
}
