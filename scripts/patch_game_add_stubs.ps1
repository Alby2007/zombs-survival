param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = "$path.bak_stubs_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bak -Force

$lines = Get-Content -LiteralPath $path -Encoding UTF8

# Find evaluateFootprintAt function closing brace
$startIdx = -1
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match '^\s*function\s+evaluateFootprintAt\(') { $startIdx = $i; break }
}
if ($startIdx -lt 0) { throw 'evaluateFootprintAt() not found' }
$endIdx = -1
for ($j = $startIdx; $j -lt [Math]::Min($lines.Count, $startIdx + 80); $j++) {
  if ($lines[$j] -match '^\s*\}\s*$') { $endIdx = $j; break }
}
if ($endIdx -lt 0) { throw 'evaluateFootprintAt() close brace not found' }

# Only insert if stubs are missing
$need = -not (($lines -join "`n") -match 'function\s+beginPlacementStash\(')
if ($need) {
  $stub = @'
    // --- Build placement minimal stubs (temporary while modularizing) ---
    function cancelPlacement() {
        placingActive = false;
        placingKind = null;
        placingValid = false;
        try { setEdgeOverlaysVisible(false); } catch (e) { /* ignore */ }
        try {
            if (placingGhost && placingGhost.parentElement) placingGhost.parentElement.removeChild(placingGhost);
        } catch (e) { /* ignore */ }
        placingGhost = null;
        placingGhostSprite = null;
    }

    function beginPlacementStash() { beginPlacementKind('stash'); }
    function beginPlacementWall() { beginPlacementKind('wall'); }

    function beginPlacementKind(kind) {
        placingKind = kind || 'wall';
        placingActive = true;
        placingValid = false;
        placingYawDeg = 0;
        try {
            ensureGhostEl();
            const a = getBuildAssetsForKind(placingKind) || {};
            const url = a.primary || a.fallback || '';
            if (url) setGhostSpriteAsset(url, true);
            setEdgeOverlaysVisible(true);
        } catch (e) { /* ignore */ }
    }

    function updatePlacementGhostFromMouse(e) {
        if (!placingActive || !placingKind) return;
        try {
            const rect = gameMap.getBoundingClientRect();
            const mx = (e.clientX || 0) - rect.left;
            const my = (e.clientY || 0) - rect.top;
            const wx = Math.round((worldX || 0) + mx);
            const wy = Math.round((worldY || 0) + my);
            const sz = getGridSizeForType(placingKind || 'wall') || { width: 1, height: 1 };
            const tilesW = sz.width || 1;
            const tilesH = sz.height || 1;
            const snapX = Math.floor(wx / tileSize) * tileSize;
            const snapY = Math.floor(wy / tileSize) * tileSize;
            const footW = tilesW * tileSize;
            const footH = tilesH * tileSize;
            const res = evaluateFootprintAt(placingKind, snapX, snapY, tilesW, tilesH, footW, footH) || { overall: true, perCell: new Array(tilesW * tilesH).fill(true) };
            placingValid = !!res.overall;
            placingSnapX = snapX;
            placingSnapY = snapY;
            if (placingGhost) {
                placingGhost.style.left = (snapX - worldX) + 'px';
                placingGhost.style.top = (snapY - worldY) + 'px';
                placingGhost.style.width = footW + 'px';
                placingGhost.style.height = footH + 'px';
            }
            try { updateGhostPerCellTints(res.perCell, res.overall); } catch (e) { /* ignore */ }
        } catch (e) { /* ignore */ }
    }

    function placeStashAt(x, y) {
        try {
            const cx = x + (STASH_TILES_W * tileSize) / 2;
            const cy = y + (STASH_TILES_H * tileSize) / 2;
            buildings.push({ type: 'stash', x: cx, y: cy });
            stashPlaced = true;
        } catch (e) { /* ignore */ }
    }
    function placeWallAt(x, y) {
        try {
            const sz = getGridSizeForType('wall');
            const cx = x + (sz.width * tileSize) / 2;
            const cy = y + (sz.height * tileSize) / 2;
            buildings.push({ type: 'wall', x: cx, y: cy });
        } catch (e) { /* ignore */ }
    }
    function placeGoldmineAt(x, y) {
        try {
            const sz = getGridSizeForType('goldmine') || { width: 2, height: 2 };
            const cx = x + (sz.width * tileSize) / 2;
            const cy = y + (sz.height * tileSize) / 2;
            buildings.push({ type: 'goldmine', x: cx, y: cy });
        } catch (e) { /* ignore */ }
    }
    function placeMageAt(x, y) {
        try {
            const sz = getGridSizeForType('mage') || { width: 2, height: 2 };
            const cx = x + (sz.width * tileSize) / 2;
            const cy = y + (sz.height * tileSize) / 2;
            buildings.push({ type: 'mage', x: cx, y: cy });
        } catch (e) { /* ignore */ }
    }
    function placeKindAt(kind, x, y) {
        try {
            const sz = getGridSizeForType(kind || 'wall') || { width: 1, height: 1 };
            const cx = x + (sz.width * tileSize) / 2;
            const cy = y + (sz.height * tileSize) / 2;
            buildings.push({ type: (kind || 'wall'), x: cx, y: cy });
        } catch (e) { /* ignore */ }
    }

    function layoutBuildings() {
        // TODO: implement proper DOM/ECS layout after modularization
    }
'@
  $head = $lines[0..$endIdx]
  $tail = $lines[($endIdx+1)..($lines.Count-1)]
  $lines = @(); $lines += $head; $lines += $stub; $lines += $tail
}

Set-Content -LiteralPath $path -Value $lines -Encoding UTF8
Write-Host "Stubs inserted. Backup: $bak"
