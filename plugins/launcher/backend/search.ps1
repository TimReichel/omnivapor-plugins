# Finds installed games of other launchers and prints them as JSON. Only reads.
# Only ASCII in this file: PowerShell 5 does not read scripts without a BOM as UTF-8.
param([string]$Data = $env:ProgramData, [string]$Hklm = 'HKLM:\SOFTWARE', [string]$Hkcu = 'HKCU:\SOFTWARE', [string]$Local = $env:LOCALAPPDATA)
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$wow = "$Hklm\WOW6432Node"
$games = New-Object Collections.ArrayList
$away = New-Object Collections.ArrayList
$failed = New-Object Collections.ArrayList
$launchers = @{}
$programs = @{}

function Read-Json($file) { [IO.File]::ReadAllText($file) | ConvertFrom-Json }

# Adds a game if its folder exists. If only the drive is missing, it counts as present but out of reach.
# $have says what is installed, for the update check in main.lua.
function Add-Game($launcher, $id, $name, $dir, $target, $arguments, $icon, $minutes, $have) {
  $key = "${launcher}:$id"
  if (!$name -or !$dir -or $games.key -contains $key) { return }
  $dir = $dir.Replace('/', '\').TrimEnd('\')
  if ($dir -match '\\steamapps\\') { return }
  if (!(Test-Path -LiteralPath ([IO.Path]::GetPathRoot($dir)))) { [void]$away.Add($key); return }
  if (!(Get-ChildItem -LiteralPath $dir -Force | Select-Object -First 1)) { return }
  $icon = "$icon".Replace('/', '\').Trim('"') -replace ',\s*-?\d+$', ''
  if (!$icon -or !(Test-Path -LiteralPath $icon)) { $icon = '' }
  [void]$games.Add([ordered]@{ key = $key; launcher = $launcher; name = "$name".Trim(); dir = $dir; target = $target; args = "$arguments"; icon = $icon; minutes = $minutes; have = $have })
}

# Remembers the program of a launcher, to open it from the overview of updates.
function Set-Program($launcher, $file) {
  $file = "$file".Trim('"').Replace('/', '\')
  if ($file -like '*.exe' -and (Test-Path -LiteralPath $file)) { $programs[$launcher] = $file }
}

# When a file was last written, as Unix time.
function Get-Changed($files) {
  $file = Get-ChildItem $files | Sort-Object LastWriteTimeUtc | Select-Object -Last 1
  if ($file) { @{ changed = ([DateTimeOffset]$file.LastWriteTimeUtc).ToUnixTimeSeconds() } }
}

function Get-BlizzardBuild($dir, $product) {
  $lines = @(Get-Content -LiteralPath "$dir\.build.info")
  if ($lines.Count -lt 2) { return }
  $rows = $lines | Select-Object -Skip 1 | ConvertFrom-Csv -Delimiter '|' -Header ($lines[0].Split('|') -replace '!.*')
  # A folder can hold several games, such as World of Warcraft and its Classic version.
  $row = $rows | Where-Object { $_.Active -eq '1' -and (!$_.Product -or $_.Product -eq $product) } | Select-Object -First 1
  if ($row) { @{ product = $product; region = $row.Branch; build = $row.'Build Key'; version = $row.Version } }
}

# The Battlestate launcher writes down what its last check for updates found. Its server only answers with a sign-in.
function Get-TarkovState($app) {
  $game = if ($app.id -like '*Arena*') { 'arena' } else { 'eft' }
  $have = @{ version = $app.version }
  $asked = ''
  foreach ($log in Get-ChildItem "$Local\Battlestate Games\BsgLauncher\Logs\BSG_Launcher_*.log" | Sort-Object Name) {
    # The launcher may still be writing to it.
    $stream = [IO.File]::Open($log.FullName, 'Open', 'Read', 'ReadWrite')
    $reader = New-Object IO.StreamReader $stream
    try {
      while ($null -ne ($line = $reader.ReadLine())) {
        if ($line -match '/launcher/game-updates/([\w-]+)') { $asked = $Matches[1] }
        elseif ($asked -eq $game -and $line -match '^(\d{4})\.(\d\d)\.(\d\d) (\d\d:\d\d:\d\d)\.\d+ (\S+) .*(?:Found updates from version \S+ to|Version) ([\d.]+\d)') {
          $have.latest = $Matches[6]
          $have.at = [DateTimeOffset]::Parse("$($Matches[1])-$($Matches[2])-$($Matches[3])T$($Matches[4])$($Matches[5])").ToUnixTimeSeconds()
        }
      }
    } finally { $reader.Dispose() }
  }
  $have
}

# An error with one launcher must not hold up the others.
function Search($launcher, [scriptblock]$code) {
  try { $launchers[$launcher] = [bool](& $code) } catch { [void]$failed.Add($launcher) }
}

$apps = @(foreach ($r in "$wow\Microsoft\Windows\CurrentVersion\Uninstall", "$Hklm\Microsoft\Windows\CurrentVersion\Uninstall", "$Hkcu\Microsoft\Windows\CurrentVersion\Uninstall") {
  Get-ChildItem $r | ForEach-Object {
    [pscustomobject]@{ id = $_.PSChildName; name = $_.GetValue('DisplayName'); dir = $_.GetValue('InstallLocation'); icon = $_.GetValue('DisplayIcon'); by = $_.GetValue('Publisher'); remove = $_.GetValue('UninstallString'); version = $_.GetValue('DisplayVersion') }
  }
})

Search 'epic' {
  $epic = "$Data\Epic"
  if ((Get-Item 'Registry::HKEY_CLASSES_ROOT\com.epicgames.launcher\shell\open\command').GetValue('') -match '^"([^"]+)"') { Set-Program 'epic' $Matches[1] }
  foreach ($f in Get-ChildItem "$epic\EpicGamesLauncher\Data\Manifests\*.item") {
    $m = Read-Json $f.FullName
    if ($m.bIsIncompleteInstall -or $m.CatalogNamespace -eq 'ue') { continue }
    if ($m.MainGameAppName -and $m.MainGameAppName -ne $m.AppName) { continue } # add-on
    if ($m.AppCategories -and $m.AppCategories -notcontains 'games') { continue }
    $exe = if ($m.LaunchExecutable) { Join-Path $m.InstallLocation $m.LaunchExecutable }
    Add-Game 'epic' $m.AppName $m.DisplayName $m.InstallLocation "com.epicgames.launcher://apps/$($m.CatalogNamespace):$($m.CatalogItemId):$($m.AppName)?action=launch&silent=true" '' $exe 5 (Get-Changed "$($m.InstallLocation)\.egstore\*.manifest")
  }
  # The manifests are sometimes missing, this list and the Windows entry remain.
  $list = "$epic\UnrealEngineLauncher\LauncherInstalled.dat"
  if (Test-Path $list) {
    foreach ($m in (Read-Json $list).InstallationList) {
      $app = $apps | Where-Object id -eq "EpicGames-$($m.AppName)" | Select-Object -First 1
      if ($m.NamespaceId -eq 'ue' -or !$app) { continue }
      Add-Game 'epic' $m.AppName $app.name $m.InstallLocation "com.epicgames.launcher://apps/$($m.NamespaceId):$($m.ItemId):$($m.AppName)?action=launch&silent=true" '' $app.icon 5 (Get-Changed "$($m.InstallLocation)\.egstore\*.manifest")
    }
  }
  $apps | Where-Object name -eq 'Epic Games Launcher'
}

Search 'ubisoft' {
  foreach ($k in Get-ChildItem "$wow\Ubisoft\Launcher\Installs") {
    $app = $apps | Where-Object id -eq "Uplay Install $($k.PSChildName)" | Select-Object -First 1
    $dir = $k.GetValue('InstallDir')
    $name = if ($app.name) { $app.name } elseif ($dir) { Split-Path $dir.TrimEnd('/', '\') -Leaf }
    Add-Game 'ubisoft' $k.PSChildName $name $dir "uplay://launch/$($k.PSChildName)/0" '' $app.icon 5 (Get-Changed "$dir\uplay_install.manifest")
  }
  $uplay = $apps | Where-Object id -eq 'Uplay' | Select-Object -First 1
  if ($uplay) { Set-Program 'ubisoft' (Join-Path $uplay.dir 'UbisoftConnect.exe') }
  $uplay
}

Search 'ea' {
  $ea = $apps | Where-Object { $_.name -eq 'EA app' -or $_.name -eq 'EA Desktop' }
  if ($ea) {
    Set-Program 'ea' (@($ea)[0].icon -replace ',\s*-?\d+$')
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
    Set-Program 'battlestate' (Join-Path $bsg.dir 'BsgLauncher.exe')
    # Only the launcher is opened, the game is started there by hand.
    foreach ($a in $apps | Where-Object { $_.id -like 'EscapeFromTarkov*' -and (Test-Path -LiteralPath "$($_.icon)") }) {
      Add-Game 'battlestate' $a.id $a.name $a.dir (Join-Path $bsg.dir 'BsgLauncher.exe') '' $a.icon 15 (Get-TarkovState $a)
    }
  }
  $bsg
}

Search 'battlenet' {
  $bnet = $apps | Where-Object id -eq 'Battle.net' | Select-Object -First 1
  $codes = @{ diablo3 = 'D3'; fenris = 'Fen'; osi = 'OSI'; wow = 'WoW'; wow_classic = 'WoW_wow_classic'; prometheus = 'Pro'; hs_beta = 'WTCG'; heroes = 'Hero'; s2 = 'S2'; s1 = 'S1'; w3 = 'W3'; odin = 'ODIN'; zeus = 'ZEUS'; viper = 'VIPR'; auks = 'AUKS'; wlby = 'WLBY'; anbs = 'ANBS' }
  # Names on Blizzard's version server, where they differ from the ones in the registry.
  $products = @{ diablo3 = 'd3'; prometheus = 'pro'; hs_beta = 'hsb'; heroes = 'hero' }
  if ($bnet) {
    Set-Program 'battlenet' (Join-Path $bnet.dir 'Battle.net.exe')
    foreach ($a in $apps | Where-Object { $_.remove -match 'Blizzard Uninstaller' }) {
      $uid = if ($a.remove -match '--uid=(\S+)') { $Matches[1] }
      $code = if ($uid) { $codes[$uid] }
      if ($code -and (Test-Path -LiteralPath "$($a.icon)")) {
        Add-Game 'battlenet' $code $a.name $a.dir (Join-Path $bnet.dir 'Battle.net.exe') "--exec=""launch $code""" $a.icon 5 (Get-BlizzardBuild $a.dir $(if ($products[$uid]) { $products[$uid] } else { $uid }))
      }
    }
  }
  $bnet
}

Search 'riot' {
  $riot = "$Data\Riot Games"
  # With a pattern, because the file contains empty keys and PowerShell 5 rejects it for that.
  $client = if ((Test-Path "$riot\RiotClientInstalls.json") -and [IO.File]::ReadAllText("$riot\RiotClientInstalls.json") -match '"rc_default"\s*:\s*"([^"]+)"') { $Matches[1] }
  if ($client) {
    Set-Program 'riot' $client
    foreach ($a in $apps | Where-Object { $_.id -match '^Riot Game (?!Riot_Client)' }) {
      $id = $a.id.Substring(10)
      $product, $line = $id -split '\.', 2
      $state = "$riot\Metadata\$id\$id.product_settings.yaml"
      if ((Test-Path $state) -and [IO.File]::ReadAllText($state) -match 'phase:\s*"?NotInstalled') { continue }
      # The first line is the address of the installed version.
      $have = @{ product = $product; line = $line; build = "$(Get-Content "$riot\Metadata\$id\$id.ok" -TotalCount 1)" }
      foreach ($f in $state, (Join-Path $a.dir 'Config\LeagueClientSettings.yaml')) {
        if (!$have.region -and (Test-Path -LiteralPath $f) -and [IO.File]::ReadAllText($f) -match '(?m)^\s+region:\s*"?(\w+)') { $have.region = $Matches[1] }
      }
      Add-Game 'riot' $id $a.name $a.dir $client.Replace('/', '\') "--launch-product=$product --launch-patchline=$line" $a.icon 5 $have
    }
  }
  $client
}

ConvertTo-Json -Depth 5 -Compress @{ games = @($games); away = @($away); failed = @($failed); launchers = $launchers; programs = $programs }
