// Visual arc indicator for weapons (shows attack range/arc)
// Temporary debug visualization for spear sweep mechanics

export function initWeaponArcIndicator(ctx = {}) {
  const {
    playerEl,
    gameMap,
    tileSizeRef = () => 40,
    getMode = () => 'combat',
    getFacingAngleDeg = () => -90,
    getCurrentWeapon = () => ({ type: 'pickaxe', tier: 1 }),
    getSwingState = () => ({ isSwinging: false, swingPhase: 'idle', swingProgress: 0, swingBaseDeg: -90 }),
  } = ctx;

  let arcCanvas = null;
  let arcCtx = null;

  // Tier colors for spear arc (T1-T8)
  const TIER_COLORS = [
    '#808080', // T1 - Gray
    '#C69C6D', // T2 - Bronze
    '#CCCCCC', // T3 - Silver
    '#FBB13B', // T4 - Gold
    '#64B9ED', // T5 - Blue
    '#BA363F', // T6 - Red
    '#41F384', // T7 - Green
    '#7741AA'  // T8 - Purple
  ];

  // Weapon arc configurations - only spear has arc indicator
  const WEAPON_ARCS = {
    spear: {
      range: 2.5, // tiles
      arcAngle: 90, // degrees (45° on each side)
      lineWidth: 2
    }
    // Other weapons don't have arc indicators
  };

  function ensureCanvas() {
    if (arcCanvas) return;
    if (!gameMap) return;

    arcCanvas = document.createElement('canvas');
    arcCanvas.id = 'weapon-arc-indicator';
    arcCanvas.style.position = 'absolute';
    arcCanvas.style.left = '0';
    arcCanvas.style.top = '0';
    arcCanvas.style.width = '100%';
    arcCanvas.style.height = '100%';
    arcCanvas.style.pointerEvents = 'none';
    arcCanvas.style.zIndex = '10'; // Above entities
    
    gameMap.appendChild(arcCanvas);
    arcCtx = arcCanvas.getContext('2d');
    
    updateCanvasSize();
  }
  
  function updateCanvasSize() {
    if (!arcCanvas || !gameMap) return;
    const rect = gameMap.getBoundingClientRect();
    // Set canvas resolution to match display size
    arcCanvas.width = rect.width;
    arcCanvas.height = rect.height;
  }

  function drawArc(centerX, centerY, radius, startAngle, endAngle, config) {
    if (!arcCtx) return;

    arcCtx.save();
    
    // Draw only the arc outline (no fill, no edge lines)
    arcCtx.beginPath();
    arcCtx.arc(centerX, centerY, radius, startAngle, endAngle);
    arcCtx.strokeStyle = config.lineColor;
    arcCtx.lineWidth = config.lineWidth;
    arcCtx.stroke();
    
    arcCtx.restore();
  }

  function update() {
    if (!arcCanvas || !arcCtx || !gameMap) return;
    if (getMode() !== 'combat') {
      hide();
      return;
    }

    const weapon = getCurrentWeapon();
    const arcConfig = WEAPON_ARCS[weapon.type];
    
    // Only show arc for weapons that have sweep mechanics
    if (!arcConfig || weapon.type === 'bow' || weapon.type === 'bomb') {
      hide();
      return;
    }

    // Update canvas size in case window was resized
    updateCanvasSize();
    
    // Clear canvas
    arcCtx.clearRect(0, 0, arcCanvas.width, arcCanvas.height);
    
    // Get tier-based color
    const tier = weapon.tier || 1;
    const tierIndex = Math.max(0, Math.min(TIER_COLORS.length - 1, tier - 1));
    const tierColor = TIER_COLORS[tierIndex];
    const lineColor = tierColor;
    const fillColor = tierColor + '30'; // Add 30 for ~19% opacity

    // Get player position (center of viewport)
    const viewW = gameMap.clientWidth;
    const viewH = gameMap.clientHeight;
    const centerX = viewW / 2;
    const centerY = viewH / 2;

    // Get facing angle - arc follows mouse
    const facingDeg = getFacingAngleDeg();
    const facingRad = facingDeg * Math.PI / 180;

    // Calculate arc parameters
    const tileSize = tileSizeRef();
    const radiusPx = arcConfig.range * tileSize;
    const arcAngleRad = arcConfig.arcAngle * Math.PI / 180;
    const halfArc = arcAngleRad / 2;

    // Arc angles (facing ± half arc)
    const startAngle = facingRad - halfArc;
    const endAngle = facingRad + halfArc;

    // Draw the arc with tier-based colors
    const config = {
      ...arcConfig,
      lineColor: lineColor,
      color: fillColor
    };
    drawArc(centerX, centerY, radiusPx, startAngle, endAngle, config);

    // Make canvas visible
    arcCanvas.style.display = 'block';
  }

  function hide() {
    if (arcCanvas) {
      arcCanvas.style.display = 'none';
    }
  }

  function destroy() {
    if (arcCanvas && arcCanvas.parentNode) {
      arcCanvas.parentNode.removeChild(arcCanvas);
    }
    arcCanvas = null;
    arcCtx = null;
  }

  // Initialize
  ensureCanvas();

  return {
    update,
    hide,
    destroy,
    ensureCanvas
  };
}
