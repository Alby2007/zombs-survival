import { initSaveSystem } from '../modules/save-system.js';
import { assert, testSection, formatBytes } from './test-utils.mjs';

function createMocks(overrides = {}) {
  const storage = new Map();
  const logs = { warn: [], debug: [], error: [] };

  // Monkey patch console during tests
  const originalWarn = console.warn;
  const originalDebug = console.debug;
  const originalError = console.error;
  console.warn = (...args) => logs.warn.push(args.join(' '));
  console.debug = (...args) => logs.debug.push(args.join(' '));
  console.error = (...args) => logs.error.push(args.join(' '));

  const restore = () => {
    console.warn = originalWarn;
    console.debug = originalDebug;
    console.error = originalError;
  };

  const ctx = {
    getGameState: overrides.getGameState || (() => ({ version: 1, demo: true })),
    applyGameState: overrides.applyGameState || (() => {}),
    populateSaveSelectCallback: overrides.populateSaveSelectCallback || (() => {}),
  };

  const saveSystem = initSaveSystem(ctx);

  return { saveSystem, storage, logs, restore };
}

export function testSaveSystemFallback() {
  testSection('Save system falls back when localStorage missing', () => {
    const { saveSystem, restore } = createMocks();
    try {
      assert(saveSystem.saveGame('test-save'), 'saveGame should succeed with fallback');
      const loaded = saveSystem.loadGame('test-save');
      assert(loaded && loaded.demo === true, 'loadGame should retrieve saved data');
    } finally {
      restore();
    }
  });
}

export function testSaveSystemInvalidName() {
  testSection('Save system rejects invalid names', () => {
    const { saveSystem, restore } = createMocks();
    try {
      assert(!saveSystem.saveGame('???'), 'saveGame should reject invalid names');
      assert(saveSystem.saveGame('valid-name'), 'saveGame should accept valid names');
    } finally {
      restore();
    }
  });
}

export function testSaveSystemFormatBytesHelper() {
  testSection('formatBytes helper produces readable strings', () => {
    assert(formatBytes(0) === '0 B', '0 bytes should read as 0 B');
    assert(formatBytes(1024) === '1 KB', '1024 bytes should read as 1 KB');
    const label = formatBytes(1024 * 1024);
    assert(label === '1 MB', `Expected 1 MB, got ${label}`);
  });
}
