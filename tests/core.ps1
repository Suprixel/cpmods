# Backend self-check in a throwaway copy of the app pointed at a fake game folder (never the real one).
# Run from the app folder: pwsh -NoProfile -File tests\core.ps1   Touches nothing outside a temp folder.
$ErrorActionPreference = 'Stop'
$Sb = Join-Path ([IO.Path]::GetTempPath()) "cpmods-core-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
$g = Join-Path $Sb 'game'
$env:CPMODS_CONFIG = Join-Path $Sb 'config'; $env:CPMODS_SAVES = Join-Path $Sb 'savedgames'
$script:fails = 0; $script:passes = 0
function Check([bool]$Ok, [string]$Msg) { if ($Ok) { $script:passes++ } else { $script:fails++; Write-Host "FAIL: $Msg" -ForegroundColor Red } }
try {
    New-Item -ItemType Directory -Force "$Sb\lib", "$g\bin\x64", "$g\r6\config", "$g\archive\pc\content", "$g\engine\config\base", "$Sb\src" | Out-Null
    Copy-Item (Join-Path (Split-Path $PSScriptRoot) 'lib\*.psm1') "$Sb\lib"
    @{ gamePath = $g; nexusGame = 'cyberpunk2077'; steamManifest = '' } | ConvertTo-Json | Set-Content "$Sb\config.json"
    '[]' | Set-Content "$Sb\frameworks.json"
    'exe' | Set-Content "$g\bin\x64\Cyberpunk2077.exe"
    'VANILLA' | Set-Content "$g\r6\config\inputUserMappings.xml" -NoNewline
    'CETLOADER' | Set-Content "$g\bin\x64\version.dll"; 'R4LOADER' | Set-Content "$g\bin\x64\winmm.dll"
    "[Scripts]`nEnableCompilation = `"true`"" | Set-Content "$g\engine\config\base\scripts.ini"

    function New-TestMod([string]$Name, [hashtable]$Files) {
        $d = Join-Path $Sb "src\$Name"
        foreach ($k in $Files.Keys) { $p = Join-Path $d $k; New-Item -ItemType Directory -Force (Split-Path $p) | Out-Null; Set-Content -LiteralPath $p -Value $Files[$k] -NoNewline }
        $z = Join-Path $Sb "src\$Name.zip"
        Compress-Archive -Path "$d\*" -DestinationPath $z -Force
        $z
    }
    $zA = New-TestMod 'ModA' @{ 'r6\config\inputUserMappings.xml' = 'A'; 'archive\pc\mod\aaa.archive' = 'A-arch'; 'r6\scripts\ModA\a.reds' = 'module ModA' }
    $zB = New-TestMod 'ModB' @{ 'r6\config\inputUserMappings.xml' = 'B'; 'archive\pc\mod\bbb.archive' = 'B-arch' }
    $zD = New-TestMod 'ModD' @{ 'archive\pc\mod\zzz.archive' = 'D' }
    $zE = New-TestMod 'ModE' @{ 'archive\pc\mod\mmm.archive' = 'E' }
    $zF = New-TestMod 'ModF' @{ 'bin\x64\plugins\cyber_engine_tweaks\mods\ModF\init.lua' = 'lua'; 'bin\x64\plugins\cyber_engine_tweaks\mods\ModF\config.json' = '{"v":1}' }
    $zG = New-TestMod 'ModG' @{ 'init.lua' = 'lua'; 'settings.json' = '{}' }

    Import-Module "$Sb\lib\cpmods.psm1", "$Sb\lib\cpinsight.psm1", "$Sb\lib\cpsafety.psm1" -Force -DisableNameChecking
    Set-CpContext 'sandbox' $true
    if ((Get-CpPaths).game -ne $g) { throw "sandbox not isolated: $((Get-CpPaths).game)" }

    $cont = { param($rel) $p = Join-Path $g $rel; if (Test-Path -LiteralPath $p) { Get-Content -LiteralPath $p -Raw } else { '<missing>' } }
    $mod = { param($n) (Get-State).mods | Where-Object { $_.name -eq $n } | Select-Object -First 1 }
    $meta = { param($n) [ordered]@{ name = $n; version = '1'; source = 'manual' } }
    $cfgRel = 'r6\config\inputUserMappings.xml'

    Write-Host '--- T1-T5: ask, keep, removal hands the file to the waiting mod, vanilla comes back last'
    Install-ModArchive $zA (& $meta 'ModA') | Out-Null
    Check ((& $cont $cfgRel) -eq 'A') 'T1 A installed its copy'
    Check (@((& $mod 'ModA').backups) -contains $cfgRel) 'T1 A kept the vanilla backup'
    Start-Sleep -Milliseconds 1100
    $r = Install-ModArchive $zB (& $meta 'ModB') -Ask
    Check ([bool]$r.conflict -and $r.conflict[0].path -eq $cfgRel -and $r.conflict[0].owners -contains 'ModA') 'T2 ask returns the conflict'
    Check (-not (& $mod 'ModB')) 'T2 nothing installed while asking'
    Install-ModArchive $zB (& $meta 'ModB') -OnConflict keep | Out-Null
    Check ((& $cont $cfgRel) -eq 'A') 'T3 keep left the copy of A'
    Check (@((& $mod 'ModB').keepOthers) -contains $cfgRel -and @((& $mod 'ModB').files) -notcontains $cfgRel) 'T3 B records the kept file'
    Check ((& $cont 'archive\pc\mod\bbb.archive') -eq 'B-arch') 'T3 B installed its other files'
    Remove-InstalledMod 'ModA'
    Check ((& $cont $cfgRel) -eq 'B') 'T4 removing A puts in the copy of B'
    Check (@((& $mod 'ModB').files) -contains $cfgRel -and -not @((& $mod 'ModB').keepOthers).Count) 'T4 B owns it now'
    Check (@((& $mod 'ModB').backups) -contains $cfgRel) 'T4 vanilla backup moved to B'
    Remove-InstalledMod 'ModB'
    Check ((& $cont $cfgRel) -eq 'VANILLA') 'T5 vanilla restored at the end'

    Write-Host '--- T6: overwrite keeps the replaced copy; removing the top mod puts it back without the archive'
    Install-ModArchive $zA (& $meta 'ModA') | Out-Null; Start-Sleep -Milliseconds 1100
    Install-ModArchive $zB (& $meta 'ModB') -OnConflict overwrite | Out-Null
    Check ((& $cont $cfgRel) -eq 'B') 'T6 B on top'
    Check (@((& $mod 'ModB').under | Where-Object { $_.path -eq $cfgRel -and $_.owner -eq 'ModA' }).Count -eq 1) 'T6 under copy recorded'
    Rename-Item $zA "$zA.hidden"   # proves the copy comes from the saved one, not the download
    Remove-InstalledMod 'ModB'
    Rename-Item "$zA.hidden" $zA
    Check ((& $cont $cfgRel) -eq 'A') 'T6 copy of A back without its download'
    Remove-InstalledMod 'ModA'
    Check ((& $cont $cfgRel) -eq 'VANILLA') 'T6 vanilla at the end'

    Write-Host '--- T7: removing the mod underneath keeps the top copy and passes the vanilla backup up'
    Install-ModArchive $zA (& $meta 'ModA') | Out-Null; Start-Sleep -Milliseconds 1100
    Install-ModArchive $zB (& $meta 'ModB') | Out-Null
    Remove-InstalledMod 'ModA'
    Check ((& $cont $cfgRel) -eq 'B') 'T7 copy of B stays'
    Check (@((& $mod 'ModB').backups) -contains $cfgRel) 'T7 vanilla backup moved to B'
    Remove-InstalledMod 'ModB'
    Check ((& $cont $cfgRel) -eq 'VANILLA') 'T7 vanilla at the end'

    Write-Host '--- T8: load order rename survives an update and can be undone'
    Install-ModArchive $zD (& $meta 'ModD') | Out-Null
    Install-ModArchive $zE (& $meta 'ModE') | Out-Null
    $n = Set-ArchiveWinner 'zzz.archive' 'mmm.archive'
    Check ($n -eq '!zzz.archive' -and (Test-Path "$g\archive\pc\mod\!zzz.archive") -and -not (Test-Path "$g\archive\pc\mod\zzz.archive")) 'T8 renamed with !'
    Check (@((& $mod 'ModD').files) -contains 'archive\pc\mod\!zzz.archive') 'T8 tracked under the new name'
    Install-ModArchive $zD ([ordered]@{ name = 'ModD'; version = '2'; source = 'manual' }) | Out-Null
    Check ((Test-Path "$g\archive\pc\mod\!zzz.archive") -and -not (Test-Path "$g\archive\pc\mod\zzz.archive")) 'T8 update keeps the new name'
    $n2 = Set-ArchiveWinner '!zzz.archive' '!!!x.archive'
    Check ($n2 -eq '!!!!zzz.archive') 'T8 more ! when the loser starts with !'
    [void](Reset-ArchiveName '!!!!zzz.archive')
    Check ((Test-Path "$g\archive\pc\mod\zzz.archive") -and @((& $mod 'ModD').files) -contains 'archive\pc\mod\zzz.archive' -and -not (Get-LoadOrderRules).Count) 'T8 undo restores the name'

    Write-Host '--- T9: restore points'
    $p = Save-RestorePoint 'manual' 'test'
    Disable-InstalledMod 'ModD'
    Install-ModArchive $zA (& $meta 'ModA') | Out-Null
    $plan = Get-RestorePlan $p.id
    Check ($plan.off -contains 'ModA' -and $plan.on -contains 'ModD' -and $plan.same -eq 1) "T9 plan off/on/same: $($plan | ConvertTo-Json -Compress -Depth 4)"
    [void](Invoke-RestorePoint $p.id)
    $st = Get-State
    Check (-not ($st.mods | Where-Object name -eq 'ModA') -and ($st.disabled | Where-Object name -eq 'ModA') -and ($st.mods | Where-Object name -eq 'ModD')) 'T9 back to the point (A off, D on)'
    Check (@(Get-RestorePoints | Where-Object { $_.label -like 'Before going back*' }).Count -eq 1) 'T9 point made before going back'
    $plan2 = Get-RestorePlan $p.id
    Check (-not $plan2.off.Count -and -not $plan2.on.Count -and -not $plan2.install.Count -and -not $plan2.version.Count) 'T9 nothing left to change'

    Write-Host '--- T10: save backups and exact restore'
    $sv = Join-Path $Sb 'saves'
    foreach ($i in 1..3) { New-Item -ItemType Directory -Force "$sv\ManualSave-$i" | Out-Null; "save$i" | Set-Content "$sv\ManualSave-$i\sav.dat" -NoNewline; 'meta' | Set-Content "$sv\ManualSave-$i\metadata.9.json" }
    [void](Save-CpSettings @{ saveKeep = 1 })
    $b1 = Backup-Saves 'test' $sv
    Check ($b1 -and @($b1.saves).Count -eq 3) 'T10 copied 3 saves'
    'changed' | Set-Content "$sv\ManualSave-2\sav.dat" -NoNewline; 'junk' | Set-Content "$sv\ManualSave-2\extra.tmp"
    [void](Restore-Saves $b1.id @('ManualSave-2') $sv)
    Check ((Get-Content "$sv\ManualSave-2\sav.dat" -Raw) -eq 'save2' -and -not (Test-Path "$sv\ManualSave-2\extra.tmp")) 'T10 exact copy back'
    $all = @(Get-SaveBackups)
    Check (@($all | Where-Object { $_.reason -like 'Before restoring*' }).Count -eq 1 -and @($all | Where-Object { $_.id -eq $b1.id }).Count -eq 1) 'T10 current copy saved first, source kept despite keep=1'
    $pre = $all | Where-Object { $_.reason -like 'Before restoring*' }
    Check ((Get-Content (Join-Path (Get-SavesBackupDir) "$($pre.id)\ManualSave-2\sav.dat") -Raw) -eq 'changed') 'T10 the replaced save is in the before copy'
    Check (-not (Test-SaveBackupDue)) 'T10 setup unchanged since the full copy: no new copy due'
    Disable-InstalledMod 'ModE'
    [void](Restore-Saves $b1.id @('ManualSave-2') $sv)
    Check (Test-SaveBackupDue) 'T10 mods changed, then a save restored: the full copy is still due'
    Enable-InstalledMod 'ModE'

    Write-Host '--- T44: a save that did not change is linked to the older copy, not copied again'
    [void](Save-CpSettings @{ saveKeep = 5 })
    $bd = Get-SavesBackupDir
    $b2 = Backup-Saves 'test2' $sv
    'new3' | Set-Content "$sv\ManualSave-3\sav.dat" -NoNewline
    $b3 = Backup-Saves 'test3' $sv
    Check ((Get-Item "$bd\$($b3.id)\ManualSave-1\sav.dat").LinkType -eq 'HardLink' -and (Get-Content "$bd\$($b3.id)\ManualSave-1\sav.dat" -Raw) -eq 'save1') 'T44 unchanged save: linked'
    Check (-not (Get-Item "$bd\$($b3.id)\ManualSave-3\sav.dat").LinkType -and (Get-Content "$bd\$($b3.id)\ManualSave-3\sav.dat" -Raw) -eq 'new3' -and (Get-Content "$bd\$($b2.id)\ManualSave-3\sav.dat" -Raw) -eq 'save3') 'T44 changed save: its own copy, the older copy untouched'
    Remove-SaveBackup $b2.id
    Check ((Get-Content "$bd\$($b3.id)\ManualSave-1\sav.dat" -Raw) -eq 'save1' -and @(Get-ChildItem "$bd\$($b3.id)" -Recurse -File).Count -eq 7) 'T44 deleting the older copy leaves the newer one whole'
    [void](Restore-Saves $b3.id @('ManualSave-1') $sv)
    Check ((Get-Content "$sv\ManualSave-1\sav.dat" -Raw) -eq 'save1' -and -not (Get-Item "$sv\ManualSave-1\sav.dat").LinkType) 'T44 a restored save is a file of its own, never a link'

    Write-Host '--- T11: mod settings backups'
    Install-ModArchive $zF (& $meta 'ModF') | Out-Null
    $cet = "$g\bin\x64\plugins\cyber_engine_tweaks\mods\ModF"
    '{"user":1}' | Set-Content "$cet\settings.json" -NoNewline
    Start-Sleep -Milliseconds 200
    (Get-Item "$cet\config.json").LastWriteTime = (Get-Date).AddMinutes(5); '{"v":2}' | Set-Content "$cet\config.json" -NoNewline; (Get-Item "$cet\config.json").LastWriteTime = (Get-Date).AddMinutes(5)
    $files = @(Get-ModSettingsFiles)
    Check (@($files | Where-Object { $_.path -like '*ModF\settings.json' -and -not $_.tracked }).Count -eq 1) 'T11 untracked settings found'
    Check (@($files | Where-Object { $_.path -like '*ModF\config.json' -and $_.tracked }).Count -eq 1) 'T11 edited config found'
    Check (-not @($files | Where-Object { $_.path -like '*init.lua' }).Count) 'T11 untouched mod files skipped'
    $bk = Backup-ModSettings 'manual' 'test'
    '{"user":99}' | Set-Content "$cet\settings.json" -NoNewline
    $pv = Restore-ModSettings $bk.id -Preview
    Check (@($pv.write).Count -eq 2 -and -not @($pv.skip).Count) "T11 preview writes 2: $($pv | ConvertTo-Json -Compress -Depth 4)"
    [void](Restore-ModSettings $bk.id)
    Check ((Get-Content "$cet\settings.json" -Raw) -eq '{"user":1}') 'T11 settings restored'
    Install-ModArchive $zF ([ordered]@{ name = 'ModF'; version = '2'; source = 'manual' }) | Out-Null
    $pv2 = Restore-ModSettings $bk.id -Preview
    Check (@($pv2.skip | Where-Object { $_.path -like '*config.json' -and $_.why -like '*changed from 1 to 2*' }).Count -eq 1) 'T11 edited config of an updated mod is skipped'
    $zip = Join-Path (Get-SettingsBackupDir) "$($bk.id).zip"
    $imp = Import-ModSettings ([Convert]::ToBase64String([IO.File]::ReadAllBytes($zip)))
    Check ((@(Get-SettingsBackups) | Where-Object id -eq $imp.id).kind -eq 'imported') 'T11 import marked as imported'
    Check (-not (Test-SettingsPath '..\x.json') -and -not (Test-SettingsPath 'C:\x.json') -and -not (Test-SettingsPath 'bin\x64\evil.dll') -and (Test-SettingsPath 'red4ext\plugins\a\b.ini')) 'T11 path guard'
    Check (-not (Test-SettingsPath 'red4ext\plugins\ArchiveXL\ArchiveXL.dll') -and -not (Test-SettingsPath 'bin\x64\plugins\cyber_engine_tweaks\x.asi')) 'T11 programs are never settings'

    Write-Host '--- T12: launch without mods (park and bring back)'
    New-Item -ItemType Directory -Force "$g\red4ext\plugins\X", "$g\bin\x64\plugins" | Out-Null
    'dll' | Set-Content "$g\red4ext\plugins\X\x.dll"; 'asi' | Set-Content "$g\bin\x64\plugins\cet.asi"; 'reshade' | Set-Content "$g\bin\x64\dxgi.dll"
    Install-ModArchive $zB (& $meta 'ModB') -OnConflict overwrite | Out-Null   # base file replaced by B (vanilla backup with B)
    Check ((& $cont $cfgRel) -eq 'B') 'T12 setup B on base file'
    New-Item -ItemType Directory -Force $env:CPMODS_CONFIG | Out-Null; 'MINE' | Set-Content "$env:CPMODS_CONFIG\UserSettings.json"
    [void](Start-VanillaSession)
    'RESET BY THE GAME' | Set-Content "$env:CPMODS_CONFIG\UserSettings.json"
    Check (-not (Test-Path "$g\archive\pc\mod") -and -not (Test-Path "$g\red4ext") -and -not (Test-Path "$g\bin\x64\plugins") -and -not (Test-Path "$g\bin\x64\version.dll") -and -not (Test-Path "$g\engine\config\base\scripts.ini") -and -not (Test-Path "$g\bin\x64\dxgi.dll")) 'T12 mod folders, loaders and DLL injectors (ReShade) set aside'
    Check ((& $cont $cfgRel) -eq 'VANILLA') 'T12 original base file in place'
    $threw = $false; try { Install-ModArchive $zE (& $meta 'ModE') | Out-Null } catch { $threw = $_.Exception.Message -like '*set aside*' }
    Check $threw 'T12 installs blocked while mods are set aside'
    [void](Restore-VanillaSession)
    Check ((Test-Path "$g\archive\pc\mod\bbb.archive") -and (Test-Path "$g\red4ext\plugins\X\x.dll") -and (Test-Path "$g\bin\x64\plugins\cet.asi") -and (Test-Path "$g\bin\x64\version.dll") -and (Test-Path "$g\engine\config\base\scripts.ini") -and (Test-Path "$g\bin\x64\dxgi.dll")) 'T12 everything back'
    Check ((& $cont $cfgRel) -eq 'B') 'T12 mod copy of the base file back'
    Check (-not (Test-Path "$g\_cpmods_vanilla") -and -not (Get-VanillaState)) 'T12 park folder and journal gone'
    Check ((Get-Content "$env:CPMODS_CONFIG\UserSettings.json" -Raw).Trim() -eq 'MINE' -and -not (Test-Path "$Sb\state\vanilla-usersettings.json")) 'T12 the game settings from before the launch are back'

    Write-Host '--- T13: a failed park puts everything back'
    $lock = [IO.File]::Open("$g\red4ext\plugins\X\x.dll", 'Open', 'Read', 'None')
    try { $err = $null; try { [void](Start-VanillaSession) } catch { $err = $_.Exception.Message } } finally { $lock.Dispose() }
    Check ($err -like '*put back*') "T13 error says it was put back: $err"
    Check ((Test-Path "$g\archive\pc\mod\bbb.archive") -and (Test-Path "$g\bin\x64\version.dll") -and -not (Get-VanillaState)) 'T13 nothing left set aside'

    Write-Host '--- T14: a CET mod zipped without a folder: named after the mod, preview and install agree'
    Copy-Item $zG (Get-CpPaths).downloads
    $prev = @((Get-DownloadPreview 'ModG.zip' '' 'Night Mode').files | ForEach-Object { $_.path } | Sort-Object)
    Install-ModArchive $zG (& $meta 'Night Mode') | Out-Null
    $inst = @((& $mod 'Night Mode').files | Sort-Object)
    Check ($inst -contains 'bin\x64\plugins\cyber_engine_tweaks\mods\Night Mode\init.lua') "T14 installed in mods\Night Mode: $($inst -join ', ')"
    Check (($prev -join '|') -eq ($inst -join '|')) "T14 preview matches the install: $($prev -join ', ')"
    Install-ModArchive $zG ([ordered]@{ name = 'Night Mode'; version = '2'; source = 'manual' }) | Out-Null
    Check ((@((& $mod 'Night Mode').files | Sort-Object) -join '|') -eq ($inst -join '|')) 'T14 an update keeps the same folder'

    Write-Host '--- T15: a base game file whose saved original is gone is kept, never deleted'
    Remove-Item (Join-Path (Get-CpPaths).root "backup\ModB\$cfgRel") -Force
    Remove-InstalledMod 'ModB'
    Check ((& $cont $cfgRel) -eq 'B') 'T15 the file stays (the copy of B) instead of being deleted'

    Write-Host '--- T16: the window C# (title bar, taskbar ID) compiles; a typo would silently drop both'
    $ast = [Management.Automation.Language.Parser]::ParseFile((Join-Path (Split-Path $PSScriptRoot) 'lib\cpwindow.ps1'), [ref]$null, [ref]$null)
    Add-Type -TypeDefinition $ast.Find({ param($n) $n -is [Management.Automation.Language.AssignmentStatementAst] -and "$($n.Left)" -eq '$frameSrc' }, $true).Right.Expression.Value
    Check (('CpFrame' -as [type]) -and ('CpAppId' -as [type])) 'T16 CpFrame and CpAppId compile'

    Write-Host '--- T17: troubleshooting finds the mod behind a problem and turns the others back on'
    $ks = foreach ($k in 'K1', 'K2', 'K3', 'K4') { Install-ModArchive (New-TestMod $k @{ "archive\pc\mod\$k.archive" = $k }) (& $meta $k) | Out-Null; $k }
    [void](Start-Bisect -Names $ks)
    # each "launch" has the problem only while K3 is on
    for ($i = 0; $i -lt 6 -and (Get-BisectState).phase -ne 'done'; $i++) { [void](Submit-BisectResult -Ok (-not ((Get-State).mods | Where-Object name -eq 'K3'))) }
    $b = Get-BisectState; $on = @((Get-State).mods | ForEach-Object { $_.name })
    Check ($b.outcome -eq 'found' -and $b.culprit -eq 'K3') "T17 found K3: $($b.outcome) $($b.culprit)"
    Check ($on -contains 'K1' -and $on -contains 'K2' -and $on -contains 'K4' -and $on -notcontains 'K3') "T17 the others are on, K3 off: $($on -join ', ')"
    $err = try { [void](Invoke-RestorePoint (Save-RestorePoint 'manual' 'T17').id); '' } catch { $_.Exception.Message }
    Check ($err -like 'Troubleshooting is running*') "T17 going back to a restore point waits until troubleshooting ends: $err"
    [void](Stop-Bisect -KeepCulprit $true)
    Check (-not (Get-BisectState) -and ((Get-State).disabled | Where-Object name -eq 'K3')) 'T17 finished, K3 stays off'

    Write-Host '--- T18: turning a mod back on asks when another mod has its files now'
    $shared = 'r6\config\shared.xml'
    Install-ModArchive (New-TestMod 'ModP' @{ $shared = 'P' }) (& $meta 'ModP') | Out-Null
    Disable-InstalledMod 'ModP'
    Install-ModArchive (New-TestMod 'ModQ' @{ $shared = 'Q' }) (& $meta 'ModQ') | Out-Null
    $r = Enable-InstalledMod 'ModP' -Ask
    Check ($r.conflict -and (& $cont $shared) -eq 'Q' -and ((Get-State).disabled | Where-Object name -eq 'ModP')) 'T18 asks and changes nothing'
    Check ($null -eq (Enable-InstalledMod 'ModP') -and (& $cont $shared) -eq 'P') 'T18 without -Ask it turns on as before (troubleshooting, restore points)'

    Write-Host '--- T19: a CET mod log: lines of an earlier session stay out, the real error shows (not "stack traceback:")'
    $cetDir = "$g\bin\x64\plugins\cyber_engine_tweaks"
    New-Item -ItemType Directory -Force "$cetDir\mods\ModX" | Out-Null
    $now = Get-Date; $ts = { param($d) $d.ToString('yyyy-MM-dd HH:mm:ss') }
    "[$(& $ts $now)] CET version v1.0.0" | Set-Content "$cetDir\cyber_engine_tweaks.log"
    # the second old line makes the reader rewind to it (not to the top); the unstamped line after it is still old
    @("[$(& $ts $now.AddDays(-1))] [1] init.lua:5: attempt to index a nil value", 'stack traceback:', "`tinit.lua:5: in function <init.lua:1>",
        "[$(& $ts $now.AddHours(-1))] [1] init.lua:9: old error", "`told detail: could not load",
        "[$(& $ts $now)] [1] init.lua:87: attempt to index field 'x' (a nil value)", 'stack traceback:', "`tinit.lua:87: in function <init.lua:78>") | Set-Content "$cetDir\mods\ModX\ModX.log"
    $ce = @((Read-CetSession $now.AddMinutes(-1) $now.AddMinutes(5)).errors)
    Check ($ce.Count -eq 1 -and $ce[0].text -eq "init.lua:87: attempt to index field 'x' (a nil value)" -and $ce[0].log -like '*mods\ModX\ModX.log') "T19 only this session's error: $(($ce | ForEach-Object { $_.text }) -join ' | ')"

    Write-Host '--- T20: problem links: the mod a named file comes from, and mods replacing the same script function'
    $rf = "@replaceMethod(FooController)`nprotected cb func OnBar() -> Bool {`n  return true;`n}"
    Install-ModArchive (New-TestMod 'ModR1' @{ 'r6\scripts\R1\a.reds' = $rf }) (& $meta 'ModR1') | Out-Null
    Install-ModArchive (New-TestMod 'ModR2' @{ 'r6\scripts\R2\b.reds' = $rf; 'r6\scripts\R2\c.reds' = "@replaceMethod(FooController)`nfunc OnOther() {}" }) (& $meta 'ModR2') | Out-Null
    $maps = Get-OwnerMaps (Get-State)
    $rv = @(Get-ReplaceRivals 'r6\scripts\R2\b.reds' 1 'ModR2' $maps @{})
    Check ($rv.Count -eq 1 -and $rv[0].mod -eq 'ModR1' -and $rv[0].why -like '*FooController.OnBar*') "T20 the other replacement of FooController.OnBar: $(($rv | ForEach-Object { $_.mod }) -join ', ')"
    $fl = @(Get-FileLinks "input_loader: 'r6/scripts/R1/a.reds' is not a known file" 'Input Loader' $maps)
    Check ($fl.Count -eq 1 -and $fl[0].mod -eq 'ModR1') 'T20 a file named in a message points to its mod'

    Write-Host '--- T21: freeing disk space deletes only downloads no mod or restore point uses (and old leftovers)'
    $dl = (Get-CpPaths).downloads; $old = (Get-Date).AddHours(-2)
    $zPt = New-TestMod 'PtMod' @{ 'archive\pc\mod\pt.archive' = 'pt' }
    Copy-Item $zPt "$dl\pt.zip"; Copy-Item $zPt "$dl\pt2.zip"; Copy-Item $zPt "$dl\spare.zip"; Copy-Item $zPt "$dl\fresh.zip"
    Install-ModArchive "$dl\pt.zip" (& $meta 'PtMod') | Out-Null
    [void](Save-RestorePoint 'manual' 'T21')
    Install-ModArchive "$dl\pt2.zip" ([ordered]@{ name = 'PtMod'; version = '2'; source = 'manual' }) | Out-Null
    foreach ($f in 'pt.zip', 'spare.zip') { (Get-Item "$dl\$f").LastWriteTime = $old }
    New-Item -ItemType Directory -Force "$Sb\tmp\stale", "$Sb\tmp\recent" | Out-Null; 'x' | Set-Content "$Sb\tmp\stale\f.txt"; (Get-Item "$Sb\tmp\stale").LastWriteTime = $old
    Check ((@(Get-SpareDownloads | ForEach-Object file) -join ',') -eq 'spare.zip' -and (@(Get-SpareDownloads -Old | ForEach-Object file | Sort-Object) -join ',') -eq 'pt.zip,spare.zip') 'T21 spare: unused and old; -Old adds the version only a restore point uses'
    $si = Get-StorageInfo
    Check ($si.mods.count -eq @((Get-State).mods).Count -and $si.spare.free.Count -eq 1 -and $si.spare.old.Count -eq 1 -and $si.data.downloads.files -ge 4) 'T21 storage summary'
    [void](Invoke-StorageCleanup $false)
    Check (-not (Test-Path "$dl\spare.zip") -and (Test-Path "$dl\pt.zip") -and (Test-Path "$dl\pt2.zip") -and (Test-Path "$dl\fresh.zip")) 'T21 only the unused old download is deleted'
    Check (-not (Test-Path "$Sb\tmp\stale") -and (Test-Path "$Sb\tmp\recent")) 'T21 old leftovers in tmp go, recent ones stay'

    Write-Host '--- T22: turning a mod on through the app (job script): a conflict waits for a choice; removing the mod drops it'
    Import-Module "$Sb\lib\cpserver.psm1" -Force -DisableNameChecking
    $jobScripts = & (Get-Module cpserver) { $script:JobScripts }
    $runJob = { param($k, $P) & ([scriptblock]::Create($jobScripts[$k])) ([hashtable]::Synchronized(@{})) $P @{ cache = @{} } }
    Disable-InstalledMod 'ModP'
    $out = & $runJob 'enable' @{ name = 'ModP' }; $st = Get-State
    $pend = $st.pending | Where-Object { $_.meta.name -eq 'ModP' } | Select-Object -First 1
    Check ("$out" -like '*waiting for your choice*' -and ($st.disabled | Where-Object name -eq 'ModP') -and $pend -and (& $cont $shared) -eq 'Q') 'T22 the enable job parks the conflict and changes nothing'
    Install-ModArchive $pend.archive (Get-DeferredMeta $pend.archive) -OnConflict overwrite | Out-Null; $st = Get-State
    Check (($st.mods | Where-Object name -eq 'ModP') -and -not ($st.disabled | Where-Object name -eq 'ModP') -and -not ($st.pending | Where-Object { $_.meta.name -eq 'ModP' }) -and (& $cont $shared) -eq 'P') 'T22 choosing turns it on and clears both lists'
    Disable-InstalledMod 'ModP'; [void](& $runJob 'enable' @{ name = 'ModP' })
    Remove-InstalledMod 'ModP'
    Check (-not ((Get-State).pending | Where-Object { $_.meta.name -eq 'ModP' })) 'T22 removing the turned-off mod drops its waiting choice'

    Write-Host '--- T23: after updates a mod keeps its two previous downloads; older ones are deleted (setting)'
    $zV = New-TestMod 'VerMod' @{ 'archive\pc\mod\ver.archive' = 'v' }
    foreach ($i in 1..5) { Copy-Item $zV "$dl\ver$i.zip" }
    foreach ($i in 1..4) { Install-ModArchive "$dl\ver$i.zip" ([ordered]@{ name = 'VerMod'; version = "$i"; source = 'manual' }) | Out-Null }
    $older = { (@(((Get-State).mods | Where-Object name -eq 'VerMod').older) | ForEach-Object { Split-Path $_ -Leaf }) -join ',' }
    Check ((& $older) -eq 'ver3.zip,ver2.zip' -and -not (Test-Path "$dl\ver1.zip") -and (Test-Path "$dl\ver2.zip") -and (Test-Path "$dl\ver3.zip")) "T23 the two previous versions stay, the oldest is deleted: $(& $older)"
    Disable-InstalledMod 'VerMod'; Enable-InstalledMod 'VerMod'
    Check ((& $older) -eq 'ver3.zip,ver2.zip') 'T23 turning it off and on keeps that list'
    [void](Save-CpSettings @{ pruneOld = $false })
    Install-ModArchive "$dl\ver5.zip" ([ordered]@{ name = 'VerMod'; version = '5'; source = 'manual' }) | Out-Null
    Check ((Test-Path "$dl\ver2.zip") -and (& $older) -eq 'ver4.zip,ver3.zip') 'T23 with the setting off nothing is deleted'
    [void](Save-CpSettings @{ pruneOld = $true })

    Write-Host '--- T24: profiles: save the mods on now, switch both ways, a removed mod comes back from its download'
    [void](Save-Profile 'All')
    Check ((Get-ProfileInUse (Get-State)) -eq 'All') 'T24 a saved profile is in use'
    Disable-InstalledMod 'ModR1'
    Check (-not (Get-ProfileInUse (Get-State))) 'T24 after a change no profile is in use'
    [void](Save-Profile 'NoR1')
    $sum = @(Get-ProfileSummaries)
    Check (@(($sum | Where-Object name -eq 'All').on) -contains 'ModR1' -and ($sum | Where-Object name -eq 'NoR1').inUse) 'T24 summaries: All would turn ModR1 on, NoR1 is in use'
    Remove-InstalledMod 'ModR2'
    [void](Invoke-Profile 'All')
    $st = Get-State
    Check ((Get-ProfileInUse $st) -eq 'All' -and ($st.mods | Where-Object name -eq 'ModR1') -and ($st.mods | Where-Object name -eq 'ModR2')) 'T24 switching to All turns ModR1 on and reinstalls ModR2'
    [void](Invoke-Profile 'NoR1')
    Check ((Get-ProfileInUse (Get-State)) -eq 'NoR1' -and ((Get-State).disabled | Where-Object name -eq 'ModR1')) 'T24 switching back turns ModR1 off'
    Remove-Profile 'NoR1'
    Check ((@(Get-Profiles | ForEach-Object name) -join ',') -eq 'All') 'T24 a profile can be deleted'

    Write-Host '--- T25: Nexus details: one failed request loses only its 40 mods'
    $orig = & (Get-Module cpmods) { ${function:Invoke-NexusGql} }
    & (Get-Module cpmods) { function script:Invoke-NexusGql([string]$Query) { if ($Query -match 'modId: 1\b') { throw 'Nexus down' }; @{ legacyModsByDomain = @{ nodes = @([regex]::Matches($Query, 'modId: (\d+)') | ForEach-Object { @{ modId = [int]$_.Groups[1].Value; name = "m$($_.Groups[1].Value)" } }) } } } }
    try {
        $info = Get-NexusModInfo (1..80)
        Check ($info.Count -eq 40 -and $info[41].name -eq 'm41') "T25 the other request still comes back ($($info.Count))"
        $threw = try { [void](Get-NexusModInfo 1); $false } catch { $true }
        Check $threw 'T25 nothing came back at all: the error is passed on'
    }
    finally { & (Get-Module cpmods) { param($f) Set-Item function:script:Invoke-NexusGql $f } $orig }

    Write-Host '--- T26: the known-good restore point waits while a job runs'
    $sh = [hashtable]::Synchronized(@{ cache = [hashtable]::Synchronized(@{}); jobs = [hashtable]::Synchronized(@{ j1 = [hashtable]::Synchronized(@{ id = 'j1'; status = 'running' }) }); cleanDue = @{ result = 'clean'; start = (Get-Date).AddHours(-1).ToString('s'); end = (Get-Date).AddMinutes(-30).ToString('s') } })
    [void](Get-UiState $sh)
    Check ([bool]$sh.cleanDue) 'T26 kept for later while a job runs'
    $sh.jobs.j1.status = 'done'
    [void](Get-UiState $sh)
    Check (-not $sh.cleanDue) 'T26 handled once no job runs'

    Write-Host '--- T43: download progress re-sends only the jobs; a job that ends rebuilds the rest'
    $sh = [hashtable]::Synchronized(@{ cache = [hashtable]::Synchronized(@{}); jobs = [hashtable]::Synchronized(@{ j1 = [hashtable]::Synchronized(@{ id = 'j1'; title = 'Get X'; status = 'running'; phase = 'downloading'; done = 1; total = 10 }) }) })
    $c1 = Get-UiStateCached $sh; $b1 = $sh.cache['uibase']
    $sh.jobs.j1.done = 5
    $c2 = Get-UiStateCached $sh; $st = $c2.json | ConvertFrom-Json
    Check ([object]::ReferenceEquals($sh.cache['uibase'], $b1) -and $c2.sig -ne $c1.sig -and $st.jobs[0].done -eq 5 -and $st.PSObject.Properties.Name -contains 'mods') 'T43 progress: same base, new jobs'
    Check ([object]::ReferenceEquals((Get-UiStateCached $sh), $c2)) 'T43 nothing changed: the same copy'
    $sh.jobs.j1.status = 'done'
    $c3 = Get-UiStateCached $sh
    Check (-not [object]::ReferenceEquals($sh.cache['uibase'], $b1) -and ($c3.json | ConvertFrom-Json).jobs[0].status -eq 'done') 'T43 a job that ends: rebuilt'

    Write-Host '--- T27: a stalled download can be cancelled'
    $tl = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0); $tl.Start(); $port = $tl.LocalEndpoint.Port
    $sj = [hashtable]::Synchronized(@{ done = 0 })
    $srv = [powershell]::Create().AddScript({
            param($tl, $sj)
            $c = $tl.AcceptTcpClient(); $st = $c.GetStream(); [void]$st.Read([byte[]]::new(4096), 0, 4096)
            $b = [Text.Encoding]::ASCII.GetBytes("HTTP/1.1 200 OK`r`nContent-Length: 1000`r`n`r`n0123456789"); $st.Write($b, 0, $b.Length); $st.Flush()
            Start-Sleep -Milliseconds 1500; $sj.cancel = $true; Start-Sleep -Seconds 20; $c.Dispose()
        }).AddArgument($tl).AddArgument($sj)
    $h = $srv.BeginInvoke()
    $out = Join-Path $Sb 'stall.bin'; $sw = [Diagnostics.Stopwatch]::StartNew()
    $err = try { Save-UrlToFile "http://127.0.0.1:$port/f" $out $sj; '' } catch { $_.Exception.Message }
    Check ($err -eq 'Cancelled' -and $sw.Elapsed.TotalSeconds -lt 10 -and $sj.done -eq 10 -and -not (Test-Path $out) -and -not (Test-Path "$out.part")) "T27 stops on Cancel and leaves no file ($err, $([int]$sw.Elapsed.TotalSeconds) s)"
    $srv.Stop(); $srv.Dispose(); $tl.Stop()

    Write-Host '--- T28: modpack code: short, safe to paste, refused when damaged; plan from Nexus data; update or keep; backups first'
    $nx = { param($n, $mid, $fid, $v, $z) Install-ModArchive $z ([ordered]@{ name = $n; version = $v; source = "nexus:$mid/$fid"; modId = $mid; fileId = $fid; fileName = "$n main" }) | Out-Null }
    & $nx 'PackSame' 9001 1 '1.0' (New-TestMod 'PackSame' @{ 'archive\pc\mod\psame.archive' = 's' })
    & $nx 'PackOld' 9002 20 '1.0' (New-TestMod 'PackOld' @{ 'archive\pc\mod\pold.archive' = 'o' })
    & $nx 'PackKeep' 9003 30 '1.0' (New-TestMod 'PackKeep' @{ 'archive\pc\mod\pkeep.archive' = 'k' })
    & $nx 'PackOff' 9004 40 '1.0' (New-TestMod 'PackOff' @{ 'archive\pc\mod\poff.archive' = 'f' })
    Disable-InstalledMod 'PackOff'
    $made = ConvertTo-PackCode 'Test pack'
    $back = Read-ModPack $made.code
    Check ($made.code -cmatch '^CPMODS[0-9A-Za-z]+$' -and $back.name -eq 'Test pack' -and $back.game -eq "$((Get-GameState).version)" -and (@($back.mods | ForEach-Object { "$($_.modId)/$($_.fileId)" }) -join ',') -eq '9001/1,9002/20,9003/30') "T28 code round trip: $($made.code)"
    $big = @(1..125 | ForEach-Object { [ordered]@{ modId = $_ * 299; fileId = 30000 + $_ * 1200; sub = $(if ($_ -eq 7) { 'Variant B\files' } else { $null }) } })
    $bc = (ConvertTo-PackCode 'Big' $big).code; $bb = Read-ModPack $bc
    Check ($bc.Length -lt 1000 -and @($bb.mods).Count -eq 125 -and $bb.mods[6].sub -eq 'Variant B\files' -and $bb.mods[124].fileId -eq 180000) "T28 125 mods fit in a chat message: $($bc.Length) characters"
    $sc = (ConvertTo-PackCode 'Big' $big -Short).code; $sb2 = Read-ModPack $sc
    Check ($sc.Length -lt 0.45 * $bc.Length -and @($sb2.mods).Count -eq 125 -and -not @($sb2.mods | Where-Object { $_.modId }).Count -and $sb2.mods[6].sub -eq 'Variant B\files' -and $sb2.mods[124].fileId -eq 180000) "T28 short code holds only file ids: $($sc.Length) characters (long: $($bc.Length))"
    Check (@((Read-ModPack "here is my pack: $($made.code) have fun").mods).Count -eq 3) 'T28 the code is found inside a pasted message'
    Check (@((Read-ModPack (($made.code -split '(.{20})' | Where-Object { $_ }) -join "`r`n")).mods).Count -eq 3) 'T28 a code wrapped over lines still reads'
    $typo = $made.code.ToCharArray(); $typo[12] = $(if ($typo[12] -ceq 'a') { 'b' } else { 'a' })
    foreach ($bad in @{ c = 'hello'; m = 'No modpack code*' }, @{ c = [string]::new($typo); m = '*damaged or cut short*' }, @{ c = $made.code.Substring(0, $made.code.Length - 5); m = '*damaged or cut short*' }) {
        $err = try { [void](Read-ModPack $bad.c); '' } catch { $_.Exception.Message }
        Check ($err -like $bad.m) "T28 refused ($($bad.m)): $err"
    }
    $hp = Read-ModPack '' @{ format = 'cpmods-modlist'; name = 'x' * 80; mods = @(
            @{ name = '..'; modId = 9100; fileId = 100; sub = '..\..\Windows' }, @{ name = 'Fine'; modId = 9101; fileId = 101; sub = 'C:\x' },
            @{ name = 'NoIds'; modId = 'abc'; fileId = 5 }, @{ name = 'Dup'; modId = 9101; fileId = 101 }, 'not an object') }
    Check (@($hp.mods).Count -eq 2 -and -not $hp.mods[0].sub -and -not $hp.mods[1].sub -and $hp.name.Length -eq 60) "T28 hostile list cleaned: $(ConvertTo-Json $hp -Compress -Depth 4)"
    Check ((Get-SafeName '..') -eq '_..' -and (Get-SafeName ' . ') -eq '_ . ' -and (Get-SafeName 'Mod 1.2') -eq 'Mod 1.2') 'T28 a name of dots never becomes a parent folder'
    $err = try { Install-ModArchive $zD ([ordered]@{ name = 'Escape'; version = '1'; source = 'manual'; sub = '..\..' }) | Out-Null; '' } catch { $_.Exception.Message }
    Check ($err -like 'Invalid folder*') "T28 install refuses a folder outside the archive: $err"

    # Nexus stand-in: mod name and files per mod id (a code holds only ids)
    $fake = @{
        9001 = 'PackSame', @(@{ fileId = 1; name = 'PackSame main'; version = '1.0'; category = 'MAIN' })
        9002 = 'PackOld', @(@{ fileId = 20; name = 'PackOld main'; version = '1.0'; category = 'OLD_VERSION' }, @{ fileId = 21; name = 'PackOld main'; version = '2.0'; category = 'MAIN' })
        9003 = 'Keep renamed', @(@{ fileId = 29; name = 'PackKeep main 0.9'; version = '0.9'; category = 'OLD_VERSION' }, @{ fileId = 30; name = 'PackKeep main'; version = '1.0'; category = 'MAIN' })
        9004 = 'PackOff', @(@{ fileId = 40; name = 'PackOff main'; version = '1.0'; category = 'MAIN' })
        9005 = 'Brand new', @(@{ fileId = 50; name = 'Brand new'; version = '3.1'; category = 'MAIN' })
        9006 = 'ModD', @(@{ fileId = 60; name = 'Other ModD'; version = '1.0'; category = 'MAIN' })
        9007 = 'Was removed', @(@{ fileId = 70; name = 'x'; version = '1'; category = 'REMOVED' })
        9008 = 'Twin', @(@{ fileId = 80; name = 'Twin A'; version = '1'; category = 'MAIN' }, @{ fileId = 81; name = 'Twin B'; version = '1'; category = 'OPTIONAL' })
        9010 = 'Lut', @(@{ fileId = 100; name = 'Lut main'; version = '1.0'; category = 'MAIN' }, @{ fileId = 101; name = 'Lut Neutral'; version = '1.0'; category = 'OPTIONAL' })
        9011 = 'Same Name', @(@{ fileId = 110; name = 'Main'; version = '1'; category = 'MAIN' })
        9012 = 'Same Name', @(@{ fileId = 120; name = 'Main'; version = '1'; category = 'MAIN' })
        # third item: Nexus requirements
        9020 = 'NeedsDep', @(@{ fileId = 200; name = 'NeedsDep main'; version = '1'; category = 'MAIN' }), @(@{ modId = 9021 }, @{ modId = 9022 }, @{ modId = 9023 }, @{ modId = 9025; notes = 'Optional, for the extra outfits' }, @{ modId = 9026 }, @{ modId = 0; externalRequirement = $true })
        9021 = 'DepIn', @(@{ fileId = 210; name = 'DepIn'; version = '1'; category = 'MAIN' })
        9022 = 'DepOne', @(@{ fileId = 219; name = 'DepOne'; version = '0.9'; category = 'OLD_VERSION' }, @{ fileId = 220; name = 'DepOne'; version = '1'; category = 'MAIN' })
        9023 = 'DepTwo', @(@{ fileId = 230; name = 'A'; version = '1'; category = 'MAIN' }, @{ fileId = 231; name = 'B'; version = '1'; category = 'MAIN' })
        9026 = 'DepOff', @(@{ fileId = 260; name = 'DepOff main'; version = '1.0'; category = 'MAIN' })
    }
    $origGql = & (Get-Module cpmods) { ${function:Invoke-NexusGql} }
    & (Get-Module cpmods) {
        param($f) $script:FakeNx = $f
        function script:Invoke-NexusGql([string]$Query) {
            $d = @{ legacyModsByDomain = @{ nodes = @(foreach ($m in [regex]::Matches($Query, 'modId: (\d+)\}')) { $x = $script:FakeNx[[int]$m.Groups[1].Value]; if ($x) { @{ modId = [int]$m.Groups[1].Value; name = $x[0]; modRequirements = @{ nexusRequirements = @{ nodes = @($x[2]) } } } } }) } }
            foreach ($m in [regex]::Matches($Query, 'm(\d+): modFiles')) { $x = $script:FakeNx[[int]$m.Groups[1].Value]; $d["m$($m.Groups[1].Value)"] = $(if ($x) { $x[1] } else { @() }) }
            # file uid = game id << 32 | file id
            $d.modFilesByUid = @{ nodes = @(foreach ($m in [regex]::Matches($Query, '"(\d+)"')) {
                        $fid = [long]$m.Groups[1].Value - ([long]3333 -shl 32)
                        foreach ($k in $script:FakeNx.Keys) { if (@($script:FakeNx[$k][1] | Where-Object { $_.fileId -eq $fid }).Count) { @{ fileId = $fid; modId = $k } } }
                    }) }
            $d
        }
    } $fake
    try {
        $fl = @(@{ modId = 9001; fileId = 1 }, @{ modId = 9002; fileId = 21 }, @{ modId = 9003; fileId = 29 }, @{ modId = 9004; fileId = 40 }, @{ modId = 9005; fileId = 50 },
            @{ modId = 9006; fileId = 60 }, @{ modId = 9007; fileId = 70 }, @{ modId = 9008; fileId = 80 }, @{ modId = 9008; fileId = 81 }, @{ modId = 9009; fileId = 90 })
        $code = (ConvertTo-PackCode 'Friends' $fl).code
        $sp = Get-PackPlan (Read-ModPack (ConvertTo-PackCode 'Friends' $fl -Short).code)
        $sig = { param($x) "$(@($x.have) -join ',')|$(@($x.turnOn | ForEach-Object name) -join ',')|$(@($x.versions | ForEach-Object { "$($_.name)>$($_.fileId)" }) -join ',')|$(@($x.new | ForEach-Object { "$($_.name)>$($_.modId)/$($_.fileId)" } | Sort-Object) -join ',')" }
        '[{"name":"FwX","repo":"none/none","asset":"x"}]' | Set-Content "$Sb\frameworks.json"
        $pl = Get-PackPlan (Read-ModPack $code)
        '[]' | Set-Content "$Sb\frameworks.json"
        $vs = { param($n) $pl.versions | Where-Object name -eq $n }
        Check ((@($pl.have) -join ',') -eq 'PackSame' -and (@($pl.turnOn | ForEach-Object name) -join ',') -eq 'PackOff' -and (@($pl.versions | ForEach-Object name) -join ',') -eq 'PackOld,PackKeep' -and (@($pl.frameworks) -join ',') -eq 'FwX') "T28 plan: have, turn on, other versions, frameworks: $(ConvertTo-Json $pl -Compress -Depth 4)"
        Check ((& $vs 'PackOld').newer -and -not (& $vs 'PackOld').older -and (& $vs 'PackOld').pack -eq '2.0' -and (& $vs 'PackKeep').older -and -not (& $vs 'PackKeep').newer) 'T28 plan: the pack has PackOld newer, PackKeep older (matched by its file name)'
        Check ((@($pl.new | ForEach-Object name) -join ',') -eq 'Brand new,ModD (9006),Twin - Twin A,Twin - Twin B' -and ($pl.new | Where-Object fileId -eq 50).version -eq '3.1') "T28 plan: new mods named from Nexus, a clashing name kept apart, two files of one mod: $(($pl.new | ForEach-Object name) -join ', ')"
        Check ((@($pl.gone) -join ',') -eq 'Was removed (file 70),Nexus mod 9009') "T28 plan: removed and unknown files are skipped: $(@($pl.gone) -join ', ')"
        Check ((& $sig $sp) -eq (& $sig $pl) -and (@($sp.gone) -join ',') -eq 'Was removed (file 70),Nexus file 90') "T28 a short code plans the same as the long one: $(& $sig $sp) / gone $(@($sp.gone) -join ', ')"
        # "Update my mods": the pack's version only where it is newer
        $pts = @(Get-RestorePoints).Count
        [void](Invoke-ModPack (Read-ModPack $code) @(@($pl.versions | Where-Object newer | ForEach-Object name)))
        $q = @(Get-Queue | Where-Object { -not $_.done }); $st = Get-State
        Check (@(Get-RestorePoints)[0].label -eq 'Before the modpack Friends' -and @(Get-RestorePoints).Count -eq $pts + 1) 'T28 restore point made first'
        Check (@(Get-SettingsBackups | Where-Object { $_.reason -eq 'Before the modpack Friends' }).Count -eq 1) 'T28 mod settings backup made first'
        Check ((@($q | ForEach-Object { "$($_.fileId)=$($_.name)" }) -join ',') -eq '50=Brand new,60=ModD (9006),80=Twin - Twin A,81=Twin - Twin B,21=PackOld') "T28 queue: new mods, then PackOld updated under its name; PackKeep not downgraded: $(($q | ForEach-Object { "$($_.fileId)=$($_.name)" }) -join ', ')"
        Check (($st.mods | Where-Object name -eq 'PackOff') -and ($st.mods | Where-Object name -eq 'PackKeep').fileId -eq 30) 'T28 PackOff turned back on, PackKeep unchanged'
        # an optional file of a mod you have is not "another version" of your main file; two mods named alike stay apart
        & $nx 'Lut' 9010 100 '1.0' (New-TestMod 'Lut' @{ 'archive\pc\mod\lut.archive' = 'l' })
        $ep = Get-PackPlan (Read-ModPack (ConvertTo-PackCode 'Edge' @(@{ modId = 9010; fileId = 101 }, @{ modId = 9011; fileId = 110 }, @{ modId = 9012; fileId = 120 })).code)
        Check (-not @($ep.versions).Count -and (@($ep.new | ForEach-Object name) -join ',') -eq 'Lut (9010),Same Name,Same Name (9012)') "T28 optional file is new beside your main file; same-named mods get distinct names: $(($ep.new | ForEach-Object name) -join ', ')"
        # dependencies: one in the pack, one more with a single main file (added), one with two (missing), an optional one (left out), one of yours turned off
        & $nx 'DepOff' 9026 260 '1.0' (New-TestMod 'DepOff' @{ 'archive\pc\mod\depoff.archive' = 'd' }); Disable-InstalledMod 'DepOff'
        $dcode = (ConvertTo-PackCode 'Deps' @(@{ modId = 9020; fileId = 200 }, @{ modId = 9021; fileId = 210 })).code
        $dp = Get-PackPlan (Read-ModPack $dcode)
        $top = $dp.new | Where-Object modId -eq 9020; $ex = $dp.new | Where-Object modId -eq 9022
        Check ((@($top.needs) -join ',') -eq '9021,9022,9023,9026' -and $ex.extra -and $ex.fileId -eq 220 -and -not ($dp.new | Where-Object modId -eq 9021).extra) "T28 dependencies: what a mod needs (optional and external left out), one more mod added: $(ConvertTo-Json $dp.new -Compress -Depth 4)"
        Check ((@($dp.missing | ForEach-Object modId) -join ',') -eq '9023' -and $dp.missing[0].why -match 'several main files' -and (@($dp.turnOn | Where-Object extra | ForEach-Object name) -join ',') -eq 'DepOff') "T28 dependencies: two main files is missing, yours turned off comes back on: $(ConvertTo-Json $dp.missing -Compress) / $(ConvertTo-Json $dp.turnOn -Compress -Depth 4)"
        $q0 = @(Get-Queue | Where-Object { -not $_.done }).Count
        [void](Invoke-ModPack (Read-ModPack $dcode) @() -Files @(210) -TurnOn @())
        $dq = @(Get-Queue | Where-Object { -not $_.done } | Select-Object -Skip $q0)
        Check ((@($dq | ForEach-Object fileId) -join ',') -eq '210' -and ((Get-State).disabled | Where-Object name -eq 'DepOff')) "T28 only the ticked file is queued, an unticked mod stays off: $(@($dq | ForEach-Object fileId) -join ',')"
    }
    finally { & (Get-Module cpmods) { param($f) Set-Item function:script:Invoke-NexusGql $f } $origGql }
    & $nx 'PackOld' 9002 21 '2.0' (New-TestMod 'PackOld2' @{ 'archive\pc\mod\pold.archive' = 'o2' })
    $po = (Get-State).mods | Where-Object name -eq 'PackOld'
    Check ($po.fileId -eq 21 -and @($po.older).Count -eq 1 -and @((Get-State).mods | Where-Object modId -eq 9002).Count -eq 1 -and (& $cont 'archive\pc\mod\pold.archive') -eq 'o2') 'T28 the pack version replaced yours in place; your download is kept'
    $rp = Get-RestorePlan (@(Get-RestorePoints | Where-Object label -eq 'Before the modpack Friends')[0].id)
    Check (@($rp.version | Where-Object { $_.name -eq 'PackOld' -and $_.to -eq '1.0' }).Count -eq 1) 'T28 the restore point brings your version back'
    Disable-InstalledMod 'PackKeep'
    & $nx 'PackKeep' 9003 31 '3.0' (New-TestMod 'PackKeep3' @{ 'archive\pc\mod\pkeep.archive' = 'k3' })
    $pk = (Get-State).mods | Where-Object name -eq 'PackKeep'
    Check ($pk.fileId -eq 31 -and @($pk.older) -contains "$Sb\src\PackKeep.zip" -and -not ((Get-State).disabled | Where-Object name -eq 'PackKeep')) 'T28 replacing a turned-off mod keeps its download for going back'

    Write-Host '--- T29: updating chosen frameworks only'
    '[{"name":"FwA","repo":"a/a","asset":"x"},{"name":"FwB","repo":"b/b","asset":"x"}]' | Set-Content "$Sb\frameworks.json"
    $origFw = & (Get-Module cpmods) { ${function:Install-GitHubFramework} }
    & (Get-Module cpmods) { function script:Install-GitHubFramework($Fw) { "did $($Fw.name)" } }
    try {
        Check ((@(Invoke-Frameworks -Names 'FwB') -join ',') -eq 'did FwB' -and (@(Invoke-Frameworks) -join ',') -eq 'did FwA,did FwB' -and (@(Invoke-Frameworks -Names @()) -join ',') -eq 'did FwA,did FwB') 'T29 -Names limits the update; none named = all'
    }
    finally { & (Get-Module cpmods) { param($f) Set-Item function:script:Install-GitHubFramework $f } $origFw; '[]' | Set-Content "$Sb\frameworks.json" }

    Write-Host '--- T30: choosing the winner that already wins renames nothing and is remembered; known log messages'
    Install-ModArchive (New-TestMod 'Win1' @{ 'archive\pc\mod\aaa_win.archive' = 'w1' }) (& $meta 'Win1') | Out-Null
    Install-ModArchive (New-TestMod 'Win2' @{ 'archive\pc\mod\bbb_win.archive' = 'w2' }) (& $meta 'Win2') | Out-Null
    $n = Set-ArchiveWinner 'aaa_win.archive' 'bbb_win.archive'
    Check ($n -eq 'aaa_win.archive' -and (Test-Path "$g\archive\pc\mod\aaa_win.archive") -and (@((Get-LoadOrderRules)['aaa_win.archive'].over) -join ',') -eq 'bbb_win.archive') 'T30 the winner keeps its name; the choice is recorded'
    [void](Set-ArchiveWinner 'aaa_win.archive' 'ccc.archive')
    Check ((@((Get-LoadOrderRules)['aaa_win.archive'].over) -join ',') -eq 'bbb_win.archive,ccc.archive') 'T30 a second choice adds to it'
    [void](Reset-ArchiveName 'aaa_win.archive')
    Check ((Test-Path "$g\archive\pc\mod\aaa_win.archive") -and -not (Get-LoadOrderRules).Contains('aaa_win.archive')) 'T30 undoing a choice that renamed nothing works'
    Check ((Set-ArchiveWinner 'bbb_win.archive' 'aaa_win.archive') -eq '!bbb_win.archive' -and (Test-Path "$g\archive\pc\mod\!bbb_win.archive")) 'T30 the other one still gets the ! prefix to win'
    [void](Reset-ArchiveName '!bbb_win.archive')
    Remove-Item "$Sb\state\known-messages.json" -ErrorAction SilentlyContinue
    $mk = { param($t) [ordered]@{ source = 'Cyber Engine Tweaks'; mod = 'M'; text = $t; level = 'error' } }
    $t0 = (Get-Date).AddDays(-3); $t1 = $t0.AddDays(1); $t2 = $t1.AddDays(1)
    $a = @(& $mk 'init.lua:87: nil value at 0x1234')
    Set-KnownMessages $a $t0 $true
    Check (-not $a[0].known -and (Test-Path "$Sb\state\known-messages.json")) 'T30 first clean launch, no record yet: its messages are flagged once and remembered'
    $b = @((& $mk 'init.lua:90: nil value at 0x9F9F'), (& $mk 'brand new error'))
    Set-KnownMessages $b $t1 $true
    Check ($b[0].known -and -not $b[1].known) 'T30 the same message with other numbers is known; a new one is flagged'
    Set-KnownMessages $b $t1 $true
    Check (-not $b[1].known) 'T30 rebuilding the same report still flags the new one'
    $c = @((& $mk 'brand new error'), (& $mk 'only after a crash'))
    Set-KnownMessages $c $t2 $false
    Check ($c[0].known -and -not $c[1].known) 'T30 the next launch knows it; a crash launch teaches nothing'
    Set-KnownMessages @($c[1]) $t2.AddHours(1) $true
    Check (-not $c[1].known -and (Get-Content "$Sb\state\known-messages.json" -Raw) -match 'only after a crash') 'T30 a clean launch learns it (flagged this once)'

    Write-Host '--- T31: the server stays while a launch without mods runs; cleanup keeps what profiles need'
    $sh = [hashtable]::Synchronized(@{ jobs = [hashtable]::Synchronized(@{}); stop = $false; winOpen = $false; byeAt = [datetime]::UtcNow.AddMinutes(-1); lastSeen = [datetime]::UtcNow.AddMinutes(-2); gameRun = $false })
    Check (Test-CpShouldExit $sh) 'T31 window closed, nothing running: the server leaves'
    try {
        Write-JsonFile (Get-VanillaFile) ([ordered]@{ started = (Get-Date).AddMinutes(-30).ToString('s'); gameSeen = $true; moves = @() })
        $sh.gameRun = $true
        Check (-not (Test-CpShouldExit $sh)) 'T31 mods set aside and the game running: it stays to bring them back'
        $sh.gameRun = $false
        Check (Test-CpShouldExit $sh) 'T31 the game closed (the restore job keeps it running meanwhile): it may leave'
        Write-JsonFile (Get-VanillaFile) ([ordered]@{ started = (Get-Date).AddMinutes(-2).ToString('s'); gameSeen = $false; moves = @() })
        Check (-not (Test-CpShouldExit $sh)) 'T31 the game is still starting: it stays'
    }
    finally { Remove-Item (Get-VanillaFile) -Force -ErrorAction SilentlyContinue }
    $zPr = New-TestMod 'ProfMod' @{ 'archive\pc\mod\prof.archive' = 'p' }
    Copy-Item $zPr "$dl\prof.zip"
    Install-ModArchive "$dl\prof.zip" (& $meta 'ProfMod') | Out-Null
    [void](Save-Profile 'WithProf')
    Remove-InstalledMod 'ProfMod'
    (Get-Item "$dl\prof.zip").LastWriteTime = (Get-Date).AddHours(-2)
    Check (-not (@(Get-SpareDownloads) | Where-Object file -eq 'prof.zip') -and (@(Get-SpareDownloads -Old) | Where-Object file -eq 'prof.zip')) 'T31 a removed mod a profile still has: kept by the cleanup (only "older versions too" may delete it)'

    Write-Host '--- T32: download names, archive listing, code left out of settings imports'
    foreach ($bad in '.', '..', '..\x.zip', 'C:\x.zip') { $err = try { [void](Resolve-DownloadFile $bad); '' } catch { $_.Exception.Message }; Check ($err -eq 'Invalid file name') "T32 download name refused: $bad" }
    $zv = New-TestMod 'Variants' @{ 'Option A\archive\pc\mod\a.archive' = 'a'; 'Option B\archive\pc\mod\b.archive' = 'b'; 'readme.txt' = 'r' }
    $cv = Get-ArchiveCandidates $zv
    Check ((@($cv.candidates) -join ',') -eq 'Option A,Option B' -and $cv.count -eq 3 -and -not $cv.fomod -and (@(Get-ArchiveFileList $zv | ForEach-Object path | Sort-Object) -join ',') -eq 'Option A\archive\pc\mod\a.archive,Option B\archive\pc\mod\b.archive,readme.txt') "T32 one archive listing for variants and previews: $(@($cv.candidates) -join ', ')"
    $zs = Join-Path $Sb 'friend-settings.zip'; $cetX = 'bin/x64/plugins/cyber_engine_tweaks/mods/X'
    $zw = [IO.Compression.ZipFile]::Open($zs, 'Create')
    try {
        foreach ($n in "$cetX/init.lua", "$cetX/modules/util.lua", "$cetX/config.json", 'r6/scripts/X/config.reds') { $sw = [IO.StreamWriter]::new($zw.CreateEntry($n).Open()); $sw.Write('x'); $sw.Dispose() }
        $sw = [IO.StreamWriter]::new($zw.CreateEntry('manifest.json').Open())
        $sw.Write((ConvertTo-Json @{ format = 'cpmods-settings'; version = 1; at = (Get-Date).ToString('s'); kind = 'manual'; reason = ''; files = @(@{ path = "$cetX/init.lua" }, @{ path = "$cetX/modules/util.lua" }, @{ path = "$cetX/config.json" }, @{ path = 'r6/scripts/X/config.reds' }) } -Depth 4)); $sw.Dispose()
    }
    finally { $zw.Dispose() }
    $imp = Import-ModSettings ([Convert]::ToBase64String([IO.File]::ReadAllBytes($zs)))
    Check ($imp.count -eq 1 -and $imp.code -eq 3) "T32 a friend's settings zip keeps config.json and leaves out every .lua and .reds ($($imp.count) kept, $($imp.code) left out)"

    Write-Host '--- T36: nxm links from the browser'
    $l = Resolve-NxmLink 'nxm://cyberpunk2077/mods/107/files/12345?key=ab%2Fc&expires=1700000000&user_id=1'
    Check ($l.modId -eq 107 -and $l.fileId -eq 12345 -and $l.key -eq 'ab/c' -and $l.expires -eq '1700000000') "T36 a Nexus link gives mod, file, key and expiry: $($l | ConvertTo-Json -Compress)"
    foreach ($bad in 'nxm://skyrimspecialedition/mods/1/files/2?key=a&expires=1', 'nxm://cyberpunk2077/mods/x/files/2?key=a', 'https://example.com/?nxm://cyberpunk2077/mods/1/files/2?key=a', '') { $err = try { [void](Resolve-NxmLink $bad); '' } catch { 'refused' }; Check ($err -eq 'refused') "T36 link refused: '$bad'" }

    Write-Host '--- T37: installed copies: data outside the app, cpmods.exe, updates checked and swapped whole'
    Check ((Test-NewerVersion '1.10.0' '1.9.0') -and -not (Test-NewerVersion '1.9.0' '1.9.0') -and -not (Test-NewerVersion 'v2' '1.0')) 'T37 version compare (1.10 is newer than 1.9)'
    $u = Get-CpUpdate
    Check (-not $u.can -and $u.current -eq (Get-CpVersion) -and -not $u.latest) 'T37 a copy with its data beside it (git, older installs) does not update and asks GitHub nothing'
    $ia = "$Sb\inst\app"; $la = "$Sb\inst\la"
    New-Item -ItemType Directory -Force "$ia\lib", "$la\cpmods" | Out-Null
    Copy-Item "$Sb\lib\*.psm1" "$ia\lib"; Copy-Item "$Sb\config.json" "$la\cpmods"
    $r = @(pwsh -NoProfile -Command "`$env:LOCALAPPDATA = '$la'; Import-Module '$ia\lib\cpmods.psm1' -DisableNameChecking; (Get-CpPaths).root; (Get-CpPaths).app; Test-CpCanUpdate")
    Check ($r[0] -eq "$la\cpmods" -and $r[1] -eq $ia -and $r[2] -eq 'True') "T37 an installed copy keeps its data in LOCALAPPDATA\cpmods and may update: $($r -join ' | ')"
    # the update channel, GitHub answered from a file: a test copy gets the newest version, test or not; a release copy only releases
    $rj = "$Sb\inst\releases.json"
    $mk = { param($t, $pre) [ordered]@{ tag_name = "v$t"; prerelease = $pre; draft = $false; body = "notes $t"; html_url = "https://github.com/x/y/releases/tag/v$t"; published_at = '2026-12-17T10:00:00Z'; assets = @([ordered]@{ name = "cpmods-$t.zip"; browser_download_url = "https://github.com/x/y/releases/download/v$t/cpmods-$t.zip"; digest = "sha256:$('a' * 64)" }) } }
    $chan = { param($ver, [object[]]$rels) ConvertTo-Json -InputObject @($rels) -Depth 5 | Set-Content $rj
        pwsh -NoProfile -Command "`$env:LOCALAPPDATA = '$la'; Import-Module '$ia\lib\cpmods.psm1' -DisableNameChecking; & (Get-Module cpmods) { `$script:AppVersion = '$ver'; function script:Invoke-RestMethod([string]`$Uri, `$Headers, `$TimeoutSec) { `$l = @(Get-Content '$rj' -Raw | ConvertFrom-Json); if (`$Uri -like '*/latest') { @(`$l | Where-Object { -not `$_.prerelease })[0] } else { `$l } }; `$u = Get-CpUpdate; '{0}|{1}|{2}' -f `$u.latest, `$u.newer, ((`$u.history | ForEach-Object { `$_.v }) -join ',') }" | Select-Object -Last 1 }
    $rs = @((& $mk '1.18.0-beta.2' $true), (& $mk '1.18.0-beta.1' $true), (& $mk '1.17.0' $false))
    $c1 = & $chan '1.18.0-beta.1' $rs; $c2 = & $chan '1.17.0' $rs
    $rs = @(& $mk '1.18.0' $false) + $rs
    $c3 = & $chan '1.18.0-beta.2' $rs; $c4 = & $chan '1.17.0' $rs
    Check ($c1 -eq '1.18.0-beta.2|True|1.18.0-beta.2' -and $c2 -eq '1.17.0|False|') "T37 a test copy is offered the next test version, a release copy is not ($c1 / $c2)"
    Check ($c3 -eq '1.18.0|True|1.18.0' -and $c4 -eq '1.18.0|True|1.18.0') "T37 the release after the tests: offered to both, without test notes for the release copy ($c3 / $c4)"
    $to = "$Sb\swap\app"; $from = "$Sb\swap\new"; $lg = "$Sb\swap\log.txt"
    New-Item -ItemType Directory -Force "$to\lib", "$from\lib" | Out-Null
    'old' | Set-Content "$to\server.ps1"; 'gone in the new version' | Set-Content "$to\lib\old.psm1"; 'new' | Set-Content "$from\server.ps1"
    pwsh -NoProfile -File (Join-Path (Split-Path $PSScriptRoot) 'lib\cpupdate.ps1') -From $from -To $to -Log $lg
    Check ((Get-Content "$to\server.ps1") -eq 'new' -and -not (Test-Path "$to\lib\old.psm1") -and -not (Test-Path "$to.old") -and -not (Test-Path $from) -and (Get-Content $lg -Raw) -match 'Updated to') 'T37 an update swaps the app folder whole and leaves nothing behind'
    $fz = "$Sb\swap\rel.zip"; New-Item -ItemType Directory -Force "$Sb\swap\rel\cpmods\lib" | Out-Null; 'x' | Set-Content "$Sb\swap\rel\cpmods\server.ps1"; Compress-Archive "$Sb\swap\rel\*" $fz -Force
    & (Get-Module cpmods) { param($z) $script:FakeZip = $z; function script:Get-CpUpdate { [ordered]@{ can = $true; newer = $true; latest = '9.9.9'; zip = 'https://github.com/x/y.zip'; sha256 = $script:FakeSha } }; function script:Save-UrlToFile([string]$Url, [string]$OutFile, $Job) { Copy-Item -LiteralPath $script:FakeZip -Destination $OutFile } } $fz
    & (Get-Module cpmods) { $script:FakeSha = '0' * 64 }
    $e1 = try { [void](Start-CpUpdate); '' } catch { $_.Exception.Message }
    & (Get-Module cpmods) { $script:FakeSha = (Get-FileHash $script:FakeZip -Algorithm SHA256).Hash }
    $e2 = try { [void](Start-CpUpdate); '' } catch { $_.Exception.Message }
    Check ($e1 -like '*does not match its checksum*' -and $e2 -like '*incomplete (cpmods.exe is missing)*') "T37 a bad download or an incomplete release changes nothing: $e1 / $e2"
    New-Item -ItemType Directory -Force "$Sb\share" | Out-Null; Copy-Item (Join-Path (Split-Path $PSScriptRoot) 'share\launcher.cs'), (Join-Path (Split-Path $PSScriptRoot) 'share\cpmods.ico') "$Sb\share"
    New-CpLauncher "$Sb\swap\cpmods.exe"
    $vi = (Get-Item "$Sb\swap\cpmods.exe").VersionInfo
    Check ($vi.ProductVersion -eq (Get-CpVersion) -and $vi.FileVersion -eq (Get-NumericVersion (Get-CpVersion))) "T37 cpmods.exe compiles and carries the app version ($($vi.ProductVersion), file $($vi.FileVersion))"

    Write-Host '--- T38: Nexus 429 (too many requests): retried while time allows, then a clear message; other errors pass through'
    $mk = { param($code) [Microsoft.PowerShell.Commands.HttpResponseException]::new("HTTP $code", [Net.Http.HttpResponseMessage]::new($code)) }
    $tries = @{ n = 0 }
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $v = Invoke-NexusRetry { $tries.n++; if ($tries.n -eq 1) { throw (& $mk 429) }; 'ok' } $null ([datetime]::UtcNow.AddSeconds(30))
    Check ($v -eq 'ok' -and $tries.n -eq 2 -and $sw.Elapsed.TotalSeconds -ge 9) "T38 a 429 is retried after a wait ($($tries.n) tries, $([int]$sw.Elapsed.TotalSeconds) s)"
    $sw.Restart(); $err = try { Invoke-NexusRetry { throw (& $mk 429) } $null ([datetime]::UtcNow.AddSeconds(5)); 'none' } catch { $_.Exception.Message }
    Check ($err -eq (Get-NexusBusyMessage) -and $sw.Elapsed.TotalSeconds -lt 3) "T38 no time left: the clear message at once, not 'no file': $err"
    $sw.Restart(); $err = try { Invoke-NexusRetry { $r = [Net.Http.HttpResponseMessage]::new(429); $r.Headers.RetryAfter = [Net.Http.Headers.RetryConditionHeaderValue]::new([TimeSpan]::FromSeconds(447)); throw [Microsoft.PowerShell.Commands.HttpResponseException]::new('x', $r) } $null ([datetime]::UtcNow.AddSeconds(150)); 'none' } catch { $_.Exception.Message }
    Check ($err -match 'about 8 minutes' -and $sw.Elapsed.TotalSeconds -lt 3) "T38 a Retry-After longer than the time left: says how long, no pointless retries: $err"
    $err = try { Invoke-NexusRetry { throw (& $mk 404) }; 'none' } catch { Get-HttpErrorText $_ }
    Check ($err -match 'HTTP 404') "T38 a 404 passes through unchanged: $err"

    Write-Host '--- T34: mouse onboard profiles: directory and polling rate bytes (as read from a PRO X 2)'
    $dir = [byte[]](0, 1, 1, 0, 0, 2, 0, 0, 1, 0, 1, 0) + [byte[]](@(0xFF) * 20)
    $pl = @(ConvertFrom-CpProfileDir $dir)
    Check ($pl.Count -eq 2 -and $pl[0].n -eq 1 -and $pl[0].on -and $pl[1].n -eq 2 -and -not $pl[1].on) 'T34 the directory lists user profiles with their on/off state, not ROM sectors (0x100+)'
    Check (@(ConvertFrom-CpProfileDir ([byte[]](0, 1, 1, 0, 0xFF, 0xFF, 0, 0, 0, 3, 1, 0))).Count -eq 1) 'T34 the directory ends at FFFF'
    Check ((Get-CpRateHz 6 $true) -eq 8000 -and (Get-CpRateHz 5 $true) -eq 4000 -and (Get-CpRateHz 4 $true) -eq 2000 -and (Get-CpRateHz 0 $true) -eq 125) 'T34 extended rate index to Hz'
    Check ((Get-CpRateHz 1 $false) -eq 1000 -and (Get-CpRateHz 8 $false) -eq 125 -and $null -eq (Get-CpRateHz 7 $true) -and $null -eq (Get-CpRateHz 0 $false)) 'T34 millisecond rates, unknown values give nothing'

    Write-Host '--- T35: mouse game watch: profile while playing, the previous one back, a sleeping mouse retried (fake mouse)'
    & (Get-Module cpserver) { $script:FakeMouse = @{ cur = 1; fail = $false }; function script:Set-CpMouseProfile([int]$N) { if ($script:FakeMouse.fail) { throw 'the mouse did not answer' }; $p = $script:FakeMouse.cur; $script:FakeMouse.cur = $N; $p } }
    $fake = & (Get-Module cpserver) { $script:FakeMouse }
    $mf = "$Sb\state\mouse.json"
    $sh = @{ mouse = [hashtable]::Synchronized(@{ want = 2; busy = $true; retry = [datetime]::MinValue; tries = 0 }) }
    Sync-CpMouse $sh
    Check ($fake.cur -eq 2 -and (Get-Content $mf -Raw | ConvertFrom-Json).prev -eq 1 -and $null -eq $sh.mouse.want -and -not $sh.mouse.busy) 'T35 game starts: profile 2, profile 1 remembered'
    $sh.mouse.want = 'back'; Sync-CpMouse $sh
    Check ($fake.cur -eq 1 -and -not (Test-Path $mf) -and $null -eq $sh.mouse.want) 'T35 game closes: profile 1 back, nothing left to restore'
    $fake.fail = $true; $sh.mouse.want = 2; Sync-CpMouse $sh
    Check ($sh.mouse.want -eq 2 -and $sh.mouse.tries -eq 1 -and $sh.mouse.retry -gt [datetime]::UtcNow.AddSeconds(15) -and -not $sh.mouse.busy -and -not (Test-Path $mf)) 'T35 no answer: the wish stays, retried in 20 s'
    $fake.fail = $false; $fake.cur = 2; Sync-CpMouse $sh
    Check ($fake.cur -eq 2 -and -not (Test-Path $mf) -and $null -eq $sh.mouse.want) 'T35 already on the game profile: nothing to restore later'
    $sh.mouse.want = 'back'; Sync-CpMouse $sh
    Check ($fake.cur -eq 2 -and $null -eq $sh.mouse.want) 'T35 nothing remembered: the profile is left alone'
    $sx = [hashtable]::Synchronized(@{ jobs = [hashtable]::Synchronized(@{}); stop = $false; winOpen = $false; byeAt = [datetime]::UtcNow.AddMinutes(-1); lastSeen = [datetime]::UtcNow.AddMinutes(-2); gameRun = $true; mouse = $sh.mouse })
    Write-JsonFile $mf ([ordered]@{ prev = 1; game = 2 })
    Check (-not (Test-CpShouldExit $sx)) 'T35 window closed while playing on the game profile: the server stays'
    $sx.gameRun = $false; $sh.mouse.want = 'back'
    Check (-not (Test-CpShouldExit $sx)) 'T35 the game closed, profile not back yet: it stays'
    Sync-CpMouse $sh
    Check ((Test-CpShouldExit $sx) -and $fake.cur -eq 1) 'T35 profile back: it may leave'

    Write-Host '--- T39: launch report while frameworks still load: no false "did not load"; the verdict comes once they finish'
    $zP = New-TestMod 'ModPl' @{ 'red4ext\plugins\ModPl\ModPl.dll' = 'dll' }
    $zT = New-TestMod 'ModT' @{ 'r6\tweaks\ModT\t.yaml' = 'a: 1' }
    $zU = New-TestMod 'ModU' @{ 'r6\tweaks\ModU\u.yaml' = 'b: 2' }
    foreach ($z in $zP, $zT, $zU) { Install-ModArchive $z (& $meta ([IO.Path]::GetFileNameWithoutExtension($z))) | Out-Null }
    # T19's CET log would make CET look mid-start
    Remove-Item "$g\bin\x64\plugins\cyber_engine_tweaks\cyber_engine_tweaks.log" -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 1100
    $t0 = Get-Date; $ts = { param($s) $t0.AddSeconds($s).ToString('yyyy-MM-dd HH:mm:ss.fff') }
    New-Item -ItemType Directory -Force "$g\red4ext\logs", "$g\red4ext\plugins\TweakXL" | Out-Null
    $r4 = "$g\red4ext\logs\red4ext-$($t0.ToString('yyyy-MM-dd-HH-mm-ss')).log"
    Set-Content $r4 @("[$(& $ts 0)] [info    ] [ 1] [RED4ext] RED4ext (v1.31.1) is initializing...", "[$(& $ts 0)] [info    ] [ 1] [RED4ext] Product version: 2.50")
    # the game "runs": Get-GameState reads the processes through this module function
    & (Get-Module cpmods) { $script:FakeRun = $true; function script:Get-GameProcesses { if ($script:FakeRun) { [pscustomobject]@{ ProcessName = 'Cyberpunk2077' } } else { @() } } }
    $stOf = { param($r, $n) ($r.mods | Where-Object name -EQ $n).status }
    $r = Get-LaunchReport
    Check ($r.settled -eq $false -and $r.pending -contains 'RED4ext' -and (& $stOf $r 'ModPl') -eq 'wait') "T39 RED4ext still loading plugins: the plugin mod waits, no error ($(& $stOf $r 'ModPl'))"
    Check ([bool]($r.issues | Where-Object title -EQ 'Mods are still loading')) 'T39 the report says it is still filling in'
    Add-Content $r4 "[$(& $ts 1)] [info    ] [ 1] [RED4ext] Loading plugin from '$g\red4ext\plugins\TweakXL\TweakXL.dll'..."
    Add-Content $r4 "[$(& $ts 1)] [info    ] [ 1] [RED4ext] TweakXL (version: 1.12.2, author(s): psiberx) has been loaded"
    Add-Content $r4 "[$(& $ts 2)] [info    ] [ 1] [RED4ext] 1 plugin(s) loaded"
    $tw = "$g\red4ext\plugins\TweakXL\TweakXL-$($t0.AddSeconds(1).ToString('yyyy-MM-dd-HH-mm-ss')).log"
    Set-Content $tw @("[$(& $ts 1)] [1] [info] TweakXL 1.12.2 is starting...", "[$(& $ts 5)] [2] [info] Reading `"ModT\t.yaml`"...")
    $r = Get-LaunchReport
    Check ((& $stOf $r 'ModPl') -eq 'error') "T39 RED4ext finished without its plugin: now a real error ($(& $stOf $r 'ModPl'))"
    Check ((& $stOf $r 'ModT') -eq 'ok' -and (& $stOf $r 'ModU') -eq 'wait' -and $r.pending -contains 'TweakXL') "T39 TweakXL read one tweak file and is still reading ($(& $stOf $r 'ModT')/$(& $stOf $r 'ModU'))"
    Add-Content $tw "[$(& $ts 6)] [2] [info] Importing tweaks..."
    $r = Get-LaunchReport
    Check ((& $stOf $r 'ModU') -eq 'warn' -and $r.settled) "T39 TweakXL done without reading it: worth a check ($(& $stOf $r 'ModU'), still loading: $($r.pending -join ', '))"
    Set-Content $tw @("[$(& $ts 1)] [1] [info] TweakXL 1.12.2 is starting...")
    & (Get-Module cpmods) { $script:FakeRun = $false }
    $r = Get-LaunchReport
    Check ((& $stOf $r 'ModT') -eq 'unchecked' -and $r.settled -and [bool]($r.issues | Where-Object title -Match 'not checked')) "T39 the game stopped before TweakXL finished: not checked, not a problem ($(& $stOf $r 'ModT'))"

    Write-Host '--- T40: patch release day from Steam news: posts before the release are skipped, "lands tomorrow" is the next day'
    $noon = { param($d) [DateTimeOffset]::Parse("$($d)T12:00:00Z", [Globalization.CultureInfo]::InvariantCulture).ToUnixTimeSeconds() }
    $env:CPMODS_STEAMNEWS = Join-Path $Sb 'steamnews.json'
    @{ appnews = @{ newsitems = @(
                @{ title = 'REDstreams - Cyberpunk 2077: Update (9.9) is coming!'; contents = 'A new, free update is coming on January 12'; date = (& $noon '2030-01-10') },
                @{ title = 'Cyberpunk 2077 Update (9.9) is out now!'; contents = 'Night City changed'; date = (& $noon '2030-01-12') },
                @{ title = 'Update 9.8 Patch Notes'; contents = 'Update 9.8 lands tomorrow! Here is what changes'; date = (& $noon '2030-01-05') },
                @{ title = 'Patch 9.81'; contents = 'Patch 9.81 is now live'; date = (& $noon '2030-01-07') }) }
    } | ConvertTo-Json -Depth 5 | Set-Content $env:CPMODS_STEAMNEWS
    try {
        $pd = @{}; foreach ($v in '9.9', '9.8', '9.81', '9.7') { $pd[$v] = Find-PatchDate $v }
        Check ($pd['9.9'].date -eq '2030-01-12' -and $pd['9.9'].source -eq 'steam') "T40 the release post wins over the earlier 'is coming' stream ($($pd['9.9'].date))"
        Check ($pd['9.8'].date -eq '2030-01-06') "T40 patch notes that say 'lands tomorrow' count as the next day ($($pd['9.8'].date))"
        Check ($pd['9.81'].date -eq '2030-01-07') "T40 a hotfix post is its own day ($($pd['9.81'].date))"
        Check ($pd['9.7'].source -eq 'local') 'T40 a version Steam does not name: the day it was installed here'
    }
    finally { Remove-Item Env:CPMODS_STEAMNEWS }

    Write-Host '--- T41: a launch whose end cpmods missed (closed during play) gets it from its RED4ext log at the next launch'
    $t1 = (Get-Date).AddHours(-3); $ts1 = { param($s) $t1.AddSeconds($s).ToString('yyyy-MM-dd HH:mm:ss.fff') }
    Set-Content "$g\red4ext\logs\red4ext-$($t1.ToString('yyyy-MM-dd-HH-mm-ss')).log" @("[$(& $ts1 4)] [info    ] [ 1] [RED4ext] RED4ext (v1.31.1) is initializing...", "[$(& $ts1 3000)] [info    ] [ 1] [RED4ext] RED4ext is shutting down...")
    Write-JsonFile (Get-JournalFile) ([ordered]@{ v = 1; sets = @(, @('ModA')); sessions = @([ordered]@{ at = $t1.ToString('s'); end = $null; set = 0; vanilla = $false; bisect = $false }) })
    Add-LaunchRecord
    $js = @((Get-LaunchJournal).sessions)
    Check ($js.Count -eq 2 -and ([datetime]$js[0].end).ToString('s') -eq $t1.AddSeconds(3000).ToString('s') -and -not $js[1].end) "T41 the open launch ends when its log says the game shut down ($($js[0].end))"

    Write-Host '--- T42: crash reports leave the Windows user name out, in every spelling of the path'
    $hid = Hide-UserName "C:\Users\Bob Smith\AppData\a.dll | ""C:\\Users\\bob\\AppData"" | c:/users/BOB/Documents | D:\Users\SUPRIX~1\Temp | E:\SteamLibrary\steamapps"
    Check ($hid -eq "%USERPROFILE%\AppData\a.dll | ""%USERPROFILE%\\AppData"" | %USERPROFILE%/Documents | %USERPROFILE%\Temp | E:\SteamLibrary\steamapps") "T42 every user folder path masked, other paths kept ($hid)"

    Write-Host '--- T45: a crash dump is read (mapped, not loaded), and a new crash folder shows up in the cached list'
    # minimal minidump: module list (one module) and an exception (write access violation inside it)
    $md = [byte[]]::new(600)
    $put32 = { param($o, $v) [BitConverter]::GetBytes([uint32]$v).CopyTo($md, $o) }; $put64 = { param($o, $v) [BitConverter]::GetBytes([uint64]$v).CopyTo($md, $o) }
    [Text.Encoding]::ASCII.GetBytes('MDMP').CopyTo($md, 0); & $put32 8 2; & $put32 12 32
    & $put32 32 4; & $put32 40 56; & $put32 44 6; & $put32 52 200
    & $put32 56 1; & $put64 60 0x10000; & $put32 68 0x1000; & $put32 80 168
    $nm = [Text.Encoding]::Unicode.GetBytes('C:\x\mod.dll'); & $put32 168 $nm.Length; $nm.CopyTo($md, 172)
    & $put32 200 7; & $put32 208 3221225477; & $put64 224 0x10500; & $put32 232 2; & $put64 240 1; & $put64 248 0xDEAD; & $put32 364 380
    $lad = $env:LOCALAPPDATA; $env:LOCALAPPDATA = Join-Path $Sb 'lad'
    try {
        $rq = Join-Path $env:LOCALAPPDATA 'REDEngine\ReportQueue'
        New-Item -ItemType Directory -Force "$rq\Cyberpunk2077-20261201-120000-1-1" | Out-Null
        [IO.File]::WriteAllBytes("$rq\Cyberpunk2077-20261201-120000-1-1\Cyberpunk2077.dmp", $md)
        $c1 = @(Get-CrashList)
        Check ($c1.Count -eq 1 -and $c1[0].module -eq 'mod.dll' -and $c1[0].offset -eq '0x500' -and $c1[0].access -eq 'write' -and $c1[0].target -eq '0xDEAD' -and $c1[0].signature -eq 'mod.dll+0x500') "T45 dump read: $($c1[0].signature) $($c1[0].access) $($c1[0].target)"
        Copy-Item "$rq\Cyberpunk2077-20261201-120000-1-1" "$rq\Cyberpunk2077-20261201-130000-2-2" -Recurse
        $c2 = @(Get-CrashList)
        Check ($c2.Count -eq 2 -and $c2[0].id -like '*130000*' -and $c2[0].same -eq 1) "T45 a new crash is not hidden by the cached list ($($c2.Count))"
        # a damaged dump (module name longer than the file): no result and no buffer of that size
        $bad = $md.Clone(); [BitConverter]::GetBytes([uint32]0x30000000).CopyTo($bad, 168); [IO.File]::WriteAllBytes("$Sb\bad.dmp", $bad)
        $a0 = [GC]::GetTotalAllocatedBytes($false); $bd = Read-MiniDump "$Sb\bad.dmp"; $mb = ([GC]::GetTotalAllocatedBytes($false) - $a0) / 1MB
        Check ($null -eq $bd -and $mb -lt 50) "T45 damaged dump: no result, $([int]$mb) MB allocated"
        # a crash folder the game is still writing (no report.txt yet) is read again once its texts are there
        $young = "$rq\Cyberpunk2077-$((Get-Date).ToString('yyyyMMdd-HHmmss'))-3-3"
        New-Item -ItemType Directory -Force $young | Out-Null; [IO.File]::WriteAllBytes("$young\Cyberpunk2077.dmp", $md)
        $c3 = @(Get-CrashList)
        'Message: written later' | Set-Content "$young\stacktrace.txt"; 'x' | Set-Content "$young\report.txt"
        $c4 = @(Get-CrashList)
        Check ($c3.Count -eq 3 -and -not $c3[0].message -and $c4[0].message -eq 'written later') "T45 a half-written crash is read again: '$($c4[0].message)'"
    }
    finally { $env:LOCALAPPDATA = $lad }

    Write-Host '--- T46: archives sharing assets: counted per pair, archives of the same mod left out'
    $rdar = { param([string]$Path, [uint64[]]$Hashes)
        $ms = [IO.MemoryStream]::new(); $w = [IO.BinaryWriter]::new($ms)
        $w.Write([Text.Encoding]::ASCII.GetBytes('RDAR')); $w.Write([uint32]12); $w.Write([uint64]40); $w.Write([byte[]]::new(40))
        $w.Write([uint32]$Hashes.Count); $w.Write([uint64]0)
        foreach ($h in $Hashes) { $w.Write($h); $w.Write([byte[]]::new(48)) }
        $w.Flush(); [IO.File]::WriteAllBytes($Path, $ms.ToArray()); $w.Dispose() }
    $rd = Join-Path $Sb 'rdar'; New-Item -ItemType Directory -Force $rd | Out-Null
    & $rdar "$rd\a.archive" @(1, 2, 3); & $rdar "$rd\b.archive" @(2, 3, 4); & $rdar "$rd\c.archive" @(3)
    Add-CpRdarType
    $ovr = [CpRdar]::Overlaps([string[]]@("$rd\a.archive", "$rd\b.archive", "$rd\c.archive"), [string[]]@('a.archive', 'b.archive', 'c.archive'), [string[]]@('ModA', 'ModB', 'moda'))
    Check ($ovr.Assets -eq 4 -and $ovr.Counts.Count -eq 2 -and $ovr.Counts['a.archive|b.archive'] -eq 2 -and $ovr.Counts['b.archive|c.archive'] -eq 1 -and (@($ovr.Samples['a.archive|b.archive']) -join ',') -eq '2,3') "T46 pairs: $(@($ovr.Counts.Keys | ForEach-Object { "$_=$($ovr.Counts[$_])" }) -join ' '), assets $($ovr.Assets)"
    # no archive installed at all: the check still runs (Nexus details prefilled: no network)
    $am = "$g\archive\pc\mod"; $had = Test-Path $am
    if ($had) { Rename-Item $am 'mod-off' }
    try {
        $nxc = @{}; foreach ($m in (Get-State).mods) { if ($m.modId) { $nxc[[int]$m.modId] = @{} } }
        $cz = Test-ModCompat -Loaded @{} -NxCache $nxc
        Check ($cz.archives -eq 0 -and $cz.assets -eq 0) "T46 no archives: $($cz.archives) archives, $($cz.assets) assets"
    }
    catch { Check $false "T46 no archives: $($_.Exception.Message)" }
    finally { if ($had) { Rename-Item "$g\archive\pc\mod-off" 'mod' } }

    Write-Host '--- T47: a shared file across a new year: the mod installed in January is still the one on top'
    $yf = 'r6\config\yearfile.xml'
    Install-ModArchive (New-TestMod 'ModY1' @{ $yf = 'Y1' }) (& $meta 'ModY1') | Out-Null
    Install-ModArchive (New-TestMod 'ModY2' @{ $yf = 'Y2' }) (& $meta 'ModY2') | Out-Null
    $st = Get-State; ($st.mods | Where-Object name -eq 'ModY1').installed = '2026-12-20T10:00:00'; ($st.mods | Where-Object name -eq 'ModY2').installed = '2027-01-10T09:00:00'; Save-State $st
    Remove-InstalledMod 'ModY2'
    Check ((& $cont $yf) -eq 'Y1') "T47 removing the January mod gives the file back to the December one: $(& $cont $yf)"
    Remove-InstalledMod 'ModY1'

    Write-Host '--- T48: a base game file a game update rewrote after the install stays (not swapped for the older original)'
    $bf = 'r6\config\patched.xml'
    'OLD GAME' | Set-Content "$g\$bf" -NoNewline
    Install-ModArchive (New-TestMod 'ModPt' @{ $bf = 'MOD' }) (& $meta 'ModPt') | Out-Null
    $st = Get-State; ($st.mods | Where-Object name -eq 'ModPt').installed = (Get-Date).AddHours(-2).ToString('s'); Save-State $st
    'NEW GAME' | Set-Content "$g\$bf" -NoNewline
    [void](Start-VanillaSession); $inVan = & $cont $bf; [void](Restore-VanillaSession)
    Remove-InstalledMod 'ModPt'
    Check ($inVan -eq 'NEW GAME' -and (& $cont $bf) -eq 'NEW GAME') "T48 the newer game file stays: launch without mods '$inVan', after removal '$(& $cont $bf)'"

    Write-Host '--- T49: a password-protected archive fails at once instead of waiting for a password'
    $z7 = Get-7z
    if ($z7) {
        $pw = Join-Path $Sb 'pw'; New-Item -ItemType Directory -Force $pw | Out-Null; 'x' | Set-Content "$pw\a.txt"
        & $z7 a -pSECRET "$pw\enc.7z" "$pw\a.txt" | Out-Null
        # an open, silent input like the hidden server's: without -p, 7-Zip waits on it for the password
        $psi = [Diagnostics.ProcessStartInfo]::new((Get-PwshPath), "-NoProfile -Command `"Import-Module '$Sb\lib\cpmods.psm1' -DisableNameChecking; try { Expand-ModArchive '$pw\enc.7z' '$pw\out'; 'no error' } catch { `$_.Exception.Message }`"")
        $psi.UseShellExecute = $false; $psi.RedirectStandardInput = $true; $psi.RedirectStandardOutput = $true
        $pr = [Diagnostics.Process]::Start($psi)
        $done = $pr.WaitForExit(30000); if (-not $done) { $pr.Kill($true) }
        $msg = if ($done) { $pr.StandardOutput.ReadToEnd().Trim() } else { 'still waiting after 30 s' }
        Check ($done -and $msg -match 'password') "T49 protected archive: $msg"
    }
    else { Write-Host 'T49 skipped: no 7-Zip' }

    Write-Host '--- T50: saves list, playthrough names, protected copies (only when changed, pruned apart)'
    $sv = (Get-GameLocations).saves
    $mkSave = { param($n, $pt, $lvl, [int]$age)
        $d = Join-Path $sv $n; New-Item -ItemType Directory -Force $d | Out-Null
        'SAV' + $n | Set-Content "$d\sav.dat" -NoNewline; 'PNG' | Set-Content "$d\screenshot.png" -NoNewline
        @{ Data = @{ metadata = @{ playthroughID = $pt; level = $lvl; lifePath = 'Nomad'; playTime = 3600.5; bodyGender = 'Female'; isModded = $true } } } | ConvertTo-Json -Depth 5 | Set-Content "$d\metadata.9.json"
        (Get-Item "$d\sav.dat").LastWriteTime = (Get-Date).AddMinutes(-$age) }
    & $mkSave 'ManualSave-1' 'abc123' 12 30; & $mkSave 'AutoSave-0' 'abc123' 13 10; & $mkSave 'QuickSave-0' 'def456' 3 5
    New-Item -ItemType Directory -Force "$sv\NotASave" | Out-Null
    $sl = @(Get-SaveList $sv)
    $man = $sl | Where-Object name -eq 'ManualSave-1'
    Check ($sl.Count -eq 3 -and $man.kind -eq 'Manual' -and $man.pt -eq 'abc123' -and $man.level -eq 12 -and $man.life -eq 'Nomad' -and $man.pic -and $man.modded) "T50 save list: $($sl.Count) saves, kind '$($man.kind)', pt '$($man.pt)'"
    Check ((@($sl | Where-Object name -eq 'QuickSave-0')).kind -eq 'Quick') 'T50 QuickSave kind'
    $threw = try { Set-Playthrough '..\x' 'bad' $true; $false } catch { $true }
    Check $threw 'T50 a playthrough id that is not hex is refused'
    $long = 'L' * 60
    $pts = Set-Playthrough 'abc123' "  $long`n" $true
    Check ($pts['abc123'].protect -and $pts['abc123'].label.Length -eq 40) "T50 name trimmed to 40, protect on ($($pts['abc123'].label.Length))"
    $p1 = Invoke-ProtectedSaveBackup $sv
    Check ($p1 -and $p1.kind -eq 'protect' -and @($p1.saves).Count -eq 2 -and @($p1.pts) -contains 'abc123') "T50 protected copy holds the 2 saves of that playthrough ($(@($p1.saves).Count))"
    Check ($null -eq (Invoke-ProtectedSaveBackup $sv)) 'T50 nothing changed: no second copy'
    Start-Sleep -Milliseconds 1100
    (Get-Item "$sv\AutoSave-0\sav.dat").LastWriteTime = Get-Date
    $p2 = Invoke-ProtectedSaveBackup $sv
    Check ($p2 -and $p2.id -ne $p1.id) 'T50 a changed save: copied again'
    Start-Sleep -Milliseconds 1100
    # another job's copy still being written (no info file yet) sorts newest: it must survive this copy's clean-up
    $busy = Join-Path (Get-SavesBackupDir) '20991231-235959'; New-Item -ItemType Directory -Force "$busy\ManualSave-1" | Out-Null
    [void](Save-CpSettings @{ saveKeep = 1 })
    $mt = Backup-Saves 'manual test' $sv
    Check ((Test-Path -LiteralPath $busy) -and (Test-Path -LiteralPath (Join-Path (Get-SavesBackupDir) $mt.id))) 'T50 keep 1: a copy being written and the new copy both stay'
    Remove-Item -LiteralPath $busy -Recurse -Force
    $bk = @(Get-SaveBackups)
    Check (@($bk | Where-Object kind -eq 'protect').Count -eq 2 -and @($bk | Where-Object { $_.kind -ne 'protect' })[0].reason -eq 'manual test') "T50 an ordinary copy does not prune the protected ones ($(@($bk | Where-Object kind -eq 'protect').Count) protected)"
    $pts = Set-Playthrough 'abc123' '' $false
    Check (-not $pts.Contains('abc123')) 'T50 no name and not protected: the entry goes'

    Write-Host '--- T51: settings editor: own and mod-written files, refusals, checks, undo, default, line ends kept'
    Install-ModArchive $zF ([ordered]@{ name = 'ModF'; version = '1'; source = 'manual' }) | Out-Null
    $cdir = 'bin\x64\plugins\cyber_engine_tweaks\mods\ModF'
    '{"a":1}' | Set-Content "$g\$cdir\settings.json" -NoNewline
    New-Item -ItemType Directory -Force "$g\$cdir\logs" | Out-Null; '{}' | Set-Content "$g\$cdir\logs\x.json"
    $ef = @(Get-ModEditFiles 'ModF')
    $own = $ef | Where-Object path -eq "$cdir\config.json"; $wr = $ef | Where-Object path -eq "$cdir\settings.json"
    Check ($own.own -and $wr -and -not $wr.own -and -not ($ef | Where-Object { $_.path -like '*init.lua' -or $_.path -like '*\logs\*' })) "T51 file list: $(@($ef | ForEach-Object { Split-Path $_.path -Leaf }) -join ', ')"
    foreach ($bad in "$cdir\init.lua", "$cdir\..\..\..\..\..\..\config.json", 'r6\config\inputUserMappings.xml', "$g\$cdir\config.json") {
        $threw = try { [void](Read-ModEditFile 'ModF' $bad); $false } catch { $true }
        Check $threw "T51 refused: $bad"
    }
    $threw = try { [void](Save-ModEditFile 'ModF' "$cdir\config.json" '{"v":'); $false } catch { $_.Exception.Message -match 'not valid' }
    Check ($threw -and (& $cont "$cdir\config.json") -eq '{"v":1}') 'T51 invalid JSON is not saved'
    $r = Save-ModEditFile 'ModF' "$cdir\config.json" '{"v":2}'
    Check ((& $cont "$cdir\config.json") -eq '{"v":2}' -and $r.undo) 'T51 valid JSON saved, undo kept'
    [void](Save-ModEditFile 'ModF' "$cdir\config.json" '' -Undo -Force)
    Check ((& $cont "$cdir\config.json") -eq '{"v":1}') "T51 undo puts the previous text back: $(& $cont "$cdir\config.json")"
    [void](Save-ModEditFile 'ModF' "$cdir\config.json" '{"v":' -Force)
    Check ((& $cont "$cdir\config.json") -eq '{"v":') 'T51 "Save anyway" writes invalid text'
    $def = Get-ModFileDefault 'ModF' "$cdir\config.json"
    Check ($def -eq '{"v":1}') "T51 the default comes from the download: '$def'"
    Check ((Read-ModEditFile 'ModF' "$cdir\config.json").reset -and -not (Read-ModEditFile 'ModF' "$cdir\settings.json").reset) 'T51 Reset offered for the mod''s own file only'
    Check ($null -eq (Get-ModFileDefault 'ModF' "$cdir\settings.json")) 'T51 a file the mod wrote has no default'
    [IO.File]::WriteAllBytes("$g\$cdir\settings.json", [byte[]](0xEF, 0xBB, 0xBF) + [Text.Encoding]::UTF8.GetBytes("{`r`n`"a`": 1`r`n}"))
    [void](Save-ModEditFile 'ModF' "$cdir\settings.json" "{`n`"a`": 2`n}")
    $by = [IO.File]::ReadAllBytes("$g\$cdir\settings.json"); $tx = [Text.Encoding]::UTF8.GetString($by, 3, $by.Length - 3)
    Check ($by[0] -eq 0xEF -and $tx -eq "{`r`n`"a`": 2`r`n}") 'T51 BOM and CRLF kept'
    Check ((Test-EditText 'a.xml' '<a>') -and -not (Test-EditText 'a.xml' '<a/>') -and -not (Test-EditText 'a.json' '{}') -and -not (Test-EditText 'a.ini' 'x')) 'T51 Test-EditText: XML/JSON strict, INI left to the page'
    Remove-InstalledMod 'ModF'

    Write-Host '--- T53: a file another process is reading is still replaced whole (the swap is tried again)'
    $af = Join-Path $Sb 'atomic.json'; '{"old":1}' | Set-Content $af -NoNewline
    $holder = Start-Process (Get-Command pwsh).Source -ArgumentList '-NoProfile', '-Command', "`$f = [IO.File]::Open('$af', 'Open', 'Read', 'Read'); Start-Sleep -Milliseconds 900; `$f.Dispose()" -PassThru -WindowStyle Hidden
    for ($i = 0; $i -lt 50; $i++) { try { [IO.File]::Open($af, 'Open', 'ReadWrite', 'None').Dispose(); Start-Sleep -Milliseconds 100 } catch { break } }
    $threw = try { Write-TextAtomic $af '{"new":2}'; $false } catch { $_.Exception.Message }
    $holder.WaitForExit(5000) | Out-Null
    Check (-not $threw -and (Get-Content $af -Raw | ConvertFrom-Json).new -eq 2 -and -not (Get-ChildItem "$af.*.tmp" -ErrorAction SilentlyContinue)) "T53 written after the reader let go, no temp file left ($threw)"

    Write-Host '--- T54: Steam wrote over files mods replace: the mods'' copies come back on top of the new game file'
    $oj = 'r6\config\settings\platform\pc\options.json'; $ix = 'r6\config\inputContexts.xml'
    $optJ = { param([int]$fov, [string[]]$crowd, [switch]$hdr) $o = @(@{ name = 'Fov'; max = $fov }, @{ name = 'Crowd'; values = $crowd }); if ($hdr) { $o += @{ name = 'Hdr'; on = $true } }; ConvertTo-Json -Compress -Depth 6 -InputObject @{ groups = @(); options = @(@{ group_name = '/a'; options = $o }) } }
    $optOf = { param($n) @((Get-Content -LiteralPath "$g\$oj" -Raw | ConvertFrom-Json -AsHashtable).options[0].options | Where-Object { $_.name -eq $n })[0] }
    New-Item -ItemType Directory -Force (Split-Path "$g\$oj") | Out-Null
    & $optJ 100 L, H | Set-Content "$g\$oj" -NoNewline
    'GAME-XML-OLD' | Set-Content "$g\$ix" -NoNewline
    Install-ModArchive (New-TestMod 'ModKeys' @{ $oj = (& $optJ 120 L, H); $ix = 'KEYS-XML' }) (& $meta 'ModKeys') | Out-Null
    Start-Sleep -Milliseconds 1100
    Install-ModArchive (New-TestMod 'ModUnlock' @{ $oj = (& $optJ 140 L, H, P) }) (& $meta 'ModUnlock') -OnConflict merge | Out-Null
    Check ((& $optOf 'Fov').max -eq 140 -and (@((& $optOf 'Crowd').values) -join ',') -eq 'L,H,P') 'T54 the two mods were combined at install'
    # installed two hours ago, as were their copies
    $st = Get-State; ($st.mods | Where-Object name -EQ 'ModKeys').installed = (Get-Date).AddHours(-2).ToString('s'); ($st.mods | Where-Object name -EQ 'ModUnlock').installed = (Get-Date).AddHours(-2).AddMinutes(1).ToString('s'); Save-State $st
    foreach ($f in $oj, $ix) { (Get-Item -LiteralPath "$g\$f").LastWriteTime = (Get-Date).AddHours(-2) }
    Check (@(Repair-ReplacedGameFiles -Check).Count -eq 0) 'T54 nothing written over yet'
    # a game update: a new option in the settings list, a new input file
    & $optJ 100 L, H -hdr | Set-Content "$g\$oj" -NoNewline
    'GAME-XML-NEW' | Set-Content "$g\$ix" -NoNewline
    Check (@(Repair-ReplacedGameFiles -Check).Count -eq 2) 'T54 both files Steam wrote over are found'
    $rr = @(Repair-ReplacedGameFiles)
    Check ((& $optOf 'Fov').max -eq 140 -and (@((& $optOf 'Crowd').values) -join ',') -eq 'L,H,P' -and (& $optOf 'Hdr').on) "T54 combined: both mods' changes on top of the game's new option"
    Check ((& $cont $ix) -eq 'KEYS-XML') 'T54 the XML file gets the mod''s copy back'
    Check (@($rr | Where-Object error).Count -eq 0 -and ($rr | Where-Object path -EQ $oj).how -eq 'combined' -and ($rr | Where-Object path -EQ $ix).how -eq 'copied') "T54 results: $(($rr | ForEach-Object { "$($_.path)=$($_.how)$($_.error)" }) -join '; ')"
    Check (@(Repair-ReplacedGameFiles -Check).Count -eq 0) 'T54 after the repair nothing counts as written over'
    Remove-InstalledMod 'ModUnlock'
    Check ((& $optOf 'Fov').max -eq 120 -and (& $optOf 'Hdr').on) "T54 unlocker removed: the keys mod's copy on the new game file (Fov $((& $optOf 'Fov').max))"
    Remove-InstalledMod 'ModKeys'
    Check ((& $cont $ix) -eq 'GAME-XML-NEW' -and (& $optOf 'Fov').max -eq 100 -and (& $optOf 'Hdr').on) 'T54 all removed: the new game files are back, not the old originals'

    Write-Host '--- T55: after playing: manual saves and the newest save, the game''s own settings; only what changed'
    $cfgDir = (Get-GameLocations).config; New-Item -ItemType Directory -Force $cfgDir | Out-Null
    '{"fov":110}' | Set-Content "$cfgDir\UserSettings.json" -NoNewline
    & $mkSave 'ManualSave-2' 'abc123' 14 2
    $x1 = Invoke-ExitBackup $sv
    $names = @($x1.saves.saves | ForEach-Object { $_.name } | Sort-Object)
    Check ($x1.saves.kind -eq 'exit' -and ($names -join ',') -eq 'AutoSave-0,ManualSave-1,ManualSave-2') "T55 copied: $($names -join ', ')"
    $sm = @((Read-SettingsManifest (Join-Path (Get-SettingsBackupDir) "$($x1.settings.id).zip")).files | ForEach-Object { $_.path })
    Check ($sm -contains 'user\UserSettings.json') "T55 the game's settings are in the settings copy ($($sm -join ', '))"
    $x2 = Invoke-ExitBackup $sv
    Check (-not $x2.saves -and -not $x2.settings) 'T55 nothing changed: no new copies'
    Start-Sleep -Milliseconds 50
    '{"fov":100}' | Set-Content "$cfgDir\UserSettings.json" -NoNewline
    $x3 = Invoke-ExitBackup $sv
    Check (-not $x3.saves -and $x3.settings) 'T55 the game reset a setting: only a new settings copy'
    $rs = Restore-ModSettings $x1.settings.id -Only 'user\UserSettings.json'
    Check ((Get-Content "$cfgDir\UserSettings.json" -Raw) -eq '{"fov":110}' -and @($rs.write).Count -eq 1) "T55 the game settings come back alone ($(@($rs.write).Count) written)"
    $pk = Backup-ModSettings 'manual' 'For someone else' -NoGame
    Check (@((Read-SettingsManifest (Join-Path (Get-SettingsBackupDir) "$($pk.id).zip")).files | Where-Object { $_.path -eq 'user\UserSettings.json' }).Count -eq 0) 'T55 a package for someone else leaves the game settings out'
    [void](Save-CpSettings @{ exitBackup = $false })
    Check ($null -eq (Invoke-ExitBackup $sv)) 'T55 off in Settings: no copies'
    [void](Save-CpSettings @{ exitBackup = $true })
    Remove-Item -LiteralPath "$sv\ManualSave-2" -Recurse -Force

    Write-Host '--- T56: Steam changed the game: noticed once, update or rollback told apart, rewritten files fixed; a failed RED4ext explained'
    $acf = Join-Path $Sb 'appmanifest_1091500.acf'
    $writeAcf = { param($build, $branch, [long]$lu) Set-Content -LiteralPath $acf "`"AppState`"`n{`n`t`"StateFlags`"`t`t`"4`"`n`t`"LastUpdated`"`t`t`"$lu`"`n`t`"buildid`"`t`t`"$build`"`n`t`"TargetBuildID`"`t`t`"$build`"`n`t`"MountedConfig`"`n`t{`n`t`t`"BetaKey`"`t`t`"$branch`"`n`t}`n}" }
    & (Get-Module cpmods) { param($p) $script:Cfg.steamManifest = $p } $acf
    $exe = "$g\bin\x64\Cyberpunk2077.exe"
    Copy-Item "$env:SystemRoot\System32\whoami.exe" $exe -Force
    & $writeAcf 100 '' ([DateTimeOffset]::Now.ToUnixTimeSeconds())
    Check ($null -eq (Sync-GameVersion) -and (Get-GameWatch).seen.build -eq '100' -and -not (Test-GameChanged)) 'T56 first look: the game is noted, nothing to compare'
    $sx = 'r6\config\steam.xml'
    'GAMEFILE' | Set-Content "$g\$sx" -NoNewline
    Install-ModArchive (New-TestMod 'ModSt' @{ $sx = 'MODCOPY' }) (& $meta 'ModSt') | Out-Null
    $st = Get-State; ($st.mods | Where-Object name -EQ 'ModSt').installed = (Get-Date).AddHours(-2).ToString('s'); Save-State $st
    (Get-Item -LiteralPath "$g\$sx").LastWriteTime = (Get-Date).AddHours(-2)
    # going back to an older version on a Steam branch: Steam writes its copy and a lower exe version
    'GAMEFILE-OLD' | Set-Content "$g\$sx" -NoNewline
    Copy-Item (Join-Path $PSHOME 'System.Management.Automation.dll') $exe -Force
    & $writeAcf 90 '2_5_old' ([DateTimeOffset]::Now.ToUnixTimeSeconds())
    Check (Test-GameChanged) 'T56 a new build and branch are noticed'
    $l = Sync-GameVersion
    Check ($l.kind -eq 'rollback' -and $l.to.branch -eq '2_5_old' -and $l.from.build -eq '100' -and $l.to.build -eq '90') "T56 kind $($l.kind), branch $($l.to.branch), build $($l.from.build) to $($l.to.build)"
    Check ((& $cont $sx) -eq 'MODCOPY' -and ($l.files | Where-Object path -EQ $sx).how -eq 'copied') "T56 the file Steam rewrote has the mod's copy again ($(& $cont $sx))"
    Check ($null -eq (Sync-GameVersion)) 'T56 a second look: nothing new'
    # changed after Steam's last update: maybe by hand, so listed but not fixed on its own
    'MY EDIT' | Set-Content "$g\$sx" -NoNewline
    & $writeAcf 90 '2_5_old' ([DateTimeOffset]::Now.AddMinutes(-10).ToUnixTimeSeconds())
    Check (@(Repair-ReplacedGameFiles -SteamOnly).Count -eq 0 -and (& $cont $sx) -eq 'MY EDIT' -and @(Repair-ReplacedGameFiles -Check | Where-Object path -EQ $sx).Count -eq 1) 'T56 a later change is listed, not fixed by itself'
    Remove-InstalledMod 'ModSt'
    $w = Get-GameWatch; $w.last = [ordered]@{ kind = 'update'; from = @{ version = '2.5' }; to = @{ version = '2.51' }; at = (Get-Date).ToString('s'); files = @() }; Save-GameWatch $w
    Check ((Get-RollbackBranch) -eq '2_5_old') "T56 the branch to go back to after an update: $(Get-RollbackBranch)"
    $t1 = (Get-Date).AddMinutes(5)
    $r4f = "$g\red4ext\logs\red4ext-$($t1.ToString('yyyy-MM-dd-HH-mm-ss')).log"
    Set-Content $r4f @("[$($t1.ToString('yyyy-MM-dd HH:mm:ss.fff'))] [info    ] [ 1] [RED4ext] RED4ext (v1.31.1) is initializing...", "[$($t1.ToString('yyyy-MM-dd HH:mm:ss.fff'))] [info    ] [ 1] [RED4ext] Product version: 2.51",
        "[$($t1.ToString('yyyy-MM-dd HH:mm:ss.fff'))] [error   ] [ 1] [RED4ext] Could not attach the hook for init scripts. Detour error code: 6", "[$($t1.ToString('yyyy-MM-dd HH:mm:ss.fff'))] [error   ] [ 1] [RED4ext] RED4ext did not initialize properly")
    $s4 = Read-R4Session (Get-Item -LiteralPath $r4f)
    Check ($s4.failed -and $s4.product -eq '2.51') 'T56 RED4ext log: the failed start is noticed'
    $rep = Get-LaunchReport
    $ri = @($rep.issues | Where-Object { $_.title -like 'RED4ext could not start*' })[0]
    Check ($ri -and $ri.level -eq 'bad' -and $ri.detail -match '2_5_old') "T56 launch report explains it and names the branch: $($ri.title)"
    Remove-Item -LiteralPath $r4f -Force

    Write-Host '--- T57: a game that quits by itself while starting is no good launch; a CET built for another game version is named'
    $t0 = Get-Date
    $q = Get-SessionResult ([pscustomobject]@{ start = $t0; end = $t0.AddSeconds(3); exitAt = $t0.AddSeconds(3); clean = $true }) @() $null $true $false
    $ok = Get-SessionResult ([pscustomobject]@{ start = $t0; end = $t0.AddMinutes(30); exitAt = $t0.AddMinutes(30); clean = $true }) @() $null $true $false
    Check ($q.result -eq 'ended' -and $q.early -and $q.seconds -eq 3 -and $ok.result -eq 'clean' -and -not $ok.early) "T57 3 s exit: $($q.result), 30 min exit: $($ok.result)"
    $cl = "$g\bin\x64\plugins\cyber_engine_tweaks\cyber_engine_tweaks.log"
    $st = $t0.ToString('yyyy-MM-dd HH:mm:ss')
    @("[$st] [info] CET version v9.9.0 [HEAD]", "[$st] [info] Game version 3.0.88.46235", "[$st] [error] Unsupported game version! Only 2.51 is supported.") | Set-Content $cl
    $cs = Read-CetSession $t0.AddMinutes(-1) $t0.AddMinutes(5)
    Check ($cs.unsupported -eq '2.51' -and $cs.version -eq 'v9.9.0') "T57 CET for another game version: $($cs.unsupported)"
    Remove-Item -LiteralPath $cl -Force

    Write-Host '--- T58: going back to a restore point keeps a combined file combined; the mod that was on top wins again'
    # names sort like the real pair (Misc Settings Unlocker before No More Hard-coded Keybinds)
    $tj = 'r6\config\t58\opt.json'; $nu = 'T58A Unlock'; $nk = 'T58B Keys'
    $tjOf = { param($n) @((Get-Content -LiteralPath "$g\$tj" -Raw | ConvertFrom-Json -AsHashtable).options[0].options | Where-Object { $_.name -eq $n })[0] }
    New-Item -ItemType Directory -Force (Split-Path "$g\$tj") | Out-Null
    & $optJ 100 L, H | Set-Content "$g\$tj" -NoNewline
    $v = { param($n, $ver) [ordered]@{ name = $n; version = $ver; source = 'manual' } }
    Install-ModArchive (New-TestMod 'T58K1' @{ $tj = (& $optJ 120 L, H -hdr) }) (& $v $nk '1') | Out-Null
    Install-ModArchive (New-TestMod 'T58U1' @{ $tj = (& $optJ 140 L, H, P) }) (& $v $nu '1') -OnConflict merge | Out-Null
    $st = Get-State
    Check ((& $tjOf 'Fov').max -eq 140 -and (Get-InstallTime ($st.mods | Where-Object name -EQ $nu)) -gt (Get-InstallTime ($st.mods | Where-Object name -EQ $nk))) 'T58 combined, the unlocker on top (its own install second)'
    $p58 = Save-RestorePoint 'manual' 'T58'
    Install-ModArchive (New-TestMod 'T58U2' @{ $tj = (& $optJ 150 L, H, P) }) (& $v $nu '2') -OnConflict merge | Out-Null
    Install-ModArchive (New-TestMod 'T58K2' @{ $tj = (& $optJ 130 L, H -hdr) }) (& $v $nk '2') -OnConflict merge | Out-Null
    Check ((& $tjOf 'Fov').max -eq 130) 'T58 both updated, the keys mod on top now'
    [void](Invoke-RestorePoint $p58.id)
    Check ((& $tjOf 'Fov').max -eq 140 -and (@((& $tjOf 'Crowd').values) -join ',') -eq 'L,H,P' -and (& $tjOf 'Hdr').on) "T58 back to the point: both mods' changes, Fov $((& $tjOf 'Fov').max)"
    Remove-InstalledMod $nu; Remove-InstalledMod $nk
    Check ((& $tjOf 'Fov').max -eq 100 -and -not (& $tjOf 'Hdr')) 'T58 both removed: the game file is back'
    Remove-Item -LiteralPath (Split-Path "$g\$tj") -Recurse -Force

    Write-Host '--- T59: Steam launch options: read and written in localconfig.vdf (the rest unchanged), added when missing, args after %command%'
    $env:CPMODS_STEAM = "$Sb\steam"
    $vdf = "$Sb\steam\userdata\777\config\localconfig.vdf"
    New-Item -ItemType Directory -Force (Split-Path $vdf) | Out-Null
    $v0 = (@"
"UserLocalConfigStore"
{
`t"Software"
`t{
`t`t"Valve"
`t`t{
`t`t`t"Steam"
`t`t`t{
`t`t`t`t"apps"
`t`t`t`t{
`t`t`t`t`t"570"
`t`t`t`t`t{
`t`t`t`t`t`t"LaunchOptions"`t`t"-other"
`t`t`t`t`t}
`t`t`t`t`t"1091500"
`t`t`t`t`t{
`t`t`t`t`t`t"LastPlayed"`t`t"1700000000"
`t`t`t`t`t`t"cloud"
`t`t`t`t`t`t{
`t`t`t`t`t`t`t"LaunchOptions"`t`t"nested"
`t`t`t`t`t`t}
`t`t`t`t`t}
`t`t`t`t}
`t`t`t}
`t`t}
`t}
}
"@ -replace "`r?`n", "`r`n") + "`r`n"
    [IO.File]::WriteAllText($vdf, $v0)
    $lo = Get-SteamLaunchOptions
    Check ($lo -and -not $lo.found -and $lo.value -eq '') 'T59 no launch options yet (a nested key or another game''s does not count)'
    $want = '-x "a b" C:\d\'
    Set-SteamLaunchOptions $want
    $v1 = [IO.File]::ReadAllText($vdf)
    $line = "`t`t`t`t`t`t`"LaunchOptions`"`t`t`"-x \`"a b\`" C:\\d\\`"`r`n"
    Check ((Get-SteamLaunchOptions).value -eq $want -and $v1.Replace($line, '') -eq $v0 -and $v1.IndexOf($line) -gt $v1.IndexOf('"LastPlayed"')) 'T59 added at the end of the game''s block with its indent, quotes and backslashes escaped, the rest unchanged'
    Set-SteamLaunchOptions "--launcher-skip`r`n-modded`t "
    $v2 = [IO.File]::ReadAllText($vdf)
    Check ((Get-SteamLaunchOptions).value -eq '--launcher-skip -modded' -and $v2 -match '"-other"' -and $v2 -match '"nested"' -and ([regex]::Matches($v2, '"LaunchOptions"')).Count -eq 3) 'T59 replaced in place, line breaks folded; other games and nested keys untouched'
    Check ([IO.File]::ReadAllText((Join-Path (Get-CpPaths).state 'localconfig.vdf.bak')) -eq $v1) 'T59 the file before the change is kept as a backup'
    $e1 = try { Set-SteamLaunchOptions ('x' * 1025); '' } catch { $_.Exception.Message }
    $e2 = try { [void](Set-VdfValue "`"UserLocalConfigStore`"`r`n{`r`n}`r`n" @('UserLocalConfigStore', 'Software', 'Valve', 'Steam', 'apps', '1091500') 'LaunchOptions' 'x'); '' } catch { $_.Exception.Message }
    Check ($e1 -like '*too long*' -and $e2 -like '*start the game once from Steam*' -and [IO.File]::ReadAllText($vdf) -eq $v2) "T59 refused: too long, no game entry; the file is unchanged ($e1 / $e2)"
    Check ((Get-SteamGameArgs 'gamemoderun %command% -skipStartScreen') -eq '-skipStartScreen' -and (Get-SteamGameArgs ' --launcher-skip -modded ') -eq '--launcher-skip -modded') 'T59 the game gets what follows %command%, or all of it'
    Remove-Item Env:CPMODS_STEAM

    Write-Host '--- T60: hook switches: RTSS detection off and back (values kept), a loader file renamed off and back, a mod''s file left to the mod'
    $env:CPMODS_RTSS = "$Sb\rtss"
    New-Item -ItemType Directory -Force "$Sb\rtss\Profiles" | Out-Null
    $glob = "[OSD]`r`nEnableOSD=1`r`n[Hooking]`r`nEnableHooking=1`r`nHookDXGI=1`r`nHookDirect3D12=0`r`n"
    [IO.File]::WriteAllText("$Sb\rtss\Profiles\Global", $glob)
    $cp = "$Sb\rtss\Profiles\Cyberpunk2077.exe.cfg"
    $ini = { param($k) Get-IniValue ([IO.File]::ReadAllText($cp)) 'Hooking' $k }
    Check ((Get-RtssHooking) -eq $true) 'T60 RTSS hooks the game (global profile)'
    Set-RtssHooking $false; Set-RtssHooking $false
    Check ((Get-RtssHooking) -eq $false -and (@('EnableHooking', 'HookDXGI', 'HookDirect3D12', 'HookVulkan' | ForEach-Object { & $ini $_ }) -join '') -eq '0000' -and [IO.File]::ReadAllText($cp) -match '\[OSD\]\r\nEnableOSD=1\r\n' -and [IO.File]::ReadAllText("$Sb\rtss\Profiles\Global") -eq $glob) 'T60 off: a Cyberpunk profile with detection None, from the global one (left as it was)'
    Set-RtssHooking $true
    Check ((Get-RtssHooking) -eq $true -and (& $ini 'HookDXGI') -eq '1' -and (& $ini 'HookDirect3D12') -eq '0' -and -not (Get-HookState).Contains('rtss')) 'T60 on again: the values from before come back, even after switching off twice'
    Set-Content "$g\bin\x64\dxgi.dll" 'a loader'
    $hk = { param($id) @(Get-OverlayCheck | Where-Object { $_.id -eq $id })[0] }
    Check ((& $hk 'dll-dxgi.dll').can -eq 'file' -and (& $hk 'dll-dxgi.dll').on) 'T60 a loader file nobody installed can be switched'
    Set-HookSwitch 'dll-dxgi.dll' $false
    Check (-not (Test-Path "$g\bin\x64\dxgi.dll") -and (Test-Path "$g\bin\x64\dxgi.dll.cpmods-off") -and (& $hk 'dll-dxgi.dll').on -eq $false) 'T60 off: renamed, still listed with its switch off'
    Set-HookSwitch 'dll-dxgi.dll' $true
    Check ((Get-Content "$g\bin\x64\dxgi.dll") -eq 'a loader' -and -not (Test-Path "$g\bin\x64\dxgi.dll.cpmods-off")) 'T60 on: the file is back'
    Remove-Item "$g\bin\x64\dxgi.dll"
    Install-ModArchive (New-TestMod 'T60Dll' @{ 'bin\x64\d3d12.dll' = 'x' }) (& $meta 'T60Dll') | Out-Null
    $e3 = try { Set-HookSwitch 'dll-d3d12.dll' $false; '' } catch { $_.Exception.Message }
    Check ((& $hk 'dll-d3d12.dll').can -eq 'mod' -and $e3 -like '*turn off the mod T60Dll*' -and (Test-Path "$g\bin\x64\d3d12.dll")) "T60 a mod's file is switched through the mod ($e3)"
    Remove-InstalledMod 'T60Dll'
    Remove-Item Env:CPMODS_RTSS

    Write-Host '--- T61: versions with a test suffix; "use this mod''s copy" puts its copy on top'
    Check ((Test-NewerVersion '1.18.0' '1.18.0-beta.1') -and -not (Test-NewerVersion '1.18.0-beta.1' '1.18.0') -and (Test-NewerVersion '1.18.0-beta.10' '1.18.0-beta.9') -and (Test-NewerVersion '1.18.0-beta.1' '1.17.0') -and -not (Test-NewerVersion '1.17.0' '1.18.0-beta.1') -and (Test-NewerVersion '1.18.0-rc.1' '1.18.0-beta.2') -and -not (Test-NewerVersion '1.18.0' '1.18.0') -and -not (Test-NewerVersion 'x' '1.0.0')) 'T61 version order: a release after its betas, beta.10 after beta.9'
    Check ((Get-NumericVersion '1.18.0-beta.1') -eq '1.18.0' -and (Get-NumericVersion '1.17.0') -eq '1.17.0') 'T61 the number part of a version'
    $pf = 'archive\pc\mod\t61.archive'; $cf = 'bin\x64\plugins\cyber_engine_tweaks\mods\T61A\config.json'
    Install-ModArchive (New-TestMod 'T61A' @{ $pf = 'A'; $cf = '{"v":1}' }) (& $meta 'T61A') | Out-Null
    Start-Sleep -Milliseconds 1100
    Install-ModArchive (New-TestMod 'T61B' @{ $pf = 'B' }) (& $meta 'T61B') -OnConflict overwrite | Out-Null
    Check ((& $cont $pf) -eq 'B') 'T61 the mod installed last has its copy in use'
    Start-Sleep -Milliseconds 1100
    # A saved its settings in its own file after the install
    Set-Content -LiteralPath "$g\$cf" '{"v":2}' -NoNewline; (Get-Item -LiteralPath "$g\$cf").LastWriteTime = (Get-Date).AddMinutes(5)
    Set-PreferredCopy 'T61A' 'T61B'
    Check ((& $cont $pf) -eq 'A' -and @((& $mod 'T61B').files) -contains $pf -and (Get-InstallTime (& $mod 'T61A')) -gt (Get-InstallTime (& $mod 'T61B'))) 'T61 use A''s copy: A on top, B keeps its claim underneath'
    Check ((& $cont $cf) -eq '{"v":2}') "T61 A's own settings file is kept as it was ($(& $cont $cf))"
    Remove-InstalledMod 'T61A'
    Check ((& $cont $pf) -eq 'B') 'T61 removing A hands the file back to B'
    Remove-InstalledMod 'T61B'
    $e4 = try { Set-PreferredCopy 'Nope' 'T61B'; '' } catch { $_.Exception.Message }
    Check ($e4 -like '*not installed*') "T61 an unknown mod is refused ($e4)"
    # the server test starts from a first look
    Remove-Item -LiteralPath (Join-Path (Get-CpPaths).state 'game.json') -Force

    Write-Host '--- T33: the server refuses requests without the token, from another host or another web page'
    Copy-Item (Join-Path (Split-Path $PSScriptRoot) 'server.ps1') $Sb; Copy-Item (Join-Path (Split-Path $PSScriptRoot) 'ui') $Sb -Recurse
    $env:CPMODS_NOLAUNCH = '1'
    $srv = Start-Process (Get-Command pwsh).Source -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$Sb\server.ps1`"", '-Dev' -WindowStyle Hidden -PassThru
    $hc = [Net.Http.HttpClient]::new(); $hc.Timeout = [TimeSpan]::FromSeconds(20)
    try {
        $info = $null
        for ($i = 0; $i -lt 60 -and -not $info; $i++) { Start-Sleep -Milliseconds 500; $info = try { Get-Content "$Sb\state\server-dev.json" -Raw | ConvertFrom-Json } catch { $null } }
        if (-not $info) { throw 'the test server did not start' }
        $base = "http://localhost:$($info.port)"
        $call = { param([string]$Method, [string]$Path, [hashtable]$H, [string]$Body, [string]$HostName)
            $rq = [Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::new($Method), "$base$Path")
            foreach ($k in @($H.Keys)) { [void]$rq.Headers.TryAddWithoutValidation($k, "$($H[$k])") }
            if ($HostName) { $rq.Headers.Host = $HostName }
            if ($Body) { $rq.Content = [Net.Http.StringContent]::new($Body, [Text.Encoding]::UTF8, 'application/json') }
            $rs = $hc.SendAsync($rq).GetAwaiter().GetResult()
            [pscustomobject]@{ code = [int]$rs.StatusCode; text = $rs.Content.ReadAsStringAsync().GetAwaiter().GetResult(); etag = "$($rs.Headers.ETag)" } }
        $tok = @{ 'X-Cp-Token' = "$($info.token)" }
        Check ((& $call 'GET' '/api/state' $tok).code -eq 200) 'T33 with the token: answered'
        foreach ($p in '/api/state', '/api/ping', '/api/modlist') { Check ((& $call 'GET' $p @{}).code -eq 403) "T33 no token: refused ($p)" }
        Check ((& $call 'GET' '/api/state' @{ 'X-Cp-Token' = 'wrong' }).code -eq 403) 'T33 a wrong token: refused'
        Check ((& $call 'GET' '/api/state' $tok '' "evil.example:$($info.port)").code -in 400, 403) 'T33 another Host name (DNS rebinding): refused'
        $before = Get-Content "$Sb\state\settings.json" -Raw -ErrorAction SilentlyContinue
        $r = & $call 'POST' '/api/settings' ($tok + @{ Origin = 'http://evil.example' }) '{"launchMode":"direct"}'
        Check ($r.code -eq 403 -and (Get-Content "$Sb\state\settings.json" -Raw -ErrorAction SilentlyContinue) -eq $before) 'T33 a request from another web page: refused, nothing changed'
        foreach ($p in '/config.json', '/state/nexus.key', '/lib/cpmods.psm1') { Check ((& $call 'GET' $p @{}).code -eq 404) "T33 only UI files are served ($p)" }
        # an encoded ..\ is refused by Windows' HTTP layer itself (403/400) before cpmods sees it
        Check ((& $call 'GET' '/..%5Cconfig.json' @{}).code -in 400, 403, 404) 'T33 an encoded ..\ path is not served'
        Check ((& $call 'GET' '/' @{}).text -match [regex]::Escape("$($info.token)")) 'T33 the page itself carries the token (other web pages cannot read it)'
        Write-Host '--- T52: app files answer 304 when unchanged; last results; save pictures need the token; state waits for a change'
        $js = & $call 'GET' '/app.js' @{}
        $js2 = & $call 'GET' '/app.js' @{ 'If-None-Match' = $js.etag }
        Check ($js.code -eq 200 -and $js.etag -and $js2.code -eq 304 -and -not $js2.text) "T52 ETag: $($js.code) '$($js.etag)' then $($js2.code)"
        Check ((& $call 'GET' '/api/compat?last=1' $tok).text -eq 'null') 'T52 no compat result yet: null'
        Check ((& $call 'GET' '/api/last?k=discover' $tok).text -eq 'null') 'T52 no Discover page stored yet: null'
        [void](& $call 'POST' '/api/last' $tok '{"k":"discover","sig":"s1","items":[{"modId":1}],"total":1}')
        Check (((& $call 'GET' '/api/last?k=discover' $tok).text | ConvertFrom-Json).sig -eq 's1') 'T52 the Discover first page comes back'
        Check ((& $call 'GET' '/api/last?k=other' $tok).code -ge 400) 'T52 other keys refused'
        Check ((& $call 'GET' '/api/savepic?n=ManualSave-1' @{}).code -eq 403) 'T52 save picture without the token: refused'
        Check ((& $call 'GET' "/api/savepic?n=ManualSave-1&t=$($info.token)" @{}).text -eq 'PNG') 'T52 save picture with the token'
        Check ((& $call 'GET' "/api/savepic?n=..%5C..%5Cconfig&t=$($info.token)" @{}).code -ge 400) 'T52 save picture: a path is refused'
        $sv1 = (& $call 'GET' '/api/saves' $tok).text | ConvertFrom-Json
        Check (@($sv1.saves).Count -eq 3) "T52 /api/saves lists the saves ($(@($sv1.saves).Count))"
        $ig1 = (& $call 'POST' '/api/compat' $tok '{"op":"ignore","key":"files|X|Y|","on":true}').text | ConvertFrom-Json
        $ig2 = (& $call 'POST' '/api/compat' $tok '{"op":"ignore","keys":["k1","k2"],"on":true}').text | ConvertFrom-Json
        Check (@($ig1.ignored) -contains 'files|X|Y|' -and @($ig1.ignored) -notcontains 'op' -and @($ig2.ignored) -contains 'k1' -and @($ig2.ignored) -contains 'k2') "T52 Mark as fine: one finding, or several at once ($(@($ig2.ignored) -join ', '))"
        $st0 = (& $call 'GET' '/api/state' $tok).text | ConvertFrom-Json
        $sw = [Diagnostics.Stopwatch]::StartNew()
        $w1 = & $call 'GET' "/api/state?have=$($st0.sig)&wait=2" $tok
        Check ($w1.text -match '"same":true' -and $sw.ElapsedMilliseconds -ge 1500 -and $sw.ElapsedMilliseconds -lt 8000) "T52 nothing changed: answered 'same' after the wait ($($sw.ElapsedMilliseconds) ms)"
        $sw.Restart()
        $rq = [Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::Get, "$base/api/state?have=$($st0.sig)&wait=20"); [void]$rq.Headers.TryAddWithoutValidation('X-Cp-Token', "$($info.token)")
        $pending = $hc.SendAsync($rq)
        Start-Sleep -Milliseconds 800
        [void](& $call 'POST' '/api/settings' $tok '{"launchMode":"direct"}')
        $w2 = $pending.GetAwaiter().GetResult().Content.ReadAsStringAsync().GetAwaiter().GetResult()
        Check ($w2 -notmatch '"same":true' -and $w2 -match '"sig"' -and $sw.ElapsedMilliseconds -lt 10000) "T52 a change answers the waiting request early ($($sw.ElapsedMilliseconds) ms)"
        [void](& $call 'POST' '/api/system' $tok '{"op":"quit"}')
        Check ($srv.WaitForExit(15000)) 'T33 quit with the token stops it'
    }
    finally { $hc.Dispose(); if (-not $srv.HasExited) { Stop-Process -Id $srv.Id -Force -ErrorAction SilentlyContinue }; Remove-Item Env:CPMODS_NOLAUNCH -ErrorAction SilentlyContinue }
}
catch { $script:fails++; Write-Host "FAIL (stopped): $($_.Exception.Message)" -ForegroundColor Red }
finally {
    Remove-Module cpserver, cpsafety, cpinsight, cpmods -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $Sb -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host ("RESULT: {0} passed, {1} failed" -f $script:passes, $script:fails) -ForegroundColor $(if ($script:fails) { 'Red' } else { 'Green' })
}
exit [int][bool]$script:fails
