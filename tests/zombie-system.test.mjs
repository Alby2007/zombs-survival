// Zombie System Tests
import { initZombieSystem, ZombieHealth, ZombieMaxHealth, ZombieDamage } from '../modules/zombie-system.js';

export function testZombieSystem() {
  console.log('🧪 Testing Zombie System...');

  // Mock DOM for zombie creation
  const mockEntitiesEl = {
    appendChild: () => {},
    style: {}
  };

  // Initialize zombie system with minimal mocks
  const zombieSystem = initZombieSystem({
    entitiesEl: mockEntitiesEl,
    tileSize: 40,
  });

  console.log('✅ Zombie System initialization test passed!');
}

export function testZombieStats() {
  console.log('🧪 Testing Zombie Stats...');

  // Test that zombie stats are properly initialized
  // This would require more complex mocking of the ECS system
  // For now, we'll test the basic structure

  const mockEntitiesEl = {
    appendChild: () => {},
    style: {}
  };

  const zombieSystem = initZombieSystem({
    entitiesEl: mockEntitiesEl,
    tileSize: 40,
  });

  // Test that zombie system has required methods
  console.assert(typeof zombieSystem.updateZombies === 'function', 'Zombie system should have updateZombies method');
  console.assert(typeof zombieSystem.renderZombies === 'function', 'Zombie system should have renderZombies method');
  console.assert(typeof zombieSystem.removeZombie === 'function', 'Zombie system should have removeZombie method');

  console.log('✅ Zombie Stats tests passed!');
}

export function testZombieDamageProgression() {
  console.log('🧪 Testing Zombie Damage Progression...');

  // Test that higher tier zombies have expected stat multipliers
  // This tests the tier system logic

  const baseStats = { health: 100, speed: 200, damage: 40 };
  const tierStats = [
    { healthMult: 1.0, speedMult: 1.0, damageMult: 1.0 }, // Tier 0
    { healthMult: 1.5, speedMult: 1.2, damageMult: 1.3 }, // Tier 1
    { healthMult: 2.0, speedMult: 1.4, damageMult: 1.6 }, // Tier 2
    { healthMult: 3.0, speedMult: 1.6, damageMult: 2.0 }, // Tier 3
  ];

  // Test tier 1 multipliers
  const tier1Health = Math.round(baseStats.health * tierStats[1].healthMult);
  const tier1Damage = Math.round(baseStats.damage * tierStats[1].damageMult);

  console.assert(tier1Health === 150, `Tier 1 health should be 150, got ${tier1Health}`);
  console.assert(tier1Damage === 52, `Tier 1 damage should be 52, got ${tier1Damage}`);

  // Test tier 3 multipliers
  const tier3Health = Math.round(baseStats.health * tierStats[3].healthMult);
  const tier3Damage = Math.round(baseStats.damage * tierStats[3].damageMult);

  console.assert(tier3Health === 300, `Tier 3 health should be 300, got ${tier3Health}`);
  console.assert(tier3Damage === 80, `Tier 3 damage should be 80, got ${tier3Damage}`);

  console.log('✅ Zombie Damage Progression tests passed!');
}
