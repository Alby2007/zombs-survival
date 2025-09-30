param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js.bak_wire_20250928134643'
$bakOut = "$path.bak_fixheader_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bakOut -Force

$cur = Get-Content -LiteralPath $path -Encoding UTF8
$ref = Get-Content -LiteralPath $bak -Encoding UTF8

# Find where DOMContentLoaded starts in both
function FindDLIndex([string[]]$lines){
  for ($i=0; $i -lt $lines.Count; $i++){ if ($lines[$i] -match "document.addEventListener\('DOMContentLoaded'") { return $i } }
  return -1
}
$curDL = FindDLIndex $cur
$refDL = FindDLIndex $ref
if ($curDL -lt 0 -or $refDL -lt 0){ throw 'DOMContentLoaded anchor not found' }

# Build a new header from backup import lines
$header = $ref[0..($refDL-1)]
# Ensure our controller import exists once
$ctrlImport = "import { initBuildController } from './modules/build-controller.js';"
if (($header -join "`n") -notmatch [regex]::Escape($ctrlImport)){
  $header = $header + @($ctrlImport)
}

# Build new file
$tail = $cur[$curDL..($cur.Count-1)]
$new = @($header + $tail)
Set-Content -LiteralPath $path -Value $new -Encoding UTF8
Write-Host "Header restored and controller import ensured. Backup: $bakOut"
