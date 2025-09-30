// Game-wide constants - centralized magic numbers
// Extracted from app.js and various modules for better maintainability

// ============================================================================
// WORLD CONFIGURATION
// ============================================================================

/** World dimensions in tiles (accounts for 12-tile grass texture horizontal offset) - DOUBLED */
export const WORLD_COLS = 792;  // Horizontal boundary (768 + 24 tile texture offset for doubled size)
export const WORLD_ROWS = 768;  // Vertical boundary - DOUBLED

/** Tile size in pixels (fixed for parity with game.js) */
export const TILE_SIZE = 40;

/** World dimensions in pixels (calculated) */
export const WORLD_WIDTH_PX = WORLD_COLS * TILE_SIZE;  // 16320px
export const WORLD_HEIGHT_PX = WORLD_ROWS * TILE_SIZE; // 16320px

/** Viewport configuration */
export const TARGET_COLS = 40;  // Target visible columns
export const TARGET_ROWS = 20;  // Target visible rows
export const VIEWPORT_BUFFER = 5; // Extra tiles for smooth panning

// ============================================================================
// CAMERA & OVERSCROLL
// ============================================================================

/** Camera overscroll as fraction of viewport (0.5 = 50% beyond world edge) */
export const CAMERA_OVERSCROLL_FACTOR = 0.5;

// ============================================================================
// PLAYER PHYSICS
// ============================================================================

/** Player soft collision radius in pixels */
export const PLAYER_CORE_R = 18;

/** Glide movement configuration */
export const GLIDE_DURATION_MS = 500;
export const GLIDE_START_MULT = 0.6;

// ============================================================================
// NATURE / HARVESTING
// ============================================================================

/** Soft collision sizing factors (portion of sprite size used as solid core) */
export const TREE_CORE_FACTOR = 0.22;  // ~22% of tree sprite size as solid core
export const STONE_CORE_FACTOR = 0.28; // ~28% of stone sprite size as solid core

/** Physical scale multiplier for nature collision cores */
export const CORE_PHYSICAL_SCALE = 1.25;

/** Nature node grid configuration for procedural spawning (doubled for 2x map) */
export const NATURE_GRID_COLS = 10;  // Doubled from 5
export const NATURE_GRID_ROWS = 8;   // Doubled from 4
export const TREES_PER_CELL = 15;    // Trees per grid cell
export const STONES_PER_CELL = 20;   // Stones per grid cell
export const NATURE_PAD_PCT = 0.08; // Padding from cell edges (8%)

/** Collision resolution - allowed penetration fraction */
export const ALLOW_PEN_FRAC = 0.12; // 12% penetration allowance

// ============================================================================
// TIME & DAY/NIGHT CYCLE
// ============================================================================

/** Day/night cycle timing */
export const CYCLE_MS = 120000;  // 120 seconds = 2 minutes per full cycle
export const FADE_MS = 10000;    // 10 seconds for sunrise/sunset transitions

/** Night overlay darkness */
export const MAX_NIGHT_OPACITY = 0.85;

/** TOD smoothing time constant in milliseconds */
export const TOD_SMOOTH_TAU_MS = 180;

// ============================================================================
// INVENTORY
// ============================================================================

/** Number of inventory slots */
export const INVENTORY_SIZE = 7;

// ============================================================================
// UI & VISUALS
// ============================================================================

/** Grid indicator fade duration in milliseconds */
export const GRID_INDICATOR_FADE_MS = 900;

/** Default placement grid size in pixels (matches TILE_SIZE for proper alignment) */
export const DEFAULT_GRID_SIZE = 40;

// ============================================================================
// ASSET PATHS
// ============================================================================

/** Grass texture sources */
export const GRASS_SRC = 'assets/map/map-grass.png?v=2';
export const GRASS_OOB_SRC = 'assets/map/map-grass-oob.png?v=1';

// ============================================================================
// VALIDATION LIMITS
// ============================================================================

/** Save name validation */
export const SAVE_NAME_MIN_LENGTH = 1;
export const SAVE_NAME_MAX_LENGTH = 50;
export const SAVE_NAME_PATTERN = /^[A-Za-z0-9\s_-]+$/;

/** LocalStorage quota warning threshold (5MB) */
export const LOCALSTORAGE_QUOTA_WARNING_BYTES = 5 * 1024 * 1024;

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Calculate world dimensions in pixels
 * @returns {{width: number, height: number}}
 */
export function getWorldDimensionsPx() {
  return {
    width: WORLD_WIDTH_PX,
    height: WORLD_HEIGHT_PX,
  };
}

/**
 * Calculate viewport dimensions in tiles
 * @returns {{cols: number, rows: number}}
 */
export function getViewportDimensions() {
  return {
    cols: TARGET_COLS + VIEWPORT_BUFFER * 2,
    rows: TARGET_ROWS + VIEWPORT_BUFFER * 2,
  };
}

/**
 * Calculate soft collision core radius for nature nodes
 * @param {'tree'|'stone'} type - Nature node type
 * @param {number} sizePx - Visual size of the sprite in pixels
 * @returns {number} Core radius in pixels
 */
export function calculateNatureCoreRadius(type, sizePx) {
  const factor = type === 'tree' ? TREE_CORE_FACTOR : STONE_CORE_FACTOR;
  return Math.round(sizePx * factor * CORE_PHYSICAL_SCALE);
}
