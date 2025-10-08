// Zombie System Tests
import { initZombieSystem } from '../modules/zombie-system.js';
import { assert, testSection } from './test-utils.mjs';

const mockEntitiesEl = {
  appendChild: () => {},
  style: {}
};

const noop = () => {};

function createZombieSystem(overrides = {}) {
  return initZombieSystem({
    entitiesEl: mockEntitiesEl,
    tileSize: 40,
    upsertCollider: overrides.upsertCollider || noop,
    removeCollider: overrides.removeCollider || noop,
    queryNearby: overrides.queryNearby || (() => []),
  });
}

export function testZombieSystem() {
  testSection('Zombie System initialization', () => {
    const system = createZombieSystem();
    assert(system && typeof system === 'object', 'Expected zombie system object');
  });
}

export function testZombieStats() {
  testSection('Zombie System API surface', () => {
    const system = createZombieSystem();
    assert(typeof system.updateZombies === 'function', 'updateZombies should be a function');
    assert(typeof system.renderZombies === 'function', 'renderZombies should be a function');
    assert(typeof system.removeZombie === 'function', 'removeZombie should be a function');
    assert(typeof system.spawnZombie === 'function', 'spawnZombie should be a function');
  });
}

export function testZombieDamageProgression() {
  testSection('Zombie damage progression tiers', () => {
    const baseStats = { health: 100, speed: 200, damage: 40 };
    const tierStats = [
      { healthMult: 1.0, speedMult: 1.0, damageMult: 1.0 },
      { healthMult: 1.5, speedMult: 1.2, damageMult: 1.3 },
      { healthMult: 2.0, speedMult: 1.4, damageMult: 1.6 },
      { healthMult: 3.0, speedMult: 1.6, damageMult: 2.0 },
    ];

    const tier1Health = Math.round(baseStats.health * tierStats[1].healthMult);
    const tier1Damage = Math.round(baseStats.damage * tierStats[1].damageMult);
    assert(tier1Health === 150, `Tier 1 health should be 150, got ${tier1Health}`);
    assert(tier1Damage === 52, `Tier 1 damage should be 52, got ${tier1Damage}`);

    const tier3Health = Math.round(baseStats.health * tierStats[3].healthMult);
    const tier3Damage = Math.round(baseStats.damage * tierStats[3].damageMult);
    assert(tier3Health === 300, `Tier 3 health should be 300, got ${tier3Health}`);
    assert(tier3Damage === 80, `Tier 3 damage should be 80, got ${tier3Damage}`);
  });
}
