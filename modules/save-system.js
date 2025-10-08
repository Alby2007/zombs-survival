// Save/Load system for game state persistence
// Based on Perfect example save system with OOB buffer validation
import { guard, debug, warn, error } from './logger-enhanced.js';

export function initSaveSystem(ctx = {}) {
  const {
    getGameState = () => ({}),
    applyGameState = () => {},
    populateSaveSelectCallback = () => {},
  } = ctx;

  const SAVE_LIST_KEY = 'zc_save_list';
  const SAVE_KEY_PREFIX = 'zc_save_';

  function _saveKey(name) { return `${SAVE_KEY_PREFIX}${name}`; }

  let warnedAboutFallback = false;
  const fallbackStorage = new Map();

  function getStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const testKey = `${SAVE_KEY_PREFIX}__test__`;
        window.localStorage.setItem(testKey, '1');
        window.localStorage.removeItem(testKey);
        return window.localStorage;
      }
    } catch (e) {
      warn('[Save] Local storage unavailable, falling back to in-memory saves.', e.message || e);
    }
    if (!warnedAboutFallback) {
      warn('[Save] Using in-memory storage fallback (saves will not persist across reloads).');
      warnedAboutFallback = true;
    }
    return null;
  }

  function storageGet(key) {
    const storage = getStorage();
    if (storage) {
      try { return storage.getItem(key); }
      catch (e) { warn('[Save] Failed to read from localStorage:', e.message || e); }
    }
    return fallbackStorage.has(key) ? fallbackStorage.get(key) : null;
  }

  function storageSet(key, value) {
    const storage = getStorage();
    if (storage) {
      try {
        storage.setItem(key, value);
        return true;
      } catch (e) {
        warn('[Save] Failed to write to localStorage:', e.message || e);
      }
    }
    fallbackStorage.set(key, value);
    return false;
  }

  function storageRemove(key) {
    const storage = getStorage();
    if (storage) {
      try {
        storage.removeItem(key);
        return true;
      } catch (e) {
        warn('[Save] Failed to remove key from localStorage:', e.message || e);
      }
    }
    fallbackStorage.delete(key);
    return false;
  }

  function loadSaveList() {
    const raw = storageGet(SAVE_LIST_KEY);
    if (!raw) return [];
    try { return JSON.parse(raw) || []; }
    catch (e) {
      warn('[Save] Failed to parse save list, resetting.', e.message || e);
      storageRemove(SAVE_LIST_KEY);
      return [];
    }
  }

  function persistSaveList(list) {
    try {
      storageSet(SAVE_LIST_KEY, JSON.stringify(Array.from(new Set(list))));
    } catch (e) {
      warn('[Save] Persist save list failed:', e.message || e);
    }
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
      warn('[Save] Invalid name:', validation.error);
      return false;
    }

    const key = _saveKey(name);
    const data = getGameState();
    
    try {
      const jsonData = JSON.stringify(data);
      if (!jsonData) {
        warn('[Save] Empty save payload, aborting.');
        return false;
      }
      // Check localStorage quota (rough estimate)
      if (jsonData.length > 5000000) { // ~5MB limit
        warn('[Save] Save data too large, may exceed storage quota');
      }
      
      storageSet(key, jsonData);
      const list = loadSaveList();
      if (!list.includes(name)) {
        list.push(name);
        persistSaveList(list);
      }
      debug(`[Save] Saved game: ${name} (${(jsonData.length / 1024).toFixed(1)} KB)`);
      return true;
    } catch (e) {
      warn('[Save] Failed:', e.message || e);
      if (e.name === 'QuotaExceededError') {
        error('[Save] localStorage quota exceeded! Clear old saves or reduce game state size.');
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
      warn('[Load] Invalid name:', validation.error);
      return null;
    }
    
    try {
      const raw = storageGet(_saveKey(name));
      if (!raw) {
        warn('[Load] Save not found:', name);
        return null;
      }
      
      const snap = JSON.parse(raw);
      
      // Basic sanity check on loaded data
      if (!snap || typeof snap !== 'object') {
        error('[Load] Corrupted save data');
        return null;
      }
      
      applyGameState(snap);
      debug(`[Load] Loaded game: ${name} (version: ${snap.version || 1})`);
      return snap;
    } catch (e) {
      warn('[Load] Failed:', e.message || e);
      if (e instanceof SyntaxError) {
        error('[Load] Save file corrupted (invalid JSON)');
      }
      return null;
    }
  }

  function deleteSave(name) {
    if (!name || typeof name !== 'string') return false;
    try {
      storageRemove(_saveKey(name));
      const list = loadSaveList();
      const idx = list.indexOf(name);
      if (idx >= 0) {
        list.splice(idx, 1);
        persistSaveList(list);
      }
      debug(`[Save] Deleted: ${name}`);
      return true;
    } catch (e) {
      warn('[Save] Delete failed:', e);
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
    debug(`[Save] Autosave started (${intervalMs / 1000}s interval)`);
  }

  function stopAutosave() {
    if (autosaveTimer) {
      clearInterval(autosaveTimer);
      autosaveTimer = null;
      debug('[Save] Autosave stopped');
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
