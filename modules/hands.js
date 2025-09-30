// Hands/held sprite orbiting the player and following the mouse
// Usage: const H = initHands(ctx); H.setHandsAsset(url); call H.update(now) each frame
import { guard } from './logger.js';

export function initHands(ctx = {}) {
  const {
    playerEl,
    gameMap,
    tileSizeRef = () => 40,
    getMode = () => 'combat',
    getSwingState = () => ({ isSwinging: false, swingPhase: 'idle', swingProgress: 0, swingBaseDeg: -90 }),
  } = ctx;

  let layer = null; // container inside #player
  let sprite = null; // inner element with background image
  let mouseX = null, mouseY = null;

  // Orbit parameters (same across modes to avoid visual jumping on toggles)
  let orbitRadiusPx = 24;
  let angleOffsetDeg = 90; // rotate so art faces mouse

  function ensureLayer() {
    if (layer && sprite) return; 
    if (!playerEl) return;
    layer = document.createElement('div');
    layer.className = 'held-layer';
    layer.style.position = 'absolute';
    layer.style.left = '0';
    layer.style.top = '0';
    layer.style.width = '0';
    layer.style.height = '0';
    layer.style.pointerEvents = 'none';

    sprite = document.createElement('div');
    sprite.className = 'held-sprite';
    sprite.style.position = 'absolute';
    sprite.style.left = '0';
    sprite.style.top = '0';
    // Perfect example: ~183.5% of player width (64px) -> ~118px. Keep image aspect (133x62 ~ 2.15:1)
    sprite.style.width = '118px';
    sprite.style.height = '55px';
    sprite.style.backgroundRepeat = 'no-repeat';
    sprite.style.backgroundPosition = 'center center';
    sprite.style.backgroundSize = 'contain';
    sprite.style.transformOrigin = '50% 50%';

    layer.appendChild(sprite);
    // Insert below the base layer so hands render under the player body
    const baseLayer = playerEl.querySelector('.layer.base');
    if (baseLayer) playerEl.insertBefore(layer, baseLayer);
    else playerEl.appendChild(layer);

    // Mouse tracking on the map
    if (gameMap && !gameMap._handsMouse) {
      gameMap._handsMouse = true;
      gameMap.addEventListener('mousemove', (e) => {
        const r = gameMap.getBoundingClientRect();
        mouseX = e.clientX - r.left;
        mouseY = e.clientY - r.top;
      });
    }
  }

  function setHandsAsset(url) {
    ensureLayer();
    if (sprite) sprite.style.backgroundImage = url ? `url('${url}')` : '';
  }

  // Keep identical orbit radius; allow tiny per-mode nudges to compensate asset page alignment
  const BUILD_MODE_RADIAL_NUDGE_PX = 10;    // +outward along facing (tuned to match pickaxe)
  const BUILD_MODE_TANGENT_NUDGE_PX = 0;    // +to the right of facing (clockwise)

  function update(now) {
    if (!playerEl || !gameMap) return;
    ensureLayer();
    // Player element is 64x64; use its center
    const cx = 32;
    const cy = 32;

    // Default angle straight up if no mouse
    let angleRad = -Math.PI / 2;
    if (mouseX != null && mouseY != null) {
      // Compute mouse vector relative to viewport center (player render center)
      const viewW = gameMap.clientWidth;
      const viewH = gameMap.clientHeight;
      const pvx = Math.round(viewW / 2);
      const pvy = Math.round(viewH / 2);
      const dx = (mouseX - pvx);
      const dy = (mouseY - pvy);
      angleRad = Math.atan2(dy, dx);
    }

    const mode = getMode ? getMode() : 'combat';
    const extraR = (mode === 'build') ? BUILD_MODE_RADIAL_NUDGE_PX : 0;
    const extraT = (mode === 'build') ? BUILD_MODE_TANGENT_NUDGE_PX : 0;
    let radius = orbitRadiusPx + extraR;

    // Apply swing animation if swinging
    const swing = getSwingState();
    let finalAngleRad = angleRad;
    if (swing.isSwinging) {
      // easeInOutSine: smooth swing motion
      const t = 0.5 - 0.5 * Math.cos(swing.swingProgress * Math.PI);
      const MAX_ARC_DEG = 0.65 * 180; // ~117° arc
      const swingAngleDeg = (swing.swingPhase === 'forward') 
        ? (t * MAX_ARC_DEG) 
        : ((1 - t) * MAX_ARC_DEG);
      const orbitAngleDeg = swing.swingBaseDeg - swingAngleDeg; // sweep clockwise
      finalAngleRad = orbitAngleDeg * Math.PI / 180;
    }

    const ax = Math.cos(finalAngleRad);
    const ay = Math.sin(finalAngleRad);
    // Apply radial (along facing) and tangential (perpendicular) nudges
    const px = cx + ax * radius - ay * extraT;
    const py = cy + ay * radius + ax * extraT;

    const angleDeg = (finalAngleRad * 180 / Math.PI) + angleOffsetDeg;
    if (sprite) {
      // Translate to orbit point, then center the sprite on that point, then rotate
      sprite.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%) rotate(${angleDeg}deg)`;
    }
  }

  function snap() { guard(() => update(performance.now()), 'hands:snap'); }
  function setOrbitRadius(px) {
    if (Number.isFinite(px) && px > 0) orbitRadiusPx = Math.round(px);
  }

  function getFacingAngleDeg() {
    if (!gameMap || mouseX == null || mouseY == null) return -90;
    const viewW = gameMap.clientWidth;
    const viewH = gameMap.clientHeight;
    const pvx = Math.round(viewW / 2);
    const pvy = Math.round(viewH / 2);
    const dx = (mouseX - pvx);
    const dy = (mouseY - pvy);
    const angleRad = Math.atan2(dy, dx);
    return angleRad * 180 / Math.PI;
  }

  return { setHandsAsset, update, snap, setOrbitRadius, getFacingAngleDeg };
}
