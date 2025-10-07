import { getCycleState } from '../modules/timebar.js';
import { assert, testSection } from './test-utils.mjs';

const EPS = 0.02;
const approx = (a, b, eps = EPS) => Math.abs(a - b) <= eps;

const t0 = 0;
const CYCLE_MS = 120000;
const FADE_MS = 10000;

const cases = [
  ['sunrise at t=0ms', 0, 'sunrise', (state) => approx(state.nightAlpha, 1)],
  ['sunrise mid at t=5000ms', 5000, 'sunrise', (state) => approx(state.nightAlpha, 0.5, 0.06)],
  ['day at t=15000ms', 15000, 'day', (state) => approx(state.nightAlpha, 0)],
  ['sunset mid at t=65000ms', 65000, 'sunset', (state) => state.nightAlpha > 0.45 && state.nightAlpha < 0.55],
  ['night at t=80000ms', 80000, 'night', (state) => approx(state.nightAlpha, 1)],
];

for (const [label, elapsed, expectedPhase, validator] of cases) {
  testSection(label, () => {
    const state = getCycleState(elapsed, t0, CYCLE_MS, FADE_MS);
    assert(state.phaseName === expectedPhase, `expected ${expectedPhase}, got ${state.phaseName}`);
    assert(validator(state), `unexpected nightAlpha ${state.nightAlpha}`);
  });
}
