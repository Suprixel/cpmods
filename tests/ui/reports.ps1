# Reports page: crash kinds (filter, groups, pattern), the crash pane (cause, suspects, steps), a launch still loading
# (refreshed by itself, no false "did not load"): hidden -Dev window on a sandbox copy, /api/launch answered in the page.
$sp = $PSScriptRoot; $Sb = Join-Path ([IO.Path]::GetTempPath()) 'cpmods-uisb'
pwsh -NoProfile -File "$sp\sandbox.ps1" -Sb $Sb | Out-Null; if ($LASTEXITCODE) { throw 'UI sandbox setup failed' }
. "$sp\cdp.ps1"
Add-Type -Namespace U16 -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(System.IntPtr h, uint m, System.IntPtr w, System.IntPtr l); [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern System.IntPtr FindWindow(string c, string t);'
$env:CPMODS_CDP = '9339'; $env:CPMODS_SAVES = "$Sb\savedgames"; $env:CPMODS_CONFIG = "$Sb\gameconfig"; $env:CPMODS_NOLAUNCH = '1'; $env:CPMODS_STEAM = "$Sb\steam"; $env:CPMODS_RTSS = "$Sb\rtss"
$p = Start-Process (Get-Command pwsh).Source -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$Sb\server.ps1`"", '-Dev', '-Open' -WindowStyle Hidden -PassThru
$script:f = 0; $script:n = 0
function Check([bool]$Ok, [string]$Msg) { if ($Ok) { $script:n++; Write-Host "ok   $Msg" } else { $script:f++; Write-Host "FAIL $Msg" -ForegroundColor Red } }
function Q([string]$s) { ConvertTo-Json $s -Compress }
function Click([string]$Sel) { Js "(() => { const e = document.querySelector($(Q $Sel)); if (!e) return 'missing'; e.click(); return 'ok'; })()" }
function WaitJs([string]$Expr, [int]$Ms = 12000) { $sw = [Diagnostics.Stopwatch]::StartNew(); while ($sw.ElapsedMilliseconds -lt $Ms) { $v = Js $Expr; if ($v -eq $true -or ($v -and "$v" -notlike 'JS ERROR*' -and $v -isnot [bool])) { return $v }; Start-Sleep -Milliseconds 250 }; $null }
function Yes([string]$Expr, [int]$Ms = 12000) { (WaitJs $Expr $Ms) -eq $true }
function Txt([string]$Sel) { Js "(document.querySelector($(Q $Sel)) || {}).innerText || ''" }
# two GPU crashes (one seen by Advanced Crash Reporter, naming ModA as running), one freeze; the launch is still loading
$stub = @'
(() => {
  const t = s => new Date(Date.now() - s * 1000).toISOString().slice(0, 19);
  const acr = { file: 'a.txt', log: 'bin\\x64\\plugins\\AdvancedCrashReporter\\reports\\a.txt', title: 'GPU CRASH (graphics device removed)', summary: 'The graphics card failed while the game was drawing.', verdict: 'Unknown culprit', technical: 'redDispatcher2 reported a GPU crash', what: ['The graphics card failed while the game was drawing.', 'The game only noticed the reset on its next call.'], steps: ['Load the same save with path tracing off.', 'Disable ReShade for a test.'], running: [], hooks: [], culprit: null, culpritMod: null };
  const crashes = [
    { id: 'Cyberpunk2077-1', time: t(100), kind: 'gpu', when: 'during play', uptime: 1500, source: 'game', message: 'Gpu Crash for unknown reasons!', signature: 'Cyberpunk2077.exe+0x1', module: 'Cyberpunk2077.exe', same: 1, sameKind: 1, events: [{ source: 'nvlddmkm', id: 153, text: 'Error occurred on GPUID: 800', n: 2 }], gpu: 'Test GPU', driver: '1.0', vramUsed: 10000, vramTotal: 12000, acr, suspects: [{ mod: 'ModA', why: 'its code (a.dll) was running when it happened', strong: true }, { mod: 'ModD', why: 'it hooks a game function on the crashed call path', strong: false }], stack: [], plugins: [] },
    { id: 'Cyberpunk2077-2', time: t(9000), kind: 'gpu', when: 'during play', uptime: 900, source: 'game', message: 'Gpu Crash for unknown reasons!', signature: 'Cyberpunk2077.exe+0x1', module: 'Cyberpunk2077.exe', same: 1, sameKind: 1, events: [], suspects: [], stack: [], plugins: [] },
    { id: 'acr-hang', time: t(20000), kind: 'hang', when: 'during play', uptime: 3000, source: 'acr', same: 0, sameKind: 0, events: [], acr: Object.assign({}, acr, { title: 'THREAD 1 STALLED', verdict: 'Likely culprit: ModE', culpritMod: 'ModE', steps: ['Update or disable ModE.'] }), suspects: [{ mod: 'ModE', why: 'Advanced Crash Reporter names it', strong: true }], stack: [], plugins: [] }];
  window.__launchCalls = 0;
  const launch = () => ({ checked: new Date().toISOString(), none: false, settled: window.__settled === true, pending: window.__settled ? [] : ['Cyber Engine Tweaks'], acr: true,
    session: { start: t(30), end: null, seconds: 30, result: 'running', product: '2.50', red4ext: '1.31.1' },
    stages: [{ key: 'start', title: 'Game started', status: 'ok', detail: 'Version 2.50' }, { key: 'cet', title: 'Cyber Engine Tweaks loaded Lua mods', status: window.__settled ? 'ok' : 'run', detail: window.__settled ? '3 mods loaded' : 'Still starting, 1 mods loaded' }, { key: 'end', title: 'Still running', status: 'run', detail: 'Running since now' }],
    mods: [{ name: 'ModF', kinds: ['cet'], status: window.__settled ? 'ok' : 'wait', notes: [{ level: 'info', text: window.__settled ? 'Cyber Engine Tweaks loaded it' : 'Still loading: Cyber Engine Tweaks has not finished yet.' }] }],
    crashes, history: [], untested: [], issues: window.__settled ? [] : [{ level: 'info', title: 'Mods are still loading', detail: 'Cyber Engine Tweaks has not finished yet.' }] });
  // launches recorded with their mods: ModA on in the 4 that crashed (3 h), off in the others (11 h, one freeze); ModB always on
  const H = x => new Date(Date.now() - x * 36e5).toISOString().slice(0, 19);
  const blame = { sets: [['ModA', 'ModB'], ['ModB']],
    sessions: [[100, 98, 1], [90, 87, 1], [80, 77, 1], [70, 69, 0], [60, 59.5, 0], [50, 49, 0], [40, 37, 1], [30, 29.5, 0]].map(([a, e, s]) => ({ at: H(a), end: H(e), set: s, vanilla: false, bisect: false })),
    crashes: [[69.02, 'gpu', ['ModA']], [59.52, 'gpu', ['ModB']], [49.02, 'gpu', ['ModB']], [29.52, 'gpu', []], [37.5, 'hang', []]].map(([x, k, s], i) => ({ id: 'b' + i, time: H(x), kind: k, strong: s })),
    bisects: [{ started: H(20), ended: H(18), scope: ['ModA', 'ModB'], rounds: 3, outcome: 'found', culprit: 'ModA' }] };
  const real = window.fetch, json = o => Promise.resolve(new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json' } }));
  window.fetch = (u, o) => /\/api\/launch/.test(String(u)) ? (window.__launchCalls++, json(launch())) : /\/api\/blame/.test(String(u)) ? json(blame)
    : /\/api\/support/.test(String(u)) ? (window.__support = JSON.parse(o.body), json({ dir: 'x', report: 'x/crash-report.md', zip: 'x/crash-logs.zip' })) : real(u, o);
})();
'@
try {
    Connect-Cdp 9339; [void](Invoke-Cdp 'Runtime.enable'); [void](Invoke-Cdp 'Page.enable')
    [void](Invoke-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 1500; height = 1000; deviceScaleFactor = 1; mobile = $false })
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/settings' }); [void](WaitJs 'document.querySelector("#nav [data-page=reports]")')
    [void](Js $stub)
    [void](Click '#nav [data-page=reports]')
    Check (Yes '/Mods are still loading/.test(document.getElementById("rep-body").innerText)') 'launch still loading: the report says so'
    Check (Yes '!!document.querySelector(".pipe-step.run")') 'a framework still loading shows as running in the flow'
    Check (Yes '(document.querySelector("[data-act=rep-tab].on") || {}).dataset?.v === "history" && document.querySelector("[data-act=rep-tab]").dataset.v === "history"') 'Play sessions: the first tab and the one shown at first'
    [void](Click '[data-act=rep-tab][data-v=mods]'); [void](Click '[data-act=rep-mods][data-v=all]')
    Check (Yes '/Still loading/.test(document.getElementById("rep-body").innerText) && !/did not/.test(document.getElementById("rep-body").innerText)') 'mods tab: the CET mod waits, no "did not load"'
    $c0 = Js 'window.__launchCalls'
    [void](Js 'window.__settled = true')
    Check (Yes '!/Mods are still loading/.test(document.getElementById("rep-body").innerText)' 20000) "unsettled report refreshed by itself ($c0 -> $(Js 'window.__launchCalls') calls)"
    $c1 = Js 'window.__launchCalls'; Start-Sleep -Seconds 10
    Check ((Js 'window.__launchCalls') -eq $c1) 'settled: no more refreshes'
    [void](Click '[data-act=rep-tab][data-v=crashes]')
    Check (Yes '!!document.querySelector("[data-act=crash-kind][data-v=gpu]") && /GPU crash\s*2/.test(document.querySelector("[data-act=crash-kind][data-v=gpu]").innerText)') 'crashes: a filter per kind with its count'
    Check (Yes '/2 of the last 3 reports: GPU crash/.test(document.getElementById("rep-body").innerText)') 'crashes: the pattern line names the kind that keeps coming back'
    $bl = 'document.getElementById("rep-blame").innerText'
    Check (Yes "/Which mods the crashes follow/.test($bl) && /Crashed 4 times in 3 h with it on, once in 11 h with it off/.test($bl)") 'blame: ModA, crashes per hour played on and off'
    Check (Yes "/under 1%/.test($bl) && /Named in 1 crash report/.test($bl) && /pointed to it too/.test($bl)") 'blame: chance of luck; the crash report and troubleshooting agree'
    Check (Yes 'document.querySelectorAll("#rep-blame .suspect").length === 1 && !!document.querySelector("#rep-blame .mchip[data-name=ModB]")') 'blame: ModB, on at every launch, only as named in crash reports'
    [void](Click '[data-act=crash-kind][data-v=hang]')
    Check (Yes 'document.querySelectorAll("#rep-body [data-act=open-crash]").length === 1 && /Freeze/.test(document.getElementById("rep-body").innerText)') 'crashes: the Freeze filter shows only the freeze'
    Check (Yes "/Freeze only/.test($bl) && /Too few crashes to compare yet \(1 crash in 8 launches\)/.test($bl)") 'blame: follows the kind filter'
    [void](Click '[data-act=crash-kind][data-v=all]'); [void](Click '[data-act=crash-group][data-v=kind]')
    Check (Yes 'document.querySelectorAll("#rep-body .lg-head").length === 2') 'crashes: grouped by kind'
    [void](Save-Shot (Join-Path ([IO.Path]::GetTempPath()) 'cpmods-reports-blame.jpg') 0.6)
    [void](Click '#rep-blame [data-act=blame-bisect]')
    Check (Yes '!!document.querySelector("#pane [data-bsel=ModA]:checked") && document.querySelectorAll("#pane [data-bsel]:checked").length === 1') 'blame: Test it with troubleshooting picks ModA'
    [void](Click '#rep-body [data-act=open-crash][data-id="Cyberpunk2077-1"]')
    Check (Yes '/Most likely cause/i.test(document.getElementById("pane").innerText) && /Unknown culprit/.test(document.getElementById("pane").innerText)') 'crash pane: cause with the verdict of Advanced Crash Reporter'
    Check (Yes '!!document.querySelector("#pane .suspect [data-act=issue-off][data-name=ModA]")') 'crash pane: the running mod is a suspect with Turn off'
    Check (Yes '/path tracing off/.test(document.getElementById("pane").innerText) && /from Advanced Crash Reporter/.test(document.getElementById("pane").innerText)') 'crash pane: its steps to try'
    Check (Yes '/Same crash spot as 1 other report/.test(document.getElementById("pane").innerText)') 'crash pane: same spot as the other GPU crash'
    Check (Yes '/memory access error|driver logged an error/.test(document.getElementById("pane").innerText) && /83%/.test(document.getElementById("pane").innerText)') 'crash pane: what Windows logged, graphics memory in use'
    Check (Yes '/Also involved/i.test(document.getElementById("pane").innerText) && /ModD/.test(document.getElementById("pane").innerText)') 'crash pane: the hook is weaker evidence, listed apart'
    Check ([bool](Js 'typeof crashSummary === "undefined"')) 'helpers stay private to the app'
    [void](Click '#pane [data-act=crash-bundle]')
    Check (Yes '!!window.__support' 30000) 'crash pane: Full report asks the server for the bundle'
    Check ([bool](Js 'window.__support.crash === "Cyberpunk2077-1" && /What cpmods suggests trying/.test(window.__support.intro) && /path tracing off/.test(window.__support.intro) && window.__support.kinds.gpu === "GPU crash" && Array.isArray(window.__support.compat)')) 'crash pane: the bundle gets the summary, the steps and the kind names'
    [void](Save-Shot (Join-Path ([IO.Path]::GetTempPath()) 'cpmods-reports-crash.jpg') 0.6)
    $err = @(Get-CdpErrors)
    Check ($err.Count -eq 0) "no page errors ($($err -join ' | '))"
}
catch { $script:f++; Write-Host "FAIL (stopped) $($_.Exception.Message)" -ForegroundColor Red }
finally {
    try { $script:ws.Dispose() } catch { }
    [void][U16.W]::PostMessage([U16.W]::FindWindow([NullString]::Value, 'Cyberpunk Mods (dev)'), 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
    for ($i = 0; $i -lt 60 -and -not $p.HasExited; $i++) { Start-Sleep -Milliseconds 500 }
    if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force; 'dev server had to be stopped' } else { 'dev window closed, server exited' }
    Write-Host ("RESULT: {0} passed, {1} failed" -f $script:n, $script:f)
}
