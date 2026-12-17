# Reports (actionable problems, hide, turn off), Game page, Settings (backgrounds, disk space) in the hidden -Dev window
$sp = $PSScriptRoot; $Sb = Join-Path ([IO.Path]::GetTempPath()) 'cpmods-uisb'; $g = "$Sb\game"
pwsh -NoProfile -File "$sp\sandbox.ps1" -Sb $Sb | Out-Null; if ($LASTEXITCODE) { throw 'UI sandbox setup failed' }
# two script mods replacing the same function, a fake launch that logged it, an old unused download
$rf = "@replaceMethod(FooController)`nprotected cb func OnBar() -> Bool {`n  return true;`n}"
foreach ($n in 'R1', 'R2') { $d = "$Sb\src\Mod$n\r6\scripts\$n"; New-Item -ItemType Directory -Force $d | Out-Null; [IO.File]::WriteAllText("$d\$($n.ToLower()).reds", $rf); Compress-Archive -Path "$Sb\src\Mod$n\*" -DestinationPath "$Sb\downloads\Mod$n.zip" -Force }
pwsh -NoProfile -Command "Import-Module '$Sb\lib\cpmods.psm1' -DisableNameChecking; Set-CpContext 't' `$true; if ((Get-CpPaths).game -ne '$g') { throw 'not isolated' }; foreach (`$n in 'ModR1', 'ModR2') { [void](Install-ModArchive `"$Sb\downloads\`$n.zip`" ([ordered]@{ name = `$n; version = '1'; source = 'manual' })); Start-Sleep -Milliseconds 300 }" | Out-Null
$t0 = (Get-Date).AddMinutes(-20); $t1 = $t0.AddMinutes(5); $fmt = { param($d) $d.ToString('yyyy-MM-dd HH:mm:ss.fff') }
New-Item -ItemType Directory -Force "$g\red4ext\logs", "$g\r6\logs" | Out-Null
@("[$(& $fmt $t0)] [info    ] [ 1] [RED4ext] RED4ext (v1.31.1) is initializing...", "[$(& $fmt $t0)] [info    ] [ 1] [RED4ext] Product version: 2.50", "[$(& $fmt $t0)] [info    ] [ 1] [RED4ext] 0 plugin(s) loaded",
    "[$(& $fmt $t1)] [info    ] [ 1] [RED4ext] RED4ext is shutting down...", "[$(& $fmt $t1)] [info    ] [ 1] [RED4ext] RED4ext has been shut down") | Set-Content "$g\red4ext\logs\red4ext-$($t0.ToString('yyyy-MM-dd-HH-mm-ss')).log"
$rt = $t0.AddSeconds(30).ToString('ddd, d MMM yyyy HH:mm:ss', [Globalization.CultureInfo]::InvariantCulture)
@("[INFO - $rt +0100] Compiling files in $g\r6\scripts:", 'R1\r1.reds', 'R2\r2.reds', "[WARN - $rt +0100] At $g\r6\scripts\R2\r2.reds:1:1:", '@replaceMethod(FooController)', '^^^',
    'this method replacement overwrites a previous annotation targeting the same method, only one replacement per method can be active at a time', '', "[INFO - $rt +0100] Compilation complete") | Set-Content "$g\r6\logs\redscript_rCURRENT.log"
Copy-Item "$Sb\downloads\ModR1.zip" "$Sb\downloads\old-unused.zip"; (Get-Item "$Sb\downloads\old-unused.zip").LastWriteTime = (Get-Date).AddHours(-3)

. "$sp\cdp.ps1"
$script:devInfo = "$Sb\state\server-dev.json"
Add-Type -Namespace U9 -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(System.IntPtr h, uint m, System.IntPtr w, System.IntPtr l); [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern System.IntPtr FindWindow(string c, string t);'
$env:CPMODS_CDP = '9339'; $env:CPMODS_SAVES = "$Sb\savedgames"; $env:CPMODS_CONFIG = "$Sb\gameconfig"; $env:CPMODS_NOLAUNCH = '1'; $env:CPMODS_STEAM = "$Sb\steam"; $env:CPMODS_RTSS = "$Sb\rtss"
$p = Start-Process (Get-Command pwsh).Source -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$Sb\server.ps1`"", '-Dev', '-Open' -WindowStyle Hidden -PassThru
$script:f = 0; $script:n = 0
function Check([bool]$Ok, [string]$Msg) { if ($Ok) { $script:n++; Write-Host "ok   $Msg" } else { $script:f++; Write-Host "FAIL $Msg" -ForegroundColor Red } }
function Q([string]$s) { ConvertTo-Json $s -Compress }
function Click([string]$Sel) { Js "(() => { const e = document.querySelector($(Q $Sel)); if (!e) return 'missing'; e.click(); return 'ok'; })()" }
function WaitJs([string]$Expr, [int]$Ms = 12000) { $sw = [Diagnostics.Stopwatch]::StartNew(); while ($sw.ElapsedMilliseconds -lt $Ms) { $v = Js $Expr; if ($v -and "$v" -notlike 'JS ERROR*') { return $v }; Start-Sleep -Milliseconds 250 }; $null }
function Api([string]$Path, $Body) {
    for ($i = 0; $i -lt 40 -and -not (Test-Path $script:devInfo); $i++) { Start-Sleep -Milliseconds 250 }
    $j = Get-Content $script:devInfo -Raw | ConvertFrom-Json; $h = @{ 'X-Cp-Token' = $j.token }
    if ($null -eq $Body) { Invoke-RestMethod "http://localhost:$($j.port)$Path" -Headers $h } else { Invoke-RestMethod -Method Post "http://localhost:$($j.port)$Path" -Headers $h -ContentType 'application/json' -Body (ConvertTo-Json $Body) }
}
function WaitJobs { Start-Sleep -Milliseconds 500; for ($i = 0; $i -lt 80; $i++) { if (-not @((Api '/api/state').jobs | Where-Object status -eq 'running').Count) { return }; Start-Sleep -Milliseconds 400 } }
function Shot([string]$Name) { [void](Save-Shot (Join-Path ([IO.Path]::GetTempPath()) $Name) 0.6) }
function Prefs { Get-Content "$Sb\state\ui.json" -Raw | ConvertFrom-Json }
try {
    Connect-Cdp 9339; [void](Invoke-Cdp 'Runtime.enable'); [void](Invoke-Cdp 'Page.enable')
    [void](Invoke-Cdp 'Page.addScriptToEvaluateOnNewDocument' @{ source = 'Object.defineProperty(document, "hidden", { get: () => false }); Object.defineProperty(document, "visibilityState", { get: () => "visible" });' })
    [void](Invoke-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 1500; height = 1000; deviceScaleFactor = 1; mobile = $false })

    # Reports: the card names the other mod, offers actions, can be hidden and turned off
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/reports' })
    Check ([bool](WaitJs '/Check ModR2/.test((document.getElementById("rep-body") || {}).innerText || "")' 20000)) 'reports: the problem card shows'
    Check ((Js '[...document.querySelectorAll("#nav .nav-item span:first-of-type")].map(e => e.textContent).join(",")') -eq 'Discover,Collections,Library,Compatibility,Downloads,Game,Reports,Settings') 'nav: Game and Reports pages'
    $card = 'document.querySelector("#rep-body .callout.warn").innerText'
    Check ((Js $card) -match 'ModR1' -and (Js $card) -match 'also replaces FooController\.OnBar') 'reports: names the other mod replacing the same function'
    Check ((Js $card) -match 'R2\\r2\.reds line 1') 'reports: message first, then file and line'
    Check ([bool](Js '!!document.querySelector("#rep-body .callout.warn [data-act=open-log][data-path=\"r6\\\\logs\\\\redscript_rCURRENT.log\"]") && !!document.querySelector("#rep-body .callout.warn [data-act=reveal][data-path=\"r6\\\\scripts\\\\R2\\\\r2.reds\"]")')) 'reports: Open log and Show file point at the right files'
    Check ([bool](Js '!!document.querySelector("#rep-body .callout.warn [data-act=issue-off][data-name=ModR2]")')) 'reports: Turn off offered'
    Check (-not (Js '[...document.querySelectorAll("#rep-body .tabbar-btn")].some(b => /Folders/.test(b.textContent))')) 'reports: folders moved off this page'
    Shot 'ui-reports.jpg'
    [void](Click '#rep-body .callout.warn [data-act=issue-hide]')
    Check ([bool](WaitJs '!/Check ModR2/.test(document.getElementById("rep-body").innerText) && /1 hidden problem/.test(document.getElementById("rep-body").innerText)')) 'reports: Hide moves it out of the list'
    [void](Click '[data-act=rep-tab][data-v=mods]')
    Check ([bool](WaitJs '/To check\s+0/.test(document.querySelector("#rep-body .seg").innerText)')) 'reports: a hidden problem no longer counts as one to check'
    Start-Sleep -Milliseconds 800
    Check (@((Prefs).hideIssues).Count -eq 1) 'reports: hidden list saved with the preferences'
    [void](Click '[data-act=rep-hidden]'); Start-Sleep -Milliseconds 300
    Check ([bool](Js '/Show again/.test(document.querySelector("#rep-body .callout.warn").innerText)')) 'reports: "Show them" lists it with Show again'
    [void](Click '#rep-body .callout.warn [data-act=issue-hide]'); Start-Sleep -Milliseconds 300
    [void](Click '#rep-body .callout.warn [data-act=issue-off]'); [void](WaitJs '!document.getElementById("modal").hidden')
    [void](Click '#modal [data-m="1"]'); WaitJobs
    Check ([bool]((Api '/api/state').disabled | Where-Object name -eq 'ModR2')) 'reports: Turn off disabled the mod'
    Check ([bool](WaitJs '!/Check ModR2/.test(document.getElementById("rep-body").innerText) || /Off now/.test(document.getElementById("rep-body").innerText)')) 'reports: the card goes (the report only covers mods that are on)'
    $bad = try { [void](Api '/api/system' @{ op = 'openFile'; path = '..\x.log' }); 'opened' } catch { 'refused' }
    $exe = try { [void](Api '/api/system' @{ op = 'openFile'; path = 'bin\x64\Cyberpunk2077.exe' }); 'opened' } catch { 'refused' }
    Check ($bad -eq 'refused' -and $exe -eq 'refused') 'openFile refuses paths outside the game folder and non-log files'

    # Game page: status, launch options, saves and backups, the game version against your mods, programs that hook the game, folders
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/game' })
    Check ([bool](WaitJs '!!document.querySelector(".gm-hero") && /Ready to play/.test(document.querySelector(".gm-hero").innerText)')) 'game: status card'
    Check ([bool](Js '!!document.querySelector("#g-launch [data-act=launch-mode]") && !!document.querySelector("#g-backups [data-setting=autoRestore]") && !!document.querySelector("#g-patch [data-setting=patchAuto]")')) 'game: patch, launch options, backups'
    Check ([bool](WaitJs '/Mods checked against/.test(document.getElementById("g-patch").innerText) && !document.querySelector("#g-patch .spin")' 20000)) 'game: the patch card after the compatibility check'
    Check ((Js '[...document.querySelectorAll(".gm-grid > section")].map(x => x.id).join()') -eq 'g-launch,g-backups,g-patch,g-overlays' -and -not [bool](Js '!!document.querySelector("[data-act=folders-menu]")')) 'game: launch and backups first, no folder menu'
    # launch: how it starts (two choices), launch options read from Steam's file (a fake one here), chosen in a panel and written back
    [void](Click '#g-launch [data-act=launch-mode][data-v=direct]')
    Check ([bool](WaitJs '/starts Cyberpunk2077.exe itself/.test(document.getElementById("g-launch").innerText)') -and (Api '/api/state').settings.launchMode -eq 'direct') 'launch: Directly is saved and explained'
    [void](Click '#g-launch [data-act=launch-mode][data-v=steam]'); Start-Sleep -Milliseconds 800
    Check ((Api '/api/state').settings.launchMode -eq 'steam') 'launch: back to Through Steam'
    Check ([bool](WaitJs '/Skip the CD Projekt launcher/.test(document.getElementById("g-launch").innerText) && [...document.querySelectorAll("#g-launch .lo-chip.raw")].some(c => c.textContent === "-foo")' 10000)) 'launch: options from Steam by name, unknown ones as typed'
    [void](Click '#g-launch [data-tool=launchopts]')
    Check ([bool](WaitJs 'document.querySelectorAll("#pane [data-lo]").length === 7 && document.querySelector("#pane [data-lo=''--launcher-skip'']").checked && !document.querySelector("#pane [data-lo=''-skipStartScreen'']").checked && document.getElementById("lo-other").value === "-foo"' 10000)) 'launch panel: one switch per known option, set from Steam; the rest as typed'
    Check ([bool](Js 'document.querySelector("#lo-foot [data-act=lo-save]").disabled')) 'launch panel: nothing to save before a change'
    [void](Js '(() => { const e = document.querySelector("#pane [data-lo=''-skipStartScreen'']"); e.checked = true; e.dispatchEvent(new Event("change", { bubbles: true })); })()')
    Check ([bool](WaitJs 'document.querySelector("#lo-foot code").textContent === "--launcher-skip -skipStartScreen -foo" && !document.querySelector("#lo-foot [data-act=lo-save]").disabled')) 'launch panel: shows what Steam gets'
    [void](Click '#lo-foot [data-act=lo-save]')
    for ($i = 0; $i -lt 60 -and [IO.File]::ReadAllText("$Sb\steam\userdata\12345\config\localconfig.vdf") -notmatch 'skipStartScreen'; $i++) { Start-Sleep -Milliseconds 250 }
    WaitJobs
    $vdf = [IO.File]::ReadAllText("$Sb\steam\userdata\12345\config\localconfig.vdf")
    Check ($vdf -match '"LaunchOptions"\t\t"--launcher-skip -skipStartScreen -foo"' -and $vdf -match '"LastPlayed"') 'launch panel: saved in Steam''s file, the rest kept'
    Check ([bool](WaitJs '/Skip the start screen/.test(document.getElementById("g-launch").innerText) && document.querySelector("#lo-foot [data-act=lo-save]").disabled' 10000)) 'launch panel: the card and the panel follow the saved options'
    [void](Click '#pane [data-act=pane-close]'); [void](WaitJs 'document.getElementById("paneBox").hidden')
    # programs that hook the game: one closed line each (the sandbox has a stray version.dll), opened for what to try
    $ov = '#g-overlays details[data-grp="ov:dll-version.dll"]'
    Check ([bool](WaitJs "!document.querySelector('#g-overlays .spin') && !!document.querySelector('$ov') && !document.querySelector('$ov').open" 20000)) 'hooks: one closed line per program'
    [void](Click "$ov summary")
    Check ([bool](Js "document.querySelector('$ov').open && /What to try/.test(document.querySelector('$ov').innerText) && /bin\\x64\\version\.dll/.test(document.querySelector('$ov').innerText)")) 'hooks: opening one shows what it does, what to try and the file'
    [void](Js "document.querySelector('$ov').dataset.old = '1'")
    [void](Click '#g-overlays [data-act=overlays-check]')
    Check ([bool](WaitJs "(() => { const d = document.querySelector('$ov'); return !!d && !d.dataset.old && d.open; })()" 20000)) 'hooks: Check again keeps the open one open'
    # its switch: the file is renamed off and back; the row stays, marked off (the job starts after the click returns: wait for the file)
    $waitFile = { param($p) for ($i = 0; $i -lt 60 -and -not (Test-Path $p); $i++) { Start-Sleep -Milliseconds 250 }; WaitJobs }
    [void](Click "$ov [data-act=hook-switch]"); & $waitFile "$g\bin\x64\version.dll.cpmods-off"
    Check ((Test-Path "$g\bin\x64\version.dll.cpmods-off") -and -not (Test-Path "$g\bin\x64\version.dll")) 'hooks: switched off, the file is renamed'
    Check ([bool](WaitJs "(() => { const d = document.querySelector('$ov'); return !!d && d.classList.contains('off') && /switched off/.test(d.innerText) && d.querySelector('[data-act=hook-switch]').getAttribute('aria-checked') === 'false'; })()" 15000)) 'hooks: the row says it is off'
    [void](Click "$ov [data-act=hook-switch]"); & $waitFile "$g\bin\x64\version.dll"
    Check ((Test-Path "$g\bin\x64\version.dll") -and -not (Test-Path "$g\bin\x64\version.dll.cpmods-off") -and [bool](WaitJs "!!document.querySelector('$($ov):not(.off)')" 15000)) 'hooks: switched back on'
    # folders: their own card again, with what each holds
    Check ([bool](WaitJs '!document.querySelector("#g-folders .spin") && document.querySelectorAll("#g-folders .fd-row[data-act=open-loc]").length === 11' 20000)) 'folders: own card, 11 folders'
    $sv = Js "document.querySelector('#g-folders [data-loc=saves]').innerText"
    Check ($sv -match '3 saves' -and $sv -match 'newest' -and $sv -match 'savedgames' -and (Js "document.querySelector('#g-folders [data-loc=game]').innerText") -match 'free') "folders: counts, newest change, path and free space ($($sv -replace '\s+', ' '))"
    Check ((Test-Path "$g\red4ext\plugins") -or [bool](Js "document.querySelector('#g-folders [data-loc=red4ext]').disabled && /Not created yet/.test(document.querySelector('#g-folders [data-loc=red4ext]').innerText)")) 'folders: a missing one says so and cannot be opened'
    [void](Js 'document.getElementById("g-overlays").scrollIntoView({ block: "start" })'); Start-Sleep -Milliseconds 300; Shot 'ui-game-lower.jpg'
    [void](Js 'document.getElementById("g-folders").scrollIntoView({ block: "end" })'); Start-Sleep -Milliseconds 300; Shot 'ui-game-folders.jpg'
    [void](Js 'document.getElementById("page").scrollTop = 0')
    # the side panel (real mouse presses): the page background closes it; a press in a card, or one that starts there and ends outside, does not
    [void](Click '#g-backups [data-act=tool][data-tool=backups]')
    Check ([bool](WaitJs '!document.getElementById("paneBox").hidden')) 'panel: Open backups opens the side panel'
    $inCard = '(r => [r.left + r.width / 2, r.top + r.height / 2])(document.querySelector("#g-launch .setting-text").getBoundingClientRect())'
    $gap = '(r => [r.left + 30, r.bottom + 8])(document.getElementById("g-launch").getBoundingClientRect())'
    Check ((Js "(p => document.elementFromPoint(p[0], p[1]).classList.contains('gm-grid'))($gap)") -eq $true) 'panel: the test point is on the background between cards'
    Press $inCard
    Check ((Js '!document.getElementById("paneBox").hidden') -eq $true) 'panel: a click inside a card keeps it open'
    Press $inCard $gap
    Check ((Js '!document.getElementById("paneBox").hidden') -eq $true) 'panel: a press in a card released on the background keeps it open'
    Press $gap
    Check ((WaitJs 'document.getElementById("paneBox").hidden') -eq $true) 'panel: a click on the page background closes it, even with text still selected'
    Check ([bool](Js '/Last launch/.test(document.querySelector(".gm-foot").innerText)')) 'game: last launch links to the report'
    Shot 'ui-game.jpg'
    # patch day: a banner on the other pages until Done
    [void](Api '/api/settings' @{ patchPrev = '2.3'; patchAt = (Get-Date).ToString('s') })
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/library' })
    Check ([bool](WaitJs '/Cyberpunk updated to/.test(document.getElementById("banner").innerText)')) 'patch day: banner on the Library'
    [void](Click '#banner [data-act=go][data-page=game]')
    Check ([bool](WaitJs 'location.hash.startsWith("#/game") && !/Cyberpunk updated to/.test(document.getElementById("banner").innerText) && /updated from 2.3/.test(document.getElementById("g-patch").innerText)')) 'patch day: See which opens the Game page, which explains it'
    [void](Click '#g-patch [data-act=patch-done]')
    Check ([bool](WaitJs '!/updated from/.test(document.getElementById("g-patch").innerText)')) 'patch day: Done hides it'
    Check (-not (Api '/api/state').settings.patchPrev) 'patch day: Done clears it'
    # Steam changed the game (here: back to an older branch): a banner until Done; the Game page lists the file it fixed
    $gwf = "$Sb\state\game.json"; $gwj = if (Test-Path -LiteralPath $gwf) { Get-Content -LiteralPath $gwf -Raw | ConvertFrom-Json -AsHashtable } else { [ordered]@{} }
    $gwj.last = [ordered]@{ at = (Get-Date).ToString('s'); kind = 'rollback'; from = @{ version = '2.51'; build = '2' }; to = @{ version = '2.5'; build = '1'; branch = '2_5_old' }; files = @(@{ path = 'r6\config\settings\platform\pc\options.json'; mods = @('ModA', 'ModB'); how = 'combined'; error = $null }); done = $false }
    $gwj | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $gwf
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/library' })
    Check ([bool](WaitJs '/Cyberpunk went back from 2.51 to 2.5/.test(document.getElementById("banner").innerText) && /in 1 game file/.test(document.getElementById("banner").innerText)' 15000)) 'game change: banner on the Library'
    [void](Click '#banner [data-act=go][data-page=game]')
    Check ([bool](WaitJs '/went back from 2.51 to 2.5/.test(document.getElementById("g-patch").innerText) && /options\.json/.test(document.getElementById("g-patch").innerText) && /Combined/.test(document.getElementById("g-patch").innerText)' 15000)) 'game change: the Game page lists the file it fixed'
    [void](Js 'document.getElementById("g-patch").scrollIntoView({ block: "start" })'); Start-Sleep -Milliseconds 300; Shot 'ui-game-change.jpg'
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/library' }); [void](WaitJs '/went back/.test(document.getElementById("banner").innerText)')
    [void](Click '#banner [data-act=gw-done]')
    Check ([bool](WaitJs '!/went back/.test(document.getElementById("banner").innerText)')) 'game change: Done hides the banner'
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/game' })
    [void](WaitJs '!!document.getElementById("g-patch") && /Mods checked against/.test(document.getElementById("g-patch").innerText) && !document.querySelector("#g-patch .spin")' 20000)
    # the game updates while the app is open (state and server stubbed): once the new patch is found, the mod check runs again against it
    [void](Js @'
(() => {
  const real = window.__realFetch = window.fetch, json = j => new Response(JSON.stringify(j), { headers: { 'Content-Type': 'application/json' } });
  const found = { patchFor: '9.9', patchLabel: '9.9', patchDate: '2030-01-12', patchSource: 'steam' };
  window.__det = false; window.__cc = 0;
  window.fetch = async (u, o) => {
    const s = String(u);
    if (/\/api\/patch$/.test(s)) { window.__det = true; return json(found); }
    if (/\/api\/compat$/.test(s) && window.__det) window.__cc++;
    if (!/\/api\/state/.test(s)) return real(u, o);
    const j = await (await real(s.replace(/([?&])have=[^&]*&?/, '$1').replace(/[?&]$/, ''), o)).json();
    if (j.game) j.game.version = '9.9';
    if (window.__det && j.settings) Object.assign(j.settings, found);
    return json(j);
  };
})()
'@)
    Check ((WaitJs 'window.__cc > 0' 15000) -eq $true) 'patch day: after the new patch is found, the mod check runs again'
    [void](Js 'window.fetch = window.__realFetch')
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/library' }); [void](WaitJs 'document.querySelector("[data-act=play-menu]")')
    [void](Click '[data-act=play-menu]'); [void](WaitJs '!document.getElementById("menu").hidden')
    [void](Click '#menu [data-act=game-at][data-k=launch]')
    Check ([bool](WaitJs 'location.hash.startsWith("#/game") && !!document.getElementById("g-launch")')) 'play menu: Launch settings opens the Game page'

    # Settings: topics, backgrounds (White, Custom), disk space and cleanup
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/settings' })
    Check ([bool](WaitJs 'document.querySelectorAll(".sx-nav-item").length === 8 && !!document.querySelector(".sx-note [data-page=game]")')) 'settings: 8 topics and a pointer to the Game page'
    [void](Click '[data-act="sx"][data-k="look"]'); [void](WaitJs 'document.querySelectorAll("[data-bg-opt]").length === 6')
    Check ((Js 'document.querySelectorAll("[data-bg-opt]").length') -eq 6) 'appearance: 6 backgrounds'
    [void](Js '(() => { const i = document.querySelector("input[name=bg][value=white]"); i.checked = true; i.dispatchEvent(new Event("change", { bubbles: true })); })()'); Start-Sleep -Milliseconds 900
    Check ((Js 'document.documentElement.getAttribute("data-bg")') -eq 'white' -and (Js 'getComputedStyle(document.body).backgroundColor') -eq 'rgb(238, 240, 243)') 'appearance: White applies'
    Check ((Prefs).bg -eq 'white' -and (Prefs).themeVars.'--surface' -eq '#ffffff') 'appearance: background saved for the first paint'
    $cv = { param($v) Js "getComputedStyle(document.documentElement).getPropertyValue('$v').trim()" }
    Check ((& $cv '--role-author') -eq '#5b3cc4' -and (& $cv '--role-new') -eq '#12784a' -and (& $cv '--bad-fg') -eq '#b02a23') 'appearance: White uses dark author, new-version and danger colors'
    $theme = { param($v) [void](Js "(() => { const i = document.querySelector('input[name=theme][value=$v]'); i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); })()"); Start-Sleep -Milliseconds 900 }
    & $theme 'red'
    Check ((& $cv '--bad') -eq '#c3552c' -and (& $cv '--bad-fg') -eq '#af4823') 'appearance: a red accent moves danger to orange-red (white)'
    [void](Js '(() => { const i = document.querySelector("input[name=bg][value=match]"); i.checked = true; i.dispatchEvent(new Event("change", { bubbles: true })); })()'); Start-Sleep -Milliseconds 900
    Check ((& $cv '--bad') -eq '#f0835c' -and (Prefs).themeVars.'--bad-bg' -eq '#291a14') 'appearance: a red accent moves danger to orange-red (dark), saved for the first paint'
    & $theme 'yellow'
    Check ((& $cv '--bad') -eq '#f0645d' -and -not (Prefs).themeVars) 'appearance: yellow keeps the default danger red'
    [void](Js '(() => { const i = document.querySelector("input[name=bg][value=white]"); i.checked = true; i.dispatchEvent(new Event("change", { bubbles: true })); })()'); Start-Sleep -Milliseconds 900
    [void](Js 'document.querySelector("[data-bg-opt]").scrollIntoView({ block: "start" })'); Start-Sleep -Milliseconds 300
    Shot 'ui-look-white.jpg'
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/reports' }); [void](WaitJs '/Check ModR2/.test((document.getElementById("rep-body") || {}).innerText || "")' 15000)
    Check ((Js 'document.documentElement.getAttribute("data-bg")') -eq 'white') 'appearance: White is there right after a reload'
    Shot 'ui-reports-white.jpg'
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/game' }); [void](WaitJs '!!document.querySelector(".gm-hero")')
    Shot 'ui-game-white.jpg'
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/settings' }); [void](WaitJs 'document.querySelectorAll("[data-bg-opt]").length === 6')
    [void](Js '(() => { const i = document.querySelector("input[name=bg][value=custom]"); i.checked = true; i.dispatchEvent(new Event("change", { bubbles: true })); })()')
    Check ([bool](WaitJs '!!document.getElementById("bw-box") && !document.getElementById("bw-box").classList.contains("idle")')) 'appearance: Custom shows the background picker'
    [void](Click '[data-act=pick-preset][data-k=bw][data-v="#10292c"]'); Start-Sleep -Milliseconds 800
    Check ((Prefs).customBg -eq '#10292c' -and (Js 'document.documentElement.getAttribute("data-bg")') -eq 'custom') 'appearance: a background dot applies and saves'
    [void](Js 'document.querySelector("[data-bg-opt]").scrollIntoView({ block: "start" })'); Start-Sleep -Milliseconds 300
    Check ((Js 'document.querySelector("#sx-look .sx-t span").textContent') -like '*custom background*') 'appearance: the section summary follows the background'
    Shot 'ui-look-custom.jpg'
    foreach ($b in 'oled', 'grey', 'black') { [void](Js "(() => { const i = document.querySelector('input[name=bg][value=$b]'); i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); })()"); Start-Sleep -Milliseconds 300 }
    Check ((Js 'getComputedStyle(document.body).backgroundColor') -eq 'rgb(9, 9, 9)') 'appearance: Black applies'
    [void](Js '(() => { const i = document.querySelector("input[name=bg][value=match]"); i.checked = true; i.dispatchEvent(new Event("change", { bubbles: true })); })()'); Start-Sleep -Milliseconds 800
    Check (-not (Js 'document.documentElement.getAttribute("data-bg")') -and -not (Prefs).bg) 'appearance: Matching goes back to the default look'
    [void](Click '[data-act="sx"][data-k="disk"]')
    Check ([bool](WaitJs '/in the game folder for/.test((document.getElementById("disk-now") || {}).innerText || "")' 15000)) 'disk space: its own topic'
    Check ([bool](Js '/1 download/.test(document.querySelector(".du-clean").innerText)')) 'disk space: the old unused download is found'
    [void](Js 'document.getElementById("disk-now").scrollIntoView({ block: "center" })'); Start-Sleep -Milliseconds 300
    Shot 'ui-disk.jpg'
    [void](Click '[data-act=disk-clean]'); [void](WaitJs '!document.getElementById("modal").hidden')
    Check ([bool](Js '/old-unused\.zip/.test(document.getElementById("modal").innerText)')) 'disk space: the cleanup lists what it deletes'
    [void](Click '#modal [data-m="go"]'); WaitJobs
    Check (-not (Test-Path "$Sb\downloads\old-unused.zip") -and (Test-Path "$Sb\downloads\ModR1.zip") -and (Test-Path "$Sb\downloads\ModA.zip")) 'disk space: only the unused download was deleted'

    # a wide window: every page keeps one centered column, the header lined up with it; Settings in two columns
    [void](Invoke-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 2560; height = 1300; deviceScaleFactor = 0.5; mobile = $false }); Start-Sleep -Milliseconds 500
    $edges = '(() => { const pg = document.getElementById("page").getBoundingClientRect(), h = document.querySelector("#page .ph-top").getBoundingClientRect(), b = document.querySelector("#page .page-body").getBoundingClientRect(); return [Math.round(h.left - pg.left), Math.round(pg.right - h.right - 12), Math.round(b.left + 28 - h.left), Math.round(b.right - 28 - h.right)]; })()'
    foreach ($pg in 'settings', 'game', 'library', 'compat') {
        [void](Js "location.hash = '#/$pg'"); [void](WaitJs '!!document.querySelector("#page .page-body")'); Start-Sleep -Milliseconds 400
        $e = @(Js $edges)
        Check ($e.Count -eq 4 -and $e[0] -gt 200 -and [Math]::Abs($e[0] - $e[1]) -le 2 -and [Math]::Abs($e[2]) -le 1 -and [Math]::Abs($e[3]) -le 1) "wide: $pg centered, header and content lined up ($($e -join ' '))"
    }
    [void](Js 'location.hash = "#/settings"'); [void](WaitJs '!!document.querySelector(".sx-nav")')
    $side = '(() => { const n = document.querySelector(".sx-nav").getBoundingClientRect(), m = document.querySelector(".sx-main").getBoundingClientRect(); return Math.abs(n.top - m.top) < 2 && m.left > n.right; })()'
    Check ((Js $side) -eq $true) 'wide: Settings topics beside the chosen one'
    [void](Invoke-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 900; height = 900; deviceScaleFactor = 1; mobile = $false }); Start-Sleep -Milliseconds 400
    Check ((Js $side) -eq $false) 'narrow: Settings topics in a row above'
    [void](Invoke-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 1500; height = 1000; deviceScaleFactor = 1; mobile = $false })
    Check (-not @(Get-CdpErrors).Count) "no page errors $(@(Get-CdpErrors) -join ' || ')"
}
catch { $script:f++; Write-Host "FAIL (stopped) $($_.Exception.Message)" -ForegroundColor Red }
finally {
    try { $script:ws.Dispose() } catch { }
    [void][U9.W]::PostMessage([U9.W]::FindWindow([NullString]::Value, 'Cyberpunk Mods (dev)'), 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
    for ($i = 0; $i -lt 60 -and -not $p.HasExited; $i++) { Start-Sleep -Milliseconds 500 }
    if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force }
    Write-Host ("RESULT: {0} passed, {1} failed" -f $script:n, $script:f)
}
