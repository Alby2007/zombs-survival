param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = "$path.bak_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bak -Force

$content = Get-Content -LiteralPath $path -Raw -Encoding UTF8

# 1) Remove duplicate timebarT0
$patternDup = 'let timebarT0 = null; // anchor for center-line movement\r?\n\s*let timebarT0 = null; // anchor for center-line movement\r?\n'
$replacementDup = "let timebarT0 = null; // anchor for center-line movement`r`n"
$content = [regex]::Replace($content, $patternDup, $replacementDup)

# 2) Fix updateTimebar wrapper (remove escaped CRLFs)
$patternUT = 'function updateTimebar\(nowMs\) \{\\r\\n\s*const ui = \{ timebar, timebarFill, timebarCenter, timebarNight, timebarTintCenter \};\\r\\n\s*return TB_updateTimebar\(ui, nowMs, timebarT0, CYCLE_MS\);\\r\\n\s*\}'
$replacementUT = @"
function updateTimebar(nowMs) {
        const ui = { timebar, timebarFill, timebarCenter, timebarNight, timebarTintCenter };
        return TB_updateTimebar(ui, nowMs, timebarT0, CYCLE_MS);
    }
"@
$content = [regex]::Replace($content, $patternUT, $replacementUT)

# 3) Fix updateWorldTOD wrapper (remove escaped CRLFs and undefined SHOW_TOD_DEBUG)
$patternUW = 'function updateWorldTOD\(nowMs\) \{\\r\\n\s*const ui = \{ todOverlay, tilesEl, debugHud \};\\r\\n\s*return TB_updateWorldTOD\(ui, nowMs, t0, \{ CYCLE_MS, FADE_MS, showTodDebug: SHOW_TOD_DEBUG \}\);\\r\\n\s*\}'
$replacementUW = @"
function updateWorldTOD(nowMs) {
        const ui = { todOverlay, tilesEl, debugHud };
        return TB_updateWorldTOD(ui, nowMs, t0, { CYCLE_MS, FADE_MS, showTodDebug: false });
    }
"@
$content = [regex]::Replace($content, $patternUW, $replacementUW)

# 4) Repair ensureEntityGrid() and keep Entities layer section after it
$patternEG = "function ensureEntityGrid\(\) \{\r?\n\s*const worldW = WORLD_COLS \* tileSize;\r?\n\r?\n\s*// --- Entities layer"
$replacementEG = @"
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

    // --- Entities layer"@
$content = [regex]::Replace($content, $patternEG, $replacementEG)

# 5) Clean literal \n footprint comment artifacts
$patternFC = "\\n\s*// Footprint sizes are imported from modules/grid-sizes.js via getGridSizeForType\(type\)\\n"
$replacementFC = @"
    // Footprint sizes are imported from modules/grid-sizes.js via getGridSizeForType(type)
"@
$content = [regex]::Replace($content, $patternFC, $replacementFC)

# 6) Replace corrupted evaluateFootprintAt wrapper
$patternEval = "(?s)function evaluateFootprintAt\(kind, snapX, snapY, tilesW, tilesH, footW, footH\) \{.*?BP_evaluateFootprintAt\(ctx, kind, snapX, snapY, tilesW, tilesH, footW, footH\);\s*\}\);"
$replacementEval = @"
function evaluateFootprintAt(kind, snapX, snapY, tilesW, tilesH, footW, footH) {
        const ctx = {
            WORLD_COLS, WORLD_ROWS, tileSize,
            PLAYER_PLACE_MAX_TILES, STASH_PLACE_MAX_TILES, NO_BUILD_MARGIN_TILES,
            playerWorldX, playerWorldY,
            buildings, entityGrid,
            getGridSizeForType,
            Has, PositionX, PositionY, ColliderCoreR
        };
        return BP_evaluateFootprintAt(ctx, kind, snapX, snapY, tilesW, tilesH, footW, footH);
    }
"@
$content = [regex]::Replace($content, $patternEval, $replacementEval)

# 7) Inject resources/health + resource UI wrapper if missing
if ($content -notmatch 'const\s+resources\s*=\s*\{') {
    $patternIns = "(const valDays = document.getElementById\('val-days'\);\r?\n)"
    $insertBlock = @"
`$1    const resources = { wood: 0, stone: 0, gold: 0, tokens: 0 };
    let waveLevel = 0;
    const PLAYER_MAX_HEALTH = 100;
    let playerHealth = PLAYER_MAX_HEALTH;
    function updateResourceUI() {
        const ui = { valWood, valStone, valGold, valTokens, valWave };
        RU_updateResourceUI(ui, resources, waveLevel);
    }
"@
    $content = [regex]::Replace($content, $patternIns, $insertBlock)
}

Set-Content -LiteralPath $path -Value $content -Encoding UTF8
Write-Host "Patched. Backup: $bak"
