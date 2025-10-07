param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = "$path.bak_cleanup_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bak -Force

$lines = Get-Content -LiteralPath $path -Encoding UTF8

function ReplaceRange([string[]]$ls, [int]$startIdx, [int]$endIdx, [string[]]$newBlock) {
  $head = @(); if ($startIdx -gt 0) { $head = $ls[0..($startIdx-1)] }
  $tail = @(); if ($endIdx + 1 -lt $ls.Count) { $tail = $ls[($endIdx+1)..($ls.Count-1)] }
  return @($head + $newBlock + $tail)
}

function FindIndex([string[]]$ls, [string]$pattern) {
  for ($i=0; $i -lt $ls.Count; $i++) { if ($ls[$i] -match $pattern) { return $i } }
  return -1
}

# Map of function ranges to clean
$map = @(
  @{ name='cancelPlacement'; next='beginPlacementStash'; body=@(
    '    function cancelPlacement() {',
    '        BuildCtrl.cancel();',
    '    }'
  ) },
  @{ name='beginPlacementStash'; next='beginPlacementWall'; body=@(
    '    function beginPlacementStash() {',
    '        BuildCtrl.beginPlacement(''stash'');',
    '    }'
  ) },
  @{ name='beginPlacementWall'; next='beginPlacementKind'; body=@(
    '    function beginPlacementWall() {',
    '        BuildCtrl.beginPlacement(''wall'');',
    '    }'
  ) },
  @{ name='beginPlacementKind'; next='updatePlacementGhostFromMouse'; body=@(
    '    function beginPlacementKind(kind) {',
    '        BuildCtrl.beginPlacement(kind);',
    '    }'
  ) },
  @{ name='updatePlacementGhostFromMouse'; next='placeStashAt'; body=@(
    '    function updatePlacementGhostFromMouse(e) {',
    '        BuildCtrl.updateFromMouse(e);',
    '    }'
  ) },
  @{ name='placeStashAt'; next='placeWallAt'; body=@(
    '    function placeStashAt(x, y) {',
    '        BuildCtrl.placeKindAt(''stash'', x, y);',
    '        stashPlaced = true;',
    '    }'
  ) },
  @{ name='placeWallAt'; next='placeGoldmineAt'; body=@(
    '    function placeWallAt(x, y) {',
    '        BuildCtrl.placeKindAt(''wall'', x, y);',
    '    }'
  ) },
  @{ name='placeGoldmineAt'; next='placeMageAt'; body=@(
    '    function placeGoldmineAt(x, y) {',
    '        BuildCtrl.placeKindAt(''goldmine'', x, y);',
    '    }'
  ) },
  @{ name='placeMageAt'; next='placeKindAt'; body=@(
    '    function placeMageAt(x, y) {',
    '        BuildCtrl.placeKindAt(''mage'', x, y);',
    '    }'
  ) },
  @{ name='placeKindAt'; next='layoutBuildings'; body=@(
    '    function placeKindAt(kind, x, y) {',
    '        BuildCtrl.placeKindAt(kind, x, y);',
    '    }'
  ) }
)

foreach ($entry in $map) {
  $start = FindIndex $lines ('^\s*function\s+' + [regex]::Escape($entry.name) + '\s*\(')
  $next = FindIndex $lines ('^\s*function\s+' + [regex]::Escape($entry.next) + '\s*\(')
  if ($start -ge 0 -and $next -gt $start) {
    $lines = ReplaceRange $lines $start ($next-1) $entry.body
  }
}

Set-Content -LiteralPath $path -Value $lines -Encoding UTF8
Write-Host "Build controller cleanup applied. Backup: $bak"
