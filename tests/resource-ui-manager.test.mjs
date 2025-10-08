/**
 * Tests for Resource UI Manager
 */

import { ResourceUIManager } from '../modules/resource-ui-manager.js';

// Mock DOM elements
function createMockElement(initialValue = '') {
  return {
    textContent: initialValue,
    classList: {
      add: () => {},
      remove: () => {},
    },
    closest: () => ({
      classList: {
        add: () => {},
        remove: () => {},
      },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 30 })
    }),
    id: 'mock-element'
  };
}

// Mock EventBus
class MockEventBus {
  constructor() {
    this.listeners = new Map();
  }
  
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(callback);
    return () => {
      const callbacks = this.listeners.get(event);
      const index = callbacks.indexOf(callback);
      if (index > -1) callbacks.splice(index, 1);
    };
  }
  
  emit(event, data) {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.forEach(cb => cb(data));
    }
  }
}

// Test suite
console.log('\n=== Resource UI Manager Tests ===\n');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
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

// Test 1: Initialization
test('ResourceUIManager initializes correctly', () => {
  const manager = new ResourceUIManager();
  assert(manager.enabled, 'Manager should be enabled by default');
  assert(manager.lastValues, 'Should have lastValues object');
  assert(manager.cachedStrings, 'Should have cachedStrings object');
});

// Test 2: Change detection
test('updateResource detects value changes', () => {
  const manager = new ResourceUIManager();
  const mockEl = createMockElement('0');
  
  manager.init({
    valWood: mockEl,
    container: { style: {}, appendChild: () => {}, getBoundingClientRect: () => ({}) }
  });
  
  // First update should return true (changed)
  const changed1 = manager.updateResource('wood', 100, { animate: false });
  assert(changed1, 'First update should detect change');
  assertEqual(mockEl.textContent, '100', 'Element should be updated');
  
  // Same value should return false (no change)
  const changed2 = manager.updateResource('wood', 100, { animate: false });
  assert(!changed2, 'Same value should not detect change');
  
  // Different value should return true
  const changed3 = manager.updateResource('wood', 150, { animate: false });
  assert(changed3, 'Different value should detect change');
  assertEqual(mockEl.textContent, '150', 'Element should be updated to new value');
});

// Test 3: Cached formatting
test('getCachedString caches formatted values', () => {
  const manager = new ResourceUIManager();
  
  const str1 = manager.getCachedString('wood', 1000);
  const str2 = manager.getCachedString('wood', 1000);
  
  // Should return same cached string
  assert(str1 === str2, 'Should return cached string');
  assertEqual(str1, '1,000', 'Should format with commas');
});

// Test 4: Multiple resource updates
test('updateAll updates multiple resources', () => {
  const manager = new ResourceUIManager();
  const mockWood = createMockElement('0');
  const mockStone = createMockElement('0');
  const mockGold = createMockElement('0');
  
  manager.init({
    valWood: mockWood,
    valStone: mockStone,
    valGold: mockGold,
    container: { style: {}, appendChild: () => {}, getBoundingClientRect: () => ({}) }
  });
  
  const changed = manager.updateAll({
    wood: 100,
    stone: 50,
    gold: 200
  }, { animate: false });
  
  assertEqual(changed.length, 3, 'Should change 3 resources');
  assertEqual(mockWood.textContent, '100', 'Wood should be updated');
  assertEqual(mockStone.textContent, '50', 'Stone should be updated');
  assertEqual(mockGold.textContent, '200', 'Gold should be updated');
});

// Test 5: Event subscription
test('subscribeToEvents handles RESOURCE_GAIN events', () => {
  const manager = new ResourceUIManager();
  const mockEl = createMockElement('0');
  const eventBus = new MockEventBus();
  
  // Mock document.createElement for notifications
  global.document = {
    createElement: () => ({
      className: '',
      textContent: '',
      style: {},
      parentNode: null
    })
  };
  
  manager.init({
    valWood: mockEl,
    container: { 
      style: {}, 
      appendChild: () => {}, 
      getBoundingClientRect: () => ({ left: 0, top: 0 })
    }
  });
  manager.subscribeToEvents(eventBus);
  
  // Emit resource gain event (without notification to avoid DOM issues)
  eventBus.emit('resource:gain', {
    resource: 'wood',
    amount: 5, // Small amount, below notification threshold
    total: 50
  });
  
  assertEqual(mockEl.textContent, '50', 'Should update from event');
  
  // Cleanup
  delete global.document;
});

// Test 6: Event subscription for RESOURCE_SPEND
test('subscribeToEvents handles RESOURCE_SPEND events', () => {
  const manager = new ResourceUIManager();
  const mockEl = createMockElement('100');
  const eventBus = new MockEventBus();
  
  manager.init({
    valGold: mockEl,
    container: { style: {}, appendChild: () => {}, getBoundingClientRect: () => ({}) }
  });
  
  // Set initial value
  manager.updateResource('gold', 100, { animate: false });
  
  manager.subscribeToEvents(eventBus);
  
  // Emit resource spend event
  eventBus.emit('resource:spend', {
    resource: 'gold',
    amount: 30,
    total: 70
  });
  
  assertEqual(mockEl.textContent, '70', 'Should update from spend event');
});

// Test 7: Force update
test('updateResource with force option updates even if value unchanged', () => {
  const manager = new ResourceUIManager();
  const mockEl = createMockElement('100');
  
  manager.init({
    valWood: mockEl,
    container: { style: {}, appendChild: () => {}, getBoundingClientRect: () => ({}) }
  });
  
  // Set initial value
  manager.updateResource('wood', 100, { animate: false });
  
  // Update with same value but force=true
  const changed = manager.updateResource('wood', 100, { force: true, animate: false });
  assert(changed, 'Force update should return true even with same value');
});

// Test 8: Cleanup
test('destroy cleans up resources', () => {
  const manager = new ResourceUIManager();
  const eventBus = new MockEventBus();
  
  manager.init({
    valWood: createMockElement(),
    container: { style: {}, appendChild: () => {}, getBoundingClientRect: () => ({}) }
  });
  manager.subscribeToEvents(eventBus);
  
  // Add some cached data
  manager.getCachedString('wood', 100);
  
  manager.destroy();
  
  assertEqual(manager.unsubscribers.length, 0, 'Should clear unsubscribers');
  assertEqual(Object.keys(manager.cachedStrings).length, 0, 'Should clear cache');
});

// Test 9: Number formatting
test('formatNumber handles edge cases', () => {
  const manager = new ResourceUIManager();
  
  assertEqual(manager.formatNumber(0), '0', 'Should format zero');
  assertEqual(manager.formatNumber(1000), '1,000', 'Should format with comma');
  assertEqual(manager.formatNumber(-10), '0', 'Should clamp negative to zero');
  assertEqual(manager.formatNumber(1.7), '1', 'Should floor decimals');
});

// Test 10: Parse value
test('parseValue handles formatted strings', () => {
  const manager = new ResourceUIManager();
  
  assertEqual(manager.parseValue('100'), 100, 'Should parse simple number');
  assertEqual(manager.parseValue('1,000'), 1000, 'Should parse formatted number');
  assertEqual(manager.parseValue(''), 0, 'Should return 0 for empty string');
  assertEqual(manager.parseValue('abc'), 0, 'Should return 0 for invalid string');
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
