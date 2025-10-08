/**
 * Tests for Game State Manager
 */

import { GameStateManager, createGameState } from '../modules/game-state.js';

// Mock EventBus
global.eventBus = null;

// Test suite
console.log('\n=== Game State Manager Tests ===\n');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`✅ ${name}`);
    passed++;
  } catch (err) {
    console.error(`❌ ${name}`);
    console.error(`   ${err.message}`);
    failed++;
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed');
  }
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(message || `Expected ${expected}, got ${actual}`);
  }
}

// Run all tests
(async () => {

// Test 1: Initialization
await test('GameStateManager initializes with default state', () => {
  const state = new GameStateManager();
  assertEqual(state.get('gameStarted'), false, 'gameStarted should be false');
  assertEqual(state.get('mode'), 'combat', 'mode should be combat');
  assertEqual(state.get('playerHealth'), 750, 'playerHealth should be 750');
  assertEqual(state.get('wood'), 0, 'wood should be 0');
});

// Test 2: Get/Set
await test('get() and set() work correctly', () => {
  const state = new GameStateManager();
  
  state.set('wood', 100);
  assertEqual(state.get('wood'), 100, 'Should get set value');
  
  state.set('playerHealth', 500);
  assertEqual(state.get('playerHealth'), 500, 'Should update existing value');
});

// Test 3: Validation
await test('Validators enforce constraints', () => {
  const state = new GameStateManager();
  
  // Wood should be capped at 250000
  state.set('wood', 300000);
  assertEqual(state.get('wood'), 250000, 'Wood should be capped at 250000');
  
  // Wood should not go negative
  state.set('wood', -100);
  assertEqual(state.get('wood'), 0, 'Wood should not go negative');
  
  // Health should be capped at maxHealth
  state.set('playerHealth', 1000);
  assertEqual(state.get('playerHealth'), 750, 'Health should be capped at maxHealth');
  
  // Mode should only accept valid values
  state.set('mode', 'invalid');
  assertEqual(state.get('mode'), 'combat', 'Invalid mode should default to combat');
});

// Test 4: Change detection
await test('set() returns true only when value changes', () => {
  const state = new GameStateManager();
  
  const changed1 = state.set('wood', 100);
  assert(changed1, 'First set should return true');
  
  const changed2 = state.set('wood', 100);
  assert(!changed2, 'Same value should return false');
  
  const changed3 = state.set('wood', 200);
  assert(changed3, 'Different value should return true');
});

// Test 5: Increment/Decrement
await test('increment() and decrement() work correctly', () => {
  const state = new GameStateManager();
  
  state.set('wood', 100);
  
  const newValue1 = state.increment('wood', 50);
  assertEqual(newValue1, 150, 'Increment should add to value');
  assertEqual(state.get('wood'), 150, 'State should be updated');
  
  const newValue2 = state.decrement('wood', 30);
  assertEqual(newValue2, 120, 'Decrement should subtract from value');
  assertEqual(state.get('wood'), 120, 'State should be updated');
});

// Test 6: Batch updates
await test('update() updates multiple values', () => {
  const state = new GameStateManager();
  
  const changed = state.update({
    wood: 100,
    stone: 50,
    gold: 200
  });
  
  assertEqual(changed.length, 3, 'Should change 3 values');
  assertEqual(state.get('wood'), 100, 'Wood should be updated');
  assertEqual(state.get('stone'), 50, 'Stone should be updated');
  assertEqual(state.get('gold'), 200, 'Gold should be updated');
});

// Test 7: Subscriptions
await test('subscribe() notifies listeners', () => {
  const state = new GameStateManager();
  
  let notified = false;
  let newVal = null;
  let oldVal = null;
  
  const unsub = state.subscribe('wood', (nv, ov) => {
    notified = true;
    newVal = nv;
    oldVal = ov;
  });
  
  state.set('wood', 100);
  
  assert(notified, 'Listener should be notified');
  assertEqual(newVal, 100, 'Should receive new value');
  assertEqual(oldVal, 0, 'Should receive old value');
  
  // Test unsubscribe
  notified = false;
  unsub();
  state.set('wood', 200);
  assert(!notified, 'Listener should not be notified after unsubscribe');
});

// Test 8: Wildcard subscriptions
await test('subscribeAll() notifies on any change', () => {
  const state = new GameStateManager();
  
  const changes = [];
  
  state.subscribeAll((key, newValue, oldValue) => {
    changes.push({ key, newValue, oldValue });
  });
  
  state.set('wood', 100);
  state.set('stone', 50);
  
  assertEqual(changes.length, 2, 'Should capture 2 changes');
  assertEqual(changes[0].key, 'wood', 'First change should be wood');
  assertEqual(changes[1].key, 'stone', 'Second change should be stone');
});

// Test 9: Snapshot
await test('snapshot() and loadSnapshot() work correctly', () => {
  const state = new GameStateManager();
  
  state.update({
    wood: 100,
    stone: 50,
    playerHealth: 500
  });
  
  const snapshot = state.snapshot();
  
  assertEqual(snapshot.wood, 100, 'Snapshot should have wood');
  assertEqual(snapshot.stone, 50, 'Snapshot should have stone');
  assertEqual(snapshot.playerHealth, 500, 'Snapshot should have playerHealth');
  
  // Modify state
  state.set('wood', 200);
  
  // Load snapshot
  state.loadSnapshot(snapshot);
  
  assertEqual(state.get('wood'), 100, 'Wood should be restored');
});

// Test 10: History
await test('History tracks changes', () => {
  const state = new GameStateManager({ enableHistory: true });
  
  state.set('wood', 100, { recordHistory: true });
  state.set('wood', 200, { recordHistory: true });
  state.set('stone', 50, { recordHistory: true });
  
  const history = state.getHistory(10);
  
  assert(history.length >= 3, 'Should have at least 3 history entries');
  assertEqual(history[history.length - 1].key, 'stone', 'Last entry should be stone');
});

// Test 11: Reset
await test('reset() restores default state', () => {
  const state = new GameStateManager();
  
  state.update({
    wood: 100,
    stone: 50,
    gameStarted: true,
    mode: 'build'
  });
  
  state.reset();
  
  assertEqual(state.get('wood'), 0, 'Wood should be reset');
  assertEqual(state.get('stone'), 0, 'Stone should be reset');
  assertEqual(state.get('gameStarted'), false, 'gameStarted should be reset');
  assertEqual(state.get('mode'), 'combat', 'mode should be reset');
});

// Test 12: Statistics
await test('getStats() returns correct statistics', () => {
  const state = new GameStateManager();
  
  state.subscribe('wood', () => {});
  state.subscribe('stone', () => {});
  state.subscribeAll(() => {});
  
  const stats = state.getStats();
  
  assert(stats.keys > 0, 'Should have state keys');
  assert(stats.listeners.length > 0, 'Should have listeners');
});

// Test 13: Factory function
await test('createGameState() creates instance', () => {
  const state = createGameState({ enableHistory: false });
  
  assert(state instanceof GameStateManager, 'Should create GameStateManager instance');
  assertEqual(state.options.enableHistory, false, 'Should apply options');
});

// Test 14: Silent updates
await test('Silent updates do not notify listeners', () => {
  const state = new GameStateManager();
  
  let notified = false;
  state.subscribe('wood', () => { notified = true; });
  
  state.set('wood', 100, { silent: true });
  
  assert(!notified, 'Listener should not be notified');
  assertEqual(state.get('wood'), 100, 'Value should still be updated');
});

// Test 15: Default values
await test('get() returns default value if key not found', () => {
  const state = new GameStateManager();
  
  const value = state.get('nonexistent', 'default');
  assertEqual(value, 'default', 'Should return default value');
});

// Summary
console.log('\n=== Test Summary ===');
console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);
console.log(`Total: ${passed + failed}`);

if (failed === 0) {
  console.log('\n✅ All tests passed!\n');
  process.exit(0);
} else {
  console.log(`\n❌ ${failed} test(s) failed\n`);
  process.exit(1);
}

})(); // End async wrapper
