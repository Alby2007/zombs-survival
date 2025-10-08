param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = "$path.bak_line_v3_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bak -Force

$lines = Get-Content -LiteralPath $path -Encoding UTF8

# 1) Remove duplicate timebarT0
$seen = $false
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match '^\s*let\s+timebarT0\s*=\s*null;') {
    if ($seen) { $lines[$i] = '' } else { $seen = $true }
  }
}

# 2) Fix updateTimebar wrapper if escaped on one line
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match 'function\s+updateTimebar\(nowMs\)') {
    if ($lines[$i] -match '\\r\\n' -or $lines[$i] -match '`r`n') {
      $block = @(
        '    function updateTimebar(nowMs) {',
        '        const ui = { timebar, timebarFill, timebarCenter, timebarNight, timebarTintCenter };',
        '        return TB_updateTimebar(ui, nowMs, timebarT0, CYCLE_MS);',
        '    }'
      )
      $lines[$i] = ($block -join "`r`n")
    }
  }
}

# 3) Fix updateWorldTOD wrapper if escaped or SHOW_TOD_DEBUG present
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match 'function\s+updateWorldTOD\(nowMs\)') {
    if ($lines[$i] -match 'SHOW_TOD_DEBUG' -or $lines[$i] -match '\\r\\n' -or $lines[$i] -match '`r`n') {
      $block = @(
        '    function updateWorldTOD(nowMs) {',
        '        const ui = { todOverlay, tilesEl, debugHud };',
        '        return TB_updateWorldTOD(ui, nowMs, t0, { CYCLE_MS, FADE_MS, showTodDebug: false });',
        '    }'
      )
      $lines[$i] = ($block -join "`r`n")
    }
  }
}

# 4) Repair ensureEntityGrid block between its header and ensureEntitiesLayer header
$startIdx = -1
$endIdx = -1
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($startIdx -lt 0 -and ($lines[$i] -match '^\s*function\s+ensureEntityGrid\(\)\s*\{')) { $startIdx = $i }
  if ($endIdx -lt 0 -and ($lines[$i] -match '^\s*function\s+ensureEntitiesLayer\(\)')) { $endIdx = $i }
}
if ($startIdx -ge 0 -and $endIdx -gt $startIdx) {
  $prefix = @()
  if ($startIdx -gt 0) { $prefix = $lines[0..($startIdx-1)] }
  $suffix = $lines[$endIdx..($lines.Count-1)]
  $block = @(
    '    function ensureEntityGrid() {',
    '        const worldW = WORLD_COLS * tileSize;',
    '        const worldH = WORLD_ROWS * tileSize;',
    '        const needsRebuild = !entityGrid || entityGrid.getCellSize() !== tileSize ||',
    '            entityGrid.width !== worldW || entityGrid.height !== worldH;',
    '        if (!needsRebuild) return;',
    '        entityGrid = new EntityGrid(worldW, worldH, tileSize);',
    '        // Re-register all existing positioned entities into the grid',
    '        for (const eid of Has.Position) {',
    '            const x = PositionX[eid];',
    '            const y = PositionY[eid];',
    '            const type = TypeKind[eid];',
    '            const sz = getGridSizeForType(type);',
    '            if (typeof x === ''number'' && typeof y === ''number'') {',
    '                entityGrid.updateEntityByXY(eid, x, y, sz);',
    '            }',
    '        }',
    '    }'
  )
  $lines = @()
  $lines += $prefix
  $lines += ($block -join "`r`n")
  $lines += $suffix
}

# 5) Replace corrupted evaluateFootprintAt wrapper (single-line with '});')
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match 'function\s+evaluateFootprintAt\(' -and $lines[$i] -match '\}\);\s*$') {
    $block = @(
      '    function evaluateFootprintAt(kind, snapX, snapY, tilesW, tilesH, footW, footH) {',
      '        const ctx = {',
      '            WORLD_COLS, WORLD_ROWS, tileSize,',
      '            PLAYER_PLACE_MAX_TILES, STASH_PLACE_MAX_TILES, NO_BUILD_MARGIN_TILES,',
      '            playerWorldX, playerWorldY,',
      '            buildings, entityGrid,',
      '            getGridSizeForType,',
      '            Has, PositionX, PositionY, ColliderCoreR',
      '        };',
      '        return BP_evaluateFootprintAt(ctx, kind, snapX, snapY, tilesW, tilesH, footW, footH);',
      '    }'
    )
    $lines[$i] = ($block -join "`r`n")
  }
}

Set-Content -LiteralPath $path -Value $lines -Encoding UTF8
Write-Host "Line-wise v3 patch applied. Backup: $bak"
