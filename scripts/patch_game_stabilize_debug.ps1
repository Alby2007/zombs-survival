param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = "$path.bak_dbg_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bak -Force

$content = Get-Content -LiteralPath $path -Raw -Encoding UTF8

function TryReplace([string]$label, [string]$input, [string]$pattern, [string]$replacement) {
  try {
    $m = [regex]::Matches($input, $pattern)
    Write-Host ("{0}: matches={1}" -f $label, $m.Count)
    $out = [regex]::Replace($input, $pattern, $replacement)
    return $out
  } catch {
    Write-Host ("ERROR in {0}: {1}" -f $label, $_.Exception.Message)
    throw
  }
}

# 1) Duplicate timebarT0
$patternDup = 'let timebarT0 = null; // anchor for center-line movement\r?\n\s*let timebarT0 = null; // anchor for center-line movement\r?\n'
$replacementDup = "let timebarT0 = null; // anchor for center-line movement`r`n"
$content = TryReplace 'dup_timebarT0' $content $patternDup $replacementDup

# 2) updateTimebar wrapper
$patternUT = 'function updateTimebar\(nowMs\) \{\\r\\n\s*const ui = \{ timebar, timebarFill, timebarCenter, timebarNight, timebarTintCenter \};\\r\\n\s*return TB_updateTimebar\(ui, nowMs, timebarT0, CYCLE_MS\);\\r\\n\s*\}'
$replacementUT = @"
function updateTimebar(nowMs) {
        const ui = { timebar, timebarFill, timebarCenter, timebarNight, timebarTintCenter };
        return TB_updateTimebar(ui, nowMs, timebarT0, CYCLE_MS);
    }
"@
$content = TryReplace 'updateTimebar' $content $patternUT $replacementUT

# 3) updateWorldTOD wrapper
$patternUW = 'function updateWorldTOD\(nowMs\) \{\\r\\n\s*const ui = \{ todOverlay, tilesEl, debugHud \};\\r\\n\s*return TB_updateWorldTOD\(ui, nowMs, t0, \{ CYCLE_MS, FADE_MS, showTodDebug: SHOW_TOD_DEBUG \}\);\\r\\n\s*\}'
$replacementUW = @"
function updateWorldTOD(nowMs) {
        const ui = { todOverlay, tilesEl, debugHud };
        return TB_updateWorldTOD(ui, nowMs, t0, { CYCLE_MS, FADE_MS, showTodDebug: false });
    }
"@
$content = TryReplace 'updateWorldTOD' $content $patternUW $replacementUW

# 4) ensureEntityGrid repair (replace up to function ensureEntitiesLayer)
$patternEG = "function ensureEntityGrid\(\) \{[\s\S]*?function ensureEntitiesLayer\("
$replacementEG = @"
function ensureEntityGrid() {
        const worldW = WORLD_COLS * tileSize;
        const worldH = WORLD_ROWS * tileSize;
        const needsRebuild = !entityGrid || entityGrid.getCellSize() !== tileSize ||
            entityGrid.width !== worldW || entityGrid.height !== worldH;
        if (!needsRebuild) return;
        entityGrid = new EntityGrid(worldW, worldH, tileSize);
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

    function ensureEntitiesLayer("
"@
$content = TryReplace 'ensureEntityGrid' $content $patternEG $replacementEG

# 5) Footprint comment artifact
$patternFC = "\\n\s*// Footprint sizes are imported from modules-grid-sizes.js via getGridSizeForType\(type\)\\n"
# Note: original path might have a hyphen or slash; be lenient
$patternFC2 = "\\n\s*// Footprint sizes are imported from modules/grid-sizes.js via getGridSizeForType\(type\)\\n"
$replacementFC = @"
    // Footprint sizes are imported from modules/grid-sizes.js via getGridSizeForType(type)
"@
$content = TryReplace 'footprint_comment' $content $patternFC $replacementFC
$content = TryReplace 'footprint_comment_v2' $content $patternFC2 $replacementFC

# 6) evaluateFootprintAt wrapper (match braces up to } or }); )
$patternEval = "function evaluateFootprintAt\([\s\S]*?\) \{[\s\S]*?\}\);"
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
$content = TryReplace 'evaluateFootprintAt' $content $patternEval $replacementEval

Set-Content -LiteralPath $path -Value $content -Encoding UTF8
Write-Host "Patched with debug output. Backup: $bak"
