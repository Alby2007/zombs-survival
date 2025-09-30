// Landing screen wiring for modular app
// Exposes initLanding({ onStart }) which hides the landing screen and calls onStart()

export function initLanding({ onStart } = {}) {
  const landingScreen = document.getElementById('landing-screen');
  const landingDialog = document.getElementById('landing-dialog');
  const inputPlayerName = document.getElementById('input-player-name');
  const inputSaveName = document.getElementById('input-save-name');
  const selectSave = document.getElementById('select-save');
  const btnStartPlay = document.getElementById('btn-start-play');

  function start() {
    try {
      if (landingScreen) landingScreen.style.display = 'none';
      if (document.body && document.body.classList) document.body.classList.remove('landing-active');
      if (landingDialog) landingDialog.setAttribute('aria-hidden', 'true');
    } catch {}
    if (typeof onStart === 'function') onStart({
      playerName: (inputPlayerName && inputPlayerName.value) || '',
      saveName: (inputSaveName && inputSaveName.value) || '',
      loadSave: (selectSave && selectSave.value) || '',
    });
  }

  if (btnStartPlay && !btnStartPlay._wired) {
    btnStartPlay._wired = true;
    btnStartPlay.addEventListener('click', (e) => {
      e.preventDefault();
      start();
    });
  }

  // Allow pressing Enter in either input to start
  const wireEnter = (el) => {
    if (!el || el._wiredEnter) return;
    el._wiredEnter = true;
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); start(); }
    });
  };
  wireEnter(inputPlayerName);
  wireEnter(inputSaveName);

  // Handle form submit (Play button is type=submit)
  if (landingDialog && !landingDialog._wiredSubmit) {
    landingDialog._wiredSubmit = true;
    landingDialog.addEventListener('submit', (e) => { e.preventDefault(); start(); });
  }

  // Focus player name initially for quick start
  try { if (inputPlayerName) inputPlayerName.focus(); } catch {}
}
