// Settings Menu System Module
// Manages the in-game settings menu with save/exit functionality

import * as CONST from './constants.js';
import { guard, debug } from './logger-enhanced.js';

/**
 * Create the settings menu system
 * @param {Object} deps - Dependencies
 * @returns {Object} Settings menu API
 */
export function createSettingsMenu(deps) {
  const {
    btnSettings,
    getGameStarted,
    setGameStarted,
    getStashPlaced,
    setStashPlaced,
    getTimePaused,
    setTimePaused,
    getCurrentSaveName,
    SaveSys,
    buildings,
    natureNodes,
    entitiesEl,
    setWorldX,
    setWorldY,
    setPlayerWorldX,
    setPlayerWorldY
  } = deps;

  /**
   * Toggle settings menu visibility
   */
  function toggleSettingsMenu() {
    const settingsMenu = document.getElementById('settings-menu');
    if (!settingsMenu) return;

    const isVisible = settingsMenu.style.display === 'flex';
    if (isVisible) {
      closeSettingsMenu();
    } else {
      openSettingsMenu();
    }
  }

  /**
   * Open the settings menu and pause the game
   */
  function openSettingsMenu() {
    const settingsMenu = document.getElementById('settings-menu');
    if (!settingsMenu) return;

    settingsMenu.style.display = 'flex';
    settingsMenu.classList.add('active');
    setTimePaused(true); // Pause the game

    debug('[Settings] Menu opened - game paused');

    // Update button visibility
    if (btnSettings) btnSettings.style.opacity = '0.5';
  }

  /**
   * Close the settings menu and resume the game
   */
  function closeSettingsMenu() {
    const settingsMenu = document.getElementById('settings-menu');
    if (!settingsMenu) return;

    settingsMenu.style.display = 'none';
    settingsMenu.classList.remove('active');
    setTimePaused(false); // Resume the game

    debug('[Settings] Menu closed - game resumed');

    // Restore button opacity
    if (btnSettings) btnSettings.style.opacity = '1';
  }

  /**
   * Initialize settings menu button handlers
   */
  function initializeHandlers() {
    const btnSaveFromSettings = document.getElementById('btn-save-from-settings');
    const btnExitToMenu = document.getElementById('btn-exit-to-menu');
    const btnCloseSettings = document.getElementById('btn-close-settings');

    // Save game button
    if (btnSaveFromSettings) {
      btnSaveFromSettings.addEventListener('click', () => {
        if (!getGameStarted() || !getCurrentSaveName()) return;

        guard(() => {
          const success = SaveSys.saveGame(getCurrentSaveName());
          if (success) {
            // Visual feedback
            btnSaveFromSettings.style.background = 'rgba(0, 255, 0, 0.3)';
            setTimeout(() => {
              btnSaveFromSettings.style.background = '';
            }, 500);

            debug('[Settings] Game saved successfully');
          }
        }, 'settings:save');
      });
    }

    // Exit to menu button
    if (btnExitToMenu) {
      btnExitToMenu.addEventListener('click', () => {
        if (confirm('Exit to main menu? Any unsaved progress will be lost.')) {
          // Reset game state
          setGameStarted(false);
          setStashPlaced(false);
          buildings.length = 0;
          natureNodes.length = 0;
          setTimePaused(false);

          // Clear DOM
          if (entitiesEl) {
            const fragment = document.createDocumentFragment();
            entitiesEl.appendChild(fragment);
          }

          // Show landing screen
          const landingScreen = document.getElementById('landing-screen');
          if (landingScreen) {
            landingScreen.style.display = 'flex';
            document.body.classList.add('landing-active');
          }

          // Reset camera and player position (10 tiles from bottom-left)
          setWorldX(0);
          setWorldY(0);
          setPlayerWorldX(10 * CONST.TILE_SIZE);
          setPlayerWorldY(CONST.WORLD_ROWS * CONST.TILE_SIZE - 10 * CONST.TILE_SIZE);

          // Close settings menu
          closeSettingsMenu();

          debug('[Settings] Exited to main menu');
        }
      });
    }

    // Close button
    if (btnCloseSettings) {
      btnCloseSettings.addEventListener('click', () => {
        closeSettingsMenu();
      });
    }

    // Close settings menu when clicking outside
    const settingsMenu = document.getElementById('settings-menu');
    if (settingsMenu) {
      settingsMenu.addEventListener('click', (e) => {
        if (e.target === settingsMenu) {
          closeSettingsMenu();
        }
      });
    }
  }

  return {
    toggleSettingsMenu,
    openSettingsMenu,
    closeSettingsMenu,
    initializeHandlers
  };
}
