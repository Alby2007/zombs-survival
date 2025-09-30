// Timebar and Time-of-Day helpers extracted from game.js
// Functions are stateless or carry minimal internal smoothing state and require explicit inputs.

// Internal smoothing state for world TOD
let _todAlpha = 0; // smoothed 0..1 darkness factor
let _todLastMs = 0;

// Pure cycle state calculator; callers pass current t0 and constants
export function getCycleState(nowMs, t0, CYCLE_MS = 120000, FADE_MS = 10000) {
  const anchor = (t0 === null || typeof t0 !== 'number') ? nowMs : t0;
  const elapsed = ((nowMs - anchor) % CYCLE_MS + CYCLE_MS) % CYCLE_MS;
  const s = elapsed / 1000;
  const sunriseEnd = FADE_MS; // 10s
  const dayEnd = 60_000;      // 60s mark
  const sunsetEnd = 70_000;   // 70s mark (10s after 60s)
  let phaseName = 'day';
  let nightAlpha = 0;
  if (elapsed < sunriseEnd) {
    // Sunrise: night -> day, eased
    const t = elapsed / FADE_MS; // 0..1
    const e = t <= 0 ? 0 : t >= 1 ? 1 : (t * t * (3 - 2 * t)); // smooth01
    nightAlpha = 1 - e;
    phaseName = 'sunrise';
  } else if (elapsed < dayEnd) {
    nightAlpha = 0;
    phaseName = 'day';
  } else if (elapsed < sunsetEnd) {
    // Sunset: day -> night, eased
    const t = (elapsed - dayEnd) / FADE_MS; // 0..1
    const e = t <= 0 ? 0 : t >= 1 ? 1 : (t * t * (3 - 2 * t)); // smooth01
    nightAlpha = e;
    phaseName = 'sunset';
  } else {
    nightAlpha = 1;
    phaseName = 'night';
  }
  return { elapsed, seconds: s, phaseName, nightAlpha };
}

// UI-only timebar update; no internal module state except passed anchor
export function updateTimebar(ui, nowMs, timebarT0, CYCLE_MS = 120000) {
  const { timebar, timebarFill, timebarCenter, timebarNight, timebarTintCenter } = ui;
  if (!timebar) return;
  const anchor = (timebarT0 === null || typeof timebarT0 !== 'number') ? nowMs : timebarT0;
  const progress = ((nowMs - anchor) % CYCLE_MS) / CYCLE_MS; // 0..1 over cycle
  // Animate the white center line across the bar
  if (timebarCenter) {
    const pct = (progress * 100);
    timebarCenter.style.left = `${pct.toFixed(3)}%`;
    timebarCenter.style.display = 'block';
  }
  // Keep the static half fills
  if (timebarFill) {
    timebarFill.style.backgroundPosition = '0 0';
    if (timebarFill.style.willChange) timebarFill.style.willChange = '';
  }
  // Hide any moon/stars overlay inside the timebar (requested)
  if (timebarNight) {
    if (timebarNight.style.display !== 'none') timebarNight.style.display = 'none';
    if (timebarNight.style.opacity !== '0') timebarNight.style.opacity = '0';
    // Clear any stars previously added
    if (timebarNight.firstChild) {
      try { timebarNight.innerHTML = ''; } catch {}
    }
    if (timebarNight.dataset && timebarNight.dataset.stars) delete timebarNight.dataset.stars;
  }
  if (timebarTintCenter) {
    timebarTintCenter.style.opacity = '0';
  }
}

// World overlay darkening; maintains its own smoothing for stability
export function updateWorldTOD(ui, nowMs, t0, opts = {}) {
  const { todOverlay, tilesEl, debugHud } = ui;
  const { CYCLE_MS = 120000, FADE_MS = 10000, showTodDebug = false } = opts;
  if (!todOverlay) return;
  const st = getCycleState(nowMs, t0, CYCLE_MS, FADE_MS);
  const maxOpacity = 0.85;
  const night = Math.max(0, Math.min(1, st.nightAlpha));
  const INCLUDE_TWILIGHT = true;
  const targetNight = INCLUDE_TWILIGHT ? night : (st.phaseName === 'night' ? 1 : 0);
  const tauMs = 180;
  const dt = Math.max(0, (_todLastMs ? (nowMs - _todLastMs) : 16));
  _todLastMs = nowMs;
  const alphaExp = 1 - Math.exp(-dt / Math.max(1, tauMs));
  _todAlpha = _todAlpha + alphaExp * (targetNight - _todAlpha);
  const alphaClamped = Math.max(0, Math.min(1, _todAlpha));
  const overlayAlpha = alphaClamped * maxOpacity;

  if (todOverlay.style.display !== 'block') todOverlay.style.display = 'block';
  if (todOverlay.style.left !== '0px' && todOverlay.style.left !== '0') todOverlay.style.left = '0';
  if (todOverlay.style.top !== '0px' && todOverlay.style.top !== '0') todOverlay.style.top = '0';
  if (todOverlay.style.right !== '0px' && todOverlay.style.right !== '0') todOverlay.style.right = '0';
  if (todOverlay.style.bottom !== '0px' && todOverlay.style.bottom !== '0') todOverlay.style.bottom = '0';
  if (todOverlay.style.pointerEvents !== 'none') todOverlay.style.pointerEvents = 'none';
  if (todOverlay.style.opacity !== '1') todOverlay.style.opacity = '1';
  if (!todOverlay.style.transition || !todOverlay.style.transition.includes('background-color')) {
    todOverlay.style.transition = 'background-color 0.18s linear';
  }
  const prevBg = todOverlay.style.backgroundColor;
  let prevA = null;
  if (prevBg && prevBg.startsWith('rgba')) {
    const m = prevBg.match(/rgba\(0,\s*0,\s*0,\s*([0-9]*\.?[0-9]+)\)/i);
    if (m) prevA = parseFloat(m[1]);
  }
  if (prevA === null || Math.abs(prevA - overlayAlpha) > 0.002) {
    todOverlay.style.backgroundColor = `rgba(0,0,0,${overlayAlpha.toFixed(3)})`;
  }
  if (tilesEl) {
    const brightness = (1.0 - 0.45 * alphaClamped);
    const saturate = (1.0 - 0.25 * alphaClamped);
    const nextFilter = `brightness(${brightness.toFixed(3)}) saturate(${saturate.toFixed(3)})`;
    if (tilesEl.style.filter !== nextFilter) {
      if (!tilesEl.style.transition || !tilesEl.style.transition.includes('filter')) {
        tilesEl.style.transition = 'filter 0.18s linear';
      }
      tilesEl.style.filter = nextFilter;
    }
  }
  if (debugHud) {
    if (showTodDebug) {
      const txt = `TOD phase=${st.phaseName}  t=${st.seconds.toFixed(1)}s  alpha=${overlayAlpha.toFixed(2)}`;
      if (debugHud.dataset.tod !== txt) {
        debugHud.textContent = txt;
        debugHud.dataset.tod = txt;
      }
    } else if (debugHud.dataset && debugHud.dataset.tod) {
      debugHud.textContent = '';
      delete debugHud.dataset.tod;
    }
  }
}
