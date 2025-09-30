document.addEventListener('DOMContentLoaded', () => {
    console.log('[Zombs] game.js version v34 loaded');
    const GRASS_SRC = 'assets/map/map-grass.png?v=2';
    const GRASS_OOB_SRC = 'assets/map/map-grass-oob/map-grass-oob.png?v=1';
    const player = document.getElementById('player');
    const gameMap = document.querySelector('.game-map');
    const tilesEl = document.getElementById('tiles');
    // Dynamic entities layer (trees, stones)
    let entitiesEl = null;
    // Time-of-day fullscreen overlay
    const todOverlay = document.getElementById('tod-overlay');
    const TOD_ENABLED = true; // enable day/night overlay by default
    // --- Advanced Debug Flags ---
    let DEBUG_SHOW_OOB_TILES = false;   // render OOB tiles as magenta blocks (off by default)
    let DEBUG_SHOW_BOUNDS = true;      // show world bounds rectangle
    const debugBounds = document.getElementById('debug-bounds');
    const crosshair = document.getElementById('crosshair-bounds');
    const boundH = document.getElementById('bound-h');
    const boundV = document.getElementById('bound-v');
    const oobMask = document.getElementById('oob-mask');
    const oobTop = document.getElementById('oob-top');
    const oobRight = document.getElementById('oob-right');
    const oobBottom = document.getElementById('oob-bottom');
    const oobLeft = document.getElementById('oob-left');
    const debugHud = document.getElementById('debug-hud');
    // (Removed) TOD/timebar debug variables
    // Minimap elements
    const minimap = document.getElementById('minimap');
    const minimapDot = document.getElementById('minimap-dot');
    // Time bar elements
    const timebar = document.getElementById('timebar');
    const timebarFill = document.getElementById('timebar-fill');
    const timebarCenter = document.getElementById('timebar-center');
    const timebarBg = document.getElementById('timebar-bg');
    const timebarNight = document.getElementById('timebar-night');
    const timebarMoon = document.getElementById('timebar-moon');
    // Landing / Save UI elements
    const landingScreen = document.getElementById('landing-screen');
    const landingDialog = document.getElementById('landing-dialog');
    const inputPlayerName = document.getElementById('input-player-name');
    const inputSaveName = document.getElementById('input-save-name');
    const selectSave = document.getElementById('select-save');
    const btnStartPlay = document.getElementById('btn-start-play');
    const btnSaveGame = document.getElementById('btn-save-game');
    // Admin console elements
    const adminConsole = document.getElementById('admin-console');
    const btnPauseTime = document.getElementById('btn-pause-time');
    const btnGive999 = document.getElementById('btn-give-999');
    const btnPlaceTree = document.getElementById('btn-place-tree');
    const btnPlaceStone = document.getElementById('btn-place-stone');
    const btnExportNature = document.getElementById('btn-export-nature');
    const btnDelete = document.getElementById('btn-delete');
    // Health bar elements
    const healthbar = document.getElementById('healthbar');
    const healthbarFill = document.getElementById('healthbar-fill');
    const healthbarLabel = document.getElementById('healthbar-label');
    const healthbarBg = document.getElementById('healthbar-bg');
    // Resource panel elements
    const resourcePanel = document.getElementById('resource-panel');
    const valWood = document.getElementById('val-wood');
    const valStone = document.getElementById('val-stone');
    const valGold = document.getElementById('val-gold');
    const valTokens = document.getElementById('val-tokens');
    const valWave = document.getElementById('val-wave');
    const valDays = document.getElementById('val-days');
    // Intrinsic size of timebar texture (set after preload)
    let timebarTexW = 0, timebarTexH = 0;
    let timebarTexImg = null; // the loaded image element
    let timebarSeamOffsetPx = null; // computed seam alignment offset
    let timebarSeamLeftIsPurple = true; // orientation: color left of seam
    let timebarRepeatW = 0; // pixel width of one repeat in CSS pixels
    // Offscreen sampling buffer to classify center color quickly
    let timebarSampleCanvas = null;
    let timebarSampleCtx = null;
    let timebarSampleW = 0;
    let timebarSampleH = 0;
    let timebarOverlayArmed = false; // becomes true after calibration + sample prepared
    let timebarOverlayArmedAt = 0; // timestamp when armed
    const TIMEBAR_SEAM_GUARD_PX = 8; // require center to be this many px away from seam before showing overlay
    const TIMEBAR_OVERLAY_GRACE_MS = 500; // delay after arming to avoid startup flash
    // Number of color segments in one texture repeat of ui-time-bar.png
    // Based on the asset, a single image repeat contains: purple, gold, purple, gold => 4 segments
    const TIMEBAR_SEGMENTS_PER_REPEAT = 4;
    // Visible segments constraints for timebar texture
    const TIMEBAR_VISIBLE_SEGMENTS_TARGET = 2; // default look
    const TIMEBAR_VISIBLE_SEGMENTS_MIN = 1;
    const TIMEBAR_VISIBLE_SEGMENTS_MAX = 3;
    // Force a deterministic half-repeat flip to ensure purple-left/gold-right at start
    const TIMEBAR_FORCE_PURPLE_LEFT = false;
    // Deterministic per-asset segment phase to fix start orientation; 0 keeps calibrated seam centered
    const TIMEBAR_ORIENT_SEG_SHIFT = 0;
    // Force orientation so that at t=0 purple is on the left and gold on the right
    const TIMEBAR_FLIP_ORIENTATION = true;
    // No fallback shift; we hide until calibration completes
    const TIMEBAR_FALLBACK_SEG_SHIFT = 0;
    let timebarTintCenter = null; // color enforcer for center band
    let timebarSeamIndexInRepeat = null; // calibrated seam index within one repeat (0..repeatW)
    let timebarStarsContainer = null; // holds star elements for easy re-layout
    let timebarClip = null; // clips stars/moon to current purple span within center band
    // Effective repeats-per-cycle computed from layout to satisfy timing
    let timebarRepeatsPerCycle = 3; // default; overridden in layout
    // Center seam pixel-phase calibration (applied once per layout)
    let timebarCenterPhasePx = 0;
    let timebarCenterAligned = false;
    // Ready flag: becomes true after seam calibration so we can render without inversion
    let timebarReady = false;
    let lastNightLeftPx = -1;
    let lastNightWidthPx = -1;
    // Stability filter for overlay visibility
    let timebarNightStableFrames = 0;
    let timebarNightCurrentlyShown = false;
    let timebarClipActive = false; // becomes true once seam enters at right edge; remains until purple leaves
    const SEAM_ENTER_WINDOW_PX = 2; // how close seam must be to band right edge to start showing
    // Gate: don't allow overlay until we have observed GOLD at center for a few frames after arming
    let timebarOverlayEnabled = false; 
    let timebarGoldStableFrames = 0;
    const GOLD_ENABLE_FRAMES = 10; // ~150ms at 60fps
    // Persistent phase delta to enforce purple-left/gold-right at start
    let timebarPhaseDeltaPx = 0;
    let timebarPhaseCalibrated = false;
    let lastRepeatWForPhase = 0;
    // Seam alignment: where the purple/gold split sits within one texture repeat
    const TIMEBAR_SEAM_PCT = 0.50; // center fallback
    const TIMEBAR_SEAM_NUDGE_PX = 0; // no nudge so seam sits exactly under center line
    const inventory = document.getElementById('inventory');
    const buildMenu = document.getElementById('build-menu');
    const modeToggle = document.getElementById('mode-toggle');
    // Session state
    let gameStarted = false;
    let currentSaveName = '';
    let currentPlayerName = '';
    let _autosaveTimer = null;
    // Mode: 'combat' => inventory hotkeys, 'build' => build menu hotkeys
    let mode = 'combat';
    let selectedBuildIndex = 0; // bound subset [0..8] mapping to first 9 build slots
    // Wall overlay elements (inner translucent border)
    const wallOverlay = document.getElementById('wall-overlay');
    const wallTop = document.getElementById('wall-top');
    const wallRight = document.getElementById('wall-right');
    const wallBottom = document.getElementById('wall-bottom');
    const wallLeft = document.getElementById('wall-left');
    // Handheld item assets
    const HELD_ICON_SRC = "assets/ui/handheld inventory/icons/inventory-pickaxe-t1.svg";
    const HELD_HANDS_SRC = "assets/ui/handheld inventory/hands/player-pickaxe-t1-2.svg";
    const HELD_CONFIG_SRC = "assets/ui/handheld inventory/held-config.json"; // optional saved config
    // Build-mode specific hands (same size/position and mouse-follow as normal hands)
    const BUILD_MODE_HANDS_SRC = 'EXAMPLE%20CODE/build-hands.svg';
    // Per-mode held offsets (pixels). With matching page sizes, no special offset is needed in build mode.
    const HELD_OFFSET_COMBAT_X_PX = 0;
    const HELD_OFFSET_COMBAT_Y_PX = 0;
    const HELD_OFFSET_BUILD_X_PX = 0;
    const HELD_OFFSET_BUILD_Y_PX = 0;
    // Per-mode pivot (percent of sprite) used as rotation center
    const COMBAT_PIVOT_X_PCT = 50, COMBAT_PIVOT_Y_PCT = 50;
    const BUILD_PIVOT_X_PCT = 50, BUILD_PIVOT_Y_PCT = 50; // centered for hands art

    // --- Build: Gold Stash placement ---
    const BUILD_STASH_ASSET = 'assets/ui/inventory/entities-gold-stash.svg';
    const BUILD_STASH_BASE_ASSET = 'assets/entity/gold-stash/gold-stash-useme.svg'; // preferred build art
    // The example SVG has internal padding; over-zoom and allow slight offsets so content fills 2x2 visually.
    // Tune these to match the mockup look precisely (example code often applied an extra ~6â€“10%).
    const STASH_BASE_ASSET_CROP_SCALE_X = 1.0; // no extra crop/scale
    const STASH_BASE_ASSET_CROP_SCALE_Y = 1.0; // no extra crop/scale
    const STASH_BASE_ASSET_OFFSET_X_PCT = 0;    // centered
    const STASH_BASE_ASSET_OFFSET_Y_PCT = 0;    // centered
    // Backwards compatibility (uniform scale, if referenced elsewhere)
    const STASH_BASE_ASSET_CROP_SCALE = Math.max(STASH_BASE_ASSET_CROP_SCALE_X, STASH_BASE_ASSET_CROP_SCALE_Y);
    const BUILD_STASH_FALLBACK_ASSET = BUILD_STASH_ASSET; // fallback to inventory icon
    const STASH_TILES_W = 2;
    const STASH_TILES_H = 2;
    const STASH_SPRITE_SCALE = 1.0; // natural proportions, no over-zoom
    let stashPlaced = false; // only one stash allowed
    // Gold Mine assets (base + rotating head)
    const BUILD_GOLDMINE_BASE_ASSET = 'EXAMPLE%20CODE/gold%20stash/gold-mine-t1-base.svg';
    const BUILD_GOLDMINE_HEAD_ASSET = 'EXAMPLE%20CODE/gold%20stash/gold-mine-t1-head.svg';
    // Mage Tower assets (base + head)
    const BUILD_MAGETOWER_BASE_ASSET = 'EXAMPLE%20CODE/mage%20tower/mage-tower-t1-base.svg';
    const BUILD_MAGETOWER_HEAD_ASSET = 'EXAMPLE%20CODE/mage%20tower/mage-tower-t1-head.svg';
    // Bomb Tower assets (base + head)
    const BUILD_BOMBTOWER_BASE_ASSET = 'EXAMPLE%20CODE/bomb%20tower/bomb-tower-t1-base.svg';
    const BUILD_BOMBTOWER_HEAD_ASSET = 'EXAMPLE%20CODE/bomb%20tower/bomb-tower-t1-head.svg';
    // Melee Tower assets (base + head)
    const BUILD_MELEETOWER_BASE_ASSET = 'EXAMPLE%20CODE/melee%20tower/melee-tower-t1-base.svg';
    const BUILD_MELEETOWER_HEAD_ASSET = 'EXAMPLE%20CODE/melee%20tower/melee-tower-t1-head.svg';
    // Melee Tower middle section asset
    const BUILD_MELEETOWER_MIDDLE_ASSET = 'EXAMPLE%20CODE/melee%20tower/melee-tower-t1-middle.svg';
    // Arrow Tower assets (base + head + projectile)
    const BUILD_ARROWTOWER_BASE_ASSET = 'EXAMPLE%20CODE/arrow%20tower/arrow-tower-t1-base.svg';
    const BUILD_ARROWTOWER_HEAD_ASSET = 'EXAMPLE%20CODE/arrow%20tower/arrow-tower-t1-head.svg';
    const BUILD_ARROWTOWER_PROJECTILE_ASSET = 'EXAMPLE%20CODE/arrow%20tower/arrow-tower-projectile.svg';
    // Cannon Tower assets (base + head)
    const BUILD_CANNONTOWER_BASE_ASSET = 'EXAMPLE%20CODE/cannon/cannon-tower-t1-base.svg';
    const BUILD_CANNONTOWER_HEAD_ASSET = 'EXAMPLE%20CODE/cannon/cannon-tower-t1-head.svg';
    // --- Build: Wall placement (1x1, costs 2 wood) ---
    const BUILD_WALL_ASSET = 'assets/ui/inventory/entities-wall.svg';
    // New wall art: prefer 'use me' file and fallback to legacy base art
    const BUILD_WALL_BASE_ASSET_PRIMARY = 'EXAMPLE%20CODE/use%20me/entities-wall.svg';
    const BUILD_WALL_BASE_ASSET_FALLBACK = 'assets/entity/wall/wall-t1-base.svg?v=wall1';
    const BUILD_WALL_FALLBACK_ASSET = BUILD_WALL_ASSET;
    const WALL_TILES_W = 1;
    const WALL_TILES_H = 1;
    const WALL_WOOD_COST = 2;
    // Gold Mine placement cost
    const GOLDMINE_WOOD_COST = 5;
    const GOLDMINE_STONE_COST = 5;
    // Mage Tower placement cost
    const MAGE_WOOD_COST = 15;
    const MAGE_STONE_COST = 15;
    // Wall art: no additional scaling (use full tile fill)
    const WALL_BASE_ASSET_SCALE = 1.65; // slightly reduced over-zoom for a bit smaller visual
    // Uniform over-zoom for 2x2 builds (arrow/cannon/melee/bomb/mage/goldmine/harvester/stash)
    const BUILD_2X2_ASSET_SCALE = 1.65;
    // --- Generic build base assets (prefer EXAMPLE CODE/use me when available) ---
    const BUILD_BASE_ASSETS = {
        door: { primary: 'EXAMPLE%20CODE/use%20me/entities-door.svg', fallback: 'assets/ui/inventory/entities-door.svg' },
        slowtrap: { primary: 'EXAMPLE%20CODE/use%20me/entities-slow-trap.svg', fallback: 'assets/ui/inventory/entities-slow-trap.svg' },
        arrow: { primary: 'EXAMPLE%20CODE/use%20me/entities-arrow-tower.svg', fallback: 'assets/ui/inventory/entities-arrow-tower.svg' },
        cannon: { primary: 'EXAMPLE%20CODE/use%20me/entities-cannon-tower.svg', fallback: 'assets/ui/inventory/entities-cannon-tower.svg' },
        melee: { primary: 'EXAMPLE%20CODE/use%20me/entities-melee-tower.svg', fallback: 'assets/ui/inventory/entities-melee-tower.svg' },
        bomb: { primary: 'EXAMPLE%20CODE/use%20me/entities-bomb-tower.svg', fallback: 'assets/ui/inventory/entities-bomb-tower.svg' },
        mage: { primary: 'EXAMPLE%20CODE/use%20me/entities-mage-tower.svg', fallback: 'assets/ui/inventory/entities-mage-tower.svg' },
        goldmine: { primary: 'EXAMPLE%20CODE/use%20me/entities-gold-mine.svg', fallback: 'assets/ui/inventory/entities-gold-mine.svg' },
        harvester: { primary: 'EXAMPLE%20CODE/use%20me/entities-harvester.svg', fallback: 'assets/ui/inventory/entities-harvester.svg' },
        crafting: { primary: 'assets/ui/inventory/entities-crafting-table.svg', fallback: 'assets/ui/inventory/entities-crafting-table.svg' },
    };

    function getBuildAssetsForKind(kind) {
        if (kind === 'wall') {
            return { primary: BUILD_WALL_BASE_ASSET_PRIMARY, fallback: BUILD_WALL_BASE_ASSET_FALLBACK };
        }
        
        if (kind === 'arrow') {
            // Use the new arrow tower base art directly for both ghost and placed entity
            return { primary: BUILD_ARROWTOWER_BASE_ASSET, fallback: BUILD_ARROWTOWER_BASE_ASSET };
        }
        if (kind === 'cannon') {
            // Use the new cannon tower base art directly for both ghost and placed entity
            return { primary: BUILD_CANNONTOWER_BASE_ASSET, fallback: BUILD_CANNONTOWER_BASE_ASSET };
        }
        if (kind === 'bomb') {
            // Use the new bomb tower base art directly for both ghost and placed entity
            return { primary: BUILD_BOMBTOWER_BASE_ASSET, fallback: BUILD_BOMBTOWER_BASE_ASSET };
        }
        if (kind === 'mage') {
            // Use the new mage tower base art directly for both ghost and placed entity
            return { primary: BUILD_MAGETOWER_BASE_ASSET, fallback: BUILD_MAGETOWER_BASE_ASSET };
        }
        if (kind === 'melee') {
            // Use the new melee tower base art directly for both ghost and placed entity
            return { primary: BUILD_MELEETOWER_BASE_ASSET, fallback: BUILD_MELEETOWER_BASE_ASSET };
        }
        if (kind === 'stash') {
            return { primary: BUILD_STASH_BASE_ASSET, fallback: BUILD_STASH_FALLBACK_ASSET };
        }
        return BUILD_BASE_ASSETS[kind] || null;
    }
    // Placement state
    let placingKind = null; // 'stash' | null
    let placingActive = false;
    let placingGhost = null; // DOM element for ghost
    let placingGhostSprite = null; // inner sprite exactly footprint-sized
    let placingValid = false;
    let placingSnapX = 0, placingSnapY = 0; // world px snapped top-left
    // Placed buildings registry for layout
    const buildings = []; // { type:'stash'|'wall', eid:number, x:number, y:number, el:HTMLElement, yawDeg?:number }
    // Placement rotation (yaw) for directional buildings
    let placingYawDeg = 0; // 0, 90, 180, 270
    // Ghost per-cell tints overlay
    let placingGhostGrid = null; // container for per-cell tints
    let placingGhostCells = [];  // array of cell divs (size tilesW*tilesH)
    // Optional composite overlay container for complex ghosts (e.g., melee)
    let placingGhostComposite = null;
    // Hint banner shown above inventory for placement tips
    let hintBanner = null;
    // Admin state
    let timePaused = false;
    let placingAdminNature = null; // 'tree'|'stone'|null
    let adminDeleteActive = false;

    function ensureHintBanner() {
        if (hintBanner) return hintBanner;
        const el = document.createElement('div');
        el.id = 'hint-banner';
        el.style.position = 'absolute';
        el.style.left = '50%';
        el.style.transform = 'translateX(-50%)';
        el.style.bottom = '140px'; // above handheld inventory row
        el.style.padding = '10px 14px';
        el.style.background = 'rgba(0,0,0,0.6)'; // same family as map OOB tint
        el.style.color = '#fff';
        el.style.fontFamily = 'system-ui, sans-serif';
        el.style.fontSize = '12px';
        el.style.letterSpacing = '0.5px';
        el.style.borderRadius = '6px';
        el.style.zIndex = '9';
        el.style.pointerEvents = 'none';
        el.style.display = 'none';
        if (gameMap) gameMap.appendChild(el);
        hintBanner = el;
        return el;
    }

    function showHintBanner(msg) {
        const el = ensureHintBanner();
        el.textContent = msg || '';
        el.style.display = msg ? 'block' : 'none';
    }

    function hideHintBanner() {
        if (hintBanner) hintBanner.style.display = 'none';
    }
    // Placement gating constants
    const PLAYER_PLACE_MAX_TILES = 12;   // must be within 12 tiles of player
    const STASH_PLACE_MAX_TILES = 18;    // must be within 18 tiles of stash (except stash itself / harvester)
    const NO_BUILD_MARGIN_TILES = 4;     // 4-tile world-edge no-build margin

    // --- Inventory/Items Model ---
    // Define available items (extendable later)
    const ITEMS = {
        pickaxe: {
            icon: HELD_ICON_SRC,
            hands: HELD_HANDS_SRC,
        },
    };
    const INVENTORY_SIZE = 7;
    // Inventory slots hold item ids (keys of ITEMS) or null
    const inventorySlots = new Array(INVENTORY_SIZE).fill(null);
    // Start with the pickaxe in slot 0
    inventorySlots[0] = 'pickaxe';
    // Currently equipped held-hands sprite source (driven by selected slot)
    let heldHandsSrc = HELD_HANDS_SRC;

    // Held layer transform state (percent-based for responsiveness)
    // Canvas example draws player at 72.5px and tool at 133x62px -> width ratio â‰ˆ 183.5% of player
    // Intrinsic art sizes (affects aspect ratio of the held sprite container)
    const COMBAT_TOOL_W = 133; // pickaxe approx width
    const COMBAT_TOOL_H = 62;  // pickaxe approx height
    // Build-hands SVG page size (approx from your editor screenshot)
    const BUILD_TOOL_W = 76;   // hands page width (px)
    const BUILD_TOOL_H = 182;  // hands page height (px)
    // Active tool dimensions (switched by mode)
    let curToolW = COMBAT_TOOL_W;
    let curToolH = COMBAT_TOOL_H;
    let heldScalePct = 183.5; // layer width relative to player to match 133px vs 72.5px
    let heldPosXPct = 50;   // centered (legacy; not used for transform)
    let heldPosYPct = 50;   // centered (legacy; not used for transform)
    let heldOffsetXPx = 0;  // zero static offset; orbit controls placement
    let heldOffsetYPx = 0;  // zero static offset; orbit controls placement
    // Baseline vector captured from saved ideal (when mouse points straight up)
    let heldBaseXPx = 0;     // baseline pointing straight up
    let heldBaseYPx = -24;   // 24px radius like example distanceFromCenter
    // Orbiting behavior (mouse-follow)
    let heldOrbitRadiusPx = 24; // constant orbit radius matching example
    let heldOrbitDX = 0; // computed each frame
    let heldOrbitDY = 0;
    let heldAngleDeg = -90; // visual angle of the held sprite (deg); default up
    let heldAngleOffsetDeg = 90; // rotate sprite clockwise so its art faces the mouse
    let _mouseX = null, _mouseY = null;
    // Track latest visual facing angle for hit direction gating
    let heldFacingDeg = -90;
    // Pivot inside the sprite that should sit on the orbit circle (percent of sprite size)
    let heldPivotXPct = 50; // center pivot; rotation tangent to orbit like canvas example
    let heldPivotYPct = 50; // center pivot
    // Build-mode orbit tweak
    const BUILD_EXTRA_ORBIT_RADIUS_PX = 12; // move hands slightly further from player in build mode
    let _orbitRadiusBeforeModeSwap = null;
    // Drag state (deprecated)
    let heldDragEnabled = false;
    let heldDragging = false;
    let heldDragStart = null; // legacy
    // Swing state (pickaxe/hands orbit)
    let isSwinging = false;
    let swingProgress = 0; // 0..1 within current phase
    const SWING_FORWARD_MS = 250;
    const SWING_RETURN_MS = 140;
    let swingPhase = 'idle'; // 'idle' | 'forward' | 'return'
    let swingStartTime = 0;
    let swingBaseDeg = -90; // facing angle captured at swing start (deg)
    let lmbHeld = false; // continuous swing while held
    let swingAppliedHit = false; // ensure at most one resource hit per swing
    // Initialize radius relative to the baseline (allows tuning while respecting baseline shape)
    (function initOrbitFromSaved() {
        const r = Math.hypot(heldBaseXPx, heldBaseYPx);
        if (r > 0) heldOrbitRadiusPx = Math.round(r);
    })();
    
    // Preload grass textures and log outcome
    (function preload() {
        const img = new Image();
        img.onload = () => console.log(`[Assets] Loaded grass texture: ${GRASS_SRC} (${img.naturalWidth}x${img.naturalHeight})`);
        img.onerror = (e) => console.error('[Assets] Failed to load grass texture:', GRASS_SRC, e);
        img.src = GRASS_SRC;
        
        const imgOob = new Image();
        imgOob.onload = () => console.log(`[Assets] Loaded OOB grass texture: ${GRASS_OOB_SRC} (${imgOob.naturalWidth}x${imgOob.naturalHeight})`);
        imgOob.onerror = (e) => console.error('[Assets] Failed to load OOB grass texture:', GRASS_OOB_SRC, e);
        imgOob.src = GRASS_OOB_SRC;

        // Preload timebar texture to get its intrinsic size for precise seam alignment
        const tb = new Image();
        tb.onload = () => {
            timebarTexW = tb.naturalWidth;
            timebarTexH = tb.naturalHeight;
            timebarTexImg = tb;
            console.log(`[Assets] Loaded timebar texture: assets/ui/ui-time-bar.png (${timebarTexW}x${timebarTexH})`);
            // Calibrate seam now that we know the texture
            try { calibrateTimebarSeam(); updateTimebar(performance.now()); } catch (e) { /* ignore */ }
        };
        tb.onerror = (e) => console.error('[Assets] Failed to load timebar texture:', e);
        tb.src = 'assets/ui/ui-time-bar.png';
    })();

    // Player/world movement state
    let worldX = -500; // temp initial value; will be set to a valid spawn after grid build
    let worldY = -500; // temp initial value; will be set to a valid spawn after grid build
    let baseSpeedPps = 60; // pixels per second, set from tile size later
    const GLIDE_DURATION_MS = 500;
    const GLIDE_START_MULT = 0.6; // start glide at 60% of base speed
    let glideActive = false;
    let glideEndTime = 0;
    let glideStartSpeedPps = 0;
    let lastMoveDir = { x: 0, y: 0 }; // last non-zero direction
    let inputDir = { x: 0, y: 0 }; // current input direction (normalized)
    let lastTimestamp = performance.now();
    // Track player's position in world space; camera follows this
    let playerWorldX = 0;
    let playerWorldY = 0;
    const keys = {
        w: false,
        a: false,
        s: false,
        d: false
    };

    // Grid/tile config
    const TARGET_COLS = 40; // visible columns target (height-locked)
    const TARGET_ROWS = 20; // visible rows target (height-locked)
    const WORLD_COLS = 420; // 420 x 420 = 176,400 tiles
    const WORLD_ROWS = 420;
    const BUFFER = 5; // tiles of buffer on each edge to avoid gaps and show clear OOB band
    // Camera: sharp edge; camera stops at world edges while player can reach the last tile
    // Match EXAMPLE grid cell size baseline, but use 40px per your request
    const EXAMPLE_CELL_SIZE = 40; // pixels per grid cell (reverted)
    let tileSize = EXAMPLE_CELL_SIZE; // used everywhere (grid, UI, movement)
    // Player-side bound mode: snap the boundary to the next tile edge so only blocks fully on player's side remain
    const BOUND_SNAP_MODE = 'ceil'; // 'ceil' or 'floor'
    // Numerical tolerance for boundary comparisons (prevents off-by-1px errors at edges)
    const EDGE_EPS = 1.0;
    let viewportCols = TARGET_COLS + BUFFER * 2; // include buffer
    let viewportRows = TARGET_ROWS + BUFFER * 2; // include buffer
    let tiles = [];
    // Nature nodes (trees and stones)
    const natureNodes = []; // {type:'tree'|'stone', x:number, y:number, el:HTMLElement, eid?:number, coreR?:number}

    // --- Minimal ECS scaffolding (for dynamic entities like trees/stones) ---
    let _nextEid = 1;
    function ecsCreateEntity() { return _nextEid++; }
    // Component membership sets for quick iteration
    const Has = {
        Position: new Set(),
        Sprite: new Set(),
        Collider: new Set(),
        Harvestable: new Set(),
        Type: new Set(),
    };
    // Sparse component stores indexed by entity id
    const PositionX = [];
    const PositionY = [];
    const SpriteEl = [];
    const SpriteType = [];
    const ColliderCoreR = [];
    const HarvestableHits = [];
    const HarvestableYieldKind = [];
    const HarvestableYieldPerHit = [];
    const TypeKind = []; // 'tree'|'stone'

    // --- Entity Grid (placement/occupancy) ---
    // Modeled after EXAMPLE CODE/Engine/Entity/EntityGrid.js, adapted to our DOM/ECS setup
    let entityGrid = null; // lazily initialized; rebuilt when tileSize changes

    // Footprint (in tiles) per type; falls back to 1x1
    function getGridSizeForType(type) {
        switch (type) {
            case 'tree': return { width: 4, height: 4 };
            case 'stone': return { width: 3, height: 3 };
            case 'wall': return { width: 1, height: 1 };
            case 'stash': return { width: 2, height: 2 };
            case 'door': return { width: 1, height: 1 };
            case 'slowtrap': return { width: 1, height: 1 };
            case 'arrow': return { width: 2, height: 2 };
            case 'cannon': return { width: 2, height: 2 };
            case 'melee': return { width: 2, height: 2 };
            case 'bomb': return { width: 2, height: 2 };
            case 'mage': return { width: 2, height: 2 };
            case 'goldmine': return { width: 2, height: 2 };
            case 'harvester': return { width: 2, height: 2 };
            case 'crafting': return { width: 1, height: 1 };
            default: return { width: 1, height: 1 };
        }
    }

    function setWallElAsset(el, url) {
        if (!el) return;
        el.style.backgroundImage = `url('${url}')`;
        el.style.backgroundRepeat = 'no-repeat';
        el.style.backgroundPosition = 'center center';
        // Over-zoom uniformly so art visually fills tile despite internal padding
        const pct = Math.round(WALL_BASE_ASSET_SCALE * 100);
        el.style.backgroundSize = `${pct}% ${pct}%`;
    }

    // Generic entity asset setter (full fill, centered)
    function setEntityElAsset(el, url) {
        if (!el) return;
        el.style.backgroundImage = `url('${url}')`;
        el.style.backgroundRepeat = 'no-repeat';
        el.style.backgroundPosition = 'center center';
        el.style.backgroundSize = '100% 100%';
    }

    // Specialized setter to preserve proportions for selected kinds and match wall visual scale
    function setEntityElAssetForKind(el, kind, url) {
        if (!el) return;
        el.style.backgroundImage = `url('${url}')`;
        el.style.backgroundRepeat = 'no-repeat';
        el.style.backgroundPosition = 'center center';
        // For these kinds, use a uniform over-zoom (same as wall) while preserving aspect ratio
        if (kind === 'door' || kind === 'slowtrap' || kind === 'crafting') {
            const pct = Math.round(WALL_BASE_ASSET_SCALE * 100);
            // Scale width uniformly and keep height auto to preserve proportions
            el.style.backgroundSize = `${pct}% auto`;
        } else if (kind === 'harvester') {
            // Match gold stash visual fill without distortion by over-zooming uniformly
            const pct = 127; // eliminate internal padding/border similar to stash
            el.style.backgroundSize = `${pct}% auto`;
        } else if (
            kind === 'arrow' || kind === 'cannon' || kind === 'melee' ||
            kind === 'bomb' || kind === 'mage' || kind === 'goldmine' ||
            kind === 'stash'
        ) {
            // 2x2 footprint kinds: fill footprint while preserving proportions (no distortion)
            el.style.backgroundSize = 'cover';
        } else {
            // Default behavior (may stretch non-square art)
            el.style.backgroundSize = '100% 100%';
        }
    }

    class EntityGrid {
        constructor(width, height, cellSize) {
            this.width = width;
            this.height = height;
            this.cellSize = cellSize;
            this.rows = Math.floor(this.height / this.cellSize);
            this.columns = Math.floor(this.width / this.cellSize);
            this.totalCells = this.rows * this.columns;
            this.cellEntities = [];
            this.entityMap = {}; // uid -> indexes[]
            for (let i = 0; i < this.totalCells; i++) {
                this.cellEntities[i] = {};
            }
        }
        getEntitiesInCell(index) {
            if (index in this.cellEntities) return this.cellEntities[index];
            return false;
        }
        getCellIndexes(x, y, gridSize) {
            const indexes = [];
            for (let xOffset = -gridSize.width / 2 + 0.5; xOffset < gridSize.width / 2; xOffset++) {
                for (let yOffset = -gridSize.height / 2 + 0.5; yOffset < gridSize.height / 2; yOffset++) {
                    const index = this.columns * Math.floor(y / this.cellSize + yOffset) + Math.floor(x / this.cellSize + xOffset);
                    if (index > 0 && index < this.totalCells) {
                        indexes.push(index);
                    } else {
                        indexes.push(false);
                    }
                }
            }
            return indexes;
        }
        getCellCoords(index) {
            return { x: index % this.columns, y: Math.floor(index / this.columns) };
        }
        getCellSize() { return this.cellSize; }
        getRows() { return this.rows; }
        getColumns() { return this.columns; }
        removeEntity(uid) {
            const indexes = this.entityMap[uid];
            if (indexes) {
                for (const i of indexes) {
                    if (!i) continue;
                    delete this.cellEntities[i][uid];
                }
            }
            delete this.entityMap[uid];
        }
        addEntityToCells(uid, indexes) {
            for (const i of indexes) {
                if (!i) continue;
                this.cellEntities[i][uid] = true;
            }
            this.entityMap[uid] = indexes;
        }
        updateEntityByXY(uid, x, y, gridSize) {
            const indexes = this.getCellIndexes(x, y, gridSize);
            const current = this.entityMap[uid];
            if (!current) {
                this.addEntityToCells(uid, indexes);
                return;
            }
            // Determine if changed
            const isDirty = current.length !== indexes.length || !current.every((e, i) => e === indexes[i]);
            if (isDirty) {
                this.removeEntity(uid);
                this.addEntityToCells(uid, indexes);
            }
        }
    }

    function ensureEntityGrid() {
        const worldW = WORLD_COLS * tileSize;
        const worldH = WORLD_ROWS * tileSize;
        const needsRebuild = !entityGrid || entityGrid.getCellSize() !== tileSize ||
            entityGrid.width !== worldW || entityGrid.height !== worldH;
        if (!needsRebuild) return;
        entityGrid = new EntityGrid(worldW, worldH, tileSize);
        // Re-register all existing positioned entities into the grid
        for (const eid of Has.Position) {
            const x = PositionX[eid];
            const y = PositionY[eid];
            const type = TypeKind[eid];
            const sz = getGridSizeForType(type);
            if (typeof x === 'number' && typeof y === 'number') {
                entityGrid.updateEntityByXY(eid, x, y, sz);
            }
        }
    }

    function updateEntityGridForEid(eid) {
        if (!entityGrid) return;
        const x = PositionX[eid];
        const y = PositionY[eid];
        const type = TypeKind[eid];
        if (typeof x !== 'number' || typeof y !== 'number') return;
        const sz = getGridSizeForType(type);
        entityGrid.updateEntityByXY(eid, x, y, sz);
    }

    function ecsDestroyEntity(eid) {
        Has.Position.delete(eid);
        Has.Sprite.delete(eid);
        Has.Collider.delete(eid);
        Has.Harvestable.delete(eid);
        Has.Type.delete(eid);
        // Remove from grid occupancy if present
        try { if (entityGrid) entityGrid.removeEntity(eid); } catch (e) { /* ignore */ }
        PositionX[eid] = undefined;
        PositionY[eid] = undefined;
        SpriteEl[eid] = undefined;
        SpriteType[eid] = undefined;
        ColliderCoreR[eid] = undefined;
        HarvestableHits[eid] = undefined;
        HarvestableYieldKind[eid] = undefined;
        HarvestableYieldPerHit[eid] = undefined;
        TypeKind[eid] = undefined;
    }

    function ecsCreateNatureNode(type, x, y, el) {
        const eid = ecsCreateEntity();
        // Position
        Has.Position.add(eid);
        PositionX[eid] = Math.round(x);
        PositionY[eid] = Math.round(y);
        // Sprite
        if (el) {
            Has.Sprite.add(eid);
            SpriteEl[eid] = el;
            SpriteType[eid] = type;
        }
        // Collider: coreR computed during layout; initialize to 0
        Has.Collider.add(eid);
        ColliderCoreR[eid] = 0;
        // Harvestable
        Has.Harvestable.add(eid);
        HarvestableHits[eid] = HARVEST_HITS_PER_NODE;
        HarvestableYieldKind[eid] = (type === 'tree') ? 'wood' : 'stone';
        HarvestableYieldPerHit[eid] = HARVEST_GAIN_PER_HIT;
        // Type tag
        Has.Type.add(eid);
        TypeKind[eid] = type;
        return eid;
    }

    function ecsDestroyAllNature() {
        // Remove all entities tagged as 'tree' or 'stone'
        const ids = Array.from(Has.Type);
        for (const eid of ids) {
            const k = TypeKind[eid];
            if (k === 'tree' || k === 'stone') {
                ecsDestroyEntity(eid);
            }
        }
    }
    // Soft collision sizing factors (portion of sprite size used as solid core)
    const TREE_CORE_FACTOR = 0.22;  // ~22% of tree sprite size as solid core
    const STONE_CORE_FACTOR = 0.28; // ~28% of stone sprite size as solid core
    const PLAYER_CORE_R = 18;       // player's soft collision radius (px)
    // Visual scale factors for nature sprites (doubled from previous values)
    const TREE_SCALE = 1.25;   // previously 0.625
    const STONE_SCALE = 1.5;   // previously 0.75
    // Physical (collision) scaling for nature sprites (slightly larger cores)
    const CORE_PHYSICAL_SCALE = 1.25;
    // Health state
    const PLAYER_MAX_HEALTH = 100;
    let playerHealth = PLAYER_MAX_HEALTH;

    function computeTileSizeAndGrid() {
        const width = gameMap.clientWidth;
        const height = gameMap.clientHeight;
        // Immersive: fit height exactly to TARGET_ROWS (no vertical borders)
        tileSize = EXAMPLE_CELL_SIZE;
        // Apply CSS var so CSS uses same size
        tilesEl.style.setProperty('--tile-size', `${tileSize}px`);
        // Increased movement speed: 7 tiles per second
        baseSpeedPps = Math.max(10, Math.round(tileSize * 7));
        // Compute columns/rows to fully fill viewport + symmetric buffer
        viewportCols = Math.ceil(width / tileSize) + BUFFER * 2;
        viewportRows = Math.ceil(height / tileSize) + BUFFER * 2; // equals TARGET_ROWS + buffer
        // Ensure minimap matches 3x3 tiles in size
        updateMinimapSize();
        // Ensure timebar sizes align to tiles (static look, dynamic size/pos)
        updateTimebarSizeAndPos();
        updateHealthbarSizeAndPos();
        // Ensure inventory sized & positioned
        updateInventoryLayout();
        // Ensure build menu sized & positioned
        updateBuildMenuLayout();
        // Ensure admin console positioned relative to timebar
        try { updateAdminConsoleLayout(); } catch (e) { /* ignore */ }
        // Ensure grid exists/rebuilds when tile size or world dims change
        ensureEntityGrid();
    }

    // Attach drag listeners (on demand)
    // Mouse tracking for orbit
    window.addEventListener('mousemove', (e) => { _mouseX = e.clientX; _mouseY = e.clientY; });
    // Helper to (re)start a swing and capture facing angle at start
    function startSwing() {
        isSwinging = true;
        swingPhase = 'forward';
        swingStartTime = performance.now();
        swingProgress = 0;
        swingAppliedHit = false;
        const rect = player.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        if (_mouseX !== null && _mouseY !== null) {
            swingBaseDeg = Math.atan2(_mouseY - cy, _mouseX - cx) * 180 / Math.PI;
        }
    }

    // Ensure entities layer exists above tiles
    function ensureEntitiesLayer() {
        if (!entitiesEl) {
            entitiesEl = document.createElement('div');
            entitiesEl.id = 'entities';
            entitiesEl.style.position = 'absolute';
            entitiesEl.style.inset = '0';
            entitiesEl.style.willChange = 'transform';
            entitiesEl.style.zIndex = '2'; // above tiles (0), below player (7)
            entitiesEl.style.pointerEvents = 'none';
            // Insert just above tiles layer
            if (tilesEl && tilesEl.parentElement) {
                tilesEl.parentElement.insertBefore(entitiesEl, tilesEl.nextSibling);
            } else if (gameMap) {
                gameMap.appendChild(entitiesEl);
            }
        }
    }

    // Spawn trees and stones by splitting the world into 20 cells (5x4)
    function spawnNatureNodes() {
        ensureEntitiesLayer();
        // Clear any existing
        natureNodes.length = 0;
        if (entitiesEl) entitiesEl.innerHTML = '';
        // Clear ECS mirrors for nature
        ecsDestroyAllNature();
        const worldW = WORLD_COLS * tileSize;
        const worldH = WORLD_ROWS * tileSize;
        const gridCols = 5;
        const gridRows = 4;
        // Higher density per your request: 15 trees and 15 stones per cell
        const treesPerCell = 15;
        const stonesPerCell = 15;
        const cellW = worldW / gridCols;
        const cellH = worldH / gridRows;
        // Slight padding within each cell so sprites don't hug the cell borders
        const padX = Math.max(8, Math.round(cellW * 0.08));
        const padY = Math.max(8, Math.round(cellH * 0.08));
        // Minimum spacing between any two nodes (avoid overlaps)
        const MIN_DIST = Math.max(32, Math.round(tileSize * 1.4));

        function rand(min, max) { return min + Math.random() * (max - min); }
        function tooClose(x, y) {
            for (const n of natureNodes) {
                const dx = x - n.x;
                const dy = y - n.y;
                if (dx*dx + dy*dy < MIN_DIST * MIN_DIST) return true;
            }
            return false;
        }
        function pushNodeInCell(type, c, r) {
            const el = document.createElement('div');
            el.className = `entity nature ${type}`;
            el.style.position = 'absolute';
            el.style.backgroundRepeat = 'no-repeat';
            el.style.backgroundSize = '100% 100%';
            el.style.pointerEvents = 'none';
            el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
            el.style.willChange = 'transform';
            el.style.backgroundImage = (type === 'tree')
                ? "url('assets/map/nature/entities-tree.svg')"
                : "url('assets/map/nature/entities-stone.svg')";
            const x0 = c * cellW + padX;
            const y0 = r * cellH + padY;
            const x1 = (c + 1) * cellW - padX;
            const y1 = (r + 1) * cellH - padY;
            // Try multiple times to find a spot not too close to existing nodes
            let x = Math.round(rand(x0, x1));
            let y = Math.round(rand(y0, y1));
            const MAX_ATTEMPTS = 40;
            for (let attempt = 0; attempt < MAX_ATTEMPTS && tooClose(x, y); attempt++) {
                x = Math.round(rand(x0, x1));
                y = Math.round(rand(y0, y1));
            }
            const node = { type, x, y, el };
            // Create ECS mirror entity
            node.eid = ecsCreateNatureNode(type, x, y, el);
            natureNodes.push(node);
            if (entitiesEl) entitiesEl.appendChild(el);
        }

        // Weighted sampling for tree grove size: favor 2 and 3
        function sampleGroveSize() {
            // weights: 1:1, 2:3, 3:3, 4:1 => total 8
            const r = Math.random() * 8;
            if (r < 1) return 1;
            if (r < 4) return 2;
            if (r < 7) return 3;
            return 4;
        }
        // Place a tree grove centered within a cell
        function pushTreeGroveInCell(c, r, remainingTrees) {
            const x0 = c * cellW + padX;
            const y0 = r * cellH + padY;
            const x1 = (c + 1) * cellW - padX;
            const y1 = (r + 1) * cellH - padY;
            // Choose a center point
            const cx = Math.round(rand(x0, x1));
            const cy = Math.round(rand(y0, y1));
            // Determine grove size bounded by remaining
            const desired = sampleGroveSize();
            const count = Math.max(1, Math.min(desired, remainingTrees));
            const MIN_DIST_CLUSTER = Math.max(20, Math.round(MIN_DIST * 0.6));
            const clusterRadius = Math.max(12, Math.round(Math.min(cellW, cellH) * 0.18));
            for (let i = 0; i < count; i++) {
                // Random offset around center within cluster radius
                let ax = cx, ay = cy;
                let attempts = 0;
                const MAX_LOCAL_ATTEMPTS = 40;
                do {
                    const a = Math.random() * Math.PI * 2;
                    const rOff = Math.random() * clusterRadius;
                    ax = Math.round(cx + Math.cos(a) * rOff);
                    ay = Math.round(cy + Math.sin(a) * rOff);
                    attempts++;
                } while (attempts < MAX_LOCAL_ATTEMPTS && tooClose(ax, ay));
                // Slight relaxation if still too close after many attempts
                if (tooClose(ax, ay)) {
                    // try again with smaller min dist locally
                    const saved = MIN_DIST;
                    // Attempt a few times with smaller spacing idea by skipping check once
                    // but still rely on global tooClose to keep gross overlaps low
                }
                const el = document.createElement('div');
                el.className = 'entity nature tree';
                el.style.position = 'absolute';
                el.style.backgroundRepeat = 'no-repeat';
                el.style.backgroundSize = '100% 100%';
                el.style.pointerEvents = 'none';
                el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
                el.style.willChange = 'transform';
                el.style.backgroundImage = "url('assets/map/nature/entities-tree.svg')";
                const node = { type: 'tree', x: ax, y: ay, el };
                node.eid = ecsCreateNatureNode('tree', ax, ay, el);
                natureNodes.push(node);
                if (entitiesEl) entitiesEl.appendChild(el);
            }
            return count;
        }

        for (let r = 0; r < gridRows; r++) {
            for (let c = 0; c < gridCols; c++) {
                // Trees as groves
                let placedTrees = 0;
                while (placedTrees < treesPerCell) {
                    placedTrees += pushTreeGroveInCell(c, r, treesPerCell - placedTrees);
                }
                // Stones remain individual
                for (let i = 0; i < stonesPerCell; i++) pushNodeInCell('stone', c, r);
            }
        }
        layoutNatureNodes();
    }

    function layoutNatureNodes() {
        // Exact sizes based on tiles: trees = 4x4 tiles, stones = 3x3 tiles
        const treeSizePx = Math.max(8, Math.round(tileSize * 4));
        const stoneSizePx = Math.max(8, Math.round(tileSize * 3));
        for (const n of natureNodes) {
            const size = (n.type === 'tree') ? treeSizePx : stoneSizePx;
            n.el.style.width = `${size}px`;
            n.el.style.height = `${size}px`;
            // Update soft collision core radius based on visual size
            n.coreR = Math.round(size * ((n.type === 'tree') ? TREE_CORE_FACTOR : STONE_CORE_FACTOR) * CORE_PHYSICAL_SCALE);
            // Sync ECS collider and position
            if (n.eid) {
                ColliderCoreR[n.eid] = n.coreR;
                PositionX[n.eid] = Math.round(n.x);
                PositionY[n.eid] = Math.round(n.y);
                // Update grid occupancy for this nature entity
                updateEntityGridForEid(n.eid);
            }
            // Center sprite at (x,y)
            n.el.style.left = `${Math.round(n.x - size / 2)}px`;
            n.el.style.top = `${Math.round(n.y - size / 2)}px`;
        }
    }

    // Resolve soft collisions against ECS colliders; allow slight penetration for a soft feel
    function resolveSoftCollisions(px, py) {
        if (!Has.Collider || Has.Collider.size === 0) return { x: px, y: py };
        let x = px, y = py;
        const ALLOW_PEN_FRAC = 0.12; // allow ~12% core penetration (firmer)
        for (let iter = 0; iter < 2; iter++) { // two passes to reduce tunneling
            for (const eid of Has.Collider) {
                const core = ColliderCoreR[eid];
                const ex = PositionX[eid];
                const ey = PositionY[eid];
                if (typeof core !== 'number' || typeof ex !== 'number' || typeof ey !== 'number') continue;
                const dx = x - ex;
                const dy = y - ey;
                const dist = Math.hypot(dx, dy) || 0.0001;
                const required = Math.max(1, (core + PLAYER_CORE_R) * (1 - ALLOW_PEN_FRAC));
                if (dist < required) {
                    const push = (required - dist);
                    const ux = dx / dist, uy = dy / dist;
                    x += ux * push;
                    y += uy * push;
                }
            }
        }
        return { x, y };
    }

    // Ensure a visible cluster near a given world point (e.g., player spawn)
    function addLocalNatureCluster(cx, cy) {
        ensureEntitiesLayer();
        const ringMin = Math.max(tileSize * 4, 180);  // start a bit away from center
        const ringMax = Math.max(tileSize * 10, 420); // and not too far
        const countTrees = 18;
        const countStones = 10;
        function pushAt(type, x, y) {
            const el = document.createElement('div');
            el.className = `entity nature ${type}`;
            el.style.position = 'absolute';
            el.style.backgroundRepeat = 'no-repeat';
            el.style.backgroundSize = '100% 100%';
            el.style.pointerEvents = 'none';
            el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
            el.style.willChange = 'transform';
            el.style.backgroundImage = type === 'tree'
                ? "url('assets/map/nature/entities-tree.svg')"
                : "url('assets/map/nature/entities-stone.svg')";
            const nx = Math.round(x), ny = Math.round(y);
            const node = { type, x: nx, y: ny, el };
            node.eid = ecsCreateNatureNode(type, nx, ny, el);
            natureNodes.push(node);
            if (entitiesEl) entitiesEl.appendChild(el);
        }
        for (let i = 0; i < countTrees; i++) {
            const a = Math.random() * Math.PI * 2;
            const r = ringMin + Math.random() * (ringMax - ringMin);
            pushAt('tree', cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        for (let i = 0; i < countStones; i++) {
            const a = Math.random() * Math.PI * 2;
            const r = ringMin + Math.random() * (ringMax - ringMin);
            pushAt('stone', cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        layoutNatureNodes();
    }

    // Start swing on left mouse down anywhere over the game map; hold to chain swings
    if (gameMap) {
        gameMap.addEventListener('mousedown', (e) => {
            if (!gameStarted) return; // Allow normal form focus on landing
            if (e.button !== 0) return;
            lmbHeld = true;
            // Only swing in combat mode
            if (mode === 'combat' && !isSwinging) startSwing();
            e.preventDefault();
        });
        // Ensure release is detected to stop chaining
        gameMap.addEventListener('mouseup', (e) => {
            if (!gameStarted) return;
            if (e.button === 0) lmbHeld = false;
        });
    }
    // Fallback: capture mouseup anywhere (e.g., if cursor leaves map)
    window.addEventListener('mouseup', (e) => { if (!gameStarted) return; if (e.button === 0) lmbHeld = false; });

    // --- Held layer mouse-follow (orbit) ---
    // Smoothed orbit direction to avoid jitter when mouse moves
    let _orbitUX = 0, _orbitUY = -1; // default pointing up
    let _orbitLastMs = 0;
    const ORBIT_DEADZONE_PX = 18; // within this radius, freeze angle to last stable to avoid shudder
    let _lastAngleDeg = -90; // retain last stable facing
    function updateHeldOrbit() {
        if (!player) return;
        if (_mouseX === null || _mouseY === null) {
            // Default resting position straight up at constant radius
            heldOrbitDX = 0;
            heldOrbitDY = -heldOrbitRadiusPx;
            heldAngleDeg = -90;
            return;
        }
        const rect = player.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = _mouseX - cx;
        const dy = _mouseY - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;
        // Exponential smoothing (~90ms)
        const now = performance.now();
        const dt = Math.max(1, now - (_orbitLastMs || now));
        _orbitLastMs = now;
        // Faster, adaptive smoothing: respond quicker when the mouse is farther away
        const baseTau = 45; // ms (was 90)
        const responsiveness = 1 + Math.min(2, dist / Math.max(1, (heldOrbitRadiusPx * 2))); // 1..3x
        const tau = Math.max(15, baseTau / responsiveness);
        let a = 1 - Math.exp(-dt / tau);
        // Clamp to avoid over/under smoothing
        a = Math.min(0.9, Math.max(0.15, a));
        _orbitUX = _orbitUX + a * (ux - _orbitUX);
        _orbitUY = _orbitUY + a * (uy - _orbitUY);
        const n = Math.hypot(_orbitUX, _orbitUY) || 1;
        const sux = _orbitUX / n;
        const suy = _orbitUY / n;
        // Rotate the saved baseline vector around the player to the current mouse direction
        // Baseline is defined for "mouse straight up" (angleUp = -90deg)
        // Determine facing angle with deadzone to prevent shudder near center
        let angleDeg = Math.atan2(suy, sux) * 180 / Math.PI; // 0=right, 90=down
        if (dist < ORBIT_DEADZONE_PX) {
            angleDeg = _lastAngleDeg; // freeze angle when mouse is too close
        } else {
            _lastAngleDeg = angleDeg;
        }
        heldAngleDeg = angleDeg;
        // Compute orbit position directly from angle at a constant radius; avoid rounding to prevent vibrate
        const angRad = angleDeg * Math.PI / 180;
        heldOrbitDX = Math.cos(angRad) * heldOrbitRadiusPx;
        heldOrbitDY = Math.sin(angRad) * heldOrbitRadiusPx;
    }

    function updateSwing() {
        if (!isSwinging) return;
        const now = performance.now();
        const elapsed = now - swingStartTime;
        if (swingPhase === 'forward') {
            swingProgress = Math.min(1, Math.max(0, elapsed / SWING_FORWARD_MS));
            if (swingProgress >= 1) {
                swingPhase = 'return';
                swingStartTime = now;
                swingProgress = 0;
                // Apply one harvest hit at the end of the forward arc
                if (!swingAppliedHit) {
                    try { attemptHarvestHit(); } catch (e) { /* ignore */ }
                    swingAppliedHit = true;
                }
            }
        } else if (swingPhase === 'return') {
            swingProgress = Math.min(1, Math.max(0, elapsed / SWING_RETURN_MS));
            if (swingProgress >= 1) {
                // Finish one cycle; if LMB is still held, immediately start another swing
                if (lmbHeld) {
                    startSwing();
                } else {
                    isSwinging = false;
                    swingPhase = 'idle';
                    swingProgress = 0;
                    swingAppliedHit = false;
                }
            }
        }
    }

    // --- Harvesting (trees and stones) ---
    const HARVEST_REACH_TILES = 2.0;      // reach in tiles (more forgiving)
    const HARVEST_ANGLE_ALLOW_DEG = 115;  // wider allowed angular difference
    const HARVEST_HITS_PER_NODE = 5;
    const HARVEST_GAIN_PER_HIT = 2;       // +2 wood/stone per successful hit

    function attemptHarvestHit() {
        // Require combat mode and pickaxe equipped
        if (mode !== 'combat') return;
        const equipped = inventorySlots[selectedInvIndex] || null;
        if (equipped !== 'pickaxe') return;
        // Must have harvestable entities
        if (!Has.Harvestable || Has.Harvestable.size === 0) return;
        const reachPx = Math.max(8, Math.round(tileSize * HARVEST_REACH_TILES));
        const px = playerWorldX;
        const py = playerWorldY;
        // Convert facing to unit vector
        const ang = (heldFacingDeg || 0) * Math.PI / 180;
        const fx = Math.cos(ang);
        const fy = Math.sin(ang);
        let bestEid = null;
        let bestDist = Infinity;
        for (const eid of Has.Harvestable) {
            const kindTag = TypeKind[eid];
            if (!(kindTag === 'tree' || kindTag === 'stone')) continue;
            const ex = PositionX[eid];
            const ey = PositionY[eid];
            if (typeof ex !== 'number' || typeof ey !== 'number') continue;
            const dx = ex - px;
            const dy = ey - py;
            const dist = Math.hypot(dx, dy);
            const core = (ColliderCoreR[eid] || 0);
            if (dist > reachPx + core) continue; // out of reach
            // Directional gating with close-range forgiveness and slight forward bias
            const nd = dist || 1;
            const ux = dx / nd;
            const uy = dy / nd;
            const dot = ux * fx + uy * fy; // 1 when directly ahead
            const angleDiffDeg = Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
            const closeRange = Math.max(6, Math.round(tileSize * 0.9));
            let passAngle = true;
            if (dist > closeRange + core) {
                // If not close, require either within angle allowance or at least somewhat ahead
                passAngle = (angleDiffDeg <= HARVEST_ANGLE_ALLOW_DEG) || (dot >= 0.2);
            }
            if (!passAngle) continue;
            if (dist < bestDist) { bestDist = dist; bestEid = eid; }
        }
        if (!bestEid) return;
        // Initialize and apply durability
        if (typeof HarvestableHits[bestEid] !== 'number') HarvestableHits[bestEid] = HARVEST_HITS_PER_NODE;
        HarvestableHits[bestEid] = Math.max(0, HarvestableHits[bestEid] - 1);
        // Grant resources
        const yieldKind = HarvestableYieldKind[bestEid] || (TypeKind[bestEid] === 'tree' ? 'wood' : 'stone');
        const yieldPerHit = (typeof HarvestableYieldPerHit[bestEid] === 'number') ? HarvestableYieldPerHit[bestEid] : HARVEST_GAIN_PER_HIT;
        addResource(yieldKind, yieldPerHit);
        // Hit feedback via sprite element
        const el = SpriteEl[bestEid];
        if (el) { try { animateHarvestHit({ el }); } catch (e) { /* ignore */ } }
        // Remove if depleted
        if (HarvestableHits[bestEid] <= 0) {
            try { if (el && el.parentElement) el.parentElement.removeChild(el); } catch (e) { /* ignore */ }
            // Remove from natureNodes mirror
            const idx = natureNodes.findIndex(n => n.eid === bestEid);
            if (idx >= 0) natureNodes.splice(idx, 1);
            ecsDestroyEntity(bestEid);
        }
    }

    function animateHarvestHit(n) {
        if (!n || !n.el) return;
        const el = n.el;
        // Quick scale/flash feedback
        el.style.transition = 'transform 80ms ease, filter 80ms ease';
        const prevFilter = el.style.filter || '';
        el.style.transform = 'scale(0.96)';
        el.style.filter = (prevFilter ? prevFilter + ' ' : '') + 'brightness(1.15)';
        setTimeout(() => {
            el.style.transform = 'scale(1)';
            // remove brightness boost while keeping any existing drop-shadow
            try {
                el.style.filter = prevFilter || '';
            } catch { el.style.filter = ''; }
        }, 90);
    }

    // Remove drag behavior (kept functions intentionally empty for safety)
    function startHeldDrag(_) {}
    function moveHeldDrag(_) {}
    function endHeldDrag() {}

    function saveHeldConfig() {
        const data = {
            heldScalePct,
            heldPosXPct, // legacy
            heldPosYPct, // legacy
            heldOffsetXPx,
            heldOffsetYPx,
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'held-config.json';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, 0);
        console.log('[Held] Saved held-config.json (downloaded). Place it at:', HELD_CONFIG_SRC);
    }

    async function tryLoadHeldConfig() {
        try {
            const res = await fetch(HELD_CONFIG_SRC, { cache: 'no-cache' });
            if (!res.ok) return;
            const cfg = await res.json();
            if (typeof cfg.heldScalePct === 'number') heldScalePct = cfg.heldScalePct;
            if (typeof cfg.heldPosXPct === 'number') heldPosXPct = cfg.heldPosXPct; // legacy
            if (typeof cfg.heldPosYPct === 'number') heldPosYPct = cfg.heldPosYPct; // legacy
            if (typeof cfg.heldOffsetXPx === 'number') heldOffsetXPx = cfg.heldOffsetXPx;
            if (typeof cfg.heldOffsetYPx === 'number') heldOffsetYPx = cfg.heldOffsetYPx;
            ensurePlayerHeldLayer();
            console.log('[Held] Loaded held-config.json');
        } catch (e) { /* ignore */ }
    }

    // Render all inventory slots from the inventory model
    function renderInventory() {
        if (!inventory) return;
        const slots = inventory.querySelectorAll('.inv-slot');
        slots.forEach((el, i) => {
            const itemId = inventorySlots[i];
            if (itemId && ITEMS[itemId]) {
                const icon = ITEMS[itemId].icon;
                const desired = `url("${icon}")`;
                if (el.style.backgroundImage !== desired) {
                    el.style.backgroundImage = `url('${icon}')`;
                }
                el.style.backgroundSize = '82% 82%';
                el.style.backgroundRepeat = 'no-repeat';
                el.style.backgroundPosition = 'center center';
                el.draggable = true;
            } else {
                // Empty slot
                el.style.backgroundImage = '';
                el.draggable = false;
            }
            el.dataset.index = String(i);
        });
    }

    // Backwards-compat shim: keep name but delegate to renderInventory()
    function ensureInventoryHeldIcon() { renderInventory(); }

    // One-time wiring of inventory slot interactions (click select, drag-and-drop)
    let _inventoryWired = false;
    function wireInventorySlots() {
        if (!inventory || _inventoryWired) return;
        _inventoryWired = true;
        // Prevent game map swing from triggering when interacting with the inventory UI
        try { inventory.addEventListener('mousedown', (e) => { e.stopPropagation(); }, { passive: true }); } catch (e) { /* ignore */ }
        const slots = inventory.querySelectorAll('.inv-slot');
        slots.forEach((slotEl) => {
            // Click to select slot
            slotEl.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(slotEl.dataset.index || '0', 10) || 0;
                setSelectedInventory(idx);
            });
            // Drag to move item
            slotEl.addEventListener('dragstart', (e) => {
                const idx = parseInt(slotEl.dataset.index || '0', 10) || 0;
                const itemId = inventorySlots[idx];
                if (!itemId) { e.preventDefault(); return; }
                e.stopPropagation();
                try {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', String(idx));
                    // Use the slot as drag image if available
                    if (typeof e.dataTransfer.setDragImage === 'function') {
                        e.dataTransfer.setDragImage(slotEl, slotEl.clientWidth / 2, slotEl.clientHeight / 2);
                    }
                } catch (e) { /* ignore */ }
            });
            slotEl.addEventListener('dragover', (e) => {
                // Allow drop
                e.preventDefault();
                e.stopPropagation();
                try { e.dataTransfer.dropEffect = 'move'; } catch (e) { /* ignore */ }
            });
            slotEl.addEventListener('drop', (e) => {
                e.preventDefault();
                e.stopPropagation();
                let fromIdx = null;
                try { fromIdx = parseInt(e.dataTransfer.getData('text/plain') || 'NaN', 10); } catch (e) { /* ignore */ }
                const toIdx = parseInt(slotEl.dataset.index || '0', 10) || 0;
                if (fromIdx === null || Number.isNaN(fromIdx) || fromIdx < 0 || fromIdx >= INVENTORY_SIZE) return;
                if (toIdx < 0 || toIdx >= INVENTORY_SIZE) return;
                if (fromIdx === toIdx) return; // no-op
                // Swap items
                const tmp = inventorySlots[fromIdx];
                inventorySlots[fromIdx] = inventorySlots[toIdx];
                inventorySlots[toIdx] = tmp;
                renderInventory();
                // If the dragged-from slot was selected, move selection to the drop target
                if (fromIdx === selectedInvIndex) {
                    setSelectedInventory(toIdx);
                } else {
                    // Otherwise, keep selection but refresh equip in case selected slot content changed
                    equipFromSelected();
                }
            });
        });
    }


    // Ensure player layers and set handheld sprite with pivot-aligned orbit
    function ensurePlayerHeldLayer() {
        if (!player) return;
        // Find or create the hands/held layer
        let held = player.querySelector('.layer.hands');
        if (!held) {
            held = document.createElement('div');
            held.className = 'layer hands';
            player.appendChild(held);
        }
        // Create/ensure inner image carrier so we can align a pivot point exactly at the layer center
        let heldImg = held.querySelector('.held-img');
        if (!heldImg) {
            heldImg = document.createElement('div');
            heldImg.className = 'held-img';
            held.appendChild(heldImg);
        }

        // Ensure the held layer can extend beyond the player bounds without clipping
        held.style.position = 'absolute';
        // Always render hands below player base so base overlays them
        held.style.zIndex = '0';
        // Elevate base layer above hands
        const baseLayer = player.querySelector('.layer.base');
        if (baseLayer) baseLayer.style.zIndex = '1';

        // Apply sizing and transform for the outer container
        held.style.width = `${heldScalePct}%`;
        held.style.height = `${heldScalePct}%`;
        held.style.left = '50%';
        held.style.top = '50%';
        // Determine current orbit offsets and rotation, supporting swing lifecycle
        let orbitDX = heldOrbitDX || 0;
        let orbitDY = heldOrbitDY || 0;
        let angleDegToUse = heldAngleDeg; // default: live facing
        if (isSwinging) {
            // easeInOutSine
            const t = 0.5 - 0.5 * Math.cos(swingProgress * Math.PI);
            const MAX_ARC_DEG = 0.65 * 180; // ~117Â°
            const swingAngleDeg = (swingPhase === 'forward') ? (t * MAX_ARC_DEG) : ((1 - t) * MAX_ARC_DEG);
            const orbitAngleDeg = swingBaseDeg - swingAngleDeg; // sweep clockwise
            angleDegToUse = orbitAngleDeg;
            // Keep constant radius during swing for consistent exposure
            const angRad = orbitAngleDeg * Math.PI / 180;
            const r = Math.max(1, heldOrbitRadiusPx);
            orbitDX = Math.cos(angRad) * r; // no rounding to avoid jitter
            orbitDY = Math.sin(angRad) * r;
        }
        // Publish the current visual facing for harvesting logic
        heldFacingDeg = angleDegToUse;
        // Center the layer, then apply both static and orbit offsets
        const tx = (heldOffsetXPx || 0) + orbitDX;
        const ty = (heldOffsetYPx || 0) + orbitDY;
        held.style.transform = `translate(-50%, -50%) translate(${tx}px, ${ty}px)`;
        // Disable interactive affordances
        held.style.pointerEvents = 'none';
        held.style.cursor = '';
        held.style.outline = '';

        // Configure inner sprite to align its pivot to the layer center
        if (heldHandsSrc) {
            const cur = heldImg.style.backgroundImage || '';
            const next = `url("${heldHandsSrc}")`;
            if (cur !== next) heldImg.style.backgroundImage = `url('${heldHandsSrc}')`;
        } else {
            // No equipped item: clear background
            if (heldImg.style.backgroundImage) heldImg.style.backgroundImage = '';
        }
        heldImg.style.position = 'absolute';
        heldImg.style.left = '50%';
        heldImg.style.top = '50%';
        // Rotate around the pivot so the tool faces the mouse direction
        heldImg.style.transformOrigin = `${heldPivotXPct}% ${heldPivotYPct}%`;
        // Move pivot to layer center, then rotate to face current orbit angle (swing-aware)
        heldImg.style.transform = `translate(${-heldPivotXPct}%, ${-heldPivotYPct}%) rotate(${(angleDegToUse + heldAngleOffsetDeg).toFixed(2)}deg)`;
        // Match canvas aspect ratio for the tool sprite inside the outer container
        heldImg.style.width = '100%';
        heldImg.style.height = `${(curToolH / curToolW * 100).toFixed(2)}%`;
        // Use the same background sizing/position for both pickaxe and build-hands (pages are same size)
        heldImg.style.backgroundSize = '100% 100%';
        heldImg.style.backgroundRepeat = 'no-repeat';
        heldImg.style.backgroundPosition = '0 0';
    }


    function prepareTimebarSample(repeatW, barH) {
        if (!timebarTexImg || !repeatW || !barH) return;
        if (!timebarSampleCanvas) {
            timebarSampleCanvas = document.createElement('canvas');
            timebarSampleCtx = timebarSampleCanvas.getContext('2d', { willReadFrequently: true });
        }

        // Reset center alignment phase on layout changes
        timebarCenterAligned = false;
        timebarCenterPhasePx = 0;
        if (timebarSampleW !== repeatW || timebarSampleH !== barH) {
            timebarSampleW = repeatW;
            timebarSampleH = barH;
            timebarSampleCanvas.width = repeatW;
            timebarSampleCanvas.height = barH;
            timebarSampleCtx.imageSmoothingEnabled = true;
            // Draw the texture scaled to the current repeat size for fast per-frame sampling
            timebarSampleCtx.clearRect(0, 0, repeatW, barH);
            timebarSampleCtx.drawImage(timebarTexImg, 0, 0, timebarTexW, timebarTexH, 0, 0, repeatW, barH);
        }
    }

    // --- Resource Panel helpers ---
    function updateResourcePanelSizeAndPos() {
        if (!resourcePanel) return;
        // Match healthbar background horizontal metrics (4.0 tiles total width)
        const totalW = Math.max(10, Math.round(4.0 * tileSize));
        // Health bar metrics reproduced to compute vertical stacking
        const hHB = Math.max(8, Math.round(tileSize * 0.62));
        const protrudeYHB = Math.max(8, Math.round(hHB * 0.50));
        const minimapRight = 12; // same as healthbarBg
        const buildMenuBottom = Math.max(4, Math.round(tileSize * 0.5));
        // Resource panel height: 2.15 tiles
        const panelH = Math.max(10, Math.round(2.15 * tileSize));
        // Place directly above healthbar background, with a small gap
        const gap = Math.max(10, Math.round(tileSize * 0.20));
        const bottom = buildMenuBottom + (hHB + protrudeYHB) + gap;
        resourcePanel.style.width = `${totalW}px`;
        resourcePanel.style.height = `${panelH}px`;
        resourcePanel.style.right = `${minimapRight}px`;
        resourcePanel.style.bottom = `${bottom}px`;
        resourcePanel.style.display = 'grid';
    }

    // Resource state and UI
    const resources = {
        wood: 0,
        stone: 0,
        gold: 0,
        tokens: 0,
    };
    let waveLevel = 0;

    function updateResourceUI() {
        if (!resourcePanel) return;
        if (valWood) valWood.textContent = String(resources.wood);
        if (valStone) valStone.textContent = String(resources.stone);
        if (valGold) valGold.textContent = String(resources.gold);
        if (valTokens) valTokens.textContent = String(resources.tokens);
        if (valWave) valWave.textContent = String(waveLevel);
        // Days computed from world cycle anchor t0
        updateDaysUI();
        // Update tooltip cost colors according to resources
        try { updateBuildTooltipCosts(); } catch (e) { /* ignore */ }
    }
    // Update build tooltips cost colors (insufficient => red)
    function updateBuildTooltipCosts() {
    if (!buildMenu) return;
    const types = [
        'wall','door','slowtrap','crafting','arrow','cannon','melee','bomb','goldmine','mage'
    ];
    for (const k of types) {
        const slot = buildMenu.querySelector(`.build-slot.${k}`);
        if (!slot) continue;
        const wEl = slot.querySelector('.cost-wood');
        const sEl = slot.querySelector('.cost-stone');
        // per-kind thresholds; use existing constants where available, fallback to defaults
        let needW = 0, needS = 0;
        switch (k) {
            case 'wall': needW = (typeof WALL_WOOD_COST === 'number') ? WALL_WOOD_COST : 2; break;
            case 'door': needW = 5; needS = 5; break;
            case 'slowtrap': needW = 5; needS = 5; break;
            case 'crafting': needW = 10; needS = 5; break;
            case 'arrow': needW = 5; needS = 5; break;
            case 'cannon': needW = 15; needS = 15; break;
            case 'melee': needW = 10; needS = 10; break;
            case 'bomb': needW = 10; needS = 10; break;
            case 'goldmine': needW = (typeof GOLDMINE_WOOD_COST === 'number') ? GOLDMINE_WOOD_COST : 5; needS = (typeof GOLDMINE_STONE_COST === 'number') ? GOLDMINE_STONE_COST : 5; break;
            case 'mage': needW = (typeof MAGE_WOOD_COST === 'number') ? MAGE_WOOD_COST : 15; needS = (typeof MAGE_STONE_COST === 'number') ? MAGE_STONE_COST : 15; break;
        }
        if (wEl) wEl.classList.toggle('insufficient', resources.wood < needW);
        if (sEl) sEl.classList.toggle('insufficient', resources.stone < needS);
    }
}

function updateDaysUI() {
        if (!valDays) return;
        const nowWall = Date.now();
        if (t0 === null) { valDays.textContent = '1'; return; }
        const days = Math.max(1, Math.floor((nowWall - t0) / CYCLE_MS) + 1);
        valDays.textContent = String(days);
    }

    // Public-ish APIs for later game systems
    function setResources(next) {
        if (typeof next.wood === 'number') resources.wood = Math.max(0, Math.floor(next.wood));
        if (typeof next.stone === 'number') resources.stone = Math.max(0, Math.floor(next.stone));
        if (typeof next.gold === 'number') resources.gold = Math.max(0, Math.floor(next.gold));
        if (typeof next.tokens === 'number') resources.tokens = Math.max(0, Math.floor(next.tokens));
        updateResourceUI();
    }
    function addResource(kind, delta) {
        if (!Object.prototype.hasOwnProperty.call(resources, kind)) return;
        resources[kind] = Math.max(0, Math.floor((resources[kind] || 0) + (delta || 0)));
        updateResourceUI();
    }
    function setWaveLevel(v) {
        waveLevel = Math.max(0, Math.floor(v));
        updateResourceUI();
    }
    function incrementWaveLevel() {
        waveLevel = Math.floor(waveLevel) + 1;
        updateResourceUI();
    }

    // Expose for console testing and future systems
    try {
        window.GameAPI = Object.assign(window.GameAPI || {}, {
            setResources,
            addResource,
            setWaveLevel,
            incrementWaveLevel,
            // Held tuning API
            setHeldParams: (opts = {}) => {
                if (typeof opts.radius === 'number') heldOrbitRadiusPx = opts.radius;
                if (typeof opts.pivotX === 'number') heldPivotXPct = opts.pivotX;
                if (typeof opts.pivotY === 'number') heldPivotYPct = opts.pivotY;
                if (typeof opts.offsetX === 'number') heldOffsetXPx = opts.offsetX;
                if (typeof opts.offsetY === 'number') heldOffsetYPx = opts.offsetY;
                ensurePlayerHeldLayer();
                return {
                    radius: heldOrbitRadiusPx,
                    pivotX: heldPivotXPct,
                    pivotY: heldPivotYPct,
                    offsetX: heldOffsetXPx,
                    offsetY: heldOffsetYPx,
                };
            },
            setHeldAngleOffset: (deg) => { if (typeof deg === 'number') heldAngleOffsetDeg = deg; ensurePlayerHeldLayer(); return heldAngleOffsetDeg; },
            nudgeHeldAngleOffset: (d = 0) => { heldAngleOffsetDeg += d; ensurePlayerHeldLayer(); return heldAngleOffsetDeg; },
            getHeldParams: () => ({
                radius: heldOrbitRadiusPx,
                pivotX: heldPivotXPct,
                pivotY: heldPivotYPct,
                offsetX: heldOffsetXPx,
                offsetY: heldOffsetYPx,
                angleOffset: heldAngleOffsetDeg,
            }),
            nudgeHeldPivot: (dx = 0, dy = 0) => {
                heldPivotXPct += dx;
                heldPivotYPct += dy;
                ensurePlayerHeldLayer();
                return { pivotX: heldPivotXPct, pivotY: heldPivotYPct };
            },
            setHeldRadius: (r) => { if (typeof r === 'number') heldOrbitRadiusPx = r; ensurePlayerHeldLayer(); return heldOrbitRadiusPx; },
        });
    } catch (e) { /* ignore */ }

    // No auto-detection of segments per repeat; using constant TIMEBAR_SEGMENTS_PER_REPEAT for stability

    // --- Inventory selection (1-7 hotkeys when in combat mode) ---
    let selectedInvIndex = 0; // 0..6
    function setSelectedInventory(index) {
        if (!inventory) return;
        const slots = inventory.querySelectorAll('.inv-slot');
        const clamped = Math.max(0, Math.min(slots.length - 1, index));
        slots.forEach((el, i) => {
            if (i === clamped) el.classList.add('selected');
            else el.classList.remove('selected');
        });
        selectedInvIndex = clamped;
        equipFromSelected();
    }

    // --- Build selection (1-9 hotkeys when in build mode) ---
    function setSelectedBuild(index) {
        if (!buildMenu) return;
        // Map hotkeys 1..9 to the first 9 build slots EXCLUDING harvester and stash
        const all = Array.from(buildMenu.querySelectorAll('.build-slot'));
        const filtered = all.filter(el => !el.classList.contains('harvester') && !el.classList.contains('stash'));
        // Clear all highlights
        all.forEach(el => el.classList.remove('selected'));
        // Clamp to available filtered slots and 9 max
        const maxIdx = Math.min(8, Math.max(0, filtered.length - 1));
        const clamped = Math.max(0, Math.min(maxIdx, index));
        selectedBuildIndex = clamped;
        if (filtered[clamped]) filtered[clamped].classList.add('selected');
    }

    // Mode helpers
    function setMode(next) {
        const nextMode = (next === 'build') ? 'build' : 'combat';
        mode = nextMode;
        if (modeToggle) modeToggle.dataset.mode = nextMode;
        // Update highlights to reflect active mode
        if (nextMode === 'build') {
            // Remove inventory highlight focus look but keep state
            const invSlots = inventory ? inventory.querySelectorAll('.inv-slot') : [];
            invSlots.forEach((el, i) => {
                if (i === selectedInvIndex) el.classList.add('selected'); // keep visual; could also dim if desired
            });
            setSelectedBuild(selectedBuildIndex);
            // Swap to build-mode hands art and cache-bust so recent edits load immediately
            heldHandsSrc = `${BUILD_MODE_HANDS_SRC}?v=${Date.now()}`;
            heldOffsetXPx = HELD_OFFSET_BUILD_X_PX;
            heldOffsetYPx = HELD_OFFSET_BUILD_Y_PX;
            // Use the same container aspect as pickaxe so visual size matches
            curToolW = COMBAT_TOOL_W; curToolH = COMBAT_TOOL_H;
            heldPivotXPct = BUILD_PIVOT_X_PCT; heldPivotYPct = BUILD_PIVOT_Y_PCT;
            // Rotate build-hands sprite by exactly 90Â° clockwise relative to the mouse
            heldAngleOffsetDeg = 90;
            // Increase orbit radius slightly in build mode
            _orbitRadiusBeforeModeSwap = heldOrbitRadiusPx;
            heldOrbitRadiusPx = Math.round((_orbitRadiusBeforeModeSwap || 0) + BUILD_EXTRA_ORBIT_RADIUS_PX);
            ensurePlayerHeldLayer();
        } else {
            // Clear build selection highlight if any
            const bSlots = buildMenu ? buildMenu.querySelectorAll('.build-slot') : [];
            bSlots.forEach(el => el.classList.remove('selected'));
            // Cancel any active placement when leaving build mode
            try { cancelPlacement(); } catch (e) { /* ignore */ }
            // Restore equipped hands art and offsets for combat mode
            heldOffsetXPx = HELD_OFFSET_COMBAT_X_PX;
            heldOffsetYPx = HELD_OFFSET_COMBAT_Y_PX;
            // Use combat tool intrinsic aspect and pivot
            curToolW = COMBAT_TOOL_W; curToolH = COMBAT_TOOL_H;
            heldPivotXPct = COMBAT_PIVOT_X_PCT; heldPivotYPct = COMBAT_PIVOT_Y_PCT;
            // Combat tools (e.g., pickaxe) require a 90Â° angle offset to face the mouse
            heldAngleOffsetDeg = 90;
            // Restore orbit radius from before entering build mode
            if (_orbitRadiusBeforeModeSwap !== null) {
                heldOrbitRadiusPx = _orbitRadiusBeforeModeSwap;
                _orbitRadiusBeforeModeSwap = null;
            }
            equipFromSelected();
        }
    }

    // Equip held sprite from the currently selected slot
    function equipFromSelected() {
        const itemId = inventorySlots[selectedInvIndex];
        if (itemId && ITEMS[itemId]) {
            heldHandsSrc = ITEMS[itemId].hands;
        } else {
            heldHandsSrc = '';
        }
        ensurePlayerHeldLayer();
    }

    function buildTiles() {
        tilesEl.innerHTML = '';
        tiles = [];
        computeTileSizeAndGrid();
        // Create a fixed grid that covers the viewport with symmetric buffer
        const colsVisible = Math.ceil(gameMap.clientWidth / tileSize);
        const rowsVisible = Math.ceil(gameMap.clientHeight / tileSize);
        for (let r = -BUFFER; r < rowsVisible + BUFFER; r++) {
            for (let c = -BUFFER; c < colsVisible + BUFFER; c++) {
                const t = document.createElement('div');
                t.className = 'tile';
                t.style.left = `${c * tileSize}px`;
                t.style.top = `${r * tileSize}px`;
                t.dataset.row = String(r);
                t.dataset.col = String(c);
                // Set default grass texture
                t.style.backgroundImage = `url('${GRASS_SRC}')`;
                tilesEl.appendChild(t);
                tiles.push(t);
            }
        }
    }

    // Calibrate the seam position by sampling the texture to find the gold/purple split
    function calibrateTimebarSeam() {
        if (!timebar || !timebarTexImg) return;
        const barW = timebar.clientWidth || 0;
        const barH = timebar.clientHeight || 0;
        if (!barW || !barH || !timebarTexW || !timebarTexH) return;
        // Build a single-repeat canvas at scaled size
        const N = TIMEBAR_SEGMENTS_PER_REPEAT; // needed to compute one segment width for orientation fix
        const desiredVisibleSegments = Math.max(TIMEBAR_VISIBLE_SEGMENTS_MIN, Math.min(TIMEBAR_VISIBLE_SEGMENTS_MAX, TIMEBAR_VISIBLE_SEGMENTS_TARGET));
        const repeatW = timebarRepeatW || Math.max(2, barW * (N / desiredVisibleSegments));
        if (repeatW < 2) return;
        const cvs = document.createElement('canvas');
        cvs.width = Math.max(2, Math.round(repeatW));
        cvs.height = barH;
        const ctx = cvs.getContext('2d', { willReadFrequently: true });
        // Draw the texture scaled to the same size CSS uses for one repeat
        ctx.drawImage(timebarTexImg, 0, 0, timebarTexW, timebarTexH, 0, 0, cvs.width, cvs.height);
        // Sample the center row to locate seam by color change from purple-ish to gold-ish
        const y = Math.floor(barH / 2);
        const imgData = ctx.getImageData(0, y, cvs.width, 1).data;
        let bestIndex = 0;
        let bestScore = -Infinity;
        for (let x = 1; x < cvs.width; x++) {
            const i0 = (x - 1) * 4;
            const i1 = x * 4;
            const r0 = imgData[i0], g0 = imgData[i0 + 1], b0 = imgData[i0 + 2];
            const r1 = imgData[i1], g1 = imgData[i1 + 1], b1 = imgData[i1 + 2];
            // Heuristic: gold is high R and G, low B; purple is high B/R, low G
            const goldScore1 = r1 + g1 - 1.5 * b1;
            const purpleScore0 = b0 + r0 - 1.2 * g0;
            const score = goldScore1 + purpleScore0; // transition from purple (left) to gold (right)
            if (score > bestScore) {
                bestScore = score;
                bestIndex = x;
            }
        }
        // bestIndex is the seam location within one repeat
        // Determine orientation around seam
        const iL = Math.max(0, (bestIndex - 1)) * 4;
        const iR = Math.min(cvs.width - 1, bestIndex) * 4;
        const rL = imgData[iL], gL = imgData[iL + 1], bL = imgData[iL + 2];
        const rR = imgData[iR], gR = imgData[iR + 1], bR = imgData[iR + 2];
        const purpleScoreL = bL + rL - 1.2 * gL;
        const goldScoreR = rR + gR - 1.5 * bR;
        timebarSeamLeftIsPurple = purpleScoreL >= goldScoreR;
        // Enforce orientation: if left of seam is not purple, move to the next adjacent seam (one segment width)
        if (!timebarSeamLeftIsPurple) {
            const segW = Math.max(1, Math.round(cvs.width / N));
            bestIndex = (bestIndex + segW) % cvs.width;
            timebarSeamLeftIsPurple = true;
        }
        // Store calibrated seam index at the scaled repeat resolution
        timebarSeamIndexInRepeat = Math.round(bestIndex);
        // Compute offset such that the seam aligns to the bar center
        const centerX = barW * 0.5;
        const centerMod = ((centerX % repeatW) + repeatW) % repeatW;
        timebarSeamOffsetPx = Math.round(bestIndex - centerMod);
        // Force an immediate update to apply the new alignment
        try { updateTimebar(performance.now()); } catch (e) { /* ignore */ }
    }

    function updateTilesPosition() {
        // Calculate world dimensions first
        const viewW = gameMap.clientWidth;
        const viewH = gameMap.clientHeight;
        const worldW = WORLD_COLS * tileSize;
        const worldH = WORLD_ROWS * tileSize;
        
        // Translate tiles container by the modulo of world offsets to create infinite tiling effect
        let offsetX = -((worldX % tileSize) + tileSize) % tileSize;
        let offsetY = -((worldY % tileSize) + tileSize) % tileSize;
        
        // No tile layer shifting - keep OOB tiles in their natural positions
        const shiftX = 0;
        const shiftY = 0;

        // Round to whole pixels to avoid 1px gaps on some devices
        offsetX = Math.round(offsetX);
        offsetY = Math.round(offsetY);
        tilesEl.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0)`;
        // Translate entities layer by camera world offset so world-positioned nodes render correctly
        if (entitiesEl) {
            entitiesEl.style.transform = `translate3d(${-worldX}px, ${-worldY}px, 0)`;
        }
        // Landing preview: render normal grass and skip OOB work entirely
        if (!gameStarted) {
            for (const t of tiles) {
                if (!t) continue;
                try { if (t.classList) t.classList.remove('oob'); } catch (e) { /* ignore */ }
                if (t.style.display !== 'block') t.style.display = 'block';
                if (t.style.backgroundImage !== `url("${GRASS_SRC}")`) {
                    t.style.backgroundImage = `url('${GRASS_SRC}')`;
                }
                t.style.backgroundColor = 'transparent';
            }
            return;
        }

        // World rectangle's top-left relative to screen = (-worldX, -worldY) plus our layer shift
        const worldLeftF = -worldX + shiftX;   // float-precise for masks/overlays
        const worldTopF = -worldY + shiftY;    // float-precise for masks/overlays
        const worldLeft = Math.round(worldLeftF); // rounded for debug rect only
        const worldTop = Math.round(worldTopF);   // rounded for debug rect only
        if (debugBounds) {
            debugBounds.style.left = `${worldLeft}px`;
            debugBounds.style.top = `${worldTop}px`;
            debugBounds.style.width = `${worldW}px`;
            debugBounds.style.height = `${worldH}px`;
        }

        // Determine the world tile index for the top-left grid tile (integer, can be negative when camera beyond edge)
        const baseCol = Math.floor(worldX / tileSize);
        const baseRow = Math.floor(worldY / tileSize);

        // Check if we're at world boundaries
        const maxX = Math.max(0, worldW - viewW);
        const maxY = Math.max(0, worldH - viewH);
        const atLeftEdge = worldX <= 0.5;
        const atRightEdge = worldX >= maxX - 0.5;
        const atTopEdge = worldY <= 0.5;
        const atBottomEdge = worldY >= maxY - 0.5;

        // Update each tile's texture based on world bounds
        let oobCount = 0;
        // Compute player-centered bound in world pixels (reuse existing viewW/viewH)
        const viewW_px = viewW;
        const viewH_px = viewH;
        const playerWorldX = worldX + viewW_px / 2;
        const playerWorldY = worldY + viewH_px / 2;
        const boundX = (BOUND_SNAP_MODE === 'ceil')
            ? Math.ceil(playerWorldX / tileSize) * tileSize
            : Math.floor(playerWorldX / tileSize) * tileSize;
        const boundY = (BOUND_SNAP_MODE === 'ceil')
            ? Math.ceil(playerWorldY / tileSize) * tileSize
            : Math.floor(playerWorldY / tileSize) * tileSize;

        for (const t of tiles) {
            const gridC = parseInt(t.dataset.col, 10);
            const gridR = parseInt(t.dataset.row, 10);

            // Compute this grid tile's world pixel origin
            // worldX/Y are the top-left of the viewport within the world.
            const tileWorldX = worldX + gridC * tileSize;
            const tileWorldY = worldY + gridR * tileSize;

            // Robust OOB check using integer tile indices to avoid subpixel flicker
            const tileIndexCol = baseCol + gridC;
            const tileIndexRow = baseRow + gridR;
            const inCols = (tileIndexCol >= 0 && tileIndexCol < WORLD_COLS);
            const inRows = (tileIndexRow >= 0 && tileIndexRow < WORLD_ROWS);
            const isOOB = !(inCols && inRows);

            if (isOOB) {
                t.classList.add('oob');
                oobCount++;
                if (DEBUG_SHOW_OOB_TILES) {
                    // Visualize OOB tiles as magenta blocks for debugging
                    if (t.style.display !== 'block') t.style.display = 'block';
                    t.style.backgroundImage = 'none';
                    t.style.backgroundColor = 'rgba(255, 0, 255, 0.6)';
                } else {
                    // Show OOB tiles with a distinct grass texture instead of hiding them
                    if (t.style.display !== 'block') t.style.display = 'block';
                    if (t.style.backgroundImage !== `url("${GRASS_OOB_SRC}")`) {
                        t.style.backgroundImage = `url('${GRASS_OOB_SRC}')`;
                    }
                    t.style.backgroundColor = 'transparent';
                }
            } else {
                t.classList.remove('oob');
                if (t.style.display !== 'block') t.style.display = 'block';
                // Ensure correct texture
                if (t.style.backgroundImage !== `url("${GRASS_SRC}")`) {
                    t.style.backgroundImage = `url('${GRASS_SRC}')`;
                }
                t.style.backgroundColor = 'transparent';
            }
        }
        
        // Debug: log OOB status occasionally
        if (Math.random() < 0.01) { // ~1% of frames
            console.log(`OOB Debug: ${oobCount} total tiles, tiles array length: ${tiles.length}`);
            console.log(`World position: (${worldX.toFixed(1)}, ${worldY.toFixed(1)}), Base tile: (${baseCol}, ${baseRow})`);
        }

        // Update OOB viewport mask (four regions strictly OUTSIDE the world rect)
        if (oobMask && oobTop && oobRight && oobBottom && oobLeft) {
            const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
            // Half-open pixel convention: world area = [ix0_in, ix1_in) x [iy0_in, iy1_in)
            // Use ceil for min edges and floor for max edges to avoid 1px overlaps/gaps
            const ix0_in = clamp(Math.ceil(worldLeftF), 0, viewW);
            const iy0_in = clamp(Math.ceil(worldTopF), 0, viewH);
            const ix1_in = clamp(Math.floor(worldLeftF + worldW), 0, viewW);
            const iy1_in = clamp(Math.floor(worldTopF + worldH), 0, viewH);
            // top region: from top to iy0_in
            oobTop.style.left = `0px`;
            oobTop.style.top = `0px`;
            oobTop.style.width = `${viewW}px`;
            oobTop.style.height = `${Math.max(0, iy0_in)}px`;
            // bottom region: from iy1_in to bottom
            oobBottom.style.left = `0px`;
            oobBottom.style.top = `${iy1_in}px`;
            oobBottom.style.width = `${viewW}px`;
            oobBottom.style.height = `${Math.max(0, viewH - iy1_in)}px`;
            // left region: from ix0_in (left gap)
            oobLeft.style.left = `0px`;
            oobLeft.style.top = `${iy0_in}px`;
            oobLeft.style.width = `${Math.max(0, ix0_in)}px`;
            oobLeft.style.height = `${Math.max(0, iy1_in - iy0_in)}px`;
            // right region: from ix1_in (right gap)
            oobRight.style.left = `${ix1_in}px`;
            oobRight.style.top = `${iy0_in}px`;
            oobRight.style.width = `${Math.max(0, viewW - ix1_in)}px`;
            oobRight.style.height = `${Math.max(0, iy1_in - iy0_in)}px`;
        }

        // Update wall overlay strips OUTSIDE the world rectangle (OOB side)
        if (wallOverlay && wallTop && wallRight && wallBottom && wallLeft) {
            const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
            const wallThick = Math.max(8, Math.round(tileSize * 1.0)); // kept for min sizes

            // World rect intersection with viewport using the same half-open convention
            const ix0 = clamp(Math.ceil(worldLeftF), 0, viewW);
            const ix1 = clamp(Math.floor(worldLeftF + worldW), 0, viewW);
            const iy0 = clamp(Math.ceil(worldTopF), 0, viewH);
            const iy1 = clamp(Math.floor(worldTopF + worldH), 0, viewH);
            const spanW = Math.max(0, ix1 - ix0); // visible width of world rect
            const spanH = Math.max(0, iy1 - iy0); // visible height of world rect

            // TOP band: prefer OOB side; if no OOB space (iy0==0), draw inside
            if (spanW > 0) {
                const t = wallThick;
                if (iy0 > 0) {
                    const h = Math.min(t, iy0);
                    wallTop.style.left = `${ix0}px`;
                    wallTop.style.top = `${iy0 - h}px`;
                    wallTop.style.width = `${spanW}px`;
                    wallTop.style.height = `${h}px`;
                    wallTop.style.display = 'block';
                } else {
                    const h = t;
                    wallTop.style.left = `${ix0}px`;
                    wallTop.style.top = `${iy0}px`;
                    wallTop.style.width = `${spanW}px`;
                    wallTop.style.height = `${h}px`;
                    wallTop.style.display = 'block';
                }
            } else {
                wallTop.style.display = 'none';
            }

            // BOTTOM band: prefer OOB side; if no OOB space (iy1==viewH), draw inside
            if (spanW > 0) {
                const t = wallThick;
                const space = viewH - iy1;
                if (space > 0) {
                    const h = Math.min(t, space);
                    wallBottom.style.left = `${ix0}px`;
                    wallBottom.style.top = `${iy1}px`;
                    wallBottom.style.width = `${spanW}px`;
                    wallBottom.style.height = `${h}px`;
                    wallBottom.style.display = 'block';
                } else {
                    const h = t;
                    wallBottom.style.left = `${ix0}px`;
                    wallBottom.style.top = `${iy1 - h}px`;
                    wallBottom.style.width = `${spanW}px`;
                    wallBottom.style.height = `${h}px`;
                    wallBottom.style.display = 'block';
                }
            } else {
                wallBottom.style.display = 'none';
            }

            // LEFT band: prefer OOB side; if no OOB space (ix0==0), draw inside
            if (spanH > 0) {
                const t = wallThick;
                if (ix0 > 0) {
                    const w = Math.min(t, ix0);
                    wallLeft.style.left = `${ix0 - w}px`;
                    wallLeft.style.top = `${iy0}px`;
                    wallLeft.style.width = `${w}px`;
                    wallLeft.style.height = `${spanH}px`;
                    wallLeft.style.display = 'block';
                } else {
                    const w = t;
                    wallLeft.style.left = `${ix0}px`;
                    wallLeft.style.top = `${iy0}px`;
                    wallLeft.style.width = `${w}px`;
                    wallLeft.style.height = `${spanH}px`;
                    wallLeft.style.display = 'block';
                }
            } else {
                wallLeft.style.display = 'none';
            }

            // RIGHT band: prefer OOB side; if no OOB space (ix1==viewW), draw inside
            if (spanH > 0) {
                const t = wallThick;
                const space = viewW - ix1;
                if (space > 0) {
                    const w = Math.min(t, space);
                    wallRight.style.left = `${ix1}px`;
                    wallRight.style.top = `${iy0}px`;
                    wallRight.style.width = `${w}px`;
                    wallRight.style.height = `${spanH}px`;
                    wallRight.style.display = 'block';
                } else {
                    const w = t;
                    wallRight.style.left = `${ix1 - w}px`;
                    wallRight.style.top = `${iy0}px`;
                    wallRight.style.width = `${w}px`;
                    wallRight.style.height = `${spanH}px`;
                    wallRight.style.display = 'block';
                }
            } else {
                wallRight.style.display = 'none';
            }
        }

        // Position crosshair lines at TRUE world rectangle edges (no player-side snapping)
        if (crosshair && boundH && boundV) {
            const topY = Math.round(-worldY);            // world top edge in screen space
            const bottomY = Math.round(-worldY + worldH); // world bottom edge in screen space
            const leftX = Math.round(-worldX);           // world left edge in screen space
            const rightX = Math.round(-worldX + worldW);  // world right edge in screen space

            // Choose visible horizontal edge: prefer bottom if visible, else top; otherwise hide
            if (bottomY >= 0 && bottomY <= viewH) {
                boundH.style.top = `${bottomY}px`;
                boundH.style.left = `0px`;
                boundH.style.width = `${viewW}px`;
                boundH.style.display = 'block';
            } else if (topY >= 0 && topY <= viewH) {
                boundH.style.top = `${topY}px`;
                boundH.style.left = `0px`;
                boundH.style.width = `${viewW}px`;
                boundH.style.display = 'block';
            } else {
                boundH.style.display = 'none';
            }

            // Choose visible vertical edge: prefer right if visible, else left; otherwise hide
            if (rightX >= 0 && rightX <= viewW) {
                boundV.style.left = `${rightX}px`;
                boundV.style.top = `0px`;
                boundV.style.height = `${viewH}px`;
                boundV.style.display = 'block';
            } else if (leftX >= 0 && leftX <= viewW) {
                boundV.style.left = `${leftX}px`;
                boundV.style.top = `0px`;
                boundV.style.height = `${viewH}px`;
                boundV.style.display = 'block';
            } else {
                boundV.style.display = 'none';
            }

            crosshair.style.display = DEBUG_SHOW_BOUNDS ? 'block' : 'none';
        }

        // Update HUD only during gameplay
        if (gameStarted && debugHud) {
            debugHud.textContent = `worldX=${worldX.toFixed(1)} worldY=${worldY.toFixed(1)} | baseCol=${baseCol} baseRow=${baseRow} | OOB tiles in grid=${oobCount} | F1 OOB:${DEBUG_SHOW_OOB_TILES ? 'ON' : 'OFF'} F2 Bounds:${DEBUG_SHOW_BOUNDS ? 'ON' : 'OFF'} | snap=${BOUND_SNAP_MODE}`;
            debugHud.style.whiteSpace = 'pre-line';
            debugHud.style.display = 'block';
        } else if (debugHud) {
            debugHud.style.display = 'none';
        }
    }

    // Rebuild tiles on resize
    window.addEventListener('resize', () => {
        buildTiles();
        updateTilesPosition();
        ensureEntitiesLayer();
        layoutNatureNodes();
        updateMinimapSize();
        updateMinimapPosition();
        updateTimebarSizeAndPos();
        updateHealthbarSizeAndPos();
        updateResourcePanelSizeAndPos();
        updateInventoryLayout();
        updateBuildMenuLayout();
        // Ensure handheld visuals persist across resizes
        renderInventory();
        wireInventorySlots();
        wireBuildMenuInteractions();
        ensurePlayerHeldLayer();
        // Re-layout buildings (tile size may have changed)
        layoutBuildings();
        // Recompute timebar positions immediately after resize
        updateTimebar(performance.now());
        updateHealthUI();
        updateResourceUI();
        // Update placement ghost overlays on resize
        try {
            if (placingActive) {
                setEdgeOverlaysVisible(true);
                updateBuildEdgeOverlays();
                const _sz = getGridSizeForType(placingKind || 'wall');
                rebuildGhostCells(_sz.width, _sz.height);
            }
        } catch (e) { /* ignore */ }
    });

    function recomputeInputDir() {
        let x = 0, y = 0;
        if (keys.w) y -= 1;
        if (keys.s) y += 1;
        if (keys.a) x -= 1;
        if (keys.d) x += 1;
        if (x === 0 && y === 0) {
            inputDir.x = 0; inputDir.y = 0;
            return;
        }
        const len = Math.hypot(x, y);
        inputDir.x = x / len;
        inputDir.y = y / len;
    }

    // Helper: are we typing into a form control/contenteditable?
    function isTypingTarget(el) {
        if (!el) return false;
        const t = el.tagName;
        if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return true;
        return !!el.isContentEditable;
    }

    // Handle keydown events
    window.addEventListener('keydown', (e) => {
        // Do not handle game hotkeys while on landing or while typing in inputs
        if (!gameStarted || document.body.classList.contains('landing-active') || isTypingTarget(e.target)) {
            return;
        }
        const key = e.key.toLowerCase();
        if (keys.hasOwnProperty(key)) {
            const beforeAny = (keys.w || keys.a || keys.s || keys.d);
            keys[key] = true;
            recomputeInputDir();
            const afterAny = (keys.w || keys.a || keys.s || keys.d);
            if (afterAny) {
                // Cancel glide when input resumes
                glideActive = false;
            }
            e.preventDefault();
        }

        // Debug hotkeys
        if (e.key === 'F1') {
            DEBUG_SHOW_OOB_TILES = !DEBUG_SHOW_OOB_TILES;
            console.log(`[Debug] DEBUG_SHOW_OOB_TILES = ${DEBUG_SHOW_OOB_TILES}`);
            e.preventDefault();
        } else if (e.key === 'F2') {
            DEBUG_SHOW_BOUNDS = !DEBUG_SHOW_BOUNDS;
            console.log(`[Debug] DEBUG_SHOW_BOUNDS = ${DEBUG_SHOW_BOUNDS}`);
            // apply immediately
            if (debugBounds) debugBounds.style.display = DEBUG_SHOW_BOUNDS ? 'block' : 'none';
            if (crosshair) crosshair.style.display = DEBUG_SHOW_BOUNDS ? 'block' : 'none';
            e.preventDefault();
        } else if (e.key === 'F3') {
            // Toggle Admin Console visibility
            if (adminConsole) {
                const visible = adminConsole.style.display !== 'none';
                adminConsole.style.display = visible ? 'none' : 'grid';
                if (!visible) { try { updateAdminConsoleLayout(); } catch (e) { /* ignore */ } }
            }
            e.preventDefault();
        } else if (key === 'r') {
            // Rotate ghost 90 degrees when placing ONLY the melee tower
            if (placingActive && placingKind === 'melee') {
                placingYawDeg = (placingYawDeg + 90) % 360;
                updateGhostRotation();
                e.preventDefault();
            }
        } else if (e.key === 'F6') {
            // Jump to NIGHT (around 80s into cycle)
            const nowWall = Date.now();
            t0 = nowWall - 80_000;
            updateWorldTOD(nowWall);
            const st = getCycleState(nowWall);
            console.log(`[TOD] Jumped to NIGHT test. phase=${st.phaseName} nightAlpha=${st.nightAlpha.toFixed(2)} s=${st.seconds.toFixed(1)}`);
            e.preventDefault();
        } else if (e.key === 'F7') {
            // Jump to DAY start (10s)
            const nowWall = Date.now();
            t0 = nowWall; // s=0, start of day in no-fade schedule
            updateWorldTOD(nowWall);
            const st = getCycleState(nowWall);
            console.log(`[TOD] Jumped to DAY start. phase=${st.phaseName} nightAlpha=${st.nightAlpha.toFixed(2)} s=${st.seconds.toFixed(1)}`);
            e.preventDefault();
        } else if (key === 'n') {
            // Quick test: force NIGHT now
            const nowWall = Date.now();
            t0 = nowWall - 80_000;
            updateWorldTOD(nowWall);
            const st = getCycleState(nowWall);
            console.log(`[TOD] (n) Forced NIGHT. phase=${st.phaseName} nightAlpha=${st.nightAlpha.toFixed(2)} s=${st.seconds.toFixed(1)}`);
            e.preventDefault();
        } else if (key === 'm') {
            // Quick test: force DAY start now
            const nowWall = Date.now();
            t0 = nowWall; // s=0, start of day in no-fade schedule
            updateWorldTOD(nowWall);
            const st = getCycleState(nowWall);
            console.log(`[TOD] (m) Forced DAY start. phase=${st.phaseName} nightAlpha=${st.nightAlpha.toFixed(2)} s=${st.seconds.toFixed(1)}`);
            e.preventDefault();
        } else if (key === 'q') {
            // Toggle between combat and build modes
            setMode(mode === 'build' ? 'combat' : 'build');
            e.preventDefault();
        } else if (/^[1-9]$/.test(e.key)) {
            // Hotkeys: route based on mode
            const n = parseInt(e.key, 10);
            if (mode === 'build') {
                // Build hotkeys 1..9 => first 9 build slots (excludes harvester/stash and others)
                setSelectedBuild(n - 1); // 0..8
            } else {
                // Combat: Inventory hotkeys 1..7
                if (n <= 7) setSelectedInventory(n - 1);
            }
            e.preventDefault();
        }
    });

    // Handle keyup events
    window.addEventListener('keyup', (e) => {
        // Do not handle game hotkeys while on landing or while typing in inputs
        if (!gameStarted || document.body.classList.contains('landing-active') || isTypingTarget(e.target)) {
            return;
        }
        const key = e.key.toLowerCase();
        if (keys.hasOwnProperty(key)) {
            keys[key] = false;
            const hadInput = (inputDir.x !== 0 || inputDir.y !== 0);
            // Store last direction before clearing
            if (hadInput) {
                lastMoveDir.x = inputDir.x;
                lastMoveDir.y = inputDir.y;
            }
            recomputeInputDir();
            const anyNow = (keys.w || keys.a || keys.s || keys.d);
            if (!anyNow && hadInput) {
                // Start glide
                glideActive = true;
                glideEndTime = performance.now() + GLIDE_DURATION_MS;
                glideStartSpeedPps = baseSpeedPps * GLIDE_START_MULT;
            }
            e.preventDefault();
        }
    });

    // Game loop (time-based)
    function gameLoop() {
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTimestamp) / 1000); // clamp to 50ms
        lastTimestamp = now;

        // Recompute input every frame to avoid any missed key events or focus quirks
        recomputeInputDir();

        // Determine velocity
        let vx = 0, vy = 0;
        const anyInput = (inputDir.x !== 0 || inputDir.y !== 0);
        if (anyInput) {
            vx = inputDir.x * baseSpeedPps;
            vy = inputDir.y * baseSpeedPps;
            lastMoveDir.x = inputDir.x;
            lastMoveDir.y = inputDir.y;
            glideActive = false;
        } else if (glideActive) {
            const t = Math.max(0, glideEndTime - now) / GLIDE_DURATION_MS; // 1..0
            if (t <= 0) {
                glideActive = false;
            } else {
                // easeOutQuad
                const factor = 1 - (1 - t) * (1 - t);
                const speed = glideStartSpeedPps * factor;
                vx = lastMoveDir.x * speed;
                vy = lastMoveDir.y * speed;
            }
        }

        // Player-centric movement and camera follow with sharp edge
        const viewW = gameMap.clientWidth;
        const viewH = gameMap.clientHeight;
        const worldW = WORLD_COLS * tileSize;
        const worldH = WORLD_ROWS * tileSize;
        const maxX = Math.max(0, worldW - viewW);
        const maxY = Math.max(0, worldH - viewH);

        // 1) Predict player move in world space (raw desired move)
        const desiredPlayerX = playerWorldX + vx * dt;
        const desiredPlayerY = playerWorldY + vy * dt;
        // Clamp player by TILE-CENTER bounds so the player's center never crosses into the void.
        // This ensures you cannot walk a tile into the OOB: the player stays at least half a tile inside.
        const minPX = Math.min(worldW, Math.max(0, tileSize * 0.5));
        const maxPX = Math.max(0, Math.max(tileSize * 0.5, worldW - tileSize * 0.5));
        const minPY = Math.min(worldH, Math.max(0, tileSize * 0.5));
        const maxPY = Math.max(0, Math.max(tileSize * 0.5, worldH - tileSize * 0.5));
        const clampedPlayerX = Math.max(minPX, Math.min(maxPX, desiredPlayerX));
        const clampedPlayerY = Math.max(minPY, Math.min(maxPY, desiredPlayerY));
        // Leftover is the attempt to move past the edge this frame
        const leftoverX = desiredPlayerX - clampedPlayerX;
        const leftoverY = desiredPlayerY - clampedPlayerY;

        // Commit player position with soft collision resolution against nature nodes
        const resolved = resolveSoftCollisions(clampedPlayerX, clampedPlayerY);
        playerWorldX = resolved.x;
        playerWorldY = resolved.y;

        // 2) Camera normally centers on player, plus any leftover to let the void encroach
        worldX = Math.round(playerWorldX - viewW / 2 + leftoverX);
        worldY = Math.round(playerWorldY - viewH / 2 + leftoverY);

        // 3) Keep player visually centered at all times
        player.style.transform = 'translate(-50%, -50%)';

        // Update tile layer offset
        updateTilesPosition();
        try { if (placingActive) updateBuildEdgeOverlays(); } catch (e) { /* ignore */ }

        // Update minimap dot position
        updateMinimapPosition();

        // Update time and day/night only if not paused
        if (!timePaused) {
            // Update time bar animation (scroll only; bar visuals unaffected by TOD)
            updateTimebar(now);
            // Update fullscreen world day/night overlay using wall clock
            updateWorldTOD(Date.now());
            // Update resource-derived readouts (days)
            updateDaysUI();
        }
        // Update swing animation, then update held orbit and apply transform
        updateSwing();
        updateHeldOrbit();
        ensurePlayerHeldLayer();

        requestAnimationFrame(gameLoop);
    }

    // --- Minimap helpers ---
    function updateMinimapSize() {
        if (!minimap) return;
        const sizePx = Math.max(3, 3 * tileSize);
        minimap.style.width = `${sizePx}px`;
        minimap.style.height = `${sizePx}px`;
    }

    function updateMinimapPosition() {
        if (!minimap || !minimapDot) return;
        const mapW = minimap.clientWidth;
        const mapH = minimap.clientHeight;
        const worldW = WORLD_COLS * tileSize;
        const worldH = WORLD_ROWS * tileSize;
        if (worldW <= 0 || worldH <= 0) return;
        // World-scaled: map player's absolute world position to minimap space
        const nx = Math.min(1, Math.max(0, playerWorldX / worldW));
        const ny = Math.min(1, Math.max(0, playerWorldY / worldH));
        const dotX = nx * mapW;
        const dotY = ny * mapH;
        minimapDot.style.left = `${Math.round(dotX)}px`;
        minimapDot.style.top = `${Math.round(dotY)}px`;
        // Make sure minimap is visible once initialized
        minimap.style.display = 'block';
    }

    // --- Time Bar helpers ---
    function updateTimebarSizeAndPos() {
        if (!timebar) return;
        // Target total width = exactly 3 tiles (background). Bar will sit inside with side protrusions.
        const totalW = Math.max(3, 3 * tileSize);
        const h = Math.max(8, Math.round(tileSize * 0.32)); // slightly thinner bar
        timebar.style.height = `${h}px`;
        // Align left with minimap (which uses left: 12px) and place above it
        const minimapLeft = 12; // px
        const gap = Math.max(14, Math.round(tileSize * 0.5));
        const bottomVal = 12 + (3 * tileSize) + gap;
        timebar.style.left = `${minimapLeft}px`;
        timebar.style.bottom = `${bottomVal}px`;
        // Ensure the fill uses the repeating PNG texture
        if (timebarFill) {
            timebarFill.style.backgroundImage = "url('assets/ui/ui-time-bar.png')";
            timebarFill.style.backgroundRepeat = 'repeat-x';
            // backgroundSize is set below once bar width is known
        }
        timebar.style.display = 'block';

        // Background box: slightly larger and protruding beyond bar edges
        if (timebarBg) {
            // Make left/right protrusions smaller and top/bottom protrusions larger
            const protrudeX = Math.max(4, Math.round(h * 0.2));
            const protrudeY = Math.max(10, Math.round(h * 0.6));
            // Background is the full 3 tiles wide
            timebarBg.style.width = `${totalW}px`;
            timebarBg.style.height = `${h + protrudeY}px`;
            timebarBg.style.left = `${minimapLeft}px`;
            // Center vertically around the bar by offsetting half the vertical protrusion
            timebarBg.style.bottom = `${bottomVal - Math.round(protrudeY * 0.5)}px`;
            timebarBg.style.display = 'block';

            // Now size and position the inner bar so left/right protrusions are reduced
            const rawBarW = Math.max(10, totalW - protrudeX * 2);
            // Use integer pixel width; no special multiple rounding for 2-segment layout
            const barW = Math.max(9, Math.round(rawBarW));
            timebar.style.width = `${barW}px`;
            timebar.style.left = `${minimapLeft + protrudeX}px`;
            // Visible segments constraint: clamp within [1, 3], target 2 by default
            if (timebarFill) {
                const N = TIMEBAR_SEGMENTS_PER_REPEAT;
                const desiredVisibleSegments = Math.max(TIMEBAR_VISIBLE_SEGMENTS_MIN, Math.min(TIMEBAR_VISIBLE_SEGMENTS_MAX, TIMEBAR_VISIBLE_SEGMENTS_TARGET));
                // repeat width for visible segments
                const repeatWVisible = barW * (N / desiredVisibleSegments);
                timebarRepeatW = Math.max(2, repeatWVisible);
                timebarFill.style.backgroundSize = `${timebarRepeatW.toFixed(4)}px 100%`;
                // Compute repeats-per-cycle so center->edge lasts exactly 60s at current TIMEBAR_SCROLL_MS
                const desiredSecondsCenterToEdge = 60;
                timebarRepeatsPerCycle = (barW * TIMEBAR_SCROLL_MS) / (2 * timebarRepeatW * desiredSecondsCenterToEdge * 1000);
                // Prepare sampling canvas for this layout
                prepareTimebarSample(Math.max(2, Math.round(timebarRepeatW)), h);
            }
        }

        // Ensure center tint exists above fill and below overlay/center line
        if (!timebarTintCenter) {
            timebarTintCenter = document.getElementById('timebar-tint-center');
            if (!timebarTintCenter) {
                const el = document.createElement('div');
                el.id = 'timebar-tint-center';
                el.setAttribute('aria-hidden', 'true');
                if (timebarCenter && timebar.contains(timebarCenter)) {
                    timebar.insertBefore(el, timebarCenter);
                } else {
                    timebar.appendChild(el);
                }
                timebarTintCenter = el;
            }
        }
        // Size center tint to center 50% band
        const barW2 = timebar.clientWidth || parseInt(timebar.style.width || '0', 10) || 0;
        if (timebarTintCenter && barW2 > 0) {
            const leftPx = Math.round(barW2 * 0.25);
            const centerPx = Math.round(barW2 * 0.50);
            timebarTintCenter.style.left = `${leftPx}px`;
            timebarTintCenter.style.width = `${centerPx}px`;
            timebarTintCenter.style.top = '0';
            timebarTintCenter.style.height = '100%';
            timebarTintCenter.style.position = 'absolute';
            timebarTintCenter.style.pointerEvents = 'none';
        }

        // Recalibrate seam after layout if possible
        calibrateTimebarSeam();
        // Arm overlay when all prerequisites are ready
        timebarOverlayArmed = !!(timebarRepeatW && timebarSampleCtx && timebarSeamOffsetPx !== null);
        if (timebarOverlayArmed) timebarOverlayArmedAt = performance.now();
    }

    // --- Health Bar helpers ---
    function updateHealthbarSizeAndPos() {
        if (!healthbar) return;
        // Match timebar vertical placement, bar slightly smaller (4.0 tiles long, 0.62 tiles thick)
        const totalW = Math.max(10, Math.round(4.0 * tileSize));
        const h = Math.max(8, Math.round(tileSize * 0.62));
        healthbar.style.height = `${h}px`;
        const minimapRight = 12; // symmetric to timebar left spacing
        const gap = Math.max(14, Math.round(tileSize * 0.5));
        // Align vertical position with build menu bottom edge
        const buildMenuBottom = Math.max(4, Math.round(tileSize * 0.5));
        // Backing and padding ratios (minimal black backing)
        const protrudeY = Math.max(6, Math.round(h * 0.35)); // was 0.50, reduce for slimmer top/bottom backing
        // Longer background (target ~4.75 tiles) for overall length while keeping a slim border
        const hbBgW = Math.max(totalW, Math.round(4.75 * tileSize));
        // Minimal padding for backing relative to bar height (slimmer look)
        const padX = Math.max(6, Math.round(h * 0.18));
        const padY = Math.max(3, Math.round(h * 0.18));
        // Inner bar width = background width minus horizontal padding
        const innerW = Math.max(10, hbBgW - padX * 2);
        // Position inner bar centered inside longer background
        healthbar.style.width = `${innerW}px`;
        healthbar.style.right = `${minimapRight + Math.round((hbBgW - innerW) / 2)}px`;
        // Vertically center inner bar with small top/bottom padding within the backing
        healthbar.style.bottom = `${buildMenuBottom + padY}px`;
        // Round inner bar corners subtly for a rectangular look
        const radiusInner = Math.max(4, Math.round(h * 0.25));
        healthbar.style.borderRadius = `${radiusInner}px`;
        healthbar.style.display = 'block';

        // Background box behind health bar with subtle side protrusions like timebar-bg
        if (healthbarBg) {
            // Background is longer than resource panel and extends beyond inner bar on both sides
            healthbarBg.style.width = `${hbBgW}px`;
            healthbarBg.style.height = `${h + padY * 2}px`;
            // Align right edges consistently with resource panel
            healthbarBg.style.right = `${minimapRight}px`;
            // Round corners subtly for the backing to keep rectangular shape
            const radius = Math.max(6, Math.round((h + padY * 2) * 0.25));
            healthbarBg.style.borderRadius = `${radius}px`;
            // Background bottom edge aligns with build menu bottom edge
            healthbarBg.style.bottom = `${buildMenuBottom}px`;
            healthbarBg.style.display = 'block';
            // Ensure inner bar width already set above; it is centered inside background
        }
    }

    function updateHealthUI() {
        if (!healthbar || !healthbarFill) return;
        const pct = Math.max(0, Math.min(1, playerHealth / PLAYER_MAX_HEALTH));
        healthbarFill.style.width = `${(pct * 100).toFixed(1)}%`;
        if (healthbar.hasAttribute('aria-valuenow')) {
            healthbar.setAttribute('aria-valuenow', String(Math.round(pct * 100)));
        }
        // Move the HEALTH label into the remaining (unfilled) part of the bar
        if (healthbarLabel) {
            const pad = 8; // fixed left padding
            healthbarLabel.style.left = `${pad}px`;
            healthbarLabel.style.right = 'auto';
        }
    }

    // Optional API to change health later
    function setHealth(value) {
        playerHealth = Math.max(0, Math.min(PLAYER_MAX_HEALTH, Math.round(value)));
        updateHealthUI();
    }

    // --- Time bar cycle and overlay ---
    const CYCLE_MS = 120_000; // 120s per full loop per user spec
    const TIMEBAR_SCROLL_MS = 240_000; // slower scroll so wider bands read as longer day/night (independent of world cycle)
    const SCROLL_REPEATS_PER_CYCLE = 3; // number of texture repeats per full cycle for visible motion
    const FADE_MS = 10_000;   // base fade segment size (10s) used in piecewise mapping
    let t0 = null; // anchor set post-layout; treat as 0 until anchored
    // Preserve world-day elapsed time across saves/loads
    let savedTodElapsedMs = null;

    // Smoothstep easing helper for 0..1
    function smooth01(t) { return t <= 0 ? 0 : t >= 1 ? 1 : (t * t * (3 - 2 * t)); }

    function getCycleState(nowMs) {
        // Schedule: 120s total with 10s sunrise and 10s sunset
        // 0â€“10s: sunrise (fade 1 -> 0)
        // 10â€“60s: day (0)
        // 60â€“70s: sunset (fade 0 -> 1)
        // 70â€“120s: night (1)
        const anchor = (t0 === null) ? nowMs : t0;
        const elapsed = ((nowMs - anchor) % CYCLE_MS + CYCLE_MS) % CYCLE_MS;
        const s = elapsed / 1000;
        const sunriseEnd = FADE_MS;           // 10s
        const dayEnd = 60_000;                // 60s mark
        const sunsetEnd = 70_000;             // 70s mark (10s after 60s)
        let phaseName = 'day';
        let nightAlpha = 0;
        if (elapsed < sunriseEnd) {
            // Sunrise: night -> day, eased
            const t = elapsed / FADE_MS; // 0..1
            const e = smooth01(t);
            nightAlpha = 1 - e;
            phaseName = 'sunrise';
        } else if (elapsed < dayEnd) {
            nightAlpha = 0;
            phaseName = 'day';
        } else if (elapsed < sunsetEnd) {
            // Sunset: day -> night, eased
            const t = (elapsed - dayEnd) / FADE_MS; // 0..1
            const e = smooth01(t);
            nightAlpha = e;
            phaseName = 'sunset';
        } else {
            nightAlpha = 1;
            phaseName = 'night';
        }
        return { elapsed, seconds: s, phaseName, nightAlpha };
    }

    let timebarT0 = null; // anchor for center-line movement

    function updateTimebar(nowMs) {
        if (!timebar) return;
        const anchor = (timebarT0 === null) ? nowMs : timebarT0;
        const progress = ((nowMs - anchor) % CYCLE_MS) / CYCLE_MS; // 0..1 over 120s

        // Move the white line (#timebar-center) from left (0%) to right (100%) over 120s, then loop
        if (timebarCenter) {
            // Keep transform: translateX(-50%) so 'left' marks the line's center
            const pct = (progress * 100);
            timebarCenter.style.left = `${pct.toFixed(3)}%`;
            timebarCenter.style.display = 'block';
        }

        // Ensure the fill remains static two-color (handled by CSS); no background scrolling
        if (timebarFill) {
            timebarFill.style.backgroundPosition = '0 0';
            if (timebarFill.style.willChange) timebarFill.style.willChange = '';
        }

        // Hide any night overlay inside the timebar UI
        if (timebarNight) {
            timebarNight.style.display = 'none';
            timebarNight.style.opacity = '0';
            timebarNightCurrentlyShown = false;
        }

        // Disable center tint overlay if present
        if (timebarTintCenter) {
            timebarTintCenter.style.opacity = '0';
        }
    }

    // --- World Time-of-Day overlay ---
    let SHOW_TOD_DEBUG = false; // toggle with F8
    // Smoothed world darkening to avoid flicker in twilight
    let _todAlpha = 0; // smoothed 0..1 darkness factor
    let _todLastMs = 0;
    // Night-warning UI and phase tracking
    let _lastTODPhaseName = null; // 'sunrise' | 'day' | 'sunset' | 'night'
    let _nightWarnEl = null;
    let _nightWarnTimer = null;
    function ensureNightWarningEl() {
        if (_nightWarnEl) return _nightWarnEl;
        const el = document.createElement('div');
        el.id = 'night-warning';
        el.style.position = 'absolute';
        el.style.left = '50%';
        // Between center and top of the screen
        el.style.top = '25%';
        el.style.transform = 'translateX(-50%)';
        el.style.color = '#fff';
        el.style.fontFamily = 'system-ui, sans-serif';
        el.style.fontSize = '18px';
        el.style.letterSpacing = '0.3px';
        el.style.textAlign = 'center';
        el.style.textShadow = '0 2px 6px rgba(0,0,0,0.6)';
        el.style.padding = '8px 12px';
        el.style.background = 'rgba(0,0,0,0.25)';
        el.style.borderRadius = '8px';
        el.style.zIndex = '9';
        el.style.pointerEvents = 'none';
        el.style.display = 'none';
        const parent = gameMap || document.body;
        parent.appendChild(el);
        _nightWarnEl = el;
        return el;
    }
    function showNightWarning() {
        const el = ensureNightWarningEl();
        el.textContent = 'Night is fast approaching, you should probably get to safety...';
        el.style.display = 'block';
        // Auto-hide after 6 seconds
        if (_nightWarnTimer) { clearTimeout(_nightWarnTimer); _nightWarnTimer = null; }
        _nightWarnTimer = setTimeout(() => { try { hideNightWarning(); } catch (e) { /* ignore */ } }, 6000);
    }
    function hideNightWarning() {
        if (_nightWarnEl) _nightWarnEl.style.display = 'none';
        if (_nightWarnTimer) { clearTimeout(_nightWarnTimer); _nightWarnTimer = null; }
    }
    function updateWorldTOD(nowMs) {
        if (!TOD_ENABLED || !todOverlay) return;
        const st = getCycleState(nowMs);
        const maxOpacity = 0.85; // peak darkness at night (more obvious)
        const night = Math.max(0, Math.min(1, st.nightAlpha));
        // Include twilight so sunrise/sunset fade the darkness smoothly
        const INCLUDE_TWILIGHT = true;
        const targetNight = INCLUDE_TWILIGHT ? night : (st.phaseName === 'night' ? 1 : 0);
        // Exponential smoothing with ~120ms time constant
        const tauMs = 180; // slightly slower to remove pulsing
        const dt = Math.max(0, (_todLastMs ? (nowMs - _todLastMs) : 16));
        _todLastMs = nowMs;
        const alphaExp = 1 - Math.exp(-dt / Math.max(1, tauMs));
        _todAlpha = _todAlpha + alphaExp * (targetNight - _todAlpha);
        // Clamp and quantize to reduce tiny repaint churn
        const alphaClamped = Math.max(0, Math.min(1, _todAlpha));
        const overlayAlpha = alphaClamped * maxOpacity;

        // Ensure overlay is visible and correctly sized
        if (todOverlay.style.display !== 'block') todOverlay.style.display = 'block';
        if (todOverlay.style.left !== '0px' && todOverlay.style.left !== '0') todOverlay.style.left = '0';
        if (todOverlay.style.top !== '0px' && todOverlay.style.top !== '0') todOverlay.style.top = '0';
        if (todOverlay.style.right !== '0px' && todOverlay.style.right !== '0') todOverlay.style.right = '0';
        if (todOverlay.style.bottom !== '0px' && todOverlay.style.bottom !== '0') todOverlay.style.bottom = '0';
        if (todOverlay.style.pointerEvents !== 'none') todOverlay.style.pointerEvents = 'none';
        if (todOverlay.style.opacity !== '1') todOverlay.style.opacity = '1';
        // Gentle transition to mask rare scheduling jitter
        if (!todOverlay.style.transition || !todOverlay.style.transition.includes('background-color')) {
            todOverlay.style.transition = 'background-color 0.18s linear';
        }

        // Only update color when change is perceptible
        const EPS = 0.002; // ~0.2% opacity step
        const prevBg = todOverlay.style.backgroundColor;
        // Extract previous numeric alpha if present
        let prevA = null;
        if (prevBg && prevBg.startsWith('rgba')) {
            const m = prevBg.match(/rgba\\(0,\\s*0,\\s*0,\\s*([0-9]*\\.?[0-9]+)\\)/i);
            if (m) prevA = parseFloat(m[1]);
        }
        if (prevA === null || Math.abs(prevA - overlayAlpha) > EPS) {
            todOverlay.style.backgroundColor = `rgba(0,0,0,${overlayAlpha.toFixed(3)})`;
        }

        // Also darken the tile layer directly as a robust fallback independent of stacking
        if (tilesEl) {
            // brightness from 1.0 (day) down to ~0.55 at full night; slight desaturation
            const brightness = (1.0 - 0.45 * alphaClamped);
            const saturate = (1.0 - 0.25 * alphaClamped);
            const nextFilter = `brightness(${brightness.toFixed(3)}) saturate(${saturate.toFixed(3)})`;
            if (tilesEl.style.filter !== nextFilter) {
                // Apply a gentle transition for filter as well
                if (!tilesEl.style.transition || !tilesEl.style.transition.includes('filter')) {
                    tilesEl.style.transition = 'filter 0.18s linear';
                }
                tilesEl.style.filter = nextFilter;
            }
        }
        // Optional HUD readout (toggle with F8) to avoid flicker
        if (debugHud) {
            if (SHOW_TOD_DEBUG) {
                const txt = `TOD phase=${st.phaseName}  t=${st.seconds.toFixed(1)}s  alpha=${overlayAlpha.toFixed(2)}`;
                if (debugHud.dataset.tod !== txt) {
                    debugHud.textContent = txt;
                    debugHud.dataset.tod = txt;
                }
            } else if (debugHud.dataset.tod) {
                debugHud.textContent = '';
                delete debugHud.dataset.tod;
            }
        }
    }

    function ensureTimebarStars() {
        if (!timebarNight) return;
        if (!timebarClip) {
            timebarClip = document.createElement('div');
            timebarClip.id = 'timebar-clip';
            timebarClip.style.position = 'absolute';
            timebarClip.style.top = '0';
            timebarClip.style.left = '0';
            timebarClip.style.height = '100%';
            timebarClip.style.width = '0';
            timebarClip.style.overflow = 'hidden';
            timebarClip.style.pointerEvents = 'none';
            timebarNight.appendChild(timebarClip);
        }
        if (!timebarStarsContainer) {
            timebarStarsContainer = document.createElement('div');
            timebarStarsContainer.id = 'timebar-stars';
            timebarStarsContainer.style.position = 'absolute';
            timebarStarsContainer.style.inset = '0';
            timebarStarsContainer.style.pointerEvents = 'none';
            timebarClip.appendChild(timebarStarsContainer);
        }
        // Ensure overlay clips contents
        timebarNight.style.overflow = 'hidden';
        // Make sure the overlay sits above the bar and does not block input
        timebarNight.style.pointerEvents = 'none';
        timebarNight.style.zIndex = '1000';
        // Ensure moon element lives inside the clip so it is masked and anchored to the clip edge
        if (timebarMoon && timebarMoon.parentElement !== timebarClip) {
            if (timebarMoon.parentElement) timebarMoon.parentElement.removeChild(timebarMoon);
            timebarClip.appendChild(timebarMoon);
        }
        timebarNight.dataset.starsReady = '1';
    }

    function layoutTimebarNight(repeatW, heightPx) {
        if (!timebarStarsContainer) return;
        // Determine star density proportional to repeat width
        const minStars = 5;
        const maxStars = 12;
        const density = Math.max(minStars, Math.min(maxStars, Math.round(repeatW / 18)));
        // Clear existing stars
        timebarStarsContainer.innerHTML = '';
        // Set container width to cover two repeats so translation modulo repeat stays seamless
        const containerW = Math.max(2, Math.round(repeatW * 2));
        timebarStarsContainer.style.width = `${containerW}px`;
        timebarStarsContainer.style.left = '0px';
        // Moon placement handled per-frame relative to the clip's right edge in updateTimebar()
        // Blue-noise-ish star placement with min separation and moon exclusion radius
        const moonMargin = 6;
        const minSep = 10; // px between stars
        const moonExclusion = 14; // px distance from moon center
        const placed = [];
        let attempts = 0;
        while (placed.length < density * 2 && attempts < density * 60) {
            attempts++;
            const x = moonMargin + Math.random() * Math.max(1, containerW - 2 * moonMargin);
            const y = 4 + Math.random() * Math.max(1, (heightPx || 12) - 8);
            // Keep away from moons
            const dym = y - moonY;
            const dx1 = x - Math.max(0, seamXNorm - moonInsideOffset);
            const dx2 = x - Math.min(containerW, seamXNorm + repeatW - moonInsideOffset);
            if (Math.hypot(dx1, dym) < moonExclusion || Math.hypot(dx2, dym) < moonExclusion) continue;
            // Keep away from other stars
            let ok = true;
            for (const p of placed) {
                if (Math.hypot(x - p.x, y - p.y) < minSep) { ok = false; break; }
            }
            if (!ok) continue;
            placed.push({ x, y });
        }
        const frag = document.createDocumentFragment();
        for (const p of placed) {
            const s = document.createElement('div');
            s.className = 'timebar-star';
            const size = 2 + Math.floor(Math.random() * 2); // 2-3px
            s.style.position = 'absolute';
            s.style.left = `${Math.round(p.x)}px`;
            s.style.top = `${Math.round(p.y)}px`;
            s.style.width = `${size}px`;
            s.style.height = `${size}px`;
            s.style.backgroundColor = 'rgba(255,255,255,0.95)';
            s.style.borderRadius = '50%';
            s.style.boxShadow = '0 0 3px 1px rgba(255,255,200,0.75)';
            const dur = (2.0 + Math.random() * 1.2).toFixed(2);
            const delay = (Math.random() * 1.2).toFixed(2);
            s.style.animation = `starTwinkle ${dur}s ease-in-out ${delay}s infinite alternate`;
            frag.appendChild(s);
        }
        timebarStarsContainer.appendChild(frag);
    }

    // --- Inventory layout ---
    function updateInventoryLayout() {
        if (!inventory) return;
        const slot = Math.max(8, tileSize); // 1x1 tile
        const gap = Math.max(4, Math.round(tileSize * 0.1));
        // Set slot sizes and rounding
        const slots = inventory.querySelectorAll('.inv-slot');
        slots.forEach((el) => {
            el.style.width = `${slot}px`;
            el.style.height = `${slot}px`;
            // keep rounding controlled by CSS (8px)
            el.style.borderRadius = '';
        });
        // Size mode toggle to be relatively small and same height as a slot
        if (modeToggle) {
            const toggleW = Math.max(12, Math.round(slot * 0.44));
            modeToggle.style.width = `${toggleW}px`;
            modeToggle.style.height = `${slot}px`;
        }
        inventory.style.gap = `${gap}px`;
        // Vertical offset: 2.25 tiles above bottom to sit above build menu
        const bottom = Math.round(tileSize * 2.25);
        inventory.style.bottom = `${bottom}px`;
        // Set container width for proper centering via translateX(-50%)
        // children: 1 toggle + 7 slots => 8 children => 7 gaps
        const toggleW = modeToggle ? (parseInt(modeToggle.style.width || '0', 10) || Math.max(12, Math.round(slot * 0.44))) : 0;
        const totalW = toggleW + 7 * slot + 7 * gap;
        inventory.style.width = `${totalW}px`;
    }

    // --- Build menu layout (11 translucent slots, 1.25x tile, under inventory) ---
    function updateBuildMenuLayout() {
        if (!buildMenu) return;
        const slot = Math.max(10, Math.round(tileSize * 1.25)); // 1.25x one map tile
        const gap = Math.max(4, Math.round(tileSize * 0.12));
        const slots = buildMenu.querySelectorAll('.build-slot');
        slots.forEach((el) => {
            el.style.width = `${slot}px`;
            el.style.height = `${slot}px`;
            // Keep default rounding from CSS (6px)
        });
        buildMenu.style.gap = `${gap}px`;
        // Position below inventory: set bottom to ~0.5 tile from bottom edge
        const bottom = Math.max(4, Math.round(tileSize * 0.5));
        buildMenu.style.bottom = `${bottom}px`;
        // Center container width
        const totalW = 11 * slot + 10 * gap;
        buildMenu.style.width = `${totalW}px`;
        // Ensure stash-first gating visuals are applied after layout updates
        try { updateBuildMenuGating(); } catch (e) { /* ignore */ }
    }

    // Disable all build slots except Stash until the first stash is placed
    function updateBuildMenuGating() {
        if (!buildMenu) return;
        const slots = buildMenu.querySelectorAll('.build-slot');
        slots.forEach((el) => {
            const isStash = el.classList.contains('stash');
            if (!stashPlaced) {
                // Only Stash is enabled at start
                if (isStash) {
                    el.classList.remove('disabled');
                    el.removeAttribute('aria-disabled');
                    el.style.pointerEvents = 'auto';
                    // Clear any forced disabled visuals
                    el.style.opacity = '';
                    el.style.filter = '';
                } else {
                    el.classList.add('disabled');
                    el.setAttribute('aria-disabled', 'true');
                    // Keep pointer events so hover tooltips still work
                    el.style.pointerEvents = 'auto';
                    // Force visible grey-out inline to ensure effect
                    el.style.opacity = '0.45';
                    el.style.filter = 'grayscale(1) brightness(0.75)';
                }
            } else {
                // After stash placed, stash remains disabled; others enabled
                if (isStash) {
                    el.classList.add('disabled');
                    el.setAttribute('aria-disabled', 'true');
                    // Keep pointer events so hover tooltips still work
                    el.style.pointerEvents = 'auto';
                    // Force visible grey-out inline to ensure effect
                    el.style.opacity = '0.45';
                    el.style.filter = 'grayscale(1) brightness(0.75)';
                } else {
                    el.classList.remove('disabled');
                    el.removeAttribute('aria-disabled');
                    el.style.pointerEvents = 'auto';
                    // Clear any forced disabled visuals
                    el.style.opacity = '';
                    el.style.filter = '';
                }
            }
        });
        // Debug log to verify gating ran
        try {
            const disabled = buildMenu.querySelectorAll('.build-slot.disabled').length;
            const total = buildMenu.querySelectorAll('.build-slot').length;
            console.log(`[BuildMenu] Gating applied. stashPlaced=${stashPlaced} disabled=${disabled}/${total}`);
        } catch (e) { /* ignore */ }
    }

    // --- Build interactions (stash placement) ---
    function wireBuildMenuInteractions() {
        if (!buildMenu) return;
        // Shield: prevent map placement when interacting with the build menu UI
        if (!buildMenu._shielded) {
            buildMenu._shielded = true;
            try { buildMenu.addEventListener('mousedown', (e) => { e.stopPropagation(); }, { passive: true }); } catch (e) { /* ignore */ }
            try { buildMenu.addEventListener('pointerdown', (e) => { e.stopPropagation(); }, { passive: true }); } catch (e) { /* ignore */ }
            try { buildMenu.addEventListener('touchstart', (e) => { e.stopPropagation(); }, { passive: true }); } catch (e) { /* ignore */ }
            // Also stop context menu from triggering cancel/placement under the menu
            try { buildMenu.addEventListener('contextmenu', (e) => { e.stopPropagation(); }, { passive: false }); } catch (e) { /* ignore */ }
        }
        // Click on Stash slot initiates placement in build mode
        const stashSlot = buildMenu.querySelector('.build-slot.stash');
        if (stashSlot && !stashSlot._wired) {
            stashSlot._wired = true;
            stashSlot.addEventListener('click', (e) => {
                e.stopPropagation();
                if (mode !== 'build') setMode('build'); // allow click in/out of build mode
                if (stashPlaced) return; // disabled after placed
                beginPlacementStash();
                // Visual highlight for stash selection
                const all = buildMenu.querySelectorAll('.build-slot');
                all.forEach(el => el.classList.remove('selected'));
                stashSlot.classList.add('selected');
            });
        }
        // Click on Wall slot initiates placement in build mode
        const wallSlot = buildMenu.querySelector('.build-slot.wall');
        if (wallSlot && !wallSlot._wired) {
            wallSlot._wired = true;
            wallSlot.addEventListener('click', (e) => {
                e.stopPropagation();
                if (mode !== 'build') setMode('build');
                if (!stashPlaced) { showHintBanner('Place your Gold Stash first'); return; }
                beginPlacementWall();
                // Visual highlight for wall selection
                const all = buildMenu.querySelectorAll('.build-slot');
                all.forEach(el => el.classList.remove('selected'));
                wallSlot.classList.add('selected');
            });
        }
        // Wire remaining build slots generically (zero-cost placement for now)
        const GENERIC_KINDS = [
            'door','slowtrap','crafting','arrow','cannon','melee','bomb','mage','goldmine','harvester'
        ];
        for (const kind of GENERIC_KINDS) {
            const slot = buildMenu.querySelector(`.build-slot.${kind}`);
            if (slot && !slot._wired) {
                slot._wired = true;
                slot.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (mode !== 'build') setMode('build');
                    if (!stashPlaced) { showHintBanner('Place your Gold Stash first'); return; }
                    beginPlacementKind(kind);
                    const all = buildMenu.querySelectorAll('.build-slot');
                    all.forEach(el => el.classList.remove('selected'));
                    slot.classList.add('selected');
                });
            }
        }
        // Map interactions for placement
        if (gameMap && !gameMap._buildWired) {
            gameMap._buildWired = true;
            gameMap.addEventListener('mousemove', (e) => {
                if (!placingActive) return;
                updatePlacementGhostFromMouse(e);
            });
            gameMap.addEventListener('mousedown', (e) => {
                if (!gameStarted) return;
                // Admin delete mode: click to delete closest entity (player-placed build or any nature)
                if (adminDeleteActive) {
                    const rect = gameMap.getBoundingClientRect();
                    const localX = e.clientX - rect.left;
                    const localY = e.clientY - rect.top;
                    const wx = worldX + Math.max(0, Math.min(rect.width, localX));
                    const wy = worldY + Math.max(0, Math.min(rect.height, localY));
                    let best = null; let bestDist = 1e9; let bestKind = null;
                    // Consider buildings (player placed)
                    for (const b of buildings) {
                        if (!b || typeof b.x !== 'number' || typeof b.y !== 'number') continue;
                        const dx = wx - b.x; const dy = wy - b.y;
                        const core = ColliderCoreR[b.eid] || Math.max(tileSize, tileSize);
                        const d = Math.hypot(dx, dy);
                        if (d < core * 1.1 && d < bestDist) { best = b; bestDist = d; bestKind = 'build'; }
                    }
                    // Consider nature (allow delete for any tree/stone)
                    for (const n of natureNodes) {
                        if (!n || typeof n.x !== 'number' || typeof n.y !== 'number') continue;
                        const dx = wx - n.x; const dy = wy - n.y;
                        const core = n.coreR || Math.max(tileSize, tileSize);
                        const d = Math.hypot(dx, dy);
                        if (d < core * 1.1 && d < bestDist) { best = n; bestDist = d; bestKind = 'nature'; }
                    }
                    if (best) {
                        if (bestKind === 'build') {
                            try { if (best.el && best.el.parentElement) best.el.parentElement.removeChild(best.el); } catch (e) { /* ignore */ }
                            try { if (best.eid) ecsDestroyEntity(best.eid); } catch (e) { /* ignore */ }
                            const idx = buildings.indexOf(best);
                            if (idx >= 0) buildings.splice(idx, 1);
                        } else if (bestKind === 'nature') {
                            try { if (best.el && best.el.parentElement) best.el.parentElement.removeChild(best.el); } catch (e) { /* ignore */ }
                            try { if (best.eid) ecsDestroyEntity(best.eid); } catch (e) { /* ignore */ }
                            const i2 = natureNodes.indexOf(best);
                            if (i2 >= 0) natureNodes.splice(i2, 1);
                        }
                        e.preventDefault();
                        return;
                    }
                }
                if (!placingActive) return;
                // Safety: ignore clicks coming from within the build menu UI
                try { if (buildMenu && e.target && buildMenu.contains(e.target)) { e.stopPropagation(); e.preventDefault(); return; } } catch (e) { /* ignore */ }
                if (e.button === 2) { cancelPlacement(); e.preventDefault(); return; }
                if (e.button !== 0) return;
                // Left click to place if valid
                if (placingKind === 'stash' && placingValid) {
                    placeStashAt(placingSnapX, placingSnapY);
                    // auto-cancel after placing the one allowed stash
                    cancelPlacement();
                } else if (placingKind === 'wall' && placingValid) {
                    // Require 2 wood per wall
                    if (resources.wood >= WALL_WOOD_COST) {
                        placeWallAt(placingSnapX, placingSnapY);
                        addResource('wood', -WALL_WOOD_COST);
                        // Keep placement active for consecutive walls
                    } else {
                        // Not enough wood; keep ghost active and provide subtle feedback
                        console.warn('[Build] Not enough wood to place wall. Need 2 wood.');
                        // briefly tint ghost red
                        try {
                            if (placingGhost) {
                                const old = placingGhost.style.outline;
                                placingGhost.style.outline = '2px solid rgba(255, 0, 0, 0.95)';
                                setTimeout(() => { if (placingGhost) placingGhost.style.outline = old; }, 180);
                            }
                        } catch (e) { /* ignore */ }
                        try { updateBuildTooltipCosts(); } catch (e) { /* ignore */ }
                    }
                } else if (placingKind === 'goldmine' && placingValid) {
                    // Require 5 wood and 5 stone for Gold Mine
                    if (resources.wood >= GOLDMINE_WOOD_COST && resources.stone >= GOLDMINE_STONE_COST) {
                        placeGoldmineAt(placingSnapX, placingSnapY);
                        addResource('wood', -GOLDMINE_WOOD_COST);
                        addResource('stone', -GOLDMINE_STONE_COST);
                        // keep placement active for consecutive mines
                    } else {
                        console.warn('[Build] Not enough resources to place Gold Mine. Need 5 wood and 5 stone.');
                        try {
                            if (placingGhost) {
                                const old = placingGhost.style.outline;
                                placingGhost.style.outline = '2px solid rgba(255, 0, 0, 0.95)';
                                setTimeout(() => { if (placingGhost) placingGhost.style.outline = old; }, 180);
                            }
                        } catch (e) { /* ignore */ }
                        try { updateBuildTooltipCosts(); } catch (e) { /* ignore */ }
                    }
                } else if (placingKind === 'mage' && placingValid) {
                    // Require 15 wood and 15 stone for Mage Tower
                    if (resources.wood >= MAGE_WOOD_COST && resources.stone >= MAGE_STONE_COST) {
                        placeMageAt(placingSnapX, placingSnapY);
                        addResource('wood', -MAGE_WOOD_COST);
                        addResource('stone', -MAGE_STONE_COST);
                    } else {
                        console.warn('[Build] Not enough resources to place Mage Tower. Need 15 wood and 15 stone.');
                        try {
                            if (placingGhost) {
                                const old = placingGhost.style.outline;
                                placingGhost.style.outline = '2px solid rgba(255, 0, 0, 0.95)';
                                setTimeout(() => { if (placingGhost) placingGhost.style.outline = old; }, 180);
                            }
                        } catch (e) { /* ignore */ }
                        try { updateBuildTooltipCosts(); } catch (e) { /* ignore */ }
                    }
                } else if (placingValid && placingAdminNature && (placingKind === 'tree' || placingKind === 'stone')) {
                    placeAdminNatureAt(placingKind, placingSnapX, placingSnapY);
                    // keep placement active for consecutive admin placements
                } else if (placingValid && placingKind) {
                    // Generic kinds place at zero cost for now
                    placeKindAt(placingKind, placingSnapX, placingSnapY);
                    // keep placement active for consecutive placements
                }
                e.preventDefault();
            });
            // Suppress native context menu over the game map always; cancel placement if active
            gameMap.addEventListener('contextmenu', (e) => {
                if (!gameStarted) return;
                if (placingActive) { try { cancelPlacement(); } catch (e) { /* ignore */ } }
                e.preventDefault();
            });
            // Global safety: right-click anywhere cancels placement and suppresses context menu while placing
            if (!window._globalPlacementRmbWired) {
                window._globalPlacementRmbWired = true;
                window.addEventListener('mousedown', (e) => {
                    if (!gameStarted) return;
                    if (!placingActive) return;
                    if (e.button === 2) { try { cancelPlacement(); } catch (e) { /* ignore */ } e.preventDefault(); }
                });
                window.addEventListener('contextmenu', (e) => {
                    if (!gameStarted) return;
                    if (!placingActive) return;
                    e.preventDefault();
                });
            }
        }
    }

    function getGhostPadPx() {
        // Slimmer border so the preview fills more of the footprint while keeping a visible outline
        const base = Math.round(tileSize * 0.10);
        return Math.max(3, base);
    }

    function loadImageWithFallback(primaryUrl, fallbackUrl, cb) {
        try {
            const img = new Image();
            img.onload = () => cb(primaryUrl, true);
            img.onerror = () => cb(fallbackUrl, false);
            img.src = primaryUrl;
        } catch {
            cb(fallbackUrl, false);
        }
    }

    function setGhostSpriteAsset(url, isBase) {
        if (!placingGhostSprite) return;
        placingGhostSprite.style.backgroundImage = `url('${url}')`;
        // Fill the footprint. For stash base asset, use per-axis crop scale and slight offsets to match example framing.
        if (isBase && typeof placingKind !== 'undefined' && placingKind === 'stash') {
            // Stash is 2x2: slight over-zoom to eliminate internal padding/border and fill exact footprint
            const pct = 127; // 127% - eliminate border while minimizing zoom
            placingGhostSprite.style.backgroundSize = `${pct}% ${pct}%`;
            placingGhostSprite.style.backgroundPosition = 'center center';
        } else if (isBase && typeof placingKind !== 'undefined' && (placingKind === 'harvester')) {
            // Harvester: match stash visual fill while preserving aspect ratio
            const pct = 127;
            placingGhostSprite.style.backgroundSize = `${pct}% auto`;
            placingGhostSprite.style.backgroundPosition = 'center center';
        } else {
            // For wall, over-zoom uniformly to counter padding in SVG while keeping look intact
            if (typeof placingKind !== 'undefined' && placingKind === 'wall') {
                const pct = Math.round(WALL_BASE_ASSET_SCALE * 100);
                placingGhostSprite.style.backgroundSize = `${pct}% ${pct}%`;
            } else if (typeof placingKind !== 'undefined' && (
                placingKind === 'arrow' || placingKind === 'cannon' || placingKind === 'melee' ||
                placingKind === 'bomb' || placingKind === 'mage' || placingKind === 'goldmine' ||
                placingKind === 'harvester'
            )) {
                // 2x2 towers/mines/harvester: fill in ghost while preserving proportions
                placingGhostSprite.style.backgroundSize = 'cover';
            } else if (typeof placingKind !== 'undefined' && (placingKind === 'door' || placingKind === 'slowtrap' || placingKind === 'crafting')) {
                // Preserve proportions while matching wall visual scale (uniform over-zoom)
                const pct = Math.round(WALL_BASE_ASSET_SCALE * 100);
                placingGhostSprite.style.backgroundSize = `${pct}% auto`;
            } else {
                placingGhostSprite.style.backgroundSize = '100% 100%';
            }
            placingGhostSprite.style.backgroundPosition = 'center center';
        }
        placingGhostSprite.style.backgroundRepeat = 'no-repeat';
    }

    function setStashElAsset(el, url, isBase) {
        if (!el) return;
        el.style.backgroundImage = `url('${url}')`;
        el.style.backgroundRepeat = 'no-repeat';
        if (isBase) {
            // Slight over-zoom to eliminate internal padding/border and fill exact 2x2 footprint
            const pct = 127; // 127% - eliminate border while minimizing zoom
            el.style.backgroundSize = `${pct}% ${pct}%`;
            el.style.backgroundPosition = 'center center';
        } else {
            el.style.backgroundPosition = 'center center';
            el.style.backgroundSize = 'cover';
        }
    }

    // Ensure a global spin keyframes rule exists for rotating parts (e.g., goldmine head)
    let _spinCssInjected = false;
    function ensureSpinKeyframes() {
        if (_spinCssInjected) return;
        try {
            const style = document.createElement('style');
            style.id = 'spin-keyframes-style';
            style.textContent = `@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`;
            document.head.appendChild(style);
            _spinCssInjected = true;
        } catch (e) { /* ignore */ }
    }

    function ensureGhostEl() {
        if (placingGhost) return placingGhost;
        const el = document.createElement('div');
        el.id = 'build-ghost';
        el.style.position = 'absolute';
        el.style.pointerEvents = 'none';
        el.style.zIndex = '6'; // above tiles, below player (7) and HUD (9)
        el.style.borderRadius = '4px';
        el.style.backgroundRepeat = 'no-repeat';
        el.style.backgroundPosition = 'center center';
        el.style.backgroundSize = '100% 100%';
        // default look
        el.style.opacity = '0.85';
        if (gameMap) gameMap.appendChild(el);
        // Inner sprite holder exactly the footprint size; keeps the outer box larger
        const sprite = document.createElement('div');
        sprite.className = 'ghost-sprite';
        sprite.style.position = 'absolute';
        sprite.style.left = '0px';
        sprite.style.top = '0px';
        sprite.style.backgroundRepeat = 'no-repeat';
        sprite.style.backgroundPosition = 'center center';
        sprite.style.backgroundSize = 'cover';
        sprite.style.pointerEvents = 'none';
        el.appendChild(sprite);
        // Composite overlay container for layered ghosts (e.g., melee)
        const composite = document.createElement('div');
        composite.className = 'ghost-composite';
        composite.style.position = 'absolute';
        composite.style.left = '0px';
        composite.style.top = '0px';
        composite.style.pointerEvents = 'none';
        composite.style.zIndex = '1';
        el.appendChild(composite);
        // Per-cell overlay container (overlays the sprite)
        const grid = document.createElement('div');
        grid.className = 'ghost-grid';
        grid.style.position = 'absolute';
        grid.style.left = '0px';
        grid.style.top = '0px';
        grid.style.pointerEvents = 'none';
        grid.style.zIndex = '2';
        el.appendChild(grid);
        placingGhost = el;
        placingGhostSprite = sprite;
        placingGhostGrid = grid;
        placingGhostComposite = composite;
        return el;
    }

    // Build or rebuild the per-cell overlay for a footprint of tilesW x tilesH
    function rebuildGhostCells(tilesW, tilesH) {
        if (!placingGhost || !placingGhostGrid) return;
        // Clear previous
        if (placingGhostCells && placingGhostCells.length) {
            for (const c of placingGhostCells) { try { c.remove(); } catch (e) { /* ignore */ } }
        }
        placingGhostCells = [];
        const pad = getGhostPadPx ? getGhostPadPx() : 0;
        const gw = tilesW * tileSize;
        const gh = tilesH * tileSize;
        placingGhostGrid.style.left = `${pad}px`;
        placingGhostGrid.style.top = `${pad}px`;
        placingGhostGrid.style.width = `${gw}px`;
        placingGhostGrid.style.height = `${gh}px`;
        // Create cells
        for (let ty = 0; ty < tilesH; ty++) {
            for (let tx = 0; tx < tilesW; tx++) {
                const cell = document.createElement('div');
                cell.className = 'ghost-cell';
                cell.style.position = 'absolute';
                cell.style.left = `${tx * tileSize}px`;
                cell.style.top = `${ty * tileSize}px`;
                cell.style.width = `${tileSize}px`;
                cell.style.height = `${tileSize}px`;
                cell.style.pointerEvents = 'none';
                cell.style.borderRadius = '2px';
                cell.style.backgroundColor = 'transparent';
                placingGhostGrid.appendChild(cell);
                placingGhostCells.push(cell);
            }
        }
    }

    // Update per-cell tint colors based on validity
    function updateGhostPerCellTints(cellsValid, overallValid) {
        if (!placingGhostCells || placingGhostCells.length === 0) return;
        // If overall placement is valid, hide per-cell overlay to avoid center cross artifacts
        if (overallValid) {
            if (placingGhostGrid) placingGhostGrid.style.display = 'none';
            for (const cell of placingGhostCells) {
                cell.style.backgroundColor = 'transparent';
                cell.style.outline = 'none';
            }
            return;
        }
        // Show grid when placement is invalid and we want per-cell feedback
        if (placingGhostGrid) placingGhostGrid.style.display = 'block';
        // If overall invalid due to global constraint, tint all red
        if (!overallValid && cellsValid && cellsValid.length !== placingGhostCells.length) {
            for (const cell of placingGhostCells) {
                cell.style.backgroundColor = 'rgba(220, 60, 60, 0.28)';
                cell.style.outline = '1px solid rgba(220,60,60,0.45)';
            }
            return;
        }
        for (let i = 0; i < placingGhostCells.length; i++) {
            const ok = cellsValid ? !!cellsValid[i] : false;
            placingGhostCells[i].style.backgroundColor = ok ? 'rgba(60, 200, 60, 0.20)' : 'rgba(220, 60, 60, 0.28)';
            placingGhostCells[i].style.outline = ok ? '1px solid rgba(60,200,60,0.35)' : '1px solid rgba(220,60,60,0.45)';
        }
    }

    // Apply current yaw to the ghost sprite (and composite, e.g., melee)
    function updateGhostRotation() {
        if (placingGhostSprite) {
            placingGhostSprite.style.transformOrigin = '50% 50%';
            placingGhostSprite.style.transform = `rotate(${placingYawDeg}deg)`;
        }
        // Also rotate layered composite for melee so the preview matches final orientation
        if (placingGhostComposite) {
            // Only rotate composite for melee (others use base-only ghost for now)
            if (placingKind === 'melee') {
                placingGhostComposite.style.transformOrigin = '50% 50%';
                placingGhostComposite.style.transform = `rotate(${placingYawDeg}deg)`;
            } else {
                placingGhostComposite.style.transform = '';
            }
        }
    }

    // Show/hide world-edge no-build overlay strips
    function setEdgeOverlaysVisible(show) {
        try {
            if (wallOverlay) wallOverlay.style.display = show ? 'block' : 'none';
            if (wallTop) wallTop.style.display = show ? 'block' : 'none';
            if (wallRight) wallRight.style.display = show ? 'block' : 'none';
            if (wallBottom) wallBottom.style.display = show ? 'block' : 'none';
            if (wallLeft) wallLeft.style.display = show ? 'block' : 'none';
        } catch (e) { /* ignore */ }
    }

    // Update the size of each overlay strip to represent the 4-tile no-build margin intersecting the viewport
    function updateBuildEdgeOverlays() {
        if (!placingActive) return;
        if (!gameMap) return;
        const marginPx = NO_BUILD_MARGIN_TILES * tileSize;
        const viewW = gameMap.clientWidth;
        const viewH = gameMap.clientHeight;
        const worldW = WORLD_COLS * tileSize;
        const worldH = WORLD_ROWS * tileSize;
        const leftDist = worldX;
        const topDist = worldY;
        const rightDist = worldW - (worldX + viewW);
        const bottomDist = worldH - (worldY + viewH);
        const leftW = Math.max(0, Math.min(marginPx, marginPx - leftDist));
        const topH = Math.max(0, Math.min(marginPx, marginPx - topDist));
        const rightW = Math.max(0, Math.min(marginPx, marginPx - rightDist));
        const bottomH = Math.max(0, Math.min(marginPx, marginPx - bottomDist));
        const tint = 'rgba(255, 80, 80, 0.12)';
        try {
            if (wallTop) {
                wallTop.style.position = 'absolute';
                wallTop.style.left = '0px';
                wallTop.style.top = '0px';
                wallTop.style.width = `${viewW}px`;
                wallTop.style.height = `${topH}px`;
                wallTop.style.background = tint;
            }
            if (wallBottom) {
                wallBottom.style.position = 'absolute';
                wallBottom.style.left = '0px';
                wallBottom.style.bottom = '0px';
                wallBottom.style.width = `${viewW}px`;
                wallBottom.style.height = `${bottomH}px`;
                wallBottom.style.background = tint;
            }
            if (wallLeft) {
                wallLeft.style.position = 'absolute';
                wallLeft.style.left = '0px';
                wallLeft.style.top = '0px';
                wallLeft.style.width = `${leftW}px`;
                wallLeft.style.height = `${viewH}px`;
                wallLeft.style.background = tint;
            }
            if (wallRight) {
                wallRight.style.position = 'absolute';
                wallRight.style.right = '0px';
                wallRight.style.top = '0px';
                wallRight.style.width = `${rightW}px`;
                wallRight.style.height = `${viewH}px`;
                wallRight.style.background = tint;
            }
        } catch (e) { /* ignore */ }
    }

    // Evaluate placement at a given snapped top-left, returning per-cell validity and overall validity
    function evaluateFootprintAt(kind, snapX, snapY, tilesW, tilesH, footW, footH) {
        const worldW = WORLD_COLS * tileSize;
        const worldH = WORLD_ROWS * tileSize;
        const marginPx = NO_BUILD_MARGIN_TILES * tileSize;
        const cx = snapX + footW / 2;
        const cy = snapY + footH / 2;
        // World bounds for whole footprint
        if (snapX < 0 || snapY < 0 || snapX + footW > worldW || snapY + footH > worldH) {
            return { overall: false, perCell: new Array(tilesW * tilesH).fill(false), reason: 'oob' };
        }
        // Edge margin gate
        if (snapX < marginPx || snapY < marginPx || (snapX + footW) > (worldW - marginPx) || (snapY + footH) > (worldH - marginPx)) {
            return { overall: false, perCell: new Array(tilesW * tilesH).fill(false), reason: 'edge' };
        }
        // Player distance gate
        const playerMaxDist = PLAYER_PLACE_MAX_TILES * tileSize;
        const pdx = cx - playerWorldX;
        const pdy = cy - playerWorldY;
        if (Math.hypot(pdx, pdy) > playerMaxDist) {
            return { overall: false, perCell: new Array(tilesW * tilesH).fill(false), reason: 'player_dist' };
        }
        // Stash distance gate (skip for placing stash itself)
        if (kind !== 'stash') {
            let nearestStash = null;
            for (const b of buildings) { if (b.type === 'stash') { nearestStash = b; break; } }
            if (nearestStash) {
                const sdx = cx - nearestStash.x;
                const sdy = cy - nearestStash.y;
                if (Math.hypot(sdx, sdy) > STASH_PLACE_MAX_TILES * tileSize) {
                    return { overall: false, perCell: new Array(tilesW * tilesH).fill(false), reason: 'stash_dist' };
                }
            }
        }
        // Grid occupancy per cell
        const perCell = new Array(tilesW * tilesH).fill(true);
        if (entityGrid) {
            let anyBlocked = false; let idx = 0;
            for (let ty = 0; ty < tilesH; ty++) {
                for (let tx = 0; tx < tilesW; tx++, idx++) {
                    const ccx = snapX + (tx + 0.5) * tileSize;
                    const ccy = snapY + (ty + 0.5) * tileSize;
                    const idxs = entityGrid.getCellIndexes(ccx, ccy, { width: 1, height: 1 });
                    const cIndex = idxs && idxs.length ? idxs[0] : false;
                    if (!cIndex) { perCell[idx] = false; anyBlocked = true; continue; }
                    const cell = entityGrid.getEntitiesInCell(cIndex);
                    if (cell && Object.keys(cell).length > 0) { perCell[idx] = false; anyBlocked = true; }
                }
            }
            return { overall: !anyBlocked, perCell };
        }
        // Fallback: collider approximation (global)
        let ok = true;
        const core = Math.round(Math.max(footW, footH) * (kind === 'stash' ? 0.62 : 0.45));
        for (const eid of Has.Collider) {
            const ex = PositionX[eid];
            const ey = PositionY[eid];
            const other = ColliderCoreR[eid];
            if (typeof ex !== 'number' || typeof ey !== 'number' || typeof other !== 'number') continue;
            const dx = cx - ex;
            const dy = cy - ey;
            if (Math.hypot(dx, dy) < (core + other) * 0.98) { ok = false; break; }
        }
        return { overall: ok, perCell: new Array(tilesW * tilesH).fill(ok) };
    }

    function beginPlacementStash() {
        if (stashPlaced) return;
        hideHintBanner();
        placingKind = 'stash';
        placingActive = true;
        ensureGhostEl();
        // Size ghost: outer container larger than footprint, inner sprite = footprint
        const w = STASH_TILES_W * tileSize;
        const h = STASH_TILES_H * tileSize;
        const pad = getGhostPadPx();
        placingGhost.style.width = `${w + pad * 2}px`;
        placingGhost.style.height = `${h + pad * 2}px`;
        placingGhost.style.backgroundImage = '';
        if (placingGhostSprite) {
            placingGhostSprite.style.width = `${w}px`;
            placingGhostSprite.style.height = `${h}px`;
            placingGhostSprite.style.left = `${pad}px`;
            placingGhostSprite.style.top = `${pad}px`;
            // Use example base build art directly (no fallback to inventory icon)
            setGhostSpriteAsset(BUILD_STASH_BASE_ASSET, true);
        }
        rebuildGhostCells(STASH_TILES_W, STASH_TILES_H);
        placingYawDeg = 0; updateGhostRotation();
        setEdgeOverlaysVisible(true);
        try { updateBuildEdgeOverlays(); } catch (e) { /* ignore */ }
        updateGhostStyle(false);
    }

    function beginPlacementWall() {
        if (!stashPlaced) { showHintBanner('Place your Gold Stash first'); return; }
        hideHintBanner();
        placingKind = 'wall';
        placingActive = true;
        ensureGhostEl();
        // Size ghost for 1x1 footprint
        const w = WALL_TILES_W * tileSize;
        const h = WALL_TILES_H * tileSize;
        const pad = getGhostPadPx();
        placingGhost.style.width = `${w + pad * 2}px`;
        placingGhost.style.height = `${h + pad * 2}px`;
        placingGhost.style.backgroundImage = '';
        if (placingGhostSprite) {
            placingGhostSprite.style.width = `${w}px`;
            placingGhostSprite.style.height = `${h}px`;
            placingGhostSprite.style.left = `${pad}px`;
            placingGhostSprite.style.top = `${pad}px`;
            // Prefer new 'use me' wall art with fallback to legacy base art
            loadImageWithFallback(
                BUILD_WALL_BASE_ASSET_PRIMARY,
                BUILD_WALL_BASE_ASSET_FALLBACK,
                (url) => setGhostSpriteAsset(url, true)
            );
        }
        rebuildGhostCells(WALL_TILES_W, WALL_TILES_H);
        placingYawDeg = 0; updateGhostRotation();
        setEdgeOverlaysVisible(true);
        updateGhostStyle(false);
    }

    // Begin placement for a generic build kind using its configured footprint and assets
    function beginPlacementKind(kind) {
        if (!kind) return;
        if (kind === 'wall') return beginPlacementWall();
        if (kind === 'stash') return beginPlacementStash();
        if (!stashPlaced) { showHintBanner('Place your Gold Stash first'); return; }
        placingKind = kind;
        placingActive = true;
        ensureGhostEl();
        const sz = getGridSizeForType(kind);
        const w = sz.width * tileSize;
        const h = sz.height * tileSize;
        const pad = getGhostPadPx();
        placingGhost.style.width = `${w + pad * 2}px`;
        placingGhost.style.height = `${h + pad * 2}px`;
        placingGhost.style.backgroundImage = '';
        if (placingGhostSprite) {
            placingGhostSprite.style.width = `${w}px`;
            placingGhostSprite.style.height = `${h}px`;
            placingGhostSprite.style.left = `${pad}px`;
            placingGhostSprite.style.top = `${pad}px`;
            const assets = getBuildAssetsForKind(kind);
            if (assets) {
                loadImageWithFallback(assets.primary, assets.fallback, (url) => setGhostSpriteAsset(url, true));
            } else {
                placingGhostSprite.style.backgroundImage = '';
            }
        }
        // Clear any previous composite overlays
        if (placingGhostComposite) {
            placingGhostComposite.style.left = `${pad}px`;
            placingGhostComposite.style.top = `${pad}px`;
            placingGhostComposite.style.width = `${w}px`;
            placingGhostComposite.style.height = `${h}px`;
            placingGhostComposite.innerHTML = '';
            placingGhostComposite.style.display = 'none';
        }
        // Build composite ghost for melee to match placed object (base + middle + head)
        if (kind === 'melee' && placingGhostComposite) {
            placingGhostComposite.style.display = 'block';
            // Middle layer
            const middleWrap = document.createElement('div');
            middleWrap.className = 'ghost-melee-middle-wrap';
            middleWrap.style.position = 'absolute';
            middleWrap.style.left = '70%';
            middleWrap.style.top = '50%';
            middleWrap.style.width = '85%';
            middleWrap.style.height = '85%';
            middleWrap.style.pointerEvents = 'none';
            middleWrap.style.transform = 'translate(-50%, -50%)';
            const middle = document.createElement('div');
            middle.className = 'ghost-melee-middle';
            middle.style.position = 'absolute';
            middle.style.left = '0';
            middle.style.top = '0';
            middle.style.width = '100%';
            middle.style.height = '100%';
            middle.style.pointerEvents = 'none';
            middle.style.backgroundImage = `url('${BUILD_MELEETOWER_MIDDLE_ASSET}')`;
            middle.style.backgroundRepeat = 'no-repeat';
            middle.style.backgroundPosition = 'center center';
            middle.style.backgroundSize = 'contain';
            middleWrap.appendChild(middle);
            placingGhostComposite.appendChild(middleWrap);
            // Head layer
            const headWrap = document.createElement('div');
            headWrap.className = 'ghost-melee-head-wrap';
            headWrap.style.position = 'absolute';
            headWrap.style.left = '50%';
            headWrap.style.top = '50%';
            headWrap.style.width = '80%';
            headWrap.style.height = '80%';
            headWrap.style.pointerEvents = 'none';
            headWrap.style.transform = 'translate(-50%, -50%)';
            const head = document.createElement('div');
            head.className = 'ghost-melee-head';
            head.style.position = 'absolute';
            head.style.left = '0';
            head.style.top = '0';
            head.style.width = '100%';
            head.style.height = '100%';
            head.style.pointerEvents = 'none';
            head.style.backgroundImage = `url('${BUILD_MELEETOWER_HEAD_ASSET}')`;
            head.style.backgroundRepeat = 'no-repeat';
            head.style.backgroundPosition = 'center center';
            head.style.backgroundSize = 'contain';
            placingGhostComposite.appendChild(headWrap);
            headWrap.appendChild(head);
            // Show hint banner for melee placement
            showHintBanner('Melee Tower: RMB to cancel â€¢ Press R to rotate 90Â°');
        } else if (kind === 'arrow' && placingGhostComposite) {
            // Arrow: show a head overlay over the base in the ghost preview
            placingGhostComposite.style.display = 'block';
            const headWrap = document.createElement('div');
            headWrap.className = 'ghost-arrow-head-wrap';
            headWrap.style.position = 'absolute';
            headWrap.style.left = '50%';
            headWrap.style.top = '50%';
            headWrap.style.width = '120%';
            headWrap.style.height = '120%';
            headWrap.style.pointerEvents = 'none';
            headWrap.style.transform = 'translate(-50%, -50%)';
            const head = document.createElement('div');
            head.className = 'ghost-arrow-head';
            head.style.position = 'absolute';
            head.style.left = '0';
            head.style.top = '0';
            head.style.width = '100%';
            head.style.height = '100%';
            head.style.pointerEvents = 'none';
            head.style.backgroundImage = `url('${BUILD_ARROWTOWER_HEAD_ASSET}')`;
            head.style.backgroundRepeat = 'no-repeat';
            head.style.backgroundPosition = 'center center';
            head.style.backgroundSize = 'contain';
            placingGhostComposite.appendChild(headWrap);
            headWrap.appendChild(head);
            hideHintBanner();
        } else if (kind === 'cannon' && placingGhostComposite) {
            // Cannon: show a head overlay over the base in the ghost preview
            placingGhostComposite.style.display = 'block';
            const headWrap = document.createElement('div');
            headWrap.className = 'ghost-cannon-head-wrap';
            headWrap.style.position = 'absolute';
            headWrap.style.left = '50%';
            headWrap.style.top = '50%';
            headWrap.style.width = '120%';
            headWrap.style.height = '120%';
            headWrap.style.pointerEvents = 'none';
            headWrap.style.transform = 'translate(-50%, -50%)';
            const head = document.createElement('div');
            head.className = 'ghost-cannon-head';
            head.style.position = 'absolute';
            head.style.left = '0';
            head.style.top = '0';
            head.style.width = '100%';
            head.style.height = '100%';
            head.style.pointerEvents = 'none';
            head.style.backgroundImage = `url('${BUILD_CANNONTOWER_HEAD_ASSET}')`;
            head.style.backgroundRepeat = 'no-repeat';
            head.style.backgroundPosition = 'center center';
            head.style.backgroundSize = 'contain';
            placingGhostComposite.appendChild(headWrap);
            headWrap.appendChild(head);
            hideHintBanner();
        } else {
            hideHintBanner();
        }
        rebuildGhostCells(sz.width, sz.height);
        placingYawDeg = 0; updateGhostRotation();
        setEdgeOverlaysVisible(true);
        updateGhostStyle(false);
    }

    function cancelPlacement() {
        placingActive = false;
        placingKind = null;
        if (placingGhost && placingGhost.parentElement) {
            placingGhost.parentElement.removeChild(placingGhost);
        }
        placingGhost = null;
        placingValid = false;
        setEdgeOverlaysVisible(false);
        hideHintBanner();
    }

    function updateGhostStyle(valid) {
        // Color the base box based on validity
        placingValid = !!valid;
        const base = valid ? 'rgba(60, 200, 60, 0.25)' : 'rgba(220, 60, 60, 0.28)';
        placingGhost.style.backgroundColor = base;
        placingGhost.style.outline = valid ? '2px solid rgba(90, 240, 90, 0.8)' : '2px solid rgba(255, 90, 90, 0.85)';
        placingGhost.style.boxShadow = valid ? '0 0 10px rgba(60,240,90,0.4)' : '0 0 10px rgba(255,90,90,0.4)';
    }

    // --- Neighbor snapping to remove tiny gaps between adjacent builds ---
    const SNAP_NEIGHBOR_TOL_PX = 6; // within 6px of a neighbor edge => snap flush
    function adjustSnapToNeighbors(kind, snapX, snapY, tilesW, tilesH) {
        try {
            if (!buildings || buildings.length === 0) return { x: snapX, y: snapY };
            const footW = tilesW * tileSize;
            const footH = tilesH * tileSize;
            // Proposed rect
            let bestDX = 1e9, bestDY = 1e9;
            let bestX = snapX, bestY = snapY;
            const myLeft = snapX;
            const myTop = snapY;
            const myRight = snapX + footW;
            const myBottom = snapY + footH;
            for (const b of buildings) {
                const sz = getGridSizeForType(b.type || 'wall');
                const bw = sz.width * tileSize;
                const bh = sz.height * tileSize;
                const left = Math.round(b.x - bw / 2);
                const top = Math.round(b.y - bh / 2);
                const right = left + bw;
                const bottom = top + bh;
                // Horizontal snap if vertical ranges overlap
                const vOverlap = !(myBottom <= top || myTop >= bottom);
                if (vOverlap) {
                    // Snap our left to neighbor right
                    const dxL = Math.abs(myLeft - right);
                    if (dxL <= SNAP_NEIGHBOR_TOL_PX && dxL < Math.abs(bestDX)) {
                        bestDX = myLeft - right;
                        bestX = right;
                    }
                    // Snap our right to neighbor left
                    const dxR = Math.abs(myRight - left);
                    if (dxR <= SNAP_NEIGHBOR_TOL_PX && dxR < Math.abs(bestDX)) {
                        bestDX = myRight - left;
                        bestX = left - footW;
                    }
                }
                // Vertical snap if horizontal ranges overlap
                const hOverlap = !(myRight <= left || myLeft >= right);
                if (hOverlap) {
                    // Snap our top to neighbor bottom
                    const dyT = Math.abs(myTop - bottom);
                    if (dyT <= SNAP_NEIGHBOR_TOL_PX && dyT < Math.abs(bestDY)) {
                        bestDY = myTop - bottom;
                        bestY = bottom;
                    }
                    // Snap our bottom to neighbor top
                    const dyB = Math.abs(myBottom - top);
                    if (dyB <= SNAP_NEIGHBOR_TOL_PX && dyB < Math.abs(bestDY)) {
                        bestDY = myBottom - top;
                        bestY = top - footH;
                    }
                }
            }
            // Clamp to world bounds
            const worldW = WORLD_COLS * tileSize;
            const worldH = WORLD_ROWS * tileSize;
            bestX = Math.max(0, Math.min(worldW - footW, bestX));
            bestY = Math.max(0, Math.min(worldH - footH, bestY));
            return { x: bestX, y: bestY };
        } catch { return { x: snapX, y: snapY }; }
    }

    function updatePlacementGhostFromMouse(e) {
        if (!placingActive || !placingGhost) return;
        const rect = gameMap.getBoundingClientRect();
        const localX = e.clientX - rect.left;
        const localY = e.clientY - rect.top;
        const worldPX = worldX + Math.max(0, Math.min(rect.width, localX));
        const worldPY = worldY + Math.max(0, Math.min(rect.height, localY));
        // Snap top-left using center-based rounding so even-sized footprints (2x2) align to tile centers
        const _szNow = getGridSizeForType(placingKind || 'wall');
        const tilesW = _szNow.width;
        const tilesH = _szNow.height;
        const footW = tilesW * tileSize;
        const footH = tilesH * tileSize;
        const snapGridX = Math.round(worldPX / tileSize - (tilesW / 2));
        const snapGridY = Math.round(worldPY / tileSize - (tilesH / 2));
        let snapX = snapGridX * tileSize;
        let snapY = snapGridY * tileSize;
        // Optional neighbor snapping (removes tiny gaps when building chains)
        const adj = adjustSnapToNeighbors(placingKind, snapX, snapY, tilesW, tilesH);
        snapX = adj.x; snapY = adj.y;
        placingSnapX = snapX;
        placingSnapY = snapY;
        // Screen position = world - camera, adjusted so outer container surrounds sprite
        const pad = getGhostPadPx();
        const left = Math.round(snapX - worldX - pad);
        const top = Math.round(snapY - worldY - pad);
        placingGhost.style.left = `${left}px`;
        placingGhost.style.top = `${top}px`;
        const evalr = evaluateFootprintAt(placingKind, snapX, snapY, tilesW, tilesH, footW, footH);
        updateGhostPerCellTints(evalr.perCell, evalr.overall);
        updateGhostStyle(evalr.overall);
    }

    function canPlaceStashAt(snapX, snapY, footW, footH) {
        // Must be fully inside world bounds
        const worldW = WORLD_COLS * tileSize;
        const worldH = WORLD_ROWS * tileSize;
        if (snapX < 0 || snapY < 0) return false;
        if (snapX + footW > worldW || snapY + footH > worldH) return false;
        // Center for grid check
        const cx = snapX + footW / 2;
        const cy = snapY + footH / 2;
        if (typeof entityGrid !== 'undefined' && entityGrid) {
            const idxs = entityGrid.getCellIndexes(cx, cy, { width: STASH_TILES_W, height: STASH_TILES_H });
            for (const idx of idxs) {
                if (!idx) return false;
                const cell = entityGrid.getEntitiesInCell(idx);
                if (cell && Object.keys(cell).length > 0) return false;
            }
            return true;
        }
        // Fallback: circle collider approximation
        const stashCore = Math.round(Math.max(footW, footH) * 0.62); // approx for 2x2 solid
        for (const eid of Has.Collider) {
            const ex = PositionX[eid];
            const ey = PositionY[eid];
            const core = ColliderCoreR[eid];
            if (typeof ex !== 'number' || typeof ey !== 'number' || typeof core !== 'number') continue;
            const dx = cx - ex;
            const dy = cy - ey;
            const dist = Math.hypot(dx, dy);
            if (dist < (stashCore + core) * 0.98) {
                return false;
            }
        }
        return true;
    }

    function canPlaceWallAt(snapX, snapY, footW, footH) {
        // World bounds
        const worldW = WORLD_COLS * tileSize;
        const worldH = WORLD_ROWS * tileSize;
        if (snapX < 0 || snapY < 0) return false;
        if (snapX + footW > worldW || snapY + footH > worldH) return false;
        // Center for grid check
        const cx = snapX + footW / 2;
        const cy = snapY + footH / 2;
        if (typeof entityGrid !== 'undefined' && entityGrid) {
            const idxs = entityGrid.getCellIndexes(cx, cy, { width: WALL_TILES_W, height: WALL_TILES_H });
            for (const idx of idxs) {
                if (!idx) return false;
                const cell = entityGrid.getEntitiesInCell(idx);
                if (cell && Object.keys(cell).length > 0) return false;
            }
            return true;
        }
        // Fallback: circle collider approximation
        const core = Math.round(Math.max(footW, footH) * 0.45);
        for (const eid of Has.Collider) {
            const ex = PositionX[eid];
            const ey = PositionY[eid];
            const other = ColliderCoreR[eid];
            if (typeof ex !== 'number' || typeof ey !== 'number' || typeof other !== 'number') continue;
            const dx = cx - ex;
            const dy = cy - ey;
            const dist = Math.hypot(dx, dy);
            if (dist < (core + other) * 0.98) return false;
        }
        return true;
    }

    function placeStashAt(snapX, snapY) {
        const footW = STASH_TILES_W * tileSize;
        const footH = STASH_TILES_H * tileSize;
        // Snap flush to existing builds if near
        { const adj = adjustSnapToNeighbors('stash', snapX, snapY, STASH_TILES_W, STASH_TILES_H); snapX = adj.x; snapY = adj.y; }
        const cx = Math.round(snapX + footW / 2);
        const cy = Math.round(snapY + footH / 2);
        const core = Math.round(Math.max(footW, footH) * 0.62);
        // Create DOM element
        const el = document.createElement('div');
        el.className = 'entity build stash';
        el.style.position = 'absolute';
        el.style.width = `${footW}px`;
        el.style.height = `${footH}px`;
        el.style.left = `${Math.round(cx - footW / 2)}px`;
        el.style.top = `${Math.round(cy - footH / 2)}px`;
        // Use example base texture and crop-scale to fill exact 2x2 footprint
        setStashElAsset(el, BUILD_STASH_BASE_ASSET, true);
        el.style.pointerEvents = 'none';
        el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
        if (entitiesEl) entitiesEl.appendChild(el);
        // ECS entity
        const eid = ecsCreateEntity();
        // Position
        Has.Position.add(eid); PositionX[eid] = cx; PositionY[eid] = cy;
        // Sprite
        Has.Sprite.add(eid); SpriteEl[eid] = el; SpriteType[eid] = 'stash';
        // Collider
        Has.Collider.add(eid); ColliderCoreR[eid] = core;
        // Type tag (not harvestable)
        Has.Type.add(eid); TypeKind[eid] = 'stash';
        // Track for relayouts
        buildings.push({ type: 'stash', eid, x: cx, y: cy, el, yawDeg: placingYawDeg });
        // Register in grid for occupancy
        try { updateEntityGridForEid(eid); } catch (e) { /* ignore */ }
        // One-time placement: mark as placed and disable stash slot
        stashPlaced = true;
        try {
            if (buildMenu) {
                const slot = buildMenu.querySelector('.build-slot.stash');
                if (slot) {
                    slot.classList.add('disabled');
                    slot.classList.remove('selected');
                    slot.setAttribute('aria-disabled', 'true');
                    slot.style.pointerEvents = 'auto';
                }
            }
        } catch (e) { /* ignore */ }
        // Enable other build slots now that the stash is placed
        try { updateBuildMenuGating(); } catch (e) { /* ignore */ }
    }

    function placeWallAt(snapX, snapY) {
        const footW = WALL_TILES_W * tileSize;
        const footH = WALL_TILES_H * tileSize;
        // Snap flush to existing builds if near
        { const adj = adjustSnapToNeighbors('wall', snapX, snapY, WALL_TILES_W, WALL_TILES_H); snapX = adj.x; snapY = adj.y; }
        const cx = Math.round(snapX + footW / 2);
        const cy = Math.round(snapY + footH / 2);
        const core = Math.round(Math.max(footW, footH) * 0.45);
        const el = document.createElement('div');
        el.className = 'entity build wall';
        el.style.position = 'absolute';
        el.style.width = `${footW}px`;
        el.style.height = `${footH}px`;
        el.style.left = `${Math.round(cx - footW / 2)}px`;
        el.style.top = `${Math.round(cy - footH / 2)}px`;
        // Prefer new 'use me' wall art with fallback to legacy base art
        loadImageWithFallback(
            BUILD_WALL_BASE_ASSET_PRIMARY,
            BUILD_WALL_BASE_ASSET_FALLBACK,
            (url) => setWallElAsset(el, url)
        );
        el.style.pointerEvents = 'none';
        el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
        if (entitiesEl) entitiesEl.appendChild(el);
        const eid = ecsCreateEntity();
        Has.Position.add(eid); PositionX[eid] = cx; PositionY[eid] = cy;
        Has.Sprite.add(eid); SpriteEl[eid] = el; SpriteType[eid] = 'wall';
        Has.Collider.add(eid); ColliderCoreR[eid] = core;
        Has.Type.add(eid); TypeKind[eid] = 'wall';
        buildings.push({ type: 'wall', eid, x: cx, y: cy, el, yawDeg: placingYawDeg });
        // Register in grid for occupancy
        try { updateEntityGridForEid(eid); } catch (e) { /* ignore */ }
    }

    // Place an Arrow Tower composed of a base + a head overlay (no rotation by default)
    function placeArrowAt(snapX, snapY) {
        const sz = getGridSizeForType('arrow');
        const footW = sz.width * tileSize;
        const footH = sz.height * tileSize;
        // Snap flush to neighbors
        { const adj = adjustSnapToNeighbors('arrow', snapX, snapY, sz.width, sz.height); snapX = adj.x; snapY = adj.y; }
        const cx = Math.round(snapX + footW / 2);
        const cy = Math.round(snapY + footH / 2);
        const core = Math.round(Math.max(footW, footH) * 0.45);
        // Container element (base)
        const el = document.createElement('div');
        el.className = 'entity build arrow';
        el.style.position = 'absolute';
        el.style.width = `${footW}px`;
        el.style.height = `${footH}px`;
        el.style.left = `${Math.round(cx - footW / 2)}px`;
        el.style.top = `${Math.round(cy - footH / 2)}px`;
        // Use base asset with no-distortion fill
        setEntityElAssetForKind(el, 'arrow', BUILD_ARROWTOWER_BASE_ASSET);
        el.style.pointerEvents = 'none';
        el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
        // Head overlay, centered; preserve aspect ratio
        const headWrap = document.createElement('div');
        headWrap.className = 'arrow-head-wrap';
        headWrap.style.position = 'absolute';
        headWrap.style.left = '50%';
        headWrap.style.top = '50%';
        headWrap.style.width = '120%';
        headWrap.style.height = '120%';
        headWrap.style.pointerEvents = 'none';
        headWrap.style.transform = 'translate(-50%, -50%)';
        const head = document.createElement('div');
        head.className = 'arrow-head';
        head.style.position = 'absolute';
        head.style.left = '0';
        head.style.top = '0';
        head.style.width = '100%';
        head.style.height = '100%';
        head.style.pointerEvents = 'none';
        head.style.backgroundImage = `url('${BUILD_ARROWTOWER_HEAD_ASSET}')`;
        head.style.backgroundRepeat = 'no-repeat';
        head.style.backgroundPosition = 'center center';
        head.style.backgroundSize = 'contain';
        headWrap.appendChild(head);
        el.appendChild(headWrap);
        if (entitiesEl) entitiesEl.appendChild(el);
        // ECS entity
        const eid = ecsCreateEntity();
        Has.Position.add(eid); PositionX[eid] = cx; PositionY[eid] = cy;
        Has.Sprite.add(eid); SpriteEl[eid] = el; SpriteType[eid] = 'arrow';
        Has.Collider.add(eid); ColliderCoreR[eid] = core;
        Has.Type.add(eid); TypeKind[eid] = 'arrow';
        buildings.push({ type: 'arrow', eid, x: cx, y: cy, el, yawDeg: placingYawDeg });
        try { updateEntityGridForEid(eid); } catch (e) { /* ignore */ }
    }

    // Place a Melee Tower composed of a base + a head overlay (no rotation by default)
    function placeMeleeAt(snapX, snapY) {
        const sz = getGridSizeForType('melee');
        const footW = sz.width * tileSize;
        const footH = sz.height * tileSize;
        // Snap flush to neighbors
        { const adj = adjustSnapToNeighbors('melee', snapX, snapY, sz.width, sz.height); snapX = adj.x; snapY = adj.y; }
        const cx = Math.round(snapX + footW / 2);
        const cy = Math.round(snapY + footH / 2);
        const core = Math.round(Math.max(footW, footH) * 0.45);
        // Container element (base)
        const el = document.createElement('div');
        el.className = 'entity build melee';
        el.style.position = 'absolute';
        el.style.width = `${footW}px`;
        el.style.height = `${footH}px`;
        el.style.left = `${Math.round(cx - footW / 2)}px`;
        el.style.top = `${Math.round(cy - footH / 2)}px`;
        // Use base asset with no-distortion fill
        setEntityElAssetForKind(el, 'melee', BUILD_MELEETOWER_BASE_ASSET);
        el.style.pointerEvents = 'none';
        el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
        // Middle overlay, centered and sized; preserve aspect ratio
        const middleWrap = document.createElement('div');
        middleWrap.className = 'melee-middle-wrap';
        middleWrap.style.position = 'absolute';
        // Shift right so the middle spikes protrude beyond the head
        middleWrap.style.left = '70%';
        middleWrap.style.top = '50%';
        middleWrap.style.width = '85%';
        middleWrap.style.height = '85%';
        middleWrap.style.pointerEvents = 'none';
        middleWrap.style.transform = 'translate(-50%, -50%)';
        const middle = document.createElement('div');
        middle.className = 'melee-middle';
        middle.style.position = 'absolute';
        middle.style.left = '0';
        middle.style.top = '0';
        middle.style.width = '100%';
        middle.style.height = '100%';
        middle.style.pointerEvents = 'none';
        middle.style.backgroundImage = `url('${BUILD_MELEETOWER_MIDDLE_ASSET}')`;
        middle.style.backgroundRepeat = 'no-repeat';
        middle.style.backgroundPosition = 'center center';
        middle.style.backgroundSize = 'contain';
        middleWrap.appendChild(middle);
        el.appendChild(middleWrap);
        // Head overlay, centered and sized; preserve aspect ratio
        const headWrap = document.createElement('div');
        headWrap.className = 'melee-head-wrap';
        headWrap.style.position = 'absolute';
        headWrap.style.left = '50%';
        headWrap.style.top = '50%';
        headWrap.style.width = '80%';
        headWrap.style.height = '80%';
        headWrap.style.pointerEvents = 'none';
        headWrap.style.transform = 'translate(-50%, -50%)';
        const head = document.createElement('div');
        head.className = 'melee-head';
        head.style.position = 'absolute';
        head.style.left = '0';
        head.style.top = '0';
        head.style.width = '100%';
        head.style.height = '100%';
        head.style.pointerEvents = 'none';
        head.style.backgroundImage = `url('${BUILD_MELEETOWER_HEAD_ASSET}')`;
        head.style.backgroundRepeat = 'no-repeat';
        head.style.backgroundPosition = 'center center';
        head.style.backgroundSize = 'contain';
        headWrap.appendChild(head);
        el.appendChild(headWrap);
        // Apply rotation to the placed melee tower to match ghost orientation
        el.style.transformOrigin = '50% 50%';
        el.style.transform = `rotate(${placingYawDeg}deg)`;
        if (entitiesEl) entitiesEl.appendChild(el);
        // ECS entity
        const eid = ecsCreateEntity();
        Has.Position.add(eid); PositionX[eid] = cx; PositionY[eid] = cy;
        Has.Sprite.add(eid); SpriteEl[eid] = el; SpriteType[eid] = 'melee';
        Has.Collider.add(eid); ColliderCoreR[eid] = core;
        Has.Type.add(eid); TypeKind[eid] = 'melee';
        buildings.push({ type: 'melee', eid, x: cx, y: cy, el, yawDeg: placingYawDeg });
        try { updateEntityGridForEid(eid); } catch (e) { /* ignore */ }
    }

    // Place a Bomb Tower composed of a base + a head overlay (no rotation by default)
    function placeBombAt(snapX, snapY) {
        const sz = getGridSizeForType('bomb');
        const footW = sz.width * tileSize;
        const footH = sz.height * tileSize;
        // Snap flush to neighbors
        { const adj = adjustSnapToNeighbors('bomb', snapX, snapY, sz.width, sz.height); snapX = adj.x; snapY = adj.y; }
        const cx = Math.round(snapX + footW / 2);
        const cy = Math.round(snapY + footH / 2);
        const core = Math.round(Math.max(footW, footH) * 0.45);
        // Container element (base)
        const el = document.createElement('div');
        el.className = 'entity build bomb';
        el.style.position = 'absolute';
        el.style.width = `${footW}px`;
        el.style.height = `${footH}px`;
        el.style.left = `${Math.round(cx - footW / 2)}px`;
        el.style.top = `${Math.round(cy - footH / 2)}px`;
        // Use base asset with no-distortion fill
        setEntityElAssetForKind(el, 'bomb', BUILD_BOMBTOWER_BASE_ASSET);
        el.style.pointerEvents = 'none';
        el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
        // Static head overlay, centered and sized; preserve aspect ratio
        const headWrap = document.createElement('div');
        headWrap.className = 'bomb-head-wrap';
        headWrap.style.position = 'absolute';
        headWrap.style.left = '50%';
        headWrap.style.top = '50%';
        headWrap.style.width = '30%';
        headWrap.style.height = '30%';
        headWrap.style.pointerEvents = 'none';
        headWrap.style.transform = 'translate(-50%, -50%)';
        const head = document.createElement('div');
        head.className = 'bomb-head';
        head.style.position = 'absolute';
        head.style.left = '0';
        head.style.top = '0';
        head.style.width = '100%';
        head.style.height = '100%';
        head.style.pointerEvents = 'none';
        head.style.backgroundImage = `url('${BUILD_BOMBTOWER_HEAD_ASSET}')`;
        head.style.backgroundRepeat = 'no-repeat';
        head.style.backgroundPosition = 'center center';
        head.style.backgroundSize = 'contain';
        headWrap.appendChild(head);
        el.appendChild(headWrap);
        if (entitiesEl) entitiesEl.appendChild(el);
        // ECS entity
        const eid = ecsCreateEntity();
        Has.Position.add(eid); PositionX[eid] = cx; PositionY[eid] = cy;
        Has.Sprite.add(eid); SpriteEl[eid] = el; SpriteType[eid] = 'bomb';
        Has.Collider.add(eid); ColliderCoreR[eid] = core;
        Has.Type.add(eid); TypeKind[eid] = 'bomb';
        buildings.push({ type: 'bomb', eid, x: cx, y: cy, el, yawDeg: placingYawDeg });
        try { updateEntityGridForEid(eid); } catch (e) { /* ignore */ }
    }

    // Place a Cannon Tower composed of a base + a head overlay (no rotation by default)
    function placeCannonAt(snapX, snapY) {
        const sz = getGridSizeForType('cannon');
        const footW = sz.width * tileSize;
        const footH = sz.height * tileSize;
        // Snap flush to neighbors
        { const adj = adjustSnapToNeighbors('cannon', snapX, snapY, sz.width, sz.height); snapX = adj.x; snapY = adj.y; }
        const cx = Math.round(snapX + footW / 2);
        const cy = Math.round(snapY + footH / 2);
        const core = Math.round(Math.max(footW, footH) * 0.45);
        // Container element (base)
        const el = document.createElement('div');
        el.className = 'entity build cannon';
        el.style.position = 'absolute';
        el.style.width = `${footW}px`;
        el.style.height = `${footH}px`;
        el.style.left = `${Math.round(cx - footW / 2)}px`;
        el.style.top = `${Math.round(cy - footH / 2)}px`;
        // Use base asset with no-distortion fill
        setEntityElAssetForKind(el, 'cannon', BUILD_CANNONTOWER_BASE_ASSET);
        el.style.pointerEvents = 'none';
        el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
        // Head overlay, centered and sized; preserve aspect ratio
        const headWrap = document.createElement('div');
        headWrap.className = 'cannon-head-wrap';
        headWrap.style.position = 'absolute';
        headWrap.style.left = '50%';
        headWrap.style.top = '50%';
        headWrap.style.width = '120%';
        headWrap.style.height = '120%';
        headWrap.style.pointerEvents = 'none';
        headWrap.style.transform = 'translate(-50%, -50%)';
        const head = document.createElement('div');
        head.className = 'cannon-head';
        head.style.position = 'absolute';
        head.style.left = '0';
        head.style.top = '0';
        head.style.width = '100%';
        head.style.height = '100%';
        head.style.pointerEvents = 'none';
        head.style.backgroundImage = `url('${BUILD_CANNONTOWER_HEAD_ASSET}')`;
        head.style.backgroundRepeat = 'no-repeat';
        head.style.backgroundPosition = 'center center';
        head.style.backgroundSize = 'contain';
        headWrap.appendChild(head);
        el.appendChild(headWrap);
        if (entitiesEl) entitiesEl.appendChild(el);
        // ECS entity
        const eid = ecsCreateEntity();
        Has.Position.add(eid); PositionX[eid] = cx; PositionY[eid] = cy;
        Has.Sprite.add(eid); SpriteEl[eid] = el; SpriteType[eid] = 'cannon';
        Has.Collider.add(eid); ColliderCoreR[eid] = core;
        Has.Type.add(eid); TypeKind[eid] = 'cannon';
        buildings.push({ type: 'cannon', eid, x: cx, y: cy, el, yawDeg: placingYawDeg });
        try { updateEntityGridForEid(eid); } catch (e) { /* ignore */ }
    }

    // Place a Mage Tower composed of a base + a head overlay (no rotation by default)
    function placeMageAt(snapX, snapY) {
        const sz = getGridSizeForType('mage');
        const footW = sz.width * tileSize;
        const footH = sz.height * tileSize;
        // Snap flush to neighbors
        { const adj = adjustSnapToNeighbors('mage', snapX, snapY, sz.width, sz.height); snapX = adj.x; snapY = adj.y; }
        const cx = Math.round(snapX + footW / 2);
        const cy = Math.round(snapY + footH / 2);
        const core = Math.round(Math.max(footW, footH) * 0.45);
        // Container element (base)
        const el = document.createElement('div');
        el.className = 'entity build mage';
        el.style.position = 'absolute';
        el.style.width = `${footW}px`;
        el.style.height = `${footH}px`;
        el.style.left = `${Math.round(cx - footW / 2)}px`;
        el.style.top = `${Math.round(cy - footH / 2)}px`;
        // Use base asset with no-distortion fill
        setEntityElAssetForKind(el, 'mage', BUILD_MAGETOWER_BASE_ASSET);
        el.style.pointerEvents = 'none';
        el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
        // Head/projectile overlay: centered wrapper to avoid animation/transform conflicts, sized to avoid distortion
        const headWrap = document.createElement('div');
        headWrap.className = 'mage-head-wrap';
        headWrap.style.position = 'absolute';
        headWrap.style.left = '50%';
        headWrap.style.top = '50%';
        headWrap.style.width = '50%';
        headWrap.style.height = '50%';
        headWrap.style.pointerEvents = 'none';
        headWrap.style.transform = 'translate(-50%, -50%)';
        const head = document.createElement('div');
        head.className = 'mage-head';
        head.style.position = 'absolute';
        head.style.left = '0';
        head.style.top = '0';
        head.style.width = '100%';
        head.style.height = '100%';
        head.style.pointerEvents = 'none';
        head.style.backgroundImage = `url('${BUILD_MAGETOWER_HEAD_ASSET}')`;
        head.style.backgroundRepeat = 'no-repeat';
        head.style.backgroundPosition = 'center center';
        head.style.backgroundSize = 'contain';
        headWrap.appendChild(head);
        el.appendChild(headWrap);
        if (entitiesEl) entitiesEl.appendChild(el);
        // ECS entity
        const eid = ecsCreateEntity();
        Has.Position.add(eid); PositionX[eid] = cx; PositionY[eid] = cy;
        Has.Sprite.add(eid); SpriteEl[eid] = el; SpriteType[eid] = 'mage';
        Has.Collider.add(eid); ColliderCoreR[eid] = core;
        Has.Type.add(eid); TypeKind[eid] = 'mage';
        buildings.push({ type: 'mage', eid, x: cx, y: cy, el, yawDeg: placingYawDeg });
        try { updateEntityGridForEid(eid); } catch (e) { /* ignore */ }
    }

    // Place a gold mine composed of a base + a rotating head overlay
    function placeGoldmineAt(snapX, snapY) {
        const sz = getGridSizeForType('goldmine');
        const footW = sz.width * tileSize;
        const footH = sz.height * tileSize;
        // Snap flush to neighbors
        { const adj = adjustSnapToNeighbors('goldmine', snapX, snapY, sz.width, sz.height); snapX = adj.x; snapY = adj.y; }
        const cx = Math.round(snapX + footW / 2);
        const cy = Math.round(snapY + footH / 2);
        const core = Math.round(Math.max(footW, footH) * 0.45);
        // Container element (base)
        const el = document.createElement('div');
        el.className = 'entity build goldmine';
        el.style.position = 'absolute';
        el.style.width = `${footW}px`;
        el.style.height = `${footH}px`;
        el.style.left = `${Math.round(cx - footW / 2)}px`;
        el.style.top = `${Math.round(cy - footH / 2)}px`;
        // Use base asset with same no-distortion over-zoom as stash
        setEntityElAssetForKind(el, 'goldmine', BUILD_GOLDMINE_BASE_ASSET);
        el.style.pointerEvents = 'none';
        el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
        // Rotating head overlay: use a wrapper for centering (translate), and an inner for rotation
        ensureSpinKeyframes();
        const headWrap = document.createElement('div');
        headWrap.className = 'goldmine-head-wrap';
        headWrap.style.position = 'absolute';
        headWrap.style.left = '50%';
        headWrap.style.top = '50%';
        headWrap.style.width = '96%';
        headWrap.style.height = '96%';
        headWrap.style.pointerEvents = 'none';
        headWrap.style.transform = 'translate(-50%, -50%)';
        const head = document.createElement('div');
        head.className = 'goldmine-head';
        head.style.position = 'absolute';
        head.style.left = '0';
        head.style.top = '0';
        head.style.width = '100%';
        head.style.height = '100%';
        head.style.pointerEvents = 'none';
        head.style.backgroundImage = `url('${BUILD_GOLDMINE_HEAD_ASSET}')`;
        head.style.backgroundRepeat = 'no-repeat';
        head.style.backgroundPosition = 'center center';
        head.style.backgroundSize = 'contain';
        head.style.transformOrigin = '50% 50%';
        head.style.animation = 'spin 4s linear infinite';
        headWrap.appendChild(head);
        el.appendChild(headWrap);
        if (entitiesEl) entitiesEl.appendChild(el);
        // ECS entity
        const eid = ecsCreateEntity();
        Has.Position.add(eid); PositionX[eid] = cx; PositionY[eid] = cy;
        Has.Sprite.add(eid); SpriteEl[eid] = el; SpriteType[eid] = 'goldmine';
        Has.Collider.add(eid); ColliderCoreR[eid] = core;
        Has.Type.add(eid); TypeKind[eid] = 'goldmine';
        buildings.push({ type: 'goldmine', eid, x: cx, y: cy, el, yawDeg: placingYawDeg });
        try { updateEntityGridForEid(eid); } catch (e) { /* ignore */ }
    }

    // Place a generic kind at the snapped position (zero cost)
    function placeKindAt(kind, snapX, snapY) {
        // Specialized placement for composite builds
        if (kind === 'goldmine') {
            placeGoldmineAt(snapX, snapY);
            return;
        } else if (kind === 'mage') {
            placeMageAt(snapX, snapY);
            return;
        } else if (kind === 'bomb') {
            placeBombAt(snapX, snapY);
            return;
        } else if (kind === 'cannon') {
            placeCannonAt(snapX, snapY);
            return;
        } else if (kind === 'arrow') {
            placeArrowAt(snapX, snapY);
            return;
        } else if (kind === 'melee') {
            placeMeleeAt(snapX, snapY);
            return;
        }
        const sz = getGridSizeForType(kind);
        const footW = sz.width * tileSize;
        const footH = sz.height * tileSize;
        // Snap flush to existing builds if near
        { const adj = adjustSnapToNeighbors(kind, snapX, snapY, sz.width, sz.height); snapX = adj.x; snapY = adj.y; }
        const cx = Math.round(snapX + footW / 2);
        const cy = Math.round(snapY + footH / 2);
        const core = Math.round(Math.max(footW, footH) * 0.45);
        const el = document.createElement('div');
        el.className = `entity build ${kind}`;
        el.style.position = 'absolute';
        el.style.width = `${footW}px`;
        el.style.height = `${footH}px`;
        el.style.left = `${Math.round(cx - footW / 2)}px`;
        el.style.top = `${Math.round(cy - footH / 2)}px`;
        const assets = getBuildAssetsForKind(kind);
        if (assets) {
            loadImageWithFallback(assets.primary, assets.fallback, (url) => setEntityElAssetForKind(el, kind, url));
        }
        el.style.pointerEvents = 'none';
        el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
        if (entitiesEl) entitiesEl.appendChild(el);
        const eid = ecsCreateEntity();
        Has.Position.add(eid); PositionX[eid] = cx; PositionY[eid] = cy;
        Has.Sprite.add(eid); SpriteEl[eid] = el; SpriteType[eid] = kind;
        Has.Collider.add(eid); ColliderCoreR[eid] = core;
        Has.Type.add(eid); TypeKind[eid] = kind;
        buildings.push({ type: kind, eid, x: cx, y: cy, el, yawDeg: placingYawDeg });
        try { updateEntityGridForEid(eid); } catch (e) { /* ignore */ }
    }

    function layoutBuildings() {
        // Resize/reposition buildings when tileSize changes
        for (const b of buildings) {
            const sz = getGridSizeForType(b.type);
            const footW = sz.width * tileSize;
            const footH = sz.height * tileSize;
            const core = Math.round(Math.max(footW, footH) * (b.type === 'stash' ? 0.62 : 0.45));
            b.el.style.width = `${footW}px`;
            b.el.style.height = `${footH}px`;
            b.el.style.left = `${Math.round(b.x - footW / 2)}px`;
            b.el.style.top = `${Math.round(b.y - footH / 2)}px`;
            if (b.eid) ColliderCoreR[b.eid] = core;
        }
    }

    // --- Save / Load helpers ---
    const SAVE_LIST_KEY = 'zc_save_list';
    const SAVE_KEY_PREFIX = 'zc_save_';
    function _saveKey(name) { return `${SAVE_KEY_PREFIX}${name}`; }
    function loadSaveList() {
        try { return JSON.parse(localStorage.getItem(SAVE_LIST_KEY) || '[]'); } catch { return []; }
    }
    function persistSaveList(list) {
        try { localStorage.setItem(SAVE_LIST_KEY, JSON.stringify(Array.from(new Set(list)))); } catch (e) { /* ignore */ }
    }
    function populateSaveSelect() {
        if (!selectSave) return;
        const list = loadSaveList();
        // Clear existing
        while (selectSave.options.length > 1) selectSave.remove(1);
        for (const name of list) {
            const opt = document.createElement('option');
            opt.value = name; opt.textContent = name;
            selectSave.appendChild(opt);
        }
    }
    function snapshotGameState() {
        const buildingSnaps = buildings.map(b => ({ type: b.type, x: Math.round(b.x), y: Math.round(b.y), yawDeg: b.yawDeg || 0 }));
        // Derive robust player position from camera if globals are stale
        const viewW_now = gameMap ? gameMap.clientWidth : 0;
        const viewH_now = gameMap ? gameMap.clientHeight : 0;
        // If playerWorldX/Y are finite numbers, use them directly (0 is valid). Otherwise derive from camera center.
        const derivedPX = Number.isFinite(playerWorldX) ? Math.round(playerWorldX) : Math.round(worldX + viewW_now / 2);
        const derivedPY = Number.isFinite(playerWorldY) ? Math.round(playerWorldY) : Math.round(worldY + viewH_now / 2);
        // Persist ALL nature nodes (including generated and player-placed), along with remaining hits
        const natureSnap = natureNodes.map(n => ({
            type: n.type,
            x: Math.round(n.x),
            y: Math.round(n.y),
            hits: (n.eid && typeof HarvestableHits[n.eid] === 'number') ? HarvestableHits[n.eid] : undefined,
            playerPlaced: !!n.playerPlaced,
        }));
        const snap = {
            version: 2,
            ts: Date.now(),
            playerName: currentPlayerName || '',
            resources: { ...resources },
            waveLevel,
            playerWorldX: derivedPX, playerWorldY: derivedPY,
            worldX, worldY,
            stashPlaced,
            buildings: buildingSnaps,
            nature: natureSnap,
            todElapsedMs: (t0 === null ? 0 : Math.max(0, Date.now() - t0)),
        };
        try { console.log('[Save] Snapshot position', { px: derivedPX, py: derivedPY, worldX, worldY }); } catch (e) { /* ignore */ }
        return snap;
    }
    function clearAllBuildings() {
        try {
            for (const b of buildings) {
                if (b && b.el && b.el.parentElement) b.el.parentElement.removeChild(b.el);
                if (b && b.eid) ecsDestroyEntity(b.eid);
            }
        } catch (e) { /* ignore */ }
        buildings.length = 0;
    }
    function applySnapshot(snap) {
        if (!snap || typeof snap !== 'object') return;
        // Clear dynamic world and rebuild
        clearAllBuildings();
        natureNodes.length = 0;
        if (entitiesEl) entitiesEl.innerHTML = '';
        ecsDestroyAllNature();
        ensureEntitiesLayer();
        // Rebuild nature from snapshot if present; otherwise fall back to generating default
        if (Array.isArray(snap.nature) && snap.nature.length > 0) {
            for (const n of snap.nature) {
                const t = n.type || 'tree';
                const cx = typeof n.x === 'number' ? n.x : 0;
                const cy = typeof n.y === 'number' ? n.y : 0;
                placeNatureAt(t, cx, cy, !!n.playerPlaced, (typeof n.hits === 'number') ? n.hits : undefined);
            }
            try { layoutNatureNodes(); } catch (e) { /* ignore */ }
        } else {
            // Backward compatibility: generate base world and re-apply player-placed nature if provided
            spawnNatureNodes();
            if (Array.isArray(snap.playerNature)) {
                for (const n of snap.playerNature) {
                    const sz = getGridSizeForType(n.type || 'tree');
                    const footW = sz.width * tileSize;
                    const footH = sz.height * tileSize;
                    const snapX = Math.round((n.x || 0) - footW / 2);
                    const snapY = Math.round((n.y || 0) - footH / 2);
                    placeAdminNatureAt(n.type || 'tree', snapX, snapY);
                }
            }
        }
        // Restore player/camera
        if (typeof snap.playerWorldX === 'number') playerWorldX = snap.playerWorldX;
        if (typeof snap.playerWorldY === 'number') playerWorldY = snap.playerWorldY;
        try { console.log('[Load] Loaded position', { px: playerWorldX, py: playerWorldY }); } catch (e) { /* ignore */ }
        // Ignore saved worldX/worldY to avoid inheriting pre-game camera state; recenter later
        // Restore TOD elapsed if present
        if (typeof snap.todElapsedMs === 'number' && isFinite(snap.todElapsedMs) && snap.todElapsedMs >= 0) {
            savedTodElapsedMs = snap.todElapsedMs;
        } else {
            savedTodElapsedMs = null;
        }
        // Restore resources and wave
        try { setResources(snap.resources || resources); } catch { resources.wood = resources.wood||0; }
        try { setWaveLevel(snap.waveLevel || 0); } catch { waveLevel = snap.waveLevel || 0; }
        // Restore buildings
        if (Array.isArray(snap.buildings)) {
            for (const b of snap.buildings) {
                const sz = getGridSizeForType(b.type);
                const footW = sz.width * tileSize;
                const footH = sz.height * tileSize;
                const snapX = Math.round((b.x || 0) - footW / 2);
                const snapY = Math.round((b.y || 0) - footH / 2);
                if (b.type === 'stash') {
                    placeStashAt(snapX, snapY);
                } else {
                    placeKindAt(b.type, snapX, snapY);
                }
            }
        }
        // playerNature handled above for backward-compat mode
        // Restore stash gating
        stashPlaced = !!snap.stashPlaced || buildings.some(b => b.type === 'stash');
        try { updateBuildMenuGating(); } catch (e) { /* ignore */ }
        // Layout
        updateTilesPosition();
        updateMinimapPosition();
        updateResourceUI();
        updateHealthUI();
    }
    function saveGame(name) {
        const key = _saveKey(name);
        const data = snapshotGameState();
        try {
            localStorage.setItem(key, JSON.stringify(data));
            const list = loadSaveList();
            if (!list.includes(name)) { list.push(name); persistSaveList(list); }
            if (btnSaveGame) {
                btnSaveGame.style.boxShadow = '0 0 10px rgba(255,255,255,0.5)';
                setTimeout(() => { if (btnSaveGame) btnSaveGame.style.boxShadow = ''; }, 300);
            }
        } catch (e) { console.warn('Save failed', e); }
    }
    function loadGame(name) {
        try {
            const raw = localStorage.getItem(_saveKey(name));
            if (!raw) return null;
            const snap = JSON.parse(raw);
            applySnapshot(snap);
            return snap;
        } catch (e) {
            console.warn('Load failed', e);
            return null;
        }
    }
    function startAutosave() {
        try { if (_autosaveTimer) clearInterval(_autosaveTimer); } catch (e) { /* ignore */ }
        _autosaveTimer = setInterval(() => {
            if (gameStarted && currentSaveName) saveGame(currentSaveName);
        }, 180000); // 3 minutes
    }
    function stopAutosave() { try { if (_autosaveTimer) clearInterval(_autosaveTimer); } catch (e) { /* ignore */ } _autosaveTimer = null; }
    // Ensure camera is centered on current player position and clamped to world bounds
    function recenterCameraToPlayer() {
        try {
            computeTileSizeAndGrid();
            const viewW = gameMap.clientWidth;
            const viewH = gameMap.clientHeight;
            const worldW = WORLD_COLS * tileSize;
            const worldH = WORLD_ROWS * tileSize;
            const maxX = Math.max(0, worldW - viewW);
            const maxY = Math.max(0, worldH - viewH);
            const camX = Math.round((playerWorldX || 0) - viewW / 2);
            const camY = Math.round((playerWorldY || 0) - viewH / 2);
            worldX = Math.max(0, Math.min(maxX, camX));
            worldY = Math.max(0, Math.min(maxY, camY));
            updateTilesPosition();
            try { console.log('[Recenter] Camera', { worldX, worldY, px: playerWorldX, py: playerWorldY }); } catch (e) { /* ignore */ }
        } catch (e) { /* ignore */ }
    }
    function initLanding() {
        if (!landingScreen || !landingDialog) return;
        populateSaveSelect();
        landingScreen.style.display = 'block';
        try { document.body.classList.add('landing-active'); } catch (e) { /* ignore */ }
        if (btnSaveGame) { btnSaveGame.style.display = 'none'; btnSaveGame.setAttribute('aria-hidden', 'true'); }
        if (player) player.style.display = 'none';
        // Hide all HUD/interactive UI for a clean landing background
        hideHudForLanding(true);
        // Update input enable/disable based on whether an existing save is selected
        function updateLandingFieldsState() {
            const hasExisting = !!(selectSave && selectSave.value && selectSave.value.trim() !== '');
            if (hasExisting) {
                if (inputPlayerName) {
                    inputPlayerName.value = '';
                    inputPlayerName.disabled = true;
                    try { inputPlayerName.removeAttribute('required'); } catch (e) { /* ignore */ }
                }
                if (inputSaveName) {
                    inputSaveName.value = '';
                    inputSaveName.disabled = true;
                }
            } else {
                if (inputPlayerName) {
                    inputPlayerName.disabled = false;
                    try { inputPlayerName.setAttribute('required', ''); } catch (e) { /* ignore */ }
                }
                if (inputSaveName) {
                    inputSaveName.disabled = false;
                }
            }
        }
        // Center camera inside the world so no OOB tiles show
        try {
            computeTileSizeAndGrid();
            const viewW = gameMap.clientWidth;
            const viewH = gameMap.clientHeight;
            const worldW = WORLD_COLS * tileSize;
            const worldH = WORLD_ROWS * tileSize;
            const maxX = Math.max(0, worldW - viewW);
            const maxY = Math.max(0, worldH - viewH);
            worldX = Math.max(0, Math.min(maxX, Math.round((worldW - viewW) / 2)));
            worldY = Math.max(0, Math.min(maxY, Math.round((worldH - viewH) / 2)));
            updateTilesPosition();
        } catch (e) { /* ignore */ }
        // Wire select change to toggle fields immediately
        if (selectSave && !selectSave._wiredLandingToggle) {
            selectSave._wiredLandingToggle = true;
            selectSave.addEventListener('change', () => updateLandingFieldsState());
        }
        // Apply initial state after populating saves
        updateLandingFieldsState();
        if (!landingDialog._wired) {
            landingDialog._wired = true;
            landingDialog.addEventListener('submit', (e) => {
                e.preventDefault();
                const chosen = (selectSave && selectSave.value) ? selectSave.value.trim() : '';
                const newName = (inputSaveName && inputSaveName.value) ? inputSaveName.value.trim() : '';
                const pname = (inputPlayerName && inputPlayerName.value) ? inputPlayerName.value.trim() : '';
                currentPlayerName = pname || 'Player';
                currentSaveName = chosen || newName || 'default';
                // Start gameplay and load if chosen
                startGameplay({ loadName: chosen ? currentSaveName : null });
            });
        }
    }
    function hideHudForLanding(hide) {
        const disp = hide ? 'none' : '';
        try { if (timebar) timebar.style.display = disp; } catch (e) { /* ignore */ }
        try { if (timebarBg) timebarBg.style.display = disp; } catch (e) { /* ignore */ }
        try { if (timebarNight) { timebarNight.style.display = disp; timebarNight.style.opacity = '0'; } } catch (e) { /* ignore */ }
        try { if (resourcePanel) resourcePanel.style.display = disp; } catch (e) { /* ignore */ }
        try { if (healthbar) healthbar.style.display = disp; } catch (e) { /* ignore */ }
        try { if (typeof healthbarBg !== 'undefined' && healthbarBg) healthbarBg.style.display = disp; } catch (e) { /* ignore */ }
        try { if (inventory) inventory.style.display = disp; } catch (e) { /* ignore */ }
        try { if (buildMenu) buildMenu.style.display = disp; } catch (e) { /* ignore */ }
        try { if (adminConsole) adminConsole.style.display = disp; } catch (e) { /* ignore */ }
        try { if (minimap) minimap.style.display = disp; } catch (e) { /* ignore */ }
        try { if (debugHud) debugHud.style.display = 'none'; } catch (e) { /* ignore */ }
        try { if (debugBounds) debugBounds.style.display = 'none'; } catch (e) { /* ignore */ }
        try { if (crosshair) crosshair.style.display = 'none'; } catch (e) { /* ignore */ }
        try { if (oobMask) oobMask.style.display = 'none'; } catch (e) { /* ignore */ }
        try { if (wallOverlay) wallOverlay.style.display = 'none'; } catch (e) { /* ignore */ }
        try { if (todOverlay) { todOverlay.style.display = hide ? 'none' : ''; todOverlay.style.opacity = '0'; } } catch (e) { /* ignore */ }
    }
    function startGameplay({ loadName } = {}) {
        if (gameStarted) return;
        // Load or start new
        if (loadName) {
            loadGame(loadName);
        } else {
            // New game: pick a spawn
            spawnPlayerBottomLeft();
            // Reset basic state
            stashPlaced = false;
            setResources({ wood: 0, stone: 0, gold: 0, tokens: 0 });
            setWaveLevel(0);
        }
        if (player) player.style.display = 'block';
        // Hide landing
        if (landingScreen) landingScreen.style.display = 'none';
        try { document.body.classList.remove('landing-active'); } catch (e) { /* ignore */ }
        // Restore HUD for gameplay
        hideHudForLanding(false);
        // After loading or spawning, force camera to center on the player's saved position
        recenterCameraToPlayer();
        // Wire save button once
        if (btnSaveGame && !btnSaveGame._wired) {
            btnSaveGame._wired = true;
            btnSaveGame.addEventListener('click', (e) => { e.stopPropagation(); if (currentSaveName) saveGame(currentSaveName); });
        }
        if (btnSaveGame) { btnSaveGame.style.display = 'block'; btnSaveGame.removeAttribute('aria-hidden'); }
        // Post-layout init and start loop
        const nowPerf = performance.now();
        const nowWall = Date.now();
        // Use restored TOD elapsed when available, otherwise start fresh at day start
        if (savedTodElapsedMs !== null) {
            t0 = Math.max(0, nowWall - savedTodElapsedMs);
        } else {
            t0 = nowWall;
        }
        timebarT0 = nowPerf;
        postLayoutStart();
        gameStarted = true;
        // Recenter once more after layout and once we've marked gameplay started
        try {
            requestAnimationFrame(() => {
                recenterCameraToPlayer();
            });
        } catch (e) { /* ignore */ }
        startAutosave();
    }

    // Spawn helper: place player within a 10-tile radius in the bottom-left corner
    function spawnPlayerBottomLeft() {
        // Ensure sizing is up-to-date
        computeTileSizeAndGrid();
        const viewW = gameMap.clientWidth;
        const viewH = gameMap.clientHeight;
        const worldW = WORLD_COLS * tileSize;
        const worldH = WORLD_ROWS * tileSize;
        const maxX = Math.max(0, worldW - viewW);
        const maxY = Math.max(0, worldH - viewH);

        // Choose a spawn so that, when centered, the camera is not immediately clamped by edges
        // X: between (viewW/2 + 6t) and (viewW/2 + 10t) from the left
        // Y: between (worldH - (viewH/2 + 10t)) and (worldH - (viewH/2 + 6t)) from the top
        const t6 = tileSize * 6;
        const t10 = tileSize * 10;
        const minSpawnX = Math.min(worldW - tileSize, Math.max(t6 + viewW / 2, 0));
        const maxSpawnX = Math.min(worldW - tileSize, Math.max(t10 + viewW / 2, minSpawnX + tileSize));
        const spawnX = minSpawnX + Math.random() * Math.max(tileSize, (maxSpawnX - minSpawnX));

        const minSpawnY = Math.max(viewH / 2 + t6, 0);
        const maxSpawnY = Math.max(viewH / 2 + t10, minSpawnY + tileSize);
        // Translate to bottom-left band: pick distance from bottom using same range
        const distFromBottom = minSpawnY + Math.random() * Math.max(tileSize, (maxSpawnY - minSpawnY));
        const spawnY = Math.min(worldH - tileSize, Math.max(tileSize, worldH - distFromBottom));

        // Convert player-centered spawn into camera top-left (worldX/worldY)
        // Set player world position first
        playerWorldX = spawnX;
        playerWorldY = spawnY;
        // Then derive camera from player position
        const camX = Math.round(playerWorldX - viewW / 2);
        const camY = Math.round(playerWorldY - viewH / 2);
        worldX = Math.max(0, Math.min(maxX, camX));
        worldY = Math.max(0, Math.min(maxY, camY));
    }
    // Initial landing render: build map & nature only (no player, no loop)
    buildTiles();
    ensureEntitiesLayer();
    spawnNatureNodes();
    updateTilesPosition();
    updateMinimapSize();
    updateMinimapPosition();
    updateInventoryLayout();
    updateBuildMenuLayout();
    // Ensure TOD fullscreen overlay is hidden while disabled
    if (todOverlay && !TOD_ENABLED) {
        todOverlay.style.display = 'none';
        todOverlay.style.opacity = '0';
    }
    // Hide timebar-night overlay entirely so time bar visuals remain unchanged
    if (timebarNight) {
        timebarNight.style.display = 'none';
        timebarNight.style.opacity = '0';
    }
    // Show landing UI and wait for player to start
    initLanding();
    // Defer initial timebar/TOD update until post-layout to anchor t=0 precisely
    // Post-layout pass to ensure correct measurements and alignment
    // Admin helpers
    function updateAdminConsoleLayout() {
        if (!adminConsole) return;
        const h = Math.max(8, Math.round(tileSize * 0.32));
        const gapTB = Math.max(14, Math.round(tileSize * 0.5));
        const bottomVal = 12 + (3 * tileSize) + gapTB; // timebar bottom
        const gapAdmin = Math.max(10, Math.round(tileSize * 0.75));
        const adminBottom = bottomVal + h + gapAdmin;
        adminConsole.style.left = '16px';
        adminConsole.style.bottom = `${adminBottom}px`;
    }
    function wireAdminConsole() {
        if (!adminConsole || adminConsole._wired) return;
        adminConsole._wired = true;
        if (btnPauseTime) {
            btnPauseTime.addEventListener('click', (e) => {
                e.stopPropagation();
                timePaused = !timePaused;
                btnPauseTime.textContent = timePaused ? 'Resume Time' : 'Pause Time';
            });
        }
        if (btnGive999) {
            btnGive999.addEventListener('click', (e) => {
                e.stopPropagation();
                setResources({ wood: 999, stone: 999, gold: 999, tokens: resources.tokens });
            });
        }
        function activateAdminPlace(kind) {
            try { setMode('build'); } catch (e) { /* ignore */ }
            placingAdminNature = kind; // 'tree' or 'stone'
            placingKind = kind; // reuse placement flow and snapping/grid sizes
            placingActive = true;
            ensureGhostEl();
            const sz = getGridSizeForType(kind);
            const w = sz.width * tileSize;
            const h = sz.height * tileSize;
            const pad = getGhostPadPx();
            placingGhost.style.width = `${w + pad * 2}px`;
            placingGhost.style.height = `${h + pad * 2}px`;
            placingGhost.style.backgroundImage = '';
            if (placingGhostSprite) {
                placingGhostSprite.style.width = `${w}px`;
                placingGhostSprite.style.height = `${h}px`;
                placingGhostSprite.style.left = `${pad}px`;
                placingGhostSprite.style.top = `${pad}px`;
                const asset = (kind === 'tree') ? "assets/map/nature/entities-tree.svg" : "assets/map/nature/entities-stone.svg";
                setGhostSpriteAsset(asset, true);
            }
            rebuildGhostCells(sz.width, sz.height);
            placingYawDeg = 0; updateGhostRotation();
            setEdgeOverlaysVisible(true);
            try { updateBuildEdgeOverlays(); } catch (e) { /* ignore */ }
            updateGhostStyle(false);
        }
        if (btnPlaceTree) {
            btnPlaceTree.addEventListener('click', (e) => { e.stopPropagation(); activateAdminPlace('tree'); });
        }
        if (btnPlaceStone) {
            btnPlaceStone.addEventListener('click', (e) => { e.stopPropagation(); activateAdminPlace('stone'); });
        }
        if (btnExportNature) {
            btnExportNature.addEventListener('click', (e) => {
                e.stopPropagation();
                const data = natureNodes.filter(n => n && n.playerPlaced).map(n => ({ type: n.type, x: Math.round(n.x), y: Math.round(n.y) }));
                const blob = new Blob([JSON.stringify({ nodes: data }, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'player-nature.json';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                console.log('[Admin] Exported player-placed nature nodes:', data.length);
            });
        }
        if (btnDelete) {
            btnDelete.addEventListener('click', (e) => {
                e.stopPropagation();
                adminDeleteActive = !adminDeleteActive;
                if (adminDeleteActive) btnDelete.classList.add('active'); else btnDelete.classList.remove('active');
            });
        }
    }
    function placeAdminNatureAt(type, snapX, snapY) {
        ensureEntitiesLayer();
        const el = document.createElement('div');
        el.className = `entity nature ${type}`;
        el.style.position = 'absolute';
        el.style.backgroundRepeat = 'no-repeat';
        el.style.backgroundSize = '100% 100%';
        el.style.pointerEvents = 'none';
        el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
        el.style.willChange = 'transform';
        el.style.backgroundImage = (type === 'tree') ? "url('assets/map/nature/entities-tree.svg')" : "url('assets/map/nature/entities-stone.svg')";
        const cx = Math.round(snapX + (getGridSizeForType(type).width * tileSize) / 2);
        const cy = Math.round(snapY + (getGridSizeForType(type).height * tileSize) / 2);
        const node = { type, x: cx, y: cy, el, playerPlaced: true };
        node.eid = ecsCreateNatureNode(type, cx, cy, el);
        natureNodes.push(node);
        if (entitiesEl) entitiesEl.appendChild(el);
        try { layoutNatureNodes(); } catch (e) { /* ignore */ }
    }
    // Place a nature node at an exact center position (used when loading from save)
    function placeNatureAt(type, cx, cy, playerPlaced = false, hits) {
        ensureEntitiesLayer();
        const el = document.createElement('div');
        el.className = `entity nature ${type}`;
        el.style.position = 'absolute';
        el.style.backgroundRepeat = 'no-repeat';
        el.style.backgroundSize = '100% 100%';
        el.style.pointerEvents = 'none';
        el.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))';
        el.style.willChange = 'transform';
        el.style.backgroundImage = (type === 'tree') ? "url('assets/map/nature/entities-tree.svg')" : "url('assets/map/nature/entities-stone.svg')";
        const node = { type, x: Math.round(cx), y: Math.round(cy), el, playerPlaced: !!playerPlaced };
        node.eid = ecsCreateNatureNode(type, node.x, node.y, el);
        if (typeof hits === 'number' && node.eid) {
            try { HarvestableHits[node.eid] = hits; } catch (e) { /* ignore */ }
        }
        natureNodes.push(node);
        if (entitiesEl) entitiesEl.appendChild(el);
    }
    function postLayoutStart() {
        updateTimebarSizeAndPos();
        updateHealthbarSizeAndPos();
        updateResourcePanelSizeAndPos();
        updateHealthUI();
        updateResourceUI();
        // Apply handheld item visuals after first correct layout
        renderInventory();
        wireInventorySlots();
        wireBuildMenuInteractions();
        wireAdminConsole();
        try { updateAdminConsoleLayout(); } catch (e) { /* ignore */ }
        // Apply initial stash-first gating now that the build menu is wired
        try { updateBuildMenuGating(); } catch (e) { /* ignore */ }
        // Equip initial selection (slot 0 at start)
        setSelectedInventory(0);
        ensurePlayerHeldLayer();
        // Wire and initialize mode toggle
        if (modeToggle) {
            modeToggle.dataset.mode = 'combat';
            mode = 'combat';
            // Click toggles mode
            modeToggle.addEventListener('click', (ev) => {
                ev.stopPropagation();
                setMode(mode === 'combat' ? 'build' : 'combat');
            });
        }
        // No drag UI; switch to mouse-follow orbit instead
        // Reset anchors at the exact moment of the first correct layout frame
        const nowPerf = performance.now();
        const nowWall = Date.now();
        // Start the WORLD cycle at the very beginning of DAY (s=0)
        t0 = nowWall; // getCycleState(nowWall) => s=0 => day
        // Start the TIME BAR scroll independently so it ticks
        timebarT0 = nowPerf;
        // Ensure tod-overlay is the last child in .game-map for stacking consistency
        try {
            if (todOverlay && todOverlay.parentElement) {
                todOverlay.parentElement.appendChild(todOverlay);
            }
        } catch (e) { /* ignore */ }
        updateTimebar(nowPerf);
        updateWorldTOD(nowWall);
        // Start the game loop on the NEXT frame so the first paint uses exact t=0 state
        requestAnimationFrame(gameLoop);
    }

    // Save on tab close if a save is active
    window.addEventListener('beforeunload', () => {
        try { if (gameStarted && currentSaveName) saveGame(currentSaveName); } catch (e) { /* ignore */ }
        stopAutosave();
    });
});










