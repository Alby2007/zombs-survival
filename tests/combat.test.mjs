// Combat Tests
import { initCombat } from '../modules/combat.js';

export function testCombatSystem() {
  console.log('🧪 Testing Combat System...');

  // Mock dependencies
  const mockPlayerWorldXRef = () => 100;
  const mockPlayerWorldYRef = () => 100;
  const mockTileSizeRef = () => 40;
  const mockGetMode = () => 'combat';

  const combat = initCombat({
    playerWorldXRef: mockPlayerWorldXRef,
    playerWorldYRef: mockPlayerWorldYRef,
    tileSizeRef: mockTileSizeRef,
    getMode: mockGetMode,
  });

  // Test weapon stats retrieval
  const pickaxeStats = combat.getWeaponStats('pickaxe', 1);
  console.assert(pickaxeStats !== null, 'Pickaxe tier 1 stats should exist');
  console.assert(pickaxeStats.damage === 25, `Expected damage 25, got ${pickaxeStats.damage}`);
  console.assert(pickaxeStats.pattern === 'sweep', `Expected pattern sweep, got ${pickaxeStats.pattern}`);

  const invalidStats = combat.getWeaponStats('invalid_weapon', 1);
  console.assert(invalidStats === null, 'Invalid weapon should return null');

  console.log('✅ Combat System tests passed!');
}

export function testCombatConstants() {
  console.log('🧪 Testing Combat Constants...');

  // Test that constants are properly defined and accessible
  // These would need to be exported from the combat module for testing
  // For now, we'll test through the public API

  const combat = initCombat({
    playerWorldXRef: () => 0,
    playerWorldYRef: () => 0,
    tileSizeRef: () => 40,
    getMode: () => 'combat',
  });

  // Test that weapon stats use consistent values
  const tier1Pickaxe = combat.getWeaponStats('pickaxe', 1);
  const tier2Pickaxe = combat.getWeaponStats('pickaxe', 2);
  const tier3Pickaxe = combat.getWeaponStats('pickaxe', 3);

  console.assert(tier2Pickaxe.damage > tier1Pickaxe.damage, 'Tier 2 should do more damage than tier 1');
  console.assert(tier3Pickaxe.damage > tier2Pickaxe.damage, 'Tier 3 should do more damage than tier 2');

  console.log('✅ Combat Constants tests passed!');
}
