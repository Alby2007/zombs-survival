// Hands/held sprite orbiting the player and following the mouse
// Usage: const H = initHands(ctx); H.setHandsAsset(url); call H.update(now) each frame
import { guard } from './logger-enhanced.js';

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
  let handsSprite = null; // separate hands layer for bow/bomb
  let mouseX = null, mouseY = null;
  let currentWeaponType = 'pickaxe'; // Track current weapon type for sizing
  
  // Bow animation state
  let bowChargeStartTime = 0;
  let bowIsCharging = false;
  let bowIsFiring = false;
  let bowFiringStartTime = 0;
  let bowLastFireTime = 0; // Track last fire time for cooldown
  const BOW_CHARGE_TIME_MS = 500;
  const BOW_RELEASE_TIME_MS = 250;
  const BOW_PULL_DISTANCE_PX = 10;
  const BOW_FIRE_COOLDOWN_MS = 200; // 0.2 second cooldown between shots

  // Orbit parameters (same across modes to avoid visual jumping on toggles)
  let orbitRadiusPx = 24;
  let angleOffsetDeg = 90; // rotate so art faces mouse
  
  // Weapon-specific orbit radius adjustments
  const WEAPON_ORBIT_RADIUS = {
    pickaxe: 24,
    spear: 24,
    bow: 32,      // Bow further from center (slightly reduced)
    bomb: 24,
    default: 24
  };
  
  // Weapon-specific sizes (width x height in px)
  const WEAPON_SIZES = {
    pickaxe: { width: 118, height: 55 },  // Original perfect size
    spear: { width: 160, height: 75 },    // Longer weapon
    bow: { width: 140, height: 70 },      // Medium size
    bomb: { width: 100, height: 100 },    // Square-ish
    default: { width: 118, height: 55 }   // Fallback
  };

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
    layer.style.zIndex = '-1'; // Ensure held layer renders behind player base

    sprite = document.createElement('div');
    sprite.className = 'held-sprite';
    sprite.style.position = 'absolute';
    sprite.style.left = '0';
    sprite.style.top = '0';
    // Size will be set dynamically based on weapon type
    sprite.style.width = '118px';
    sprite.style.height = '55px';
    sprite.style.backgroundRepeat = 'no-repeat';
    sprite.style.backgroundPosition = 'center center';
    sprite.style.backgroundSize = 'contain';
    sprite.style.transformOrigin = '50% 50%';
    
    // Create hands sprite for bow/bomb (initially hidden)
    handsSprite = document.createElement('div');
    handsSprite.className = 'held-hands-sprite';
    handsSprite.style.position = 'absolute';
    handsSprite.style.left = '0';
    handsSprite.style.top = '0';
    handsSprite.style.width = '118px';
    handsSprite.style.height = '55px';
    handsSprite.style.backgroundRepeat = 'no-repeat';
    handsSprite.style.backgroundPosition = 'center center';
    handsSprite.style.backgroundSize = 'contain';
    handsSprite.style.transformOrigin = '50% 50%';
    handsSprite.style.pointerEvents = 'none';
    handsSprite.style.zIndex = '2'; // Hands on top of bow
    handsSprite.style.display = 'none';

    sprite.style.zIndex = '1'; // Bow body below hands

    layer.appendChild(sprite);
    layer.appendChild(handsSprite);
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
    if (sprite) {
      sprite.style.backgroundImage = url ? `url('${url}')` : '';
      
      // Reset bow state when changing weapons
      bowIsCharging = false;
      bowIsFiring = false;
      
      // Detect weapon type from URL and apply appropriate size
      if (url) {
        let weaponType = 'default';
        if (url.includes('pickaxe')) weaponType = 'pickaxe';
        else if (url.includes('spear')) weaponType = 'spear';
        else if (url.includes('bow')) weaponType = 'bow';
        else if (url.includes('bomb')) weaponType = 'bomb';
        
        currentWeaponType = weaponType;
        const size = WEAPON_SIZES[weaponType] || WEAPON_SIZES.default;
        sprite.style.width = `${size.width}px`;
        sprite.style.height = `${size.height}px`;
        
        // For bow/bomb, load separate hands sprite
        if ((weaponType === 'bow' || weaponType === 'bomb') && handsSprite) {
          let handsUrl;
          if (weaponType === 'bow') {
            // Extract tier from URL (e.g., player-bow-t3.svg -> t3)
            const tierMatch = url.match(/-(t\d+)\./);
            const tier = tierMatch ? tierMatch[1] : 't1';
            handsUrl = url.replace(`-${tier}.svg`, `-${tier}-hands.svg`);
          } else if (weaponType === 'bomb') {
            // Bomb uses single hands sprite for all tiers
            handsUrl = './assets/player/player-bomb-hands.svg';
          }
          handsSprite.style.backgroundImage = `url('${handsUrl}')`;
          handsSprite.style.width = `${size.width}px`;
          handsSprite.style.height = `${size.height}px`;
          handsSprite.style.display = 'block';
        } else if (handsSprite) {
          handsSprite.style.display = 'none';
          handsSprite.style.backgroundImage = '';
        }
      }
    }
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
    
    // Use weapon-specific orbit radius
    const baseRadius = WEAPON_ORBIT_RADIUS[currentWeaponType] || WEAPON_ORBIT_RADIUS.default;
    let radius = baseRadius + extraR;

    // Apply swing animation if swinging (but not for bomb - bomb just rotates)
    const swing = getSwingState();
    let finalAngleRad = angleRad;
    
    if (swing.isSwinging && currentWeaponType !== 'bomb') {
      // All weapons except bomb follow swing arc
      // easeInOutSine: smooth swing motion
      const t = 0.5 - 0.5 * Math.cos(swing.swingProgress * Math.PI);
      const MAX_ARC_DEG = 0.65 * 180; // ~117° arc
      const swingAngleDeg = (swing.swingPhase === 'forward') 
        ? (t * MAX_ARC_DEG) 
        : ((1 - t) * MAX_ARC_DEG);
      // Use current mouse angle (allows tracking while swinging)
      const currentMouseAngleDeg = angleRad * 180 / Math.PI;
      const swingOffsetRad = -swingAngleDeg * Math.PI / 180;
      finalAngleRad = angleRad + swingOffsetRad;
    }

    const ax = Math.cos(finalAngleRad);
    const ay = Math.sin(finalAngleRad);
    const px = cx + ax * radius - ay * extraT;
    const py = cy + ay * radius + ax * extraT;

    const angleDeg = (finalAngleRad * 180 / Math.PI) + angleOffsetDeg;
    
    // Handle bow animation - pull directly backward along facing direction
    let handsOffsetX = 0;
    let handsOffsetY = 0;
    if (currentWeaponType === 'bow') {
      let pullDistance = 0;
      
      if (bowIsCharging) {
        const chargeElapsed = now - bowChargeStartTime;
        const chargePercent = Math.min(chargeElapsed / BOW_CHARGE_TIME_MS, 1.0);
        pullDistance = BOW_PULL_DISTANCE_PX * chargePercent;
      } else if (bowIsFiring) {
        const firingElapsed = now - bowFiringStartTime;
        const releasePercent = Math.min(firingElapsed / BOW_RELEASE_TIME_MS, 1.0);
        pullDistance = BOW_PULL_DISTANCE_PX - (BOW_PULL_DISTANCE_PX * releasePercent);
        
        // End firing animation when complete
        if (releasePercent >= 1.0) {
          bowIsFiring = false;
          pullDistance = 0;
        }
      }
      
      // Calculate backward offset along facing direction
      // Pull backward = opposite direction of facing
      handsOffsetX = -Math.cos(finalAngleRad) * pullDistance;
      handsOffsetY = -Math.sin(finalAngleRad) * pullDistance;
    }
    
    if (sprite) {
      // Translate to orbit point, then center the sprite on that point, then rotate
      sprite.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%) rotate(${angleDeg}deg)`;
    }
    
    if (handsSprite) {
      if (currentWeaponType === 'bow') {
        // Hands sprite pulls directly backward along facing direction
        handsSprite.style.transform = `translate(${px + handsOffsetX}px, ${py + handsOffsetY}px) translate(-50%, -50%) rotate(${angleDeg}deg)`;
      } else if (currentWeaponType === 'bomb') {
        // Bomb hands follow weapon (no pull animation like bow)
        handsSprite.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%) rotate(${angleDeg}deg)`;
      } else {
        // Hide hands sprite for non-bow/bomb weapons
        handsSprite.style.transform = 'translate(-9999px, -9999px)';
      }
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
  
  // Bow-specific control functions
  function startBowCharge() {
    if (currentWeaponType !== 'bow') return;
    
    // Check cooldown - prevent charging if still on cooldown
    const now = performance.now();
    if (now - bowLastFireTime < BOW_FIRE_COOLDOWN_MS) {
      return; // Still on cooldown, can't charge yet
    }
    
    bowIsCharging = true;
    bowIsFiring = false;
    bowChargeStartTime = now;
  }
  
  function releaseBowArrow() {
    if (currentWeaponType !== 'bow' || !bowIsCharging) return;
    
    // Check if fully charged (optional - can fire at any charge level)
    const now = performance.now();
    const chargeElapsed = now - bowChargeStartTime;
    const chargePercent = Math.min(chargeElapsed / BOW_CHARGE_TIME_MS, 1.0);
    
    bowIsCharging = false;
    bowIsFiring = true;
    bowFiringStartTime = now;
    bowLastFireTime = now; // Record fire time for cooldown
    
    return {
      charged: true,
      chargePercent: chargePercent,
      facingDeg: getFacingAngleDeg()
    };
  }
  
  function cancelBowCharge() {
    bowIsCharging = false;
    bowIsFiring = false;
  }
  
  function isBowCharging() {
    return bowIsCharging;
  }
  
  function getBowChargePercent() {
    if (!bowIsCharging) return 0;
    const chargeElapsed = performance.now() - bowChargeStartTime;
    return Math.min(chargeElapsed / BOW_CHARGE_TIME_MS, 1.0);
  }

  return { 
    setHandsAsset, 
    update, 
    snap, 
    setOrbitRadius, 
    getFacingAngleDeg,
    getElement: () => layer, // Return the hands layer element for death/respawn
    // Bow-specific controls
    startBowCharge,
    releaseBowArrow,
    cancelBowCharge,
    isBowCharging,
    getBowChargePercent
  };
}
