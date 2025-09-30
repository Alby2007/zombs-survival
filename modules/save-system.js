// Save/Load system for game state persistence
// Based on Perfect example save system with OOB buffer validation
import { guard } from './logger.js';

export function initSaveSystem(ctx = {}) {
  const {
    getGameState = () => ({}),
    applyGameState = () => {},
    populateSaveSelectCallback = () => {},
  } = ctx;

  const SAVE_LIST_KEY = 'zc_save_list';
  const SAVE_KEY_PREFIX = 'zc_save_';

  function _saveKey(name) { return `${SAVE_KEY_PREFIX}${name}`; }

  function loadSaveList() {
    try { return JSON.parse(localStorage.getItem(SAVE_LIST_KEY) || '[]'); } catch { return []; }
  }

  function persistSaveList(list) {
    try { localStorage.setItem(SAVE_LIST_KEY, JSON.stringify(Array.from(new Set(list)))); } catch (e) { /* ignore */ }
  }

  function populateSaveSelect(selectElement) {
    if (!selectElement) return;
    const list = loadSaveList();
    // Clear existing options (keep first "— none —" option)
    while (selectElement.options.length > 1) selectElement.remove(1);
    for (const name of list) {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      selectElement.appendChild(opt);
    }
    guard(() => populateSaveSelectCallback(list), 'save:populateCallback');
  }

  /**
   * Validate save name for safety and compatibility
   * @param {string} name - Save name to validate
   * @returns {{valid: boolean, error: string|null}} Validation result
   */
  function validateSaveName(name) {
    if (!name || typeof name !== 'string') {
      return { valid: false, error: 'Save name must be a non-empty string' };
    }
    if (name.length < 1) {
      return { valid: false, error: 'Save name cannot be empty' };
    }
    if (name.length > 50) {
      return { valid: false, error: 'Save name too long (max 50 characters)' };
    }
    // Allow only alphanumeric, hyphens, underscores, and spaces
    if (!/^[a-zA-Z0-9_\- ]+$/.test(name)) {
      return { valid: false, error: 'Save name contains invalid characters (use A-Z, 0-9, -, _, or space)' };
    }
    return { valid: true, error: null };
  }

  /**
   * Save current game state to localStorage
   * @param {string} name - Save name (validated)
   * @returns {boolean} True if save succeeded
   */
  function saveGame(name) {
    // Validate save name
    const validation = validateSaveName(name);
    if (!validation.valid) {
      console.warn('[Save] Invalid name:', validation.error);
      return false;
    }

    const key = _saveKey(name);
    const data = getGameState();
    
    try {
      const jsonData = JSON.stringify(data);
      // Check localStorage quota (rough estimate)
      if (jsonData.length > 5000000) { // ~5MB limit
        console.warn('[Save] Save data too large, may exceed localStorage quota');
      }
      
      localStorage.setItem(key, jsonData);
      const list = loadSaveList();
      if (!list.includes(name)) {
        list.push(name);
        persistSaveList(list);
      }
      console.log(`[Save] Saved game: ${name} (${(jsonData.length / 1024).toFixed(1)} KB)`);
      return true;
    } catch (e) {
      console.warn('[Save] Failed:', e.message || e);
      if (e.name === 'QuotaExceededError') {
        console.error('[Save] localStorage quota exceeded! Clear old saves or reduce game state size.');
      }
      return false;
    }
  }

  /**
   * Load game state from localStorage
   * @param {string} name - Save name to load
   * @returns {Object|null} Loaded game state or null if failed
   */
  function loadGame(name) {
    const validation = validateSaveName(name);
    if (!validation.valid) {
      console.warn('[Load] Invalid name:', validation.error);
      return null;
    }
    
    try {
      const raw = localStorage.getItem(_saveKey(name));
      if (!raw) {
        console.warn('[Load] Save not found:', name);
        return null;
      }
      
      const snap = JSON.parse(raw);
      
      // Basic sanity check on loaded data
      if (!snap || typeof snap !== 'object') {
        console.error('[Load] Corrupted save data');
        return null;
      }
      
      applyGameState(snap);
      console.log(`[Load] Loaded game: ${name} (version: ${snap.version || 1})`);
      return snap;
    } catch (e) {
      console.warn('[Load] Failed:', e.message || e);
      if (e instanceof SyntaxError) {
        console.error('[Load] Save file corrupted (invalid JSON)');
      }
      return null;
    }
  }

  function deleteSave(name) {
    if (!name || typeof name !== 'string') return false;
    try {
      localStorage.removeItem(_saveKey(name));
      const list = loadSaveList();
      const idx = list.indexOf(name);
      if (idx >= 0) {
        list.splice(idx, 1);
        persistSaveList(list);
      }
      console.log(`[Save] Deleted: ${name}`);
      return true;
    } catch (e) {
      console.warn('[Save] Delete failed:', e);
      return false;
    }
  }

  let autosaveTimer = null;
  function startAutosave(getCurrentSaveName, intervalMs = 180000) {
    stopAutosave();
    autosaveTimer = setInterval(() => {
      const name = getCurrentSaveName();
      if (name) {
        guard(() => saveGame(name), 'save:autosave');
      }
    }, intervalMs);
    console.log(`[Save] Autosave started (${intervalMs / 1000}s interval)`);
  }

  function stopAutosave() {
    if (autosaveTimer) {
      clearInterval(autosaveTimer);
      autosaveTimer = null;
      console.log('[Save] Autosave stopped');
    }
  }

  return {
    saveGame,
    loadGame,
    deleteSave,
    loadSaveList,
    populateSaveSelect,
    startAutosave,
    stopAutosave,
    validateSaveName, // Expose for external validation
  };
}
