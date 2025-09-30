// Resource panel UI helpers
// Stateless: callers pass the UI elements and current resource state

export function updateResourceUI(ui, state, waveLevel = 0) {
  if (!ui) return;
  const { valWood, valStone, valGold, valTokens, valWave } = ui;
  const fmt = (n) => (Math.max(0, Math.floor(n || 0))).toLocaleString('en-US');
  try { if (valWood) valWood.textContent = fmt(state.wood); } catch {}
  try { if (valStone) valStone.textContent = fmt(state.stone); } catch {}
  try { if (valGold) valGold.textContent = fmt(state.gold); } catch {}
  try { if (valTokens) valTokens.textContent = fmt(state.tokens); } catch {}
  try { if (valWave) valWave.textContent = String(Math.max(0, Math.floor(waveLevel || 0))); } catch {}
}
