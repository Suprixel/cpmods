# Mod pane: the description (code blocks with Copy, inline code, colours, sizes, quotes, spoilers, lists) and
# "Get it with its requirements" (optional ones unticked, requirements of requirements, several files, outside Nexus):
# hidden -Dev window on a sandbox copy, Nexus and the queue answered in the page.
$sp = $PSScriptRoot; $Sb = Join-Path ([IO.Path]::GetTempPath()) 'cpmods-uisb'
pwsh -NoProfile -File "$sp\sandbox.ps1" -Sb $Sb | Out-Null; if ($LASTEXITCODE) { throw 'UI sandbox setup failed' }
. "$sp\cdp.ps1"
Add-Type -Namespace U19 -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(System.IntPtr h, uint m, System.IntPtr w, System.IntPtr l); [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern System.IntPtr FindWindow(string c, string t);'
$env:CPMODS_CDP = '9339'; $env:CPMODS_SAVES = "$Sb\savedgames"; $env:CPMODS_CONFIG = "$Sb\gameconfig"; $env:CPMODS_NOLAUNCH = '1'; $env:CPMODS_STEAM = "$Sb\steam"; $env:CPMODS_RTSS = "$Sb\rtss"
$p = Start-Process (Get-Command pwsh).Source -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$Sb\server.ps1`"", '-Dev', '-Open' -WindowStyle Hidden -PassThru
$script:f = 0; $script:n = 0
function Check([bool]$Ok, [string]$Msg) { if ($Ok) { $script:n++; Write-Host "ok   $Msg" } else { $script:f++; Write-Host "FAIL $Msg" -ForegroundColor Red } }
function Q([string]$s) { ConvertTo-Json $s -Compress }
function Click([string]$Sel) { Js "(() => { const e = document.querySelector($(Q $Sel)); if (!e) return 'missing'; e.click(); return 'ok'; })()" }
function WaitJs([string]$Expr, [int]$Ms = 12000) { $sw = [Diagnostics.Stopwatch]::StartNew(); while ($sw.ElapsedMilliseconds -lt $Ms) { $v = Js $Expr; if ($v -eq $true -or ($v -and "$v" -notlike 'JS ERROR*' -and $v -isnot [bool])) { return $v }; Start-Sleep -Milliseconds 250 }; $null }
function Yes([string]$Expr, [int]$Ms = 12000) { (WaitJs $Expr $Ms) -eq $true }
# 990100 needs 990101 (which needs 990104), 990102 (optional), 990103 (two main files) and a tool outside Nexus
$stub = @'
(() => {
  const now = Date.now(), sec = Math.floor(now / 1000);
  const req = (id, name, notes, ext) => ({ modId: id, modName: name, notes, externalRequirement: !!ext });
  const mod = (id, name, reqs, description) => ({ modId: id, name, summary: name + ' summary', version: '1', author: 'Tester', updatedAt: new Date(now).toISOString(), createdAt: new Date(now - 864e5).toISOString(), endorsements: 5, downloads: 50, adultContent: false, thumbnailUrl: '', thumbnailLargeUrl: '', modCategory: { name: 'Utilities' }, uploader: { memberId: 99000601, name: 'Tester' }, tags: [], pictureUrl: '', description: description || '', modRequirements: { nexusRequirements: { nodes: reqs } } });
  const desc = ['[size=5][b]Req Root[/b][/size]', '[color=#ff8800]Orange note[/color] and [color=red]red[/color].', 'Run this in the CET console:',
    '[code]Game.GetQuestsSystem():SetFactStr("nci_reset", 1)[/code]', 'Inline [code]x = 1[/code] here.', '[quote=Someone]Quoted [b]bold[/b][/quote]',
    '[spoiler]Hidden text[/spoiler]', '[list][*]One[*]Two[/list]', '[center][i]Centered[/i][/center]', '[url=https://example.com]A link[/url]'].join('\n');
  const M = [mod(990100, 'Req Root', [req(990101, 'Req Core', ''), req(990102, 'Req Extra', 'Only required if you use photo mode, adds more lights'), req(990103, 'Req Multi', 'Required'), req(0, 'Some External Tool', 'Required', true)], desc),
    mod(990101, 'Req Core', [req(990104, 'Req Deep', 'Needed for the core')]), mod(990102, 'Req Extra', []), mod(990103, 'Req Multi', []), mod(990104, 'Req Deep', [])];
  const file = (id, name) => ({ fileId: id, name, version: '1', category: 'MAIN', date: sec - 3600, sizeInBytes: 1000, description: '' });
  const F = { 990100: [file(1, 'Req Root')], 990101: [file(11, 'Core')], 990102: [file(21, 'Extra')], 990103: [file(31, 'Multi A'), file(32, 'Multi B')], 990104: [file(41, 'Deep')] };
  const answer = b => {
    const q = b.query;
    if (/f\d+: modFiles/.test(q)) return Object.fromEntries((q.match(/f\d+(?=: modFiles)/g) || []).map(k => [k, F[+k.slice(1)] || []]));
    const ids = (q.match(/modId: (\d+)/g) || []).map(x => +x.slice(7));
    if (/legacyModsByDomain/.test(q)) return { legacyModsByDomain: { nodes: M.filter(m => ids.includes(m.modId)) }, modFiles: F[ids[0]] || [] };
    if (/collections/.test(q)) return { collections: { nodes: [], totalCount: 0 } };
    return { mods: { totalCount: 0, nodes: [] } };
  };
  const real = window.fetch, json = o => Promise.resolve(new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json' } }));
  window.fetch = (u, o) => /\/api\/gql/.test(String(u)) ? json({ data: answer(JSON.parse(o.body)) })
    : /\/api\/queue/.test(String(u)) && o && o.body ? (window.__queue = JSON.parse(o.body), json({ result: 'Added', opened: '' })) : real(u, o);
  navigator.clipboard.writeText = t => { window.__clip = t; return Promise.resolve(); };
})();
'@
try {
    Connect-Cdp 9339; [void](Invoke-Cdp 'Runtime.enable'); [void](Invoke-Cdp 'Page.enable')
    [void](Invoke-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 1500; height = 1000; deviceScaleFactor = 1; mobile = $false })
    [void](Invoke-Cdp 'Page.navigate' @{ url = 'http://localhost:7078/#/settings' }); [void](WaitJs 'document.querySelector("#nav [data-page=discover]")')
    [void](Js $stub)
    [void](Js 'location.hash = "#/discover/mod/990100"')
    Check (Yes '!!document.querySelector("#pane .bb")' 15000) 'mod pane: the description shows'

    # description
    $bb = 'document.querySelector("#pane .bb")'
    Check ((Js "$bb.querySelector('.bb-code pre').textContent") -eq 'Game.GetQuestsSystem():SetFactStr("nci_reset", 1)') 'code on its own line: a code block, quotes kept'
    Check ((Js "$bb.querySelector('.bb-ic').textContent") -eq 'x = 1') 'code inside a sentence: inline code'
    Check ([bool](Js "!/\[\/?(code|color|size|quote|spoiler|list|center|url|b|i)\b/i.test($bb.textContent)")) 'no BBCode tag left as text'
    Check ((Js "$bb.querySelectorAll('.bb-c').length") -eq 2 -and (Js "$bb.querySelector('.bb-c').style.getPropertyValue('--c')") -eq '#ff8800') 'colours: kept, softened by the theme'
    Check ([bool](Js "!!$bb.querySelector('.bb-s.s5 b') && /Someone/.test($bb.querySelector('blockquote').textContent) && $bb.querySelectorAll('li').length === 2")) 'size, quote with its author, list'
    Check ([bool](Js "!!$bb.querySelector('details summary') && !$bb.querySelector('details').open && !!$bb.querySelector('a[href=""https://example.com""]')")) 'spoiler closed, link kept'
    [void](Click '#pane .bb .bb-copy')
    Check ((WaitJs 'window.__clip') -eq 'Game.GetQuestsSystem():SetFactStr("nci_reset", 1)') 'Copy puts the code on the clipboard'
    $c1 = Js "getComputedStyle($bb.querySelector('.bb-c')).color"
    Check ($c1 -and $c1 -ne 'rgb(255, 136, 0)') "the author's colour is blended with the text colour ($c1)"
    [void](Js 'document.querySelector("#pane .bb").scrollIntoView({ block: "start" })'); Start-Sleep -Milliseconds 300
    [void](Save-Shot (Join-Path ([IO.Path]::GetTempPath()) 'cpmods-modpane-desc.jpg') 0.6)

    # get it with its requirements
    Check (Yes '/Needs 2 other mods first \(and 1 optional\)/.test(document.querySelector("#pane .action-card").textContent)') 'action: the optional requirement counted apart'
    [void](Click '#pane [data-act=get-reqs]')
    Check (Yes '!document.getElementById("modal").hidden && document.querySelectorAll("#modal .pick").length === 4' 15000) 'dialog: this mod and three requirements to tick'
    Check ([bool](Js '!!document.querySelector("#modal [data-pick=\"990101\"]:checked") && !!document.querySelector("#modal [data-pick=\"990104\"]:checked")')) 'required ones and the requirement of a requirement start ticked'
    Check ([bool](Js '!document.querySelector("#modal [data-pick=\"990102\"]").checked && /optional/.test(document.querySelector("#modal [data-pick=\"990102\"]").closest(".pick").textContent) && /adds more lights/.test(document.getElementById("modal").textContent)')) 'the optional one starts unticked, with its note'
    Check ([bool](Js '!!document.querySelector("#modal [data-act=open-mod][data-id=\"990103\"]") && /2 versions/.test(document.getElementById("modal").textContent)')) 'several main files: the user picks'
    Check ([bool](Js '/Some External Tool/.test(document.getElementById("modal").textContent) && !!document.querySelector("#modal [data-pick=self]").disabled')) 'outside Nexus listed; the mod itself always comes'
    [void](Save-Shot (Join-Path ([IO.Path]::GetTempPath()) 'cpmods-modpane-reqs.jpg') 0.6)
    [void](Click '#modal [data-m=go]')
    Check (Yes '!!window.__queue') 'Download queues them'
    Check ((Js 'window.__queue.items.map(i => i.modId).join()') -eq '990104,990101,990100' -and (Js 'window.__queue.start') -eq $true) 'deepest requirement first, the mod last, queue started'
    Check ((Js 'window.__queue.items[0].why') -eq 'Required by Req Core' -and (Js 'window.__queue.items[1].fileId') -eq 11) 'why and file of each'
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
