param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = "$path.bak_cts_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bak -Force

$lines = Get-Content -LiteralPath $path -Encoding UTF8

# Skip if function already exists
if (($lines -join "`n") -match 'function\s+computeTileSizeAndGrid\s*\(') {
  Write-Host 'computeTileSizeAndGrid() already present; skipping.'
  exit 0
}

# Find anchor after tiles array declaration
$anchorIdx = -1
for ($i=0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match '^\s*let\s+tiles\s*=\s*\[\];') { $anchorIdx = $i; break }
}
if ($anchorIdx -lt 0) { throw 'Anchor let tiles = []; not found' }

$fn = @(
  '    function computeTileSizeAndGrid() {',
  '        try {',
  '            const viewH = (gameMap && gameMap.clientHeight) || window.innerHeight || 0;',
  '            const desiredRows = TARGET_ROWS + BUFFER * 2;',
  '            const ts = Math.max(8, Math.round(viewH / Math.max(1, desiredRows)));',
  '            if (ts !== tileSize) {',
  '                tileSize = ts;',
  '                ensureEntityGrid();',
  '            }',
  '            viewportRows = desiredRows;',
  '            viewportCols = TARGET_COLS + BUFFER * 2;',
  '        } catch (e) { /* ignore */ }',
  '    }'
)

$head = @(); if ($anchorIdx -gt 0) { $head = $lines[0..$anchorIdx] }
$tail = @(); if ($anchorIdx + 1 -lt $lines.Count) { $tail = $lines[($anchorIdx+1)..($lines.Count-1)] }
$new = @($head + $fn + $tail)
Set-Content -LiteralPath $path -Value $new -Encoding UTF8
Write-Host "Inserted computeTileSizeAndGrid(). Backup: $bak"
