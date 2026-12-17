# cpmods insight: last-launch report, crash dumps, per-mod file details, archive install preview, crash bisect helper
# Uses functions exported by cpmods.psm1 (import that first)
$ErrorActionPreference = 'Stop'

#region helpers
function Read-SharedText([string]$Path) {
    $fs = [IO.File]::Open($Path, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]'ReadWrite, Delete')
    try { $sr = [IO.StreamReader]::new($fs, [Text.UTF8Encoding]::new($false), $true); $sr.ReadToEnd() }
    finally { $fs.Dispose() }
}
function Read-SharedLines([string]$Path) { @((Read-SharedText $Path) -split "\r?\n") }

$script:TsRx = [regex]'^\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})'
function Get-LineTime([string]$Line) {
    $m = $script:TsRx.Match($Line)
    if (-not $m.Success) { return $null }
    [datetime]::ParseExact($m.Groups[1].Value, 'yyyy-MM-dd HH:mm:ss', [Globalization.CultureInfo]::InvariantCulture)
}
function ConvertTo-Iso($D) { if ($D) { ([datetime]$D).ToString('s') } else { $null } }

# What a game-relative path is for: decides icons, labels and which framework loads it
function Get-FileKind([string]$Rel) {
    $r = "$Rel".ToLower() -replace '/', '\'
    $ext = [IO.Path]::GetExtension($r)
    $leaf = [IO.Path]::GetFileName($r)
    if ($leaf -match '^(license|licence|readme|changelog|third_party_licenses|credits)([\._ -].*)?$' -or $ext -in '.md', '.url') { return 'docs' }
    if ($r.StartsWith('archive\pc\mod\')) { if ($ext -eq '.archive') { return 'archive' } elseif ($ext -in '.xl', '.archivexl') { return 'xl' } else { return 'other' } }
    if ($r.StartsWith('archive\')) { return 'archive' }
    if ($r.StartsWith('mods\')) { return 'redmod' }
    if ($r.StartsWith('r6\scripts\')) { if ($ext -eq '.reds') { return 'redscript' } else { return 'config' } }
    if ($r.StartsWith('r6\tweaks\')) { return 'tweak' }
    if ($r.StartsWith('r6\input\')) { return 'input' }
    if ($r.StartsWith('r6\')) { return 'config' }
    if ($r.StartsWith('bin\x64\plugins\cyber_engine_tweaks\mods\')) { return 'cet' }
    if ($r.StartsWith('red4ext\plugins\')) { if ($ext -eq '.dll') { return 'native' } else { return 'plugindata' } }
    if ($r.StartsWith('red4ext\')) { return 'framework' }
    if ($ext -eq '.asi') { return 'native' }
    if ($r.StartsWith('bin\x64\')) { if ($ext -eq '.dll') { return 'loader' } elseif ($ext -in '.ini', '.json', '.toml') { return 'config' } else { return 'framework' } }
    if ($r.StartsWith('engine\config\')) { return 'config' }
    if ($r.StartsWith('engine\')) { return 'framework' }
    'other'
}
# kind per path, remembered: the launch report and the page state ask for every mod's files again and again
$script:KindOf = [Collections.Generic.Dictionary[string, string]]::new([StringComparer]::OrdinalIgnoreCase)
function Get-ModKinds($Files) {
    if ($script:KindOf.Count -gt 50000) { $script:KindOf.Clear() }
    $k = [Collections.Generic.SortedSet[string]]::new([StringComparer]::Ordinal)
    foreach ($f in @($Files)) {
        if (-not $f) { continue }
        $x = $null
        if (-not $script:KindOf.TryGetValue("$f", [ref]$x)) { $x = Get-FileKind $f; $script:KindOf["$f"] = $x }
        if ($x -ne 'docs' -and $x -ne 'other') { [void]$k.Add($x) }
    }
    @($k)
}

# file / folder / file name -> owning mod, for attributing log lines and crash modules
$script:OwnerMaps = $null
function Get-OwnerMaps($S) {
    # the same mods and files as last time: the same maps (callers only read them; ~100 ms to build for 1,600 files)
    $key = @(foreach ($m in $S.mods) { $m.name; $m.files }) -join "`n"
    if ($script:OwnerMaps -and $script:OwnerMaps.k -ceq $key) { return $script:OwnerMaps.v }
    $file =[Collections.Generic.Dictionary[string, string]]::new([StringComparer]::OrdinalIgnoreCase)
    $dir = [Collections.Generic.Dictionary[string, string]]::new([StringComparer]::OrdinalIgnoreCase)
    $leaf = [Collections.Generic.Dictionary[string, string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($m in $S.mods) {
        foreach ($f in @($m.files)) {
            $f = "$f"
            if (-not $f) { continue }
            if (-not $file.ContainsKey($f)) { $file[$f] = $m.name }
            $l = [IO.Path]::GetFileName($f)
            if (-not $leaf.ContainsKey($l)) { $leaf[$l] = $m.name }
            # a folder already listed has its parents listed too
            $p = [IO.Path]::GetDirectoryName($f)
            while ($p -and -not $dir.ContainsKey($p)) { $dir[$p] = $m.name; $p = [IO.Path]::GetDirectoryName($p) }
        }
    }
    $v = [ordered]@{ file = $file; dir = $dir; leaf = $leaf }
    $script:OwnerMaps = @{ k = $key; v = $v }
    $v
}
function Get-RelGamePath([string]$Full) {
    $g = (Get-CpPaths).game
    $f = "$Full" -replace '/', '\'
    if ($f.StartsWith($g + '\', [StringComparison]::OrdinalIgnoreCase)) { $f.Substring($g.Length + 1) } else { $null }
}

function Get-SavedGamesDir {
    # test hook: a sandbox server must never write to the real saves
    if ($env:CPMODS_SAVES) { return $env:CPMODS_SAVES }
    $v = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders' -ErrorAction SilentlyContinue).'{4C5C32FF-BB9D-43B0-B5B4-2D72E54EAAA4}'
    if ($v) { [Environment]::ExpandEnvironmentVariables($v) } else { Join-Path $env:USERPROFILE 'Saved Games' }
}

# Named folders the UI can open
function Get-GameLocations {
    $p = Get-CpPaths; $g = $p.game
    [ordered]@{
        game      = $g
        mods      = Join-Path $g 'archive\pc\mod'
        scripts   = Join-Path $g 'r6\scripts'
        tweaks    = Join-Path $g 'r6\tweaks'
        input     = Join-Path $g 'r6\input'
        cet       = Join-Path $g 'bin\x64\plugins\cyber_engine_tweaks\mods'
        red4ext   = Join-Path $g 'red4ext\plugins'
        logs      = Join-Path $g 'red4ext\logs'
        crashes   = Join-Path $env:LOCALAPPDATA 'REDEngine\ReportQueue'
        saves     = Join-Path (Get-SavedGamesDir) 'CD Projekt Red\Cyberpunk 2077'
        config    = $(if ($env:CPMODS_CONFIG) { $env:CPMODS_CONFIG } else { Join-Path $env:LOCALAPPDATA 'CD Projekt Red\Cyberpunk 2077' })
        downloads = $p.downloads
        cpmods    = $p.root
    }
}
# what the Game page's folders hold: how many (files with these extensions, or 'dir' = sub-folders), size, newest change;
# the game folder itself only its drive's free space (walking 70 GB of game files is not worth it)
function Get-FolderStats {
    $locs = Get-GameLocations
    $rules = [ordered]@{ mods = '.archive'; scripts = '.reds'; tweaks = '.yaml .yml .tweak'; cet = 'dir'; red4ext = 'dir'; logs = '.log'; crashes = 'dir'; saves = 'dir'; config = '*'; downloads = '*' }
    $prof = $env:USERPROFILE.TrimEnd('\') + '\'
    $show = { param($p) if ($p.StartsWith($prof, [StringComparison]::OrdinalIgnoreCase)) { $p.Substring($prof.Length) } else { $p } }
    $g = $locs.game
    $out = [ordered]@{ game = [ordered]@{ path = $g; show = $g; exists = [IO.Directory]::Exists($g); free = 0L; drive = '' } }
    try { $d = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($g)); $out.game.free = $d.AvailableFreeSpace; $out.game.drive = $d.Name.TrimEnd('\') } catch { }
    $eo = [IO.EnumerationOptions]::new(); $eo.RecurseSubdirectories = $true; $eo.AttributesToSkip = 0
    foreach ($k in $rules.Keys) {
        $p = $locs[$k]; $r = $rules[$k]
        $rel = if ($p.StartsWith("$g\", [StringComparison]::OrdinalIgnoreCase)) { $p.Substring($g.Length + 1) } else { & $show $p }
        $o = [ordered]@{ path = $p; show = $rel; exists = [IO.Directory]::Exists($p); n = 0; bytes = 0L; newest = $null }
        if ($o.exists) {
            $t = [datetime]::MinValue; $ext = $r.Split(' ')
            try {
                if ($r -eq 'dir') { foreach ($x in [IO.DirectoryInfo]::new($p).EnumerateDirectories()) { $o.n++; if ($x.LastWriteTime -gt $t) { $t = $x.LastWriteTime } } }
                else {
                    foreach ($f in [IO.DirectoryInfo]::new($p).EnumerateFiles('*', $eo)) {
                        if ($r -ne '*' -and $ext -notcontains $f.Extension.ToLower()) { continue }
                        $o.n++; $o.bytes += $f.Length; if ($f.LastWriteTime -gt $t) { $t = $f.LastWriteTime }
                    }
                }
            }
            catch { Write-Note "Folder stats of ${k}: $($_.Exception.Message)" }
            if ($o.n) { $o.newest = $t.ToString('s') }
        }
        $out[$k] = $o
    }
    $out
}

#region Steam launch options: userdata\<id>\config\localconfig.vdf, UserLocalConfigStore > Software > Valve > Steam > apps > 1091500
$script:SteamAppPath = @('UserLocalConfigStore', 'Software', 'Valve', 'Steam', 'apps', '1091500')
# the localconfig.vdf of the Steam user who plays: the one signed in now, else the one Steam wrote last
function Get-SteamLocalConfig {
    $ud = Join-Path (Get-SteamDir) 'userdata'
    $au = if ($env:CPMODS_STEAM) { 0 } else { (Get-ItemProperty 'HKCU:\Software\Valve\Steam\ActiveProcess' -ErrorAction SilentlyContinue).ActiveUser }
    if ($au) { $p = Join-Path $ud "$au\config\localconfig.vdf"; if ([IO.File]::Exists($p)) { return $p } }
    $f = @(Get-ChildItem -LiteralPath $ud -Directory -ErrorAction Stop | ForEach-Object { Get-Item -LiteralPath (Join-Path $_.FullName 'config\localconfig.vdf') -ErrorAction SilentlyContinue } | Where-Object { $_ } | Sort-Object LastWriteTime -Descending)
    if ($f.Count) { $f[0].FullName }
}
# where the block of a key path starts (after "{") and ends (its "}") in VDF text; keys match without case (Steam wrote "Apps" once)
function Find-VdfBlock([string]$Text, [string[]]$Path) {
    $stack = [Collections.Generic.List[string]]::new(); $last = $null; $open = -1; $depth = 0
    foreach ($m in [regex]::Matches($Text, '"((?:[^"\\]|\\.)*)"|\{|\}')) {
        $v = $m.Value
        if ($v -eq '{') {
            $stack.Add("$last"); $last = $null
            if ($open -lt 0 -and $stack.Count -eq $Path.Count) {
                $hit = $true; for ($k = 0; $k -lt $Path.Count; $k++) { if ($stack[$k] -ne $Path[$k]) { $hit = $false; break } }
                if ($hit) { $open = $m.Index + 1; $depth = $stack.Count }
            }
        }
        elseif ($v -eq '}') {
            if ($open -ge 0 -and $stack.Count -eq $depth) { return @{ start = $open; end = $m.Index } }
            if ($stack.Count) { $stack.RemoveAt($stack.Count - 1) }; $last = $null
        }
        # a key, then its value (keys of the path have nothing escaped)
        else { $last = if ($null -eq $last) { $m.Groups[1].Value } else { $null } }
    }
    $null
}
# a "Key" "value" pair right inside the block (not in a nested one): @{ index; length; value } of the quoted value, or $null
function Find-VdfPair([string]$Text, $Block, [string]$Key) {
    $re = [regex]'"((?:[^"\\]|\\.)*)"|\{|\}'
    $depth = 0; $prevKey = $null
    foreach ($m in $re.Matches($Text.Substring($Block.start, $Block.end - $Block.start))) {
        if ($m.Value -eq '{') { $depth++; $prevKey = $null; continue }
        if ($m.Value -eq '}') { $depth--; $prevKey = $null; continue }
        if ($depth) { continue }
        if ($null -eq $prevKey) { $prevKey = $m.Groups[1].Value; continue }
        if ($prevKey -eq $Key) { return @{ index = $Block.start + $m.Groups[1].Index; length = $m.Groups[1].Length; value = ($m.Groups[1].Value -replace '\\(.)', '$1') } }
        $prevKey = $null
    }
    $null
}
function Get-VdfValue([string]$Text, [string[]]$Path, [string]$Key) {
    $b = Find-VdfBlock $Text $Path
    if (-not $b) { return $null }
    $p = Find-VdfPair $Text $b $Key
    if ($p) { $p.value } else { $null }
}
# the text with Key set to Value in the block (added at its end, with its indent, when missing). Throws when the block is not there
function Set-VdfValue([string]$Text, [string[]]$Path, [string]$Key, [string]$Value) {
    $b = Find-VdfBlock $Text $Path
    if (-not $b) { throw 'Steam has no settings for Cyberpunk 2077 yet: start the game once from Steam' }
    $esc = $Value.Replace('\', '\\').Replace('"', '\"')
    $p = Find-VdfPair $Text $b $Key
    if ($p) { return $Text.Substring(0, $p.index) + $esc + $Text.Substring($p.index + $p.length) }
    $ls = $Text.LastIndexOf("`n", [Math]::Max(0, $b.end - 1)) + 1
    $ind = $Text.Substring($ls, $b.end - $ls)
    if ($ind -match '\S') { $ind = '' }
    $nl = if ($Text.Contains("`r`n")) { "`r`n" } else { "`n" }
    $Text.Substring(0, $ls) + "$ind`t`"$Key`"`t`t`"$esc`"$nl" + $Text.Substring($ls)
}
function Get-SteamLaunchOptions {
    try {
        $f = Get-SteamLocalConfig
        if (-not $f) { return [ordered]@{ found = $false; value = '' } }
        $v = Get-VdfValue (Read-SharedText $f) $script:SteamAppPath 'LaunchOptions'
        [ordered]@{ found = $null -ne $v; value = "$v" }
    }
    catch { $null }
}
# REDmod mods (the game's mods folder, one folder with an info.json each): what -modded loads
function Get-RedmodCount { @(Get-ChildItem -LiteralPath (Join-Path (Get-CpPaths).game 'mods') -Directory -ErrorAction SilentlyContinue | Where-Object { [IO.File]::Exists((Join-Path $_.FullName 'info.json')) }).Count }
# Steam keeps its settings in memory and writes them when it closes: a running Steam closes first and opens again after
function Set-SteamLaunchOptions([string]$Value, $Job) {
    if ((Get-GameState).running) { throw 'Close the game first: Steam has to close for a moment' }
    # control characters (line breaks, tabs, NUL) never reach Steam's file
    $Value = ($Value -replace '[\x00-\x1f\x7f]+', ' ').Trim()
    if ($Value.Length -gt 1024) { throw 'The launch options are too long' }
    $f = Get-SteamLocalConfig
    if (-not $f) { throw 'Steam settings not found: start Steam once and sign in' }
    # checked before Steam closes, so a missing game entry closes nothing
    [void](Set-VdfValue (Read-SharedText $f) $script:SteamAppPath 'LaunchOptions' $Value)
    $write = {
        $t = [IO.File]::ReadAllText($f)
        $n = Set-VdfValue $t $script:SteamAppPath 'LaunchOptions' $Value
        if ($n -ne $t) {
            Copy-Item -LiteralPath $f -Destination (Join-Path (Get-CpPaths).state 'localconfig.vdf.bak') -Force
            Write-TextAtomic $f $n
        }
    }
    if (Test-SteamRunning) { if ($Job) { $Job.phase = 'Steam closes for a moment' }; Restart-Steam $write } else { & $write }
    Write-Note "Steam launch options: $(if ($Value) { $Value } else { '(none)' })"
}
# what Steam passes to the game: the options, or what follows %command% in them (Steam runs what is before it)
function Get-SteamGameArgs([string]$Value) { $i = $Value.IndexOf('%command%'); if ($i -ge 0) { $Value.Substring($i + 9).Trim() } else { $Value.Trim() } }
#endregion
#endregion

#region install preview (archive contents: Get-ArchiveFileList in cpmods.psm1)
# Where each file of an archive would be installed (same rule as the install: Get-LayoutPlan), without extracting
function Get-ArchivePlan([string]$Archive, [string]$Sub, [string]$ModName) {
    $all = @(Get-ArchiveFileList $Archive)
    $res = [ordered]@{ archive = [IO.Path]::GetFileName($Archive); count = $all.Count; size = [long](($all | Measure-Object size -Sum).Sum); files = @(); skipped = @(); fomod = $false; variants = @(); error = $null }
    $ents = $all
    if ($Sub) {
        $pre = $Sub.TrimEnd('\') + '\'
        $ents = @($all | Where-Object { $_.path.StartsWith($pre, [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { [pscustomobject]@{ path = $_.path.Substring($pre.Length); size = $_.size } })
    }
    $size = @{}; foreach ($e in $ents) { $size[$e.path] = $e.size }
    $plan = Get-LayoutPlan @($ents | ForEach-Object { $_.path }) $ModName
    if ($plan.fomod) { $res.fomod = $true; $res.error = 'This archive has an installer with options. Pick an option folder in Downloads first.'; return $res }
    if ($plan.variants) { $res.variants = $plan.variants; $res.error = 'This archive holds several versions. Pick one in Downloads first.'; return $res }
    $res.files = @($plan.files | ForEach-Object { [ordered]@{ src = $_.From; path = $_.Rel; size = $size[$_.From] } })
    $res.skipped = @($plan.skipped | Select-Object -First 200)
    if (-not $res.files.Count) { $res.error = 'cpmods does not recognize the layout of this archive.' }
    $res
}

# Archive preview for the Downloads page: planned files plus clashes with what is already installed
function Get-DownloadPreview([string]$Leaf, [string]$Sub, [string]$Name) {
    $a = Resolve-DownloadFile $Leaf
    if (-not $Name) { $Name = [IO.Path]::GetFileNameWithoutExtension($a) }
    $s = Get-State
    $maps = Get-OwnerMaps $s
    $g = (Get-CpPaths).game
    $plan = Get-ArchivePlan $a $Sub $Name
    $plan.files = @(foreach ($f in $plan.files) {
            $f.kind = Get-FileKind $f.path
            $f.exists = Test-Path -LiteralPath (Join-Path $g $f.path)
            $f.owner = if ($maps.file.ContainsKey($f.path)) { $maps.file[$f.path] } else { $null }
            $f
        })
    $plan
}
#endregion

#region mod details
function Get-ModDetail([string]$Name) {
    $s = Get-State
    $g = (Get-CpPaths).game
    $m = $s.mods | Where-Object { $_.name -eq $Name } | Select-Object -First 1
    $on = [bool]$m
    if (-not $m) { $m = $s.disabled | Where-Object { $_.name -eq $Name } | Select-Object -First 1 }
    if (-not $m) { throw "Not in the library: $Name" }
    $others = @{}
    foreach ($o in $s.mods) {
        if ($o.name -eq $m.name) { continue }
        foreach ($f in @($o.files)) { $k = "$f".ToLower(); if (-not $others[$k]) { $others[$k] = [Collections.Generic.List[string]]::new() }; $others[$k].Add($o.name) }
    }
    $list = @($m.files | Where-Object { $_ })
    $planned = $false; $plan = $null; $sizes = @{}
    if (-not $on -and -not $list.Count -and $m.archive -and (Test-Path -LiteralPath $m.archive)) {
        try { $plan = Get-ArchivePlan $m.archive $m.sub $m.name; $list = @($plan.files | ForEach-Object { $_.path }); foreach ($f in $plan.files) { $sizes[$f.path] = $f.size }; $planned = $true } catch { }
    }
    $total = [long]0
    $files = foreach ($f in $list) {
        $fi = [IO.FileInfo]::new((Join-Path $g $f))
        $size = if ($fi.Exists) { $fi.Length } elseif ($sizes.ContainsKey($f)) { [long]$sizes[$f] } else { $null }
        if ($size) { $total += $size }
        $sh = $others["$f".ToLower()]
        [ordered]@{ path = $f; kind = Get-FileKind $f; size = $size; exists = $fi.Exists; shared = @(if ($sh) { $sh }); backup = (@($m.backups) -contains $f) }
    }
    $arch = $null
    if ($m.archive) {
        $ai = [IO.FileInfo]::new("$($m.archive)")
        $arch = [ordered]@{ file = $ai.Name; exists = $ai.Exists; size = $(if ($ai.Exists) { $ai.Length } else { $null }); date = $(if ($ai.Exists) { $ai.LastWriteTime.ToString('s') } else { $null }) }
    }
    [ordered]@{
        name = $m.name; version = $m.version; source = $m.source; modId = $m.modId; fileId = $m.fileId; fileName = $m.fileName
        on = $on; adopted = [bool]$m.adopted; installed = $m.installed; disabledAt = $m.disabledAt; sub = $m.sub; broken = $m.broken
        archive = $arch; files = @($files); planned = $planned; total = $total; backups = @($m.backups); parked = $m.parked; sha256 = $m.sha256
    }
}

# Every enabled mod's file list (Library map view)
function Get-LibraryFiles {
    $s = Get-State
    @(foreach ($m in $s.mods) { [ordered]@{ name = $m.name; modId = $m.modId; files = @($m.files) } })
}
#endregion

#region game sessions (RED4ext log = one file per launch)
function Read-R4Session([IO.FileInfo]$File) {
    $o = [ordered]@{ log = $File.Name; start = $null; end = $null; exitAt = $null; clean = $false; version = $null; product = $null; fileVersion = $null; failed = $false
        plugins = [Collections.Generic.List[object]]::new(); count = $null; problems = [Collections.Generic.List[object]]::new(); scc = $null; sccText = $null
    }
    $cur = $null
    foreach ($l in (Read-SharedLines $File.FullName)) {
        if (-not $l) { continue }
        $m = [regex]::Match($l, '^\[([^\]]*)\]\s*\[([^\]]*)\]\s*\[([^\]]*)\]\s*\[([^\]]*)\]\s*(.*)$')
        if (-not $m.Success) { continue }
        $t = Get-LineTime $l
        if ($t) { if (-not $o.start) { $o.start = $t }; $o.end = $t }
        $lvl = $m.Groups[2].Value.Trim().ToLower(); $msg = $m.Groups[5].Value
        if ($msg -match '^RED4ext \(v([\w.\-]+)\) is initializing') { $o.version = $Matches[1] }
        elseif ($msg -match '^Product version: (.+)$') { $o.product = $Matches[1].Trim() }
        elseif ($msg -match '^File version: (.+)$') { $o.fileVersion = $Matches[1].Trim() }
        elseif ($msg -match "^Loading plugin from '(.+)'") { $cur = $Matches[1] }
        elseif ($msg -match '^(.+) \(version: (.*?), author\(s\): (.*)\) has been loaded') { $o.plugins.Add([ordered]@{ name = $Matches[1]; version = $Matches[2]; author = $Matches[3]; path = $cur }) }
        elseif ($msg -match '^(\d+) plugin\(s\) loaded') { $o.count = [int]$Matches[1] }
        elseif ($msg -match '^scc invoked successfully') { $o.scc = 'ok' }
        elseif ($msg -match '(?i)\bscc\b' -and $lvl -match 'err|warn|crit') { $o.scc = 'failed'; $o.sccText = $msg }
        elseif ($msg -match 'did not initialize properly') { $o.failed = $true }
        elseif ($msg -match 'is shutting down') { $o.exitAt = $t }
        elseif ($msg -match 'has been shut down') { $o.clean = $true }
        if ($lvl -match '^(warn|warning|error|err|critical|crit)$') {
            $pp = if ($msg -match "'([^']+\.dll)'") { $Matches[1] } else { $cur }
            $o.problems.Add([ordered]@{ level = $(if ($lvl -like 'warn*') { 'warn' } else { 'error' }); text = $msg; path = $pp })
        }
    }
    $o
}

function Get-R4Sessions {
    $dir = Join-Path (Get-CpPaths).game 'red4ext\logs'
    if (-not (Test-Path -LiteralPath $dir)) { return @() }
    foreach ($f in @(Get-ChildItem -LiteralPath $dir -Filter 'red4ext-*.log' -File | Sort-Object Name)) {
        $x = try { Read-R4Session $f } catch { $null }
        if ($x -and $x.start) { $x }
    }
}

function Get-CrashFolders {
    $dir = Join-Path $env:LOCALAPPDATA 'REDEngine\ReportQueue'
    if (-not (Test-Path -LiteralPath $dir)) { return @() }
    foreach ($d in @(Get-ChildItem -LiteralPath $dir -Directory | Where-Object Name -Match '^Cyberpunk2077-(\d{8})-(\d{6})' | Sort-Object Name -Descending)) {
        $null = $d.Name -match '^Cyberpunk2077-(\d{8})-(\d{6})'
        [pscustomobject]@{ id = $d.Name; dir = $d.FullName; time = [datetime]::ParseExact($Matches[1] + $Matches[2], 'yyyyMMddHHmmss', [Globalization.CultureInfo]::InvariantCulture) }
    }
}

# clean / crash / running / ended (log stops without a crash report: killed, or crashed before reporting)
function Get-SessionResult($Ses, $Crashes, $NextStart, [bool]$IsLast, [bool]$Running) {
    $limit = if ($NextStart) { $NextStart } else { $Ses.end.AddMinutes(5) }
    $cr = @($Crashes | Where-Object { $_.time -ge $Ses.start.AddSeconds(-5) -and $_.time -le $limit } | Sort-Object time)[0]
    $res = if ($Ses.clean) { 'clean' } elseif ($cr) { 'crash' } elseif ($IsLast -and $Running) { 'running' } else { 'ended' }
    $endAt = switch ($res) { 'clean' { if ($Ses.exitAt) { $Ses.exitAt } else { $Ses.end } } 'crash' { $cr.time } 'running' { Get-Date } default { $Ses.end } }
    $secs = [int]([Math]::Max(0, ($endAt - $Ses.start).TotalSeconds))
    # quit by itself while starting (the main menu takes longer): not a setup that works
    $early = $res -eq 'clean' -and $secs -lt 60
    if ($early) { $res = 'ended' }
    [ordered]@{ result = $res; crash = $(if ($cr) { $cr.id } else { $null }); endAt = $endAt; seconds = $secs; early = $early }
}

# Cheap summary for the state poll: last launch start / result
function Get-LaunchBrief {
    $g = (Get-CpPaths).game
    $f = Get-ChildItem -LiteralPath (Join-Path $g 'red4ext\logs') -Filter 'red4ext-*.log' -File -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -Last 1
    $crashes = @(Get-CrashFolders)
    $running = [bool](Get-Process -Name Cyberpunk2077 -ErrorAction SilentlyContinue)
    $o = [ordered]@{ log = $null; start = $null; end = $null; result = $null; seconds = $null; crash = $null; lastCrash = $(if ($crashes.Count) { $crashes[0].id } else { $null }); lastCrashAt = $(if ($crashes.Count) { ConvertTo-Iso $crashes[0].time } else { $null }); running = $running }
    if (-not $f) { return $o }
    $ses = Read-R4Session $f
    if (-not $ses.start) { return $o }
    $r = Get-SessionResult $ses $crashes $null $true $running
    $o.log = $f.Name; $o.start = ConvertTo-Iso $ses.start; $o.result = $r.result; $o.crash = $r.crash
    # while the game runs these change every second: left empty so polls see nothing new (no rebuild, no redraw)
    if ($r.result -ne 'running') { $o.end = ConvertTo-Iso $r.endAt; $o.seconds = $r.seconds }
    $o
}
#endregion

#region crash reports
# Exception, faulting module and modules found on the crashed thread's stack (scan residue: hints only)
function Read-MiniDump([string]$Path) {
    # mapped, not loaded: only the few pages read below come from the disk (a dump is ~45 MB)
    $fs = [IO.File]::Open($Path, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]'ReadWrite, Delete')
    try {
        if ($fs.Length -lt 64) { return $null }
        $mm = [IO.MemoryMappedFiles.MemoryMappedFile]::CreateFromFile($fs, [NullString]::Value, 0, [IO.MemoryMappedFiles.MemoryMappedFileAccess]::Read, [IO.HandleInheritability]::None, $true)
        $b = $mm.CreateViewAccessor(0, 0, [IO.MemoryMappedFiles.MemoryMappedFileAccess]::Read)
        try { Read-MiniDumpView $b $fs.Length } finally { $b.Dispose(); $mm.Dispose() }
    }
    finally { $fs.Dispose() }
}
function Read-MiniDumpView($b, [long]$Size) {
    # 'MDMP'
    if ($b.ReadUInt32(0) -ne 0x504D444D) { return $null }
    $n = $b.ReadUInt32(8); $dr = [int]$b.ReadUInt32(12)
    $st = @{}
    for ($i = 0; $i -lt $n; $i++) {
        $o = $dr + $i * 12
        $t = [int]$b.ReadUInt32($o)
        if ($t -and -not $st.ContainsKey($t)) { $st[$t] = @([int]$b.ReadUInt32($o + 4), [int]$b.ReadUInt32($o + 8)) }
    }
    if (-not $st.ContainsKey(4) -or -not $st.ContainsKey(6)) { return $null }
    $mods = [Collections.Generic.List[object]]::new()
    $r = $st[4][1]; $mn = $b.ReadUInt32($r)
    $lo = [uint64]::MaxValue; $hi = [uint64]0
    for ($i = 0; $i -lt $mn; $i++) {
        $o = $r + 4 + $i * 108
        $base = $b.ReadUInt64($o)
        $end = $base + [uint64]$b.ReadUInt32($o + 8)
        $nr = [int]$b.ReadUInt32($o + 20)
        $len = [int]$b.ReadUInt32($nr)
        # a damaged or half-written dump: no buffer bigger than the file
        if ([long]$nr + 4 + $len -gt $Size) { return $null }
        $nb = [byte[]]::new($len); [void]$b.ReadArray([long]$nr + 4, $nb, 0, $len)
        $mods.Add([pscustomobject]@{ base = $base; end = $end; path = [Text.Encoding]::Unicode.GetString($nb) })
        if ($base -lt $lo) { $lo = $base }; if ($end -gt $hi) { $hi = $end }
    }
    $find = { param([uint64]$a) foreach ($x in $mods) { if ($a -ge $x.base -and $a -lt $x.end) { return $x } }; $null }
    $e = $st[6][1]
    $tid = $b.ReadUInt32($e)
    $code = $b.ReadUInt32($e + 8)
    $addr = $b.ReadUInt64($e + 24)
    $np = $b.ReadUInt32($e + 32)
    $p0 = if ($np -ge 1) { $b.ReadUInt64($e + 40) } else { $null }
    $p1 = if ($np -ge 2) { $b.ReadUInt64($e + 48) } else { $null }
    $ctx = [int]$b.ReadUInt32($e + 164)
    $rsp = $b.ReadUInt64($ctx + 0x98)
    $fm = & $find $addr
    $res = [ordered]@{
        code = ('0x{0:X8}' -f $code); address = ('0x{0:X}' -f $addr)
        module = $(if ($fm) { [IO.Path]::GetFileName($fm.path) } else { $null }); modulePath = $(if ($fm) { $fm.path } else { $null })
        offset = $(if ($fm) { '0x{0:X}' -f ($addr - $fm.base) } else { $null })
        access = $(if ($code -eq [uint32]3221225477 -and $null -ne $p0) { @{ 0 = 'read'; 1 = 'write'; 8 = 'execute' }[[int]$p0] } else { $null })
        target = $(if ($null -ne $p1) { '0x{0:X}' -f $p1 } else { $null })
        stack = @(); modules = @()
    }
    # every loaded module (REDEngine dumps often store bare file names, so owners are matched by name later)
    $res.modules = @($mods | ForEach-Object { $_.path })
    # stack of the crashed thread: thread list, then memory lists
    $sStart = [uint64]0; $sSize = [uint64]0; $sRva = [uint64]0
    if ($st.ContainsKey(3)) {
        $t = $st[3][1]; $tn = $b.ReadUInt32($t)
        for ($i = 0; $i -lt $tn; $i++) {
            $o = $t + 4 + $i * 48
            if ($b.ReadUInt32($o) -eq $tid) { $sStart = $b.ReadUInt64($o + 24); $sSize = $b.ReadUInt32($o + 32); $sRva = $b.ReadUInt32($o + 36); break }
        }
    }
    if (-not $sRva -and $st.ContainsKey(5)) {
        $ml = $st[5][1]; $cnt = $b.ReadUInt32($ml)
        for ($j = 0; $j -lt $cnt; $j++) {
            $d = $ml + 4 + $j * 16
            $ms = $b.ReadUInt64($d); $mz = [uint64]$b.ReadUInt32($d + 8)
            if ($rsp -ge $ms -and $rsp -lt $ms + $mz) { $sStart = $ms; $sSize = $mz; $sRva = $b.ReadUInt32($d + 12); break }
        }
    }
    if (-not $sRva -and $st.ContainsKey(9)) {
        $ml = $st[9][1]; $cnt = $b.ReadUInt64($ml); $cur = $b.ReadUInt64($ml + 8)
        for ($j = 0; $j -lt $cnt; $j++) {
            $d = $ml + 16 + $j * 16
            $ms = $b.ReadUInt64($d); $mz = $b.ReadUInt64($d + 8)
            if ($rsp -ge $ms -and $rsp -lt $ms + $mz) { $sStart = $ms; $sSize = $mz; $sRva = $cur; break }
            $cur += $mz
        }
    }
    if ($sRva -and $rsp -ge $sStart) {
        $off = [long]($rsp - $sStart)
        $stop = [long][Math]::Min([double]$sSize, [double]($off + 0x3000)) - 8
        $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
        $frames = [Collections.Generic.List[object]]::new()
        for ($q = $off; $q -le $stop -and ([long]$sRva + $q + 8) -le $Size; $q += 8) {
            $v = $b.ReadUInt64([long]$sRva + $q)
            if ($v -lt $lo -or $v -ge $hi) { continue }
            $x = & $find $v
            if (-not $x) { continue }
            $leaf = [IO.Path]::GetFileName($x.path)
            if ($seen.Add($leaf)) { $frames.Add([ordered]@{ module = $leaf; path = $x.path; offset = ('0x{0:X}' -f ($v - $x.base)) }) }
            if ($frames.Count -ge 24) { break }
        }
        $res.stack = @($frames)
    }
    $res
}

function Read-CrashText([string]$Dir) {
    $o = [ordered]@{ reason = $null; expression = $null; message = $null; uptime = $null; stage = $null; world = $null; gpu = $null; driver = $null; oom = $null; patch = $null; vramUsed = $null; vramTotal = $null }
    $stp = Join-Path $Dir 'stacktrace.txt'
    if (Test-Path -LiteralPath $stp) {
        foreach ($l in (Read-SharedLines $stp)) {
            if ($l -match '^Error reason: (.+)$') { $o.reason = $Matches[1].Trim() }
            elseif ($l -match '^Expression: (.+)$') { $o.expression = $Matches[1].Trim() }
            elseif ($l -match '^Message: (.+)$') { $o.message = $Matches[1].Trim() }
        }
    }
    $att = Get-FirstEntry (Join-Path $Dir 'attch') '*.txt' -File
    if ($att) {
        foreach ($l in (Read-SharedLines $att)) {
            if ($l -notmatch '^"([^"@]+)(?:@[^"]*)?":"?(.*?)"?\s*$') { continue }
            $k = $Matches[1]; $v = $Matches[2]
            switch ($k) {
                'uptimeSeconds' { $o.uptime = [int]$v }
                'Game/LoadingStage' { $o.stage = $v }
                'Game/SessionDesc/WorldName' { $o.world = $v }
                'Gpu/Device/Name' { $o.gpu = $v }
                'Gpu/Device/DriverVersion' { $o.driver = $v }
                'Engine/OOM' { $o.oom = $v }
                'Gpu/Device/UsedMemoryMB' { $o.vramUsed = [int]$v }
                'Gpu/Device/TotalMemoryMB' { $o.vramTotal = [int]$v }
                'Game/Patch' { $o.patch = $v }
            }
        }
    }
    $o
}

# what the graphics driver logged around a GPU crash (Windows System log), one line per distinct message
function Get-GpuEvents([datetime]$At) {
    $ev = try { @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; StartTime = $At.AddSeconds(-90); EndTime = $At.AddSeconds(30) } -ErrorAction Stop) } catch { @() }
    $out = [ordered]@{}
    foreach ($e in $ev) {
        if ($e.ProviderName -notmatch '^(nvlddmkm|amdkmdag|amdkmdap|igfx\w*|Display)$') { continue }
        if ($e.ProviderName -eq 'Display' -and $e.Id -ne 4101) { continue }
        # NVIDIA's text is in the event data (its message file often does not resolve)
        $txt = if ($e.ProviderName -eq 'Display') { ("$($e.Message)" -replace '\s+', ' ').Trim() } else { "$(@($e.Properties)[1].Value)".Trim() }
        if (-not $txt) { $txt = ("$($e.Message)" -replace '\s+', ' ').Trim() }
        $k = "$($e.ProviderName) $($e.Id) $($txt -replace '0x[0-9a-fA-F]+', '#')"
        if ($out.Contains($k)) { $out[$k]['n']++ } elseif ($out.Count -lt 6) { $out[$k] = [ordered]@{ source = $e.ProviderName; id = $e.Id; text = $txt; n = 1 } }
    }
    @($out.Values)
}

#region Advanced Crash Reporter (a mod): its reports name a likely culprit and what to try
function Get-AcrReports {
    $d = Join-Path (Get-CpPaths).game 'bin\x64\plugins\AdvancedCrashReporter\reports'
    if (-not (Test-Path -LiteralPath $d)) { return @() }
    foreach ($f in @(Get-ChildItem -LiteralPath $d -Filter *.txt -File -ErrorAction SilentlyContinue)) {
        if ($f.Name -notmatch '^(\d{8}-\d{6})-(crash|hang)-tid\d+-\d+\.txt$') { continue }
        [pscustomobject]@{ name = $f.Name; path = $f.FullName; kind = $Matches[2]; time = [datetime]::ParseExact($Matches[1], 'yyyyMMdd-HHmmss', [Globalization.CultureInfo]::InvariantCulture) }
    }
}

# header (summary, verdict), "what happened" with its steps, and the mod files it names; parsed once per file version
$script:AcrCache = @{}
function Read-AcrReport([string]$Path) {
    $t = [IO.File]::GetLastWriteTimeUtc($Path).Ticks
    $c = $script:AcrCache[$Path]
    # a copy: callers replace fields of their own (never edit the arrays inside)
    if ($c -and $c.t -eq $t) { $o = [ordered]@{}; foreach ($k in $c.v.Keys) { $o[$k] = $c.v[$k] }; return $o }
    $o = [ordered]@{ file = [IO.Path]::GetFileName($Path); title = $null; summary = $null; verdict = $null; technical = $null; uptime = $null; what = @(); steps = @(); running = @(); hooks = @(); suspect = $null }
    $sec = ''; $sub = ''; $inSteps = $false
    $para = [Collections.Generic.List[string]]::new(); $what = [Collections.Generic.List[string]]::new(); $steps = [Collections.Generic.List[string]]::new()
    $run = [Collections.Generic.List[string]]::new(); $hook = [Collections.Generic.List[string]]::new()
    $n = 0
    foreach ($l in (Read-SharedLines $Path)) {
        if (++$n -gt 400 -or $sec -eq 'MOD LOG ERRORS JUST BEFORE THE CRASH') { break }
        if ($l -match '^# ADVANCED CRASH REPORTER - (.+)$') { $o.title = $Matches[1].Trim(); continue }
        if ($l -match '^# (.+?)(?: \(\d+\))?\s*$') { if ($para.Count) { $what.Add($para -join ' '); $para.Clear() }; $sec = $Matches[1].Trim(); $sub = ''; continue }
        if ($l -match '^=+\s*$') { continue }
        if (-not $sec) {
            if ($l -match '^(Summary|Verdict|Technical)\s*:\s*(.+)$') { $o[$Matches[1].ToLower()] = $Matches[2].Trim() }
            elseif ($l -match '^Process uptime\s*:\s*(?:(\d+)h\s*)?(?:(\d+)m\s*)?([\d.]+)s') { $o.uptime = [int](3600 * [int]"0$($Matches[1])" + 60 * [int]"0$($Matches[2])" + [double]$Matches[3]) }
            continue
        }
        if ($sec -eq 'WHAT HAPPENED') {
            if ($l -match '^-- Technical') { $sec = 'technical'; continue }
            if ($l -match '^What to try:') { if ($para.Count) { $what.Add($para -join ' '); $para.Clear() }; $inSteps = $true; continue }
            if ($inSteps) {
                if ($l -match '^\s+\d+\.\s+(.+)$') { $steps.Add($Matches[1].Trim()) }
                elseif ($l -match '^\s{3,}(\S.*)$' -and $steps.Count) { $steps[$steps.Count - 1] += ' ' + $Matches[1].Trim() }
                continue
            }
            if ($l.Trim()) { $para.Add($l.Trim()) } elseif ($para.Count) { $what.Add($para -join ' '); $para.Clear() }
            continue
        }
        if ($sec -eq 'MOD INVOLVEMENT') {
            if ($l -match '^Mod code RUNNING') { $sub = 'run' }
            elseif ($l -match '^Mod hooks on the call path') { $sub = 'hook' }
            elseif ($l -match '^\S') { $sub = '' }
            elseif ($sub -and $l -match '^\s{2}([^\s\[]+\.(?:dll|asi))\s') { if ($sub -eq 'run') { $run.Add($Matches[1]) } else { $hook.Add($Matches[1]) } }
        }
    }
    if ($para.Count) { $what.Add($para -join ' ') }
    $o.what = @($what | Where-Object { $_ -ne $o.verdict -and $_ -notmatch '^(Strong|Likely|Possible) culprit:|^Unknown culprit$' })
    $o.steps = @($steps)
    $o.running = @($run | Sort-Object -Unique); $o.hooks = @($hook | Sort-Object -Unique)
    if ("$($o.technical)" -match 'prime suspect: ([^\s(]+\.(?:dll|asi))') { $o.suspect = $Matches[1] }
    $script:AcrCache[$Path] = @{ t = $t; v = $o }
    $n = [ordered]@{}; foreach ($k in $o.Keys) { $n[$k] = $o[$k] }
    $n
}
#endregion

# what kind of crash it was: the game's message, the module it died in, Advanced Crash Reporter's verdict
$script:OverlayRx = '(?i)^(RTSSHooks64|GameOverlayRenderer64|DiscordHook64|graphics-hook64|nvspcap64|ReShade64|SpecialK64|EOSOVH-Win64-Shipping|overlay64|igo64)\.dll$'
$script:DriverRx = '(?i)^(nvwgf2umx\w*|nvoglv64|nvgpucomp64|nvapi64|nvngx\w*|nvcuda64|amdxc64|amdxx64|atidxx64|amdvlk64|igd\w*64|igc64|igdumdim64|intelgfx\w*)\.dll$'
function Get-CrashKind($C, $Acr, [bool]$ModRunning) {
    $msg = "$($C.message)"; $mod = "$($C.module)"
    if ($Acr -and $Acr.kindFile -eq 'hang') { return 'hang' }
    if ($msg -match '(?i)Gpu Crash because of Page Fault' -or "$($Acr.title)" -match '(?i)GPU CRASH.*page fault') { return 'gpufault' }
    if ($msg -match '(?i)Gpu Crash' -or "$($Acr.title)" -match '(?i)GPU CRASH') { return 'gpu' }
    if ($C.oom -eq 'true' -or $msg -match '(?i)out of memory') { return 'oom' }
    if ("$($Acr.verdict)" -match '(?i)limit on graphics objects') { return 'limit' }
    if ($C.moduleMod -or $ModRunning) { return 'mod' }
    if ($mod -match $script:OverlayRx) { return 'overlay' }
    # ReShade and other injectors sit in the game folder as dxgi.dll / d3d12.dll
    if ($mod -match '(?i)^(dxgi|d3d12|d3d11|dinput8)\.dll$' -and (Get-RelGamePath $C.modulePath)) { return 'overlay' }
    if ($mod -match $script:DriverRx) { return 'driver' }
    if ($mod -match '(?i)^Cyberpunk2077\.exe$' -or "$($Acr.technical)" -match '\[GAME-EXE\]') { return 'game' }
    if ($mod -match '(?i)^(ntdll|kernelbase|kernel32|ucrtbase|msvcp\w+|vcruntime\w+|combase|user32|win32u|gdi32\w*|d3d12|d3d12core|dxgi|d3d11)\.dll$') { return 'windows' }
    'unknown'
}

# Parsed crash reports, cached in state\crashes.json (a dump is read once), joined with Advanced Crash Reporter's report
# of the same second; freezes and crashes only that mod recorded are listed too (the game keeps few crash folders)
$script:CrashLists = @{}
function Get-CrashList([int]$Max = 12, $Maps) {
    $all = @(Get-CrashFolders)
    $acrAll = @(Get-AcrReports | Sort-Object time -Descending)
    # same crash folders, reports, mods and day: the same list (the launch report is rebuilt every few seconds while a launch loads)
    $key = '{0}|{1}|{2}|{3}' -f ($all.id -join ','), (@(foreach ($r in $acrAll) { "$($r.name):$([IO.File]::GetLastWriteTimeUtc($r.path).Ticks)" }) -join ','), [IO.File]::GetLastWriteTimeUtc((Join-Path (Get-CpPaths).state 'mods.json')).Ticks, (Get-Date).ToString('yyyyMMdd')
    $hit = $script:CrashLists[$Max]
    if ($hit -and $hit.k -eq $key) { return $hit.v }
    $folders = @($all | Select-Object -First $Max)
    $cf = Join-Path (Get-CpPaths).state 'crashes.json'
    $cache = @{}
    if (Test-Path -LiteralPath $cf) { try { $cache = Read-JsonFile $cf } catch { $cache = @{} } }
    if ($cache -isnot [Collections.IDictionary]) { $cache = @{} }
    $dirty = $false; $partial = $false
    foreach ($f in $folders) {
        if ($cache.Contains($f.id) -and $cache[$f.id].v -eq 4) { continue }
        $info = [ordered]@{ v = 4; id = $f.id; time = ConvertTo-Iso $f.time }
        # the game writes the dump, then the texts, ~1.3 s after the folder: a young folder without report.txt is read again
        if (-not [IO.File]::Exists((Join-Path $f.dir 'report.txt')) -and ((Get-Date) - $f.time).TotalMinutes -lt 2) { $info.v = 0; $partial = $true }
        $txt = try { Read-CrashText $f.dir } catch { $null }
        if ($txt) { foreach ($k in $txt.Keys) { $info[$k] = $txt[$k] } }
        $dmp = Get-FirstEntry $f.dir '*.dmp' -File
        if ($dmp) { $d = try { Read-MiniDump $dmp } catch { $null }; if ($d) { $info.dump = $d } }
        if ("$($info.message)" -match '(?i)Gpu Crash') { $info.events = @(Get-GpuEvents $f.time) }
        $cache[$f.id] = $info
        $dirty = $true
    }
    $ids = @{}; foreach ($f in $all) { $ids[$f.id] = $true }
    foreach ($k in @($cache.Keys)) { if (-not $ids.ContainsKey($k)) { $cache.Remove($k); $dirty = $true } }
    if ($dirty) { try { Write-JsonFile $cf $cache } catch { } }
    $s = Get-State
    $maps = if ($Maps) { $Maps } else { Get-OwnerMaps $s }
    # module -> owning mod: by game-relative path when the dump has full paths, else by file name of a mod's .dll / .asi
    # (each dump lists ~300 modules, mostly the same ones: a path is looked up once)
    $memo = [Collections.Generic.Dictionary[string, object]]::new([StringComparer]::OrdinalIgnoreCase)
    $own = {
        param($p)
        $k = "$p"
        if ($memo.ContainsKey($k)) { return $memo[$k] }
        $rel = Get-RelGamePath $k
        $leaf = [IO.Path]::GetFileName($k)
        $r = if ($rel) { if ($maps.file.ContainsKey($rel)) { $maps.file[$rel] } } elseif ($leaf -match '(?i)\.(dll|asi)$' -and $maps.leaf.ContainsKey($leaf)) { $maps.leaf[$leaf] }
        $memo[$k] = $r
        $r
    }
    $used = @{}
    $fwNames = @{}; foreach ($f in @(Get-Frameworks)) { $fwNames["$($f.name)"] = $true }
    $acrRead = {
        param($r)
        $p = try { Read-AcrReport $r.path } catch { $null }
        if (-not $p) { return $null }
        $p.kindFile = $r.kind
        $p.log = Get-RelGamePath $r.path
        $p.running = @(foreach ($x in $p.running) { [ordered]@{ file = $x; mod = (& $own $x) } })
        $p.hooks = @(foreach ($x in $p.hooks) { [ordered]@{ file = $x; mod = (& $own $x) } })
        # "Likely culprit: ReWIRE" names a mod by its own name, or the prime suspect's file
        $p.culprit = if ("$($p.verdict)" -match '(?i)culprit:\s*(.+)$') { $Matches[1].Trim() } else { $null }
        $cm = if ($p.suspect) { & $own $p.suspect } else { $null }
        if (-not $cm -and $p.culprit) { $cm = @($s.mods | Where-Object { $_.name -eq $p.culprit -or $_.name -like "$([WildcardPattern]::Escape($p.culprit)) *" } | ForEach-Object name)[0] }
        $p.culpritMod = $cm
        $p
    }
    $entry = {
        param($c, $acr, $id, $time)
        $d = $c.dump
        $sus = [ordered]@{}
        $add = { param($m, $why, $str) if ($m -and -not $sus.Contains($m)) { $fw = $fwNames.ContainsKey($m); $sus[$m] = [ordered]@{ mod = $m; why = $(if ($fw) { "$why; it is a framework other mods run through, so this alone does not make it the cause" } else { $why }); strong = ($str -and -not $fw) } } }
        $mm = if ($d -and $d.modulePath) { & $own $d.modulePath } else { $null }
        & $add $mm "the crash happened inside its file $($d.module)" $true
        if ($acr) {
            & $add $acr.culpritMod "Advanced Crash Reporter names it: $($acr.verdict)" $true
            foreach ($x in $acr.running) { & $add $x.mod "its code ($($x.file)) was running when it happened" $true }
            foreach ($x in $acr.hooks) { & $add $x.mod "it hooks a game function on the crashed call path ($($x.file)); only a suspect if it passed on something bad" $false }
        }
        $stack = @(if ($d) { foreach ($x in @($d.stack)) { [ordered]@{ module = $x.module; offset = $x.offset; mod = (& $own $x.path); game = [bool](Get-RelGamePath $x.path) } } })
        foreach ($x in $stack) { & $add $x.mod "its file $($x.module) was on the crashed thread's stack (a hint, not proof)" $false }
        $up = if ($null -ne $c.uptime) { $c.uptime } elseif ($acr) { $acr.uptime } else { $null }
        $kind = Get-CrashKind ([ordered]@{ message = $c.message; module = $(if ($d) { $d.module }); modulePath = $(if ($d) { $d.modulePath }); oom = $c.oom; moduleMod = $mm }) $acr ([bool]($acr -and @($acr.running | Where-Object { $_.mod }).Count))
        # the loading stage says whether the world had finished loading (IsLoadingSavedSession is true for any session started from a save)
        $when = if ("$($c.world)" -match 'main_menu') { 'at the main menu' } elseif ($c.stage -and "$($c.stage)" -ne 'Finished') { 'while loading' } elseif ($null -ne $up -and $up -lt 90) { 'during startup' } else { 'during play' }
        [ordered]@{
            id = $id; time = $time; kind = $kind; when = $when; uptime = $up; source = $(if ($c.Count) { 'game' } else { 'acr' })
            reason = $c.reason; expression = $c.expression; message = $c.message; stage = $c.stage; world = $c.world
            gpu = $c.gpu; driver = $c.driver; oom = $c.oom; patch = $c.patch; vramUsed = $c.vramUsed; vramTotal = $c.vramTotal; events = @(if ($c.events) { $c.events })
            signature = $(if ($d -and $d.module) { "$($d.module)+$($d.offset)" } else { $null })
            module = $(if ($d) { $d.module }); modulePath = $(if ($d) { $d.modulePath }); offset = $(if ($d) { $d.offset }); access = $(if ($d) { $d.access }); target = $(if ($d) { $d.target })
            moduleMod = $mm; stack = $stack
            plugins = @(if ($d) { foreach ($p in @($d.modules)) { $o = if ($memo.ContainsKey("$p")) { $memo["$p"] } else { & $own $p }; if ($o) { [ordered]@{ file = [IO.Path]::GetFileName($p); mod = $o } } } })
            acr = $acr; suspects = @($sus.Values); same = 0; sameKind = 0
        }
    }
    $list = [Collections.Generic.List[object]]::new()
    foreach ($f in $folders) {
        $ar = $acrAll | Where-Object { $_.kind -eq 'crash' -and [Math]::Abs(($_.time - $f.time).TotalSeconds) -le 5 } | Select-Object -First 1
        $acr = if ($ar) { $used[$ar.name] = $true; & $acrRead $ar } else { $null }
        $list.Add((& $entry $cache[$f.id] $acr $f.id (ConvertTo-Iso $f.time)))
    }
    $since = (Get-Date).AddDays(-60)
    foreach ($ar in $acrAll) {
        if ($list.Count -ge $Max + 8) { break }
        if ($used[$ar.name] -or $ar.time -lt $since) { continue }
        $acr = & $acrRead $ar
        if ($acr) { $list.Add((& $entry @{} $acr ('acr-' + [IO.Path]::GetFileNameWithoutExtension($ar.name)) (ConvertTo-Iso $ar.time))) }
    }
    $list = @($list | Sort-Object { $_.time } -Descending)
    foreach ($c in $list) {
        if ($c.signature) { $c.same = @($list | Where-Object { $_.signature -eq $c.signature }).Count - 1 }
        $c.sameKind = @($list | Where-Object { $_.kind -eq $c.kind }).Count - 1
    }
    if (-not $partial) { $script:CrashLists[$Max] = @{ k = $key; v = $list } }
    $list
}
#endregion

#region launch report
function Get-ProblemLines([string]$Path, [int]$Max = 25) {
    $out = [Collections.Generic.List[object]]::new()
    $seen = [Collections.Generic.HashSet[string]]::new()
    foreach ($l in (Read-SharedLines $Path)) {
        if ($l -notmatch '(?i)\[\s*(warn|warning|error|err|critical|crit|fatal)\s*\]') { continue }
        $lvl = if ($Matches[1] -like 'warn*') { 'warn' } else { 'error' }
        $msg = ($l -replace '^(\s*\[[^\]]*\])+\s*', '').Trim()
        if (-not $msg -or -not $seen.Add($msg)) { continue }
        $out.Add([ordered]@{ level = $lvl; text = $msg })
        if ($out.Count -ge $Max) { break }
    }
    , $out
}

function Read-RedscriptLog([datetime]$Start, [datetime]$End) {
    $p = Join-Path (Get-CpPaths).game 'r6\logs\redscript_rCURRENT.log'
    if (-not (Test-Path -LiteralPath $p)) { return $null }
    $lines = Read-SharedLines $p
    $first = $null
    foreach ($l in $lines) { if ($l -match '^\[\w+ - \w+, (\d+ \w+ \d{4} \d{2}:\d{2}:\d{2})') { $first = [datetime]::ParseExact($Matches[1], 'd MMM yyyy HH:mm:ss', [Globalization.CultureInfo]::InvariantCulture); break } }
    $o = [ordered]@{ thisLaunch = $false; at = (ConvertTo-Iso $first); status = 'unknown'; files = @(); errors = @(); warnings = @() }
    if (-not $first -or $first -lt $Start.AddMinutes(-2) -or $first -gt $End.AddMinutes(2)) { return $o }
    $o.thisLaunch = $true
    $files = [Collections.Generic.List[string]]::new()
    $errs = [Collections.Generic.List[object]]::new(); $warns = [Collections.Generic.List[object]]::new()
    $inList = $false; $blk = $null
    foreach ($l in $lines) {
        if ($l -match '^\[(INFO|WARN|WARNING|ERROR|DEBUG) - [^\]]*\]\s*(.*)$') {
            $lv = $Matches[1]; $msg = $Matches[2]
            $inList = $msg -match '^Compiling files in'
            $blk = $null
            if ($lv -eq 'ERROR') { $blk = [ordered]@{ level = 'error'; text = $msg; more = [Collections.Generic.List[string]]::new() }; $errs.Add($blk) }
            elseif ($lv -like 'WARN*') { $blk = [ordered]@{ level = 'warn'; text = $msg; more = [Collections.Generic.List[string]]::new() }; $warns.Add($blk) }
            if ($msg -match '^Compilation complete') { $o.status = 'ok' }
            elseif ($msg -match '(?i)compilation failed|failed to compile') { $o.status = 'failed' }
            continue
        }
        if ($inList -and $l.Trim()) { $files.Add('r6\scripts\' + $l.Trim()); continue }
        if ($blk -and $l.Trim() -and $blk.more.Count -lt 8) { $blk.more.Add($l.TrimEnd()) }
    }
    if ($o.status -eq 'unknown' -and $errs.Count) { $o.status = 'failed' }
    $o.files = @($files)
    $fix = { param($b) $all = (@($b.text) + @($b.more)) -join "`n"
        $f = $null
        if ($all -match '(?i)([a-z]:\\[^\r\n:]+?\.reds)') { $f = Get-RelGamePath $Matches[1] }
        elseif ($all -match '(?i)(r6\\scripts\\[^\r\n:]+?\.reds)') { $f = $Matches[1] }
        [ordered]@{ level = $b.level; text = $b.text; more = @($b.more); file = $f } }
    $o.errors = @($errs | ForEach-Object { & $fix $_ })
    $o.warnings = @($warns | Select-Object -First 30 | ForEach-Object { & $fix $_ })
    $o
}

function Read-CetSession([datetime]$Start, [datetime]$End) {
    $dir = Join-Path (Get-CpPaths).game 'bin\x64\plugins\cyber_engine_tweaks'
    $main = Join-Path $dir 'cyber_engine_tweaks.log'
    if (-not (Test-Path -LiteralPath $main)) { return $null }
    $o = [ordered]@{ version = $null; ran = $false; done = $false; loaded = @(); errors = @(); unsupported = $null }
    $lines = Read-SharedLines $main
    for ($i = $lines.Count - 1; $i -ge 0; $i--) {
        if ($lines[$i] -match 'CET version (v[\w.\-]+)') {
            $t = Get-LineTime $lines[$i]
            if ($t -and $t -ge $Start.AddSeconds(-20) -and $t -le $End.AddMinutes(1)) {
                $o.version = $Matches[1]; $o.ran = $true
                # a CET release built for another game version stops right after its start lines
                foreach ($l in $lines[($i + 1)..([Math]::Min($i + 15, $lines.Count - 1))]) { if ($l -match 'Unsupported game version! Only (.+?) is supported') { $o.unsupported = $Matches[1]; break } }
            }
            break
        }
    }
    $sl = Join-Path $dir 'scripting.log'
    $loaded = [Collections.Generic.List[string]]::new()
    $errs = [Collections.Generic.List[object]]::new()
    $rx = '(?i)\berror\b|attempt to (index|call|compare|perform|concatenate)|stack traceback|\bfailed\b|exception|unable to|could not'
    if (Test-Path -LiteralPath $sl) {
        $sLines = Read-SharedLines $sl
        $from = $sLines.Count
        # a session that ended mid-write leaves its last line unfinished, so the next launch's first line is glued onto it: use the last time stamp in a line
        for ($i = $sLines.Count - 1; $i -ge 0; $i--) {
            $all = [regex]::Matches($sLines[$i], '\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})')
            if ($all.Count) { $t = [datetime]::ParseExact($all[$all.Count - 1].Groups[1].Value, 'yyyy-MM-dd HH:mm:ss', [Globalization.CultureInfo]::InvariantCulture); if ($t -lt $Start.AddSeconds(-5)) { break } }
            $from = $i
        }
        $seen = [Collections.Generic.HashSet[string]]::new()
        for ($i = $from; $i -lt $sLines.Count; $i++) {
            $l = $sLines[$i]
            $t = Get-LineTime $l
            if ($t -and $t -gt $End.AddMinutes(1)) { break }
            if ($l -match 'LuaVM: initialization finished') { $o.done = $true; continue }
            if ($l -match "Mod (.+?) loaded! \('(.+?)'\)") { $loaded.Add([IO.Path]::GetFileName($Matches[2].TrimEnd('\'))); $o.ran = $true; continue }
            if ($i -eq $from -and ([regex]::Matches($l, '\[\d{4}-\d{2}-\d{2} ')).Count -gt 1) { continue }
            if ($l -match $rx) {
                $msg = ($l -replace '^(\s*\[[^\]]*\])+\s*', '').Trim()
                # "stack traceback:" only announces the frames below the real error line
                if ($msg -and $msg -ne 'stack traceback:' -and $seen.Add($msg) -and $errs.Count -lt 30) { $errs.Add([ordered]@{ level = 'error'; text = $msg; log = 'bin\x64\plugins\cyber_engine_tweaks\scripting.log'; dir = $(if ($l -match '(?i)\\mods\\([^\\]+)\\') { $Matches[1] } elseif ($msg -match '^\[([^\]]+)\]') { $Matches[1] } else { $null }) }) }
            }
        }
    }
    $md = Join-Path $dir 'mods'
    if (Test-Path -LiteralPath $md) {
        foreach ($f in @(Get-ChildItem -LiteralPath $md -Directory | ForEach-Object { Get-Item -LiteralPath (Join-Path $_.FullName "$($_.Name).log") -ErrorAction SilentlyContinue } | Where-Object { $_ -and $_.Length -gt 0 -and $_.LastWriteTime -ge $Start.AddSeconds(-5) })) {
            $n = 0; $cur = $null
            $rel = "bin\x64\plugins\cyber_engine_tweaks\mods\$($f.Directory.Name)\$($f.Name)"
            # these logs can keep every session: unless the first line is from this one, walk back to the last line stamped before it
            $ml = Read-SharedLines $f.FullName
            $old = $Start.AddSeconds(-5); $from = 0
            $t = Get-LineTime $ml[0]
            if (-not $t -or $t -lt $old) { for ($i = $ml.Count - 1; $i -gt 0; $i--) { $t = Get-LineTime $ml[$i]; if ($t -and $t -lt $old) { $from = $i; break } } }
            for ($i = $from; $i -lt $ml.Count; $i++) {
                $l = $ml[$i]
                # lines without a time stamp (traceback frames) belong to the last stamped line, so old sessions stay out
                $t = Get-LineTime $l
                if ($t) { $cur = $t }
                if ($l -notmatch $rx -or ($cur -and $cur -lt $Start.AddSeconds(-5))) { continue }
                $msg = ($l -replace '^(\s*\[[^\]]*\])+\s*', '').Trim()
                if ($msg -and $msg -ne 'stack traceback:') { $errs.Add([ordered]@{ level = 'error'; text = $msg; log = $rel; dir = $f.Directory.Name }); $n++ }
                if ($n -ge 8) { break }
            }
        }
    }
    $o.loaded = @($loaded | Sort-Object -Unique)
    $o.errors = @($errs)
    $o
}

# Problems in plugin logs written during the launch, with the plugin folder each log belongs to
function Read-PluginLogs([datetime]$Start, [datetime]$End) {
    $g = (Get-CpPaths).game
    $plugDir = Join-Path $g 'red4ext\plugins'
    $folders = @(Get-ChildItem -LiteralPath $plugDir -Directory -ErrorAction SilentlyContinue | ForEach-Object Name)
    $norm = { param($x) ("$x".ToLower() -replace '[^a-z0-9]', '') }
    $byNorm = @{}
    foreach ($f in $folders) { $byNorm[(& $norm $f)] = $f }
    $out = [Collections.Generic.List[object]]::new()
    $cands = @(Get-ChildItem -LiteralPath (Join-Path $g 'red4ext\logs') -File -Filter *.log -ErrorAction SilentlyContinue | Where-Object { $_.Name -notlike 'red4ext-*' }) + @(Get-ChildItem -LiteralPath $plugDir -Recurse -Depth 2 -File -Filter *.log -ErrorAction SilentlyContinue)
    foreach ($f in $cands) {
        if ($f.LastWriteTime -lt $Start.AddSeconds(-5)) { continue }
        if ($f.BaseName -match '(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})$') {
            $ft = [datetime]::new([int]$Matches[1], [int]$Matches[2], [int]$Matches[3], [int]$Matches[4], [int]$Matches[5], [int]$Matches[6])
            if ($ft -lt $Start.AddSeconds(-10) -or $ft -gt $End.AddMinutes(1)) { continue }
        }
        $rel = [IO.Path]::GetRelativePath($g, $f.FullName)
        $folder = if ($rel -like 'red4ext\plugins\*') { ($rel -split '\\')[2] } else { $byNorm[(& $norm ($f.BaseName -replace '-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}$', ''))] }
        $probs = Get-ProblemLines $f.FullName
        $out.Add([ordered]@{ log = $rel; name = $f.Name; folder = $folder; problems = @($probs); path = $f.FullName })
    }
    , $out
}

# Known messages that look alarming but do not need action
function Get-ProblemNote([string]$Folder, [string]$Text) {
    if ($Folder -eq 'TweakXL' -and $Text -match 'has hash collision with') { return 'Harmless: two database entries share a short internal name. TweakXL only notes it.' }
    if ($Folder -eq 'TweakXL' -and $Text -match 'Unknown property') { return 'A tweak sets a property this game version does not have, so that one edit is skipped. Usually harmless; the mod may be slightly outdated.' }
    if ($Folder -eq 'ArchiveXL' -and $Text -match "(?i)(\[QuestPhase\]|^Phase ).*doesn't exist") { return 'Harmless: a mod has an optional add-on for another mod you do not have, so ArchiveXL skips it.' }
    if ($Folder -eq 'ArchiveXL' -and $Text -match '(?i)skipped') { return 'ArchiveXL skipped one entry; the rest of the mod still loads.' }
    $null
}

# one log message across launches: source, mod and text without numbers (sizes, ids, addresses, line numbers change)
function Get-MessageSig($P) { "$($P.source)|$($P.mod)|" + ("$($P.text)".ToLower() -replace '0x[0-9a-f]+|[0-9a-f]{16,}|\d+', '#') }

# Sets .known on each problem: it also showed up in an earlier launch that closed normally, so it did not stop the
# game and is not flagged again; a new message is flagged once. Only clean launches teach.
# Record: state\known-messages.json, signature -> start of the first clean launch that had it.
# shortcut: the record only grows (one line per distinct message); prune it if it ever reaches thousands of entries
function Set-KnownMessages($Probs, [datetime]$Start, [bool]$Clean) {
    $f = Join-Path (Get-CpPaths).state 'known-messages.json'
    $known = if (Test-Path -LiteralPath $f) { try { Read-JsonFile $f } catch { $null } } else { $null }
    if ($known -isnot [Collections.IDictionary]) { $known = @{} }
    # launch start as ticks (JSON would turn ISO date strings back into dates)
    $at = $Start.Ticks; $learned = $false
    foreach ($p in $Probs) {
        $sig = Get-MessageSig $p
        if ($Clean -and -not $known.ContainsKey($sig)) { $known[$sig] = $at; $learned = $true }
        $p.known = $known.ContainsKey($sig) -and [long]$known[$sig] -lt $at
    }
    if ($learned) { try { Write-JsonFile $f $known } catch { } }
}

# other mods a log message points to: the mod a game file it names comes from
function Get-FileLinks([string]$Text, [string]$Mod, $Maps) {
    $seen = [Collections.Generic.HashSet[string]]::new()
    foreach ($x in [regex]::Matches($Text, '(?i)(?<![\w\\/])((?:r6|archive|bin|red4ext|engine|mods)[\\/][^\s''"():,]+\.[a-z0-9]{1,8})')) {
        $rel = $x.Groups[1].Value -replace '/', '\'
        $m = if ($Maps.file.ContainsKey($rel)) { $Maps.file[$rel] } else { $null }
        if ($m -and $m -ne $Mod -and $seen.Add($m)) { [ordered]@{ mod = $m; why = "$([IO.Path]::GetFileName($rel)) comes from this mod" } }
    }
}

# mods whose scripts also @replaceMethod the function annotated at $Rel:$Line (redscript keeps only one of them)
function Get-ReplaceRivals([string]$Rel, [int]$Line, [string]$Mod, $Maps, [hashtable]$Cache) {
    $g = (Get-CpPaths).game
    $read = { param($r) if (-not $Cache.ContainsKey($r)) { $Cache[$r] = try { Read-SharedText (Join-Path $g $r) } catch { '' } }; $Cache[$r] }
    $lines = (& $read $Rel) -split '\r?\n'
    $cls = $null; $fn = $null
    for ($i = [Math]::Max(0, $Line - 1); $i -lt [Math]::Min($lines.Count, $Line + 6); $i++) {
        if (-not $cls) { if ($lines[$i] -match '@replaceMethod\((\w+)\)') { $cls = $Matches[1] } }
        elseif ($lines[$i] -match '\bfunc\s+(\w+)') { $fn = $Matches[1]; break }
    }
    if (-not $fn) { return }
    $rx = '@replaceMethod\(' + [regex]::Escape($cls) + '\)\s*(?:@\w+(?:\([^)]*\))?\s*)*(?:\w+\s+)*?func\s+' + [regex]::Escape($fn) + '\b'
    $seen = [Collections.Generic.HashSet[string]]::new()
    foreach ($k in @($Maps.file.Keys)) {
        if ($k -notlike 'r6\scripts\*.reds' -or $k -eq $Rel) { continue }
        $m = $Maps.file[$k]
        if ($m -ne $Mod -and -not $seen.Contains($m) -and (& $read $k) -match $rx) { [void]$seen.Add($m); [ordered]@{ mod = $m; why = "also replaces $cls.$fn; only one of the two is used" } }
    }
}

function Get-LaunchReport {
    $paths = Get-CpPaths; $g = $paths.game
    $s = Get-State
    $maps = Get-OwnerMaps $s
    $gameSt = try { Get-GameState } catch { $null }
    $running = [bool]($gameSt -and $gameSt.running)
    $sessions = @(Get-R4Sessions)
    $crashFolders = @(Get-CrashFolders)
    $crashes = @(Get-CrashList -Maps $maps)
    $rep = [ordered]@{
        checked = (Get-Date).ToString('s'); game = $gameSt; none = (-not $sessions.Count); session = $null; history = @(); crashes = $crashes
        stages = @(); frameworks = [ordered]@{}; plugins = @(); scripts = $null; cet = $null; xl = $null; tweak = $null; input = $null
        mods = @(); issues = @(); untested = @(); logs = @()
        acr = (Test-Path -LiteralPath (Join-Path $g 'bin\x64\plugins\AdvancedCrashReporter'))
    }
    $hist = for ($i = $sessions.Count - 1; $i -ge 0; $i--) {
        $x = $sessions[$i]
        $nextStart = if ($i -lt $sessions.Count - 1) { $sessions[$i + 1].start } else { $null }
        $r = Get-SessionResult $x $crashFolders $nextStart ($i -eq $sessions.Count - 1) $running
        [ordered]@{ log = $x.log; start = ConvertTo-Iso $x.start; end = ConvertTo-Iso $r.endAt; seconds = $r.seconds; result = $r.result; crash = $r.crash; plugins = $x.plugins.Count; version = $x.product }
    }
    $rep.history = @($hist)
    if (-not $sessions.Count) { return $rep }

    $last = $sessions[-1]
    $res = Get-SessionResult $last $crashFolders $null $true $running
    $start = $last.start
    $end = if ($res.result -eq 'running') { Get-Date } else { $last.end }
    $crash = if ($res.crash) { $crashes | Where-Object { $_.id -eq $res.crash } | Select-Object -First 1 } else { $null }
    $rep.session = [ordered]@{ log = $last.log; start = ConvertTo-Iso $start; end = ConvertTo-Iso $res.endAt; seconds = $res.seconds; result = $res.result; crash = $crash; red4ext = $last.version; product = $last.product; fileVersion = $last.fileVersion }

    # RED4ext plugins
    $loadedRel = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    $rep.plugins = @(foreach ($p in $last.plugins) {
            $rel = Get-RelGamePath $p.path
            if ($rel) { [void]$loadedRel.Add($rel) }
            [ordered]@{ name = $p.name; version = $p.version; author = $p.author; file = $rel; mod = $(if ($rel -and $maps.file.ContainsKey($rel)) { $maps.file[$rel] } else { $null }) }
        })
    $fwv = $rep.frameworks
    $fwv['RED4ext'] = $last.version
    foreach ($p in $last.plugins) { if ($p.name -in 'ArchiveXL', 'TweakXL', 'Codeware', 'Mod Settings', 'Input Loader') { $fwv[$p.name] = $p.version } }
    $rsMod = $s.mods | Where-Object { $_.name -eq 'redscript' } | Select-Object -First 1
    if ($rsMod) { $fwv['redscript'] = "$($rsMod.version)".TrimStart('v') }

    # every log problem becomes { source, level, text, mod, note, file it names, log it came from, other mods involved }
    $probs = [Collections.Generic.List[object]]::new()
    $addProb = { param($src, $lvl, $txt, $mod, $note, $file, $log, $links)
        if ($null -eq $links) { $links = @(Get-FileLinks $txt $mod $maps) }
        $probs.Add([ordered]@{ source = $src; level = $lvl; text = $txt; mod = $mod; note = $note; file = $file; log = $log; links = @($links) }) }
    $r4log = "red4ext\logs\$($last.log)"
    foreach ($p in $last.problems) {
        $rel = Get-RelGamePath $p.path
        $mod = if ($rel -and $maps.file.ContainsKey($rel)) { $maps.file[$rel] } else { $null }
        & $addProb 'RED4ext' $p.level $p.text $mod $null $rel $r4log
    }

    # plugin logs (ArchiveXL / TweakXL lines get attributed by content)
    $plugLogs = Read-PluginLogs $start $end
    $xlText = $null; $tweakText = $null
    $xlLoaded = [Collections.Generic.List[string]]::new()
    $inputDocs = [Collections.Generic.List[string]]::new()
    $xlDone = $false; $twDone = $false; $inDone = $false
    $twRead = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($lg in $plugLogs) {
        $folderMod = if ($lg.folder -and $maps.dir.ContainsKey("red4ext\plugins\$($lg.folder)")) { $maps.dir["red4ext\plugins\$($lg.folder)"] } else { $null }
        if ($lg.folder -eq 'ArchiveXL') { foreach ($l in (Read-SharedLines $lg.path)) { if ($l -match 'Loading "(.+?)"') { $xlLoaded.Add($Matches[1]) } elseif ($l -match 'All archive extensions loaded') { $xlDone = $true } } }
        # TweakXL names every file it reads (relative to r6\tweaks) before importing them all
        if ($lg.folder -eq 'TweakXL') { foreach ($l in (Read-SharedLines $lg.path)) { if ($l -match 'Reading "(.+?)"\.\.\.') { [void]$twRead.Add('r6\tweaks\' + ($Matches[1] -replace '/', '\')) } elseif ($l -match 'Importing tweaks') { $twDone = $true } } }
        if ($lg.folder -eq 'input_loader') { foreach ($l in (Read-SharedLines $lg.path)) { if ($l -match 'Loading document: (.+\.xml)\s*$') { $r = Get-RelGamePath ($Matches[1] -replace '/', '\'); if ($r) { $inputDocs.Add($r) } } elseif ($l -match 'Merged input configs saved') { $inDone = $true } } }
        foreach ($p in $lg.problems) {
            $mod = $folderMod
            if ($lg.folder -eq 'ArchiveXL') {
                if ($null -eq $xlText) { $xlText = @{}; foreach ($k in @($maps.file.Keys | Where-Object { $_ -match '\.(xl|archivexl)$' })) { try { $xlText[$k] = (Read-SharedText (Join-Path $g $k)) } catch { } } }
                $qs = @([regex]::Matches($p.text, '"([^"]{4,})"') | ForEach-Object { $_.Groups[1].Value })
                $hit = $null
                foreach ($q in $qs) { foreach ($k in $xlText.Keys) { if ($xlText[$k].IndexOf($q, [StringComparison]::OrdinalIgnoreCase) -ge 0 -or $xlText[$k].IndexOf(($q -replace '\\', '/'), [StringComparison]::OrdinalIgnoreCase) -ge 0) { $hit = $maps.file[$k]; break } }; if ($hit) { break } }
                if ($hit) { $mod = $hit }
            }
            elseif ($lg.folder -eq 'TweakXL' -and $p.text -match '^([A-Za-z_][\w]*\.[\w.]+?)(?::| has )') {
                $rec = $Matches[1]
                if ($null -eq $tweakText) { $tweakText = @{}; foreach ($k in @($maps.file.Keys | Where-Object { $_ -match '\.(yaml|yml|tweak)$' })) { try { $tweakText[$k] = (Read-SharedText (Join-Path $g $k)) } catch { } } }
                $hit = $null
                # templated tweaks only spell the short record name (e.g. "- { v: v_bike_name }")
                $short = ($rec -split '\.', 2)[1]
                foreach ($needle in @($rec, $short)) {
                    if (-not $needle -or $needle.Length -lt 8) { continue }
                    foreach ($k in $tweakText.Keys) { if ($tweakText[$k].Contains($needle)) { $hit = $maps.file[$k]; break } }
                    if ($hit) { break }
                }
                $mod = $hit
            }
            & $addProb $(if ($lg.folder) { $lg.folder } else { $lg.name }) $p.level $p.text $mod (Get-ProblemNote $lg.folder $p.text) $null $lg.log
        }
    }
    $rep.logs = @($plugLogs | ForEach-Object { [ordered]@{ log = $_.log; folder = $_.folder; problems = @($_.problems).Count } })
    $rep.xl = [ordered]@{ extensions = @($xlLoaded | Sort-Object -Unique) }
    $rep.input = [ordered]@{ docs = @($inputDocs | Sort-Object -Unique) }

    # redscript
    $rs = Read-RedscriptLog $start $end
    $rep.scripts = $rs
    if ($rs -and $rs.thisLaunch) {
        $rsLog = 'r6\logs\redscript_rCURRENT.log'; $rsText = @{}
        foreach ($e in @($rs.errors) + @($rs.warnings)) {
            $mod = if ($e.file -and $maps.file.ContainsKey($e.file)) { $maps.file[$e.file] } else { $null }
            # "At <file>:<line>:<col>:", the code line, a ^^^ marker, then the message: shown message first, then where
            $more = @($e.more); $ci = -1; $ln = 0
            for ($k = 0; $k -lt $more.Count; $k++) { if ($more[$k] -match '^\s*\^+\s*$') { $ci = $k; break } }
            if ($e.text -match ':(\d+):\d+:\s*$' -and $ci -ge 1 -and $ci + 1 -lt $more.Count) {
                $ln = [int]$Matches[1]; $msg = $more[$ci + 1].Trim()
                $txt = "$($msg.Substring(0, 1).ToUpper())$($msg.Substring(1)) ($(if ($e.file) { $e.file -replace '^r6\\scripts\\', '' } else { 'script' }) line ${ln}: $($more[$ci - 1].Trim()))"
            }
            else { $txt = (@($e.text) + @($more | Select-Object -First 3) -join ' ') -replace [regex]::Escape("$g\"), '' }
            $links = if ($ln -and $e.file -and ($more -join ' ') -match '@replaceMethod\(') { @(Get-ReplaceRivals $e.file $ln $mod $maps $rsText) } else { $null }
            & $addProb 'redscript' $e.level $txt $mod $null $e.file $rsLog $links
        }
    }
    if ($last.scc -eq 'failed') { & $addProb 'RED4ext' 'error' "Script compiler: $($last.sccText)" $null $null $null $r4log }

    # Cyber Engine Tweaks
    $cet = Read-CetSession $start $end
    $rep.cet = $cet
    if ($cet) {
        if ($cet.version) { $fwv['Cyber Engine Tweaks'] = $cet.version.TrimStart('v') }
        foreach ($e in $cet.errors) {
            $mod = if ($e.dir -and $maps.dir.ContainsKey("bin\x64\plugins\cyber_engine_tweaks\mods\$($e.dir)")) { $maps.dir["bin\x64\plugins\cyber_engine_tweaks\mods\$($e.dir)"] } else { $null }
            & $addProb 'Cyber Engine Tweaks' $e.level $e.text $mod $null $null $e.log
        }
    }
    $rep.tweak = [ordered]@{ problems = @($probs | Where-Object { $_.source -eq 'TweakXL' }).Count }

    Set-KnownMessages $probs $start ($res.result -eq 'clean')

    # a framework that has not logged its last loading step cannot vouch for what it has not listed yet
    $done = @{ 'RED4ext' = ($null -ne $last.count); 'redscript' = [bool]($rs -and $rs.thisLaunch -and $rs.status -ne 'unknown'); 'Cyber Engine Tweaks' = [bool]($cet -and $cet.done); 'ArchiveXL' = $xlDone; 'TweakXL' = $twDone; 'Input Loader' = $inDone }
    $present = @{ 'RED4ext' = $true; 'redscript' = [bool]$rsMod; 'Cyber Engine Tweaks' = [bool]($cet -and $cet.ran); 'ArchiveXL' = $fwv.Contains('ArchiveXL'); 'TweakXL' = $fwv.Contains('TweakXL')
        'Input Loader' = ($fwv.Contains('Input Loader') -and [bool]@($s.mods | Where-Object { @($_.files) -like 'r6\input\*.xml' }).Count) }
    $pending = @('RED4ext', 'redscript', 'Cyber Engine Tweaks', 'ArchiveXL', 'TweakXL', 'Input Loader' | Where-Object { $present[$_] -and -not $done[$_] })
    # all of them finish within a minute of the start: past 3 minutes a missing step is final
    $loading = $running -and $pending.Count -and ((Get-Date) - $start).TotalMinutes -lt 3
    $rep.pending = $pending; $rep.settled = -not $loading

    # per-mod status
    $cetLoaded = [Collections.Generic.HashSet[string]]::new([string[]]@($(if ($cet) { $cet.loaded } else { @() })), [StringComparer]::OrdinalIgnoreCase)
    $xlSet = [Collections.Generic.HashSet[string]]::new([string[]]@($xlLoaded), [StringComparer]::OrdinalIgnoreCase)
    $compiled = [Collections.Generic.HashSet[string]]::new([string[]]@($(if ($rs -and $rs.thisLaunch) { $rs.files } else { @() })), [StringComparer]::OrdinalIgnoreCase)
    $docSet = [Collections.Generic.HashSet[string]]::new([string[]]@($inputDocs), [StringComparer]::OrdinalIgnoreCase)
    $untested = [Collections.Generic.List[string]]::new()
    $plugFail = [Collections.Generic.List[string]]::new()
    $order = @{ error = 0; warn = 1; wait = 2; unchecked = 3; new = 4; ok = 5; assets = 6 }
    # 150 mods x 10 pipelines took ~0.3 s: problems grouped once, files filtered with array operators
    $probsOf = @{}
    foreach ($p in $probs) { if ($p.mod) { if (-not $probsOf.ContainsKey($p.mod)) { $probsOf[$p.mod] = [Collections.Generic.List[object]]::new() }; $probsOf[$p.mod].Add($p) } }
    $modsOut = foreach ($m in $s.mods) {
        $files = @(foreach ($x in @($m.files)) { if ($x) { $x } })
        $kinds = @(Get-ModKinds $files)
        $notes = [Collections.Generic.List[object]]::new()
        $lvl = 'ok'
        $verified = $false
        $isNew = $false
        $waitOn = [Collections.Generic.List[string]]::new()
        if ($m.installed) { try { $isNew = ([datetime]$m.installed) -gt $start } catch { } }
        $dlls = @($files -like 'red4ext\plugins\*.dll')
        if ($dlls) {
            $hit = @($rep.plugins | Where-Object { $_.file -and $dlls -contains $_.file })
            if ($hit) { $verified = $true; $notes.Add([ordered]@{ level = 'ok'; text = "RED4ext loaded $($hit[0].name) $($hit[0].version)" }) }
            elseif (-not $isNew -and -not $done['RED4ext']) { $waitOn.Add('RED4ext') }
            elseif (-not $isNew -and $last.plugins.Count) { $lvl = 'error'; $plugFail.Add($m.name); $notes.Add([ordered]@{ level = 'error'; text = 'RED4ext did not load its plugin (.dll). It may need an update for this game version, or a requirement is missing.'; file = $dlls[0]; log = $r4log }) }
        }
        $reds = @($files -like 'r6\scripts\*.reds')
        if ($reds -and -not $isNew -and -not $done['redscript'] -and $present['redscript']) { $waitOn.Add('redscript') }
        elseif ($reds -and $rs -and $rs.thisLaunch) {
            $n = @($reds | Where-Object { $compiled.Contains($_) }).Count
            if ($rs.status -eq 'failed') { $lvl = 'error'; $notes.Add([ordered]@{ level = 'error'; text = 'Scripts failed to compile, so the game ran without any script mods.' }) }
            elseif ($n) { $verified = $true; $notes.Add([ordered]@{ level = 'ok'; text = "redscript compiled $n script file$(if ($n -ne 1) { 's' })" }) }
            elseif (-not $isNew) { if ($order['warn'] -lt $order[$lvl]) { $lvl = 'warn' }; $notes.Add([ordered]@{ level = 'warn'; text = 'Its scripts were not in the last compile.'; log = 'r6\logs\redscript_rCURRENT.log' }) }
        }
        $cetDirs = @(foreach ($x in $files -like 'bin\x64\plugins\cyber_engine_tweaks\mods\*\*') { ($x -split '\\')[5] })
        if ($cetDirs.Count -gt 1) { $cetDirs = @($cetDirs | Sort-Object -Unique) }
        if ($cetDirs -and $cet -and $cet.ran) {
            $ok = @($cetDirs | Where-Object { $cetLoaded.Contains($_) })
            if ($ok) { $verified = $true; $notes.Add([ordered]@{ level = 'ok'; text = "Cyber Engine Tweaks loaded it ($($ok -join ', '))" }) }
            elseif (-not $isNew -and -not $done['Cyber Engine Tweaks']) { $waitOn.Add('Cyber Engine Tweaks') }
            elseif (-not $isNew -and $cetLoaded.Count) { if ($order['warn'] -lt $order[$lvl]) { $lvl = 'warn' }; $notes.Add([ordered]@{ level = 'warn'; text = 'Cyber Engine Tweaks did not report loading it.'; log = 'bin\x64\plugins\cyber_engine_tweaks\scripting.log' }) }
        }
        $xlAll = @($files -match '\.(xl|archivexl)$')
        $xls = @(foreach ($x in $xlAll) { [IO.Path]::GetFileName($x) })
        if ($xls -and ($xlSet.Count -or $present['ArchiveXL'])) {
            $ok = @($xls | Where-Object { $xlSet.Contains($_) })
            if ($ok) { $verified = $true; $notes.Add([ordered]@{ level = 'ok'; text = "ArchiveXL loaded $($ok.Count) rule file$(if ($ok.Count -ne 1) { 's' })" }) }
            elseif (-not $isNew -and -not $done['ArchiveXL']) { if ($present['ArchiveXL']) { $waitOn.Add('ArchiveXL') } }
            elseif (-not $isNew -and ($xlAll | Where-Object { $_ -like 'archive\pc\mod\*' })) { if ($order['warn'] -lt $order[$lvl]) { $lvl = 'warn' }; $notes.Add([ordered]@{ level = 'warn'; text = 'ArchiveXL did not list its .xl file.' }) }
        }
        $tws = @($files -match '(?i)^r6\\tweaks\\.+\.(yaml|yml|tweak)$')
        if ($tws -and $present['TweakXL']) {
            $n = @($tws | Where-Object { $twRead.Contains($_) }).Count
            if ($n) { $verified = $true; $notes.Add([ordered]@{ level = 'ok'; text = "TweakXL read $n tweak file$(if ($n -ne 1) { 's' })" }) }
            elseif ($isNew) { }
            elseif (-not $done['TweakXL']) { $waitOn.Add('TweakXL') }
            elseif ($twRead.Count) { if ($order['warn'] -lt $order[$lvl]) { $lvl = 'warn' }; $notes.Add([ordered]@{ level = 'warn'; text = 'TweakXL did not read its tweak files, so its database edits were not applied.'; file = $tws[0] }) }
        }
        switch ($m.name) {
            'RED4ext' { if ($last.version) { $verified = $true; $notes.Add([ordered]@{ level = 'ok'; text = "RED4ext $($last.version) started and loaded $($last.plugins.Count) plugins" }) } }
            'Cyber Engine Tweaks' { if ($cet -and $cet.ran -and -not $cet.unsupported) { $verified = $true; $notes.Add([ordered]@{ level = 'ok'; text = "Cyber Engine Tweaks $($cet.version) started and loaded $(@($cet.loaded).Count) Lua mods" }) } }
            'redscript' { if ($rs -and $rs.thisLaunch -and $rs.status -eq 'ok') { $verified = $true; $notes.Add([ordered]@{ level = 'ok'; text = "The script compiler ran: $(@($rs.files).Count) files compiled" }) } }
        }
        $xmls = @($files -like 'r6\input\*.xml')
        if ($xmls -and -not $isNew -and -not $done['Input Loader'] -and $present['Input Loader']) { $waitOn.Add('Input Loader') }
        if ($xmls -and $docSet.Count) { $ok = @($xmls | Where-Object { $docSet.Contains($_) }); if ($ok) { $verified = $true; $notes.Add([ordered]@{ level = 'ok'; text = 'Input Loader loaded its key bindings' }) } }
        foreach ($p in $probsOf[$m.name]) {
            # a message seen before in a clean launch, or a harmless one, is only noted; an explained one is at most worth a check
            $pl = if ($p.known -or ($p.note -and $p.note -like 'Harmless*')) { 'info' } elseif ($p.note) { 'warn' } else { $p.level }
            $nt = if ($p.known -and -not $p.note) { 'Also in an earlier launch that closed normally.' } else { $p.note }
            $notes.Add([ordered]@{ level = $pl; text = "$($p.source): $($p.text)"; note = $nt; file = $p.file; log = $p.log; links = @($p.links) })
            if ($pl -eq 'error' -and $order['error'] -lt $order[$lvl]) { $lvl = 'error' }
            elseif ($pl -eq 'warn' -and $order['warn'] -lt $order[$lvl]) { $lvl = 'warn' }
        }
        if ($isNew) { $untested.Add($m.name); if ($lvl -eq 'ok') { $lvl = 'new' }; $notes.Insert(0, [ordered]@{ level = 'info'; text = 'Added after this launch, so it has not been tested yet.' }) }
        elseif ($waitOn.Count) {
            $who = $waitOn -join ', '
            $why = if ($loading) { "Still loading: $who has not finished yet." } elseif ($running) { "Not checked: $who did not log that it finished loading." } else { "Not checked: the game stopped before $who finished loading." }
            $notes.Insert(0, [ordered]@{ level = 'info'; text = $why })
            if ($lvl -eq 'ok' -and -not $verified) { $lvl = $(if ($loading) { 'wait' } else { 'unchecked' }) }
        }
        elseif ($lvl -eq 'ok' -and -not $verified) { $lvl = 'assets'; if (-not $notes.Count) { $notes.Add([ordered]@{ level = 'info'; text = $(if ($kinds -contains 'archive') { 'Assets: the game loads these itself without logging each file.' } else { 'Nothing in the logs mentions it (no log for this type of file).' }) }) } }
        [ordered]@{ name = $m.name; modId = $m.modId; kinds = $kinds; status = $lvl; notes = @($notes) }
    }
    $rep.mods = @($modsOut | Sort-Object { $order[$_.status] }, { $_.name })
    $rep.untested = @($untested)

    # suggestions, most important first
    $iss = [Collections.Generic.List[object]]::new()
    $waitMods = @($rep.mods | Where-Object { $_.status -in 'wait', 'unchecked' }).Count
    if ($loading) { $iss.Add([ordered]@{ level = 'info'; title = 'Mods are still loading'; detail = "$($pending -join ', ') $(if ($pending.Count -eq 1) { 'has' } else { 'have' }) not finished yet. This report updates by itself in a few seconds." }) }
    elseif ($pending.Count -and $waitMods) { $iss.Add([ordered]@{ level = 'info'; title = "$waitMods mod$(if ($waitMods -ne 1) { 's' }) not checked"; detail = "$(if ($running) { "$($pending -join ', ') did not log that it finished loading" } else { "The game stopped before $($pending -join ', ') finished loading" }), so the mods only $(if ($pending.Count -eq 1) { 'it' } else { 'they' }) could confirm were not checked." }) }
    if ($res.result -eq 'crash' -and $crash) {
        $kt = @{ gpu = 'a GPU crash'; gpufault = 'a GPU memory fault'; limit = 'the graphics object limit'; oom = 'out of memory'; mod = 'a crash in a mod'; overlay = 'a crash in an overlay or injector'; driver = 'a crash in the graphics driver'; windows = 'a crash in Windows code'; game = "a crash in the game's code"; unknown = 'a crash' }[$crash.kind]
        $up = if ($crash.uptime -ge 120) { "$([Math]::Round($crash.uptime / 60)) min" } else { "$($crash.uptime) s" }
        $who = if ($crash.acr -and $crash.acr.summary) { " $($crash.acr.summary)" } elseif ($crash.moduleMod) { " The crash happened inside $($crash.module), which belongs to $($crash.moduleMod)." } elseif ($crash.module -and $crash.module -notmatch '^Cyberpunk2077\.exe$') { " The crash happened inside $($crash.module)." } else { ' It happened inside the game''s own code, which does not name a mod by itself.' }
        $again = if ($crash.sameKind -gt 0) { " $($crash.sameKind) other recent report$(if ($crash.sameKind -ne 1) { 's are' } else { ' is' }) the same kind." } else { '' }
        $iss.Add([ordered]@{ level = 'bad'; title = "The game crashed $($crash.when) after ${up}: $kt"; detail = "$(if (-not $crash.acr) { $crash.message })$who$again".Trim(); act = 'crash'; crash = $crash.id; mods = @($crash.suspects | Where-Object { $_.strong } | ForEach-Object { $_.mod }) })
        if ($crash.oom -eq 'true') { $iss.Add([ordered]@{ level = 'bad'; title = 'The game ran out of memory'; detail = 'Close other programs, lower texture quality, or remove large texture mods.' }) }
    }
    elseif ($res.early) { $iss.Add([ordered]@{ level = 'warn'; title = "The game closed by itself $($res.seconds) s after starting"; detail = 'It quit while starting, before the main menu. The usual cause is a mod version made for another game version: check the RED4ext and Cyber Engine Tweaks lines and the mods updated last.' }) }
    elseif ($res.result -eq 'ended') { $iss.Add([ordered]@{ level = 'warn'; title = 'The game stopped without closing normally'; detail = 'No crash report was written. It may have been closed from Task Manager or crashed too hard to report.' }) }
    # usually a game update RED4ext does not support yet: nothing native loads, so script mods that need it fail too
    if ($last.failed) {
        $br = Get-RollbackBranch
        $iss.Add([ordered]@{ level = 'bad'; title = "RED4ext could not start on game version $($last.product)"; log = $r4log
            detail = "So no native plugin loaded (Codeware, ArchiveXL, TweakXL and the others), and script mods that need them fail to compile. RED4ext $($last.version) needs an update for this game version: check for framework updates. To play with your mods until then, go back to the version you had: in Steam, Cyberpunk 2077 > Properties > Game Versions & Betas, pick $(if ($br) { $br } else { 'the _old entry of your previous version' }). cpmods puts your mods' copies back in the game files once Steam is done." })
    }
    if ($cet -and $cet.unsupported) {
        $iss.Add([ordered]@{ level = 'bad'; title = "Cyber Engine Tweaks $($cet.version) only runs on game version $($cet.unsupported)"; log = 'bin\x64\plugins\cyber_engine_tweaks\cyber_engine_tweaks.log'
            detail = "This game is version $($last.product), so CET did not start and no Lua mod ran. Put back the CET version made for $($last.product): a restore point from before the update brings it back. Mod updates released for $($cet.unsupported) at the same time often need it too." })
    }
    if ($last.scc -eq 'failed' -or ($rs -and $rs.thisLaunch -and $rs.status -eq 'failed')) {
        $bad = @($probs | Where-Object { $_.source -eq 'redscript' -and $_.level -eq 'error' -and $_.mod } | ForEach-Object mod | Sort-Object -Unique)
        $iss.Add([ordered]@{ level = 'bad'; title = 'Scripts did not compile'; detail = "When that happens the game runs without any script mods.$(if ($bad) { " Errors point to: $($bad -join ', '). Update or disable it." } else { ' See the script errors below.' })"; mods = $bad; log = 'r6\logs\redscript_rCURRENT.log' })
    }
    # one card per mod: its first problem, with where it was logged, the file it names and other mods involved
    foreach ($m in @($rep.mods | Where-Object { $_.status -eq 'error' })) {
        $first = @($m.notes | Where-Object { $_.level -eq 'error' })[0]
        $iss.Add([ordered]@{ level = 'bad'; kind = 'mod'; title = "$($m.name) has a problem"; detail = $first.text; msg = $first.text; mods = @($m.name); log = $first.log; file = $first.file; links = @($first.links) })
    }
    foreach ($m in @($rep.mods | Where-Object { $_.status -eq 'warn' })) {
        $first = @($m.notes | Where-Object { $_.level -eq 'warn' })[0]
        $iss.Add([ordered]@{ level = 'warn'; kind = 'mod'; title = "Check $($m.name)"; detail = "$($first.text)$(if ($first.note) { " $($first.note)" })"; msg = $first.text; mods = @($m.name); log = $first.log; file = $first.file; links = @($first.links) })
    }
    $orphan = @($probs | Where-Object { -not $_.mod -and $_.level -eq 'error' -and -not $_.note -and -not $_.known })
    if ($orphan.Count) { $iss.Add([ordered]@{ level = 'warn'; title = "$($orphan.Count) error$(if ($orphan.Count -ne 1) { 's' }) not linked to a mod"; detail = (@($orphan | Select-Object -First 3 | ForEach-Object { "$($_.source): $($_.text)" }) -join ' | '); log = $orphan[0].log }) }
    $harmless = @($probs | Where-Object { $_.note -like 'Harmless*' })
    if ($harmless.Count) { $iss.Add([ordered]@{ level = 'info'; title = "$($harmless.Count) harmless warning$(if ($harmless.Count -ne 1) { 's' })"; detail = 'Messages that look scary in the logs but need no action (for example optional add-ons for mods you do not have).' }) }
    $seen = @($probs | Where-Object { $_.known -and -not ($_.note -like 'Harmless*') })
    if ($seen.Count) { $iss.Add([ordered]@{ level = 'info'; title = "$($seen.Count) known message$(if ($seen.Count -ne 1) { 's' })"; detail = 'They also showed up in an earlier launch that closed normally, so they are not flagged again. Each mod still lists them on the Mods tab.' }) }
    if ($untested.Count) { $iss.Add([ordered]@{ level = 'info'; title = "$($untested.Count) mod$(if ($untested.Count -ne 1) { 's' }) added since this launch"; detail = 'Launch once to test them: ' + (@($untested | Select-Object -First 6) -join ', ') + $(if ($untested.Count -gt 6) { ', ...' } else { '' }); mods = @($untested) }) }
    if ($res.result -eq 'clean' -and -not ($iss | Where-Object { $_.level -in 'bad', 'warn' })) { $iss.Insert(0, [ordered]@{ level = 'ok'; title = 'Everything loaded and the game closed normally'; detail = $(if ($seen.Count) { 'No new messages in the mod logs.' } else { 'No errors in the mod logs.' }) }) }
    $rep.issues = @($iss)
    $rep.problems = @($probs)

    # launch flow, in the order things happen
    $stg = [Collections.Generic.List[object]]::new()
    $wst = { param($k) if ($loading) { 'run' } else { 'warn' } }
    $wtx = { param($k, $what) if ($loading) { "Still $what" } elseif ($running) { "Did not log that it finished $what" } else { "The game stopped before it finished $what" } }
    $stg.Add([ordered]@{ key = 'start'; title = 'Game started'; status = 'ok'; detail = "Version $($last.product) at $($start.ToString('HH:mm, d MMM'))" })
    $pluginMods = @($s.mods | Where-Object { @($_.files) -like 'red4ext\plugins\*.dll' }).Count
    $plugErr = $plugFail.Count
    $stg.Add([ordered]@{ key = 'red4ext'; title = 'RED4ext loaded native plugins'; status = $(if (-not $last.version) { 'skip' } elseif ($last.failed) { 'bad' } elseif ($pending -contains 'RED4ext') { & $wst } elseif ($plugErr) { 'bad' } elseif (@($probs | Where-Object { $_.source -eq 'RED4ext' -and -not $_.known }).Count) { 'warn' } else { 'ok' }); detail = "$(if ($pending -contains 'RED4ext') { "$(& $wtx 'RED4ext' 'loading plugins'), " })$($last.plugins.Count) plugin$(if ($last.plugins.Count -ne 1) { 's' }) loaded$(if ($pluginMods) { " ($pluginMods installed with plugins)" })$(if ($plugErr) { ", $plugErr failed" })" })
    $cetErr = @($probs | Where-Object { $_.source -eq 'Cyber Engine Tweaks' -and -not $_.known }).Count
    $stg.Add([ordered]@{ key = 'cet'; title = 'Cyber Engine Tweaks loaded Lua mods'; status = $(if (-not $cet -or -not $cet.ran) { 'skip' } elseif ($cet.unsupported) { 'bad' } elseif ($pending -contains 'Cyber Engine Tweaks') { & $wst } elseif ($cetErr) { 'warn' } else { 'ok' }); detail = $(if ($cet -and $cet.ran) { "$(if ($pending -contains 'Cyber Engine Tweaks') { "$(& $wtx 'CET' 'starting'), " })$(@($cet.loaded).Count) mods loaded$(if ($cetErr) { ", $cetErr error line$(if ($cetErr -ne 1) { 's' })" })" } else { 'Not seen in this launch' }) })
    $rsErr = @($probs | Where-Object { $_.source -eq 'redscript' -and $_.level -eq 'error' }).Count
    $stg.Add([ordered]@{ key = 'scripts'; title = 'redscript compiled script mods'; status = $(if ($pending -contains 'redscript') { & $wst } elseif (-not $rs -or -not $rs.thisLaunch) { 'skip' } elseif ($rs.status -eq 'failed' -or $last.scc -eq 'failed') { 'bad' } elseif (@($probs | Where-Object { $_.source -eq 'redscript' -and -not $_.known }).Count) { 'warn' } else { 'ok' }); detail = $(if ($rs -and $rs.thisLaunch) { "$(@($rs.files).Count) files$(if ($rs.status -eq 'ok') { ', compiled fine' } elseif ($rsErr) { ", $rsErr error$(if ($rsErr -ne 1) { 's' })" })$(if (@($rs.warnings).Count) { ", $(@($rs.warnings).Count) warning$(if (@($rs.warnings).Count -ne 1) { 's' })" })" } elseif ($pending -contains 'redscript') { & $wtx 'redscript' 'compiling' } else { 'No compile log from this launch' }) })
    $twBad = @($probs | Where-Object { $_.source -eq 'TweakXL' -and -not ($_.note -like 'Harmless*') -and -not $_.known })
    $stg.Add([ordered]@{ key = 'tweaks'; title = 'TweakXL applied database edits'; status = $(if (-not $fwv.Contains('TweakXL')) { 'skip' } elseif ($pending -contains 'TweakXL') { & $wst } elseif (@($twBad | Where-Object level -EQ 'error').Count) { 'warn' } else { 'ok' }); detail = $(if ($pending -contains 'TweakXL') { "$(& $wtx 'TweakXL' 'reading tweaks'), $($twRead.Count) files so far" } else { "$($twRead.Count) tweak file$(if ($twRead.Count -ne 1) { 's' }) read, $(if ($twBad.Count) { "$($twBad.Count) message$(if ($twBad.Count -ne 1) { 's' }) to check" } else { 'no problems' })" }) })
    $xlBad = @($probs | Where-Object { $_.source -eq 'ArchiveXL' -and -not ($_.note -like 'Harmless*') -and -not $_.known })
    $modArch = @(Get-ChildItem -LiteralPath (Join-Path $g 'archive\pc\mod') -Filter *.archive -File -ErrorAction SilentlyContinue).Count
    $stg.Add([ordered]@{ key = 'archives'; title = 'Game loaded asset mods (ArchiveXL added its rules)'; status = $(if ($pending -contains 'ArchiveXL') { & $wst } elseif ($xlBad.Count) { 'warn' } else { 'ok' }); detail = "$(if ($pending -contains 'ArchiveXL') { "$(& $wtx 'ArchiveXL' 'loading its rules'), " })$modArch .archive files in archive\pc\mod, $($xlLoaded.Count) ArchiveXL rule files$(if ($xlBad.Count) { ", $($xlBad.Count) to check" })" })
    $endTitle = switch ($res.result) { 'clean' { 'Closed normally' } 'crash' { 'Crashed' } 'running' { 'Still running' } default { 'Stopped without a normal exit' } }
    $endDetail = switch ($res.result) {
        'clean' { "After $([Math]::Round($res.seconds / 60, 1)) min" }
        'crash' { "$($crash.when)$(if ($crash.stage) { " (stage: $($crash.stage))" }) after $($crash.uptime) s" }
        # a clock time: the report is not rebuilt while the game runs, so a duration would stand still
        'running' { "Running since $($start.ToString('HH:mm'))" }
        default { if ($res.early) { "It quit by itself $($res.seconds) s after starting" } else { 'The log stops without a shutdown and there is no crash report' } }
    }
    $stg.Add([ordered]@{ key = 'end'; title = $endTitle; status = $(switch ($res.result) { 'clean' { 'ok' } 'crash' { 'bad' } 'running' { 'run' } default { 'warn' } }); detail = $endDetail })
    $rep.stages = @($stg)
    $rep
}

# Mods that loaded with no errors on the last launch (lowers "outdated" risk in the compatibility check)
function Get-LoadedOkMods($Report) {
    $h = @{}
    if ($Report -and $Report.mods) { foreach ($m in $Report.mods) { if ($m.status -eq 'ok') { $h[$m.name] = $true } } }
    $h
}
#endregion

#region compatibility
# Compiled RDAR index reader: PowerShell loops are too slow for the 600k entries of the base game archives
function Add-CpRdarType {
    if ('CpRdar' -as [type]) { return }
    Import-CpType 'CpRdar' @'
using System; using System.IO; using System.Collections.Generic;
public static class CpRdar {
  public static ulong[] Hashes(string path) {
    using (var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) {
      if (fs.Length < 40) return new ulong[0];
      var br = new BinaryReader(fs);
      var magic = br.ReadBytes(4);
      if (magic[0] != 'R' || magic[1] != 'D' || magic[2] != 'A' || magic[3] != 'R') return new ulong[0];
      br.ReadUInt32();
      long ip = (long)br.ReadUInt64();
      if (ip <= 0 || ip + 28 > fs.Length) return new ulong[0];
      fs.Position = ip + 16;
      long n = br.ReadUInt32();
      if (n <= 0 || n > 4000000) return new ulong[0];
      br.ReadUInt32(); br.ReadUInt32();
      var buf = br.ReadBytes((int)(n * 56));
      int count = buf.Length / 56;
      var outp = new ulong[count];
      for (int i = 0; i < count; i++) outp[i] = BitConverter.ToUInt64(buf, i * 56);
      return outp;
    }
  }
  // archive file name holding each wanted hash (first archive in the given order wins)
  public static Dictionary<ulong, string> Locate(string[] archives, ulong[] targets) {
    var want = new HashSet<ulong>(targets);
    var res = new Dictionary<ulong, string>();
    foreach (var a in archives) {
      if (res.Count >= want.Count) break;
      ulong[] hs;
      try { hs = Hashes(a); } catch { continue; }
      var name = Path.GetFileName(a);
      foreach (var h in hs) if (want.Contains(h) && !res.ContainsKey(h)) res[h] = name;
    }
    return res;
  }
  public sealed class Overlap { public int Assets; public Dictionary<string, int> Counts; public Dictionary<string, List<ulong>> Samples; }
  // archives sharing resource hashes: per pair "a|b" (names in ordinal order, different labels = owners),
  // how many hashes they share and up to 400 of them; Assets = distinct hashes in all archives
  public static Overlap Overlaps(string[] paths, string[] names, string[] labels) {
    var label = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
    for (int i = 0; i < names.Length; i++) label[names[i]] = labels[i];
    var byHash = new Dictionary<ulong, List<string>>();
    for (int i = 0; i < paths.Length; i++) {
      ulong[] hs;
      try { hs = Hashes(paths[i]); } catch { continue; }
      foreach (var h in hs) {
        List<string> l;
        if (byHash.TryGetValue(h, out l)) { if (!l.Contains(names[i])) l.Add(names[i]); }
        else byHash[h] = new List<string> { names[i] };
      }
    }
    var r = new Overlap { Assets = byHash.Count, Counts = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase), Samples = new Dictionary<string, List<ulong>>(StringComparer.OrdinalIgnoreCase) };
    foreach (var kv in byHash) {
      if (kv.Value.Count < 2) continue;
      var n = kv.Value.ToArray();
      Array.Sort(n, StringComparer.Ordinal);
      for (int i = 0; i < n.Length; i++)
        for (int j = i + 1; j < n.Length; j++) {
          if (string.Equals(label[n[i]], label[n[j]], StringComparison.OrdinalIgnoreCase)) continue;
          var key = n[i] + "|" + n[j];
          int c; r.Counts.TryGetValue(key, out c); r.Counts[key] = c + 1;
          List<ulong> s;
          if (!r.Samples.TryGetValue(key, out s)) r.Samples[key] = s = new List<ulong>();
          if (s.Count < 400) s.Add(kv.Key);
        }
    }
    return r;
  }
}
'@
}

# Resource path hashes from a Cyberpunk .archive (RDAR) index; an unreadable archive has none
function Get-ArchiveHashes([string]$Path) { Add-CpRdarType; try { , [CpRdar]::Hashes($Path) } catch { , [uint64[]]@() } }

function Get-CompatIgnore {
    $f = Join-Path (Get-CpPaths).state 'compat-ignore.json'
    if (Test-Path -LiteralPath $f) { @(Read-JsonFile $f | Where-Object { $_ }) } else { @() }
}
function Set-CompatIgnore([string]$Key, [bool]$On) {
    if (-not $Key) { throw 'Missing issue key' }
    $l = [Collections.Generic.List[string]]::new([string[]]@(Get-CompatIgnore))
    if ($On) { if (-not $l.Contains($Key)) { $l.Add($Key) } } else { [void]$l.Remove($Key) }
    Write-JsonFile (Join-Path (Get-CpPaths).state 'compat-ignore.json') @($l)
    @($l)
}

$script:RiskNames = @('ok', 'low', 'medium', 'high')
function Step-Risk([string]$Risk, [int]$By) {
    $i = [array]::IndexOf($script:RiskNames, $Risk)
    if ($i -lt 0) { $i = 1 }
    $script:RiskNames[[Math]::Max(0, [Math]::Min(3, $i + $By))]
}

# What part of the game a base archive holds, and how much a clash there tends to matter
function Get-ArchiveArea([string]$Name) {
    $n = "$Name".ToLower() -replace '\.archive$', ''
    $a = switch -Regex ($n) {
        'nightcity_gi' { @('world lighting', 'low'); break }
        'nightcity_terrain' { @('terrain', 'low'); break }
        'nightcity' { @('the world map (placed objects, buildings)', 'mid'); break }
        'appearance' { @('character and item looks (models, textures)', 'low'); break }
        'gamedata' { @('game data (quests, scenes, menus, gameplay)', 'high'); break }
        'animation' { @('animations', 'mid'); break }
        'engine' { @('engine and interface resources', 'high'); break }
        'mainmenu' { @('the main menu', 'mid'); break }
        'video' { @('videos', 'low'); break }
        '^lang_.*voice' { @('voice lines', 'low'); break }
        '^lang_' { @('text and translations', 'mid'); break }
        '^audio' { @('sounds and music', 'low'); break }
        'memoryresident' { @('core resources loaded at startup', 'high'); break }
        default { @('other game resources', 'mid') }
    }
    [ordered]@{ label = $(if ($n.StartsWith('ep1_')) { "Phantom Liberty $($a[0])" } else { $a[0] }); sens = $a[1] }
}

# Missing requirements, shared files, asset overlaps, replaced script functions, shared tweak records, outdated script mods,
# author notes; each issue gets a risk (high/medium/low/ok) with the reasons behind it. $Loaded: mod names that loaded cleanly last launch
function Test-ModCompat([hashtable]$Loaded, [hashtable]$NxCache) {
    $game = (Get-CpPaths).game
    $s = Get-State
    $set = Get-CpSettings
    $issues = [Collections.Generic.List[object]]::new()
    $fws = @(Get-Frameworks)
    $fwIds = @($fws | ForEach-Object { [int]$_.nexusId })
    $fwNames = @($fws | ForEach-Object { "$($_.name)" })
    $byName = @{}
    foreach ($m in $s.mods) { $byName[$m.name] = $m }

    $owner = @{}
    foreach ($m in $s.mods) {
        foreach ($f in @($m.files)) {
            $k = "$f".ToLower()
            if (-not $owner.ContainsKey($k)) { $owner[$k] = [Collections.Generic.List[string]]::new() }
            if (-not $owner[$k].Contains($m.name)) { $owner[$k].Add($m.name) }
        }
    }

    # Nexus details first: authors, requirements and descriptions decide how risky an overlap is
    $ids = @($s.mods | Where-Object { $_.modId } | ForEach-Object { [int]$_.modId } | Sort-Object -Unique)
    $installed = [Collections.Generic.HashSet[int]]::new([int[]]$ids)
    $disabledIds = @($s.disabled | Where-Object { $_.modId } | ForEach-Object { [int]$_.modId })
    # these change rarely: kept 30 min ($NxCache: shared by the server's workers, so updates mid-batch ask Nexus nothing)
    # and only mods not in it yet are asked for (saves ~2 s a check)
    if ($null -eq $NxCache) {
        if ($null -eq $script:NxInfo -or ([datetime]::UtcNow - $script:NxInfoAt).TotalMinutes -ge 30) { $script:NxInfo = @{}; $script:NxInfoAt = [datetime]::UtcNow }
        $NxCache = $script:NxInfo
    }
    $more = Get-NexusModInfo @($ids | Where-Object { -not $NxCache.ContainsKey($_) }) 'modId name author updatedAt uploader { name } description modRequirements { nexusRequirements { nodes { modId modName notes externalRequirement } } }'
    foreach ($k in $more.Keys) { $NxCache[$k] = $more[$k] }
    $info = $NxCache
    $nx = { param($name) $m = $byName[$name]; if ($m -and $m.modId) { $info[[int]$m.modId] } else { $null } }
    $plain = @{}
    foreach ($k in $info.Keys) { $plain[$k] = [Net.WebUtility]::HtmlDecode(("$($info[$k].description)" -replace '<br\s*/?>', "`n" -replace '\[/?[a-z\*]+[^\]]{0,60}\]', ' ')) }
    $texts = @{}
    foreach ($m in $s.mods) {
        $c = @($m.name)
        $n = & $nx $m.name
        if ($n) { $c += "$($n.name)"; $c += ("$($n.name)" -split ' [\(\[\-]')[0] }
        $texts[$m.name] = @($c | ForEach-Object { "$_".Trim() } | Where-Object { $_.Length -ge 6 } | Sort-Object -Unique)
    }
    # reasons two managed mods are meant to coexist: same author, one requires the other, one mentions the other
    $relation = {
        param([string]$A, [string]$B)
        $r = [ordered]@{ same = $null; requires = $null; mention = $null }
        $na = & $nx $A; $nb = & $nx $B
        if ($na -and $nb) {
            $wa = @("$($na.author)", "$($na.uploader.name)") | Where-Object { $_ } | ForEach-Object { $_.Trim().ToLower() }
            $wb = @("$($nb.author)", "$($nb.uploader.name)") | Where-Object { $_ } | ForEach-Object { $_.Trim().ToLower() }
            $hit = @($wa | Where-Object { $wb -contains $_ })
            if ($hit) { $r.same = $(if ($na.author) { "$($na.author)" } else { "$($na.uploader.name)" }) }
            foreach ($pair in @(@($na, $nb, $A, $B), @($nb, $na, $B, $A))) {
                $req = @($pair[0].modRequirements.nexusRequirements.nodes | Where-Object { $_ -and [int]$_.modId -eq [int]$pair[1].modId })
                if ($req) { $r.requires = "$($pair[2]) lists $($pair[3]) as a requirement, so it is built to sit on top of it." }
            }
        }
        foreach ($pair in @(@($A, $B), @($B, $A))) {
            $n = & $nx $pair[0]
            if (-not $n -or $r.mention) { continue }
            $txt = $plain[[int]$n.modId]
            foreach ($t in $texts[$pair[1]]) { if ($txt -and $txt.IndexOf($t, [StringComparison]::OrdinalIgnoreCase) -ge 0) { $r.mention = "The page of $($pair[0]) mentions $($pair[1]) (often a compatibility note)."; break } }
        }
        $r
    }
    $kindOf = { param([string]$p) $e = [IO.Path]::GetExtension($p).ToLower(); $leaf = [IO.Path]::GetFileName($p).ToLower()
        if ($leaf -match '^(license|licence|readme|changelog|third_party_licenses|credits)([\._ -].*)?$' -or $e -in '.md', '.txt', '.url', '.pdf', '.png', '.jpg') { 'doc' }
        elseif ($e -in '.dll', '.asi', '.exe') { 'code' } elseif ($e -in '.reds', '.lua') { 'script' } elseif ($e -in '.ini', '.json', '.toml', '.xml', '.yaml', '.yml', '.cfg') { 'config' } else { 'data' } }

    # 1. same file installed by several mods
    # a vanilla backup means the file is a base game file, not a mod's own
    $base = @{}
    foreach ($m in $s.mods) { foreach ($b in @($m.backups)) { $base["$b".ToLower()] = $true } }
    $pairs = @{}
    foreach ($k in $owner.Keys) {
        $o = $owner[$k]
        if ($o.Count -lt 2) { continue }
        $key = (@($o) | Sort-Object) -join '|'
        if (-not $pairs.ContainsKey($key)) { $pairs[$key] = [Collections.Generic.List[string]]::new() }
        $pairs[$key].Add($k)
    }
    foreach ($key in $pairs.Keys) {
        $mods = @($key -split '\|')
        $files = @($pairs[$key])
        $kinds = @($files | ForEach-Object { & $kindOf $_ } | Sort-Object -Unique)
        $why = [Collections.Generic.List[string]]::new()
        $mids = @($mods | ForEach-Object { $m = $byName[$_]; if ($m -and $m.modId) { [int]$m.modId } else { 0 } } | Sort-Object -Unique)
        if ($mids.Count -eq 1 -and $mids[0] -gt 0) { $risk = 'ok'; $why.Add('All of them come from the same Nexus mod (for example a main file plus an optional or update file), which is built to replace these files.') }
        elseif (-not ($kinds | Where-Object { $_ -ne 'doc' })) { $risk = 'ok'; $why.Add('Only documentation such as LICENSE or readme files: nothing the game uses.') }
        elseif ($kinds -contains 'code') { $risk = 'high'; $why.Add('A program file (.dll or .asi) is shared: only the copy installed last runs, so the other mod may lose part of how it works.') }
        elseif (@($files | Where-Object { $base.ContainsKey($_) }).Count) { $risk = 'medium'; $why.Add('A base game file is replaced whole by both (for example r6\config input files): only the copy installed last is used, so the other mod loses all its changes to it, such as its key bindings.') }
        elseif ($kinds -contains 'script') { $risk = 'medium'; $why.Add('A script file is shared: only the copy installed last is used.') }
        elseif ($kinds -contains 'data') { $risk = 'medium'; $why.Add('A game data file is shared: only the copy installed last is used.') }
        else { $risk = 'low'; $why.Add('Only settings files are shared: the copy installed last is used, which usually just changes defaults.') }
        if ($risk -ne 'ok' -and $mods.Count -eq 2) {
            $rel = & $relation $mods[0] $mods[1]
            if ($rel.same) { $risk = Step-Risk $risk -1; $why.Add("Same author ($($rel.same)): the overlap is probably on purpose.") }
        }
        # the copy in use: the mod installed last
        $win = @($mods | Sort-Object { Get-InstallTime $byName[$_] })[-1]
        $issues.Add([ordered]@{ kind = 'files'; level = 'warn'; mods = $mods; risk = $risk; why = @($why); title = "$($mods -join ' and ') install the same file$(if ($files.Count -gt 1) { 's' })"
                detail = "$($files.Count) file(s), e.g. $($files[0]). The copy installed last is the one in use."; files = @($files | Select-Object -First 8); winner = $win })
    }

    # 2. archives replacing the same game assets (load order: alphabetical, first one wins)
    $archives = @(Get-ChildItem -LiteralPath (Join-Path $game 'archive\pc\mod') -Filter *.archive -File -ErrorAction SilentlyContinue)
    $archives += @(Get-ChildItem -LiteralPath (Join-Path $game 'mods') -Recurse -Filter *.archive -File -ErrorAction SilentlyContinue)
    $label = @{}
    foreach ($a in $archives) {
        $rel = [IO.Path]::GetRelativePath($game, $a.FullName).ToLower()
        $label[$a.Name] = if ($owner.ContainsKey($rel)) { $owner[$rel][0] } else { "$($a.Name) (not managed by cpmods)" }
    }
    # shared asset hashes per pair of archives (tens of thousands of hashes: counted in compiled code);
    # lists built by a pipeline: @($archives.Name) of no archives is one empty name, not an empty list
    Add-CpRdarType
    $ovr = [CpRdar]::Overlaps([string[]]@($archives | ForEach-Object FullName), [string[]]@($archives | ForEach-Object Name), [string[]]@($archives | ForEach-Object { $label[$_.Name] }))
    $ov = $ovr.Counts
    $ovH = $ovr.Samples
    # which base game archive each shared asset comes from tells what kind of content the two mods fight over
    $where = @{}
    if ($ovH.Count) {
        $want = [Collections.Generic.HashSet[uint64]]::new()
        foreach ($l in $ovH.Values) { foreach ($x in $l) { [void]$want.Add($x) } }
        $base = @(Get-ChildItem -LiteralPath (Join-Path $game 'archive\pc') -Recurse -Filter *.archive -File -ErrorAction SilentlyContinue | Where-Object { $_.DirectoryName -notlike '*\archive\pc\mod' } | Sort-Object { if ($_.Name -like 'ep1_*') { 1 } else { 0 } }, Name | ForEach-Object FullName)
        try { Add-CpRdarType; $loc = [CpRdar]::Locate([string[]]$base, [uint64[]]@($want)); foreach ($kv in $loc.GetEnumerator()) { $where[$kv.Key] = $kv.Value } } catch { }
    }
    $prefixRx = '^(#+|!+|_+|\d+[\s_\-.]|z{1,3}(?=[A-Z_\-\s])|z{2,})'
    # overlaps you settled with "Let X win": "winner file|loser file"
    $chosen = @{}
    foreach ($x in (Get-LoadOrderRules).Values) { foreach ($o in @($x.over)) { if ($o) { $chosen["$($x.name)|$o"] = $true } } }
    foreach ($key in $ov.Keys) {
        $win, $lose = $key -split '\|'
        $A = $label[$win]; $B = $label[$lose]
        $n = $ov[$key]
        $why = [Collections.Generic.List[string]]::new()
        $risk = if ($n -le 2) { 'low' } elseif ($n -le 40) { 'medium' } else { 'high' }
        $why.Add("$n shared asset$(if ($n -ne 1) { 's' }). $win loads first, so $A wins for $(if ($n -eq 1) { 'it' } else { 'those' }) and $B loses its version.")
        $areas = @{}; $newOnes = 0
        foreach ($x in $ovH[$key]) {
            $an = $where[$x]
            if (-not $an) { $newOnes++; continue }
            $ar = Get-ArchiveArea $an
            $prev = $areas[$ar.label]
            $areas[$ar.label] = @($(if ($prev) { $prev[0] + 1 } else { 1 }), $ar.sens)
        }
        $areaList = @($areas.Keys | Sort-Object { - $areas[$_][0] })
        if ($ovH[$key].Count -and -not $areaList.Count) { $risk = Step-Risk $risk -1; $why.Add('The shared files are not part of the base game: both mods ship the same extra file, often a common resource.') }
        elseif ($areaList.Count) {
            $sens = @($areaList | ForEach-Object { $areas[$_][1] })
            $txt = ($areaList | Select-Object -First 2) -join ' and '
            if ($sens -contains 'high') { $why.Add("They touch $txt, so a quest, scene, menu or gameplay value follows one mod instead of the other.") }
            elseif (-not ($sens | Where-Object { $_ -ne 'low' })) { $risk = Step-Risk $risk -1; $why.Add("They only touch ${txt}: at worst you see one mod's version instead of the other's.") }
            else { $why.Add("They touch ${txt}: objects can look or sit differently than one of the mods intends.") }
        }
        $managed = $byName.ContainsKey($A) -and $byName.ContainsKey($B)
        if ($managed) {
            $rel = & $relation $A $B
            if ($rel.same) { $risk = 'ok'; $why.Add("Same author ($($rel.same)): the overlap is almost certainly on purpose.") }
            if ($rel.requires) { $risk = 'ok'; $why.Add($rel.requires) }
            if ($rel.mention -and $risk -ne 'ok') { $risk = Step-Risk $risk -1; $why.Add($rel.mention) }
        }
        $pref = @($win, $lose | Where-Object { $_ -cmatch $prefixRx })
        if ($pref -and $risk -ne 'ok') { $risk = Step-Risk $risk -1; $why.Add("$($pref[0]) starts with a load-order prefix (#, !, z), a sign the author chose on purpose which one wins.") }
        elseif ($pref) { $why.Add("$($pref[0]) starts with a load-order prefix, so the author chose which one wins.") }
        $pick = [bool]$chosen["$win|$lose"]
        if ($pick) { $risk = 'ok'; $why.Add("You chose $A to win.") }
        $issues.Add([ordered]@{ kind = 'archive'; level = 'warn'; mods = @($A, $B); risk = $risk; why = @($why); winner = $A; chosen = $(if ($pick) { $A } else { $null }); files = @($win, $lose); areas = $areaList
                title = "$A and $B change the same game assets"
                detail = "$n shared asset(s). $win loads first, so $A probably wins for those and $B loses its version of them." })
    }

    # 3. Nexus requirements
    $seen = [Collections.Generic.HashSet[string]]::new()
    foreach ($m in $s.mods | Where-Object { "$($_.source)" -match 'nexus:' }) {
        $n = $info[[int]$m.modId]
        if (-not $n) { continue }
        foreach ($r in @($n.modRequirements.nexusRequirements.nodes)) {
            if (-not $r -or $r.externalRequirement -or -not $r.modId) { continue }
            $rid = [int]$r.modId
            if ($installed.Contains($rid) -or -not $seen.Add("$($m.modId)-$rid")) { continue }
            $notes = "$($r.notes)".Trim()
            $optional = $notes -match '(?i)optional|only (if|for|needed|required)|not required|recommended'
            $lvl = if ($disabledIds -contains $rid) { 'warn' } elseif ($optional) { 'info' } else { 'error' }
            $risk = @{ error = 'high'; warn = 'medium'; info = 'low' }[$lvl]
            $why = switch ($lvl) {
                'error' { 'The mod (or part of it) does not work without it.' }
                'warn' { 'It is installed but switched off.' }
                default { 'The author marks it as optional or only needed for some features.' }
            }
            $det = if ($lvl -eq 'warn') { 'It is installed but disabled.' } elseif ($optional) { "Author note: $notes" } else { 'Not installed. The mod (or part of it) will not work without it.' + $(if ($notes) { " Author note: $notes" } else { '' }) }
            $issues.Add([ordered]@{ kind = 'requirement'; level = $lvl; mods = @($m.name); reqId = $rid; reqName = "$($r.modName)"; risk = $risk; why = @($why); title = "$($m.name) needs $($r.modName)"; detail = $det })
        }
    }

    # 4. two mods replacing the same script function: only one replacement can be active
    $repl = @{}
    $tweakRec = @{}
    # redscript modules present (parents included), for @if(ModuleExists("X")) guards
    $modules = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($d in 'r6\scripts', 'red4ext\plugins') {
        Get-ChildItem -LiteralPath (Join-Path $game $d) -Recurse -Filter *.reds -File -ErrorAction SilentlyContinue | Select-String -Pattern '^\s*module\s+([\w.]+)' -List |
            ForEach-Object { $n = $_.Matches[0].Groups[1].Value; while ($n) { [void]$modules.Add($n); $n = $n -replace '\.?[^.]*$', '' } }
    }
    $guardOn = { param([string]$g) foreach ($c in [regex]::Matches($g, '(!?)\s*ModuleExists\(\s*"([^"]+)"')) { if ($modules.Contains($c.Groups[2].Value) -eq [bool]$c.Groups[1].Value) { return $false } }; $true }
    $guard = '((?:@if\(\s*!?\s*ModuleExists\(\s*"[^"]+"\s*\)\s*\)\s*)*)'
    foreach ($m in $s.mods) {
        foreach ($f in @($m.files)) {
            $fl = "$f".ToLower()
            if ($fl.EndsWith('.reds') -and $fl.StartsWith('r6\scripts\')) {
                try { $txt = [IO.File]::ReadAllText([IO.Path]::Join($game, "$f")) } catch { continue }
                # most script files replace nothing, and the patterns below take ~0.3 s over all of them
                # (PowerShell 7.7 spends ~13 ms per MB of text passed to a .NET method; operators and the text's own methods are free)
                if (-not $txt.Contains('@replace')) { continue }
                $txt = $txt -replace '(?s)/\*.*?\*/', '' -replace '(?m)//.*$', ''
                foreach ($x in [regex]::Matches($txt, $guard + '@replaceMethod\(\s*(\w+)\s*\)\s*(?:(?:public|private|protected|final|static|native|cb|exec|quest|const|importonly)\s+)*func\s+(\w+)')) {
                    if (-not (& $guardOn $x.Groups[1].Value)) { continue }
                    $k = "$($x.Groups[2].Value).$($x.Groups[3].Value)"
                    if (-not $repl[$k]) { $repl[$k] = [Collections.Generic.List[string]]::new() }
                    if (-not $repl[$k].Contains($m.name)) { $repl[$k].Add($m.name) }
                }
                foreach ($x in [regex]::Matches($txt, $guard + '@replaceGlobal\(\s*\)\s*(?:(?:public|private|protected|final|static|native|exec|quest)\s+)*func\s+(\w+)')) {
                    if (-not (& $guardOn $x.Groups[1].Value)) { continue }
                    $k = "$($x.Groups[2].Value)"
                    if (-not $repl[$k]) { $repl[$k] = [Collections.Generic.List[string]]::new() }
                    if (-not $repl[$k].Contains($m.name)) { $repl[$k].Add($m.name) }
                }
            }
            elseif (($fl.StartsWith('r6\tweaks\') -or $fl.StartsWith('red4ext\plugins\')) -and $fl -match '\.(yaml|yml)$') {
                # top-level record names, picked by array operators (a PowerShell line loop takes ~0.5 s for 35k lines of tweaks)
                try { $keys = [IO.File]::ReadAllLines([IO.Path]::Join($game, "$f")) -match '^[A-Za-z_][\w.]*\s*:' -replace '^([A-Za-z_][\w.]*)\s*:.*$', '$1' } catch { continue }
                $mn = $m.name
                foreach ($k in $keys) {
                    $l = $tweakRec[$k]
                    if (-not $l) { $tweakRec[$k] = [Collections.Generic.List[string]]::new([string[]]@($mn)) }
                    elseif (-not $l.Contains($mn)) { $l.Add($mn) }
                }
            }
        }
    }
    $rp = @{}
    foreach ($k in $repl.Keys) { if ($repl[$k].Count -ge 2) { $pk = (@($repl[$k]) | Sort-Object) -join '|'; if (-not $rp[$pk]) { $rp[$pk] = [Collections.Generic.List[string]]::new() }; $rp[$pk].Add($k) } }
    foreach ($pk in $rp.Keys) {
        $mods = @($pk -split '\|'); $fns = @($rp[$pk] | Sort-Object)
        $why = [Collections.Generic.List[string]]::new()
        $why.Add("Both replace $($fns.Count) game function$(if ($fns.Count -gt 1) { 's' }) completely ($(($fns | Select-Object -First 3 | ForEach-Object { "$_()" }) -join ', ')$(if ($fns.Count -gt 3) { ', ...' })). Only one replacement can be active, so one mod loses that change.")
        $risk = 'high'
        if ($mods.Count -eq 2) { $rel = & $relation $mods[0] $mods[1]; if ($rel.same) { $risk = 'low'; $why.Add("Same author ($($rel.same)): probably designed to work together.") } elseif ($rel.mention) { $risk = 'medium'; $why.Add($rel.mention) } }
        $issues.Add([ordered]@{ kind = 'script'; level = 'warn'; mods = $mods; risk = $risk; why = @($why); functions = $fns; title = "$($mods -join ' and ') replace the same script function$(if ($fns.Count -gt 1) { 's' })"
                detail = "Keep the one you care about more, or look for a compatibility patch on Nexus." })
    }

    # 5. tweak files editing the same game database records
    $tp = @{}
    foreach ($k in $tweakRec.Keys) { if ($tweakRec[$k].Count -ge 2) { $pk = (@($tweakRec[$k]) | Sort-Object) -join '|'; if (-not $tp[$pk]) { $tp[$pk] = [Collections.Generic.List[string]]::new() }; $tp[$pk].Add($k) } }
    foreach ($pk in $tp.Keys) {
        $mods = @($pk -split '\|'); $recs = @($tp[$pk] | Sort-Object)
        $risk = if ($recs.Count -gt 25) { 'medium' } else { 'low' }
        $why = [Collections.Generic.List[string]]::new()
        $why.Add("$($recs.Count) shared database entr$(if ($recs.Count -eq 1) { 'y' } else { 'ies' }), e.g. $($recs[0]). When both set the same value, only one wins; added list items are usually merged.")
        if ($mods.Count -eq 2) { $rel = & $relation $mods[0] $mods[1]; if ($rel.same -or $rel.requires) { $risk = 'ok'; $why.Add($(if ($rel.same) { "Same author ($($rel.same))." } else { $rel.requires })) } }
        $issues.Add([ordered]@{ kind = 'tweak'; level = 'info'; mods = $mods; risk = $risk; why = @($why); records = @($recs | Select-Object -First 12); title = "$($mods -join ' and ') edit the same game database entries"
                detail = 'TweakXL applies both; usually fine unless both change the exact same stat.' })
    }

    # 6. script and plugin mods not updated since the current patch
    $epoch = [DateTimeOffset]::FromUnixTimeSeconds([long]$set.patchEpoch).UtcDateTime
    foreach ($m in $s.mods) {
        if (-not $m.modId -or $fwIds -contains [int]$m.modId -or $fwNames -contains $m.name -or "$($m.source)" -notmatch '^nexus:') { continue }
        $n = $info[[int]$m.modId]
        if (-not $n -or -not $n.updatedAt) { continue }
        $upd = try { ([datetimeoffset]"$($n.updatedAt)").UtcDateTime } catch { $null }
        if (-not $upd -or $upd -ge $epoch) { continue }
        $fl = @($m.files | ForEach-Object { "$_".ToLower() })
        $native = [bool]($fl | Where-Object { ($_.StartsWith('red4ext\plugins\') -and $_.EndsWith('.dll')) -or $_.EndsWith('.asi') })
        $code = $native -or [bool]($fl | Where-Object { $_.EndsWith('.reds') -or ($_.StartsWith('bin\x64\plugins\cyber_engine_tweaks\mods\') -and $_.EndsWith('.lua')) })
        if (-not $code) { continue }
        $risk = if ($native) { 'high' } else { 'medium' }
        $why = [Collections.Generic.List[string]]::new()
        $why.Add("Last updated $($upd.ToLocalTime().ToString('d MMM yyyy', [Globalization.CultureInfo]::InvariantCulture)), before $($set.patchLabel) came out.")
        $why.Add($(if ($native) { 'It has a native plugin (.dll): these hook into the game''s code and usually break when the game updates.' } else { 'It runs scripts: many keep working after a patch, some break.' }))
        if ($Loaded -and $Loaded.ContainsKey($m.name)) { $risk = Step-Risk $risk -1; $why.Add('It loaded without errors on your last launch.') }
        $issues.Add([ordered]@{ kind = 'outdated'; level = 'info'; mods = @($m.name); risk = $risk; why = @($why); version = "$($m.version)"; title = "$($m.name) was not updated for $($set.patchLabel)"
                detail = 'Check the Posts and Bugs tabs on its Nexus page if something misbehaves.' })
    }

    # 7. author notes mentioning another installed mod near compatibility words
    $noted = [Collections.Generic.HashSet[string]]::new()
    foreach ($m in $s.mods | Where-Object { "$($_.source)" -match 'nexus:' }) {
        $n = $info[[int]$m.modId]
        if (-not $n -or -not $n.description) { continue }
        $lines = @($plain[[int]$m.modId] -split '[\r\n]+|(?<=[\.!?])\s+') -match '(?i)incompatib|not compatible|conflicts? with|do not use (it |this )?with|don''t use (it |this )?with|(won''t|does not|doesn''t) work with'
        foreach ($line in $lines) {
            foreach ($other in $s.mods) {
                if ($other.name -eq $m.name -or ($other.modId -and [int]$other.modId -eq [int]$m.modId) -or ($other.modId -and $fwIds -contains [int]$other.modId)) { continue }
                # plain loops: a pipeline per sentence and mod cost ~0.5 s and 400 MB a check
                $hit = $false
                foreach ($t in $texts[$other.name]) { if ($line.IndexOf($t, [StringComparison]::OrdinalIgnoreCase) -ge 0) { $hit = $true; break } }
                if (-not $hit -or -not $noted.Add("$($m.name)|$($other.name)")) { continue }
                $q = $line.Trim(); if ($q.Length -gt 280) { $q = $q.Substring(0, 280) + '...' }
                $positive = $q -match '(?i)\b(is|are|now|fully)\s+compatible|works? (fine |well )?with|patch for|compatibility patch'
                $negative = $q -match '(?i)incompatib|not compatible|do not use|don''t use|won''t work|does not work|doesn''t work'
                $risk = if ($positive -and -not $negative) { 'low' } else { 'medium' }
                $why = @("The author of $($m.name) writes about $($other.name) in a sentence about compatibility. Read it to see whether it is a warning or a note that they work together.")
                $issues.Add([ordered]@{ kind = 'note'; level = 'info'; mods = @($m.name, $other.name); risk = $risk; why = $why; title = "The author of $($m.name) mentions $($other.name)"; detail = "`"$q`"" })
            }
        }
    }

    $ign = [Collections.Generic.HashSet[string]]::new([string[]]@(Get-CompatIgnore))
    foreach ($it in $issues) {
        $tail = switch ($it.kind) { 'requirement' { "$($it.reqId)" } 'outdated' { "$($it.version)" } default { '' } }
        $it.key = "$($it.kind)|$((@($it.mods) | Sort-Object) -join '|')|$tail"
        $it.ignored = $ign.Contains($it.key)
    }
    $lo = Get-LoadOrderRules
    [ordered]@{ checked = (Get-Date).ToString('s'); mods = $s.mods.Count; archives = $archives.Count; assets = $ovr.Assets; issues = @($issues); loadOrder = @($lo.Values) }
}
#endregion

#region crash bisect: halve the suspect list each launch until one mod is left
function Get-BisectFile { Join-Path (Get-CpPaths).state 'bisect.json' }
function Get-BisectState { $f = Get-BisectFile; if (Test-Path -LiteralPath $f) { Read-JsonFile $f } else { $null } }
function Save-BisectState($B) { Write-JsonFile (Get-BisectFile) $B }

function Set-ModsEnabled([string[]]$Names, [bool]$On, $Job) {
    $done = 0; $fail = [Collections.Generic.List[string]]::new()
    foreach ($n in @($Names)) {
        if ($Job) { $Job.phase = "$(if ($On) { 'turning on' } else { 'turning off' }) $n"; $Job.total = @($Names).Count; $Job.done = $done }
        try { if ($On) { Enable-InstalledMod -Name $n } else { Disable-InstalledMod -Name $n } }
        catch { $fail.Add("${n}: $($_.Exception.Message)"); Write-Note "troubleshoot: $n $($_.Exception.Message)" }
        $done++
    }
    if ($Job) { $Job.done = $done }
    , $fail
}

function Get-Half($List) { $l = @($List | Sort-Object); $k = [int][Math]::Ceiling($l.Count / 2); @($l[0..($k - 1)]) }

function Start-Bisect([string[]]$Names, $Job) {
    Assert-GameReady
    if (Get-BisectState) { throw 'Troubleshooting is already running. Finish or stop it first.' }
    $s = Get-State
    $fwNames = @(Get-Frameworks | ForEach-Object { "$($_.name)" })
    $ok = @(foreach ($n in @($Names)) {
            $m = $s.mods | Where-Object { $_.name -eq $n } | Select-Object -First 1
            if (-not $m -or $fwNames -contains $m.name -or "$($m.source)" -like 'github:*') { continue }
            if (-not $m.adopted -and -not ($m.archive -and (Test-Path -LiteralPath $m.archive))) { continue }
            $m.name
        })
    $ok = @($ok | Sort-Object -Unique)
    if (-not $ok.Count) { throw 'Pick at least one enabled mod that cpmods can switch off (frameworks and mods without their download stay on).' }
    $brief = try { Get-LaunchBrief } catch { $null }
    $b = [ordered]@{ active = $true; started = (Get-Date).ToString('s'); scope = $ok; suspects = $ok; testing = @(); off = @(); round = 1; phase = 'verify'
        history = @(); culprit = $null; outcome = $null; stepAt = (Get-Date).ToString('s'); baseLog = $(if ($brief) { $brief.log } else { $null }); errors = @()
    }
    Save-BisectState $b
    $fail = Set-ModsEnabled $ok $false $Job
    $b.off = @($ok); $b.errors = @($fail); $b.stepAt = (Get-Date).ToString('s')
    Save-BisectState $b
    "Turned off $($ok.Count) mod(s). Launch the game and report what happened."
}

function Submit-BisectResult([bool]$Ok, $Job) {
    $b = Get-BisectState
    if (-not $b -or $b.phase -eq 'done') { throw 'No troubleshooting step is waiting for a result' }
    Assert-GameReady
    $sus = @($b.suspects); $test = @($b.testing)
    $hist = [Collections.Generic.List[object]]::new([object[]]@($b.history))
    $hist.Add([ordered]@{ round = $b.round; phase = $b.phase; on = $test; off = @($sus | Where-Object { $test -notcontains $_ }); result = $(if ($Ok) { 'ok' } else { 'problem' }); at = (Get-Date).ToString('s') })
    $b.history = @($hist)
    $toOn = @(); $toOff = @()
    if ($b.phase -eq 'verify') {
        if (-not $Ok) { $b.phase = 'done'; $b.outcome = 'notInScope' }
        elseif ($sus.Count -eq 1) { $b.phase = 'done'; $b.outcome = 'found'; $b.culprit = $sus[0] }
        else { $b.testing = @(Get-Half $sus); $toOn = @($b.testing); $b.phase = 'test'; $b.round++ }
    }
    elseif (-not $Ok) {
        # the problem happened with only the tested half on: the half that was off is innocent and comes back
        $toOn = @($sus | Where-Object { $test -notcontains $_ })
        $sus = $test
        if ($sus.Count -le 1) { $b.phase = 'done'; $b.outcome = $(if ($sus.Count) { 'found' } else { 'inconsistent' }); $b.culprit = $(if ($sus.Count) { $sus[0] } else { $null }); $toOff = $sus }
        else { $b.testing = @(Get-Half $sus); $toOff = @($sus | Where-Object { $b.testing -notcontains $_ }); $b.round++ }
        $b.suspects = $sus
    }
    else {
        $sus = @($sus | Where-Object { $test -notcontains $_ })
        $b.suspects = $sus
        if ($sus.Count -eq 0) { $b.phase = 'done'; $b.outcome = 'inconsistent'; $b.testing = @() }
        elseif ($sus.Count -eq 1) { $b.phase = 'done'; $b.outcome = 'found'; $b.culprit = $sus[0]; $b.testing = @() }
        else { $b.testing = @(Get-Half $sus); $toOn = @($b.testing); $b.round++ }
    }
    Save-BisectState $b
    $fail = [Collections.Generic.List[string]]::new()
    if ($toOn.Count) { $fail.AddRange([string[]]@(Set-ModsEnabled $toOn $true $Job)) }
    if ($toOff.Count) { $fail.AddRange([string[]]@(Set-ModsEnabled $toOff $false $Job)) }
    $disNow = @((Get-State).disabled | ForEach-Object { $_.name })
    $b.off = @($b.scope | Where-Object { $disNow -contains $_ })
    if ($b.phase -eq 'done') { $b.testing = @() }
    $b.errors = @($fail); $b.stepAt = (Get-Date).ToString('s')
    $brief = try { Get-LaunchBrief } catch { $null }
    $b.baseLog = $(if ($brief) { $brief.log } else { $null })
    Save-BisectState $b
    switch ($b.outcome) {
        'found' { "Found it: $($b.culprit). It stays off; everything else is back on." }
        'notInScope' { 'The problem happens even with all of them off, so it is not one of these mods.' }
        'inconsistent' { 'The results do not point to a single mod. It may need two mods together, or the problem does not happen every time.' }
        default { "Round $($b.round): $(@($b.suspects).Count) mods left to check. Launch the game again." }
    }
}

function Stop-Bisect([bool]$KeepCulprit, $Job) {
    $b = Get-BisectState
    if (-not $b) { throw 'Troubleshooting is not running' }
    Assert-GameReady
    $s = Get-State
    $dis = @($s.disabled | ForEach-Object { $_.name })
    $back = @($b.scope | Where-Object { $dis -contains $_ -and -not ($KeepCulprit -and $_ -eq $b.culprit) })
    $fail = Set-ModsEnabled $back $true $Job
    if (@($b.history).Count) { try { Add-BisectHistory $b } catch { Write-Note "Troubleshooting history: $($_.Exception.Message)" } }
    Remove-Item -LiteralPath (Get-BisectFile) -Force -ErrorAction SilentlyContinue
    $msg = "Turned $($back.Count) mod(s) back on"
    if ($KeepCulprit -and $b.culprit) { $msg += "; $($b.culprit) stays off" }
    if ($fail.Count) { $msg += ". Problems: $($fail -join '; ')" }
    $msg
}

# finished troubleshooting runs (newest first, 20 kept): what they found or cleared, for the crash comparison
function Get-BisectHistoryFile { Join-Path (Get-CpPaths).state 'bisect-history.json' }
function Get-BisectHistory { $f = Get-BisectHistoryFile; if (Test-Path -LiteralPath $f) { @(Read-JsonFile $f | Where-Object { $_ }) } else { @() } }
function Add-BisectHistory($B) {
    $e = [ordered]@{ started = (ConvertTo-Iso $B.started); ended = (Get-Date).ToString('s'); scope = @($B.scope); rounds = @($B.history).Count
        outcome = $(if ($B.phase -eq 'done') { "$($B.outcome)" } else { 'stopped' }); culprit = $B.culprit
    }
    Write-JsonFile (Get-BisectHistoryFile) @(@($e) + @(Get-BisectHistory) | Select-Object -First 20)
}
#endregion

#region launch journal: the mods on at each launch, to compare launches that crashed with ones that did not
function Get-JournalFile { Join-Path (Get-CpPaths).state 'launches.json' }
function Get-LaunchJournal {
    $f = Get-JournalFile
    $j = if (Test-Path -LiteralPath $f) { try { Read-JsonFile $f } catch { $null } } else { $null }
    if ($j -isnot [Collections.IDictionary]) { $j = [ordered]@{ v = 1; sets = @(); sessions = @() } }
    $j
}
# the game started: which mods are on (none while playing without mods). Each different set of mods is stored once; 400 launches kept
function Add-LaunchRecord {
    $van = Get-VanillaState
    $names = @(if (-not $van) { @((Get-State).mods | ForEach-Object { "$($_.name)" } | Sort-Object -Unique) })
    $j = Get-LaunchJournal
    $sets = [Collections.Generic.List[object]]::new()
    foreach ($x in @($j.sets)) { $sets.Add(@($x)) }
    $key = $names -join "`n"
    $i = -1
    for ($k = 0; $k -lt $sets.Count; $k++) { if ((@($sets[$k]) -join "`n") -eq $key) { $i = $k; break } }
    if ($i -lt 0) { $sets.Add($names); $i = $sets.Count - 1 }
    $ses = [Collections.Generic.List[object]]::new()
    foreach ($x in @($j.sessions)) { if ($x) { $ses.Add($x) } }
    # the last launch ended while cpmods was closed (or the PC went down): its RED4ext log says when, instead of counting it as hours of play
    $prev = if ($ses.Count) { $ses[$ses.Count - 1] } else { $null }
    if ($prev -and -not $prev.end) {
        $m = @(Get-R4Sessions | Where-Object { [Math]::Abs(($_.start - [datetime]$prev.at).TotalMinutes) -le 3 })[-1]
        if ($m) { $prev.end = $(if ($m.exitAt) { $m.exitAt } else { $m.end }).ToString('s') }
    }
    $ses.Add([ordered]@{ at = (Get-Date).ToString('s'); end = $null; set = $i; vanilla = [bool]$van; bisect = [bool](Get-BisectState) })
    if ($ses.Count -gt 400) { $ses.RemoveRange(0, $ses.Count - 400) }
    # only the sets still in use are kept, renumbered
    $map = @{}; $keep = [Collections.Generic.List[object]]::new()
    foreach ($x in $ses) { $o = [int]$x.set; if (-not $map.ContainsKey($o)) { $map[$o] = $keep.Count; $keep.Add($sets[$o]) }; $x.set = $map[$o] }
    Write-JsonFile (Get-JournalFile) ([ordered]@{ v = 1; sets = $keep.ToArray(); sessions = $ses.ToArray() })
}
# the game closed: when the last launch ended
function Close-LaunchRecord {
    $j = Get-LaunchJournal
    $last = @($j.sessions)[-1]
    if (-not $last -or $last.end -or ((Get-Date) - [datetime]$last.at).TotalDays -gt 2) { return }
    $last.end = (Get-Date).ToString('s')
    Write-JsonFile (Get-JournalFile) $j
}
# launches with their mods, the crashes since the first recorded launch and the finished troubleshooting runs
function Get-CrashBlameData {
    $j = Get-LaunchJournal
    $ses = @($j.sessions | Where-Object { $_ })
    $crashes = @()
    if ($ses.Count) {
        $since = ([datetime]$ses[0].at).AddMinutes(-5)
        $n = @(Get-CrashFolders | Where-Object { $_.time -ge $since }).Count
        $crashes = @(Get-CrashList ([Math]::Max(12, [Math]::Min(80, $n))) | Where-Object { [datetime]$_.time -ge $since } | ForEach-Object {
                [ordered]@{ id = $_.id; time = $_.time; kind = $_.kind; strong = @($_.suspects | Where-Object { $_.strong } | ForEach-Object { $_.mod }) } })
    }
    [ordered]@{ sets = @(foreach ($x in @($j.sets)) { , @($x) }); sessions = $ses; crashes = $crashes; bisects = @(Get-BisectHistory) }
}
#endregion

# INI text: the body of [Section], a value in it, and the text with a value set (key or section added when missing)
function Get-IniSection([string]$Text, [string]$Section) { [regex]::Match($Text, "(?ms)^\[$([regex]::Escape($Section))\][^\r\n]*(?:\r?\n|\z)(.*?)(?=^\[|\z)") }
function Get-IniValue([string]$Text, [string]$Section, [string]$Key) {
    $s = Get-IniSection $Text $Section
    if (-not $s.Success) { return $null }
    $m = [regex]::Match($s.Groups[1].Value, "(?m)^$([regex]::Escape($Key))=(.*?)(?=\r?$)")
    if ($m.Success) { $m.Groups[1].Value } else { $null }
}
function Set-IniValue([string]$Text, [string]$Section, [string]$Key, [string]$Value) {
    $nl = if (-not $Text -or $Text.Contains("`r`n")) { "`r`n" } else { "`n" }
    $s = Get-IniSection $Text $Section
    if (-not $s.Success) { return $Text + $(if ($Text -and -not $Text.EndsWith("`n")) { $nl }) + "[$Section]$nl$Key=$Value$nl" }
    $b = $s.Groups[1]
    $m = [regex]::Match($b.Value, "(?m)^$([regex]::Escape($Key))=(.*?)(?=\r?$)")
    if ($m.Success) { $i = $b.Index + $m.Groups[1].Index; return $Text.Substring(0, $i) + $Value + $Text.Substring($i + $m.Groups[1].Length) }
    $pre = $Text.Substring(0, $b.Index + $b.Length)
    $pre + $(if (-not $pre.EndsWith("`n")) { $nl }) + "$Key=$Value$nl" + $Text.Substring($b.Index + $b.Length)
}

# switches cpmods flipped, so they can be put back: state\hooks.json
function Get-HookState { $f = Join-Path (Get-CpPaths).state 'hooks.json'; $j = if ([IO.File]::Exists($f)) { try { Read-JsonFile $f } catch { $null } }; if ($j -is [Collections.IDictionary]) { $j } else { [ordered]@{} } }
function Save-HookState($H) { Write-JsonFile (Join-Path (Get-CpPaths).state 'hooks.json') $H }

# RTSS: a per-game profile in its Profiles folder (admin only); "Application detection level: None" is these keys at 0
$script:RtssKeys = 'EnableHooking', 'HookDirect3D8', 'HookDirect3D9', 'HookDXGI', 'HookDirect3D12', 'HookOpenGL', 'HookVulkan'
function Get-RtssDir {
    if ($env:CPMODS_RTSS) { return $env:CPMODS_RTSS }
    $p = (Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Unwinder\RTSS' -ErrorAction SilentlyContinue).InstallDir
    if ($p -and [IO.Directory]::Exists((Join-Path $p 'Profiles'))) { $p }
}
# $true when RTSS hooks Cyberpunk (its own profile, else the global one), $null when RTSS is not installed
function Get-RtssHooking {
    $d = Get-RtssDir
    if (-not $d) { return $null }
    foreach ($f in 'Cyberpunk2077.exe.cfg', 'Global') {
        $p = Join-Path $d "Profiles\$f"
        if (-not [IO.File]::Exists($p)) { continue }
        $v = Get-IniValue ([IO.File]::ReadAllText($p, [Text.Encoding]::Latin1)) 'Hooking' 'EnableHooking'
        if ($null -ne $v) { return $v -ne '0' }
    }
    $true
}
# writes Cyberpunk's RTSS profile through a Windows admin prompt; RTSS reads it when the game starts
function Set-RtssHooking([bool]$On) {
    $d = Get-RtssDir
    if (-not $d) { throw 'RivaTuner Statistics Server is not installed' }
    $dst = Join-Path $d 'Profiles\Cyberpunk2077.exe.cfg'
    $lat = [Text.Encoding]::Latin1
    # no profile yet: RTSS makes new ones from its global profile too
    $src = if ([IO.File]::Exists($dst)) { $dst } else { Join-Path $d 'Profiles\Global' }
    $t = if ([IO.File]::Exists($src)) { [IO.File]::ReadAllText($src, $lat) } else { '' }
    $hs = Get-HookState
    if (-not $On) {
        if ((Get-IniValue $t 'Hooking' 'EnableHooking') -ne '0') { $hs.rtss = [ordered]@{}; foreach ($k in $script:RtssKeys) { $hs.rtss[$k] = "$(Get-IniValue $t 'Hooking' $k)" } }
        foreach ($k in $script:RtssKeys) { $t = Set-IniValue $t 'Hooking' $k '0' }
    }
    else {
        $g = $(if ([IO.File]::Exists((Join-Path $d 'Profiles\Global'))) { [IO.File]::ReadAllText((Join-Path $d 'Profiles\Global'), $lat) } else { '' })
        foreach ($k in $script:RtssKeys) {
            $v = if ($hs.rtss -and "$($hs.rtss[$k])") { "$($hs.rtss[$k])" } elseif ("$(Get-IniValue $g 'Hooking' $k)") { Get-IniValue $g 'Hooking' $k } else { '1' }
            $t = Set-IniValue $t 'Hooking' $k $v
        }
        $t = Set-IniValue $t 'Hooking' 'EnableHooking' '1'
        $hs.Remove('rtss')
    }
    if ($env:CPMODS_RTSS) { [IO.File]::WriteAllText($dst, $t, $lat) }
    else {
        $tmp = Join-Path ([IO.Path]::GetTempPath()) "cpmods-rtss-$PID.cfg"
        [IO.File]::WriteAllText($tmp, $t, $lat)
        $q = { param($s) "'" + ($s -replace "'", "''") + "'" }
        # copy, then ask a running RTSS to read its profiles again (its own function; ignored if missing)
        $cmd = "`$ErrorActionPreference='Stop'; Copy-Item -LiteralPath $(& $q $tmp) -Destination $(& $q $dst) -Force; try { Add-Type -Namespace Cp -Name Rtss -MemberDefinition '[DllImport(@`"$((Join-Path $d 'RTSSHooks64.dll') -replace "'", "''")`")] public static extern void UpdateProfiles();'; [Cp.Rtss]::UpdateProfiles() } catch { }"
        # the exit code is not checked: the profile is read back below, and the optional reload must not count as a failed copy
        try { [void](Start-Process -FilePath (Get-PwshPath) -ArgumentList '-NoProfile', '-NonInteractive', '-EncodedCommand', ([Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))) -Verb RunAs -WindowStyle Hidden -Wait -PassThru) }
        catch { throw "RTSS was not changed: $(if ($_.Exception.Message -match '(?i)cancel') { 'the Windows admin prompt was closed' } else { $_.Exception.Message })" }
        finally { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }
    }
    if ((Get-RtssHooking) -ne $On) { throw 'RTSS was not changed: its profile did not take the new value' }
    Save-HookState $hs
}

# Game Bar background recording (Settings, Gaming, Captures, "Record what happened")
$script:GameDvrKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\GameDVR'
function Get-GameBarRecording { try { (Get-ItemProperty -LiteralPath $script:GameDvrKey -ErrorAction Stop).HistoricalCaptureEnabled } catch { $null } }

#region overlays and injectors: programs that hook the game, a common cause of crashes at launch and GPU crashes
$script:OverlayProcs = @(
    @('rtss', 'RivaTuner Statistics Server', 'warn', 'Draws its on-screen display by hooking the game. A known cause of crashes at launch and with frame generation (and of a black cpmods window).', 'If the game crashes at launch, switch it off here: cpmods sets Application detection level None for Cyberpunk2077.exe in RTSS.'),
    @('msiafterburner', 'MSI Afterburner', 'info', 'Applies your graphics card overclock, undervolt and fan curve.', 'GPU crashes ("device removed") are often an unstable overclock or undervolt: play once at stock settings to rule it out.'),
    @('discord', 'Discord', 'info', 'Its in-game overlay hooks the game when it is turned on.', 'If the game crashes at launch or stutters, turn the overlay off (Discord settings, Game Overlay).'),
    @('nvidia overlay', 'NVIDIA overlay', 'info', 'The NVIDIA App overlay (Alt+Z) and instant replay hook the game.', 'Usually fine. Turn instant replay off if you see stutter.'),
    @('overwolf', 'Overwolf', 'warn', 'An overlay platform (CurseForge, Outplayed) that hooks games.', 'A common cause of crashes at launch: close it while playing Cyberpunk.'),
    @('medal', 'Medal', 'warn', 'A clip recorder that hooks the game.', 'Close it to rule it out if the game crashes.'),
    @('obs64', 'OBS Studio', 'info', 'Its Game Capture hooks the game (Display Capture does not).', 'Usually fine. Use Display Capture to rule it out.'),
    @('losslessscaling', 'Lossless Scaling', 'info', 'Adds its own scaling and frame generation on top of the game.', 'Do not combine it with the game''s frame generation; close it to rule it out.')
)
# on: hooks the game now; can: how cpmods switches it (rtss, gamebar, file = renamed to .cpmods-off, mod = the mod that installed it), none when empty
function Get-OverlayCheck {
    $out = [Collections.Generic.List[object]]::new()
    $add = { param($id, $name, $where, $level, $what, $fix, $file, $mod, $on = $true, $can = $null) if (-not @($out | Where-Object { $_.id -eq $id }).Count) { $out.Add([ordered]@{ id = $id; name = $name; where = $where; level = $level; what = $what; fix = $fix; file = $file; mod = $mod; on = $on; can = $can }) } }
    $run = @{}
    foreach ($p in [Diagnostics.Process]::GetProcesses()) { $run[$p.ProcessName.ToLower()] = $true; $p.Dispose() }
    foreach ($x in $script:OverlayProcs) {
        if (-not $run[$x[0]]) { continue }
        $rh = if ($x[0] -eq 'rtss') { Get-RtssHooking }
        & $add $x[0] $x[1] 'running' $x[2] $x[3] $x[4] $null $null ($rh -ne $false) $(if ($null -ne $rh) { 'rtss' })
    }
    $gb = Get-GameBarRecording
    if ($gb -eq 1 -or ($gb -eq 0 -and (Get-HookState).gamebar)) { & $add 'gamebar' 'Xbox Game Bar background recording' 'windows' 'info' 'Windows keeps recording the last minutes of play, which costs some performance.' 'Switch it off here, or in Windows settings, Gaming, Captures, "Record what happened".' $null $null ($gb -eq 1) 'gamebar' }
    # files the game loads at start in place of Windows ones: ReShade, Special K, upscaler and frame generation swaps
    $bin = Join-Path (Get-CpPaths).game 'bin\x64'
    $own = (Get-OwnerMaps (Get-State)).file
    $fwn = @{}; foreach ($x in @(Get-Frameworks)) { $fwn["$($x.name)"] = $true }
    foreach ($leaf in 'dxgi.dll', 'd3d11.dll', 'd3d12.dll', 'dinput8.dll', 'dsound.dll', 'version.dll', 'winmm.dll', 'winhttp.dll', 'wininet.dll', 'xinput1_3.dll', 'xinput1_4.dll', 'nvngx.dll', 'OptiScaler.dll', 'dlss-enabler.dll', 'dlssg_to_fsr3_amd_is_better.dll', 'SpecialK64.dll', 'ReShade64.dll') {
        # a file cpmods switched off keeps its place in the list, with its switch off
        $on = $true; $p = Join-Path $bin $leaf
        if (-not [IO.File]::Exists($p)) { $on = $false; $p = "$p.cpmods-off"; if (-not [IO.File]::Exists($p)) { continue } }
        $vi = (Get-Item -LiteralPath $p).VersionInfo
        $tag = "$($vi.ProductName) $($vi.FileDescription)"
        $rel = "bin\x64\$leaf"
        $mod = if ($own.ContainsKey($rel)) { $own[$rel] } else { $null }
        # the loaders of RED4ext (winmm.dll) and Cyber Engine Tweaks (version.dll, an ASI loader) belong there
        if (($mod -and $fwn[$mod]) -or ($leaf -eq 'winmm.dll' -and $tag -match 'RED4ext') -or ($leaf -eq 'version.dll' -and $tag -match '(?i)ASI Loader')) { continue }
        $can = if ($mod) { 'mod' } else { 'file' }
        if ($tag -match 'ReShade') {
            $addons = @(Get-ChildItem -LiteralPath $bin -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in '.addon64', '.addon' } | ForEach-Object { $_.BaseName })
            & $add 'reshade' 'ReShade' 'game' 'warn' "Injects post-processing into the game's rendering ($leaf$(if ($addons.Count) { ", add-ons: $($addons -join ', ')" }))." 'With path tracing or frame generation it is a known source of crashes and glitches. Switch it off to test without it.' $rel $mod $on $can
        }
        elseif ($tag -match 'Special K') { & $add 'specialk' 'Special K' 'game' 'warn' "Injects into the game's rendering for HDR and frame pacing ($leaf)." 'Switch it off once if the game crashes.' $rel $mod $on $can }
        elseif ($tag -match '(?i)OptiScaler' -or $leaf -eq 'OptiScaler.dll') { & $add 'optiscaler' 'OptiScaler' 'game' 'warn' "Replaces the game's upscaler ($leaf)." 'A common source of crashes after a game or driver update: switch it off to test.' $rel $mod $on $can }
        elseif ($tag -match '(?i)DLSS Enabler' -or $leaf -eq 'dlss-enabler.dll') { & $add 'dlssenabler' 'DLSS Enabler' 'game' 'warn' "Swaps the game's frame generation ($leaf)." 'A common source of crashes after a game or driver update: switch it off to test.' $rel $mod $on $can }
        elseif ($leaf -eq 'dlssg_to_fsr3_amd_is_better.dll') { & $add 'fgswap' 'Frame generation swap' 'game' 'warn' "Replaces DLSS frame generation ($leaf$(if ($vi.ProductName) { ": $($vi.ProductName)" }))." 'If crashes started after a game or driver update, switch it off to test.' $rel $mod $on $can }
        else { & $add "dll-$leaf" $(if ($vi.ProductName) { "$($vi.ProductName)" } else { $leaf }) 'game' 'warn' "$leaf is loaded by the game at start in place of the Windows file$(if ($vi.FileDescription) { " ($($vi.FileDescription))" })." 'If you do not know what it is, switch it off to test.' $rel $mod $on $can }
    }
    $out
}
# one switch of the list above; a mod's file goes through the mod (the Library switch), not here
function Set-HookSwitch([string]$Id, [bool]$On) {
    $x = @(Get-OverlayCheck | Where-Object { $_.id -eq $Id })[0]
    if (-not $x) { throw 'That program is not in the list any more: check again' }
    if ([bool]$x.on -eq $On) { return }
    switch ($x.can) {
        'rtss' { Set-RtssHooking $On }
        'gamebar' {
            Set-ItemProperty -LiteralPath $script:GameDvrKey -Name HistoricalCaptureEnabled -Value ([int]$On) -Type DWord
            $hs = Get-HookState; if ($On) { $hs.Remove('gamebar') } else { $hs.gamebar = $true }; Save-HookState $hs
        }
        'file' {
            if ((Get-GameState).running) { throw 'Close the game first: it has the file open' }
            $p = Join-Path (Get-CpPaths).game $x.file
            if (-not $On -and [IO.File]::Exists("$p.cpmods-off")) { throw "An older switched-off copy is in the way: delete or rename $($x.file).cpmods-off in the game folder first" }
            if ($On) { Move-Item -LiteralPath "$p.cpmods-off" -Destination $p } else { Move-Item -LiteralPath $p -Destination "$p.cpmods-off" }
        }
        default { throw "cpmods cannot switch $($x.name)$(if ($x.can -eq 'mod') { ": turn off the mod $($x.mod) instead" })" }
    }
    Write-Note "$($x.name) $(if ($On) { 'switched on' } else { 'switched off' }) for the game"
}
#endregion

#region support bundle: a report to read or hand to an AI (crash-report.md) and a zip with the full logs for a forum post
function Get-LogExcerpt([string]$Path, [int]$Tail = 60, [int]$Errors = 30) {
    $lines = @(Read-SharedLines $Path | Where-Object { $_ })
    $cut = { param($l) if ($l.Length -gt 300) { $l.Substring(0, 300) + ' ...' } else { $l } }
    $out = [Collections.Generic.List[string]]::new()
    if ($lines.Count -gt $Tail) {
        $early = @($lines[0..($lines.Count - $Tail - 1)] | Where-Object { $_ -match '(?i)\b(error|critical|fatal|exception|failed|warn(ing)?)\b' } | Select-Object -Last $Errors)
        if ($early.Count) { $out.Add('(problem lines from earlier in the file)'); foreach ($l in $early) { $out.Add((& $cut $l)) }; $out.Add('(...)') }
        $lines = $lines[($lines.Count - $Tail)..($lines.Count - 1)]
    }
    foreach ($l in $lines) { $out.Add((& $cut $l)) }
    $out -join "`n"
}

# $Kinds: crash kind -> readable name, from the UI
# paths in any user folder (\, \\ as in JSON, /, any case, short 8.3 names) become %USERPROFILE%
function Hide-UserName([string]$Text) { [regex]::Replace($Text, '(?i)\b[a-z]:[\\/]+users[\\/]+[^\\/:*?"<>|\r\n]+', '%USERPROFILE%') }
function New-SupportBundle([string]$CrashId, [string]$Intro, [string[]]$Compat, $Kinds) {
    $g = (Get-CpPaths).game
    $lr = Get-LaunchReport
    $all = @($lr.crashes)
    $c = @($all | Where-Object { $_.id -eq $CrashId })[0]
    if (-not $c -and $CrashId) { $all = @(Get-CrashList 60); $c = @($all | Where-Object { $_.id -eq $CrashId })[0] }
    if (-not $c) { throw 'That crash report is not there any more' }
    $at = [datetime]$c.time
    $root = Get-SafetyDir 'support'
    $dir = Join-Path $root ('crash-' + $at.ToString('yyyyMMdd-HHmmss'))
    if (Test-Path -LiteralPath $dir) { Remove-Item -LiteralPath $dir -Recurse -Force }
    $logDir = Join-Path $dir 'logs'
    [void](New-Item -ItemType Directory -Force -Path $logDir)
    $s = Get-State; $set = Get-CpSettings; $gs = Get-GameState
    $md = [Text.StringBuilder]::new()
    $w = { param([string]$t = '') [void]$md.AppendLine($t) }
    $when = { param($d) if ($d) { ([datetime]$d).ToString('yyyy-MM-dd HH:mm') } else { '?' } }
    $cell = { param($v) ("$v" -replace '\|', '/') }
    $kindOf = { param($k) if ($Kinds -and $Kinds["$k"]) { "$($Kinds["$k"])" } else { "$k" } }
    $fence = '```'
    & $w '# Cyberpunk 2077 crash report'
    & $w
    & $w "Made by cpmods $(Get-CpVersion) on $((Get-Date).ToString('yyyy-MM-dd HH:mm')). It describes one crash of a modded Cyberpunk 2077: what the crash report says, the PC, programs that hook the game, the mods and what changed before the crash, other recent crashes and the end of each log. Read it, paste it into an AI chat, or attach it to a forum post. The zip next to it has the full logs."
    & $w
    if ($Intro) { & $w '## Summary'; & $w; & $w $Intro.Trim(); & $w }
    & $w '## Game and PC'
    & $w
    $so = try { Get-SteamLaunchOptions } catch { $null }
    $os = try { Get-CimInstance Win32_OperatingSystem -ErrorAction Stop } catch { $null }
    $cpu = try { (Get-CimInstance Win32_Processor -ErrorAction Stop | Select-Object -First 1).Name } catch { $null }
    & $w "- Game: Cyberpunk 2077 $($gs.version) (build $($gs.build)), started $(if ($set.launchMode -eq 'direct') { 'directly' } else { 'through Steam' })$(if ($so -and $so.value) { ", Steam launch options: $($so.value)" })"
    & $w "- Mods are checked against patch $($set.patchLabel), released $($set.patchDate)"
    if ($os) { & $w "- Windows: $($os.Caption) $($os.Version), $([Math]::Round($os.TotalVisibleMemorySize / 1MB)) GB of memory" }
    if ($cpu) { & $w "- Processor: $($cpu.Trim())" }
    foreach ($v in @(try { Get-CimInstance Win32_VideoController -ErrorAction Stop } catch { })) { & $w "- Graphics: $($v.Name), driver $($v.DriverVersion)" }
    & $w
    & $w '## Programs that hook the game'
    & $w
    $ov = @(try { Get-OverlayCheck } catch { })
    if ($ov.Count) { foreach ($o in $ov) { & $w "- $($o.name)$(if ($o.where -eq 'running') { ' (running when this report was made)' } elseif ($o.file) { " ($($o.file)$(if ($o.mod) { ", from the mod $($o.mod)" }))" })$(if ($o.on -eq $false) { ', switched off for the game' }): $($o.what)" } }
    else { & $w 'None found: no overlay running when this report was made, no injector in bin\x64.' }
    & $w
    & $w '## This crash (raw data from the crash report)'
    & $w
    # stack frames and loaded plugins as one line each
    $raw = [ordered]@{ kindName = (& $kindOf $c.kind) }
    foreach ($k in @($c.Keys)) { $raw[$k] = $c[$k] }
    $raw.stack = @($c.stack | ForEach-Object { "$($_.module)+$($_.offset)$(if ($_.mod) { " (mod: $($_.mod))" })" })
    $raw.plugins = @($c.plugins | ForEach-Object { "$($_.file)$(if ($_.mod) { " (mod: $($_.mod))" })" })
    & $w ($fence + 'json')
    & $w (ConvertTo-Json -InputObject $raw -Depth 8)
    & $w $fence
    & $w
    & $w '## Other recent crashes'
    & $w
    $others = @($all | Where-Object { $_.id -ne $c.id })
    if ($others.Count) {
        & $w '| When | Kind | After | Where it crashed | Mods named |'
        & $w '|---|---|---|---|---|'
        foreach ($o in $others) {
            $up = if ($null -ne $o.uptime) { "$([Math]::Round([double]$o.uptime / 60)) min" } else { '?' }
            & $w ('| {0} | {1} | {2} | {3} | {4} |' -f (& $when $o.time), (& $kindOf $o.kind), $up, (& $cell $(if ($o.signature) { $o.signature } else { '-' })), (& $cell (@($o.suspects | Where-Object { $_.strong } | ForEach-Object { $_.mod }) -join ', ')))
        }
    }
    else { & $w 'None in the crash folders.' }
    & $w
    & $w '## Last launches (from the RED4ext logs)'
    & $w
    if (@($lr.history).Count) { foreach ($x in @($lr.history)) { & $w "- $(& $when $x.start): $($x.result) after $([Math]::Round([double]$x.seconds / 60)) min, $($x.plugins) RED4ext plugins" } }
    else { & $w 'No launch recorded.' }
    & $w
    & $w "## Mods ($(@($s.mods).Count) on, $(@($s.disabled).Count) off)"
    & $w
    $fw = @{}; foreach ($f in @(Get-Frameworks)) { $fw["$($f.name)"] = $true }
    & $w '| Mod | Version | Type | Nexus id | Installed |'
    & $w '|---|---|---|---|---|'
    foreach ($m in @($s.mods | Sort-Object name)) { & $w ('| {0}{1} | {2} | {3} | {4} | {5} |' -f (& $cell $m.name), $(if ($fw["$($m.name)"]) { ' (framework)' } else { '' }), (& $cell $m.version), ((Get-ModKinds $m.files) -join ', '), $m.modId, (& $when $m.installed)) }
    if (@($s.disabled).Count) { & $w; & $w "Turned off: $((@($s.disabled | ForEach-Object { "$($_.name)" }) | Sort-Object) -join ', ')" }
    & $w
    & $w '## Installed, updated or turned off in the 7 days before the crash'
    & $w
    $chg = @(@($s.mods | Where-Object { $_.installed } | ForEach-Object { [pscustomobject]@{ t = [datetime]$_.installed; what = "installed or updated $($_.name) $($_.version)" } }) + @($s.disabled | Where-Object { $_.disabledAt } | ForEach-Object { [pscustomobject]@{ t = [datetime]$_.disabledAt; what = "turned off $($_.name)" } }) | Where-Object { $_.t -le $at -and $_.t -ge $at.AddDays(-7) } | Sort-Object t -Descending)
    if ($chg.Count) { foreach ($x in $chg) { & $w "- $(& $when $x.t): $($x.what)" } } else { & $w 'Nothing.' }
    if (@($Compat).Count) { & $w; & $w '## Compatibility check (cpmods)'; & $w; foreach ($x in @($Compat)) { & $w "- $x" } }
    $ls = $lr.session
    $latest = $ls -and $ls.start -and [datetime]$ls.start -le $at.AddSeconds(10) -and @($all | Where-Object { [datetime]$_.time -gt $at }).Count -eq 0
    if ($latest -and (@($lr.issues).Count -or @($lr.mods | Where-Object { $_.status -in 'error', 'warn' }).Count)) {
        & $w; & $w '## What the mod logs said at that launch'; & $w
        foreach ($i in @($lr.issues)) { & $w "- $($i.title)$(if ($i.detail) { ": $($i.detail)" })" }
        foreach ($m in @($lr.mods | Where-Object { $_.status -in 'error', 'warn' })) { & $w "- $($m.name): $((@($m.notes) | ForEach-Object { $_.text }) -join ' / ')" }
    }
    # logs: the end of each in the report, the whole files in the zip
    $files = [Collections.Generic.List[string]]::new()
    $r4 = @(Get-R4Sessions | Where-Object { $_.start -le $at.AddSeconds(10) } | Sort-Object start)[-1]
    if ($r4) { $files.Add((Join-Path $g "red4ext\logs\$($r4.log)")) }
    foreach ($x in 'bin\x64\plugins\cyber_engine_tweaks\cyber_engine_tweaks.log', 'bin\x64\plugins\cyber_engine_tweaks\scripting.log', 'r6\logs\redscript_rCURRENT.log') { $files.Add((Join-Path $g $x)) }
    if ($r4) { $pl = Read-PluginLogs $r4.start $at.AddMinutes(1); foreach ($x in $pl) { $files.Add($x.path) } }
    if ($c.acr -and $c.acr.log) { $files.Add((Join-Path $g $c.acr.log)) }
    $cd = if ($c.source -eq 'game') { Join-Path (Get-GameLocations).crashes $c.id } else { $null }
    if ($cd -and (Test-Path -LiteralPath $cd)) { foreach ($x in @(Get-ChildItem -LiteralPath $cd -File | Where-Object { $_.Extension -in '.txt', '.json', '.log' })) { $files.Add($x.FullName) } }
    & $w
    & $w '## Logs'
    & $w
    & $w "The end of each log, with problem lines from earlier in it.$(if (-not $latest) { ' Careful: the mod logs below are from the latest launch, which came after this crash.' })"
    foreach ($f in $files) {
        if (-not (Test-Path -LiteralPath $f -PathType Leaf)) { continue }
        $rel = Get-RelGamePath $f
        $name = if ($rel) { $rel } else { 'crash report\' + [IO.Path]::GetFileName($f) }
        & $w; & $w "### $name"; & $w; & $w $fence; & $w (Get-LogExcerpt $f); & $w $fence
        # the Windows user name stays out of the report and the zip; the crash dump is left out (binary, it cannot be cleaned)
        try { [IO.File]::WriteAllText((Join-Path $logDir ($name -replace '[\\/:]', '_')), (Hide-UserName (Read-SharedText $f)), [Text.UTF8Encoding]::new($false)) } catch { }
    }
    $mdPath = Join-Path $dir 'crash-report.md'
    [IO.File]::WriteAllText($mdPath, (Hide-UserName $md.ToString()), [Text.UTF8Encoding]::new($false))
    Copy-Item -LiteralPath $mdPath -Destination $logDir
    $zip = Join-Path $dir 'crash-logs.zip'
    Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::CreateFromDirectory($logDir, $zip)
    Remove-Item -LiteralPath $logDir -Recurse -Force
    # the newest 10 reports are kept (by when they were made: the folder name is the crash time)
    @(Get-ChildItem -LiteralPath $root -Directory | Sort-Object LastWriteTime -Descending | Select-Object -Skip 10) | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue }
    Write-Note "Crash report for $($c.id) saved: $dir"
    [ordered]@{ dir = $dir; report = $mdPath; zip = $zip }
}
#endregion

Export-ModuleMember -Function *
