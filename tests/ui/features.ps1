# 1.16 features in the hidden -Dev window on a sandbox copy: saves browser, Ctrl+K, settings files editor, play sessions,
# layout settings, the update window, page fade and picture fade-in
$sp = $PSScriptRoot; $Sb = Join-Path ([IO.Path]::GetTempPath()) 'cpmods-uisb'
pwsh -NoProfile -File "$sp\sandbox.ps1" -Sb $Sb | Out-Null; if ($LASTEXITCODE) { throw 'UI sandbox setup failed' }
# the sandbox saves get pictures and details: saves 1 and 2 in one playthrough, 3 in another
$sv = Join-Path $Sb 'savedgames\CD Projekt Red\Cyberpunk 2077'
$png = [Convert]::FromBase64String('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
foreach ($i in 1..3) {
    [IO.File]::WriteAllBytes("$sv\ManualSave-$i\screenshot.png", $png)
    @{ Data = @{ metadata = @{ playthroughID = $(if ($i -lt 3) { 'abc123' } else { 'def456' }); level = 10 + $i; lifePath = 'Nomad'; playTime = 3600 * $i; bodyGender = 'Female' } } } | ConvertTo-Json -Depth 5 | Set-Content "$sv\ManualSave-$i\metadata.9.json"
}
. "$sp\cdp.ps1"
$script:devInfo = "$Sb\state\server-dev.json"
Add-Type -Namespace U17 -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(System.IntPtr h, uint m, System.IntPtr w, System.IntPtr l); [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern System.IntPtr FindWindow(string c, string t);'
$env:CPMODS_CDP = '9339'; $env:CPMODS_SAVES = "$Sb\savedgames"; $env:CPMODS_CONFIG = "$Sb\gameconfig"; $env:CPMODS_NOLAUNCH = '1'
$p = Start-Process (Get-Command pwsh).Source -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$Sb\server.ps1`"", '-Dev', '-Open' -WindowStyle Hidden -PassThru
$script:f = 0; $script:n = 0
function Check([bool]$Ok, [string]$Msg) { if ($Ok) { $script:n++; Write-Host "ok   $Msg" } else { $script:f++; Write-Host "FAIL $Msg" -ForegroundColor Red } }
function Q([string]$s) { ConvertTo-Json $s -Compress }
function Click([string]$Sel) { Js "(() => { const e = document.querySelector($(Q $Sel)); if (!e) return 'missing'; e.click(); return 'ok'; })()" }
function WaitJs([string]$Expr, [int]$Ms = 12000) { $sw = [Diagnostics.Stopwatch]::StartNew(); while ($sw.ElapsedMilliseconds -lt $Ms) { $v = Js $Expr; if ($v -eq $true -or ($v -and "$v" -notlike 'JS ERROR*' -and $v -isnot [bool])) { return $v }; Start-Sleep -Milliseconds 250 }; $null }
function Yes([string]$Expr, [int]$Ms = 12000) { (WaitJs $Expr $Ms) -eq $true }
function Api([string]$Path) { $j = Get-Content $script:devInfo -Raw | ConvertFrom-Json; Invoke-RestMethod "http://localhost:$($j.port)$Path" -Headers @{ 'X-Cp-Token' = $j.token } }
# a button that runs one data-act action through the page's own click handler
function Act([string]$Act, [hashtable]$Data = @{}) {
    $attrs = (@("data-act=`"$Act`"") + @($Data.Keys | ForEach-Object { "data-$_=`"$($Data[$_])`"" })) -join ' '
    Js "(() => { const b = document.createElement('div'); b.innerHTML = $(Q "<button $attrs></button>"); const x = b.firstChild; document.body.appendChild(x); x.click(); x.remove(); return 'ok'; })()"
}
function Key([string]$K, [string]$Mods = '') { Js "document.dispatchEvent(new KeyboardEvent('keydown', { key: $(Q $K), bubbles: true, cancelable: true$(if ($Mods -match 'c') { ', ctrlKey: true' }) }))" }
function TypeIn([string]$Sel, [string]$Text, [string]$Ev = 'input') { Js "(() => { const i = document.querySelector($(Q $Sel)); i.value = $(Q $Text); i.dispatchEvent(new Event($(Q $Ev), { bubbles: true })); return 'ok'; })()" }
$blame = @'
(() => {
  const H = x => new Date(Date.now() - x * 36e5).toISOString().slice(0, 19);
  const blame = { sets: [['ModA', 'ModD'], ['ModD'], ['ModD', 'ModE']],
    sessions: [{ at: H(30), end: H(29), set: 0 }, { at: H(20), end: H(19.5), set: 1 }, { at: H(10), end: H(9), set: 2 }, { at: H(5), end: null, set: 2, vanilla: true }],
    crashes: [{ id: 'c1', time: H(19.5), kind: 'gpu', strong: [] }], bisects: [] };
  const upd = { current: '1.15.3', can: true, latest: '1.16.0', newer: true, notes: 'x', page: 'https://github.com/x/y/releases/tag/v1.16.0', date: '2026-12-05', sha256: 'a',
    history: [{ v: '1.16.0', date: '2026-12-05', notes: '**New saves browser and faster pages.**\n\n- **Saves browser.** Pictures and `level` per save.\n- **Ctrl+K.** Search everything.\n\n## Fixes\n- A plain item with [a link](https://example.com).' },
      { v: '1.15.4', date: '2026-12-04', notes: '- **Older fix.** Something.' }] };
  const real = window.fetch, json = o => Promise.resolve(new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json' } }));
  window.fetch = (u, o) => /\/api\/blame/.test(String(u)) ? json(blame) : /\/api\/update/.test(String(u)) && !(o && o.method === 'POST') ? json(upd) : /\/api\/update/.test(String(u)) ? (window.__updPosted = true, json({ ok: true })) : real(u, o);
})();
'@
try {
    Connect-Cdp 9339; [void](Invoke-Cdp 'Runtime.enable'); [void](Invoke-Cdp 'Page.enable')
    [void](Invoke-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 1500; height = 1000; deviceScaleFactor = 1; mobile = $false })
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/game' }); [void](WaitJs 'document.querySelector("#g-backups [data-tool=saves]")')
    [void](Js $blame)

    # page fade
    [void](Click '#nav [data-page=library]')
    Check (Yes 'document.getElementById("page").classList.contains("page-in")') 'page switch: the page fades in'
    [void](Click '#nav [data-page=game]'); [void](WaitJs 'document.querySelector("#g-backups [data-tool=saves]")')

    # saves browser
    [void](Click '#g-backups [data-tool=saves]')
    Check (Yes 'document.querySelectorAll("#pane .pt-card").length === 2 && document.querySelectorAll("#pane .save-tile").length === 3') 'saves: 3 saves in 2 playthroughs'
    Check (Yes '[...document.querySelectorAll("#pane .pt-card")].every(c => /Nomad, female V · level 1[123]/.test(c.innerText))') 'saves: playthrough details (life path, level)'
    Check (Yes '[...document.querySelectorAll("#pane .save-pic img")].some(i => i.classList.contains("in") && i.naturalWidth === 1)') 'saves: pictures load through the token URL and fade in'
    [void](TypeIn '#pane input.pt-name[data-pt=abc123]' "Alex's game" 'change')
    Check (Yes '/Alex/.test(document.querySelector("#pane .pt-title b").innerText)') 'saves: a playthrough gets a name'
    [void](Js '(() => { const c = document.querySelector("#pane [data-ptprot=abc123]"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); })()')
    Check (Yes '!!document.querySelector("#pane .pt-card.prot .pt-copy")') 'saves: protected playthrough shows its copy line'
    $sw = [Diagnostics.Stopwatch]::StartNew(); $cp = $null
    while ($sw.ElapsedMilliseconds -lt 20000 -and -not $cp) { Start-Sleep -Milliseconds 500; $cp = @((Api '/api/backups').saves | Where-Object { $_.reason -like 'Before a launch*' })[0] }
    Check ($cp -and @($cp.saves).Count -eq 2) "saves: protecting copies its 2 saves at once ($(@($cp.saves).Count))"
    $pt = (Api '/api/saves').playthroughs.abc123
    Check ($pt.label -eq "Alex's game" -and $pt.protect) 'saves: name and protection stored'

    # Ctrl+K
    [void](Key 'Escape')
    [void](Key 'k' 'c')
    Check (Yes '!!document.querySelector("#modal .cmdk") && document.activeElement && document.activeElement.id === "cmdk-q"') 'Ctrl+K: the search box opens focused'
    [void](TypeIn '#cmdk-q' 'modE')
    Check (Yes '[...document.querySelectorAll(".cmdk-item")].some(b => /ModE/.test(b.innerText)) && [...document.querySelectorAll(".cmdk-group")].some(g => g.innerText === "YOUR MODS" || /your mods/i.test(g.innerText))') 'Ctrl+K: finds an installed mod'
    Check (Yes '[...document.querySelectorAll(".cmdk-item")].some(b => /Search Nexus for "modE"/.test(b.innerText))') 'Ctrl+K: offers a Nexus search'
    [void](TypeIn '#cmdk-q' 'compat')
    [void](Key 'Enter')
    Check (Yes 'document.getElementById("modal").hidden && /compat/.test(location.hash)') 'Ctrl+K: Enter opens the first match (Compatibility)'
    [void](Key 'k' 'c'); [void](TypeIn '#cmdk-q' 'zzzz-nothing')
    Check (Yes 'document.querySelectorAll(".cmdk-item").length === 2 && document.querySelectorAll(".cmdk-group").length === 1') 'Ctrl+K: no match: only the Nexus and settings searches'
    [void](Key 'Escape')
    Check (Yes 'document.getElementById("modal").hidden') 'Ctrl+K: Esc closes'

    # settings files editor (ModF: settings.json written by the mod)
    [void](Act 'cfg-open' @{ name = 'ModF' })
    Check (Yes '!!document.getElementById("cfg-text") && /"setting":1/.test(document.getElementById("cfg-text").value)') 'editor: the one file opens at once'
    Check (Yes '/written by the mod/.test(document.querySelector("#pane .cfg-files").innerText)') 'editor: marks a file the mod wrote itself'
    [void](TypeIn '#cfg-text' '{"setting":')
    Check (Yes 'document.getElementById("cfg-check").classList.contains("bad") && document.getElementById("cfg-save").textContent === "Save anyway"') 'editor: invalid JSON shows the problem, Save anyway'
    [void](TypeIn '#cfg-text' '{"setting":2}')
    Check (Yes 'document.getElementById("cfg-check").classList.contains("ok") && !document.getElementById("cfg-save").disabled') 'editor: valid again'
    [void](Key 's' 'c')
    Check (Yes '!!document.querySelector("#pane [data-act=cfg-undo]")') 'editor: Ctrl+S saves, previous version kept'
    Check ((Get-Content "$Sb\game\bin\x64\plugins\cyber_engine_tweaks\mods\ModF\settings.json" -Raw) -eq '{"setting":2}') 'editor: the file on disk changed'
    [void](Click '#pane [data-act=cfg-undo]')
    Check (Yes '/"setting":1/.test(document.getElementById("cfg-text").value)') 'editor: put back the previous version'
    # typed but not saved: closing keeps the text (with a warning) until the file opens again
    [void](TypeIn '#cfg-text' '{"setting":3}')
    [void](Key 'Escape')
    Check (Yes '!document.getElementById("cfg-text") && /Not saved yet/.test(document.getElementById("toasts").innerText)') 'editor: closing with typed changes warns'
    [void](Act 'cfg-open' @{ name = 'ModF' })
    Check (Yes '(document.getElementById("cfg-text") || {}).value === "{\"setting\":3}" && !document.getElementById("cfg-save").disabled') 'editor: the typed changes come back, not saved yet'
    [void](Click '#cfg-revert')
    [void](Key 'Escape')
    [void](Act 'cfg-open' @{ name = 'ModF' })
    Check (Yes '/"setting":1/.test((document.getElementById("cfg-text") || {}).value) && document.getElementById("cfg-save").disabled') 'editor: undone typing is not kept'
    [void](Key 'Escape')

    # play sessions
    [void](Click '#nav [data-page=reports]')
    [void](WaitJs '!!document.querySelector("[data-act=rep-tab][data-v=history]")' 20000)
    [void](Click '[data-act=rep-tab][data-v=history]')
    Check (Yes 'document.querySelectorAll("#rep-body .ses").length === 4' 15000) 'sessions: one row per launch'
    Check (Yes 'document.querySelectorAll("#rep-body .ses.s-crash").length === 1 && !!document.querySelector("#rep-body .ses.s-crash [data-act=open-crash]")') 'sessions: the crash and its report'
    Check (Yes '/-1 ModA/.test(document.getElementById("rep-body").innerText) && /\+1 ModE/.test(document.getElementById("rep-body").innerText)') 'sessions: mods turned off and on since the session before'
    Check (Yes '/Without mods/.test(document.getElementById("rep-body").innerText)') 'sessions: a launch without mods'

    # layout settings
    [void](Act 'look' @{ k = 'nav'; v = 'top' })
    Check (Yes 'document.documentElement.getAttribute("data-nav") === "top" && getComputedStyle(document.querySelector(".side")).flexDirection === "row"') 'layout: navigation on top'
    [void](Act 'look' @{ k = 'corners'; v = 'angular' }); [void](Act 'look' @{ k = 'tint'; v = 'vivid' })
    Check (Yes 'document.documentElement.getAttribute("data-corners") === "angular" && document.documentElement.getAttribute("data-tint") === "vivid" && getComputedStyle(document.querySelector(".card")).clipPath !== "none"') 'layout: angular corners, vivid colors'
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/settings' }); [void](WaitJs '!!document.querySelector("#set-q")')
    Check (Yes 'document.documentElement.getAttribute("data-nav") === "top" && document.documentElement.getAttribute("data-corners") === "angular"') 'layout: kept after a reload (applied before the first paint)'
    [void](TypeIn '#set-q' 'corners')
    Check (Yes '!!document.querySelector("[data-act=look][data-k=corners][data-v=angular].on") && !!document.querySelector("select[data-look=zoom]")') 'layout: Settings shows the Layout rows'
    [void](TypeIn '#set-q' 'minimized')
    Check (Yes '!!document.querySelector("select[data-perf=park]") && !!document.querySelector("[data-perf=cv]")') 'settings: close-when-minimized and off-screen rows'
    [void](Act 'look' @{ k = 'nav'; v = 'side' }); [void](Act 'look' @{ k = 'corners'; v = 'rounded' }); [void](Act 'look' @{ k = 'tint'; v = 'normal' })
    Check (Yes '!document.documentElement.hasAttribute("data-nav") && !document.documentElement.hasAttribute("data-corners") && !document.documentElement.hasAttribute("data-tint")') 'layout: back to the defaults'

    # update window
    [void](Js $blame)
    [void](Act 'app-update-check'); Start-Sleep -Milliseconds 800
    [void](Act 'app-update')
    Check (Yes '!!document.querySelector("#modal .upd-card")') 'update window: opens'
    Check (Yes 'document.querySelectorAll("#modal .upd-ver").length === 2 && !!document.querySelector("#modal details.upd-ver.older") && document.querySelectorAll("#modal .upd-ver:not(.older) li").length === 3') 'update window: newest version open, the older one folded'
    Check (Yes 'document.querySelectorAll("#modal .upd-ver:not(.older) .li-h").length === 2 && !!document.querySelector("#modal .upd-ver code") && !!document.querySelector("#modal .upd-ver h4") && !!document.querySelector("#modal .upd-ver a[href=\"https://example.com\"]")') 'update window: titles, code, headings and links drawn (no raw markdown)'
    Check (Yes '!/\*\*/.test(document.querySelector("#modal .upd-body").innerText) && /1\.15\.3/.test(document.querySelector("#modal .upd-vers").innerText)') 'update window: no stray ** and the current version shown'
    [void](Save-Shot (Join-Path ([IO.Path]::GetTempPath()) 'cpmods-update-window.jpg') 0.6)
    [void](Click '#modal [data-m="0"]')
    Check (Yes 'document.getElementById("modal").hidden && !window.__updPosted') 'update window: Later closes without updating'

    # Back far: a panel more than 30 steps back is let go (memory) and opens again from its address
    [void](Act 'go' @{ page = 'library' }); [void](Act 'lib-open' @{ name = 'ModA' })
    [void](WaitJs 'location.hash === "#/library/files/ModA"')
    foreach ($i in 1..16) { [void](Act 'go' @{ page = 'game' }); [void](Act 'go' @{ page = 'library' }) }
    [void](Js 'history.go(-32)')
    Check (Yes 'location.hash === "#/library/files/ModA" && /ModA/.test(document.getElementById("pane").innerText)') "history: a panel 32 steps back opens again ($(Js 'location.hash'))"

    $err = @(Get-CdpErrors)
    Check ($err.Count -eq 0) "no page errors ($($err -join ' | '))"
}
catch { $script:f++; Write-Host "FAIL (stopped) $($_.Exception.Message)" -ForegroundColor Red }
finally {
    try { $script:ws.Dispose() } catch { }
    [void][U17.W]::PostMessage([U17.W]::FindWindow([NullString]::Value, 'Cyberpunk Mods (dev)'), 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
    for ($i = 0; $i -lt 60 -and -not $p.HasExited; $i++) { Start-Sleep -Milliseconds 500 }
    if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force; 'dev server had to be stopped' } else { 'dev window closed, server exited' }
    Write-Host ("RESULT: {0} passed, {1} failed" -f $script:n, $script:f)
}
