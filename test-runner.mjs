// Test Runner - Imports and runs all tests
import { testECSBasics, testECSComponentSets } from './tests/ecs.test.mjs';
import { testCombatSystem, testCombatConstants } from './tests/combat.test.mjs';
import { testZombieSystem, testZombieStats, testZombieDamageProgression } from './tests/zombie-system.test.mjs';

console.log('🧪 Running Zombs Campaign Test Suite...\n');

let failures = 0;

async function runTest(name, fn) {
  try {
    await fn();
    console.log(`✅ ${name}`);
  } catch (error) {
    failures += 1;
    const reason = error instanceof Error ? error.message : error;
    console.error(`❌ ${name} failed:`, reason);
  }
  console.log('');
}

await runTest('Zombie Damage Progression', () => testZombieDamageProgression());
await runTest('Zombie System Initialization', () => testZombieSystem());
await runTest('Zombie System API Surface', () => testZombieStats());

await runTest('ECS Basics', () => testECSBasics());
await runTest('ECS Component Sets', () => testECSComponentSets());

await runTest('Combat System', () => testCombatSystem());
await runTest('Combat Constants', () => testCombatConstants());

await runTest('Grid Size Rules', async () => {
  const gridModule = await import('./tests/grid-sizes.test.mjs');
  if (typeof gridModule.testGridSizes === 'function') {
    gridModule.testGridSizes();
  }
});

await runTest('Timebar Cycle States', async () => {
  const timebarModule = await import('./tests/timebar.test.mjs');
  if (typeof timebarModule.testTimebar === 'function') {
    timebarModule.testTimebar();
  }
});

if (failures > 0) {
  console.error(`❌ Test suite completed with ${failures} failure(s).`);
  process.exitCode = 1;
} else {
  console.log('🎮 Test suite completed successfully!');
}
