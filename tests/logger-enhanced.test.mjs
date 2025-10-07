/**
 * Tests for Enhanced Logger System
 */

import logger, { Logger, LogLevel, createLogger } from '../modules/logger-enhanced.js';

// Mock EventBus
global.eventBus = null;

// Test suite
console.log('\n=== Enhanced Logger Tests ===\n');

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

// Test 1: Logger initialization
await test('Logger initializes with default options', () => {
  const testLogger = new Logger();
  assert(testLogger.enabled, 'Logger should be enabled by default');
  assert(testLogger.history, 'Should have history array');
  assertEqual(testLogger.options.historySize, 1000, 'Default history size should be 1000');
});

// Test 2: Log level filtering
await test('Log level filtering works correctly', () => {
  const testLogger = new Logger({ level: LogLevel.WARN });
  
  // DEBUG should not log (below WARN)
  assert(!testLogger.shouldLog(LogLevel.DEBUG, null), 'DEBUG should be filtered out');
  
  // WARN should log
  assert(testLogger.shouldLog(LogLevel.WARN, null), 'WARN should pass');
  
  // ERROR should log (above WARN)
  assert(testLogger.shouldLog(LogLevel.ERROR, null), 'ERROR should pass');
});

// Test 3: Category-specific level overrides
await test('Category level overrides work', () => {
  const testLogger = new Logger({
    level: LogLevel.WARN,
    categories: {
      'debug-category': LogLevel.DEBUG
    }
  });
  
  // Global level is WARN, but debug-category allows DEBUG
  assert(testLogger.shouldLog(LogLevel.DEBUG, 'debug-category'), 'Category override should allow DEBUG');
  assert(!testLogger.shouldLog(LogLevel.DEBUG, 'other-category'), 'Other categories should follow global level');
});

// Test 4: History management
await test('History maintains circular buffer', () => {
  const testLogger = new Logger({ historySize: 5 });
  
  // Add 10 entries
  for (let i = 0; i < 10; i++) {
    testLogger.log(LogLevel.INFO, 'test', [`Message ${i}`]);
  }
  
  // Should only keep last 5
  assertEqual(testLogger.history.length, 5, 'History should be limited to 5 entries');
  
  // Should have messages 5-9
  assertEqual(testLogger.history[0].message, 'Message 5', 'First entry should be Message 5');
  assertEqual(testLogger.history[4].message, 'Message 9', 'Last entry should be Message 9');
});

// Test 5: Log entry formatting
await test('Log entries are formatted correctly', () => {
  const testLogger = new Logger({ enableTimestamps: true });
  
  const entry = testLogger.formatEntry(LogLevel.INFO, 'test-category', ['Test message', { data: 123 }]);
  
  assert(entry.timestamp, 'Should have timestamp');
  assert(entry.elapsed, 'Should have elapsed time');
  assertEqual(entry.level, 'INFO', 'Level should be INFO');
  assertEqual(entry.category, 'test-category', 'Category should match');
  assert(entry.message.includes('Test message'), 'Message should contain text');
});

// Test 6: Category tracking
await test('Category usage is tracked', () => {
  const testLogger = new Logger();
  
  testLogger.log(LogLevel.INFO, 'cat1', ['Message 1']);
  testLogger.log(LogLevel.INFO, 'cat1', ['Message 2']);
  testLogger.log(LogLevel.INFO, 'cat2', ['Message 3']);
  
  const stats = testLogger.getStats();
  assertEqual(stats.categoryCounts.cat1, 2, 'cat1 should have 2 logs');
  assertEqual(stats.categoryCounts.cat2, 1, 'cat2 should have 1 log');
});

// Test 7: History filtering by level
await test('getHistory filters by level', () => {
  const testLogger = new Logger();
  
  testLogger.log(LogLevel.DEBUG, 'test', ['Debug message']);
  testLogger.log(LogLevel.INFO, 'test', ['Info message']);
  testLogger.log(LogLevel.WARN, 'test', ['Warning message']);
  testLogger.log(LogLevel.ERROR, 'test', ['Error message']);
  
  const errors = testLogger.getHistory({ level: LogLevel.ERROR });
  assertEqual(errors.length, 1, 'Should only return ERROR logs');
  assertEqual(errors[0].level, 'ERROR', 'Should be ERROR level');
});

// Test 8: History filtering by category
await test('getHistory filters by category', () => {
  const testLogger = new Logger();
  
  testLogger.log(LogLevel.INFO, 'cat1', ['Message 1']);
  testLogger.log(LogLevel.INFO, 'cat2', ['Message 2']);
  testLogger.log(LogLevel.INFO, 'cat1', ['Message 3']);
  
  const cat1Logs = testLogger.getHistory({ category: 'cat1' });
  assertEqual(cat1Logs.length, 2, 'Should return 2 logs for cat1');
});

// Test 9: History search
await test('getHistory searches message content', () => {
  const testLogger = new Logger();
  
  testLogger.log(LogLevel.INFO, 'test', ['Zombie spawned']);
  testLogger.log(LogLevel.INFO, 'test', ['Building placed']);
  testLogger.log(LogLevel.INFO, 'test', ['Zombie killed']);
  
  const zombieLogs = testLogger.getHistory({ search: 'zombie' });
  assertEqual(zombieLogs.length, 2, 'Should find 2 logs containing "zombie"');
});

// Test 10: JSON export
await test('exportJSON generates valid JSON', () => {
  const testLogger = new Logger();
  
  testLogger.log(LogLevel.INFO, 'test', ['Test message']);
  
  const json = testLogger.exportJSON();
  const parsed = JSON.parse(json);
  
  assert(parsed.exported, 'Should have exported timestamp');
  assert(parsed.stats, 'Should have stats');
  assert(parsed.logs, 'Should have logs array');
  assert(parsed.logs.length > 0, 'Should have at least one log');
});

// Test 11: Timing utility
await test('time() utility measures duration', () => {
  const testLogger = new Logger();
  
  const endTimer = testLogger.time('test-operation', 'timing');
  
  // Simulate some work
  let sum = 0;
  for (let i = 0; i < 1000; i++) {
    sum += i;
  }
  
  const duration = endTimer();
  assert(duration >= 0, 'Duration should be non-negative');
  assert(typeof duration === 'number', 'Duration should be a number');
});

// Test 12: createLogger factory
await test('createLogger creates categorized logger', () => {
  const catLogger = createLogger('my-module');
  
  // Should have all logging methods
  assert(typeof catLogger.debug === 'function', 'Should have debug method');
  assert(typeof catLogger.info === 'function', 'Should have info method');
  assert(typeof catLogger.warn === 'function', 'Should have warn method');
  assert(typeof catLogger.error === 'function', 'Should have error method');
  assert(typeof catLogger.time === 'function', 'Should have time method');
});

// Test 13: Statistics generation
await test('getStats generates correct statistics', () => {
  const testLogger = new Logger();
  
  testLogger.log(LogLevel.DEBUG, 'cat1', ['Message 1']);
  testLogger.log(LogLevel.INFO, 'cat2', ['Message 2']);
  testLogger.log(LogLevel.ERROR, 'cat1', ['Message 3']);
  
  const stats = testLogger.getStats();
  
  assert(stats.totalLogs === 3, 'Should have 3 total logs');
  assert(stats.levelCounts.DEBUG === 1, 'Should have 1 DEBUG log');
  assert(stats.levelCounts.INFO === 1, 'Should have 1 INFO log');
  assert(stats.levelCounts.ERROR === 1, 'Should have 1 ERROR log');
  assert(stats.categories.includes('cat1'), 'Should track cat1');
  assert(stats.categories.includes('cat2'), 'Should track cat2');
});

// Test 14: Clear history
await test('clearHistory removes all entries', () => {
  const testLogger = new Logger();
  
  testLogger.log(LogLevel.INFO, 'test', ['Message 1']);
  testLogger.log(LogLevel.INFO, 'test', ['Message 2']);
  
  assert(testLogger.history.length === 2, 'Should have 2 entries');
  
  testLogger.clearHistory();
  
  assertEqual(testLogger.history.length, 0, 'History should be empty');
  assertEqual(testLogger.categories.size, 0, 'Categories should be cleared');
});

// Test 15: Backward compatibility
await test('Backward compatible exports work', async () => {
  // These should not throw errors
  const module = await import('../modules/logger-enhanced.js');
  const { debug, info, warn, error, guardCall, guard, safeCall, DEV } = module;
  
  assert(typeof debug === 'function', 'debug should be a function');
  assert(typeof info === 'function', 'info should be a function');
  assert(typeof warn === 'function', 'warn should be a function');
  assert(typeof error === 'function', 'error should be a function');
  assert(typeof guardCall === 'function', 'guardCall should be a function');
  assert(typeof guard === 'function', 'guard should be a function');
  assert(typeof safeCall === 'function', 'safeCall should be a function');
  assert(typeof DEV === 'boolean', 'DEV should be a boolean');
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
