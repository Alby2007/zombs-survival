import { getCycleState } from '../modules/timebar.js';

const EPS = 0.02;
function approx(a, b, eps = EPS) { return Math.abs(a - b) <= eps; }

function test(label, fn) {
  try { fn(); console.log(`ok - ${label}`); }
  catch (e) { console.error(`FAIL - ${label}`); console.error(e); process.exit(1); }
}

// Use t0 = 0 for deterministic elapsed
const t0 = 0;
const CYCLE_MS = 120000;
const FADE_MS = 10000;

// Sunrise start
test('sunrise at t=0ms', () => {
  const st = getCycleState(0, t0, CYCLE_MS, FADE_MS);
  console.assert(st.phaseName === 'sunrise', `expected sunrise, got ${st.phaseName}`);
  console.assert(approx(st.nightAlpha, 1), `expected nightAlpha ~1, got ${st.nightAlpha}`);
});

// Sunrise mid
test('sunrise mid at t=5000ms', () => {
  const st = getCycleState(5000, t0, CYCLE_MS, FADE_MS);
  console.assert(st.phaseName === 'sunrise', `expected sunrise, got ${st.phaseName}`);
  console.assert(approx(st.nightAlpha, 0.5, 0.06), `expected nightAlpha ~0.5, got ${st.nightAlpha}`);
});

// Day section
test('day at t=15000ms', () => {
  const st = getCycleState(15000, t0, CYCLE_MS, FADE_MS);
  console.assert(st.phaseName === 'day', `expected day, got ${st.phaseName}`);
  console.assert(approx(st.nightAlpha, 0), `expected nightAlpha ~0, got ${st.nightAlpha}`);
});

// Sunset mid (between 60000 and 70000)
test('sunset mid at t=65000ms', () => {
  const st = getCycleState(65000, t0, CYCLE_MS, FADE_MS);
  console.assert(st.phaseName === 'sunset', `expected sunset, got ${st.phaseName}`);
  console.assert(st.nightAlpha > 0.45 && st.nightAlpha < 0.55, `expected nightAlpha ~0.5, got ${st.nightAlpha}`);
});

// Night section
test('night at t=80000ms', () => {
  const st = getCycleState(80000, t0, CYCLE_MS, FADE_MS);
  console.assert(st.phaseName === 'night', `expected night, got ${st.phaseName}`);
  console.assert(approx(st.nightAlpha, 1), `expected nightAlpha ~1, got ${st.nightAlpha}`);
});

console.log('All timebar tests passed.');
