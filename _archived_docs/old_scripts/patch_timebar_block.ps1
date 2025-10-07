param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = "$path.bak_timebar_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bak -Force

$lines = Get-Content -LiteralPath $path -Encoding UTF8

function FindIndex([string[]]$ls, [string]$pattern, [int]$start=0) {
  for ($i=$start; $i -lt $ls.Count; $i++) { if ($ls[$i] -match $pattern) { return $i } }
  return -1
}

$startIdx = FindIndex $lines '^\s*if\s*\(!timebarStarsContainer\)' 0
if ($startIdx -lt 0) { Write-Host 'No free-standing timebar stars block found; nothing to patch.'; exit 0 }

# end at the first occurrence of timebarNight.dataset.starsReady line, optionally include the next closing brace
$dsIdx = FindIndex $lines 'timebarNight\.dataset\.starsReady' $startIdx
if ($dsIdx -lt 0) { throw 'Could not locate end of timebar stars block' }
$endIdx = $dsIdx
if ($endIdx + 1 -lt $lines.Count -and $lines[$endIdx+1].Trim() -eq '}') { $endIdx = $endIdx + 1 }

$replacement = @(
  '    function ensureTimebarStarsReady() {',
  '        if (!timebarStarsContainer) {',
  '            timebarStarsContainer = document.createElement(''div'');',
  '            timebarStarsContainer.id = ''timebar-stars'';',
  '            timebarStarsContainer.style.position = ''absolute'';',
  '            timebarStarsContainer.style.inset = ''0'';',
  '            timebarStarsContainer.style.pointerEvents = ''none'';',
  '            if (timebarClip) timebarClip.appendChild(timebarStarsContainer);',
  '        }',
  '        if (timebarNight) {',
  '            timebarNight.style.overflow = ''hidden'';',
  '            timebarNight.style.pointerEvents = ''none'';',
  '            timebarNight.style.zIndex = ''1000'';',
  '        }',
  '        if (timebarMoon && timebarClip && timebarMoon.parentElement !== timebarClip) {',
  '            if (timebarMoon.parentElement) timebarMoon.parentElement.removeChild(timebarMoon);',
  '            timebarClip.appendChild(timebarMoon);',
  '        }',
  '        if (timebarNight) timebarNight.dataset.starsReady = ''1'';',
  '    }'
)

# splice
$head = @(); if ($startIdx -gt 0) { $head = $lines[0..($startIdx-1)] }
$tail = @(); if ($endIdx + 1 -lt $lines.Count) { $tail = $lines[($endIdx+1)..($lines.Count-1)] }
$new = @($head + $replacement + $tail)
Set-Content -LiteralPath $path -Value $new -Encoding UTF8
Write-Host "Patched timebar block. Backup: $bak"
