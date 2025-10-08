// Combat Tests
import { initCombat } from '../modules/combat.js';
import { assert, testSection } from './test-utils.mjs';

export function testCombatSystem() {
  testSection('Combat System', () => {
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

    const pickaxeStats = combat.getWeaponStats('pickaxe', 1);
    assert(pickaxeStats !== null, 'Pickaxe tier 1 stats should exist');
    assert(pickaxeStats.damage === 25, `Expected damage 25, got ${pickaxeStats.damage}`);
    assert(pickaxeStats.pattern === 'sweep', `Expected pattern sweep, got ${pickaxeStats.pattern}`);

    const invalidStats = combat.getWeaponStats('invalid_weapon', 1);
    assert(invalidStats === null, 'Invalid weapon should return null');
  });
}

export function testCombatConstants() {
  testSection('Combat Constants', () => {
    const combat = initCombat({
      playerWorldXRef: () => 0,
      playerWorldYRef: () => 0,
      tileSizeRef: () => 40,
      getMode: () => 'combat',
    });

    const tier1Pickaxe = combat.getWeaponStats('pickaxe', 1);
    const tier2Pickaxe = combat.getWeaponStats('pickaxe', 2);
    const tier3Pickaxe = combat.getWeaponStats('pickaxe', 3);

    assert(tier2Pickaxe.damage > tier1Pickaxe.damage, 'Tier 2 should do more damage than tier 1');
    assert(tier3Pickaxe.damage > tier2Pickaxe.damage, 'Tier 3 should do more damage than tier 2');
  });
}
