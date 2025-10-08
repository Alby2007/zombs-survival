// Resource panel UI helpers
// Stateless: callers pass the UI elements and current resource state

export function updateResourceUI(ui, state, waveLevel = 0) {
  if (!ui) return;
  const { valWood, valStone, valGold, valTokens, valWave } = ui;
  const fmt = (n) => (Math.max(0, Math.floor(n || 0))).toLocaleString('en-US');
  if (valWood) valWood.textContent = fmt(state && state.wood);
  if (valStone) valStone.textContent = fmt(state && state.stone);
  if (valGold) valGold.textContent = fmt(state && state.gold);
  if (valTokens) valTokens.textContent = fmt(state && state.tokens);
  if (valWave) valWave.textContent = String(Math.max(0, Math.floor(waveLevel || 0)));
}
