param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = "$path.bak_wire_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bak -Force

$content = Get-Content -LiteralPath $path -Raw -Encoding UTF8

# 1) Add import for build-controller if missing
if ($content -notmatch "import\s+\{\s*initBuildController\s*\}\s+from\s+'\./modules/build-controller.js';") {
  # Insert after the last existing import line at the top
  $content = $content -replace "(import[\s\S]*?;\s*\r?\n)(?=document\.addEventListener\('DOMContentLoaded')","$1import { initBuildController } from './modules/build-controller.js';`r`n"
}

# 2) Insert controller initialization after worldX/worldY declarations
$initBlock = @"
    // Build Controller init (modular)
    const BuildCtrl = initBuildController({
        gameMap,
        buildMenu,
        tileSizeRef: () => tileSize,
        buildings,
        getGridSizeForType,
        getBuildAssetsForKind,
        evaluateFootprintAt,
        get worldX() { return worldX; },
        get worldY() { return worldY; },
    });
"@
if ($content -notmatch "const\s+BuildCtrl\s*=\s*initBuildController\(") {
  $content = $content -replace "(let\s+playerWorldY\s*=\s*0;\s*\r?\n)","$1$initBlock"
}

# 3) Rewrite stub functions to delegate to BuildCtrl
$replacements = @{
  'function\s+beginPlacementStash\(\)\s*\{[\s\S]*?\}' = "function beginPlacementStash() { BuildCtrl.beginPlacement('stash'); }";
  'function\s+beginPlacementWall\(\)\s*\{[\s\S]*?\}'  = "function beginPlacementWall() { BuildCtrl.beginPlacement('wall'); }";
  'function\s+beginPlacementKind\(kind\)\s*\{[\s\S]*?\}' = "function beginPlacementKind(kind) { BuildCtrl.beginPlacement(kind); }";
  'function\s+cancelPlacement\(\)\s*\{[\s\S]*?\}' = "function cancelPlacement() { BuildCtrl.cancel(); }";
  'function\s+updatePlacementGhostFromMouse\(e\)\s*\{[\s\S]*?\}' = "function updatePlacementGhostFromMouse(e) { BuildCtrl.updateFromMouse(e); }";
  'function\s+placeKindAt\(kind,\s*x,\s*y\)\s*\{[\s\S]*?\}' = "function placeKindAt(kind, x, y) { BuildCtrl.placeKindAt(kind, x, y); }";
  'function\s+placeWallAt\(x,\s*y\)\s*\{[\s\S]*?\}' = "function placeWallAt(x, y) { BuildCtrl.placeKindAt('wall', x, y); }";
  'function\s+placeStashAt\(x,\s*y\)\s*\{[\s\S]*?\}' = "function placeStashAt(x, y) { BuildCtrl.placeKindAt('stash', x, y); }";
  'function\s+placeGoldmineAt\(x,\s*y\)\s*\{[\s\S]*?\}' = "function placeGoldmineAt(x, y) { BuildCtrl.placeKindAt('goldmine', x, y); }";
  'function\s+placeMageAt\(x,\s*y\)\s*\{[\s\S]*?\}' = "function placeMageAt(x, y) { BuildCtrl.placeKindAt('mage', x, y); }";
}
foreach ($kvp in $replacements.GetEnumerator()) {
  $content = [regex]::Replace($content, $kvp.Key, $kvp.Value)
}

Set-Content -LiteralPath $path -Value $content -Encoding UTF8
Write-Host "Wired build-controller. Backup: $bak"
