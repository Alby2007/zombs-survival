param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = "$path.bak_fix_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bak -Force

$lines = Get-Content -LiteralPath $path -Encoding UTF8

# 1) Fix literal \n artifact before updateDaysUI
for ($i=0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -like '*\n*Footprint sizes are imported from modules/grid-sizes.js via getGridSizeForType(type)*') {
    $lines[$i] = '    // Footprint sizes are imported from modules/grid-sizes.js via getGridSizeForType(type)'
  }
}

# 2) Replace broken build stub block with clean delegation to BuildCtrl
$startIdx = -1
for ($i=0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -like '*--- Build placement minimal stubs*') { $startIdx = $i; break }
}
if ($startIdx -ge 0) {
  # Find end: from layoutBuildings() to its closing brace or end of file
  $lbStart = -1
  for ($j=$startIdx; $j -lt $lines.Count; $j++) {
    if ($lines[$j] -match '^\s*function\s+layoutBuildings\s*\(') { $lbStart = $j; break }
  }
  $endIdx = $lines.Count - 1
  if ($lbStart -ge 0) {
    # find closing brace of layoutBuildings
    $brace = 0; $foundEnd = -1
    for ($k=$lbStart; $k -lt $lines.Count; $k++) {
      $brace += ([regex]::Matches($lines[$k], '\{')).Count
      $brace -= ([regex]::Matches($lines[$k], '\}')).Count
      if ($brace -eq 0 -and $k -gt $lbStart) { $foundEnd = $k; break }
    }
    if ($foundEnd -gt 0) { $endIdx = $foundEnd }
  }

  $newBlock = @(
    '    // --- Build placement minimal stubs (delegating to BuildCtrl) ---',
    '    function cancelPlacement() {',
    '        BuildCtrl.cancel();',
    '    }',
    '',
    '    function beginPlacementStash() {',
    '        BuildCtrl.beginPlacement(''stash'');',
    '    }',
    '    function beginPlacementWall() {',
    '        BuildCtrl.beginPlacement(''wall'');',
    '    }',
    '    function beginPlacementKind(kind) {',
    '        BuildCtrl.beginPlacement(kind);',
    '    }',
    '    function updatePlacementGhostFromMouse(e) {',
    '        BuildCtrl.updateFromMouse(e);',
    '    }',
    '    function placeStashAt(x, y) {',
    '        BuildCtrl.placeKindAt(''stash'', x, y);',
    '        try { stashPlaced = true; } catch {}',
    '    }',
    '    function placeWallAt(x, y) {',
    '        BuildCtrl.placeKindAt(''wall'', x, y);',
    '    }',
    '    function placeGoldmineAt(x, y) {',
    '        BuildCtrl.placeKindAt(''goldmine'', x, y);',
    '    }',
    '    function placeMageAt(x, y) {',
    '        BuildCtrl.placeKindAt(''mage'', x, y);',
    '    }',
    '    function placeKindAt(kind, x, y) {',
    '        BuildCtrl.placeKindAt(kind, x, y);',
    '    }',
    '    function layoutBuildings() {',
    '        // TODO: implement DOM/ECS layout after modularization',
    '    }'
  )

  $head = @(); if ($startIdx -gt 0) { $head = $lines[0..($startIdx-1)] }
  $tail = @(); if ($endIdx + 1 -lt $lines.Count) { $tail = $lines[($endIdx+1)..($lines.Count-1)] }
  $lines = @($head + $newBlock + $tail)
}

Set-Content -LiteralPath $path -Value $lines -Encoding UTF8
Write-Host "Fixed token at updateDaysUI and cleaned build stubs. Backup: $bak"
