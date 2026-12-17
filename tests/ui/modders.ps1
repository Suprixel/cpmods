# Modders and grouping: the modder panel (filters, groups, follow), modders on Discover, the mod summary and "More by",
# Library groups by status and modder, Reports and Downloads groups: hidden -Dev window on a sandbox copy, Nexus answered in the page.
$sp = $PSScriptRoot; $Sb = Join-Path ([IO.Path]::GetTempPath()) 'cpmods-uisb'
pwsh -NoProfile -File "$sp\sandbox.ps1" -Sb $Sb | Out-Null; if ($LASTEXITCODE) { throw 'UI sandbox setup failed' }
$inst = {
    param($Sb, $n, $mid, $fid)
    Import-Module "$Sb\lib\cpmods.psm1" -Force -DisableNameChecking; Set-CpContext 'uisb' $true
    $d = "$Sb\src\$n"; New-Item -ItemType Directory -Force "$d\archive\pc\mod" | Out-Null; Set-Content "$d\archive\pc\mod\$n.archive" $n -NoNewline
    Compress-Archive "$d\*" "$Sb\downloads\$n.zip" -Force
    Install-ModArchive "$Sb\downloads\$n.zip" ([ordered]@{ name = $n; version = '1'; source = "nexus:$mid/$fid"; modId = $mid; fileId = $fid; fileName = "$n main" }) | Out-Null
}
# ids far above real Nexus ones
foreach ($x in @('NxA', 990001, 1), @('NxB', 990002, 2), @('NxC', 990003, 3), @('NxT1', 990021, 21), @('NxT2', 990022, 22), @('NxT3', 990023, 23)) { pwsh -NoProfile -Command $inst -args $Sb, $x[0], $x[1], $x[2] }
. "$sp\cdp.ps1"
Add-Type -Namespace U17 -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(System.IntPtr h, uint m, System.IntPtr w, System.IntPtr l); [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern System.IntPtr FindWindow(string c, string t);'
$env:CPMODS_CDP = '9339'; $env:CPMODS_SAVES = "$Sb\savedgames"; $env:CPMODS_CONFIG = "$Sb\gameconfig"; $env:CPMODS_NOLAUNCH = '1'; $env:CPMODS_STEAM = "$Sb\steam"; $env:CPMODS_RTSS = "$Sb\rtss"
$p = Start-Process (Get-Command pwsh).Source -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$Sb\server.ps1`"", '-Dev', '-Open' -WindowStyle Hidden -PassThru
$script:f = 0; $script:n = 0
function Check([bool]$Ok, [string]$Msg) { if ($Ok) { $script:n++; Write-Host "ok   $Msg" } else { $script:f++; Write-Host "FAIL $Msg" -ForegroundColor Red } }
function Q([string]$s) { ConvertTo-Json $s -Compress }
function Click([string]$Sel) { Js "(() => { const e = document.querySelector($(Q $Sel)); if (!e) return 'missing'; e.click(); return 'ok'; })()" }
function WaitJs([string]$Expr, [int]$Ms = 12000) { $sw = [Diagnostics.Stopwatch]::StartNew(); while ($sw.ElapsedMilliseconds -lt $Ms) { $v = Js $Expr; if ($v -eq $true -or ($v -and "$v" -notlike 'JS ERROR*' -and $v -isnot [bool])) { return $v }; Start-Sleep -Milliseconds 250 }; $null }
function Yes([string]$Expr, [int]$Ms = 12000) { (WaitJs $Expr $Ms) -eq $true }
function SetVal([string]$Sel, [string]$V, [string]$Ev = 'change') { [void](Js "(() => { const e = document.querySelector($(Q $Sel)); e.value = $(Q $V); e.dispatchEvent(new Event($(Q $Ev), { bubbles: true })); })()") }
$rows = 'document.querySelectorAll("#au-list .au-row").length'
# Nexus in the page: modder 99000501 made six mods (two installed), 99000502 made NxC, 99000504 made the three NxT; the launch report has ten mods
$stub = @'
(() => {
  const now = Date.now(), iso = d => new Date(now - d * 864e5).toISOString();
  const T = { memberId: 99000501, name: 'theTester', avatar: '' }, O = { memberId: 99000502, name: 'OtherDev', avatar: '' }, R = { memberId: 99000504, name: 'TriMaker', avatar: '' };
  const mod = (id, name, cat, e, d, up) => ({ modId: id, name, summary: name + ' summary', version: '1', author: up.name, updatedAt: iso(d), createdAt: iso(d + 30), endorsements: e, downloads: e * 10, adultContent: false, thumbnailUrl: '', thumbnailLargeUrl: '', modCategory: { name: cat }, uploader: up, tags: [], modRequirements: { nexusRequirements: { nodes: [] } } });
  const mine = [mod(990001, 'NxA Lights', 'Visuals and Graphics', 900, 3, T), mod(990002, 'NxB Scopes', 'Utilities', 500, 40, T), mod(990011, 'Tester LUT', 'Visuals and Graphics', 800, 10, T),
    mod(990012, 'Tester Weather', 'Visuals and Graphics', 300, 70, T), mod(990013, 'Tester Tool', 'Utilities', 100, 5, T), mod(990014, 'Tester Fog', 'Visuals and Graphics', 50, 400, T)];
  const all = mine.concat([mod(990003, 'NxC Thing', 'Gameplay', 70, 9, O)], [1, 2, 3].map(i => mod(990020 + i, 'NxT' + i, 'Gameplay', 20 - i, 12, R)));
  window.__gql = [];
  const answer = b => {
    const q = b.query, v = b.variables || {}, f = v.f || {};
    window.__gql.push(q.slice(0, 60));
    if (/m\d+: modFiles/.test(q)) return Object.fromEntries((q.match(/m\d+(?=:)/g) || []).map(k => [k, []]));
    const ids = (q.match(/modId: (\d+)/g) || []).map(x => +x.slice(7));
    if (/legacyModsByDomain/.test(q)) return { legacyModsByDomain: { nodes: all.filter(m => ids.includes(m.modId)).map(m => Object.assign({ pictureUrl: '', description: '' }, m)) }, modFiles: [] };
    if (/user\(id: 99000501\)/.test(q)) return { user: Object.assign({ recognizedAuthor: true, joined: '2016-01-01T00:00:00Z', kudos: 5, modCount: 6 }, T), mods: { totalCount: mine.length, nodes: mine } };
    if (f.uploader) return { mods: { nodes: [{ uploader: T }, { uploader: Object.assign({}, O, { name: 'TesterFan', memberId: 99000503 }) }] } };
    if (f.filter && f.filter[0] && f.filter[0].uploaderId) return { mods: { nodes: [{ updatedAt: new Date(now + 6e4).toISOString(), uploader: T }] } };
    if (/collections/.test(q)) return { collections: { nodes: [], totalCount: 0 } };
    return { mods: { totalCount: all.length, nodes: all } };
  };
  const launch = () => ({ checked: new Date().toISOString(), none: false, settled: true, pending: [], acr: true, session: { start: iso(0.01), end: iso(0.005), seconds: 400, result: 'ok' }, stages: [{ key: 'start', title: 'Game started', status: 'ok', detail: 'Version 2.50' }], crashes: [], history: [], untested: [], issues: [],
    mods: ['ModA', 'ModE', 'ModF', 'NxA', 'NxB', 'NxC', 'ModZ1', 'ModZ2', 'ModQ', 'ModR'].map((n, i) => ({ name: n, kinds: [i % 2 ? 'archive' : 'cet'], status: i === 0 ? 'error' : i === 1 ? 'warn' : 'ok', notes: [{ level: i === 0 ? 'error' : i === 1 ? 'warn' : 'info', text: n + ' note' }] })) });
  const real = window.fetch, json = o => Promise.resolve(new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json' } }));
  window.fetch = (u, o) => /\/api\/gql/.test(String(u)) ? json({ data: answer(JSON.parse(o.body)) }) : /\/api\/launch/.test(String(u)) ? json(launch()) : real(u, o);
})();
'@
try {
    Connect-Cdp 9339; [void](Invoke-Cdp 'Runtime.enable'); [void](Invoke-Cdp 'Page.enable')
    [void](Invoke-Cdp 'Page.addScriptToEvaluateOnNewDocument' @{ source = $stub })
    [void](Invoke-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 1500; height = 1000; deviceScaleFactor = 1; mobile = $false })
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/settings' }); [void](WaitJs 'document.querySelector("#nav [data-page=discover]")')
    # the window is already on the app: a new address is the same document, so the stub goes in by hand too
    [void](Js $stub)
    Check ((Js 'Array.isArray(window.__gql)') -eq $true) 'setup: Nexus answered in the page'

    # Discover: the author on a tile opens the modder panel
    # results from before the stub are reloaded through it
    [void](Click '#nav [data-page=discover]'); [void](WaitJs 'document.getElementById("b-sort")'); SetVal '#b-sort' 'downloads'
    Check (Yes '!!document.querySelector("#results .au-link[data-id=\"99000501\"]")') 'discover: the author on a tile is a link'
    [void](Click '#results .au-link[data-id="99000501"]')
    Check (Yes '/theTester/.test((document.querySelector("#pane h2") || {}).textContent || "") && /6 Cyberpunk mods/.test(document.getElementById("pane").textContent)') 'modder panel: name and number of mods'
    Check (Yes "$rows === 6") 'modder panel: all six mods listed'
    Check ((Js 'location.hash') -eq '#/discover/author/99000501') 'modder panel: has its own address'
    [void](Click '#pane [data-act=author-show][data-v=have]')
    Check (Yes "$rows === 2 && /NxA Lights/.test(document.getElementById('au-list').textContent)") 'filter: the two you have'
    [void](Click '#pane [data-act=author-show][data-v=not]')
    Check (Yes "$rows === 4 && !/NxA Lights/.test(document.getElementById('au-list').textContent)") 'filter: the four you do not have'
    [void](Click '#pane [data-act=author-show][data-v=all]')
    SetVal '#au-q' 'scope' 'input'
    Check (Yes "$rows === 1 && /NxB Scopes/.test(document.getElementById('au-list').textContent)") 'search: by part of the name'
    SetVal '#au-q' '' 'input'; SetVal '#au-cat' 'Utilities'
    Check (Yes "$rows === 2") 'category: Utilities has two'
    SetVal '#au-cat' ''; [void](Click '#pane [data-act=author-group][data-v=cat]')
    Check (Yes 'document.querySelectorAll("#au-list .lg-head").length === 2 && /Visuals and Graphics\s*4/.test(document.querySelector("#au-list .lg-head").textContent)') 'group by category: biggest group first, with its count'
    [void](Click '#pane [data-act=author-group][data-v=none]'); SetVal '#au-sort' 'name'
    Check (Yes '/NxA Lights/.test(document.querySelector("#au-list .au-row .t").textContent)') 'sort by name'
    SetVal '#au-sort' 'updatedAt'
    Check (Yes '/NxA Lights/.test(document.querySelector("#au-list .au-row .t").textContent)') 'sort by last update'
    [void](Click '#pane [data-act=author-follow]')
    Check (Yes '/Following/.test(document.querySelector("#pane [data-act=author-follow]").textContent)') 'follow: the button says Following'

    # Discover strips: followed modders with news, modders matching a search
    # news for followed modders are read when Discover opens
    [void](Click '#pane [data-act=pane-close]'); [void](Click '#nav [data-page=library]'); [void](Click '#nav [data-page=discover]')
    Check (Yes '/You follow/i.test(document.getElementById("b-modders").textContent) && !!document.querySelector("#b-modders .mdr[data-id=\"99000501\"]")') 'discover: the modder you follow is on top'
    Check (Yes '/1 new/.test((document.querySelector("#b-modders .mdr[data-id=\"99000501\"]") || {}).textContent || "")') 'discover: badge for what they changed since'
    SetVal '#b-q' 'tester' 'input'
    Check (Yes '/Modders/i.test(document.getElementById("b-modders").textContent) && !!document.querySelector("#b-modders .mdr[data-id=\"99000503\"]")') 'search: modders whose name matches'
    SetVal '#b-q' '' 'input'

    # mod panel: author link, summary rows, more by the same modder
    [void](Js 'location.hash = "#/discover/mod/990001"')
    Check (Yes '!!document.querySelector("#pane .glance") && /Game patch/.test(document.querySelector("#pane .glance").textContent) && /Needs/.test(document.querySelector("#pane .glance").textContent)') 'mod panel: the summary rows'
    Check (Yes '!!document.querySelector("#pane .facts .au-link[data-id=\"99000501\"]")') 'mod panel: the author opens the modder'
    Check (Yes '/More by theTester/i.test(document.getElementById("pane").textContent) && document.querySelectorAll("#pane .au-row").length === 5') 'mod panel: five more by the same modder'
    Check (Yes '/Last launch/.test(document.querySelector("#pane .glance").textContent) && /Conflicts/.test(document.querySelector("#pane .glance").textContent)') 'mod panel: installed, so last launch and conflicts too'
    [void](Save-Shot (Join-Path ([IO.Path]::GetTempPath()) 'cpmods-modpane.jpg') 0.6)

    # Library: groups by status and by modder (looked up right away), filter by modder name
    [void](Click '#nav [data-page=library]')
    [void](WaitJs 'document.getElementById("lib-group")')
    SetVal '#lib-group' 'modder'
    Check (Yes '[...document.querySelectorAll("#lib-list .lg-head")].some(e => /theTester\s*2/.test(e.textContent)) && [...document.querySelectorAll("#lib-list .lg-head")].some(e => /OtherDev\s*1/.test(e.textContent))') 'library: grouped by modder'
    Check (Yes '!!document.querySelector("#lib-list .lg-head [data-act=open-author][data-id=\"99000501\"]")') 'library: a modder group links to their page'
    SetVal '#lib-group' 'state'
    Check (Yes '[...document.querySelectorAll("#lib-list .lg-head")].some(e => /^Off/i.test(e.textContent.trim()))') 'library: grouped by status, disabled mods apart'
    Check (Yes '[...document.querySelectorAll("#lib-list .lg-head")].some(e => /Needs attention/i.test(e.textContent))') 'library: the mod that failed on launch needs attention'
    SetVal '#lib-group' ''; SetVal '#lib-q' 'thetester' 'input'
    Check (Yes 'document.querySelectorAll("#lib-list .lib-row").length === 2') 'library: filter by modder name'
    SetVal '#lib-q' '' 'input'
    Check (Yes '!!document.querySelector("[data-act=lib-filter][data-v=prob]")') 'library: a Problems filter'

    # Discover: everyone with 3 mods or more on one line, the others in a box that opens all the authors
    [void](Click '#nav [data-page=discover]')
    Check (Yes '!!document.querySelector("#b-modders .mdr-strip.one .mdr[data-id=\"99000504\"]") && /^\+1 author$/.test(document.querySelector("#b-modders .mdr-more").textContent.trim())') 'discover: the modder with 3 mods on the line, the other in the box'
    Check ((Js 'getComputedStyle(document.querySelector("#b-modders .mdr-strip.one")).flexWrap') -eq 'nowrap') 'discover: one line, never wrapped'
    [void](Js 'document.getElementById("b-modders").style.width = "330px"')
    Check (Yes 'document.querySelector("#b-modders .mdr[data-id=\"99000504\"]").hidden && /\+2 authors/.test(document.querySelector("#b-modders .mdr-more").textContent)') 'discover: a chip that does not fit joins the box'
    [void](Js 'document.getElementById("b-modders").style.width = ""')
    Check (Yes '!document.querySelector("#b-modders .mdr[data-id=\"99000504\"]").hidden') 'discover: back on the line when there is room'
    [void](Click '#b-modders .mdr-more')
    Check (Yes 'document.querySelectorAll("#pane .aus-row").length === 3 && location.hash === "#/discover/tool/authors"') 'authors: everyone behind your mods, with its own address'
    Check ((Js '[...document.querySelectorAll("#pane .aus-row")].map(r => r.dataset.id).join()') -eq '99000504,99000501,99000502') 'authors: the most mods first'
    Check (Yes '/Following/.test(document.querySelector("#pane .aus-row[data-id=\"99000501\"]").textContent) && document.querySelectorAll("#pane .aus-row[data-id=\"99000504\"] .aus-mod").length === 3') 'authors: the one you follow marked, the mods you have listed'
    [void](Click '#pane .aus-row[data-id="99000501"]')
    Check (Yes '/theTester/.test((document.querySelector("#pane h2") || {}).textContent || "")') 'authors: a click opens the modder'
    [void](Click '#pane [data-act=pane-back]')
    Check (Yes 'document.querySelectorAll("#pane .aus-row").length === 3') 'authors: back returns to the list'
    [void](Click '#pane .aus-row[data-id="99000504"] .aus-mod')
    Check (Yes '(document.querySelector("#pane h2") || {}).textContent === "NxT1"') 'authors: a mod name opens the mod'
    [void](Click '#pane [data-act=pane-close]')

    # Reports: filter and group the mods of the last launch
    [void](Click '#nav [data-page=reports]'); [void](Click '[data-act=rep-tab][data-v=mods]'); [void](Click '[data-act=rep-mods][data-v=all]')
    Check (Yes '!!document.getElementById("rm-q")') 'reports: a name filter for many mods'
    SetVal '#rm-q' 'modz' 'input'
    Check (Yes 'document.querySelectorAll("#rm-list .li").length === 2') 'reports: filter by name'
    SetVal '#rm-q' '' 'input'; [void](Click '[data-act=rep-mgroup][data-v=status]')
    Check (Yes '/Problem/.test((document.querySelector("#rm-list .lg-head") || {}).textContent || "") && document.querySelectorAll("#rm-list .lg-head").length === 3') 'reports: grouped by result, problems first'

    # Downloads: groups with their size
    [void](Click '#nav [data-page=downloads]'); [void](WaitJs 'document.getElementById("dl-group")'); SetVal '#dl-group' 'status'
    Check (Yes '[...document.querySelectorAll("#dl-body .lg-head")].some(e => /Installed/.test(e.textContent) && /B\b/.test(e.textContent))') 'downloads: grouped by status with the size of each group'

    # the modder address survives a reload
    [void](Js 'location.hash = "#/discover/author/99000501"'); Start-Sleep -Milliseconds 500; [void](Invoke-Cdp 'Page.reload')
    Check (Yes '/theTester/.test((document.querySelector("#pane h2") || {}).textContent || "")' 15000) 'reload: the modder panel opens from its address'
    Check (Yes '/Following/.test((document.querySelector("#pane [data-act=author-follow]") || {}).textContent || "")') 'reload: still following (saved with the preferences)'
    [void](Save-Shot (Join-Path ([IO.Path]::GetTempPath()) 'cpmods-modder.jpg') 0.6)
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
