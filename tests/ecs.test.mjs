// ECS Tests
import { ecsCreateEntity, ecsDestroyEntity, Has, PositionX, PositionY, TypeKind } from '../modules/ecs.js';

export function testECSBasics() {
  console.log('🧪 Testing ECS Basics...');

  // Test entity creation and ID reuse
  const eid1 = ecsCreateEntity();
  const eid2 = ecsCreateEntity();
  const eid3 = ecsCreateEntity();

  console.assert(eid1 === 1, `Expected eid1 to be 1, got ${eid1}`);
  console.assert(eid2 === 2, `Expected eid2 to be 2, got ${eid2}`);
  console.assert(eid3 === 3, `Expected eid3 to be 3, got ${eid3}`);

  // Test component assignment
  Has.Position.add(eid1);
  PositionX.set(eid1, 100);
  PositionY.set(eid1, 200);
  TypeKind.set(eid1, 'test');

  console.assert(Has.Position.has(eid1), 'Entity should have Position component');
  console.assert(PositionX.get(eid1) === 100, 'PositionX should be 100');
  console.assert(PositionY.get(eid1) === 200, 'PositionY should be 200');
  console.assert(TypeKind.get(eid1) === 'test', 'TypeKind should be test');

  // Test entity destruction and ID reuse
  ecsDestroyEntity(eid1);
  const eid4 = ecsCreateEntity();

  console.assert(eid4 === eid1, `Expected reused ID ${eid1}, got ${eid4}`);
  console.assert(!Has.Position.has(eid1), 'Destroyed entity should not have Position component');
  console.assert(PositionX.get(eid1) === undefined, 'Destroyed entity PositionX should be undefined');

  console.log('✅ ECS Basics tests passed!');
}

export function testECSComponentSets() {
  console.log('🧪 Testing ECS Component Sets...');

  const entities = [];
  for (let i = 0; i < 100; i++) {
    const eid = ecsCreateEntity();
    Has.Position.add(eid);
    Has.Sprite.add(eid);
    PositionX.set(eid, i * 10);
    PositionY.set(eid, i * 10);
    entities.push(eid);
  }

  // Test component set sizes
  console.assert(Has.Position.size === 100, `Expected 100 Position components, got ${Has.Position.size}`);
  console.assert(Has.Sprite.size === 100, `Expected 100 Sprite components, got ${Has.Sprite.size}`);

  // Clean up
  entities.forEach(eid => ecsDestroyEntity(eid));

  console.log('✅ ECS Component Sets tests passed!');
}
