import { getGridSizeForType } from '../modules/grid-sizes.js';

function test(label, fn) {
  try { fn(); console.log(`ok - ${label}`); }
  catch (e) { console.error(`FAIL - ${label}`); console.error(e); process.exit(1); }
}

const twoByTwo = ['arrow','cannon','melee','bomb','mage','goldmine','harvester','stash'];

// 2x2 kinds
for (const kind of twoByTwo) {
  test(`${kind} is 2x2`, () => {
    const sz = getGridSizeForType(kind);
    console.assert(sz && sz.width === 2 && sz.height === 2, `expected 2x2, got ${JSON.stringify(sz)}`);
  });
}

// 1x1 kinds
for (const kind of ['wall','door','slowtrap','crafting','unknown-kind']) {
  test(`${kind} is 1x1`, () => {
    const sz = getGridSizeForType(kind);
    console.assert(sz && sz.width === 1 && sz.height === 1, `expected 1x1, got ${JSON.stringify(sz)}`);
  });
}

// Nature sizes
for (const [kind, expected] of Object.entries({ tree: {w:4,h:4}, stone: {w:3,h:3} })) {
  test(`${kind} has custom size`, () => {
    const sz = getGridSizeForType(kind);
    console.assert(sz && sz.width === expected.w && sz.height === expected.h, `expected ${expected.w}x${expected.h}, got ${JSON.stringify(sz)}`);
  });
}

console.log('All grid size tests passed.');
