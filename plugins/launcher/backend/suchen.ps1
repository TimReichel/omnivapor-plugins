# Sucht installierte Spiele anderer Launcher und gibt sie als JSON aus. Liest nur.
# Nur ASCII in dieser Datei: PowerShell 5 liest Skripte ohne BOM nicht als UTF-8.
param([string]$Data = $env:ProgramData, [string]$Hklm = 'HKLM:\SOFTWARE', [string]$Hkcu = 'HKCU:\SOFTWARE')
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$wow = "$Hklm\WOW6432Node"
$games = New-Object Collections.ArrayList
$away = New-Object Collections.ArrayList
$failed = New-Object Collections.ArrayList
$launchers = @{}

function Read-Json($file) { [IO.File]::ReadAllText($file) | ConvertFrom-Json }

# Nimmt ein Spiel auf, wenn sein Ordner da ist. Fehlt nur das Laufwerk, gilt es als vorhanden, aber nicht erreichbar.
function Add-Game($launcher, $id, $name, $dir, $target, $arguments, $icon, $minutes) {
  $key = "${launcher}:$id"
  if (!$name -or !$dir -or $games.key -contains $key) { return }
  $dir = $dir.Replace('/', '\').TrimEnd('\')
  if ($dir -match '\\steamapps\\') { return }
  if (!(Test-Path -LiteralPath ([IO.Path]::GetPathRoot($dir)))) { [void]$away.Add($key); return }
  if (!(Get-ChildItem -LiteralPath $dir -Force | Select-Object -First 1)) { return }
  $icon = "$icon".Replace('/', '\').Trim('"') -replace ',\s*-?\d+$', ''
  if (!$icon -or !(Test-Path -LiteralPath $icon)) { $icon = '' }
  [void]$games.Add([ordered]@{ key = $key; launcher = $launcher; name = "$name".Trim(); dir = $dir; target = $target; args = "$arguments"; icon = $icon; minutes = $minutes })
}

# Ein Fehler bei einem Launcher darf die anderen nicht aufhalten.
function Search($launcher, [scriptblock]$code) {
  try { $launchers[$launcher] = [bool](& $code) } catch { [void]$failed.Add($launcher) }
}

$apps = @(foreach ($r in "$wow\Microsoft\Windows\CurrentVersion\Uninstall", "$Hklm\Microsoft\Windows\CurrentVersion\Uninstall", "$Hkcu\Microsoft\Windows\CurrentVersion\Uninstall") {
  Get-ChildItem $r | ForEach-Object {
    [pscustomobject]@{ id = $_.PSChildName; name = $_.GetValue('DisplayName'); dir = $_.GetValue('InstallLocation'); icon = $_.GetValue('DisplayIcon'); by = $_.GetValue('Publisher'); remove = $_.GetValue('UninstallString') }
  }
})

Search 'epic' {
  $epic = "$Data\Epic"
  foreach ($f in Get-ChildItem "$epic\EpicGamesLauncher\Data\Manifests\*.item") {
    $m = Read-Json $f.FullName
    if ($m.bIsIncompleteInstall -or $m.CatalogNamespace -eq 'ue') { continue }
    if ($m.MainGameAppName -and $m.MainGameAppName -ne $m.AppName) { continue } # Zusatzinhalt
    if ($m.AppCategories -and $m.AppCategories -notcontains 'games') { continue }
    $exe = if ($m.LaunchExecutable) { Join-Path $m.InstallLocation $m.LaunchExecutable }
    Add-Game 'epic' $m.AppName $m.DisplayName $m.InstallLocation "com.epicgames.launcher://apps/$($m.CatalogNamespace):$($m.CatalogItemId):$($m.AppName)?action=launch&silent=true" '' $exe 5
  }
  # Die Manifeste fehlen manchmal, diese Liste und der Windows-Eintrag bleiben dann.
  $list = "$epic\UnrealEngineLauncher\LauncherInstalled.dat"
  if (Test-Path $list) {
    foreach ($m in (Read-Json $list).InstallationList) {
      $app = $apps | Where-Object id -eq "EpicGames-$($m.AppName)" | Select-Object -First 1
      if ($m.NamespaceId -eq 'ue' -or !$app) { continue }
      Add-Game 'epic' $m.AppName $app.name $m.InstallLocation "com.epicgames.launcher://apps/$($m.NamespaceId):$($m.ItemId):$($m.AppName)?action=launch&silent=true" '' $app.icon 5
    }
  }
  $apps | Where-Object name -eq 'Epic Games Launcher'
}

Search 'ubisoft' {
  foreach ($k in Get-ChildItem "$wow\Ubisoft\Launcher\Installs") {
    $app = $apps | Where-Object id -eq "Uplay Install $($k.PSChildName)" | Select-Object -First 1
    $dir = $k.GetValue('InstallDir')
    $name = if ($app.name) { $app.name } elseif ($dir) { Split-Path $dir.TrimEnd('/', '\') -Leaf }
    Add-Game 'ubisoft' $k.PSChildName $name $dir "uplay://launch/$($k.PSChildName)/0" '' $app.icon 5
  }
  $apps | Where-Object id -eq 'Uplay'
}

Search 'ea' {
  $ea = $apps | Where-Object { $_.name -eq 'EA app' -or $_.name -eq 'EA Desktop' }
  if ($ea) {
    $found = @($apps | Where-Object { $_.by -match '^Electronic Arts' -and $_.dir } | ForEach-Object { , @($_.name, $_.dir, $_.icon) })
    foreach ($r in "$wow\EA Games", "$Hklm\EA Games") {
      $found += @(Get-ChildItem $r | Where-Object { $_.GetValue('Install Dir') } | ForEach-Object { , @($_.PSChildName, $_.GetValue('Install Dir'), '') })
    }
    foreach ($g in $found) {
      $file = Join-Path $g[1] '__Installer\installerdata.xml'
      if (!(Test-Path -LiteralPath $file)) { continue }
      $id = ([xml][IO.File]::ReadAllText($file)).SelectSingleNode('//contentIDs/contentID').InnerText
      if ($id) { Add-Game 'ea' $id $g[0] $g[1] "origin2://game/launch?offerIds=$id&autoDownload=1" '' $g[2] 5 }
    }
  }
  $ea
}

Search 'battlestate' {
  $bsg = $apps | Where-Object name -like 'Battlestate Games Launcher*' | Select-Object -First 1
  if ($bsg) {
    # Nur der Launcher wird geoeffnet, gestartet wird dort von Hand.
    foreach ($a in $apps | Where-Object { $_.id -like 'EscapeFromTarkov*' -and (Test-Path -LiteralPath "$($_.icon)") }) {
      Add-Game 'battlestate' $a.id $a.name $a.dir (Join-Path $bsg.dir 'BsgLauncher.exe') '' $a.icon 15
    }
  }
  $bsg
}

Search 'battlenet' {
  $bnet = $apps | Where-Object id -eq 'Battle.net' | Select-Object -First 1
  $codes = @{ diablo3 = 'D3'; fenris = 'Fen'; osi = 'OSI'; wow = 'WoW'; wow_classic = 'WoW_wow_classic'; prometheus = 'Pro'; hs_beta = 'WTCG'; heroes = 'Hero'; s2 = 'S2'; s1 = 'S1'; w3 = 'W3'; odin = 'ODIN'; zeus = 'ZEUS'; viper = 'VIPR'; auks = 'AUKS'; wlby = 'WLBY'; anbs = 'ANBS' }
  if ($bnet) {
    foreach ($a in $apps | Where-Object { $_.remove -match 'Blizzard Uninstaller' }) {
      $code = if ($a.remove -match '--uid=(\S+)') { $codes[$Matches[1]] }
      if ($code -and (Test-Path -LiteralPath "$($a.icon)")) {
        Add-Game 'battlenet' $code $a.name $a.dir (Join-Path $bnet.dir 'Battle.net.exe') "--exec=""launch $code""" $a.icon 5
      }
    }
  }
  $bnet
}

Search 'riot' {
  $riot = "$Data\Riot Games"
  # Mit Suchmuster, denn die Datei enthaelt leere Schluessel und PowerShell 5 lehnt sie deshalb ab.
  $client = if ((Test-Path "$riot\RiotClientInstalls.json") -and [IO.File]::ReadAllText("$riot\RiotClientInstalls.json") -match '"rc_default"\s*:\s*"([^"]+)"') { $Matches[1] }
  if ($client) {
    foreach ($a in $apps | Where-Object { $_.id -match '^Riot Game (?!Riot_Client)' }) {
      $id = $a.id.Substring(10)
      $product, $line = $id -split '\.', 2
      $state = "$riot\Metadata\$id\$id.product_settings.yaml"
      if ((Test-Path $state) -and [IO.File]::ReadAllText($state) -match 'phase:\s*"?NotInstalled') { continue }
      Add-Game 'riot' $id $a.name $a.dir $client.Replace('/', '\') "--launch-product=$product --launch-patchline=$line" $a.icon 5
    }
  }
  $client
}

ConvertTo-Json -Depth 5 -Compress @{ games = @($games); away = @($away); failed = @($failed); launchers = $launchers }
