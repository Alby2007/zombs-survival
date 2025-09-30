param()
$ErrorActionPreference = 'Stop'

$path = 'c:\Users\alber\CascadeProjects\zombs-campaign-20250925T190042Z-1-001\zombs-campaign\game.js'
$bak  = "$path.bak_domclose_$(Get-Date -f yyyyMMddHHmmss)"
Copy-Item -LiteralPath $path -Destination $bak -Force

$content = Get-Content -LiteralPath $path -Raw -Encoding UTF8

# If the file already ends with '});' (closing DOMContentLoaded), do nothing
if ($content -match "\}\);\s*$") {
  Write-Host 'DOMContentLoaded close appears present at EOF; skipping.'
  exit 0
}

# Otherwise, append the close and a newline
$content = $content + "`r`n});`r`n"
Set-Content -LiteralPath $path -Value $content -Encoding UTF8
Write-Host "Appended DOMContentLoaded close. Backup: $bak"
