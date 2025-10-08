import { SpatialHash } from '../modules/performance.js';
import { assert, testSection } from './test-utils.mjs';

function makeEntity(eid, x, y, r = 10, kind = 'test') {
  return { eid, x, y, r, kind };
}

export function testSpatialHashInsertAndQuery() {
  testSection('SpatialHash insert & query', () => {
    const hash = new SpatialHash(50);
    hash.insert(makeEntity(1, 10, 10));
    hash.insert(makeEntity(2, 120, 120));

    const results = hash.query(0, 0, 60);
    assert(results.some((e) => e.eid === 1), 'Entity 1 should be found near origin');
    assert(!results.some((e) => e.eid === 2), 'Entity 2 should be outside query radius');
  });
}

export function testSpatialHashUpdateMovesBetweenCells() {
  testSection('SpatialHash update moves entities', () => {
    const hash = new SpatialHash(50);
    hash.insert(makeEntity(5, 25, 25));

    let results = hash.query(0, 0, 60);
    assert(results.length === 1 && results[0].eid === 5, 'Entity should start in original cell');

    hash.update(makeEntity(5, 200, 200));

    results = hash.query(0, 0, 60);
    assert(results.length === 0, 'Entity should no longer be in original cell');

    const farResults = hash.query(180, 180, 60);
    assert(farResults.some((e) => e.eid === 5), 'Entity should appear in new cell');
  });
}

export function testSpatialHashRemove() {
  testSection('SpatialHash remove clears entity', () => {
    const hash = new SpatialHash(50);
    hash.insert(makeEntity(7, 30, 30));
    assert(hash.query(0, 0, 60).length === 1, 'Entity should be present before removal');

    hash.remove(7);
    assert(hash.query(0, 0, 60).length === 0, 'Entity should be removed');
  });
}
