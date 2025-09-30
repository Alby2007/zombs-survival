param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = "$path.bak_wire_safe_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bak -Force

$lines = Get-Content -LiteralPath $path -Encoding UTF8

function InsertAfterIndex([object[]]$arr, [int]$idx, [string[]]$toInsert) {
  $head = $arr[0..$idx]
  $tail = @()
  if ($idx + 1 -lt $arr.Count) { $tail = $arr[($idx+1)..($arr.Count-1)] }
  return @($head + $toInsert + $tail)
}

# 1) Ensure import { initBuildController } at top after last import
$hasImport = ($lines -join "`n") -match "import\s+\{\s*initBuildController\s*\}\s+from\s+'\./modules/build-controller.js';"
if (-not $hasImport) {
  $lastImportIdx = -1
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '^\s*import\s+') { $lastImportIdx = $i } else { if ($lastImportIdx -ge 0) { break } }
  }
  if ($lastImportIdx -ge 0) {
    $lines = InsertAfterIndex $lines $lastImportIdx @("import { initBuildController } from './modules/build-controller.js';")
  } else {
    # Fallback: insert at top
    $lines = @("import { initBuildController } from './modules/build-controller.js';") + $lines
  }
}

# 2) Insert BuildCtrl init block after let playerWorldY = 0;
$worldYIdx = -1
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match '^\s*let\s+playerWorldY\s*=\s*0;') { $worldYIdx = $i; break }
}
$initBlock = @(
  '    // Build Controller init (modular)',
  '    const BuildCtrl = initBuildController({',
  '        gameMap,',
  '        buildMenu,',
  '        tileSizeRef: () => tileSize,',
  '        buildings,',
  '        getGridSizeForType,',
  '        getBuildAssetsForKind,',
  '        evaluateFootprintAt,',
  '        get worldX() { return worldX; },',
  '        get worldY() { return worldY; },',
  '    });'
)
if ($worldYIdx -ge 0 -and ($lines -join "`n") -notmatch 'const\s+BuildCtrl\s*=\s*initBuildController\(') {
  $lines = InsertAfterIndex $lines $worldYIdx $initBlock
}

# 3) Replace stub functions to delegate to BuildCtrl
function ReplaceFunctionBody([string[]]$ls, [string]$name, [string[]]$bodyLines) {
  $start = -1; $brace = 0; $end = -1
  for ($i = 0; $i -lt $ls.Count; $i++) {
    if ($ls[$i] -match ('^\s*function\s+' + [regex]::Escape($name) + '\s*\(')) { $start = $i; break }
  }
  if ($start -lt 0) { return $ls }
  for ($j = $start; $j -lt $ls.Count; $j++) {
    $brace += ([regex]::Matches($ls[$j], '\{')).Count
    $brace -= ([regex]::Matches($ls[$j], '\}')).Count
    if ($brace -eq 0 -and $j -gt $start) { $end = $j; break }
  }
  if ($end -lt 0) { return $ls }
  $head = @(); if ($start -gt 0) { $head = $ls[0..($start-1)] }
  $tail = @(); if ($end + 1 -lt $ls.Count) { $tail = $ls[($end+1)..($ls.Count-1)] }
  $sig = $ls[$start] -replace '\{.*$', '{'
  $newBlock = @($sig) + $bodyLines + @('    }')
  return @($head + $newBlock + $tail)
}

$lines = ReplaceFunctionBody $lines 'cancelPlacement' @('        BuildCtrl.cancel();')
$lines = ReplaceFunctionBody $lines 'beginPlacementStash' @('        BuildCtrl.beginPlacement(''stash'');')
$lines = ReplaceFunctionBody $lines 'beginPlacementWall' @('        BuildCtrl.beginPlacement(''wall'');')
$lines = ReplaceFunctionBody $lines 'beginPlacementKind' @('        BuildCtrl.beginPlacement(kind);')
$lines = ReplaceFunctionBody $lines 'updatePlacementGhostFromMouse' @('        BuildCtrl.updateFromMouse(e);')
$lines = ReplaceFunctionBody $lines 'placeStashAt' @('        BuildCtrl.placeKindAt(''stash'', x, y);')
$lines = ReplaceFunctionBody $lines 'placeWallAt' @('        BuildCtrl.placeKindAt(''wall'', x, y);')
$lines = ReplaceFunctionBody $lines 'placeGoldmineAt' @('        BuildCtrl.placeKindAt(''goldmine'', x, y);')
$lines = ReplaceFunctionBody $lines 'placeMageAt' @('        BuildCtrl.placeKindAt(''mage'', x, y);')
$lines = ReplaceFunctionBody $lines 'placeKindAt' @('        BuildCtrl.placeKindAt(kind, x, y);')

Set-Content -LiteralPath $path -Value $lines -Encoding UTF8
Write-Host "Safe wire patch applied. Backup: $bak"
