# Requirements in the Library (hidden -Dev window on a sandbox copy, Nexus answers stubbed in the page):
# removing a mod offers what only it needed (chains too, shared ones not), the Unused filter, and a failed Nexus
# lookup is not asked again at every Library redraw
$sp = $PSScriptRoot; $Sb = Join-Path ([IO.Path]::GetTempPath()) 'cpmods-uisb'
pwsh -NoProfile -File "$sp\sandbox.ps1" -Sb $Sb | Out-Null; if ($LASTEXITCODE) { throw 'UI sandbox setup failed' }
$inst = {
    param($Sb, $n, $mid)
    Import-Module "$Sb\lib\cpmods.psm1" -Force -DisableNameChecking; Set-CpContext 'uisb' $true
    $d = "$Sb\src\$n"; New-Item -ItemType Directory -Force "$d\archive\pc\mod" | Out-Null; Set-Content "$d\archive\pc\mod\$n.archive" $n -NoNewline
    Compress-Archive "$d\*" "$Sb\downloads\$n.zip" -Force
    Install-ModArchive "$Sb\downloads\$n.zip" ([ordered]@{ name = $n; version = '1'; source = "nexus:$mid/1"; modId = $mid; fileId = 1; fileName = "$n main" }) | Out-Null
}
# ReqX: needed by UserA and UserB; OnlyDep: only by UserA, and it needs Deeper; Lonely: a resource nothing needs
foreach ($x in @('ReqX', 9301), @('UserA', 9302), @('OnlyDep', 9303), @('UserB', 9304), @('Lonely', 9305), @('Deeper', 9306)) { pwsh -NoProfile -Command $inst -args $Sb, $x[0], $x[1] }
. "$sp\cdp.ps1"
$script:devInfo = "$Sb\state\server-dev.json"
Add-Type -Namespace U19 -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(System.IntPtr h, uint m, System.IntPtr w, System.IntPtr l); [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern System.IntPtr FindWindow(string c, string t);'
$env:CPMODS_CDP = '9339'; $env:CPMODS_SAVES = "$Sb\savedgames"; $env:CPMODS_CONFIG = "$Sb\gameconfig"; $env:CPMODS_NOLAUNCH = '1'; $env:CPMODS_STEAM = "$Sb\steam"; $env:CPMODS_RTSS = "$Sb\rtss"
$p = Start-Process (Get-Command pwsh).Source -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$Sb\server.ps1`"", '-Dev', '-Open' -WindowStyle Hidden -PassThru
$script:f = 0; $script:n = 0
function Check([bool]$Ok, [string]$Msg) { if ($Ok) { $script:n++; Write-Host "ok   $Msg" } else { $script:f++; Write-Host "FAIL $Msg" -ForegroundColor Red } }
function Q([string]$s) { ConvertTo-Json $s -Compress }
function Click([string]$Sel) { Js "(() => { const e = document.querySelector($(Q $Sel)); if (!e) return 'missing'; e.click(); return 'ok'; })()" }
function WaitJs([string]$Expr, [int]$Ms = 12000) { $sw = [Diagnostics.Stopwatch]::StartNew(); while ($sw.ElapsedMilliseconds -lt $Ms) { $v = Js $Expr; if ($v -eq $true -or ($v -and "$v" -notlike 'JS ERROR*' -and $v -isnot [bool])) { return $v }; Start-Sleep -Milliseconds 250 }; $null }
function Yes([string]$Expr, [int]$Ms = 12000) { (WaitJs $Expr $Ms) -eq $true }
function Api([string]$Path) { $j = Get-Content $script:devInfo -Raw | ConvertFrom-Json; Invoke-RestMethod "http://localhost:$($j.port)$Path" -Headers @{ 'X-Cp-Token' = $j.token } }
function Act([string]$Act, [hashtable]$Data = @{}) {
    $attrs = (@("data-act=`"$Act`"") + @($Data.Keys | ForEach-Object { "data-$_=`"$($Data[$_])`"" })) -join ' '
    Js "(() => { const b = document.createElement('div'); b.innerHTML = $(Q "<button $attrs></button>"); const x = b.firstChild; document.body.appendChild(x); x.click(); x.remove(); return 'ok'; })()"
}
# what Nexus says each mod needs (as the update check stores it); every Nexus query answered here, lookups failing (busy)
$seed = @'
(() => {
  const M = (r, c) => ({ u: 0, n: '', av: '', a: '', c: c || 'Gameplay', r });
  localStorage.setItem('cpmods.meta', JSON.stringify({ 9301: M([], 'Modders Resources'), 9302: M([9301, 9303]), 9303: M([9306], 'Modders Resources'), 9304: M([9301]), 9305: M([], 'Modders Resources'), 9306: M([], 'Modders Resources') }));
  window.__lookups = 0;
  const real = window.fetch;
  window.fetch = (u, o) => {
    if (!/\/api\/gql/.test(String(u))) return real(u, o);
    if (o && /legacyModsByDomain/.test(o.body)) { window.__lookups++; return Promise.resolve(new Response('{"error":"Nexus is busy (1015)"}', { status: 429, headers: { 'Content-Type': 'application/json' } })); }
    return Promise.resolve(new Response('{"data":{}}', { headers: { 'Content-Type': 'application/json' } }));
  };
})();
'@
$names = '(Api "/api/state").mods | ForEach-Object name'
try {
    Connect-Cdp 9339; [void](Invoke-Cdp 'Runtime.enable'); [void](Invoke-Cdp 'Page.enable')
    [void](Invoke-Cdp 'Page.addScriptToEvaluateOnNewDocument' @{ source = $seed })
    [void](Invoke-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 1500; height = 1000; deviceScaleFactor = 1; mobile = $false })
    # another address than the open one, so the page really loads again (with the seed above)
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/?seed=1#/library' }); [void](WaitJs 'window.__lookups !== undefined && document.querySelector("[data-act=lib-filter][data-v=unused]")')
    Check (Yes '/Unused\s*1/.test(document.querySelector("[data-act=lib-filter][data-v=unused]").innerText)') 'Unused: 1 (Lonely); ReqX and OnlyDep are still needed'
    [void](Click '[data-act=lib-filter][data-v=unused]')
    Check (Yes '(() => { const t = [...document.querySelectorAll("#lib-list .lib-row .t")].map(x => x.textContent); return t.length === 1 && t[0] === "Lonely"; })()') 'Unused filter lists Lonely only'
    [void](Click '[data-act=lib-filter][data-v=all]')
    [void](Act 'mod-remove' @{ name = 'UserA' })
    Check (Yes '!!document.querySelector("#modal [data-pick]")') 'remove UserA: asks with a list of requirements'
    $picks = Js '[...document.querySelectorAll("#modal [data-pick]")].map(x => x.dataset.pick + (x.checked ? "+" : "-")).sort().join(",")'
    Check ($picks -eq 'Deeper+,OnlyDep+') "remove UserA: offers OnlyDep and what only it needs, ticked; not the shared ReqX nor Lonely ($picks)"
    [void](Click '#modal [data-m=go]')
    $sw = [Diagnostics.Stopwatch]::StartNew(); $left = $null
    while ($sw.ElapsedMilliseconds -lt 30000) { $left = @(Invoke-Expression $names); if ($left -notcontains 'UserA' -and $left -notcontains 'OnlyDep' -and $left -notcontains 'Deeper') { break }; Start-Sleep -Milliseconds 500 }
    Check ($left -notcontains 'UserA' -and $left -notcontains 'OnlyDep' -and $left -notcontains 'Deeper' -and $left -contains 'ReqX' -and $left -contains 'UserB' -and $left -contains 'Lonely') "after: $($left -join ', ')"
    [void](WaitJs '![...document.querySelectorAll("#lib-list .lib-row .t")].some(x => /UserA|OnlyDep/.test(x.textContent))')
    [void](Act 'mod-remove' @{ name = 'UserB' })
    Check (Yes '!document.getElementById("modal").hidden && /ReqX/.test(document.getElementById("modal").innerText) && !!document.querySelector("#modal [data-pick=ReqX]")') 'remove UserB: ReqX is offered now that nothing else needs it'
    [void](Click '#modal [data-m=""]')
    Check ((Js 'window.__lookups') -eq 0) 'no Nexus lookups while every mod is known'
    # a mod Nexus could not be asked about: one lookup, then none at the next redraws (5 minutes)
    pwsh -NoProfile -Command $inst -args $Sb, 'NoMeta', 9307
    Check (Yes 'window.__lookups === 1 && /Unused\s*\?/.test(document.querySelector("[data-act=lib-filter][data-v=unused]").innerText)' 20000) "a failed lookup: asked once ($(Js 'window.__lookups'))"
    foreach ($v in 'mods', 'off', 'all', 'mods', 'all') { [void](Click "[data-act=lib-filter][data-v=$v]"); Start-Sleep -Milliseconds 400 }
    Start-Sleep -Seconds 3
    Check ((Js 'window.__lookups') -eq 1) "redraws after the failure do not ask Nexus again ($(Js 'window.__lookups'))"
    $err = @(Get-CdpErrors)
    Check ($err.Count -eq 0) "no page errors ($($err -join ' | '))"
}
catch { $script:f++; Write-Host "FAIL (stopped) $($_.Exception.Message)" -ForegroundColor Red }
finally {
    try { $script:ws.Dispose() } catch { }
    [void][U19.W]::PostMessage([U19.W]::FindWindow([NullString]::Value, 'Cyberpunk Mods (dev)'), 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
    for ($i = 0; $i -lt 60 -and -not $p.HasExited; $i++) { Start-Sleep -Milliseconds 500 }
    if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force; 'dev server had to be stopped' } else { 'dev window closed, server exited' }
    Write-Host ("RESULT: {0} passed, {1} failed" -f $script:n, $script:f)
}
