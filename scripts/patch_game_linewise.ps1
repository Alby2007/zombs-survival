param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = "$path.bak_line_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bak -Force

$lines = Get-Content -LiteralPath $path -Encoding UTF8

# 1) Remove duplicate timebarT0 declaration (keep first occurrence)
$seenTimebar = $false
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match 'let\s+timebarT0\s*=\s*null;') {
    if ($seenTimebar) { $lines[$i] = '' } else { $seenTimebar = $true }
  }
}

# 2) Fix updateTimebar wrapper if it exists as a single line with escaped CRLFs
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -like '*function updateTimebar(nowMs)*') {
    if ($lines[$i] -like '*\\r\\n*') {
      $indent = '    '
      $new = @(
        "$indentfunction updateTimebar(nowMs) {",
        "$indent    const ui = { timebar, timebarFill, timebarCenter, timebarNight, timebarTintCenter };",
        "$indent    return TB_updateTimebar(ui, nowMs, timebarT0, CYCLE_MS);",
        "$indent}"
      )
      $lines[$i] = $new -join "`r`n"
    }
  }
}

# 3) Fix updateWorldTOD wrapper if it exists as a single line with escaped CRLFs or SHOW_TOD_DEBUG
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -like '*function updateWorldTOD(nowMs)*') {
    if ($lines[$i] -like '*SHOW_TOD_DEBUG*' -or $lines[$i] -like '*\\r\\n*') {
      $indent = '    '
      $new = @(
        "$indentfunction updateWorldTOD(nowMs) {",
        "$indent    const ui = { todOverlay, tilesEl, debugHud };",
        "$indent    return TB_updateWorldTOD(ui, nowMs, t0, { CYCLE_MS, FADE_MS, showTodDebug: false });",
        "$indent}"
      )
      $lines[$i] = $new -join "`r`n"
    }
  }
}

# 4) Repair ensureEntityGrid function block if it's cut before Entities layer
$start = ($lines | Select-String -Pattern '^\s*function\s+ensureEntityGrid\(\)\s*\{' -SimpleMatch:$false).LineNumber
if ($start) {
  $startIdx = $start - 1
  $endIdx = ($lines | Select-String -Pattern '^\s*// --- Entities layer' | Select-Object -First 1).LineNumber
  if ($endIdx -and $endIdx -gt $start) {
    $endIdx = $endIdx - 1
    $indent = '    '
    $block = @(
      "$indentfunction ensureEntityGrid() {",
      "$indent    const worldW = WORLD_COLS * tileSize;",
      "$indent    const worldH = WORLD_ROWS * tileSize;",
      "$indent    const needsRebuild = !entityGrid || entityGrid.getCellSize() !== tileSize ||",
      "$indent        entityGrid.width !== worldW || entityGrid.height !== worldH;",
      "$indent    if (!needsRebuild) return;",
      "$indent    entityGrid = new EntityGrid(worldW, worldH, tileSize);",
      "$indent    for (const eid of Has.Position) {",
      "$indent        const x = PositionX[eid];",
      "$indent        const y = PositionY[eid];",
      "$indent        const type = TypeKind[eid];",
      "$indent        const sz = getGridSizeForType(type);",
      "$indent        if (typeof x === 'number' && typeof y === 'number') {",
      "$indent            entityGrid.updateEntityByXY(eid, x, y, sz);",
      "$indent        }",
      "$indent    }",
      "$indent}"
    )
    $prefix = $lines[0..($startIdx-1)]
    $suffix = $lines[$endIdx..($lines.Count-1)]
    $lines = @()
    $lines += $prefix
    $lines += ($block -join "`r`n")
    $lines += $suffix
  }
}

# 5) Replace corrupted evaluateFootprintAt line (single-line with '});')
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -like '*function evaluateFootprintAt(*' -and $lines[$i] -like '*});*') {
    $indent = '    '
    $new = @(
      "$indentfunction evaluateFootprintAt(kind, snapX, snapY, tilesW, tilesH, footW, footH) {",
      "$indent    const ctx = {",
      "$indent        WORLD_COLS, WORLD_ROWS, tileSize,",
      "$indent        PLAYER_PLACE_MAX_TILES, STASH_PLACE_MAX_TILES, NO_BUILD_MARGIN_TILES,",
      "$indent        playerWorldX, playerWorldY,",
      "$indent        buildings, entityGrid,",
      "$indent        getGridSizeForType,",
      "$indent        Has, PositionX, PositionY, ColliderCoreR",
      "$indent    };",
      "$indent    return BP_evaluateFootprintAt(ctx, kind, snapX, snapY, tilesW, tilesH, footW, footH);",
      "$indent}"
    )
    $lines[$i] = $new -join "`r`n"
  }
}

# 6) Inject resources/health + resource UI wrapper if resources not defined
if (-not ($lines -join "`n" -match 'const\s+resources\s*=\s*\{')) {
  $idxVD = ($lines | Select-String -Pattern "const\s+valDays\s*=\s*document.getElementById\('val-days'\);" -SimpleMatch:$false | Select-Object -First 1).LineNumber
  if ($idxVD) {
    $insertAt = $idxVD
    $indent = '    '
    $block = @(
      "$indentconst resources = { wood: 0, stone: 0, gold: 0, tokens: 0 };",
      "$indentlet waveLevel = 0;",
      "$indentconst PLAYER_MAX_HEALTH = 100;",
      "$indentlet playerHealth = PLAYER_MAX_HEALTH;",
      "$indentfunction updateResourceUI() {",
      "$indent    const ui = { valWood, valStone, valGold, valTokens, valWave };",
      "$indent    RU_updateResourceUI(ui, resources, waveLevel);",
      "$indent}"
    )
    $head = $lines[0..$insertAt]
    $tail = $lines[($insertAt+1)..($lines.Count-1)]
    $lines = @()
    $lines += $head
    $lines += $block
    $lines += $tail
  }
}

# Write back
Set-Content -LiteralPath $path -Value $lines -Encoding UTF8
Write-Host "Line-wise patch applied. Backup: $bak"
