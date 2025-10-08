param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = "$path.bak_line_v2_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bak -Force

$lines = Get-Content -LiteralPath $path -Encoding UTF8

# 1) Remove duplicate timebarT0 declaration (keep first occurrence)
$idxs = @()
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match '^\s*let\s+timebarT0\s*=\s*null;') { $idxs += $i }
}
if ($idxs.Count -gt 1) {
  for ($k = 1; $k -lt $idxs.Count; $k++) { $lines[$idxs[$k]] = '' }
}

# 2) Fix updateTimebar wrapper if single-line escaped
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -like '*function updateTimebar(nowMs)*') {
    if ($lines[$i] -like '*\r\n*' -or $lines[$i] -like '*\\r\\n*') {
      $new = @(
        '    function updateTimebar(nowMs) {',
        '        const ui = { timebar, timebarFill, timebarCenter, timebarNight, timebarTintCenter };',
        '        return TB_updateTimebar(ui, nowMs, timebarT0, CYCLE_MS);',
        '    }'
      )
      $lines[$i] = ($new -join "`r`n")
    }
  }
}

# 3) Fix updateWorldTOD wrapper if single-line escaped or SHOW_TOD_DEBUG
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -like '*function updateWorldTOD(nowMs)*') {
    if ($lines[$i] -like '*SHOW_TOD_DEBUG*' -or $lines[$i] -like '*\r\n*' -or $lines[$i] -like '*\\r\\n*') {
      $new = @(
        '    function updateWorldTOD(nowMs) {',
        '        const ui = { todOverlay, tilesEl, debugHud };',
        '        return TB_updateWorldTOD(ui, nowMs, t0, { CYCLE_MS, FADE_MS, showTodDebug: false });',
        '    }'
      )
      $lines[$i] = ($new -join "`r`n")
    }
  }
}

# 4) Repair ensureEntityGrid block
$startLine = ($lines | Select-String -Pattern '^\s*function\s+ensureEntityGrid\(\)\s*\{' | Select-Object -First 1).LineNumber
$endLine = ($lines | Select-String -Pattern '^\s*function\s+ensureEntitiesLayer\(\)' | Select-Object -First 1).LineNumber
if ($startLine -and $endLine -and ($endLine -gt $startLine)) {
  $startIdx = $startLine - 1
  $endIdx = $endLine - 2  # replace everything up to the line before ensureEntitiesLayer
  $prefix = @()
  if ($startIdx -gt 0) { $prefix = $lines[0..($startIdx-1)] }
  $suffix = $lines[$endLine-1..($lines.Count-1)]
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

# 5) Clean literal \n footprint comment artifacts
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -like '*\\n*Footprint sizes are imported from modules/grid-sizes.js via getGridSizeForType(type)*\\n*') {
    $lines[$i] = '    // Footprint sizes are imported from modules/grid-sizes.js via getGridSizeForType(type)'
  }
}

# 6) Replace corrupted evaluateFootprintAt wrapper (single line containing });)
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -like '*function evaluateFootprintAt(*' -and $lines[$i] -like '*});*') {
    $new = @(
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
    $lines[$i] = ($new -join "`r`n")
  }
}

# Write back
Set-Content -LiteralPath $path -Value $lines -Encoding UTF8
Write-Host "Line-wise v2 patch applied. Backup: $bak"
