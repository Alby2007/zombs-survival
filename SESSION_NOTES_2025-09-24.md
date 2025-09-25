# Session Notes — 2025-09-24 11:56 (+01:00)

These notes capture the key decisions and changes from today’s session so you can resume quickly later.

## Implemented Features

- **Gold Stash (one-time placement)**
  - Ghost auto-hides after placement via `cancelPlacement()`.
  - Build menu item greys out and is disabled after first placement.
  - Clickable in and out of build mode: clicking the stash slot switches to build mode and starts placement.
  - Exact 2x2 footprint render with full-bleed art.

- **Wall (1x1 tile, costs 2 wood)**
  - New full-bleed wall asset so placed wall fills exactly one tile.
  - Ghost preview shows exact 1x1 footprint.
  - Costs enforced: 2 wood per wall. If insufficient wood, placement is blocked and ghost briefly flashes red.
  - Clickable in and out of build mode: clicking wall slot switches to build mode and starts placement.

## File Changes

- `zombs-campaign/game.js`
  - Added build constants:
    - `BUILD_WALL_BASE_ASSET = 'assets/entity/wall/wall-t1-base.svg?v=wall1'`
    - `BUILD_WALL_ASSET` (inventory icon fallback)
    - `WALL_TILES_W = 1`, `WALL_TILES_H = 1`, `WALL_WOOD_COST = 2`
  - Placement state expanded to support multiple kinds (`placingKind === 'stash' | 'wall'`).
  - `wireBuildMenuInteractions()`:
    - Stash slot now switches to build mode on click and respects `stashPlaced`.
    - Wall slot wired similarly and highlights selection.
  - Ghost handling:
    - `beginPlacementStash()` unchanged behavior; uses full-bleed art for ghost.
    - New `beginPlacementWall()` sizes ghost to 1x1 and loads full-bleed wall base art.
    - `updatePlacementGhostFromMouse()` adapts footprint based on `placingKind` and calls `canPlaceWallAt()` or `canPlaceStashAt()`.
    - `setGhostSpriteAsset()` now forces `background-size: 100% 100%` to ensure ghost fully fills footprint.
  - Validation & placement:
    - New `canPlaceWallAt()` checks world bounds and collisions.
    - `placeWallAt()` creates `.entity.build.wall` sized to `tileSize x tileSize`, using full-bleed art; registers ECS components and tracks in `buildings` array.
    - Stash placement now sets `stashPlaced = true` and disables the stash build slot (`.disabled`, `aria-disabled`, and `pointer-events: none`).
  - Map click handler:
    - Stash: places once and auto-cancels.
    - Wall: checks `resources.wood >= 2`, places and deducts wood; remains in placement for consecutive walls.
  - `layoutBuildings()` updated to resize both stash (2x2) and walls (1x1) when `tileSize` changes and update collider radii.

- `zombs-campaign/styles.v4.css`
  - Ghost sprite rule now lets JS choose asset; still fills footprint:
    - `#build-ghost .ghost-sprite { background-size: 100% 100%; ... }`
  - Stash entity (2x2) forced to full-bleed art.
  - New rule for wall entities to fill 1x1 exactly:
    - `.entity.build.wall { background-image: url('assets/entity/wall/wall-t1-base.svg?v=wall1'); background-size: 100% 100%; }`
  - Disabled build slot styling:
    - `.build-slot.disabled { opacity: 0.45; filter: grayscale(1) brightness(0.75); cursor: not-allowed; }`

- `zombs-campaign/index.html`
  - Cache-bust increments: `styles.v4.css?v=10`, `game.js?v=24`.

- New Asset:
  - `zombs-campaign/assets/entity/wall/wall-t1-base.svg` (full-bleed wall base art)

## How to Test

- Hard refresh the page (Ctrl+Shift+R) to pick up new CSS and assets.
- Click the build menu stash slot:
  - If not in build mode, it switches to build mode.
  - Place a stash: the ghost disappears and the stash slot greys out and becomes non-clickable.
  - Stash sprite fills 2x2 tiles.
- Click the wall slot:
  - If not in build mode, it switches to build mode.
  - The ghost should be exactly one tile in size and fully filled visually.
  - Place walls: each placement consumes 2 wood. If wood < 2, placement is blocked and ghost outline flashes red.

## Known/Recent Fixes

- Ghost background image is no longer hardcoded in CSS so different build kinds can show their own ghost art.
- Full-bleed assets ensure placed entities fill their footprints without visible padding.

## Next Steps (Optional)

- **Modularize buildings**
  - Move each building into its own module:
    - `buildings/stash.js`
    - `buildings/wall.js`
    - `buildings/index.js` to register with the main game.
  - Extract shared helpers (ghost creation, placement state, collision checks) to `buildings/shared.js`.
- **UI polish**
  - Add cost badges to build slots (e.g., “2W” on wall).
  - Tooltip for disabled stash slot (e.g., `title="Already built"`).
  - Grey out wall slot dynamically when `resources.wood < 2`.
- **Persistence**
  - Save `stashPlaced` and placed buildings with a simple save/load JSON.

## Quick Reference (Key Symbols)

- Build state: `placingKind`, `placingActive`, `placingGhost`, `placingGhostSprite`, `placingValid`, `placingSnapX`, `placingSnapY`
- Stash constants: `STASH_TILES_W/H = 2`, `stashPlaced`
- Wall constants: `WALL_TILES_W/H = 1`, `WALL_WOOD_COST = 2`
- Main functions: `beginPlacementStash()`, `beginPlacementWall()`, `updatePlacementGhostFromMouse()`, `canPlaceStashAt()`, `canPlaceWallAt()`, `placeStashAt()`, `placeWallAt()`, `layoutBuildings()`

---

If you want me to proceed with the building modules refactor next session, this doc is the source of truth for the current behavior and where to split the code.
