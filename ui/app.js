'use strict';
(() => {
  // ---------- constants ----------
  const TOKEN = window.CP_TOKEN || '';
  const GAME = 'cyberpunk2077';
  const NEXUS = 'https://www.nexusmods.com/' + GAME;
  const NEXUS_NEXT = 'https://next.nexusmods.com/' + GAME;
  const FW = { 107: 'Cyber Engine Tweaks', 1511: 'redscript', 2380: 'RED4ext', 4198: 'ArchiveXL', 4197: 'TweakXL', 7780: 'Codeware', 4885: 'Mod Settings', 4575: 'Input Loader' };
  const SCRIPT_REQ = new Set([107, 1511, 2380, 7780, 4575, 4885, 3518, 12001, 13378]);
  const COSMETIC = ['Appearance', 'Armour and Clothing', 'Characters', 'Atelier Shop', 'Appearance Menu Mod Preset', 'Appearance Change Unlocker Preset'];
  const TAGS = ['Quality of Life', 'Bug Fixes', 'Performance Optimization', 'Gameplay', 'Overhaul', 'Fair and balanced', 'User Interface', 'Camera', 'Lighting', 'Weather', 'Textures', 'Visual Effects/Particles', 'Water', 'Vehicles', 'Weapons', 'Skills/Perks', 'Crafting', 'NPCs', 'NPC Behaviours (AI)', 'Quests', 'Music', 'Sound FX'];
  const SORTS = [['endorsements', 'Most endorsed'], ['downloads', 'Most downloaded'], ['updatedAt', 'Recently updated'], ['createdAt', 'Newest'], ['relevance', 'Best match']];
  const CSORTS = [['endorsements', 'Most endorsed'], ['downloads', 'Most downloaded'], ['updated', 'Recently updated'], ['small', 'Fewest mods'], ['large', 'Most mods']];
  const FILE_CATS = [['MAIN', 'Main files'], ['UPDATE', 'Updates'], ['OPTIONAL', 'Optional files'], ['MISCELLANEOUS', 'Miscellaneous']];
  const LIVE = ['MAIN', 'UPDATE', 'OPTIONAL', 'MISCELLANEOUS'];
  const PAGE = 40;
  const MOD_FIELDS = 'modId name summary version author updatedAt createdAt endorsements downloads adultContent thumbnailUrl thumbnailLargeUrl modCategory { name } uploader { memberId name } tags { name }';
  const REQ_FIELDS = 'modRequirements { nexusRequirements { nodes { modId modName notes externalRequirement } } }';
  // Game: play, launch options, folders, saves; Reports: what happened when the game ran
  const PAGES = [['discover', 'Discover'], ['collections', 'Collections'], ['library', 'Library'], ['compat', 'Compatibility'], ['downloads', 'Downloads'], ['game', 'Game'], ['reports', 'Reports'], ['settings', 'Settings']];
  // what each kind of installed file is, in plain words (server: Get-FileKind)
  const KIND = {
    archive: { l: 'Assets', i: 'box', c: 'k-assets', t: 'Game assets (.archive): models, textures, sounds or game data. The game loads these itself.' },
    xl: { l: 'ArchiveXL', i: 'collections', c: 'k-xl', t: 'Rules for ArchiveXL (.xl): add items, looks or patches without replacing game files.' },
    redscript: { l: 'Script', i: 'code', c: 'k-script', t: 'redscript code (.reds), compiled into the game each time it starts.' },
    cet: { l: 'CET', i: 'term', c: 'k-cet', t: 'Lua mod run by Cyber Engine Tweaks. Many add a window to the CET overlay.' },
    native: { l: 'Plugin', i: 'plug', c: 'k-plugin', t: 'Native plugin (.dll) loaded by RED4ext. Powerful, and usually needs an update after a game patch.' },
    loader: { l: 'Loader', i: 'plug', c: 'k-plugin', t: 'A .dll next to the game exe that Windows loads at start: how frameworks hook in.' },
    tweak: { l: 'Tweak', i: 'db', c: 'k-tweak', t: 'TweakXL edits (.yaml) to the game database: items, stats, vehicles.' },
    input: { l: 'Input', i: 'key', c: 'k-input', t: 'Key bindings (.xml) merged in by Input Loader.' },
    config: { l: 'Settings', i: 'gear', c: 'k-config', t: 'Settings files the mod or the game reads.' },
    plugindata: { l: 'Plugin data', i: 'gear', c: 'k-config', t: 'Data files that sit next to a native plugin.' },
    framework: { l: 'Framework', i: 'shield', c: 'k-fw', t: 'Core files of a modding framework.' },
    redmod: { l: 'REDmod', i: 'box', c: 'k-assets', t: 'Official REDmod content in the mods folder.' },
    docs: { l: 'Docs', i: 'file', c: 'k-docs', t: 'Readme or license: the game does not use it.' },
    other: { l: 'Other', i: 'file', c: 'k-docs', t: 'Other file.' },
  };
  const KIND_FILTER = [['', 'Any type'], ['archive', 'Assets (.archive)'], ['xl', 'ArchiveXL rules (.xl)'], ['redscript', 'Scripts (redscript)'], ['cet', 'Lua mods (CET)'], ['native', 'Native plugins (.dll)'], ['tweak', 'Tweaks (TweakXL)'], ['input', 'Key bindings'], ['config', 'Settings files']];
  // where mods sit in the game folder, who loads them, and why it matters (Library map and file trees)
  const LOCS = [
    { k: 'mod', p: 'archive\\pc\\mod', t: 'Asset mods', i: 'box', c: 'k-assets', by: 'Loaded by the game itself', d: 'Archives (.archive) with models, textures, sounds and game data, plus rule files (.xl) for ArchiveXL. Read in alphabetical order: when two archives change the same thing, the name that sorts first wins.' },
    { k: 'scripts', p: 'r6\\scripts', t: 'Script mods', i: 'code', c: 'k-script', by: 'Compiled by redscript at every launch', d: 'redscript code (.reds) that changes how the game behaves. If one file fails to compile, the game starts with no script mods at all.' },
    { k: 'tweaks', p: 'r6\\tweaks', t: 'Database tweaks', i: 'db', c: 'k-tweak', by: 'Applied by TweakXL', d: 'Edits to the game database (.yaml): items, stats, prices, vehicles.' },
    { k: 'input', p: 'r6\\input', t: 'Key bindings', i: 'key', c: 'k-input', by: 'Merged by Input Loader', d: 'Extra key bindings (.xml) that mods add to the game controls.' },
    { k: 'cet', p: 'bin\\x64\\plugins\\cyber_engine_tweaks\\mods', t: 'Lua mods', i: 'term', c: 'k-cet', by: 'Run by Cyber Engine Tweaks', d: 'One folder per mod with an init.lua. Many add a window to the CET overlay.' },
    { k: 'red4ext', p: 'red4ext\\plugins', t: 'Native plugins', i: 'plug', c: 'k-plugin', by: 'Loaded by RED4ext', d: 'One folder per plugin with a .dll that hooks into the game\'s code. These usually need an update after each game patch.' },
    { k: 'r4core', p: 'red4ext', t: 'RED4ext', i: 'shield', c: 'k-fw', by: 'Started by its loader in bin\\x64', d: 'The RED4ext framework itself, with its logs.' },
    { k: 'bin', p: 'bin\\x64', t: 'Game program folder', i: 'gear', c: 'k-config', by: 'Loaded by Windows when the game starts', d: 'Loader files that frameworks put next to Cyberpunk2077.exe, such as version.dll for Cyber Engine Tweaks and winmm.dll for RED4ext.' },
    { k: 'engine', p: 'engine', t: 'Engine files', i: 'gear', c: 'k-config', by: 'Read by the engine and the script compiler', d: 'Engine settings (.ini) and tools such as the redscript compiler.' },
    { k: 'r6', p: 'r6', t: 'Other game data', i: 'gear', c: 'k-config', by: 'Read by the game', d: 'Other game configuration files.' },
    { k: 'redmod', p: 'mods', t: 'REDmod mods', i: 'box', c: 'k-assets', by: 'Loaded by REDmod', d: 'The official mod format, used only when the game starts with -modded.' },
    { k: 'other', p: '', t: 'Elsewhere', i: 'file', c: 'k-docs', by: '', d: 'Files outside the usual mod folders.' },
  ];
  const LSORTS = [['name', 'Name A-Z'], ['-name', 'Name Z-A'], ['new', 'Recently added'], ['old', 'Oldest first'], ['size', 'Largest first'], ['files', 'Most files'], ['type', 'Type']];
  const DSORTS = [['new', 'Newest first'], ['old', 'Oldest first'], ['size', 'Largest first'], ['small', 'Smallest first'], ['name', 'Name A-Z']];
  const RISK = { high: ['bad', 'High risk'], medium: ['warn', 'Medium risk'], low: ['muted', 'Low risk'], ok: ['ok', 'Intended'] };
  // the Game page's folder rows: [group, [key, name, icon, colour, what it holds]]; paths and what is in them come from /api/folders
  const FOLDERS = [
    ['Where mods go', [['mods', 'Asset mods', 'box', 'k-assets', 'Models, textures and game data'], ['scripts', 'Script mods', 'code', 'k-script', 'redscript, compiled at each launch'], ['cet', 'Lua mods', 'term', 'k-cet', 'Run by Cyber Engine Tweaks'],
      ['red4ext', 'Native plugins', 'plug', 'k-plugin', 'Loaded by RED4ext; need updates after patches'], ['tweaks', 'Database tweaks', 'db', 'k-tweak', 'Applied by TweakXL']]],
    ['Game and cpmods', [['game', 'Game folder', 'game', 'k-fw', 'Everything the game installs'], ['saves', 'Save games', 'save', 'k-input', 'Your saves; cpmods copies them before changed launches'], ['config', 'Game settings', 'gear', 'k-config', 'Graphics and control settings'],
      ['logs', 'Mod logs', 'file', 'k-docs', 'What plugins wrote at launch'], ['crashes', 'Crash reports', 'bug', 'k-crash', 'Saved by the game when it crashes'], ['downloads', 'cpmods downloads', 'downloads', 'k-xl', 'Kept so mods can be turned off, on and back']]],
  ];

  const ICONS = {
    discover: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8z"/>',
    collections: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    library: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    downloads: '<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    fwd: '<path d="m9 18 6-6-6-6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    collapse: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M15 4.5v15"/><path d="m8 9 3 3-3 3"/>',
    expand: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M15 4.5v15"/><path d="m11 9-3 3 3 3"/>',
    ext: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    thumb: '<path d="M7 11v9H4v-9z"/><path d="M7 11l4-7a2 2 0 0 1 3.2 1.9L13.4 10H19a2 2 0 0 1 2 2.3l-1.1 6A2 2 0 0 1 17.9 20H7"/>',
    dl: '<path d="M12 4v10"/><path d="m8 10 4 4 4-4"/><path d="M5 19h14"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    alert: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.1"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8v.1"/>',
    shield: '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
    compat: '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    folder: '<path d="M3.5 6.5a1 1 0 0 1 1-1h5l2 2.5h8a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z"/>',
    scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 12h8"/>',
    game: '<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7.5 10.5v4M5.5 12.5h4"/><path d="M15.5 11.5h.01M18 13.5h.01"/>',
    reports: '<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 4.5V3h6v1.5"/><path d="M8.5 10h7M8.5 13.5h7M8.5 17h4"/>',
    sidemin: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M9 4.5v15"/><path d="m15.5 9.5-2.5 2.5 2.5 2.5"/>',
    sidemax: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M9 4.5v15"/><path d="m13 9.5 2.5 2.5-2.5 2.5"/>',
    map: '<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6z"/><path d="M9 4v14M15 6v14"/>',
    file: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4"/>',
    box: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
    code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
    copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
    plug: '<path d="M9 3v5M15 3v5M6.5 8h11v3a5.5 5.5 0 0 1-11 0z"/><path d="M12 16.5V21"/>',
    db: '<ellipse cx="12" cy="6" rx="7" ry="2.5"/><path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6"/><path d="M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/>',
    key: '<rect x="2.5" y="6.5" width="19" height="11" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7.5 14h9"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
    term: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="m7 9.5 3 2.5-3 2.5M12.5 15h4.5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    bug: '<path d="M8 9a4 4 0 0 1 8 0v4.5a4 4 0 0 1-8 0z"/><path d="M12 13v7M4 12h4M16 12h4M5.5 6.5 8.2 8.6M18.5 6.5l-2.7 2.1M5.5 18.5l2.8-2M18.5 18.5l-2.8-2"/>',
    history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4.5V9H8"/><path d="M12 7.5V12l3 2"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
    key2: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l2.5 2.5M14 9l2 2"/>',
    gauge: '<path d="M4.2 17a8.5 8.5 0 1 1 15.6 0"/><path d="m12 14 4-5"/><circle cx="12" cy="14.2" r="1.3"/>',
    mouse: '<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 7v4"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.9-.8 1.9-1.8 0-1.3-1.2-1.6-1.2-2.9 0-1 .8-1.6 1.7-1.6h2.4a3.7 3.7 0 0 0 3.7-3.7c0-3.9-3.8-7-8.5-7z"/><circle cx="8" cy="11" r="1"/><circle cx="11" cy="7.4" r="1"/><circle cx="15.4" cy="8.6" r="1"/>',
    share: '<circle cx="6" cy="12" r="2.4"/><circle cx="17.5" cy="6" r="2.4"/><circle cx="17.5" cy="18" r="2.4"/><path d="m8.2 10.8 7.1-3.6M8.2 13.2l7.1 3.6"/>',
    save: '<path d="M5 4h11.5L20 7.5V20H5z"/><path d="M8.5 4v4.5h6.5V4M8.5 20v-6h7v6"/>',
    undo: '<path d="M9 6 4 11l5 5"/><path d="M4 11h9.5a5.5 5.5 0 0 1 0 11H11"/>',
    pin: '<path d="M7 3.5h10v17l-5-4-5 4z"/>',
    dep: '<path d="M6 4v7a4 4 0 0 0 4 4h9"/><path d="m15 11 4 4-4 4"/>',
  };
  const FILLED = new Set(['more', 'play', 'stop']);
  const ic = n => `<svg class="i" viewBox="0 0 24 24" fill="${FILLED.has(n) ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
  // friendly names for the processes the kill button closes
  const PROC_LABEL = { Cyberpunk2077: 'Cyberpunk 2077', REDEngineErrorReporter: 'the crash reporter', REDprelauncher: 'the CD Projekt launcher' };

  // ---------- state ----------
  let prefsMoved = false;
  const prefs = loadPrefs();
  const S = {
    st: null, offline: false, booted: false, sig: '', page: prefs.page || 'discover', optim: {},
    pane: null, paneMin: false, paneMinScroll: 0, lb: null, cats: null, jobsSeen: null,
    b: Object.assign({ q: '', sort: 'endorsements', cat: '', tag: '', compat: 'likely', hideTr: true, hideAdult: true, hideCheats: true, hideCosmetic: false, hideMine: false, view: 'grid' }, prefs.b || {},
      { modders: null, mq: null, mseq: 0, mine: 0, items: [], offset: 0, total: 0, hidden: 0, loading: false, loaded: false, end: false, err: null, seq: 0, rendered: 0, renderSeq: -1 }),
    c: Object.assign({ q: '', sort: 'endorsements', cat: '', size: '', only: false, adult: false }, prefs.c || {}, { all: null, loading: false, err: null }),
    lib: Object.assign({ filter: 'all', q: '', sort: 'name', kind: '', src: '', view: 'list', group: '' }, prefs.lib || {}, { updates: null, fw: null, updSel: {}, checking: false, compat: null, compatLoading: false, files: null, filesSig: '', filesLoading: false, mapOpen: new Set() }),
    dl: Object.assign({ arch: 'all', sort: 'new', jobs: 'all', group: '' }, prefs.dl || {}, { variant: null, q: '', showDone: false }),
    launch: { data: null, loading: false, err: null, key: '' },
    rep: { mods: 'problems', tab: '', showHidden: false, crashKind: 'all', crashGroup: 'none', modsQ: '', modsGroup: 'none' },
    fnews: { at: 0, counts: null, loading: false },
    disk: null,
    wasRunning: null, killedAt: 0, stSig: '',
  };
  // writes HTML only when it changed (polling re-renders the shell every few seconds)
  const shown = new WeakMap();
  function setHtml(el, html) { if (el && shown.get(el) !== html) { el.innerHTML = html; shown.set(el, html); } }

  // ---------- utils ----------
  function loadPrefs() {
    if (window.CP_PREFS && typeof window.CP_PREFS === 'object') return window.CP_PREFS;
    // first start since preferences moved to the app folder: take the old browser copy once
    try { const o = JSON.parse(localStorage.getItem('cpmods.beta') || 'null'); if (o && typeof o === 'object') { prefsMoved = true; return o; } } catch (e) { /* storage blocked */ }
    return {};
  }
  // preferences go to state\ui.json through the server (debounced, flushed when the window closes)
  let prefsTimer = 0, prefsBody = null;
  function savePrefs() {
    const pick = (o, ks) => ks.reduce((a, k) => { a[k] = o[k]; return a; }, {});
    prefsBody = JSON.stringify({
      page: S.page, paneW: prefs.paneW || undefined, reqMissingOnly: prefs.reqMissingOnly || undefined, sideMin: prefs.sideMin || undefined, explain: prefs.explain === true ? true : undefined, flowHelp: prefs.flowHelp || undefined, packView: prefs.packView || undefined,
      compatGroup: prefs.compatGroup || undefined, authorSort: prefs.authorSort || undefined, authorGroup: prefs.authorGroup || undefined, follow: prefs.follow && prefs.follow.length ? prefs.follow : undefined,
      patchOff: prefs.patchOff && prefs.patchOff.names && prefs.patchOff.names.length ? prefs.patchOff : undefined,
      b: pick(S.b, ['sort', 'cat', 'tag', 'compat', 'hideTr', 'hideAdult', 'hideCheats', 'hideCosmetic', 'hideMine', 'view']), c: pick(S.c, ['sort', 'cat', 'size', 'only', 'adult']),
      lib: pick(S.lib, ['sort', 'kind', 'src', 'view', 'group']), dl: pick(S.dl, ['arch', 'sort', 'jobs', 'group']),
      theme: prefs.theme && prefs.theme !== 'yellow' ? prefs.theme : undefined, custom: prefs.custom || undefined, themeVars: prefs.themeVars || undefined,
      bg: prefs.bg && prefs.bg !== 'match' ? prefs.bg : undefined, customBg: prefs.customBg || undefined,
      perf: prefs.perf || undefined, hideIssues: prefs.hideIssues && prefs.hideIssues.length ? prefs.hideIssues : undefined,
      hold: prefs.hold && Object.keys(prefs.hold).length ? prefs.hold : undefined, dSeen: prefs.dSeen || undefined,
      zoom: prefs.zoom && prefs.zoom !== 1 ? prefs.zoom : undefined, nav: prefs.nav === 'top' ? 'top' : undefined, tint: ['subtle', 'vivid'].includes(prefs.tint) ? prefs.tint : undefined,
    });
    clearTimeout(prefsTimer);
    prefsTimer = setTimeout(flushPrefs, 400);
  }
  function flushPrefs(keep) {
    clearTimeout(prefsTimer);
    if (!prefsBody) return;
    const body = prefsBody;
    prefsBody = null;
    fetch('/api/prefs', { method: 'POST', keepalive: keep === true, headers: { 'X-Cp-Token': TOKEN, 'Content-Type': 'application/json' }, body })
      .then(r => { if (r.ok && prefsMoved) { prefsMoved = false; try { localStorage.removeItem('cpmods.beta'); } catch (e) { /* blocked */ } } })
      .catch(() => { /* server gone */ });
  }

  // ---------- performance: picture limits and light mode while the game runs ----------
  const PERF_DEF = { pics: 'large', maxPics: 48, galMax: 12, vidMax: 4, descPics: true, fx: true, lean: true, window: 'app', gpu: true, mouse: 0, park: 'off', cv: true };
  const perf = () => Object.assign({}, PERF_DEF, prefs.perf || {});
  // decoded size in MB (width x height x 4 bytes), measured on Nexus and YouTube files
  const PIC_MB = { large: 622 * 349 * 4 / 1048576, small: 385 * 216 * 4 / 1048576, full: 1600 * 900 * 4 / 1048576, yt: 480 * 360 * 4 / 1048576, ytSmall: 320 * 180 * 4 / 1048576 };
  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const unh = s => String(s).replace(/&(amp|lt|gt|quot|#39);/g, (m, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[k]);
  // pictures load when near the view; above the limit, far ones are unloaded; all paused while the game runs
  const IMG = (() => {
    const live = new Set(), watched = new Set(), near = new WeakSet(), obs = new Map(), warm = new Set();
    let paused = false;
    const isOn = i => i.getAttribute('src') === i.dataset.src;
    function observer(img) {
      const root = img.closest('#pane') || img.closest('#page') || null, k = root || document;
      let o = obs.get(k);
      if (!o) { o = new IntersectionObserver(onIx, { root, rootMargin: '500px 0px' }); obs.set(k, o); }
      return o;
    }
    function onIx(es) { for (const e of es) { if (e.isIntersecting) { near.add(e.target); load(e.target); } else near.delete(e.target); } trim(); }
    // a big tile picture shows its small copy blurred behind it until it arrives (dropped then, so it is not kept decoded)
    function load(i) { if (paused || isOn(i)) return; if (i.dataset.ph && !i.classList.contains('in')) i.parentElement.style.setProperty('--ph', `url("${i.dataset.ph}")`); i.src = i.dataset.src; live.add(i); warm.add(i.dataset.src); }
    function unload(i) {
      i.classList.remove('in'); if (i.dataset.ph) i.parentElement.style.removeProperty('--ph');
      // descriptions flow around their pictures: keep the box so the text does not jump
      if (i.classList.contains('bbimg') && !i.style.height && i.offsetHeight > 1) { i.style.width = i.offsetWidth + 'px'; i.style.height = i.offsetHeight + 'px'; }
      i.src = BLANK; live.delete(i);
    }
    function sweep() {
      for (const i of watched) if (!i.isConnected) { watched.delete(i); live.delete(i); if (i._io) i._io.unobserve(i); }
      warm.clear();
      for (const i of live) warm.add(i.dataset.src);
    }
    function trim() {
      sweep();
      const max = +perf().maxPics || 0;
      if (!max || live.size <= max) return;
      for (const i of live) { if (live.size <= max) break; if (!near.has(i)) unload(i); }
    }
    function add(i) { if (watched.has(i)) return; watched.add(i); if (isOn(i)) live.add(i); i._io = observer(i); i._io.observe(i); }
    function scan(n) { if (n.nodeType !== 1) return; if (n.tagName === 'IMG') { if (n.dataset.src) add(n); } else n.querySelectorAll('img[data-src]').forEach(add); }
    new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(scan); if (watched.size > 400) sweep(); }).observe(document.body, { childList: true, subtree: true });
    // a picture fades in when it arrives (load does not bubble, so capture)
    document.addEventListener('load', e => { const t = e.target; if (t.tagName === 'IMG' && t.dataset.src && isOn(t)) { t.classList.add('in'); if (t.dataset.ph) t.parentElement.style.removeProperty('--ph'); } }, true);
    return {
      // src as well when the picture is already shown somewhere, so re-renders do not flash (nor fade again).
      // ph: a small copy shown blurred while it loads
      attr: (u, ph) => { const w = !paused && warm.has(u); return `data-src="${h(u)}" src="${w ? h(u) : BLANK}"${w ? ' class="in"' : ''}${ph && ph !== u ? ` data-ph="${h(cssUrl(ph))}"` : ''} decoding="async"`; },
      pause(on) { paused = on; if (on) { for (const i of [...live]) unload(i); warm.clear(); } else for (const i of watched) if (i.isConnected && near.has(i)) load(i); },
      free() { for (const i of [...live]) if (!near.has(i)) unload(i); sweep(); },
      get paused() { return paused; },
      trim,
      stats() { sweep(); let n = 0, b = 0; for (const i of live) if (i.complete && i.naturalWidth > 1) { n++; b += i.naturalWidth * i.naturalHeight * 4; } return { n, mb: b / 1048576 }; },
    };
  })();
  function applyPerfClasses() { const P = perf(), r = document.documentElement; r.classList.toggle('nofx', !P.fx); r.classList.toggle('pics-off', P.pics === 'off'); r.classList.toggle('cv', P.cv !== false); }
  function applyPerf(key) {
    applyPerfClasses(); applyLean(); IMG.trim();
    if (S.pane) renderPane();
    if (S.page === 'settings') renderPage();
    const later = key === 'window';
    toast('Saved', later ? 'Applies the next time cpmods opens.' : key === 'gpu' ? 'The window reloads to apply it.' : key === 'park' && perf().park !== 'off' ? 'Applies the next time you minimize the window.' : '', 'ok', later || key === 'gpu' ? 4000 : 1500);
  }
  // light mode while the game runs: Reports page, every picture unloaded, slower refresh (the server lowers itself too)
  function applyLean() {
    const on = !!(perf().lean && S.st && S.st.game && S.st.game.running);
    document.documentElement.classList.toggle('lean', on);
    if (on === !!S.lean) return;
    S.lean = on;
    IMG.pause(on);
    if (on) { closeLightbox(); if (S.page !== 'reports' && !typing()) go('reports'); else if (S.pane) renderPane(); }
    else if (S.pane) renderPane();
  }

  // ---------- themes: CSS [data-theme] blocks, Custom = palette derived from one color ----------
  const THEMES = [
    { id: 'yellow', name: 'Yellow', sub: 'Base game', bg: '#12161c', fill: 'linear-gradient(180deg, #f6e761, #e8d53b)', bar: '#f0df4a' },
    { id: 'red', name: 'Red', sub: 'Phantom Liberty', bg: '#171213', fill: 'linear-gradient(180deg, #ff5064, #e8233a)', bar: '#ff3349' },
    { id: 'dual', name: 'Yellow + Red', sub: 'Both together', bg: '#171213', fill: 'linear-gradient(105deg, #f6e45a, #ff9a3c 52%, #ff3d50)', bar: 'linear-gradient(180deg, #f3df4b, #ff3349)' },
    { id: 'custom', name: 'Custom', sub: 'Your color' },
  ];
  const CUSTOM_DEFAULT = '#2fd4ff';
  const PRESETS = [['#ff3349', 'Phantom Liberty red'], ['#f0df4a', 'Base game yellow'], ['#2fd4ff', 'Neon cyan'], ['#ff2d8a', 'Glitch pink'], ['#a46bff', 'Violet'], ['#3ddc84', 'Green'], ['#ff8a2b', 'Orange'], ['#e9ebee', 'White']];
  const hexRgb = x => { const n = parseInt(x.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgbHex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  function rgbHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    let hu = 0, s = 0;
    if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); hu = (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60; }
    return [hu, s * 100, l * 100];
  }
  function hslHex(hu, s, l) {
    s /= 100; l /= 100;
    const k = n => (n + hu / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return rgbHex(f(0) * 255, f(8) * 255, f(4) * 255);
  }
  const relLum = x => { const [r, g, b] = hexRgb(x).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = relLum(a), y = relLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const validHex = v => /^#?[0-9a-f]{6}$/i.test(String(v || '').trim());
  const normHex = v => '#' + String(v).trim().replace(/^#/, '').toLowerCase();
  // full palette from one color: fills, readable text/ink, and backgrounds tinted toward its hue
  function customVars(hex) {
    const [r, g, b] = hexRgb(hex), [hu, s, l] = rgbHsl(r, g, b);
    const n = (lt, sat) => hslHex(hu, Math.min(s, sat), lt);
    const bg = n(4.5, 12);
    const darkInk = hslHex(hu, Math.min(s, 60), 6), ink = contrast('#ffffff', hex) > contrast(darkInk, hex) ? '#ffffff' : darkInk;
    let tl = l, text = hex;
    while (contrast(text, bg) < 4.6 && tl < 92) { tl += 3; text = hslHex(hu, s, tl); }
    return {
      '--accent': hex, '--accent-rgb': `${r}, ${g}, ${b}`, '--accent-text': text, '--accent-ink': ink,
      '--accent-fill': `linear-gradient(180deg, ${hslHex(hu, s, Math.min(92, l + 7))}, ${hslHex(hu, s, Math.max(8, l - 5))})`, '--accent-edge': hslHex(hu, s, Math.min(90, l + 3)),
      '--accent-line': hslHex(hu, Math.min(s, 45), 25), '--accent-soft': hslHex(hu, Math.min(s, 40), 9),
      '--bg': bg, '--side': n(5.6, 12), '--surface': n(8.2, 11), '--raised': n(10.6, 11), '--hover': n(13.6, 10),
      '--line': n(13.4, 10), '--line2': n(19.5, 9), '--line3': n(26, 8), '--bg-rgb': hexRgb(bg).join(', '),
      '--btn-top': n(11.5, 10), '--btn-bot': n(9.5, 10), '--img-bg': n(3.6, 10), '--scroll': n(20, 8), '--scroll-hover': n(26, 8),
    };
  }
  // backgrounds: Matching keeps the color's own (its CSS block, or the Custom tint); the others replace every surface color
  const BGS = [
    { id: 'match', name: 'Matching', sub: 'Follows the color' },
    { id: 'grey', name: 'Grey', sub: 'Soft dark grey' },
    { id: 'black', name: 'Black', sub: 'Neutral black' },
    { id: 'oled', name: 'OLED black', sub: 'Pure black' },
    { id: 'white', name: 'White', sub: 'Light mode' },
    { id: 'custom', name: 'Custom', sub: 'Your color' },
  ];
  const BG_DEFAULT = '#17223a';
  const BG_PRESETS = [['#17223a', 'Navy'], ['#221a35', 'Violet'], ['#10292c', 'Teal'], ['#15281c', 'Forest'], ['#2c1720', 'Wine'], ['#2b2219', 'Brown'], ['#1d1d20', 'Graphite']];
  // dark surfaces from one hue and a base lightness, in the same steps as the built-in dark themes; text stays light
  function darkBg(hu, s, L) {
    const n = (d, sat) => hslHex(hu, Math.min(s, sat), Math.max(0, L + d));
    const bg = n(0, 40);
    return {
      '--bg': bg, '--side': n(1.5, 40), '--surface': n(4, 38), '--raised': n(7, 36), '--hover': n(10.5, 34), '--line': n(10.4, 34), '--line2': n(16, 30), '--line3': n(22, 28),
      '--bg-rgb': hexRgb(bg).join(', '), '--btn-top': n(9, 34), '--btn-bot': n(6.4, 36), '--img-bg': n(-0.5, 40), '--scroll': n(14.8, 30), '--scroll-hover': n(20.5, 28),
      '--text': hslHex(hu, Math.min(s, 8), 93.5), '--text2': hslHex(hu, Math.min(s, 10), 74), '--text3': hslHex(hu, Math.min(s, 10), 56),
    };
  }
  // light mode: dark text, darker status colors so they stay readable on white (CSS [data-bg="white"] handles the rest)
  const WHITE = {
    '--bg': '#eef0f3', '--side': '#e7eaee', '--surface': '#ffffff', '--raised': '#f7f8fa', '--hover': '#eceff3', '--line': '#e1e5ea', '--line2': '#d0d6dd', '--line3': '#b7bfc9',
    '--text': '#121519', '--text2': '#3e4651', '--text3': '#59626d', '--bg-rgb': '238, 240, 243', '--btn-top': '#ffffff', '--btn-bot': '#f2f4f7', '--img-bg': '#e2e6eb', '--scroll': '#c3cad3', '--scroll-hover': '#a9b2bd',
    '--ok': '#167a4d', '--warn': '#9a5d00', '--bad': '#c4352d', '--info': '#0a6f94',
    '--card-bg': 'var(--surface)', '--card-shadow': '0 1px 2px rgba(16, 24, 40, .06), 0 8px 24px -18px rgba(16, 24, 40, .25)',
  };
  function bgVars(id) {
    if (id === 'grey') return darkBg(220, 5, 11);
    if (id === 'black') return darkBg(220, 0, 3.5);
    if (id === 'oled') return Object.assign(darkBg(0, 0, 0), { '--side': '#000000', '--img-bg': '#000000' });
    if (id === 'white') return Object.assign({}, WHITE);
    if (id === 'custom') { const [hu, s, l] = rgbHsl(...hexRgb(prefs.customBg || BG_DEFAULT)); return darkBg(hu, s, Math.min(16, l)); }
    return {};
  }
  // on White the accent needs a darker text color and pale tints
  function lightAccentVars(hex) {
    const [r, g, b] = hexRgb(hex), [hu, s, l0] = rgbHsl(r, g, b);
    let l = l0, t = hex;
    while (contrast(t, '#ffffff') < 4.6 && l > 4) { l -= 2; t = hslHex(hu, s, l); }
    return { '--accent-text': t, '--accent-line': hslHex(hu, Math.min(s, 60), 78), '--accent-soft': hslHex(hu, Math.min(s, 75), 94), '--accent-glow': `rgba(${r}, ${g}, ${b}, .35)` };
  }
  // danger colors from one hue (same steps as the default red), for when the accent is red itself
  function badVars(hu, light) {
    const f = (s, l) => hslHex(hu, s, l);
    return light ? { '--bad': f(63, 47), '--bad-fg': f(67, 41), '--bad-edge': f(69, 83), '--bad-bg': f(82, 96) }
      : { '--bad': f(83, 65), '--bad-fg': f(100, 85), '--bad-edge': f(40, 26), '--bad-bg': f(34, 12) };
  }
  const ACCENT_OF = { yellow: '#f0df4a', red: '#ff3349', dual: '#f3df4b' };
  const THEME_KEYS = [...new Set([...Object.keys(customVars('#808080')), ...Object.keys(WHITE), ...Object.keys(darkBg(0, 0, 5)), ...Object.keys(lightAccentVars('#808080')), ...Object.keys(badVars(0, false))])];
  const themeId = () => THEMES.some(t => t.id === prefs.theme) ? prefs.theme : 'yellow';
  const bgId = () => BGS.some(b => b.id === prefs.bg) ? prefs.bg : 'match';
  function themeVars() {
    const id = themeId(), bg = bgId(), v = id === 'custom' ? customVars(prefs.custom || CUSTOM_DEFAULT) : {};
    if (bg !== 'match') Object.assign(v, bgVars(bg));
    const acc = id === 'custom' ? prefs.custom || CUSTOM_DEFAULT : ACCENT_OF[id], [ah, as] = rgbHsl(...hexRgb(acc));
    if (bg === 'white') Object.assign(v, lightAccentVars(acc));
    // red accent: danger goes orange-red (or crimson for an orange-red accent) so risky never looks like the main action
    if (as > 35 && (ah > 335 || ah < 28)) Object.assign(v, badVars(ah >= 5 && ah < 28 ? 350 : 16, bg === 'white'));
    return v;
  }
  function applyTheme() {
    const root = document.documentElement, id = themeId(), bg = bgId(), v = themeVars();
    for (const k of THEME_KEYS) root.style.removeProperty(k);
    for (const k in v) root.style.setProperty(k, v[k]);
    // saved with the preferences: index.html applies them before the first paint
    prefs.themeVars = Object.keys(v).length ? v : undefined;
    if (id === 'yellow') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', id);
    if (bg === 'match') root.removeAttribute('data-bg'); else root.setAttribute('data-bg', bg);
    sendWinTheme();
  }
  // two pickers (accent, background) share the wheel, brightness, code and dots
  const PICKERS = {
    cw: { title: 'Custom color', help: 'Drag on the wheel or pick a dot. With the Matching background the panels take a tint of it too.', cur: () => prefs.custom || CUSTOM_DEFAULT, lmin: 35, lmax: 80, dots: PRESETS, on: () => themeId() === 'custom', set: (x, save) => setCustom(x, save), prev: x => customVars(x)['--accent-fill'] },
    bw: { title: 'Custom background', help: 'The wheel tints every panel; brightness sets how dark they are. Text stays light.', cur: () => prefs.customBg || BG_DEFAULT, lmin: 0, lmax: 16, dots: BG_PRESETS, on: () => bgId() === 'custom', set: (x, save) => setCustomBg(x, save), prev: x => x },
  };
  const cwOf = (x, k = 'cw') => { const P = PICKERS[k], [hu, s, l] = rgbHsl(...hexRgb(x)); return { h: Math.round(hu), s: Math.round(s), l: Math.round(Math.max(P.lmin, Math.min(P.lmax, l))) }; };
  const knobCss = cw => `left:${(50 + Math.cos(cw.h * Math.PI / 180) * cw.s / 2).toFixed(2)}%;top:${(50 + Math.sin(cw.h * Math.PI / 180) * cw.s / 2).toFixed(2)}%`;
  // a color card shows its color on the chosen background
  function swatchOf(t) {
    const bgv = bgId() === 'match' ? null : bgVars(bgId());
    if (t.id !== 'custom') return bgv ? Object.assign({}, t, { bg: bgv['--surface'] }) : t;
    const hex = prefs.custom || CUSTOM_DEFAULT, v = customVars(hex);
    return { bg: bgv ? bgv['--surface'] : v['--surface'], fill: v['--accent-fill'], bar: hex };
  }
  // a background card shows the current color on that background
  function bgSwatch(b) {
    const t = THEMES.find(x => x.id === themeId()), hex = prefs.custom || CUSTOM_DEFAULT, own = t.id === 'custom' ? customVars(hex) : null;
    return { bg: b.id === 'match' ? (own ? own['--surface'] : t.bg) : bgVars(b.id)['--surface'], fill: own ? own['--accent-fill'] : t.fill, bar: own ? hex : t.bar, ln: b.id === 'white' ? 'rgba(16, 24, 40, .16)' : '' };
  }
  const swHtml = sw => `<span class="theme-sw" style="--sw-bg:${sw.bg};--sw-fill:${sw.fill};--sw-bar:${sw.bar}${sw.ln ? ';--sw-ln:' + sw.ln : ''}"><i></i><i></i><b></b><em></em></span>`;
  function appearanceHtml() {
    const cur = themeId(), bg = bgId();
    const tcard = t => `<label class="theme-opt${cur === t.id ? ' on' : ''}" data-theme-opt="${t.id}"><input type="radio" name="theme" value="${t.id}"${cur === t.id ? ' checked' : ''}>${swHtml(swatchOf(t))}<span class="theme-name">${h(t.name)}</span><span class="theme-sub">${h(t.sub)}</span></label>`;
    const bcard = b => `<label class="theme-opt${bg === b.id ? ' on' : ''}" data-bg-opt="${b.id}"><input type="radio" name="bg" value="${b.id}"${bg === b.id ? ' checked' : ''}>${swHtml(bgSwatch(b))}<span class="theme-name">${h(b.name)}</span><span class="theme-sub">${h(b.sub)}</span></label>`;
    return `<div class="sub-label">Color</div><div class="themes" role="radiogroup" aria-label="Color">${THEMES.map(tcard).join('')}</div>${pickerHtml('cw')}
      <div class="sub-label">Background</div><div class="themes" role="radiogroup" aria-label="Background">${BGS.map(bcard).join('')}</div>${bg === 'custom' ? pickerHtml('bw') : ''}
      <div class="sub-label">Layout</div><div class="look-rows">${Object.entries(LOOK).map(([k, x]) => `<div class="setting look-row"><div class="setting-text"><b>${x.l}</b><span>${x.t}</span></div>${k === 'zoom'
        ? `<select data-look="zoom" aria-label="${x.l}">${opt(x.list, lookOf('zoom'))}</select>`
        : `<div class="seg" role="radiogroup" aria-label="${x.l}">${x.list.map(([v, l]) => `<button data-act="look" data-k="${k}" data-v="${v}" class="${lookOf(k) === v ? 'on' : ''}" role="radio" aria-checked="${lookOf(k) === v}">${l}</button>`).join('')}</div>`}</div>`).join('')}</div>`;
  }
  // layout choices: text size (zoom), navigation, color strength
  const LOOK = {
    zoom: { l: 'Text size', t: 'Everything grows with it.', list: [[0.9, 'Small'], [1, 'Normal'], [1.1, 'Large'], [1.25, 'Larger'], [1.4, 'Largest']], def: 1 },
    nav: { l: 'Navigation', t: 'Pages listed on the left, or in one bar on top (more room for lists).', list: [['side', 'Side bar'], ['top', 'Top bar']], def: 'side' },
    tint: { l: 'Color strength', t: 'How much color cards, badges and highlights get.', list: [['subtle', 'Subtle'], ['normal', 'Normal'], ['vivid', 'Vivid']], def: 'normal' },
  };
  const lookOf = k => { const v = prefs[k]; return LOOK[k].list.some(x => x[0] === v) ? v : LOOK[k].def; };
  function setLook(k, v) {
    if (!LOOK[k]) return;
    if (k === 'zoom') v = +v;
    if (!LOOK[k].list.some(x => x[0] === v)) return;
    prefs[k] = v === LOOK[k].def ? undefined : v;
    savePrefs(); applyLook();
    if (S.page === 'settings') renderPage();
  }
  function applyLook() {
    const r = document.documentElement, at = (k, v) => v ? r.setAttribute(k, v) : r.removeAttribute(k);
    at('data-nav', lookOf('nav') === 'top' ? 'top' : '');
    at('data-tint', lookOf('tint') === 'normal' ? '' : lookOf('tint'));
    // the built-in window zooms itself (server -> ZoomFactor, sharper); a browser tab gets CSS zoom
    if (!(window.chrome && window.chrome.webview)) r.style.zoom = lookOf('zoom') === 1 ? '' : lookOf('zoom');
    applySide(); renderSideFoot(); syncTitlebar(); layoutPane();
  }
  function pickerHtml(k) {
    const P = PICKERS[k], hex = P.cur(), cw = S[k] || cwOf(hex, k);
    // the background wheel is drawn mid-bright so its hues stay visible; the slider sets the real (dark) brightness
    return `<div class="cpick${P.on() ? '' : ' idle'}${k === 'bw' ? ' bgpick' : ''}" id="${k}-box" style="--wl:${k === 'bw' ? 45 : cw.l}%;--wh:${cw.h};--ws:${cw.s}%">
        <div class="wheel" id="${k}" tabindex="0" role="slider" aria-label="${h(P.title)}: drag around the wheel for the color, toward the edge for stronger color; arrow keys work too" aria-valuetext="${hex}"><span class="wheel-knob" id="${k}-knob" style="${knobCss(cw)};--knob:${hex}"></span></div>
        <div class="cpick-side">
          <div class="cpick-head"><b>${h(P.title)}</b><span>${h(P.help)}</span></div>
          <div class="cpick-row"><label for="${k}-l">Brightness</label><input type="range" class="light-range" id="${k}-l" min="${P.lmin}" max="${P.lmax}" step="1" value="${cw.l}"></div>
          <div class="cpick-row"><label for="${k}-hex">Color code</label><input type="text" class="hex-in" id="${k}-hex" value="${hex}" maxlength="7" spellcheck="false" autocomplete="off"><span class="cpick-prev" id="${k}-prev" style="background:${P.prev(hex)}"></span></div>
          <div class="cc-dots">${P.dots.map(([c, nm]) => `<button class="cc-dot" data-act="pick-preset" data-k="${k}" data-v="${c}" style="background:${c}" title="${nm}" aria-label="${nm}"></button>`).join('')}</div>
        </div>
      </div>`;
  }
  // updates pickers and cards in place (no re-render, so a drag keeps going)
  function syncPicker() {
    for (const k of Object.keys(PICKERS)) {
      const box = $(`#${k}-box`);
      if (!box) continue;
      const P = PICKERS[k], hex = P.cur(), cw = S[k] || cwOf(hex, k);
      box.classList.toggle('idle', !P.on());
      if (k === 'cw') box.style.setProperty('--wl', cw.l + '%');
      box.style.setProperty('--wh', cw.h); box.style.setProperty('--ws', cw.s + '%');
      const kn = $(`#${k}-knob`); if (kn) kn.setAttribute('style', `${knobCss(cw)};--knob:${hex}`);
      const w = $('#' + k); if (w) w.setAttribute('aria-valuetext', hex);
      const hx = $(`#${k}-hex`); if (hx && document.activeElement !== hx) hx.value = hex;
      const lr = $(`#${k}-l`); if (lr && document.activeElement !== lr) lr.value = cw.l;
      const pv = $(`#${k}-prev`); if (pv) pv.style.background = P.prev(hex);
    }
    const cur = themeId(), bg = bgId();
    const mark = (o, on, sw) => { o.classList.toggle('on', on); const i = o.querySelector('input'); if (i) i.checked = on; const e = o.querySelector('.theme-sw'); if (!e) return; e.style.setProperty('--sw-bg', sw.bg); e.style.setProperty('--sw-fill', sw.fill); e.style.setProperty('--sw-bar', sw.bar); if (sw.ln) e.style.setProperty('--sw-ln', sw.ln); else e.style.removeProperty('--sw-ln'); };
    document.querySelectorAll('[data-theme-opt]').forEach(o => mark(o, o.dataset.themeOpt === cur, swatchOf(THEMES.find(t => t.id === o.dataset.themeOpt))));
    document.querySelectorAll('[data-bg-opt]').forEach(o => mark(o, o.dataset.bgOpt === bg, bgSwatch(BGS.find(b => b.id === o.dataset.bgOpt))));
    const sum = $('#sx-look .sx-t span');
    if (sum) sum.textContent = sectionSummary('look');
  }
  function setTheme(id) {
    prefs.theme = id;
    if (id === 'custom' && !prefs.custom) prefs.custom = CUSTOM_DEFAULT;
    S.cw = null;
    applyTheme(); syncPicker(); savePrefs();
  }
  function setCustom(hex, save) {
    prefs.custom = hex; prefs.theme = 'custom';
    applyTheme(); syncPicker();
    if (save) savePrefs();
  }
  function setBg(id) {
    prefs.bg = id;
    if (id === 'custom' && !prefs.customBg) prefs.customBg = BG_DEFAULT;
    S.bw = null;
    applyTheme();
    // the background picker only shows for Custom
    const b = $('#sxb-look');
    if (b) b.innerHTML = appearanceHtml(); else syncPicker();
    savePrefs();
  }
  function setCustomBg(hex, save) {
    prefs.customBg = hex; prefs.bg = 'custom';
    applyTheme(); syncPicker();
    if (save) savePrefs();
  }
  const $ = (s, r) => (r || document).querySelector(s);
  const h = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const decoder = document.createElement('textarea');
  const decode = s => { decoder.innerHTML = String(s == null ? '' : s); return decoder.value; };
  const stripBB = s => decode(String(s || '').replace(/<br\s*\/?>/gi, ' ')).replace(/\[[^\]]{1,80}\]/g, '').replace(/\s+/g, ' ').trim();
  const norm = s => String(s || '').toLowerCase().replace(/\bv?\d+(\.\d+)+[a-z]?\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const timers = {};
  const debounce = (k, fn, ms) => { clearTimeout(timers[k]); timers[k] = setTimeout(fn, ms); };
  function fmtNum(n) { n = +n || 0; if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M'; if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + 'k'; return String(n); }
  function toDate(v) { if (v == null || v === '') return null; const d = typeof v === 'number' ? new Date(v * 1000) : new Date(v); return isNaN(d) ? null : d; }
  function fmtDate(v) { const d = toDate(v); return d ? d.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' }) : '?'; }
  function fmtSize(b) { b = +b || 0; if (b >= 1099511627776) return (b / 1099511627776).toFixed(2) + ' TB'; if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB'; if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB'; if (b >= 1024) return Math.round(b / 1024) + ' KB'; return b + ' B'; }
  const opt = (list, cur) => list.map(([v, l]) => `<option value="${h(v)}"${v === cur ? ' selected' : ''}>${h(l)}</option>`).join('');
  const plural = (n, w, pl) => `${n} ${n === 1 ? w : pl || w + 's'}`;
  const typing = () => { const a = document.activeElement; return !!a && /INPUT|SELECT|TEXTAREA/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'radio' && a.type !== 'file'; };
  // a redraw keeps the text field being typed in (same id, same caret)
  function keepFocus(fn) {
    const a = document.activeElement, id = typing() && a.id, pos = id ? a.selectionStart : 0;
    fn();
    const e = id && document.getElementById(id);
    if (e && e !== a) { e.focus(); try { e.setSelectionRange(pos, pos); } catch (x) { /* not a text field */ } }
  }
  const callout = (kind, html) => `<div class="callout ${kind}">${ic(kind === 'ok' ? 'check' : kind === 'info' || kind === 'neutral' ? 'info' : 'alert')}<div>${html}</div></div>`;
  function fmtTime(v) { const d = toDate(v); return d ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '?'; }
  function fmtWhen(v) {
    const d = toDate(v);
    if (!d) return '?';
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
    return (days === 0 ? 'today' : days === 1 ? 'yesterday' : fmtDate(d)) + ' ' + fmtTime(d);
  }
  function fmtDur(s) { s = Math.max(0, Math.round(+s || 0)); if (s < 90) return s + ' s'; if (s < 5400) return Math.round(s / 60) + ' min'; return (s / 3600).toFixed(1) + ' h'; }
  // PowerShell's JSON writer turns one-item lists into plain values
  const arr = v => Array.isArray(v) ? v : v == null || v === '' ? [] : [v];
  const kindInfo = k => KIND[k] || KIND.other;
  const kindChip = (k, full) => { const x = kindInfo(k); return `<span class="kchip ${x.c}" title="${h(x.t)}">${ic(x.i)}${full === false ? '' : h(x.l)}</span>`; };
  const kindChips = (kinds, max) => { const ks = arr(kinds).filter(k => k !== 'plugindata' && k !== 'framework'); return ks.slice(0, max || 4).map(k => kindChip(k)).join('') + (ks.length > (max || 4) ? `<span class="kchip k-docs">+${ks.length - (max || 4)}</span>` : ''); };
  function locOf(path) {
    const p = String(path || '').toLowerCase();
    let best = LOCS[LOCS.length - 1];
    for (const L of LOCS) { const lp = L.p.toLowerCase(); if (lp && (p === lp || p.startsWith(lp + '\\')) && (!best.p || lp.length > best.p.length)) best = L; }
    return best;
  }
  const riskPill = r => { const x = RISK[r] || RISK.low; return `<span class="pill ${x[0]}">${x[1]}</span>`; };
  const launchSt = () => (S.st && S.st.launch) || null;
  // installed after the last launch started: not tested in game yet
  function isNewSinceLaunch(m) { const l = launchSt(), s = l && toDate(l.start), i = toDate(m.installed); return !!(s && i && m.on !== false && i > s); }

  // Nexus BBCode: the text is escaped first, so only these tags become markup. Colors keep their hue blended with
  // the text color (readable on every theme); sizes are capped
  const BB_SIZE = { 1: 's1', 2: 's2', 4: 's4', 5: 's5', 6: 's6', 7: 's6' };
  function bbToHtml(src) {
    let s = h(decode(String(src || '').replace(/<br\s*\/?>/gi, '\n').replace(/\r\n?/g, '\n').replace(/\u0001/g, '')));
    const okUrl = u => /^https?:\/\//i.test(u);
    const clean = u => String(u).trim().replace(/^(&quot;|&#39;)|(&quot;|&#39;)$/g, '');
    const trimNl = x => x.replace(/^\n+|\n+$/g, '');
    // [code] is set aside first: its text stays as written (no tags, no added line breaks); on its own line it is a block with a Copy button
    const codes = [];
    s = s.replace(/(^|\n)?\[code\]([\s\S]*?)\[\/code\](\n|$)?/gi, (m, a, c, b) => {
      c = c.replace(/^\n+|\s+$/g, '');
      const block = c.includes('\n') || (a !== undefined && b !== undefined);
      codes.push(block ? `<div class="bb-code"><pre>${c}</pre><button class="icon-btn bb-copy" data-act="bb-copy" title="Copy" aria-label="Copy">${ic('copy')}</button></div>` : `<code class="bb-ic">${c}</code>`);
      return (block ? '' : a || '') + `\u0001${codes.length - 1}\u0001` + (block ? '' : b || '');
    });
    // innermost first, so nested tags of the same kind pair up
    const inner = (tag, fn) => {
      const re = new RegExp(`\\[${tag}(=[^\\]]*)?\\]((?:(?!\\[${tag}[=\\]])[\\s\\S])*?)\\[\\/${tag}\\]`, 'gi');
      for (let i = 0; i < 8; i++) { const t = s.replace(re, (m, v, x) => fn(v ? clean(v.slice(1)) : '', x)); if (t === s) break; s = t; }
    };
    inner('color', (v, x) => /^(#[0-9a-f]{3}|#[0-9a-f]{6}|[a-z]{3,20})$/i.test(v) ? `<span class="bb-c" style="--c:${v}">${x}</span>` : x);
    inner('size', (v, x) => BB_SIZE[parseInt(v, 10)] ? `<span class="bb-s ${BB_SIZE[parseInt(v, 10)]}">${x}</span>` : x);
    inner('quote', (v, x) => `<blockquote>${v ? `<div class="bb-qn">${v}</div>` : ''}${trimNl(x)}</blockquote>`);
    inner('spoiler', (v, x) => `<details><summary>${v || 'Spoiler'}</summary>${trimNl(x)}</details>`);
    inner('list', (v, x) => { const li = x.split(/\[\*\]/).map(y => y.trim()).filter(Boolean).map(y => `<li>${y}</li>`).join(''); return /^(1|a|i)$/i.test(v) ? `<ol>${li}</ol>` : `<ul>${li}</ul>`; });
    for (let i = 0; i < 4; i++) {
      s = s.replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<b>$1</b>').replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<i>$1</i>').replace(/\[u\]([\s\S]*?)\[\/u\]/gi, '<u>$1</u>')
        .replace(/\[s\]([\s\S]*?)\[\/s\]/gi, '<s>$1</s>').replace(/\[center\]([\s\S]*?)\[\/center\]/gi, '<div class="bb-center">$1</div>').replace(/\[right\]([\s\S]*?)\[\/right\]/gi, '<div class="bb-right">$1</div>')
        .replace(/\[heading\]([\s\S]*?)\[\/heading\]/gi, '<h4>$1</h4>');
    }
    s = s.replace(/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi, (m, u, t) => { u = clean(u); return okUrl(u) ? `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>` : t; })
      .replace(/\[url\]([\s\S]*?)\[\/url\]/gi, (m, u) => { u = clean(u); return okUrl(u) ? `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>` : u; })
      .replace(/\[img(?:=[^\]]*)?\]([\s\S]*?)\[\/img\]/gi, (m, u) => { u = clean(u); return !okUrl(u) ? '' : perf().descPics ? `<img class="bbimg" ${IMG.attr(unh(u))} data-u="${u}" data-act="bb-img" referrerpolicy="no-referrer" alt="">` : `<button class="link-btn bb-pic" data-act="bb-img" data-u="${u}">Show picture</button>`; })
      .replace(/\[youtube\]\s*(?:https?:\/\/[^\s\[\]]*?(?:v=|youtu\.be\/|embed\/|shorts\/))?([\w-]{6,20})[^\[\]]*\[\/youtube\]/gi, (m, id) => `<a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener noreferrer">YouTube video</a>`)
      .replace(/\[(line|hr)\]/gi, '<hr>')
      .replace(/\[\/?(size|color|font|style|left|right|justify|align|b|i|u|s|center|quote|spoiler|heading|url|img|list|\*|code|youtube|sup|sub|email)(=[^\]]*)?\]/gi, '');
    // a block starts and ends its own line: one line break around it is dropped
    s = s.replace(/\n?(<(?:ul|ol|blockquote|details|h4|div)[ >]|<hr>)/g, '$1').replace(/(<\/(?:ul|ol|blockquote|details|h4|div)>|<hr>)\n?/g, '$1');
    return s.replace(/\n{3,}/g, '\n\n').replace(/\n/g, '<br>').replace(/\u0001(\d+)\u0001/g, (m, i) => codes[+i] || '');
  }

  // ---------- server ----------
  async function api(path, body) {
    const o = { headers: { 'X-Cp-Token': TOKEN } };
    if (body !== undefined) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    let r;
    try { r = await fetch(path, o); } catch (e) { throw new Error('cpmods is not running'); }
    let j = null;
    try { j = await r.json(); } catch (e) { /* non-JSON */ }
    if (!r.ok || (j && j.error)) throw new Error((j && j.error) || ('HTTP ' + r.status));
    return j;
  }
  async function gql(query, variables) {
    const r = await api('/api/gql', variables ? { query, variables } : { query });
    if (r && r.errors && r.errors.length) throw new Error('Nexus: ' + r.errors[0].message);
    if (!r || !r.data) throw new Error('Nexus returned no data');
    return r.data;
  }

  // ---------- compatibility + lookups ----------
  function patch() { const s = S.st && S.st.settings; return { epoch: (s && s.patchEpoch) || 1792627200, label: (s && s.patchLabel) || '2.5' }; }
  const reqIds = m => ((m.modRequirements && m.modRequirements.nexusRequirements && m.modRequirements.nexusRequirements.nodes) || []).map(n => +n.modId);
  function compatOf(m) {
    const p = patch();
    if (FW[m.modId]) return { k: 'ok', label: 'Framework', tip: 'Installed and updated by cpmods' };
    const t = (toDate(m.updatedAt) || new Date(0)).getTime() / 1000;
    if (t >= p.epoch) return { k: 'ok', label: 'Updated for ' + p.label, tip: 'Updated on or after the ' + p.label + ' release' };
    const tags = (m.tags || []).map(x => x.name || '');
    const script = reqIds(m).some(id => SCRIPT_REQ.has(id)) || tags.some(x => /cyber engine tweaks|redscript|red4ext|codeware/i.test(x)) || /^scripts$/i.test((m.modCategory && m.modCategory.name) || '');
    return script ? { k: 'warn', label: 'Unverified', tip: 'Script mod not updated since ' + p.label + '. Often still works, can break.' }
      : { k: 'asset', label: 'Asset mod', tip: 'No script requirements. Asset-only mods usually survive patches.' };
  }
  const compatPill = c => `<span class="pill ${c.k === 'ok' ? 'ok' : c.k === 'warn' ? 'warn' : 'muted'}" title="${h(c.tip)}">${h(c.label)}</span>`;
  const gvList = c => ((c.latestPublishedRevision && c.latestPublishedRevision.gameVersions) || []).map(g => g.reference || '');
  const gvOk = c => { const l = patch().label; return gvList(c).some(r => r === l || r.startsWith(l + '.')); };
  const stMods = () => (S.st && S.st.mods) || [];
  const stDis = () => (S.st && S.st.disabled) || [];
  const stQueue = () => (S.st && S.st.queue) || [];
  // downloads waiting because another mod already installed some of their files
  // with the question turned off in Settings they are ordinary waiting installs (the last one installed wins)
  const askOn = () => !(S.st && S.st.settings && S.st.settings.askOverwrite === false);
  const needChoice = () => askOn() ? ((S.st && S.st.pending) || []).filter(p => arr(p.conflict).length) : [];
  const short = (s, n = 26) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  function modStatus(id) {
    id = +id;
    if (stMods().some(m => +m.modId === id)) return 'inst';
    if (stDis().some(m => +m.modId === id)) return 'dis';
    if (stQueue().some(q => +q.modId === id && !q.done)) return 'q';
    return null;
  }
  const statusPill = s => s === 'inst' ? '<span class="pill accent">Installed</span>' : s === 'dis' ? '<span class="pill">Disabled</span>' : s === 'q' ? '<span class="pill info">Queued</span>' : '';
  const browserName = () => { const b = S.st && S.st.settings && S.st.settings.browser; const m = b && (S.st.browsers || []).find(x => x.path === b); return m ? m.name : 'your browser'; };
  const selKey = () => {
    const p = S.pane;
    if (!p) return '';
    if (p.kind === 'mod') return 'mod:' + p.id;
    if (p.kind === 'col') return 'col:' + p.slug;
    if (p.kind === 'author') return 'author:' + p.id;
    if (p.kind === 'files') return 'files:' + p.name;
    if (p.kind === 'crash') return 'crash:' + p.id;
    if (p.kind === 'preview') return 'preview:' + p.file;
    return '';
  };

  // ---------- shell ----------
  function renderNav() {
    const st = S.st;
    const counts = {};
    if (st) {
      counts.library = [st.mods.length, false];
      const run = st.jobs.filter(j => j.status === 'running').length, att = st.failed.length, qn = st.queue.filter(q => !q.done).length;
      if (run || att || qn) counts.downloads = [run || att || qn, !!(run || att)];
      const lt = st.launch, bs = st.bisect;
      if (bs && bs.active) counts.reports = [bs.phase === 'done' ? 'done' : 'R' + bs.round, true];
      else if (lt && lt.result === 'crash' && !lt.running) counts.reports = ['!', true];
      const cr = allCrashIssues().length;
      if (cr) counts.compat = [cr, true];
    }
    const bt = $('#ver-tag');
    if (bt) bt.hidden = !(st && /-/.test(st.version || ''));
    setHtml($('#nav'), PAGES.map(([k, l]) => `<button class="nav-item${S.page === k ? ' active' : ''}" data-act="go" data-page="${k}"${S.page === k ? ' aria-current="page"' : ''} title="${l}">${ic(k)}<span>${l}</span>${counts[k] ? `<span class="nav-count${counts[k][1] ? ' hot' : ''}">${counts[k][0]}</span>` : ''}</button>`).join(''));
  }
  const resultWord = r => ({ clean: 'closed normally', crash: 'crashed', running: 'running now', ended: 'stopped without closing' }[r] || 'unknown');
  const resultDot = r => ({ crash: 'bad', ended: 'warn', running: 'run' }[r] || '');
  const gameProcs = () => { const g = S.st && S.st.game; return (g && arr(g.procs)) || []; };
  // small square button next to Play while the game (or its crash reporter/launcher) is still open
  const killBtn = wide => { const p = gameProcs(); return p.length ? `<button class="btn kill${wide ? '' : ' icon-only'}" data-act="kill" title="Force close ${h(p.map(x => PROC_LABEL[x] || x).join(', '))}" aria-label="Force close the game">${ic('stop')}${wide ? '<span>Force close</span>' : ''}</button>` : ''; };
  function renderSideFoot() {
    const st = S.st, g = st && st.game, lt = launchSt();
    const last = lt && lt.start ? `<button class="gc-last" data-act="go" data-page="reports" title="Open the launch report"><span class="dot ${resultDot(lt.result)}"></span><span>Last launch ${h(fmtWhen(lt.start))}: ${h(resultWord(lt.result))}</span></button>` : '';
    const mode = st && st.settings && st.settings.launchMode === 'direct' ? 'directly (Cyberpunk2077.exe)' : 'through Steam';
    const left = !g ? [] : gameProcs().filter(x => x !== 'Cyberpunk2077');
    const sub = !g ? '' : g.missing ? 'not found' : g.running ? 'running' : left.length ? 'closing' : g.updatePending ? 'update pending' : 'ready';
    const html = !g ? '' : `<div class="gamecard${g.running ? ' live' : ''}"><div class="gc-top"><div class="gc-title">Cyberpunk 2077</div><div class="gc-sub"><span class="dot ${g.missing ? 'bad' : g.running ? 'run' : left.length || g.updatePending ? 'warn' : ''}"></span>${h(g.version || '?')} &middot; ${sub}</div>${last}</div>
      <div class="play-row"><button class="btn primary" data-act="play"${g.running || g.missing ? ' disabled' : ''} title="Launch ${h(mode)}">${ic('play')}<span>${g.running ? 'Running' : 'Play'}</span></button>${killBtn()}<button class="btn icon-only" data-act="play-menu" title="Launch options and game folders" aria-label="Launch options and game folders">${ic('down')}</button></div></div>
      <div class="side-links"><button data-act="go" data-page="settings">Nexus key: ${st.key ? 'set' : 'missing'}</button></div>
      <button class="side-toggle" data-act="side-toggle" title="${prefs.sideMin ? 'Expand' : 'Collapse'} the sidebar (Ctrl+B)" aria-label="${prefs.sideMin ? 'Expand' : 'Collapse'} the sidebar">${ic(prefs.sideMin ? 'sidemax' : 'sidemin')}<span>Collapse</span></button>`;
    setHtml($('#sidefoot'), html);
  }
  function applySide() { $('.app').classList.toggle('side-min', !!prefs.sideMin && prefs.nav !== 'top'); }
  function toggleSide() { if (prefs.nav === 'top') return; prefs.sideMin = !prefs.sideMin; savePrefs(); applySide(); renderSideFoot(); layoutPane(); syncTitlebar(); }
  function renderBanner() {
    const st = S.st, g = st && st.game, bn = [];
    if (S.offline) bn.push('<div class="banner bad">cpmods is not running. Reopen it from the "Cyberpunk Mods" shortcut.</div>');
    const vn = st && st.vanilla;
    if (vn) bn.push(`<div class="banner info">${ic('info')}<span><b>Playing without mods.</b> ${vn.seen ? 'Your mods come back as soon as the game closes.' : 'Your mods are set aside inside the game folder and come back when the game closes.'}</span><button class="btn sm" data-act="vanilla-back"${g && g.running ? ' disabled title="Close the game first"' : ''}>Bring mods back now</button></div>`);
    const bs = st && st.bisect;
    if (bs && bs.active) {
      if (bs.phase === 'done') bn.push(`<div class="banner info">${ic('bug')}<span><b>Troubleshooting finished.</b> ${bs.outcome === 'found' ? `The problem points to ${h(bs.culprit)}.` : 'See the result on the Reports page.'}</span><button class="btn sm" data-act="go" data-page="reports">Open</button></div>`);
      else bn.push(`<div class="banner info">${ic('bug')}<span><b>Troubleshooting, round ${+bs.round}:</b> ${plural((bs.suspects || []).length, 'mod')} still suspected. Launch the game, then tell cpmods whether the problem happened.</span><button class="btn sm primary" data-act="go" data-page="reports">Answer</button></div>`);
    }
    const pd = patchDay(), gc = gameChange();
    if (gc && S.page !== 'game') bn.push(`<div class="banner${gc.bad ? ' bad' : ''}">${ic('alert')}<span><b>${h(gc.title)}.</b> ${h(gc.text)}</span><button class="btn sm" data-act="go" data-page="game">Open the Game page</button><button class="btn sm ghost" data-act="gw-done" title="Hides this notice">Done</button></div>`);
    if (pd && !gc && S.page !== 'game') bn.push(`<div class="banner">${ic('alert')}<span><b>Cyberpunk updated to ${h(pd.to)}.</b> Mods with code may need an update before they work again.</span><button class="btn sm" data-act="go" data-page="game">See which</button><button class="btn sm ghost" data-act="patch-done" title="Hides this notice">Done</button></div>`);
    if (g && g.missing) bn.push(`<div class="banner bad">Cyberpunk 2077 is not in ${h(st.paths.game)} any more. If you moved it, run Install.cmd again so cpmods finds it.</div>`);
    if (g && g.updatePending) bn.push(`<div class="banner">Steam has a Cyberpunk update pending. Downloads wait and installs are blocked until the game is updated.</div>`);
    if (g && g.running) bn.push('<div class="banner">The game is running. Installs and removals wait until you close it.</div>');
    if (st && !st.key) bn.push('<div class="banner">Downloads need your free Nexus API key.<button class="btn sm" data-act="go" data-page="settings">Add it</button></div>');
    if (S.update && S.update.newer) bn.push(`<div class="banner info">${ic('info')}<span><b>cpmods ${h(S.update.latest)} is out.</b> You choose when to install it.</span><button class="btn sm" data-act="app-update">Update...</button></div>`);
    if (st && !st.handler) bn.push('<div class="banner">Nexus download links do not open cpmods yet.<button class="btn sm" data-act="sys" data-op="register">Fix it</button></div>');
    setHtml($('#banner'), bn.join(''));
  }
  function renderActivity() {
    const st = S.st, el = $('#activity');
    if (!st) { el.hidden = true; return; }
    const run = st.jobs.filter(j => j.status === 'running'), qn = st.queue.filter(q => !q.done).length, att = st.failed.length, pick = needChoice().length;
    if (!run.length && !qn && !att && !pick) { el.hidden = true; setHtml(el, ''); return; }
    const jobs = run.slice(0, 2).map(j => {
      const pct = j.total ? Math.min(100, Math.round(100 * (j.done || 0) / j.total)) : null;
      const ph = j.phase === 'downloading' && j.total ? `${fmtSize(j.done)} of ${fmtSize(j.total)}` : (j.phase || 'working');
      return `<div class="act-job"><span class="spin"></span><div class="act-txt"><b>${h(j.title)}</b><span>${h(ph)}</span></div>${pct != null ? `<div class="mini"><div style="width:${pct}%"></div></div>` : ''}</div>`;
    }).join('') + (run.length > 2 ? `<span class="dim small">+${run.length - 2} more</span>` : '');
    el.hidden = false;
    setHtml(el, `<div class="act-left">${jobs}${pick ? `<button class="pill warn" data-act="conflict-open" style="cursor:pointer" title="Another mod already has some of its files">${plural(pick, 'install')} ${pick === 1 ? 'needs' : 'need'} your choice</button>` : ''}${att ? `<button class="pill bad" data-act="go" data-page="downloads" style="cursor:pointer">${plural(att, 'download')} need attention</button>` : ''}${!jobs && !att && !pick ? '<span class="dim small">Nothing downloading</span>' : ''}</div>
      <div class="act-right">${qn ? `<span class="dim small">${qn} in queue</span><button class="btn sm primary" data-act="queue-next" title="Opens the next queued file on Nexus; click Slow download there">Open next download page</button>` : ''}<button class="btn sm ghost" data-act="go" data-page="downloads">Details</button></div>`);
  }

  // ---------- history: every page and pane is a browser history entry ----------
  const SESSION = Math.random().toString(36).slice(2);
  const H = { idx: 0, max: 0, entries: [] };
  const PANE_MIN_W = 360, LIST_MIN_W = 380;
  function routeOf(page, p) {
    const r = '#/' + page;
    if (!p) return r;
    if (p.kind === 'mod') return r + '/mod/' + p.id;
    if (p.kind === 'col') return r + '/col/' + encodeURIComponent(p.slug);
    if (p.kind === 'author') return r + '/author/' + p.id;
    if (p.kind === 'files') return r + '/files/' + encodeURIComponent(p.name);
    if (p.kind === 'crash') return r + '/crash/' + encodeURIComponent(p.id);
    if (p.kind === 'preview') return r + '/preview/' + encodeURIComponent(p.file);
    return r + '/tool/' + p.kind;
  }
  function parseRoute(hash) {
    const m = String(hash || '').match(/^#\/(discover|collections|library|compat|downloads|game|reports|settings)(?:\/(mod|col|author|tool|files|crash|preview)\/(.+))?$/);
    if (!m) return null;
    let arg = m[3] || '';
    try { arg = decodeURIComponent(arg); } catch (e) { /* keep raw */ }
    return { page: m[1], kind: m[2] || '', arg };
  }
  // remember where the list and the pane were scrolled before leaving an entry
  function saveScroll() {
    const e = H.entries[H.idx];
    if (!e) return;
    e.pageScroll = $('#page').scrollTop;
    e.paneScroll = S.paneMin ? S.paneMinScroll : $('#pane').scrollTop;
  }
  function setEntry(push) {
    if (push) { H.idx++; H.entries.length = H.idx; H.max = H.idx; }
    // panels far back (each with its description, files and pictures) are let go: Back opens them again from their address
    if (push && H.idx > 30) H.entries[H.idx - 31] = null;
    H.entries[H.idx] = { page: S.page, pane: S.pane, pageScroll: 0, paneScroll: 0 };
    const st = { cp: H.idx, s: SESSION }, url = routeOf(S.page, S.pane);
    try { if (push) history.pushState(st, '', url); else history.replaceState(st, '', url); } catch (e) { /* history blocked */ }
    renderHist();
  }
  function renderHist() {
    const el = $('#hist');
    if (!el.firstChild) el.innerHTML = `<button class="icon-btn" id="h-back" data-act="hist-back" title="Back (Alt+Left or mouse back button)" aria-label="Back">${ic('back')}</button><button class="icon-btn" id="h-fwd" data-act="hist-fwd" title="Forward (Alt+Right)" aria-label="Forward">${ic('fwd')}</button>`;
    $('#h-back').disabled = H.idx <= 0;
    $('#h-fwd').disabled = H.idx >= H.max;
    syncTitlebar();
  }

  // ---------- title bar: the built-in window has no Windows frame, so the page draws it ----------
  const FRAME = /\bcpmods-frame\b/.test(navigator.userAgent) && !!(window.chrome && window.chrome.webview);
  const WIN_IC = {
    min: '<path d="M0 5.5h10"/>',
    max: '<rect x=".5" y=".5" width="9" height="9" rx="1.5"/>',
    restore: '<rect x=".5" y="2.5" width="7" height="7" rx="1.5"/><path d="M2.5 2.5V2A1.5 1.5 0 0 1 4 .5h4A1.5 1.5 0 0 1 9.5 2v4A1.5 1.5 0 0 1 8 7.5h-.5"/>',
    close: '<path d="m.5.5 9 9m0-9-9 9"/>',
  };
  const winIc = n => `<svg viewBox="0 0 10 10" aria-hidden="true">${WIN_IC[n]}</svg>`;
  let winMax = false;
  function renderTitlebar() {
    if (!FRAME) return;
    $('#tb').innerHTML = `<div class="tb-nav">
        <button class="tb-btn" id="tb-side" data-act="side-toggle" title="Sidebar (Ctrl+B)" aria-label="Toggle the sidebar">${ic(prefs.sideMin ? 'sidemax' : 'sidemin')}</button>
        <button class="tb-btn" id="tb-back" data-act="hist-back" title="Back (Alt+Left)" aria-label="Back">${ic('back')}</button>
        <button class="tb-btn" id="tb-fwd" data-act="hist-fwd" title="Forward (Alt+Right)" aria-label="Forward">${ic('fwd')}</button>
        <button class="tb-btn" data-act="tb-reload" title="Reload (F5)" aria-label="Reload">${ic('refresh')}</button>
      </div><div class="tb-fill"></div>
      <div class="tb-wins"><button class="tb-wb" data-act="win" data-v="min" title="Minimize" aria-label="Minimize">${winIc('min')}</button><button class="tb-wb" id="tb-max" data-act="win" data-v="max" title="Maximize" aria-label="Maximize">${winIc('max')}</button><button class="tb-wb close" data-act="win" data-v="close" title="Close" aria-label="Close">${winIc('close')}</button></div>`;
    syncTitlebar();
    // fallback when the window does not take app-region drags itself: hand the drag to Windows
    let down = null;
    $('#tb').addEventListener('mousedown', e => { down = e.button === 0 && !e.target.closest('button') ? { x: e.screenX, y: e.screenY } : null; });
    $('#tb').addEventListener('mousemove', e => { if (down && (e.buttons & 1) && Math.abs(e.screenX - down.x) + Math.abs(e.screenY - down.y) > 3) { down = null; window.chrome.webview.postMessage('drag'); } });
    $('#tb').addEventListener('dblclick', e => { if (!e.target.closest('button')) window.chrome.webview.postMessage('max'); });
    window.chrome.webview.addEventListener('message', e => {
      const m = String(e.data);
      if (m === 'max' || m === 'normal') { winMax = m === 'max'; syncTitlebar(); }
      else if (m === 'active' || m === 'inactive') $('#tb').classList.toggle('inactive', m === 'inactive');
    });
    window.chrome.webview.postMessage('hello');
  }
  function syncTitlebar() {
    if (!FRAME) return;
    const b = $('#tb-back'), f = $('#tb-fwd'), s = $('#tb-side'), m = $('#tb-max');
    if (b) { b.disabled = H.idx <= 0; f.disabled = H.idx >= H.max; }
    if (s) s.innerHTML = ic(prefs.sideMin ? 'sidemax' : 'sidemin');
    if (m) { m.innerHTML = winIc(winMax ? 'restore' : 'max'); m.title = winMax ? 'Restore' : 'Maximize'; m.setAttribute('aria-label', m.title); }
  }
  // colours for the strip above the page (top resize edge) and the Windows 11 window border
  function sendWinTheme() {
    if (!FRAME) return;
    const rgb = v => { const d = document.createElement('i'); d.style.color = `var(${v})`; document.body.appendChild(d); const c = (getComputedStyle(d).color.match(/\d+/g) || [0, 0, 0]).slice(0, 3).join(','); d.remove(); return c; };
    window.chrome.webview.postMessage('theme:' + rgb('--side') + '|' + rgb('--line2'));
  }
  // images re-render with no height until decoded, so keep re-applying the position briefly (stops on user input)
  const scrollFixes = new Map();
  function restoreScroll(el, top) {
    const prev = scrollFixes.get(el);
    if (prev) prev();
    el.scrollTop = top || 0;
    if (!top || el.scrollTop >= top - 1) return;
    const until = Date.now() + 2500;
    const again = () => { el.scrollTop = top; if (el.scrollTop >= top - 1 || Date.now() > until) stop(); };
    const stop = () => {
      el.removeEventListener('load', again, true);
      ['wheel', 'pointerdown', 'keydown'].forEach(n => window.removeEventListener(n, stop, true));
      clearTimeout(tm); scrollFixes.delete(el);
    };
    const tm = setTimeout(stop, 2600);
    el.addEventListener('load', again, true);
    ['wheel', 'pointerdown', 'keydown'].forEach(n => window.addEventListener(n, stop, true));
    scrollFixes.set(el, stop);
  }
  function restoreEntry(en) {
    closeMenu(); closeLightbox();
    const pageChanged = en.page !== S.page;
    S.page = en.page; savePrefs(); renderNav();
    if (pageChanged) renderPage();
    if (en.pane !== S.pane) S.paneMin = false;
    S.pane = en.pane;
    renderPane(true); markSelection();
    if (pageChanged) restoreScroll($('#page'), en.pageScroll || 0);
    if (S.pane && !S.paneMin) restoreScroll($('#pane'), en.paneScroll || 0);
  }
  function openRoute(r, mode) {
    if (r.kind === 'mod') return openMod(r.arg, mode);
    if (r.kind === 'col') return openCollection(r.arg, mode);
    if (r.kind === 'author') return openAuthor(r.arg, mode);
    if (r.kind === 'tool') return openTool(r.arg, mode);
    if (r.kind === 'files') return openFiles(r.arg, mode);
    if (r.kind === 'crash') return openCrash(r.arg, mode);
    if (r.kind === 'preview') return openPreview(r.arg, mode);
  }
  window.addEventListener('popstate', e => {
    const st = e.state;
    saveScroll();
    if (st && st.s === SESSION && H.entries[st.cp]) { H.idx = st.cp; restoreEntry(H.entries[st.cp]); }
    else {
      // entry from before a reload, or let go (setEntry): rebuild it from the address
      const r = parseRoute(location.hash), mine = st && st.s === SESSION;
      if (mine) H.idx = st.cp;
      if (r) { restoreEntry({ page: r.page, pane: null }); if (r.kind) openRoute(r, 'restore'); }
    }
    renderHist();
  });

  function go(page) {
    if (!PAGES.some(p => p[0] === page)) return;
    closeMenu();
    if (page === S.page && !S.pane) { $('#page').scrollTo({ top: 0, behavior: 'smooth' }); return; }
    saveScroll();
    S.page = page; S.pane = null; savePrefs();
    renderNav(); renderBanner(); renderPage(); renderPane(); markSelection();
    $('#page').scrollTop = 0;
    fadeIn($('#page'));
    setEntry(true);
  }
  // a short fade when another page opens (CSS skips it with effects off, in light mode and with reduced motion)
  function fadeIn(el) { el.classList.remove('page-in'); void el.offsetWidth; el.classList.add('page-in'); }
  function renderPage() {
    const el = $('#page');
    if (S.page === 'discover') return pageDiscover(el);
    if (S.page === 'collections') return pageCollections(el);
    if (!S.st) { el.innerHTML = `<div class="page-body"><div class="sk sk-line" style="width:40%"></div><div class="sk sk-line"></div><div class="sk sk-line" style="width:70%"></div></div>`; return; }
    if (S.page === 'library') return pageLibrary(el);
    if (S.page === 'compat') return pageCompat(el);
    if (S.page === 'downloads') return pageDownloads(el);
    if (S.page === 'game') return pageGame(el);
    if (S.page === 'reports') return pageReports(el);
    return pageSettings(el);
  }

  // ---------- discover ----------
  const segBtn = (act, cur, v, label, tip) => `<button data-act="${act}" data-v="${v}" class="${cur === v ? 'on' : ''}" title="${h(tip || label)}">${label}</button>`;
  const chip = (id, label, on, attr) => `<label class="chip${on ? ' on' : ''}"><input type="checkbox" ${attr || 'data-chip'}="${id}"${on ? ' checked' : ''}>${h(label)}</label>`;
  function pageDiscover(el) {
    const b = S.b, p = patch();
    // "new since your last visit" compares with the visit before this session; each visit moves the mark
    if (b.since === undefined) b.since = +prefs.dSeen || 0;
    prefs.dSeen = Math.floor(Date.now() / 1000); savePrefs();
    const cats = [['', 'All categories']].concat((S.cats || []).map(c => [c, c]));
    el.innerHTML = `
      <header class="page-head">
        <div class="ph-top" style="align-items:center">
          <h1>Discover</h1>
          <div class="searchbar" style="flex:1;max-width:620px">${ic('search')}<input id="b-q" type="search" placeholder="Search mods on Nexus   ( / )" value="${h(b.q)}" autocomplete="off" spellcheck="false" aria-label="Search mods"></div>
          <div class="seg icons" role="group" aria-label="Layout">${['grid', 'list'].map(v => `<button data-act="b-view" data-v="${v}" class="${b.view === v ? 'on' : ''}" title="${v === 'grid' ? 'Grid' : 'Compact list'}">${ic(v)}</button>`).join('')}</div>
        </div>
        <div class="toolbar">
          <select id="b-sort" aria-label="Sort">${opt(SORTS, b.sort)}</select>
          <select id="b-cat" aria-label="Category">${opt(cats, b.cat)}</select>
          <select id="b-tag" aria-label="Tag">${opt([['', 'Any tag']].concat(TAGS.map(t => [t, t])), b.tag)}</select>
          <div class="seg" role="group" aria-label="Compatibility">${segBtn('b-compat', b.compat, 'all', 'All', 'Show every mod')}${segBtn('b-compat', b.compat, 'likely', 'Likely working', 'Hide script mods that were not updated since ' + p.label)}${segBtn('b-compat', b.compat, 'updated', 'Updated for ' + p.label, 'Only mods updated since ' + p.label + ' came out')}</div>
          <span class="spacer"></span>
          <div class="chips"><span class="chips-label">Hide</span>${chip('hideTr', 'Translations', b.hideTr)}${chip('hideAdult', 'Adult', b.hideAdult)}${chip('hideCheats', 'Cheats', b.hideCheats)}${chip('hideCosmetic', 'Cosmetic', b.hideCosmetic)}${chip('hideMine', 'Installed', b.hideMine)}</div>
        </div>
      </header>
      <div class="page-body">
        <div id="b-modders"></div>
        <div class="legend" style="margin:0 0 16px"><span>${compatPill({ k: 'ok', label: 'Updated for ' + p.label, tip: '' })} updated after the patch</span><span>${compatPill({ k: 'asset', label: 'Asset mod', tip: '' })} no scripts, usually works</span><span>${compatPill({ k: 'warn', label: 'Unverified', tip: '' })} scripts older than the patch</span></div>
        <div id="results"></div><div id="foot" class="foot"></div>
      </div>`;
    renderResults(true);
    renderModders();
    if (!b.loaded && !b.loading) loadBrowse(true);
    if (!S.cats) loadCats();
    loadFollowNews();
  }

  function modFilter(b) {
    const f = { gameDomainName: [{ value: GAME, op: 'EQUALS' }] }, q = b.q.replace(/[*%?]/g, ' ').trim();
    // whole words in any form ("unlocking" finds "Unlocked") or part of a word ("misce" finds "Miscellaneous")
    if (q) f.filter = [{ op: 'OR', nameStemmed: [{ value: q, op: 'MATCHES' }], name: [{ value: q, op: 'WILDCARD' }] }];
    if (b.cat) f.categoryName = [{ value: b.cat, op: 'EQUALS' }];
    else if (b.hideCosmetic) f.categoryName = COSMETIC.map(c => ({ value: c, op: 'NOT_EQUALS' }));
    const tags = [];
    if (b.tag) tags.push({ value: b.tag, op: 'EQUALS' });
    if (b.hideTr) tags.push({ value: 'Translation', op: 'NOT_EQUALS' });
    if (b.hideCheats) tags.push({ value: 'Cheating', op: 'NOT_EQUALS' });
    if (tags.length) f.tag = tags;
    if (b.hideAdult) f.adultContent = { value: false, op: 'EQUALS' };
    if (b.compat === 'updated') f.updatedAt = [{ value: String(patch().epoch), op: 'GTE' }];
    return f;
  }
  const modSort = b => [{ [b.sort === 'relevance' && !b.q.trim() ? 'endorsements' : b.sort]: { direction: 'DESC' } }];
  const discSig = b => JSON.stringify([b.q.trim(), b.sort, b.cat, b.tag, b.compat, b.hideTr, b.hideAdult, b.hideCheats, b.hideCosmetic, b.hideMine, patch().epoch]);

  async function loadBrowse(reset) {
    const b = S.b;
    if (reset) { b.items = []; b.offset = 0; b.total = 0; b.hidden = 0; b.mine = 0; b.end = false; b.err = null; b.seq++; }
    else if (b.loading || b.end) return;
    if (reset && b.q.trim() !== b.mq) { b.mq = b.q.trim(); loadModderMatches(); }
    const seq = b.seq;
    b.loading = true;
    renderResults(reset);
    // first page after a start: the one shown last time (same filters) while Nexus answers
    if (reset && !b.lastTried) {
      b.lastTried = true;
      api('/api/last?k=discover').then(l => { if (l && l.sig === discSig(b) && seq === b.seq && b.loading && !b.items.length && Array.isArray(l.items)) { b.items = l.items; b.total = +l.total || 0; b.stale = true; renderResults(true); } }).catch(() => { /* none yet */ });
    }
    try {
      const d = await gql(`query($f: ModsFilter, $s: [ModsSort!], $o: Int, $c: Int) { mods(filter: $f, sort: $s, offset: $o, count: $c) { totalCount nodes { ${MOD_FIELDS} ${REQ_FIELDS} } } }`, { f: modFilter(b), s: modSort(b), o: b.offset, c: PAGE });
      if (seq !== b.seq) return;
      const nodes = (d.mods && d.mods.nodes) || [], first = b.offset === 0;
      if (b.stale) { b.items = []; b.stale = false; b.rendered = 0; b.renderSeq = -1; }
      b.total = (d.mods && d.mods.totalCount) || 0;
      b.offset += nodes.length;
      b.end = nodes.length < PAGE || b.offset >= b.total;
      const likely = b.compat === 'likely' ? nodes.filter(m => compatOf(m).k !== 'warn') : nodes, keep = b.hideMine ? likely.filter(m => !haveMod(m.modId)) : likely;
      b.hidden += nodes.length - likely.length; b.mine += likely.length - keep.length;
      const seen = new Set(b.items.map(m => m.modId));
      b.items.push(...keep.filter(m => !seen.has(m.modId)));
      b.loaded = true;
      if (first && !b.q.trim()) api('/api/last', { k: 'discover', sig: discSig(b), total: b.total, items: b.items.slice(0, PAGE) }).catch(() => { /* not kept */ });
    } catch (e) { if (seq !== b.seq) return; b.stale = false; b.err = e.message; }
    b.loading = false;
    renderResults(false);
  }

  function renderResults(full) {
    const box = $('#results'), foot = $('#foot');
    if (!box || !foot) return;
    const b = S.b, wrapCls = b.view === 'list' ? 'rows' : 'tiles', card = b.view === 'list' ? modRow : modTile;
    const wrap = box.querySelector('.' + wrapCls);
    if (b.err && !b.items.length) box.innerHTML = `<div class="err">${h(b.err)}</div>`;
    else if (!b.items.length && b.loading) box.innerHTML = b.view === 'list' ? `<div class="rows">${'<div class="sk" style="height:76px"></div>'.repeat(8)}</div>` : `<div class="tiles">${'<div class="sk sk-tile"></div>'.repeat(8)}</div>`;
    else if (!b.items.length) box.innerHTML = b.loaded ? `<div class="empty"><h3>No mods match</h3>Try another search, or loosen the filters above.</div>` : '';
    else if (wrap && !full && b.renderSeq === b.seq && b.rendered <= b.items.length) wrap.insertAdjacentHTML('beforeend', b.items.slice(b.rendered).map(card).join(''));
    else box.innerHTML = `<div class="${wrapCls}">${b.items.map(card).join('')}</div>`;
    b.rendered = b.items.length; b.renderSeq = b.items.length ? b.seq : -1;
    const parts = [];
    if (b.loading && b.stale) parts.push('<span class="spin"></span><span>As on your last visit; refreshing from Nexus</span>');
    else if (b.loading && b.items.length) parts.push('<span class="spin"></span><span>Loading more</span>');
    else if (b.err && b.items.length) parts.push(`<span class="err">${h(b.err)}</span><button class="btn sm" data-act="b-more">Retry</button>`);
    else if (!b.end && b.loaded) parts.push('<button class="btn" data-act="b-more">Load more</button>');
    if (b.loaded) parts.push(`<span class="dim">${fmtNum(b.total)} mods${b.hidden ? ` &middot; ${b.hidden} unverified hidden (<button class="link-btn" data-act="b-compat" data-v="all">show</button>)` : ''}${b.mine ? ` &middot; ${b.mine} you have hidden` : ''}</span>`);
    foot.innerHTML = parts.join('');
    observeFoot();
  }

  let io = null;
  function observeFoot() {
    const foot = $('#foot');
    if (!foot || !('IntersectionObserver' in window)) return;
    if (!io) io = new IntersectionObserver(es => {
      const b = S.b;
      if (es.some(e => e.isIntersecting) && S.page === 'discover' && b.loaded && !b.loading && !b.end && !b.err) loadBrowse(false);
    }, { root: $('#page'), rootMargin: '700px' });
    io.disconnect(); io.observe(foot);
  }

  const stats = m => `<span class="stat" title="Endorsements">${ic('thumb')}${fmtNum(m.endorsements)}</span><span class="stat" title="Downloads">${ic('dl')}${fmtNum(m.downloads)}</span><span class="stat" title="Last updated">${ic('clock')}${fmtDate(m.updatedAt)}</span>`;
  // the author as Nexus shows it; a click opens the uploader's page with all their mods
  function byHtml(m) {
    const u = m.uploader, name = m.author || (u && u.name) || '';
    return u && +u.memberId ? `<button class="link-btn au-link" data-act="open-author" data-id="${+u.memberId}" title="All mods by ${h(u.name)}">${h(name)}</button>` : h(name);
  }
  // tile picture by the Performance setting: large, small or none
  function tilePic(m) { const p = perf().pics; return p === 'off' ? '' : p === 'small' ? (m.thumbnailUrl || m.thumbnailLargeUrl) : (m.thumbnailLargeUrl || m.thumbnailUrl); }
  // added or updated on Nexus since your previous visit to Discover (nothing on the very first one)
  function newSince(m) {
    const t = S.b.since;
    if (!t) return '';
    const c = toDate(m.createdAt), u = toDate(m.updatedAt);
    return c && c / 1000 > t ? 'new' : u && u / 1000 > t ? 'upd' : '';
  }
  const newBadge = m => { const k = newSince(m); return k ? `<span class="newdot ${k}" title="${k === 'new' ? 'Added' : 'Updated'} since your last visit">${k === 'new' ? 'New' : 'Updated'}</span>` : ''; };
  function modTile(m) {
    known(m);
    const img = tilePic(m), key = 'mod:' + (+m.modId);
    return `<article class="tile${selKey() === key ? ' selected' : ''}" data-act="open-mod" data-id="${+m.modId}" data-sel="${key}" tabindex="0">
      <div class="tile-img">${img ? `<img ${IMG.attr(img, perf().pics === 'large' ? m.thumbnailUrl : null)} alt="">` : `<div class="noimg">${perf().pics === 'off' ? '' : 'No image'}</div>`}<div class="tile-flags">${compatPill(compatOf(m))}${statusPill(modStatus(m.modId))}</div>${newBadge(m)}</div>
      <div class="tile-body"><div class="tile-title">${h(decode(m.name))}</div><div class="tile-meta">${byHtml(m)}${m.modCategory ? ' &middot; ' + h(m.modCategory.name) : ''}</div>
      <p class="tile-sum">${h(stripBB(m.summary))}</p><div class="tile-foot">${stats(m)}</div></div></article>`;
  }
  function modRow(m) {
    known(m);
    const img = perf().pics === 'off' ? '' : m.thumbnailUrl || m.thumbnailLargeUrl, key = 'mod:' + (+m.modId);
    return `<div class="row${selKey() === key ? ' selected' : ''}" data-act="open-mod" data-id="${+m.modId}" data-sel="${key}" tabindex="0">
      ${img ? `<img class="row-thumb" ${IMG.attr(img)} alt="">` : '<div class="row-thumb"></div>'}
      <div class="row-main"><div class="row-title"><span class="t">${h(decode(m.name))}</span>${newBadge(m)}${compatPill(compatOf(m))}${statusPill(modStatus(m.modId))}</div><div class="row-sub"><span class="row-by">${byHtml(m)}</span> ${h(stripBB(m.summary))}</div></div>
      <div class="row-stats">${stats(m)}</div></div>`;
  }

  async function loadCats() {
    S.cats = [];
    try { S.cats = (await api('/api/modcats')).categories || []; if (!S.cats.length) throw new Error('empty'); }
    catch (e) { S.cats = ['Animations', 'Appearance', 'Armour and Clothing', 'Audio', 'Characters', 'Crafting', 'Gameplay', 'Miscellaneous', 'Modders Resources', 'Scripts', 'User Interface', 'Utilities', 'Vehicles', 'Visuals and Graphics', 'Weapons']; }
    const sel = $('#b-cat');
    if (sel) sel.innerHTML = opt([['', 'All categories']].concat(S.cats.map(c => [c, c])), S.b.cat);
  }

  // ---------- collections ----------
  function pageCollections(el) {
    const c = S.c, p = patch();
    const cats = [['', 'All categories']].concat([...new Set((c.all || []).map(x => x.category && x.category.name).filter(Boolean))].sort().map(x => [x, x]));
    el.innerHTML = `
      <header class="page-head">
        <div class="ph-top" style="align-items:center">
          <h1>Collections</h1>
          <div class="searchbar" style="flex:1;max-width:620px">${ic('search')}<input id="c-q" type="search" placeholder="Search collections   ( / )" value="${h(c.q)}" autocomplete="off" spellcheck="false" aria-label="Search collections"></div>
          <span></span>
        </div>
        <div class="toolbar">
          <select id="c-sort" aria-label="Sort">${opt(CSORTS, c.sort)}</select>
          <select id="c-cat" aria-label="Category">${opt(cats, c.cat)}</select>
          <select id="c-size" aria-label="Size">${opt([['', 'Any size'], ['s', 'Up to 25 mods'], ['m', '26 to 100 mods'], ['l', 'Over 100 mods']], c.size || '')}</select>
          <span class="spacer"></span>
          <div class="chips">${chip('only', 'Built for ' + p.label, c.only, 'data-cchip')}${chip('adult', 'Show adult', c.adult, 'data-cchip')}</div>
        </div>
      </header>
      <div class="page-body"><p class="dim small" style="margin:0 0 16px">Mod lists put together by other players. Open one to see what is in it and download only what you want.</p><div id="c-results"></div></div>`;
    renderColResults();
    if (!c.all && !c.loading) loadCollections();
  }
  async function loadCollections() {
    const c = S.c;
    c.loading = true; c.err = null;
    try {
      const all = [];
      for (let off = 0; off < 3000; off += 100) {
        const d = await gql(`query($f: CollectionsSearchFilter, $o: Int) { collectionsV2(filter: $f, offset: $o, count: 100, sort: [{endorsements: {direction: DESC}}]) { totalCount nodes { slug name summary endorsements totalDownloads user { name } tileImage { thumbnailUrl(size: med) } category { name } latestPublishedRevision { revisionNumber modCount totalSize updatedAt adultContent gameVersions { reference } } } } }`, { f: { gameDomain: [{ value: GAME, op: 'EQUALS' }] }, o: off });
        const pg = d.collectionsV2 || { nodes: [] };
        all.push(...(pg.nodes || []));
        if (!pg.nodes || pg.nodes.length < 100 || all.length >= pg.totalCount) break;
      }
      c.all = all;
    } catch (e) { c.err = e.message; }
    c.loading = false;
    if (S.page === 'collections') pageCollections($('#page'));
  }
  function colList() {
    const c = S.c, q = c.q.trim().toLowerCase();
    let a = (c.all || []).filter(x => x.latestPublishedRevision);
    if (!c.adult) a = a.filter(x => !x.latestPublishedRevision.adultContent);
    if (c.only) a = a.filter(gvOk);
    if (c.cat) a = a.filter(x => x.category && x.category.name === c.cat);
    if (c.size) a = a.filter(x => { const n = +x.latestPublishedRevision.modCount || 0; return c.size === 's' ? n <= 25 : c.size === 'm' ? n > 25 && n <= 100 : n > 100; });
    if (q) a = a.filter(x => [x.name, x.summary, x.user && x.user.name].join(' ').toLowerCase().includes(q));
    const key = { endorsements: x => -(x.endorsements || 0), downloads: x => -(x.totalDownloads || 0), updated: x => -((toDate(x.latestPublishedRevision.updatedAt) || new Date(0)).getTime()), small: x => +x.latestPublishedRevision.modCount || 0, large: x => -(+x.latestPublishedRevision.modCount || 0) }[c.sort] || (() => 0);
    return a.sort((x, y) => key(x) - key(y));
  }
  function renderColResults() {
    const box = $('#c-results');
    if (!box) return;
    const c = S.c;
    if (c.err) { box.innerHTML = `<div class="err">${h(c.err)}</div>`; return; }
    if (!c.all) { box.innerHTML = `<div class="tiles">${'<div class="sk sk-tile"></div>'.repeat(8)}</div>`; return; }
    const list = colList();
    box.innerHTML = list.length ? `<div class="tiles">${list.map(colTile).join('')}</div><div class="foot dim">${list.length} of ${c.all.length} collections</div>` : '<div class="empty"><h3>No collections match</h3>Try another search or turn off a filter.</div>';
  }
  function colTile(x) {
    const r = x.latestPublishedRevision, img = perf().pics !== 'off' && x.tileImage && x.tileImage.thumbnailUrl, key = 'col:' + x.slug;
    return `<article class="tile${selKey() === key ? ' selected' : ''}" data-act="open-col" data-slug="${h(x.slug)}" data-sel="${h(key)}" tabindex="0">
      <div class="tile-img">${img ? `<img ${IMG.attr(img)} alt="">` : `<div class="noimg">${perf().pics === 'off' ? '' : 'No image'}</div>`}<div class="tile-flags"><span class="pill ${gvOk(x) ? 'ok' : 'warn'}" title="Game version it was built for">Game ${h(gvList(x)[0] || '?')}</span>${r.adultContent ? '<span class="pill bad">Adult</span>' : ''}</div></div>
      <div class="tile-body"><div class="tile-title">${h(decode(x.name))}</div><div class="tile-meta">by ${h(x.user ? x.user.name : '?')}${x.category ? ' &middot; ' + h(x.category.name) : ''}</div>
      <p class="tile-sum">${h(stripBB(x.summary))}</p>
      <div class="tile-foot"><span class="stat">${+r.modCount || 0} mods</span><span class="stat">${fmtSize(r.totalSize)}</span><span class="stat" title="Endorsements">${ic('thumb')}${fmtNum(x.endorsements)}</span><span class="stat" title="Updated">${ic('clock')}${fmtDate(r.updatedAt)}</span></div></div></article>`;
  }

  // ---------- library ----------
  function libItems() {
    const st = S.st, fwNames = new Set(st.frameworks.map(f => f.name));
    const on = st.mods.map(m => Object.assign({}, m, { on: true, fw: fwNames.has(m.name) || /^github:/.test(m.source || ''), kinds: arr(m.kinds) }));
    const off = st.disabled.map(d => Object.assign({}, d, { on: false, fw: false, kinds: arr(d.kinds) }));
    const all = on.concat(off).sort((a, b) => a.name.localeCompare(b.name));
    // a switch just flipped shows its new state at once, until the state agrees (onState) or the job fails
    for (const x of all) { const o = S.optim[x.name]; if (o) { x.on = o.on; x.busy = true; } }
    return all;
  }
  // the newer file the last check found, until the mod is on it; frameworks compare versions.
  // "Keep this version" skips that one file (or framework version): a newer one shows again
  const heldOf = m => (prefs.hold || {})[m.name] || null;
  const rawUpOf = m => { const u = S.lib.updates && S.lib.updates[m.name]; return u && +u.fileId !== +m.fileId ? u : null; };
  const rawFwOf = m => m.fw ? (S.lib.fw || []).find(x => x.name === m.name && x.update && x.latest !== m.version) || null : null;
  const upOf = m => { const u = rawUpOf(m), k = heldOf(m); return u && !(k && +k.f === +u.fileId) ? u : null; };
  const fwOf = m => { const u = rawFwOf(m), k = heldOf(m); return u && !(k && k.v === u.latest) ? u : null; };
  // the update being skipped right now, for the "Kept at" pill
  const skippedOf = m => { const k = heldOf(m), u = rawUpOf(m), f = rawFwOf(m); return k && u && +k.f === +u.fileId ? u.version : k && f && k.v === f.latest ? f.latest : null; };
  function holdVersion(name, on, pick) {
    const m = findItem(name);
    if (!m) return;
    const hold = Object.assign({}, prefs.hold || {});
    if (on) { const u = rawUpOf(m), f = rawFwOf(m); if (!pick && !u && !f) return; hold[name] = pick || (u ? { f: +u.fileId, v: u.version } : { v: f.latest }); }
    else delete hold[name];
    prefs.hold = hold; savePrefs();
    if (S.page === 'library') renderLibBody();
    if (S.pane) renderPane();
    renderNav();
    toast(on ? `Keeping ${name} as it is` : `Updates for ${name} show again`, on ? `Version ${hold[name].v || '?'} is skipped; a newer one shows again.` : '', 'ok', 3500);
  }
  // Nexus mods the installed ones list as requirements (fetchMeta), and what removing one would leave unused
  const reqIdsOf = m => { const x = metaOf(m); return x && Array.isArray(x.r) ? x.r : null; };
  const needers = (id, skip) => libItems().filter(y => !skip.has(y.name) && +y.modId !== +id && (reqIdsOf(y) || []).includes(+id));
  function orphansOf(m) {
    const items = libItems(), gone = new Set([m.name]), out = [];
    for (let more = true; more;) {
      more = false;
      const wanted = new Set(items.filter(x => gone.has(x.name)).flatMap(x => reqIdsOf(x) || []));
      for (const x of items) {
        if (gone.has(x.name) || x.fw || !x.modId || !wanted.has(+x.modId) || needers(x.modId, gone).length) continue;
        gone.add(x.name); out.push(x); more = true;
      }
    }
    return out;
  }
  // modder resources (libraries) no installed mod needs; null while a mod's requirements are not looked up yet
  function unusedLib() {
    const items = libItems();
    if (items.some(y => y.modId && srcOf(y) === 'nexus' && !reqIdsOf(y))) return null;
    return items.filter(x => !x.fw && x.modId && (metaOf(x) || {}).c === 'Modders Resources' && !needers(x.modId, new Set([x.name])).length);
  }
  const inQueue = fid => S.st.queue.some(q => !q.done && +q.fileId === +fid);
  const hasUpdate = m => !!(upOf(m) || fwOf(m));
  // updates that can go in a batch (not queued already)
  const batchable = () => libItems().filter(m => (upOf(m) && !inQueue(upOf(m).fileId)) || fwOf(m));
  const srcOf = m => { const s = String(m.source || ''); return /^adopted/.test(s) || m.adopted ? 'adopted' : /^nexus:/.test(s) ? 'nexus' : /^github:/.test(s) ? 'github' : 'manual'; };
  const SRC_LABEL = { nexus: 'Nexus', github: 'GitHub', adopted: 'Found in game folder', manual: 'Manual' };
  // conflicts that involve a mod (skips ones marked fine and intended overlaps)
  function modIssues(name) {
    const c = S.lib.compat;
    if (!c || !c.issues) return [];
    return c.issues.filter(i => !i.ignored && i.risk !== 'ok' && (i.mods || []).includes(name));
  }
  // the only conflicts shown outside the Compatibility page: ones that can crash the game or stop mods from loading
  // (a missing requirement, an outdated plugin, a .dll or .asi two mods share)
  const crashy = i => !i.ignored && i.risk === 'high' && ['requirement', 'outdated', 'files'].includes(i.kind);
  const crashIssues = name => modIssues(name).filter(crashy);
  // how the mod did on the last launch: 'error' or 'warn' when a problem was logged that was not hidden on the Reports page
  function launchBad(name) {
    const l = S.launch.data, x = l && (l.mods || []).find(y => y.name === name);
    if (!x || !['error', 'warn'].includes(x.status)) return '';
    const hid = hiddenIssues();
    return (x.notes || []).some(n => (n.level === 'error' || n.level === 'warn') && !hid.has(issueKey(name, n.text))) ? x.status : '';
  }
  const crashSuspect = name => ((S.launch.data && S.launch.data.crashes) || []).some(c => (c.suspects || []).some(x => x.strong && x.mod === name));
  // worth opening: can crash the game, failed on the last launch, named in a crash report, or installed only in part
  const libProblem = m => !!(m.broken || crashIssues(m.name).length || launchBad(m.name) || crashSuspect(m.name));
  const LGROUPS = [['', 'No groups'], ['state', 'Group by status'], ['type', 'Group by type'], ['modder', 'Group by modder'], ['cat', 'Group by Nexus category'], ['src', 'Group by source'], ['added', 'Group by date added']];
  const LG_LAST = new Set(['Frameworks', 'Not from Nexus', 'Not looked up yet', 'Other files', 'Unknown']);
  function libGroups(items, g) {
    const KL = Object.fromEntries(KIND_FILTER), TORDER = ['native', 'redscript', 'cet', 'tweak', 'xl', 'archive', 'input', 'config'];
    const other = m => m.fw ? 'Frameworks' : srcOf(m) !== 'nexus' ? 'Not from Nexus' : 'Not looked up yet';
    const age = m => { const d = toDate(m.on ? m.installed : m.disabledAt); return d ? (Date.now() - d) / 864e5 : -1; };
    const key = {
      state: m => libProblem(m) ? 'Needs attention' : hasUpdate(m) ? 'Update available' : !m.on ? 'Off' : isNewSinceLaunch(m) ? 'New, not tested yet' : m.fw ? 'Frameworks' : 'Working',
      type: m => { const k = m.kinds || [], t = TORDER.find(x => k.includes(x)) || (k.includes('loader') ? 'native' : k.includes('plugindata') ? 'config' : ''); return t ? KL[t] : 'Other files'; },
      modder: m => { const x = metaOf(m); return (x && (x.n || x.a)) || other(m); },
      cat: m => { const x = metaOf(m); return (x && x.c) || other(m); },
      src: m => SRC_LABEL[srcOf(m)],
      added: m => { const a = age(m); return a < 0 ? 'Unknown' : a < 7 ? 'Last 7 days' : a < 30 ? 'Last 30 days' : a < 92 ? 'Last 3 months' : 'Older'; },
    }[g] || (() => '');
    const fixed = { state: ['Needs attention', 'Update available', 'New, not tested yet', 'Working', 'Frameworks', 'Off'], added: ['Last 7 days', 'Last 30 days', 'Last 3 months', 'Older', 'Unknown'] }[g];
    const by = new Map();
    items.forEach(m => { const k = key(m); if (!by.has(k)) by.set(k, []); by.get(k).push(m); });
    return [...by.entries()].sort((a, b) => fixed ? fixed.indexOf(a[0]) - fixed.indexOf(b[0]) : (LG_LAST.has(a[0]) - LG_LAST.has(b[0])) || b[1].length - a[1].length || a[0].localeCompare(b[0]));
  }
  const allCrashIssues = () => ((S.lib.compat && S.lib.compat.issues) || []).filter(crashy);
  function libFiltered() {
    const L = S.lib, q = L.q.trim().toLowerCase();
    let items = libItems();
    if (L.filter === 'mods') items = items.filter(m => !m.fw);
    else if (L.filter === 'fw') items = items.filter(m => m.fw);
    else if (L.filter === 'off') items = items.filter(m => !m.on);
    else if (L.filter === 'upd') items = items.filter(hasUpdate);
    else if (L.filter === 'new') items = items.filter(isNewSinceLaunch);
    else if (L.filter === 'prob') items = items.filter(libProblem);
    else if (L.filter === 'unused') { const u = new Set((unusedLib() || []).map(x => x.name)); items = items.filter(m => u.has(m.name)); }
    if (L.kind) items = items.filter(m => { const k = m.kinds || []; return k.includes(L.kind) || (L.kind === 'native' && k.includes('loader')) || (L.kind === 'config' && k.includes('plugindata')); });
    if (L.src) items = items.filter(m => srcOf(m) === L.src);
    if (q) items = items.filter(m => { const x = metaOf(m); return (m.name + ' ' + (x ? x.n + ' ' + x.a : '')).toLowerCase().includes(q); });
    const t = m => (toDate(m.on ? m.installed : m.disabledAt) || new Date(0)).getTime();
    const TORDER = ['native', 'redscript', 'cet', 'tweak', 'xl', 'archive', 'input', 'config'];
    const typeKey = m => { const k = m.kinds || []; const i = TORDER.findIndex(x => k.includes(x)); return i < 0 ? 99 : i; };
    const byName = (a, b) => a.name.localeCompare(b.name);
    const cmp = { name: byName, '-name': (a, b) => b.name.localeCompare(a.name), new: (a, b) => t(b) - t(a) || byName(a, b), old: (a, b) => t(a) - t(b) || byName(a, b), size: (a, b) => (b.size || 0) - (a.size || 0) || byName(a, b), files: (a, b) => (b.fileCount || 0) - (a.fileCount || 0) || byName(a, b), type: (a, b) => typeKey(a) - typeKey(b) || byName(a, b) }[L.sort] || byName;
    return items.sort(cmp);
  }
  function pageLibrary(el) {
    el.innerHTML = `
      <header class="page-head"><div class="ph-top">
        <div><h1>Library</h1><p class="sub">Everything cpmods manages in your game folder. Click a mod for its files; switches turn mods off without deleting them.</p></div>
        <div class="ph-actions">
          <button class="btn" data-act="lib-updates"${S.lib.checking ? ' disabled' : ''}>${S.lib.checking ? '<span class="spin"></span>Checking' : ic('refresh') + 'Check for updates'}</button>
          <button class="btn" data-act="tool" data-tool="profiles" title="Named sets of mods to switch between">${ic('collections')}${S.st.profile ? `Profile: ${h(S.st.profile)}` : 'Profiles'}</button>
          <button class="btn" data-act="tool" data-tool="backups" title="Restore points, save copies and mod settings">${ic('history')}Backups</button>
          <button class="icon-btn" data-act="lib-more" title="More tools" aria-label="More tools">${ic('more')}</button>
        </div></div></header>
      <div class="page-body" id="lib-body"></div>`;
    renderLibBody();
    ensureCompat(false);
    autoCheckUpdates();
    if (!S.launch.data && !S.launch.loading) loadLaunch(false);
  }
  function renderLibBody() {
    const body = $('#lib-body');
    if (!body) return;
    // the header button names the profile in use (the header itself is not redrawn by state changes)
    const pb = $('#page [data-tool="profiles"]');
    if (pb) setHtml(pb, ic('collections') + (S.st.profile ? `Profile: ${h(S.st.profile)}` : 'Profiles'));
    const all = libItems(), L = S.lib;
    const un = unusedLib();
    const n = { all: all.length, mods: all.filter(m => !m.fw).length, fw: all.filter(m => m.fw).length, off: all.filter(m => !m.on).length, upd: all.filter(hasUpdate).length, nw: all.filter(isNewSinceLaunch).length, prob: all.filter(libProblem).length, un: un ? un.length : '?' };
    const segs = [['all', 'All', n.all], ['mods', 'Mods', n.mods], ['fw', 'Frameworks', n.fw], ['off', 'Disabled', n.off], ['upd', 'Updates', L.updates ? n.upd : '?'], ['new', 'New', n.nw], ['prob', 'Problems', n.prob], ['unused', 'Unused', n.un]];
    if (!un) fetchMeta(all.filter(y => y.modId && srcOf(y) === 'nexus').map(y => +y.modId)).then(() => { if (S.page === 'library' && unusedLib() && !typing()) renderLibBody(); });
    body.innerHTML = `
      <div class="statusline" id="lib-sum"></div>
      <div class="lib-tools">
        <div class="toolbar"><div class="seg" role="group" aria-label="Show">${segs.map(([v, l, c]) => `<button data-act="lib-filter" data-v="${v}" class="${L.filter === v ? 'on' : c === 0 ? 'zero' : ''}" title="${{ new: 'Installed after your last launch: not tested in game yet', prob: 'Can crash the game, had a problem on the last launch, or named in a crash report', unused: 'Modder resources (libraries) that none of your Nexus mods needs any more' + (all.some(y => !y.fw && srcOf(y) !== 'nexus') ? '. Mods not from Nexus do not say what they need: check those before removing one' : '') }[v] || l}">${l} <span class="n">${c}</span></button>`).join('')}</div>
          <span class="spacer"></span><div class="seg icons" role="group" aria-label="View">${[['list', 'List'], ['map', 'Folder map: where each mod sits in the game folder']].map(([v, tip]) => `<button data-act="lib-view" data-v="${v}" class="${L.view === v ? 'on' : ''}" title="${tip}">${ic(v)}<span>${v === 'list' ? 'List' : 'Map'}</span></button>`).join('')}</div></div>
        <div class="toolbar">
          <div class="searchbar sm">${ic('search')}<input type="search" id="lib-q" placeholder="Filter by name or modder   ( / )" value="${h(L.q)}" aria-label="Filter by name or modder"></div>
          <select id="lib-kind" aria-label="Type of mod">${opt(KIND_FILTER, L.kind)}</select>
          <select id="lib-src" aria-label="Source">${opt([['', 'Any source'], ['nexus', 'Nexus'], ['github', 'GitHub (frameworks)'], ['adopted', 'Found in game folder'], ['manual', 'Manual']], L.src)}</select>
          ${L.view === 'map' ? '' : `<select id="lib-sort" aria-label="Sort">${opt(LSORTS, L.sort)}</select><select id="lib-group" aria-label="Group">${opt(LGROUPS, L.group || '')}</select>`}
          <span class="dim small" id="lib-count"></span>
        </div>
      </div>
      <div id="lib-list"></div>`;
    renderLibSum();
    renderLibList();
  }
  // one compact line instead of tiles: the filter counts already show new/disabled; conflicts only when they can crash the game
  function renderLibSum() {
    const box = $('#lib-sum');
    if (!box) return;
    const all = libItems(), L = S.lib;
    const n = { mods: all.filter(m => !m.fw).length, fw: all.filter(m => m.fw).length, upd: all.filter(hasUpdate).length };
    const cr = allCrashIssues().length;
    const size = all.filter(m => m.on).reduce((s, m) => s + (+m.size || 0), 0);
    box.innerHTML = `<span class="st-item"><b>${n.mods}</b>&nbsp;mods and ${n.fw} frameworks &middot; ${fmtSize(size)} on disk</span>
      <button class="st-item link${n.upd ? ' warn' : ''}" data-act="${L.updates ? 'lib-filter' : 'lib-updates'}" data-v="upd">${L.checking && !L.updates ? '<span class="spin"></span>Checking for updates' : ic('refresh') + (L.updates ? (n.upd ? `${plural(n.upd, 'update')} available` : 'Everything up to date') : 'Updates not checked')}</button>
      ${cr ? `<button class="st-item link bad" data-act="go" data-page="compat" title="See them on the Compatibility page">${ic('alert')}${plural(cr, 'problem')} that can crash the game</button>` : ''}`;
  }
  function renderLibList() {
    const box = $('#lib-list');
    if (!box) return;
    const L = S.lib, items = libFiltered(), cnt = $('#lib-count');
    if (cnt) cnt.textContent = `${items.length} shown`;
    if (L.view === 'map') return renderLibMap(box, items);
    if (!items.length) {
      const empty = !S.st.mods.length && !S.st.disabled.length;
      box.innerHTML = `<div class="card"><div class="empty">${empty ? `<h3>No mods yet</h3>Find mods in Discover, or let cpmods take over mods you installed before.<br><button class="btn primary" data-act="go" data-page="discover">Browse mods</button> <button class="btn" data-act="tool" data-tool="discover">Find existing mods</button>` : L.filter === 'upd' && !L.updates ? (L.checking ? '<h3><span class="spin"></span> Checking for updates</h3>This runs in the background; keep using the app.' : `<h3>Updates not checked yet</h3><button class="btn primary" data-act="lib-updates">Check for updates</button>`) : '<h3>Nothing here</h3>No mods match these filters.'}</div></div>`;
      return;
    }
    // Updates view: tick the ones to update, then one button for all of them
    const bat = L.filter === 'upd' ? batchable() : [], sel = bat.filter(m => L.updSel[m.name] !== false);
    const bar = bat.length ? `<div class="action-card tint-info" style="margin-bottom:12px"><div class="action-row"><label class="check-row" style="flex:none" title="Select all"><input type="checkbox" class="check" id="upd-all"${sel.length === bat.length ? ' checked' : ''} aria-label="Select all updates"></label>
      <div class="action-file"><b>${sel.length} of ${plural(bat.length, 'update')} selected</b><span>A restore point is made first.${bat.some(m => !fwOf(m)) ? ' Each Nexus file needs one "Slow download" click; the next page opens by itself.' : ''}</span></div>
      <button class="btn primary" data-act="upd-batch"${sel.length ? '' : ' disabled'}>${ic('refresh')}${sel.length === bat.length ? 'Update all' : `Update ${sel.length} selected`}</button></div></div>` : '';
    const g = L.group || '';
    // grouping by modder or category needs who made each mod: looked up once, right away
    if ((g === 'modder' || g === 'cat') && !L.metaTried) {
      const need = [...new Set(items.filter(m => srcOf(m) === 'nexus' && m.modId && !META[+m.modId]).map(m => +m.modId))];
      if (need.length) { L.metaTried = true; fetchMeta(need).then(() => { if (S.page === 'library') renderLibList(); }); }
    }
    const head = (k, list) => { const x = g === 'modder' && metaOf(list[0]); return `<div class="lg-head">${h(k)}<span class="n">${list.length}</span>${x && x.u && (x.n === k || x.a === k) ? `<span class="spacer"></span><button class="link-btn small" data-act="open-author" data-id="${+x.u}">All their mods</button>` : ''}</div>`; };
    box.innerHTML = bar + (g ? `<div class="card">${libGroups(items, g).map(([k, list]) => `<div class="list-group">${head(k, list)}<div class="list">${list.map(libRow).join('')}</div></div>`).join('')}</div>`
      : `<div class="card"><div class="list">${items.map(libRow).join('')}</div></div>`);
  }
  function libRow(m) {
    const src = srcOf(m), nx = String(m.source || '').match(/nexus:(\d+)/);
    const up = upOf(m), fwu = fwOf(m), queued = up && inQueue(up.fileId);
    const cr = crashIssues(m.name), isNew = isNewSinceLaunch(m), lb = launchBad(m.name), x = metaOf(m), kept = skippedOf(m);
    const pills = [m.fw ? '<span class="pill">Framework</span>' : '', src === 'adopted' ? '<span class="pill muted" title="Installed before cpmods; removing sends its files to the Recycle Bin">Existing files</span>' : '',
      isNew ? '<span class="pill info" title="Installed after your last launch: not tested in game yet">New</span>' : '',
      cr.length ? `<span class="pill bad" title="${h(cr.map(i => i.title).join('\n'))}&#10;Details on the Compatibility page.">May crash</span>` : '',
      lb ? `<span class="pill ${lb === 'error' ? 'bad' : 'warn'}" title="Details on the Reports page">${lb === 'error' ? 'Problem' : 'Check'} on last launch</span>` : '', crashSuspect(m.name) ? '<span class="pill bad" title="Named as a suspect in a recent crash report (Reports, Crashes)">Crash suspect</span>' : '',
      up ? (queued ? `<span class="pill info" title="Waiting in the download queue">v${h(up.version)} queued</span>` : `<span class="pill up">v${h(up.version)} available</span>`) : '', fwu ? `<span class="pill up">${h(fwu.latest)} available</span>` : '', m.broken ? '<span class="pill bad">Incomplete install</span>' : '',
      kept ? `<span class="pill muted" title="You chose to keep this version: ${h(kept)} is skipped. A newer one shows again.">Kept, ${h(kept)} skipped</span>` : ''].join('');
    const updView = S.lib.filter === 'upd' && up && !queued, chg = updView && arr(up.changes).length ? changesHtml(up.changes, chgOpen(m.name) ? 0 : 4, m.name) : '';
    const sub = [(m.kinds || []).length ? `<span class="kchips">${kindChips(m.kinds)}</span>` : '', x && x.u ? `${SRC_LABEL[src]}, by <button class="link-btn au-link" data-act="open-author" data-id="${+x.u}" title="All mods by ${h(x.n)}">${h(x.a || x.n)}</button>` : SRC_LABEL[src], m.on ? (m.installed ? 'added ' + fmtDate(m.installed) : '') : 'off since ' + fmtDate(m.disabledAt),
      m.fileCount != null ? plural(m.fileCount, 'file') + (m.size ? ' &middot; ' + fmtSize(m.size) : '') : '', updView && !chg && up.changes ? 'no changelog from the author' : ''].filter(Boolean).map(x => `<span>${x}</span>`).join('');
    const sw = m.fw ? '<span class="switch" title="Frameworks stay on; other mods need them"><input type="checkbox" checked disabled><span></span></span>'
      : `<label class="switch${m.busy ? ' busy' : ''}" title="${m.busy ? (m.on ? 'Turning on...' : 'Turning off...') : m.on ? 'On: click to disable (files are set aside, not deleted)' : 'Off: click to enable'}"><input type="checkbox" data-toggle="${h(m.name)}"${m.on ? ' checked' : ''}${m.busy ? ' disabled' : ''} aria-label="${m.on ? 'Disable' : 'Enable'} ${h(m.name)}"><span></span></label>`;
    const pick = S.lib.filter === 'upd' && ((up && !queued) || fwu) ? `<label class="check-row" style="flex:none" title="Include in the batch update"><input type="checkbox" class="check" data-usel="${h(m.name)}"${S.lib.updSel[m.name] === false ? '' : ' checked'} aria-label="Update ${h(m.name)}"></label>` : '';
    const acts = (up && nx && !queued ? `<button class="btn sm primary" data-act="get" data-mod="${nx[1]}" data-file="${+up.fileId}" data-name="${h(m.name)}" title="Opens the new file on Nexus; click Slow download there">Update</button>` : '')
      + (fwu ? '<button class="btn sm primary" data-act="fw-sync">Update</button>' : '')
      + `<button class="icon-btn" data-act="row-menu" data-name="${h(m.name)}" title="More actions" aria-label="More actions for ${h(m.name)}">${ic('more')}</button>`;
    const sel = m.modId ? 'mod:' + (+m.modId) : 'files:' + m.name;
    return `<div class="li lib-row click${m.on ? '' : ' off'}${chg ? ' has-chg' : ''}${libProblem(m) ? ' tint-warn' : ''}${selKey() === sel ? ' selected' : ''}" data-act="lib-open" data-name="${h(m.name)}" data-sel="${h(sel)}" tabindex="0" title="Show details and files">${pick}${sw}<div class="li-main"><div class="li-title"><span class="t">${h(m.name)}</span>${m.version ? `<span class="ver${up || fwu ? ' old' : ''}">${h(m.version)}</span>` : ''}${pills}</div><div class="li-sub">${sub}</div>${chg}</div><div class="li-acts">${acts}</div></div>`;
  }
  async function ensureCompat(force) {
    if (S.lib.compatStale) force = true;
    if (S.lib.compatLoading || (S.lib.compat && !S.lib.compat.error && !force)) return;
    S.lib.compatLoading = true; S.lib.compatStale = false;
    if (S.page === 'compat') renderPage();
    // first check after a start: the last result shows while the new one runs (a few seconds with many mods)
    if (!S.lib.compat && !S.lib.lastTried) {
      S.lib.lastTried = true;
      try { const l = await api('/api/compat?last=1'); if (l && Array.isArray(l.issues) && !S.lib.compat) { S.lib.compat = Object.assign(l, { stale: true }); compatDrawn(); } } catch (e) { /* none yet */ }
    }
    try { S.lib.compat = await api('/api/compat'); } catch (e) { S.lib.compat = { error: e.message }; }
    S.lib.compatLoading = false;
    compatDrawn();
  }
  function compatDrawn() {
    if (S.page === 'library') { renderLibSum(); if (!typing()) renderLibBody(); else renderLibList(); }
    if (S.page === 'compat') renderPage();
    renderNav();
    if (S.pane && (S.pane.kind === 'mod' || S.pane.kind === 'files')) renderPane();
    if (S.page === 'game') renderPatchCard();
  }
  async function ensureLibFiles() {
    if (S.lib.filesLoading || (S.lib.files && S.lib.filesSig === S.sig)) return;
    S.lib.filesLoading = true;
    try { S.lib.files = (await api('/api/libfiles')).mods || []; S.lib.filesSig = S.sig; S.lib.filesErr = null; } catch (e) { S.lib.filesErr = e.message; }
    S.lib.filesLoading = false;
    if (S.page === 'library' && S.lib.view === 'map') renderLibList();
  }
  function locHead(L, right) {
    return `<div class="loc-head"><span class="loc-ic ${L.c}">${ic(L.i)}</span><div class="loc-txt"><b>${h(L.t)}</b><span class="mono-path">${h(L.p ? L.p + '\\' : 'other places')}</span></div>${right ? `<span class="loc-by">${right}</span>` : ''}</div>`;
  }
  // folder map: one box per mod folder with the mods that put files there
  function renderLibMap(box, items) {
    if (!S.lib.files || S.lib.filesSig !== S.sig) {
      ensureLibFiles();
      if (!S.lib.files) { box.innerHTML = S.lib.filesErr ? `<div class="err">${h(S.lib.filesErr)}</div>` : '<div class="card"><div class="card-body"><span class="spin"></span> Reading where your mods are installed</div></div>'; return; }
    }
    const want = new Set(items.filter(m => m.on).map(m => m.name)), byLoc = new Map();
    for (const m of S.lib.files) {
      if (!want.has(m.name)) continue;
      for (const f of m.files || []) {
        const L = locOf(f);
        if (!byLoc.has(L.k)) byLoc.set(L.k, new Map());
        const mm = byLoc.get(L.k);
        mm.set(m.name, (mm.get(m.name) || 0) + 1);
      }
    }
    const offN = items.filter(m => !m.on).length, explain = prefs.explain === true, open = S.lib.mapOpen;
    const keys = LOCS.filter(L => byLoc.has(L.k)).map(L => L.k), allOpen = keys.length && keys.every(k => open.has(k));
    const nodes = LOCS.filter(L => byLoc.has(L.k)).map(L => {
      const mods = [...byLoc.get(L.k).entries()].sort((a, b) => a[0].localeCompare(b[0])), files = mods.reduce((s, x) => s + x[1], 0), on = open.has(L.k);
      return `<div class="loc map-loc${on ? ' open' : ''}"><button class="loc-row" data-act="map-loc" data-k="${L.k}" aria-expanded="${on}" title="${on ? 'Hide' : 'Show'} the mods in this folder"><span class="loc-ic ${L.c}">${ic(L.i)}</span><span class="loc-txt"><b>${h(L.t)}</b><span><span class="mono-path">${h(L.p ? L.p + '\\' : 'other places')}</span>${L.by ? ` &middot; ${h(L.by)}` : ''}</span></span><span class="loc-n"><b>${mods.length}</b> ${mods.length === 1 ? 'mod' : 'mods'}<em>${plural(files, 'file')}</em></span><span class="chev">${ic(on ? 'down' : 'fwd')}</span></button>
        ${on ? `<div class="loc-open">${explain ? `<p class="loc-d">${h(L.d)}</p>` : ''}<div class="mchips">${mods.map(([n, c]) => `<button class="mchip" data-act="lib-open" data-name="${h(n)}" title="${h(n)}: ${plural(c, 'file')} here">${h(n)}<span>${c}</span></button>`).join('')}</div></div>` : ''}</div>`;
    }).join('');
    box.innerHTML = `<div class="schema map"><div class="schema-root">${ic('folder')}<b>Cyberpunk 2077</b><span class="mono-path">${h(S.st.paths.game)}</span><span class="spacer"></span>${keys.length ? `<button class="link-btn small" data-act="map-all">${allOpen ? 'Collapse all' : 'Expand all'}</button>` : ''}<button class="link-btn small" data-act="toggle-explain">${explain ? 'Hide explanations' : 'Explain folders'}</button></div>
      <div class="schema-branches">${nodes || '<div class="empty">No enabled mods match these filters.</div>'}</div></div>
      <p class="dim small map-foot">Each row is a folder that the game or a framework reads when it starts. Open one to see which mods put files there; click a mod for its exact files.${offN ? ` ${plural(offN, 'disabled mod')} not shown.` : ''}</p>`;
  }

  // quiet: the background check the Library starts by itself (no toast, the view and filter stay as they are)
  async function checkUpdates(quiet) {
    if (S.lib.checking) return;
    S.lib.checking = true;
    if (quiet) { if (S.page === 'library') { renderLibSum(); libUpdBtn(); } }
    else if (S.page === 'library' && !typing()) pageLibrary($('#page'));
    else if (S.page === 'reports') renderReportsBody();
    try {
      const nexus = stMods().filter(m => /^nexus:/.test(m.source || '') && m.modId);
      const ids = [...new Set(nexus.map(m => +m.modId))], files = {};
      for (let i = 0; i < ids.length; i += 20) {
        const chunk = ids.slice(i, i + 20);
        const d = await gql('{ ' + chunk.map(id => `m${id}: modFiles(modId: ${id}, gameId: 3333) { fileId name version category date }`).join(' ') + ' }');
        chunk.forEach(id => { files[id] = d['m' + id] || []; });
      }
      const ups = {}, found = [];
      for (const m of nexus) {
        const list = files[+m.modId] || [], cur = list.find(f => +f.fileId === +m.fileId);
        const live = list.filter(f => LIVE.includes(f.category) && +f.fileId !== +m.fileId && (!cur || f.date > cur.date));
        const curName = norm((cur && cur.name) || m.fileName || '');
        let best = live.filter(f => curName && norm(f.name) === curName).sort((a, b) => b.date - a.date)[0];
        if (!best && cur && !LIVE.includes(cur.category)) { const mains = live.filter(f => f.category === 'MAIN'); if (mains.length === 1) best = mains[0]; }
        if (best) { ups[m.name] = Object.assign({}, best, { changes: null }); found.push([m, list, cur, best]); }
      }
      // changelogs only for the mods with an update: for every file of every mod they are most of the data
      const need = [...new Set(found.map(([m]) => +m.modId))];
      for (let i = 0; i < need.length; i += 20) {
        const chunk = need.slice(i, i + 20);
        try {
          const d = await gql('{ ' + chunk.map(id => `m${id}: modFiles(modId: ${id}, gameId: 3333) { fileId changelogText }`).join(' ') + ' }');
          chunk.forEach(id => { const cl = new Map(arr(d['m' + id]).map(f => [+f.fileId, f.changelogText])); files[id].forEach(f => { f.changelogText = cl.get(+f.fileId); }); });
          found.filter(([m]) => chunk.includes(+m.modId)).forEach(([m, list, cur, best]) => { ups[m.name].changes = changesBetween(list, cur, best); });
        } catch (e) { }
      }
      S.lib.updates = ups; S.lib.updSel = {};
      try { S.lib.fw = (await api('/api/fwupdates')).items || []; } catch (e) { S.lib.fw = []; }
      // who made each mod (Library groups, Discover modders); only mods not looked up before
      await fetchMeta([...new Set(ids.concat(stDis().filter(m => m.modId).map(m => +m.modId)))]);
      S.lib.updatesAt = Date.now();
      // what the Updates filter will list: versions kept with "Keep this version" do not count
      const n = libItems().filter(hasUpdate).length;
      if (!quiet) {
        toast(n ? `${plural(n, 'update')} available` : 'Everything is up to date', n ? 'Update them all with one button, or untick the ones to skip.' : '', n ? 'warn' : 'ok', 5000);
        if (n) S.lib.filter = 'upd';
      }
    } catch (e) { if (!quiet) toast('Update check failed', e.message, 'bad'); }
    S.lib.checking = false;
    if (quiet) { if (S.page === 'library') { libUpdBtn(); if (!typing()) renderLibBody(); else { renderLibSum(); renderLibList(); } } }
    else if (S.page === 'library') pageLibrary($('#page'));
    else if (S.page === 'reports') renderReportsBody();
  }
  // what changed from the installed file to the update: the authors' changelog of each version in between (many mods have none).
  // Only files of the same name count, so an optional file's own version numbers do not mix in
  function changesBetween(files, cur, to) {
    const same = f => +f.fileId === +to.fileId || [to, cur].some(x => x && norm(x.name) === norm(f.name)), seen = new Set(), out = [];
    files.filter(f => same(f) && f.date <= to.date && (cur ? f.date > cur.date : +f.fileId === +to.fileId)).sort((a, b) => b.date - a.date).forEach(f => {
      const v = String(f.version || '').trim(), lines = arr(f.changelogText).flatMap(x => String(x).split(/<br\s*\/?>|\r?\n/i)).map(x => decode(x.replace(/<[^>]+>/g, '')).trim()).filter(Boolean);
      if (!lines.length || seen.has(v)) return;
      seen.add(v); out.push({ v, date: f.date, lines });
    });
    return out;
  }
  // newest version first; with headings ("Fixes") when the author lists items with dashes; a lone link is the release notes
  function changesHtml(list, max, key) {
    const BUL = /^[-*•]\s*/;
    const item = (l, heads) => /^https?:\/\/\S+$/.test(l) ? `<li><a href="${h(l)}">Release notes</a></li>` : heads && !BUL.test(l) ? `<li class="h">${h(l)}</li>` : `<li>${h(l.replace(BUL, ''))}</li>`;
    let left = max || Infinity, cut = false;
    const blocks = list.map(c => {
      if (left <= 0) { cut = true; return ''; }
      const heads = c.lines.some(l => BUL.test(l)), lines = c.lines.slice(0, left);
      cut = cut || lines.length < c.lines.length; left -= lines.length;
      return `<div class="chg-v"><b>${c.v ? h(/^v/i.test(c.v) ? c.v : 'v' + c.v) : 'This update'}</b><span>${h(fmtDate(c.date))}</span></div><ul>${lines.map(l => item(l, heads)).join('')}</ul>`;
    }).join('');
    return `<div class="chg"><div class="chg-head">What's new</div>${blocks}${cut ? `<button class="link-btn small chg-more" data-act="chg-more" data-k="${h(key)}">Show all changes</button>` : ''}</div>`;
  }
  const chgOpen = k => !!(S.chgAll && S.chgAll.has(k));
  // the Library checks by itself in the background: at most every 30 minutes, never while the game runs
  function autoCheckUpdates() {
    const g = S.st && S.st.game;
    if (S.lib.checking || (g && g.running) || Date.now() - (S.lib.updatesAt || 0) < 30 * 60e3) return;
    checkUpdates(true);
  }
  // the header is not redrawn by a background check: its button follows the check
  function libUpdBtn() {
    const b = $('#page [data-act="lib-updates"]');
    if (!b) return;
    b.disabled = !!S.lib.checking;
    setHtml(b, S.lib.checking ? '<span class="spin"></span>Checking' : ic('refresh') + 'Check for updates');
  }

  // the ticked updates: a restore point, then frameworks from GitHub and Nexus files through the queue,
  // queued under the mod's own name so each one replaces the installed version
  async function updateSelected() {
    const pick = batchable().filter(m => S.lib.updSel[m.name] !== false);
    if (!pick.length) return;
    const fws = pick.filter(fwOf), mods = pick.filter(m => !fwOf(m));
    const body = planGrp(`From Nexus (${mods.length})`, mods.map(m => `${m.name}: ${m.version || '?'} to ${upOf(m).version}`))
      + planGrp(`Frameworks from GitHub (${fws.length})`, fws.map(m => `${m.name}: ${m.version || '?'} to ${fwOf(m).latest}`))
      + `<p class="dim small">cpmods makes a restore point first and keeps the old downloads, so you can go back.${mods.length ? ' Each Nexus file needs one "Slow download" click; the next page opens by itself, and each update installs when it arrives.' : ''}</p>`;
    if (!await ask({ title: `Update ${plural(pick.length, 'mod')}?`, body, ok: 'Update' })) return;
    try { await api('/api/backups', { op: 'point', label: `Before updating ${plural(pick.length, 'mod')}` }); }
    catch (e) { toast('Nothing was updated', `The restore point failed: ${e.message}`, 'bad', 10000); return; }
    if (fws.length) await action({ op: 'frameworks', names: fws.map(m => m.name) }, 'Updating frameworks');
    if (mods.length) await queueAdd(mods.map(m => ({ modId: +m.modId, fileId: +upOf(m).fileId, name: m.name, why: `Update to ${upOf(m).version}` })), true);
    if (S.page === 'library') renderLibBody();
  }

  // ---------- downloads ----------
  function pageDownloads(el) {
    const open = S.st.queue.filter(q => !q.done).length;
    el.innerHTML = `
      <header class="page-head"><div class="ph-top">
        <div><h1>Downloads</h1><p class="sub">What is downloading, what is queued, and the archives cpmods keeps so mods can be turned back on. Click a row to open the mod.</p></div>
        <div class="ph-actions"><button class="btn" data-act="tool" data-tool="packs" title="Get a friend's mods from a code, or share yours">${ic('collections')}Modpacks</button>
          <button class="btn primary" data-act="queue-next"${open ? '' : ' disabled'} title="Opens the next queued file on Nexus; click Slow download there">${ic('ext')}Open next download page${open ? ` (${open})` : ''}</button></div>
      </div>
      <div class="toolbar"><div class="searchbar sm" style="flex:1;max-width:460px">${ic('search')}<input type="search" id="dl-q" placeholder="Filter this page by name   ( / )" value="${h(S.dl.q)}" aria-label="Filter downloads"></div><span class="spacer"></span><button class="btn sm ghost" data-act="sys" data-op="downloads">${ic('folder')}Open downloads folder</button></div></header>
      <div class="page-body" id="dl-body"></div>`;
    renderDlBody();
  }
  const dlMatch = (...vals) => { const q = S.dl.q.trim().toLowerCase(); return !q || vals.some(v => String(v || '').toLowerCase().includes(q)); };
  function dlArchives() {
    const D = S.dl;
    let arch = S.st.downloads.filter(d => dlMatch(d.name, d.file));
    if (D.arch === 'installed') arch = arch.filter(d => d.status === 'installed');
    else if (D.arch === 'disabled') arch = arch.filter(d => d.status === 'disabled');
    else if (D.arch === 'unused') arch = arch.filter(d => d.status === 'unused');
    else if (D.arch === 'problem') arch = arch.filter(d => d.status === 'failed' || d.status === 'pending');
    const t = d => (toDate(d.date) || new Date(0)).getTime(), nm = d => String(d.name || d.file);
    const cmp = { new: (a, b) => t(b) - t(a), old: (a, b) => t(a) - t(b), size: (a, b) => (b.size || 0) - (a.size || 0), small: (a, b) => (a.size || 0) - (b.size || 0), name: (a, b) => nm(a).localeCompare(nm(b)) }[D.sort] || ((a, b) => t(b) - t(a));
    return arch.sort(cmp);
  }
  // kept archives in groups: by status (what can be deleted) or by month, with the space each group takes
  const DL_ST = { installed: 'Installed', disabled: 'Disabled', unused: 'Not installed', failed: 'Problems', pending: 'Problems' }, DL_ORDER = ['Installed', 'Disabled', 'Not installed', 'Problems', 'Other'];
  function dlListHtml(arch) {
    const g = S.dl.group || '';
    if (!g) return `<div class="list">${arch.map(dlRow).join('')}</div>`;
    const key = g === 'status' ? d => DL_ST[d.status] || 'Other' : d => { const t = toDate(d.date); return t ? t.toLocaleDateString('en-GB', { year: 'numeric', month: 'long' }) : 'Unknown'; };
    const by = new Map();
    arch.forEach(d => { const k = key(d); if (!by.has(k)) by.set(k, []); by.get(k).push(d); });
    const ents = [...by.entries()];
    if (g === 'status') ents.sort((a, b) => DL_ORDER.indexOf(a[0]) - DL_ORDER.indexOf(b[0]));
    return ents.map(([k, l]) => `<div class="list-group"><div class="lg-head">${h(k)}<span class="n">${l.length}</span><span class="lg-size">${fmtSize(l.reduce((t, d) => t + (+d.size || 0), 0))}</span></div><div class="list">${l.map(dlRow).join('')}</div></div>`).join('');
  }
  function renderDlBody() {
    const body = $('#dl-body');
    if (!body) return;
    const st = S.st, D = S.dl, q = st.queue;
    const open = q.filter(x => !x.done && dlMatch(x.name)), doneAll = q.filter(x => x.done), done = doneAll.filter(x => dlMatch(x.name));
    const jobs = st.jobs.filter(j => dlMatch(j.title));
    const jc = { all: jobs.length, running: jobs.filter(j => j.status === 'running').length, done: jobs.filter(j => j.status === 'done').length, error: jobs.filter(j => j.status === 'error').length };
    const base = st.downloads.filter(d => dlMatch(d.name, d.file));
    const ac = { all: base.length, installed: base.filter(d => d.status === 'installed').length, disabled: base.filter(d => d.status === 'disabled').length, unused: base.filter(d => d.status === 'unused').length, problem: base.filter(d => d.status === 'failed' || d.status === 'pending').length };
    const arch = dlArchives();
    const total = st.downloads.reduce((s, d) => s + (+d.size || 0), 0), unusedSize = st.downloads.filter(d => d.status === 'unused').reduce((s, d) => s + (+d.size || 0), 0);
    const failed = st.failed.filter(f => dlMatch(f.name, f.archive)), pending = st.pending.filter(p => dlMatch(p.name, p.archive) && (!arr(p.conflict).length || !askOn()));
    const picks = needChoice().filter(p => dlMatch(p.name, p.archive));
    const seg = (act, cur, list) => `<div class="seg">${list.filter(x => x[2] || x[0] === 'all' || x[0] === cur).map(([v, l, n]) => `<button data-act="${act}" data-v="${v}" class="${cur === v ? 'on' : ''}">${l} <span class="n">${n}</span></button>`).join('')}</div>`;
    // nothing running, queued or waiting: the kept files take the whole width under one status line
    const idle = !st.jobs.length && !q.some(x => !x.done) && !picks.length && !failed.length && !pending.length;
    if (idle) {
      body.innerHTML = `<div class="dl-idle">${ic('check')}<div class="dl-idle-t"><b>Nothing downloading</b><span>Press "Slow download" on a mod's Nexus page, or Get here in cpmods: the download shows here with its progress, then installs.</span></div>${doneAll.length ? `<button class="btn sm ghost" data-act="queue-clear">Clear ${plural(doneAll.length, 'finished queue item')}</button>` : ''}${unusedSize ? `<button class="btn sm" data-act="dl-clean" title="Choose which unused downloads to delete">${fmtSize(unusedSize)} not installed: free space...</button>` : ''}</div>
        <div class="card"><div class="card-head"><h3>Downloaded files <span class="pill">${st.downloads.length}</span></h3><span class="dim small">${fmtSize(total)} kept so mods can be turned back on, updated back or reinstalled</span></div>
          <div class="card-tools">${seg('dl-arch', D.arch, [['all', 'All', ac.all], ['installed', 'Installed', ac.installed], ['disabled', 'Disabled', ac.disabled], ['unused', 'Not installed', ac.unused], ['problem', 'Problems', ac.problem]])}<span class="spacer"></span><select id="dl-sort" aria-label="Sort">${opt(DSORTS, D.sort)}</select><select id="dl-group" aria-label="Group">${opt([['', 'No groups'], ['status', 'Group by status'], ['month', 'Group by month']], D.group || '')}</select></div>
          <div class="card-body flush">${arch.length ? dlListHtml(arch) : '<div class="empty">Nothing here.</div>'}</div></div>`;
      return;
    }
    body.innerHTML = `<div class="dl-cols">
      <div class="dl-main">
        <div class="card"><div class="card-head"><h3>Downloaded files <span class="pill">${st.downloads.length}</span></h3><span class="dim small">${fmtSize(total)} kept${unusedSize ? ` &middot; ${fmtSize(unusedSize)} not installed` : ''}</span></div>
          <div class="card-tools">${seg('dl-arch', D.arch, [['all', 'All', ac.all], ['installed', 'Installed', ac.installed], ['disabled', 'Disabled', ac.disabled], ['unused', 'Not installed', ac.unused], ['problem', 'Problems', ac.problem]])}<span class="spacer"></span><select id="dl-sort" aria-label="Sort">${opt(DSORTS, D.sort)}</select><select id="dl-group" aria-label="Group">${opt([['', 'No groups'], ['status', 'Group by status'], ['month', 'Group by month']], D.group || '')}</select></div>
          <div class="card-body flush">${arch.length ? dlListHtml(arch) : '<div class="empty">Nothing here.</div>'}</div></div>
      </div>
      <div class="dl-side">
        ${st.jobs.length ? `<div class="card"><div class="card-head"><h3>Activity</h3>${st.jobs.some(j => j.status !== 'running') ? '<button class="btn sm ghost" data-act="jobs-clear">Clear finished</button>' : ''}</div>
          ${jobs.length ? `<div class="card-tools">${seg('dl-jobs', D.jobs, [['all', 'All', jc.all], ['running', 'Running', jc.running], ['done', 'Finished', jc.done], ['error', 'Failed', jc.error]])}</div>` : ''}
          <div class="card-body flush" id="jobs">${jobsHtml()}</div></div>` : ''}
        ${picks.length ? `<div class="card"><div class="card-head"><h3>${ic('alert')} Needs your choice <span class="pill warn">${picks.length}</span></h3></div><div class="card-body flush"><div class="list">${picks.map(p => { const own = [...new Set(arr(p.conflict).flatMap(c => arr(c.owners)))]; return `<div class="li"><div class="li-main"><div class="li-title"><span class="t">${h(p.name)}</span></div><div class="li-sub"><span>${plural(arr(p.conflict).length, 'file')} already installed by ${h(own.join(', '))}</span></div></div><div class="li-acts"><button class="btn sm primary" data-act="conflict-open" data-archive="${h(p.archive)}">Choose</button></div></div>`; }).join('')}</div></div></div>` : ''}
        ${failed.length ? `<div class="card"><div class="card-head"><h3>${ic('alert')} Needs attention <span class="pill bad">${failed.length}</span></h3></div><div class="card-body flush"><div class="list">${failed.map(failRow).join('')}</div></div></div>` : ''}
        ${pending.length ? `<div class="card"><div class="card-head"><h3>Waiting to install <span class="pill info">${pending.length}</span></h3><button class="btn sm primary" data-act="fw-sync">Install now</button></div><div class="card-body flush"><div class="list">${pending.map(p => `<div class="li${p.modId ? ' click' : ''}"${p.modId ? ` data-act="open-mod" data-id="${+p.modId}" tabindex="0"` : ''}><div class="li-main"><div class="li-title"><span class="t">${h(p.name)}</span></div><div class="li-sub"><span>${h(p.archive)}</span></div></div><div class="li-acts"><button class="btn sm ghost" data-act="preview" data-file="${h(p.archive)}">See files</button></div></div>`).join('')}</div></div></div>` : ''}
        ${q.length ? `<div class="card"><div class="card-head"><h3>Queue <span class="pill">${q.filter(x => !x.done).length} left</span></h3>${doneAll.length ? '<button class="btn sm ghost" data-act="queue-clear">Clear finished</button>' : ''}</div>
          <div class="card-body flush">${open.length ? `<div class="list">${open.map(queueRow).join('')}</div>` : `<div class="empty" style="padding:22px 16px">${S.dl.q ? 'Nothing in the queue matches.' : 'Everything in the queue is downloaded.'}</div>`}
               ${done.length ? `<div style="border-top:1px solid var(--line);padding:8px 12px"><button class="btn sm ghost" data-act="dl-done">${S.dl.showDone ? 'Hide' : 'Show'} ${plural(done.length, 'finished item')}</button></div>${S.dl.showDone ? `<div class="list" style="border-top:1px solid var(--line)">${done.map(queueRow).join('')}</div>` : ''}` : ''}</div></div>` : ''}
      </div></div>`;
  }
  function jobsHtml() {
    const f = S.dl.jobs;
    let jobs = (S.st.jobs || []).filter(j => dlMatch(j.title));
    if (f && f !== 'all') jobs = jobs.filter(j => j.status === f);
    jobs = jobs.sort((a, b) => ((a.status === 'running' ? 0 : 1) - (b.status === 'running' ? 0 : 1)) || String(b.started).localeCompare(String(a.started)));
    if (!jobs.length) return `<div class="empty" style="padding:28px 16px">${(S.st.jobs || []).length ? 'Nothing matches this filter.' : 'Nothing running. Downloads appear here with progress when you click "Slow download" on Nexus.'}</div>`;
    return '<div class="list">' + jobs.slice(0, 40).map(j => {
      const pct = j.total ? Math.min(100, Math.round(100 * (j.done || 0) / j.total)) : null;
      const ph = j.status === 'running' ? (j.phase === 'downloading' && j.total ? `${fmtSize(j.done)} of ${fmtSize(j.total)} (${pct}%)` : (j.phase || 'working')) : j.status === 'done' ? 'Finished' : 'Failed';
      const lead = j.status === 'running' ? '<span class="spin"></span>' : j.status === 'done' ? `<span style="color:var(--ok)">${ic('check')}</span>` : `<span style="color:var(--bad)">${ic('alert')}</span>`;
      const click = j.modId ? ` click" data-act="open-mod" data-id="${+j.modId}" data-sel="mod:${+j.modId}" tabindex="0" title="Open the mod` : '';
      return `<div class="li${click}">${lead}<div class="li-main"><div class="li-title"><span class="t">${h(j.title)}</span>${j.finished ? `<span class="ver">${h(fmtTime(j.finished))}</span>` : ''}</div><div class="li-sub"><span>${h(ph)}</span>${j.detail ? `<span>${h(j.detail)}</span>` : ''}${j.error ? `<span style="color:var(--bad)">${h(j.error)}</span>` : ''}${j.next ? `<span>next page opened: ${h(j.next)}</span>` : ''}</div>${j.status === 'running' ? `<div class="progress${pct == null ? ' ind' : ''}"><div style="width:${pct || 0}%"></div></div>` : ''}</div>${j.status === 'running' && j.phase === 'downloading' ? `<button class="btn sm ghost" data-act="job-cancel" data-id="${h(j.id)}">${j.cancel ? 'Cancelling...' : 'Cancel'}</button>` : ''}${j.modId ? `<span class="li-go">${ic('fwd')}</span>` : ''}</div>`;
    }).join('') + '</div>';
  }
  function failRow(f) {
    const v = S.dl.variant && S.dl.variant.archive === f.archive ? S.dl.variant : null;
    let chooser = '';
    if (v) {
      if (v.loading) chooser = '<div class="inspect"><span class="spin"></span> Reading archive</div>';
      else if (v.error) chooser = `<div class="inspect err">${h(v.error)}</div>`;
      else {
        const cands = (v.candidates || []).filter(c => c !== '.');
        chooser = `<div class="inspect"><div class="dim">${v.fomod ? 'This archive has an installer with options. Pick the folder of the option you want:' : 'Pick which version to install:'}</div>
          ${cands.length ? cands.map(c => `<label style="display:flex;gap:8px;align-items:center;padding:4px 0;cursor:pointer"><input type="radio" class="check" name="variant" value="${h(c)}"${v.sub === c ? ' checked' : ''}> ${h(c)}</label>`).join('') : '<div class="err">No installable folders found.</div>'}
          <div class="toolbar" style="margin-top:8px"><input type="text" id="v-name" value="${h(v.name)}" placeholder="Name in cpmods" style="flex:1"><button class="btn sm primary" data-act="variant-install"${cands.length ? '' : ' disabled'}>Install selected</button><button class="btn sm ghost" data-act="variant-cancel">Cancel</button></div></div>`;
      }
    }
    return `<div class="li" style="flex-wrap:wrap"><div class="li-main"><div class="li-title"><span class="t">${h(f.name)}</span></div><div class="li-sub"><span style="color:var(--warn)">${h(f.error)}</span></div></div>
      <div class="li-acts"><button class="btn sm" data-act="variant" data-archive="${h(f.archive)}" data-name="${h(f.name)}">Choose option</button><button class="btn sm ghost" data-act="preview" data-file="${h(f.archive)}" title="See what is inside the archive">See files</button><button class="btn sm ghost" data-act="dl-install" data-archive="${h(f.archive)}">Retry</button><button class="btn sm ghost" data-act="dismiss" data-name="${h(f.name)}">Dismiss</button></div>
      ${chooser ? `<div style="flex-basis:100%">${chooser}</div>` : ''}</div>`;
  }
  function queueRow(x) {
    return `<div class="li click${x.done ? ' off' : ''}${selKey() === 'mod:' + (+x.modId) ? ' selected' : ''}" data-act="open-mod" data-id="${+x.modId}" data-sel="mod:${+x.modId}" tabindex="0" title="Show this mod">${x.done ? `<span style="color:var(--ok)">${ic('check')}</span>` : '<span class="dot" style="background:var(--line2)"></span>'}<div class="li-main"><div class="li-title"><span class="t">${h(x.name)}</span></div><div class="li-sub">${x.why ? `<span>${h(x.why)}</span>` : ''}</div></div>
      <div class="li-acts">${x.done ? '' : `<button class="btn sm" data-act="get" data-mod="${+x.modId}" data-file="${+x.fileId}" data-name="${h(x.name)}" title="Opens the download page for this file on Nexus">Open page</button><button class="btn sm ghost" data-act="queue-skip" data-file="${+x.fileId}">Skip</button>`}<button class="icon-btn" data-act="queue-remove" data-file="${+x.fileId}" title="Remove from queue">${ic('x')}</button></div></div>`;
  }
  function dlRow(d) {
    const label = { installed: 'Installed', disabled: 'Disabled', pending: 'Waiting', failed: 'Needs attention', unused: 'Not installed' }[d.status] || d.status;
    const sel = d.modId ? 'mod:' + (+d.modId) : 'preview:' + d.file;
    const click = d.modId ? `data-act="open-mod" data-id="${+d.modId}" title="Open the mod"` : `data-act="preview" data-file="${h(d.file)}" title="See what is inside"`;
    return `<div class="li click${selKey() === sel ? ' selected' : ''}" ${click} data-sel="${h(sel)}" tabindex="0"><div class="li-main"><div class="li-title"><span class="t">${h(d.name || d.file)}</span>${d.version ? `<span class="ver">v${h(String(d.version).replace(/^v/i, ''))}</span>` : ''}<span class="stag s-${h(d.status)}">${h(label)}</span></div><div class="li-sub"><span>${fmtSize(d.size)}</span><span>${fmtDate(d.date)}</span>${d.name ? `<span class="fname" title="${h(d.file)}">${h(d.file)}</span>` : ''}</div></div>
      <div class="li-acts">${d.status === 'unused' ? `<button class="btn sm" data-act="dl-install" data-archive="${h(d.file)}">Install</button>` : ''}<button class="icon-btn" data-act="dl-menu" data-file="${h(d.file)}" data-status="${h(d.status)}" data-mod="${+d.modId || ''}" title="More actions" aria-label="More actions">${ic('more')}</button></div></div>`;
  }

  // ---------- reports: last launch report, what to fix, crashes, past launches, troubleshooting ----------
  const launchKey = () => { const l = launchSt(); return l ? [l.log, l.end, l.lastCrash, l.result].join('|') : ''; };
  async function loadLaunch(fresh) {
    const L = S.launch;
    if (L.loading) return;
    L.loading = true;
    if (S.page === 'reports' && !L.data) renderReportsBody();
    try { L.data = await api('/api/launch' + (fresh ? '?fresh=1' : '')); L.err = null; L.key = launchKey(); L.at = Date.now(); }
    catch (e) { L.err = e.message; }
    L.loading = false;
    if (S.page === 'reports') keepFocus(renderReportsBody);
    // the Library marks mods that failed on the last launch or are crash suspects
    else if (S.page === 'library') { if (!typing()) renderLibBody(); else renderLibList(); }
    // the Game page shows the Steam launch options read with the report
    else if (S.page === 'game' && !typing()) renderPage();
    if (S.pane && ['mod', 'files', 'crash', 'bisect'].includes(S.pane.kind)) renderPane();
  }
  function pageReports(el) {
    el.innerHTML = `
      <header class="page-head"><div class="ph-top">
        <div><h1>Reports</h1><p class="sub">How the last launch went, what to fix, crash reports and past launches.</p></div>
        <div class="ph-actions" id="rep-acts"></div>
      </div></header>
      <div class="page-body" id="rep-body"></div>`;
    renderReportsActs();
    renderReportsBody();
    if (!S.launch.data || S.launch.key !== launchKey() || S.launch.data.settled === false) loadLaunch(false);
  }
  function renderReportsActs() {
    const g = S.st.game;
    setHtml($('#rep-acts'), `<button class="icon-btn" data-act="launch-refresh" title="Read the logs again" aria-label="Read the logs again">${ic('refresh')}</button>${killBtn(true)}<button class="btn primary" data-act="play"${g.running || g.missing ? ' disabled' : ''}>${ic('play')}${g.running ? 'Running' : 'Play'}</button>`);
  }
  function renderReportsBody() {
    const body = $('#rep-body');
    if (!body) return;
    const L = S.launch, d = L.data;
    if (!d) { body.innerHTML = bisectCard() + (L.err ? `<div class="err">${h(L.err)}</div>` : '<div class="card"><div class="card-body"><span class="spin"></span> Reading the game and mod logs</div></div>'); return; }
    const tabs = [['history', 'Play sessions', S.blame && S.blame.data && (S.blame.data.sessions || []).length ? S.blame.data.sessions.length : (d.history || []).length], ['mods', 'Mods on last launch', (d.mods || []).length], ['crashes', 'Crash reports', (d.crashes || []).length]];
    const tab = tabs.some(x => x[0] === S.rep.tab) ? S.rep.tab : 'history';
    const panel = { mods: launchModsCard, crashes: crashesCard, history: sessionsCard }[tab];
    S.rep.cur = tab;
    body.innerHTML = `${bisectCard()}${d.none ? '<div class="card"><div class="empty"><h3>No launch recorded yet</h3>Launch the game once with mods installed; cpmods then explains what loaded and what did not.</div></div>' : lastLaunchCard(d)}
      <div class="tabbar" role="tablist">${tabs.map(([v, l, n]) => `<button class="tabbar-btn${tab === v ? ' on' : ''}" data-act="rep-tab" data-v="${v}" role="tab" aria-selected="${tab === v}">${l}${n != null ? `<span class="n${v === 'crashes' && n ? ' hot' : ''}">${n}</span>` : ''}</button>`).join('')}</div>
      ${panel(d)}`;
  }
  const STAGE_SHORT = { start: 'Game', red4ext: 'RED4ext', cet: 'CET', scripts: 'redscript', tweaks: 'TweakXL', archives: 'Archives', end: 'Exit' };
  function lastLaunchCard(d) {
    const s = d.session, c = s.crash, help = prefs.flowHelp === true;
    const hd = { clean: ['ok', 'check', 'Closed normally'], crash: ['bad', 'alert', 'Crashed' + (c ? ' ' + c.when : '')], running: ['run', 'play', 'Running now'], ended: ['warn', 'alert', 'Stopped without closing normally'] }[s.result] || ['', 'info', 'Unknown'];
    return `<div class="card launch-card"><div class="launch-hero ${hd[0]}"><span class="lh-ic">${ic(hd[1])}</span><div class="lh-txt"><b>Last launch: ${h(hd[2])}</b><span>Started ${h(fmtWhen(s.start))}${s.result !== 'running' ? ` &middot; ran ${h(fmtDur(s.seconds))}` : ''} &middot; game ${h(s.product || '?')}${s.red4ext ? ` &middot; RED4ext ${h(s.red4ext)}` : ''}</span></div>${c ? `<button class="btn sm" data-act="open-crash" data-id="${h(c.id)}">Crash details</button>` : ''}</div>
      <div class="card-body"><div class="row-head"><span class="sub-label">What loaded</span><button class="link-btn small" data-act="toggle-flowhelp">${help ? 'Hide the explanations' : 'Explain each step'}</button></div>
        ${help ? flowList(d) : pipeline(d)}
        <div class="row-head" style="margin-top:18px"><span class="sub-label">What to do</span>${!S.lib.updates && (d.issues || []).some(i => i.kind === 'mod') ? `<button class="link-btn small" data-act="lib-updates"${S.lib.checking ? ' disabled' : ''}>${S.lib.checking ? 'Checking for updates...' : 'Check these mods for updates'}</button>` : ''}</div>${issuesHtml(d.issues || [])}</div></div>`;
  }
  // launch stages as one compact row; the full list with explanations is one click away
  function pipeline(d) {
    return `<ol class="pipe">${(d.stages || []).map((s, i) => `<li class="pipe-step ${h(s.status)}" title="${h(s.title)}&#10;${h(s.detail)}"><span class="ps-dot">${s.status === 'skip' ? i + 1 : ic(stageIcon(s))}</span><span class="ps-txt"><b>${h(STAGE_SHORT[s.key] || s.title)}</b><span>${h(String(s.detail || '').split(/ \(|, /)[0])}</span></span></li>`).join('')}</ol>`;
  }
  // a problem the user marked as known: mod + message without its numbers; a changed message shows again
  const issueKey = (mod, text) => (String(mod || '') + '|' + String(text || '').toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim()).slice(0, 300);
  const hiddenIssues = () => new Set(Array.isArray(prefs.hideIssues) ? prefs.hideIssues : []);
  function setIssueHidden(key, on) {
    const s = hiddenIssues();
    if (on) s.add(key); else s.delete(key);
    prefs.hideIssues = [...s].slice(-200); savePrefs();
    renderReportsBody();
    toast(on ? 'Hidden' : 'Shown again', on ? 'It comes back if the message changes. "Show them" at the end of the list brings it back now.' : '', 'ok', 4000);
  }
  function issuesHtml(list) {
    if (!list.length) return '<p class="dim small" style="margin:0">Nothing to fix.</p>';
    const hid = hiddenIssues(), all = S.rep.showHidden;
    const isHid = i => i.kind === 'mod' && hid.has(issueKey((i.mods || [])[0], i.msg || i.detail)), nHid = list.filter(isHid).length;
    // problems get a box with what can be done about them; notes (harmless warnings, all good) stay one quiet line
    const out = list.filter(i => all || !isHid(i)).map(i => {
      const k = { bad: 'bad', warn: 'warn', ok: 'ok', info: 'info' }[i.level] || 'neutral';
      if (k !== 'bad' && k !== 'warn') return `<div class="note-line ${k}">${ic(k === 'ok' ? 'check' : 'info')}<span><b>${h(i.title)}</b>${i.detail ? ` &middot; ${h(i.detail)}` : ''}</span></div>`;
      const links = (i.links || []).filter(l => l && l.mod).map(l => `<div class="issue-link"><button class="mchip sm" data-act="lib-open" data-name="${h(l.mod)}" title="Details and files">${h(l.mod)}</button><span>${h(l.why)}</span></div>`).join('');
      return callout(k, `<b>${h(i.title)}</b>${i.detail ? `<br>${h(i.detail)}` : ''}${links}<div class="issue-acts">${issueActs(i, isHid(i))}</div>`);
    }).join('');
    return out + (nHid ? `<div class="note-line">${ic('eye')}<span>${plural(nHid, 'hidden problem')} &middot; <button class="link-btn small" data-act="rep-hidden">${all ? 'Hide them again' : 'Show them'}</button></span></div>` : '');
  }
  // what can be done about one problem: update, turn off, read the log, see the file, read Nexus, or hide it
  function issueActs(i, hidden) {
    const acts = [], name = i.kind === 'mod' ? (i.mods || [])[0] : '', m = name ? findItem(name) : null;
    if (i.crash) acts.push(`<button class="btn sm" data-act="open-crash" data-id="${h(i.crash)}">Crash details</button>`);
    if (i.level === 'bad' && i.crash) acts.push(`<button class="btn sm ghost" data-act="bisect-open">${ic('bug')}Find the problem mod</button>`);
    if (m) {
      const nx = String(m.source || '').match(/nexus:(\d+)/), up = upOf(m);
      if (up && nx) acts.push(`<button class="btn sm primary" data-act="get" data-mod="${nx[1]}" data-file="${+up.fileId}" data-name="${h(m.name)}" title="Opens the new file on Nexus; click Slow download there">${ic('dl')}Update to v${h(String(up.version).replace(/^v/i, ''))}</button>`);
      // the other mods a message involves can be the one to turn off, so each gets the same choice
      const others = (i.links || []).map(l => l && l.mod && findItem(l.mod)).filter((o, k, a) => o && o.on && !o.fw && o.name !== m.name && a.findIndex(x => x && x.name === o.name) === k);
      const off = o => `<button class="btn sm" data-act="issue-off" data-name="${h(o.name)}" title="Its files are set aside, not deleted. Turn it back on in the Library at any time.">Turn off${others.length ? ' ' + h(short(o.name, 24)) : ''}</button>`;
      if (m.on && !m.fw) acts.push(off(m));
      else if (!m.on) acts.push('<span class="pill muted">Off now</span>');
      acts.push(...others.map(off));
    }
    if (i.log) acts.push(`<button class="btn sm ghost" data-act="open-log" data-path="${h(i.log)}" title="Open ${h(i.log)}">${ic('file')}Open log</button>`);
    if (i.file) acts.push(`<button class="btn sm ghost" data-act="reveal" data-path="${h(i.file)}" title="Show ${h(i.file)} in its folder">${ic('folder')}Show file</button>`);
    if (m && m.modId) acts.push(`<button class="btn sm ghost" data-act="open-url" data-url="${NEXUS}/mods/${+m.modId}?tab=posts" title="What other players report about it">${ic('ext')}Nexus posts</button>`);
    if (m) acts.push(`<button class="btn sm ghost" data-act="lib-open" data-name="${h(m.name)}">${ic('info')}Details</button>`);
    else acts.push(...(i.mods || []).slice(0, 6).map(n => `<button class="mchip sm" data-act="lib-open" data-name="${h(n)}">${h(n)}</button>`));
    if (i.kind === 'mod') acts.push(`<span class="spacer"></span><button class="link-btn small" data-act="issue-hide" data-key="${h(issueKey(name, i.msg || i.detail))}" data-on="${hidden ? '0' : '1'}" title="${hidden ? 'Count it as a problem again' : 'You know about it: hide it until the message changes'}">${hidden ? 'Show again' : 'Hide'}</button>`);
    return acts.join('');
  }
  const FLOW_HELP = {
    start: 'Steam starts Cyberpunk2077.exe. Loader files in bin\\x64 (winmm.dll, version.dll) make Windows load the frameworks with it.',
    red4ext: 'RED4ext loads each .dll in red4ext\\plugins. Plugins hook into the game\'s code, so they must match the game version.',
    cet: 'Cyber Engine Tweaks runs the init.lua of each folder in its mods folder.',
    scripts: 'redscript compiles every .reds file in r6\\scripts into one script blob. A single broken file stops all script mods.',
    tweaks: 'TweakXL applies .yaml edits to the game database (items, stats, vehicles).',
    archives: 'The game reads .archive files from archive\\pc\\mod in alphabetical order; ArchiveXL adds the rules from .xl files.',
    end: 'How the session ended.',
  };
  const stageIcon = s => s.status === 'run' ? (s.key === 'end' ? 'play' : 'clock') : { ok: 'check', warn: 'alert', bad: 'alert' }[s.status] || 'info';
  function flowList(d) {
    return `<ol class="flow">${(d.stages || []).map((s, i) => `<li class="flow-step ${h(s.status)}"><span class="fs-dot">${s.status === 'skip' ? i + 1 : ic(stageIcon(s))}</span><div class="fs-txt"><b>${h(s.title)}</b><span>${h(s.detail)}</span>${FLOW_HELP[s.key] ? `<em>${h(FLOW_HELP[s.key])}</em>` : ''}</div></li>`).join('')}</ol>`;
  }
  const LM_ST = { error: ['bad', 'alert', 'Problem'], warn: ['warn', 'alert', 'Worth a check'], known: ['muted', 'eye', 'You hid its problem on this page'], wait: ['info', 'clock', 'Still loading'], unchecked: ['muted', 'info', 'Not checked: loading did not finish'], new: ['info', 'info', 'Not tested yet'], ok: ['ok', 'check', 'Loaded'], assets: ['muted', 'box', 'Assets (the game loads them without logging)'] };
  function launchModsOf(d) {
    const hid = hiddenIssues();
    // a mod whose every problem was hidden on this page counts as known, not as one to check
    const stOf = m => (m.status === 'error' || m.status === 'warn') && !(m.notes || []).some(nt => (nt.level === 'error' || nt.level === 'warn') && !hid.has(issueKey(m.name, nt.text))) ? 'known' : m.status;
    return (d.mods || []).map(m => Object.assign({}, m, { st: stOf(m) }));
  }
  function launchModsList(d) {
    const f = S.rep.mods, q = S.rep.modsQ.trim().toLowerCase(), g = S.rep.modsGroup;
    let list = launchModsOf(d);
    list = f === 'all' ? list : f === 'new' ? list.filter(m => m.status === 'new') : list.filter(m => ['error', 'warn'].includes(m.st));
    if (q) list = list.filter(m => m.name.toLowerCase().includes(q));
    if (!list.length) return `<div class="empty" style="padding:24px 16px">${q ? 'No mod matches this filter.' : f === 'problems' ? 'No mod had a problem on the last launch.' : f === 'new' ? 'Every mod was part of the last launch.' : 'No mods.'}</div>`;
    const row = m => {
      const x = LM_ST[m.st] || LM_ST.assets, notes = m.notes || [], first = notes.find(nt => nt.level === 'error' || nt.level === 'warn') || notes[0];
      return `<div class="li click" data-act="lib-open" data-name="${h(m.name)}" tabindex="0" title="Show this mod"><span class="st-ic ${x[0]}" title="${h(x[2])}">${ic(x[1])}</span><div class="li-main"><div class="li-title"><span class="t">${h(m.name)}</span><span class="kchips">${kindChips(m.kinds, 3)}</span></div>${first ? `<div class="li-sub"><span>${h(first.text)}${first.note ? ' ' + h(first.note) : ''}</span></div>` : ''}</div><span class="li-go">${ic('fwd')}</span></div>`;
    };
    if (g === 'none') return `<div class="list">${list.map(row).join('')}</div>`;
    const order = Object.keys(LM_ST), key = g === 'status' ? m => (LM_ST[m.st] || LM_ST.assets)[2] : m => (m.kinds || []).length ? kindInfo(m.kinds[0]).l : 'Other';
    const by = new Map();
    list.forEach(m => { const k = key(m); if (!by.has(k)) by.set(k, []); by.get(k).push(m); });
    const ents = [...by.entries()].sort(g === 'status' ? (a, b) => order.indexOf(a[1][0].st) - order.indexOf(b[1][0].st) : (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    return ents.map(([k, l]) => `<div class="list-group"><div class="lg-head">${h(k)}<span class="n">${l.length}</span></div><div class="list">${l.map(row).join('')}</div></div>`).join('');
  }
  function launchModsCard(d) {
    const mods = launchModsOf(d), f = S.rep.mods, g = S.rep.modsGroup;
    const n = { problems: mods.filter(m => ['error', 'warn'].includes(m.st)).length, new: mods.filter(m => m.status === 'new').length, all: mods.length };
    return `<div class="card"><div class="card-head"><span class="dim small">How each mod did when the game last started</span><div class="seg">${[['problems', 'To check', n.problems], ['new', 'Not tested', n.new], ['all', 'All', n.all]].map(([v, l, c]) => `<button data-act="rep-mods" data-v="${v}" class="${f === v ? 'on' : ''}">${l} <span class="n">${c}</span></button>`).join('')}</div></div>
      ${mods.length > 8 ? `<div class="card-tools"><div class="searchbar sm">${ic('search')}<input type="search" id="rm-q" placeholder="Filter by name" value="${h(S.rep.modsQ)}" aria-label="Filter mods by name"></div><span class="spacer"></span><div class="seg">${segBtn('rep-mgroup', g, 'none', 'List', 'One list')}${segBtn('rep-mgroup', g, 'status', 'By result', 'One group per launch result')}${segBtn('rep-mgroup', g, 'kind', 'By type', 'One group per kind of mod')}</div></div>` : ''}
      <div class="card-body flush" id="rm-list">${launchModsList(d)}</div></div>`;
  }
  // crash kinds: [label, tone, what it means, what to try]; Advanced Crash Reporter's own steps win when it saw the crash
  const GPU_TRY = ['Play the same place with path tracing (or ray tracing) off. If it stops crashing, the problem is in what those draw.', 'Remove any GPU overclock or undervolt for a test, memory overclock included.', 'Turn off tools that change frames, one at a time: ReShade, RenoDX, frame generation unlockers, overlays.', 'Update the graphics driver, or reinstall it cleanly.', 'If it started recently, test without the mods added or updated just before it (see "Does it come back?").'];
  const CRASH_KIND = {
    gpu: ['GPU crash', 'bad', 'The graphics card failed while the game was drawing, and Windows reset it. The game only noticed on its next call to the card, so where it stopped says nothing about the cause.', GPU_TRY],
    gpufault: ['GPU memory fault', 'bad', 'The graphics card tried to use memory that was not there (a page fault), and Windows reset it. Usually a bug in what is being drawn (game, mod or driver); an unstable overclock can cause it too.', ['Note where it happens: the same place every time points to what is drawn there.', ...GPU_TRY]],
    limit: ['Graphics object limit', 'bad', 'The game ran out of room in its fixed table of graphics objects (meshes, buffers, ray tracing data). A limit of the game itself; ray tracing and mods that add NPCs, traffic or debris, or raise draw distance, make it much more likely.', ['Turn path tracing or ray tracing off and see whether the crashes stop.', 'Use fewer mods that add NPCs, cars or debris (crowds, traffic, no-despawn, gore) or raise level of detail and draw distance.', 'After long sessions, restart the game every hour or two.']],
    oom: ['Out of memory', 'bad', 'The game could not get the memory it needed.', ['Close other programs while playing (browsers, recorders).', 'Lower texture quality, or remove very large texture mods.', 'Check that Windows has a page file (Settings, System, About, Advanced system settings, Performance).']],
    mod: ['Crash in a mod', 'bad', 'Code that belongs to a mod was running when it crashed.', ['Update that mod: crashes in mod code are often fixed in a newer version.', 'Turn it off and play the same scene again.', 'Read its Nexus page (Posts and Bugs tabs): others may report the same crash.']],
    overlay: ['Overlay or injector', 'bad', 'The crash happened inside a program that injects itself into games: an overlay, recorder, FPS counter or ReShade.', ['Turn that program off for this game, or exclude Cyberpunk2077.exe in it, and test.', 'Update it.']],
    driver: ['Graphics driver', 'bad', 'The crash happened inside the graphics driver or DLSS.', ['Update the graphics driver, or reinstall it cleanly.', 'Turn off frame generation and DLSS overrides for a test.', 'Remove any GPU overclock or undervolt for a test.']],
    windows: ['In Windows code', 'bad', 'The crash ended in a Windows system file. That is usually where a bad call from the game or a mod lands, not the cause itself.', ['Look at the mods seen on the crashed thread (Technical details).', 'If it keeps happening, use "Find the problem mod".']],
    game: ['In the game\'s code', 'bad', 'The crash happened in the game\'s own code. That does not name a mod: mods can still cause it by changing what the game works on.', ['If it comes back in the same place, use "Find the problem mod".', 'If it also happens with "Play without mods" (Game page), it is the game itself: verify the game files in Steam.']],
    hang: ['Freeze', 'warn', 'The game stopped responding. Advanced Crash Reporter wrote this report while it was stuck.', ['Update or turn off the mod named below, then play the same scene again.', 'A freeze right at launch is often the game compiling shaders after a driver or game update: wait longer once before blaming a mod.']],
    unknown: ['Crash', 'bad', 'The crash happened in a file that is not one of your mods.', ['Search the file name (Technical details) to see which program it belongs to.', 'If it keeps happening, use "Find the problem mod".']],
  };
  const crashKind = c => CRASH_KIND[c.kind] || CRASH_KIND.unknown;
  // mods added or updated in the 2 days before a time: the usual suspects when crashes start
  const changedBefore = t => t ? S.st.mods.filter(m => { const i = toDate(m.installed); return i && i <= t && t - i < 2 * 864e5; }) : [];
  const firstOfKind = (list, kind) => list.filter(x => x.kind === kind).map(x => toDate(x.time)).filter(Boolean).sort((a, b) => a - b)[0];
  function crashRow(c) {
    const k = crashKind(c), top = (c.suspects || []).find(x => x.strong);
    const why = top ? `suspect: ${top.mod}` : c.acr && c.acr.verdict && !/^unknown/i.test(c.acr.verdict) ? c.acr.verdict : c.module && !/^cyberpunk2077\.exe$/i.test(c.module) ? c.module : '';
    return `<div class="li click${selKey() === 'crash:' + c.id ? ' selected' : ''}" data-act="open-crash" data-id="${h(c.id)}" data-sel="crash:${h(c.id)}" tabindex="0"><span class="st-ic ${k[1]}">${ic(c.kind === 'hang' ? 'clock' : 'alert')}</span><div class="li-main"><div class="li-title"><span class="t">${h(k[0])}</span><span class="dim small">${h(fmtWhen(c.time))}</span>${c.same ? `<span class="pill warn" title="Same crash spot as other reports">same spot &times;${c.same + 1}</span>` : ''}</div><div class="li-sub"><span>${h(c.when)}${c.uptime != null ? ` after ${h(fmtDur(c.uptime))}` : ''}</span>${why ? `<span>${h(why)}</span>` : ''}</div></div><span class="li-go">${ic('fwd')}</span></div>`;
  }
  // ---------- crash blame: crashes per hour played with each mod on and off, over the launches cpmods recorded ----------
  async function loadBlame() {
    S.blame = Object.assign(S.blame || {}, { loading: true, key: S.launch.at });
    try { S.blame.data = await api('/api/blame'); S.blame.err = null; } catch (e) { S.blame.err = e.message; }
    S.blame.loading = false;
    setHtml($('#rep-blame'), blameHtml());
    if (S.page === 'reports' && S.rep.cur === 'history') renderReportsBody();
  }
  // chance that at least k of n crashes land in a share p of the play time by luck
  function binomTail(n, k, p) {
    if (k <= 0) return 1;
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    let t = Math.pow(1 - p, n), sum = 0;
    for (let i = 0; i <= n; i++) { if (i >= k) sum += t; t *= (n - i) / (i + 1) * p / (1 - p); }
    return Math.min(1, sum);
  }
  function blameStats(d, kind) {
    const sets = (d.sets || []).map(s => new Set(arr(s))), ses = d.sessions || [], now = Date.now();
    const crashes = (d.crashes || []).filter(c => kind === 'all' || c.kind === kind).map(c => Object.assign({ t: +toDate(c.time) }, c)).filter(c => c.t);
    // a launch lasts until it closed, the next launch or 12 h; its crash report can come up to 2 min after it closed
    const runs = ses.map((x, i) => {
      const a = +toDate(x.at), nx = ses[i + 1] ? +toDate(ses[i + 1].at) || now : now;
      let b = Math.min(x.end ? +toDate(x.end) : nx, nx, a + 12 * 36e5);
      const cr = crashes.filter(c => c.t >= a && c.t <= Math.min(b + 12e4, nx));
      if (cr.length && !x.end) b = Math.min(b, Math.max(...cr.map(c => c.t)) + 6e4);
      return { a, h: Math.max(0, b - a) / 36e5, on: sets[x.set] || new Set(), vanilla: !!x.vanilla, cr };
    }).filter(r => r.a && r.h > 0);
    const H = runs.reduce((s, r) => s + r.h, 0), C = runs.reduce((s, r) => s + r.cr.length, 0);
    // mods on in exactly the same launches cannot be told apart: one group
    const groups = new Map();
    for (const n of new Set(runs.flatMap(r => [...r.on]))) {
      const sig = runs.map(x => x.on.has(n) ? 1 : 0).join('');
      if (!groups.has(sig)) groups.set(sig, []);
      groups.get(sig).push(n);
    }
    const cmp = [];
    for (const [sig, mods] of groups) {
      let hOn = 0, cOn = 0;
      runs.forEach((r, i) => { if (sig[i] === '1') { hOn += r.h; cOn += r.cr.length; } });
      const hOff = H - hOn, cOff = C - cOn;
      // always on (or barely on or off): nothing to compare
      if (hOff < 0.5 || hOn < 0.5) continue;
      cmp.push({ mods: mods.sort((x, y) => x.localeCompare(y)), hOn, cOn, hOff, cOff, p: binomTail(C, cOn, hOn / H), ratio: cOff ? (cOn / hOn) / (cOff / hOff) : Infinity });
    }
    // every group is a separate test, and among many one passes by luck: each chance is multiplied by their number (Bonferroni)
    cmp.forEach(g => { g.p = Math.min(1, g.p * cmp.length); });
    const named = {};
    runs.forEach(r => r.cr.forEach(c => arr(c.strong).forEach(m => { named[m] = (named[m] || 0) + 1; })));
    return { runs: runs.length, H, C, first: runs.length ? runs[0].a : null, vanilla: runs.filter(r => r.vanilla && r.cr.length), named,
      varied: cmp.reduce((s, g) => s + g.mods.length, 0), sus: cmp.filter(g => g.cOn >= 2 && g.p <= 0.1 && g.ratio >= 2).sort((x, y) => x.p - y.p).slice(0, 5) };
  }
  const fmtHours = x => x < 1 ? `${Math.max(1, Math.round(x * 60))} min` : `${x < 10 ? Math.round(x * 10) / 10 : Math.round(x)} h`;
  const timesIn = (c, x) => `${c === 0 ? 'no crash' : c === 1 ? 'once' : c + ' times'} in ${fmtHours(x)}`;
  function blameHtml() {
    const B = S.blame;
    if (!B || (B.loading && !B.data)) return '<div class="card-body"><span class="spin"></span> Comparing launches</div>';
    if (B.err) return `<div class="card-body"><div class="err">${h(B.err)}</div></div>`;
    const d = B.data, f = B.f || 'all', st = blameStats(d, f), bs = S.st.bisect, hist = arr(d.bisects);
    const kn = f === 'all' ? '' : ` (${h((CRASH_KIND[f] || CRASH_KIND.unknown)[0])} only)`;
    const head = `<div class="card-head"><h3>${ic('bug')} Which mods the crashes follow${kn}</h3><span class="dim small">${st.runs ? `${plural(st.runs, 'launch', 'launches')} since ${h(fmtDate(new Date(st.first)))}, ${fmtHours(st.H)} played` : ''}</span></div>`;
    if (!st.runs) return head + '<div class="card-body"><p class="gm-note">cpmods now writes down which mods are on at each launch. After a few launches with crashes it compares the launches that crashed with the ones that did not, and names the mods the crashes follow.</p></div>';
    if (!st.C) return head + `<div class="card-body"><p class="gm-ok">${ic('check')}No crash${kn} in the launches recorded so far.</p></div>`;
    let html = '';
    if (st.vanilla.length) html += callout('warn', `<b>The game crashed without mods too</b> (${st.vanilla.map(r => h(fmtWhen(new Date(r.a)))).join(', ')}). These crashes are probably not caused by a mod: verify the game files, and rule out overclocks and overlays (Game page).`);
    const why = g => {
      const n = g.mods.map(m => st.named[m] || 0).reduce((a, b) => a + b, 0), lines = [];
      if (n) lines.push(`Named in ${plural(n, 'crash report')}.`);
      for (const x of hist) {
        const inScope = arr(x.scope).some(m => g.mods.includes(m)), when = h(fmtDate(x.started));
        if (x.outcome === 'found' && g.mods.includes(x.culprit)) lines.push(`Troubleshooting on ${when} pointed to it too.`);
        else if (inScope && x.outcome === 'found') lines.push(`Troubleshooting on ${when} blamed ${h(x.culprit)} instead.`);
        else if (inScope && x.outcome === 'notInScope') lines.push(`Troubleshooting on ${when}: the problem happened with it off.`);
      }
      return lines.join(' ');
    };
    if (st.sus.length) {
      html += `<p class="gm-note">Crashes${kn} happened more often with ${st.sus.length === 1 && st.sus[0].mods.length === 1 ? 'this mod' : 'these mods'} on than off. Your other mods show no link.</p>` + st.sus.map(g => {
        const one = g.mods.length === 1, luck = g.p < 0.01 ? 'under 1%' : Math.round(g.p * 100) + '%', w = why(g);
        return `<div class="suspect"><div class="suspect-head"><b>${one ? h(g.mods[0]) : `${plural(g.mods.length, 'mod')} always on together`}</b><span>Crashed ${timesIn(g.cOn, g.hOn)} with ${one ? 'it' : 'them'} on, ${timesIn(g.cOff, g.hOff)} with ${one ? 'it' : 'them'} off. Chance this is luck: ${luck}.</span>${w ? `<span class="dim small">${w}</span>` : ''}</div>
          ${one ? `<div class="issue-acts">${modActs(g.mods[0], false)}</div>` : `<div class="mchips">${g.mods.map(m => `<button class="mchip sm" data-act="lib-open" data-name="${h(m)}">${h(m)}</button>`).join('')}</div>`}</div>`;
      }).join('');
      if (!(bs && bs.active)) html += `<div class="toolbar gm-acts-row"><span class="dim small">Troubleshooting confirms it in a few launches.</span><span class="spacer"></span><button class="btn sm" data-act="blame-bisect" data-names="${h(JSON.stringify(st.sus.flatMap(g => g.mods)))}">${ic('bug')}Test ${st.sus.length === 1 && st.sus[0].mods.length === 1 ? 'it' : 'them'} with troubleshooting</button></div>`;
    }
    else if (st.C < 3 || !st.varied) html += `<p class="gm-note">${st.varied ? `Too few crashes to compare yet (${plural(st.C, 'crash', 'crashes')} in ${plural(st.runs, 'launch', 'launches')}).` : `Your mods were the same at every launch recorded (${plural(st.C, 'crash', 'crashes')}), so there is nothing to compare yet.`} The more launches with different mods on, the clearer it gets; troubleshooting gets there faster.</p>`;
    else html += `<p class="gm-ok">${ic('check')}No mod stands out: crashes came about as often whatever was on or off (${plural(st.varied, 'mod')} changed between launches).</p>`;
    const named = Object.entries(st.named).filter(([m, n]) => n >= 2 && !st.sus.some(g => g.mods.includes(m))).sort((a, b) => b[1] - a[1]);
    if (named.length) html += `<p class="dim small" style="margin:12px 0 0">Named in several crash reports:</p><div class="mchips">${named.slice(0, 8).map(([m, n]) => `<button class="mchip sm" data-act="lib-open" data-name="${h(m)}">${h(m)}<span>&times;${n}</span></button>`).join('')}</div>`;
    return head + `<div class="card-body">${html}</div>`;
  }
  function crashesCard(d) {
    const all = d.crashes || [], bs = S.st.bisect, by = {};
    all.forEach(c => { by[c.kind] = (by[c.kind] || 0) + 1; });
    const kinds = Object.keys(by).sort((a, b) => by[b] - by[a]), f = by[S.rep.crashKind] ? S.rep.crashKind : 'all';
    if (!S.blame || (!S.blame.loading && S.blame.key !== S.launch.at)) loadBlame();
    S.blame.f = f;
    const list = f === 'all' ? all : all.filter(c => c.kind === f), grouped = S.rep.crashGroup === 'kind' && f === 'all';
    const trouble = bs && bs.active ? '' : `<div class="trouble-row">${ic('bug')}<span><b>Crashing every time?</b> cpmods can find the mod behind it: it switches suspects off, you launch and answer, and each answer halves the list (30 mods take about 6 launches).</span><button class="btn sm" data-act="bisect-open">Find the problem mod</button></div>`;
    const acrTip = d.acr ? '' : `<div class="trouble-row">${ic('info')}<span><b>Get clearer crash reports.</b> Advanced Crash Reporter (a mod) names the likely culprit of each crash and what to try; cpmods shows it here.</span><button class="btn sm" data-act="open-mod" data-id="34403">Get it</button></div>`;
    // the crashes as a whole: the kind that keeps coming back, since when, and what changed just before
    let pattern = '';
    if (all.length > 1) {
      const top = kinds[0], k = CRASH_KIND[top] || CRASH_KIND.unknown, first = firstOfKind(all, top), ch = changedBefore(first);
      pattern = `<div class="crash-pattern"><b>${by[top] === all.length ? `All ${all.length} reports` : `${by[top]} of the last ${all.length} reports`}: ${h(k[0])}</b><span>${h(k[2])}</span>${first ? `<span class="dim small">Oldest kept: ${h(fmtWhen(first))}.${ch.length ? ' Mods added or updated in the 2 days before it:' : ''}</span>` : ''}${ch.length ? `<div class="mchips">${ch.slice(0, 10).map(m => `<button class="mchip sm" data-act="lib-open" data-name="${h(m.name)}">${h(m.name)}</button>`).join('')}</div>` : ''}</div>`;
    }
    const body = !list.length ? '<div class="empty" style="padding:24px 16px">No crash reports. The game saves one here when it crashes.</div>'
      : grouped ? kinds.map(kd => `<div class="list-group"><div class="lg-head">${h((CRASH_KIND[kd] || CRASH_KIND.unknown)[0])}<span class="n">${by[kd]}</span></div><div class="list">${all.filter(c => c.kind === kd).map(crashRow).join('')}</div></div>`).join('')
      : `<div class="list">${list.map(crashRow).join('')}</div>`;
    return `<div class="card" id="rep-blame">${blameHtml()}</div><div class="card"><div class="card-head"><div class="seg">${[['all', 'All', all.length], ...kinds.map(kd => [kd, (CRASH_KIND[kd] || CRASH_KIND.unknown)[0], by[kd]])].map(([v, l, n]) => `<button data-act="crash-kind" data-v="${h(v)}" class="${f === v ? 'on' : ''}">${h(l)} <span class="n">${n}</span></button>`).join('')}</div><span class="spacer"></span>${kinds.length > 1 && f === 'all' ? `<div class="seg">${segBtn('crash-group', S.rep.crashGroup || 'none', 'none', 'List', 'Newest first')}${segBtn('crash-group', S.rep.crashGroup || 'none', 'kind', 'By kind', 'One group per kind of crash')}</div>` : ''}<button class="btn sm ghost" data-act="open-loc" data-loc="crashes">${ic('folder')}Open folder</button></div>${pattern}${trouble}${acrTip}
      <div class="card-body flush">${body}</div></div>`;
  }
  // cpmods' own launch journal (with the mods of each launch) when loaded; the RED4ext log list until then
  function sessionsCard(d) {
    const b = S.blame;
    if (b && b.data && (b.data.sessions || []).length) return sessionsHtml(b.data);
    if (!b || (!b.loading && !b.data && !b.err)) loadBlame();
    return historyCard(d);
  }
  function historyCard(d) {
    const list = d.history || [];
    const st = { clean: ['ok', 'Closed normally'], crash: ['bad', 'Crashed'], running: ['info', 'Running'], ended: ['warn', 'Stopped abruptly'] };
    return `<div class="card"><div class="card-head"><span class="dim small">The last launches, read from the RED4ext logs</span></div><div class="card-body flush">${list.length ? `<div class="list">${list.map(x => {
      const s = st[x.result] || ['muted', x.result];
      return `<div class="li slim${x.crash ? ' click' : ''}"${x.crash ? ` data-act="open-crash" data-id="${h(x.crash)}" tabindex="0"` : ''}><span class="dot ${resultDot(x.result)}"></span><span class="t">${h(fmtWhen(x.start))}</span><span class="dim small">${h(fmtDur(x.seconds))} &middot; ${plural(x.plugins || 0, 'plugin')}</span><span class="spacer"></span><span class="stag s-${s[0]}">${h(s[1])}</span></div>`;
    }).join('')}</div>` : '<div class="empty" style="padding:24px 16px">No launches recorded yet.</div>'}</div></div>`;
  }
  // ---------- game: play, the game version against your mods, programs that hook the game, launch options, saves and backups ----------
  const patchName = v => { const m = /^(\d+)\.(\d+?)0*([a-z]?)$/.exec(String(v || '').trim()); return m ? `${m[1]}.${m[2]}${m[3]}` : String(v || '').trim(); };
  // the game updated in the last 30 days (until "Done")
  function patchDay() { const s = S.st && S.st.settings, at = s && s.patchPrev && toDate(s.patchAt); return at && Date.now() - at < 30 * 864e5 ? { from: s.patchPrev, to: s.patchLabel, at } : null; }
  // Steam changed the game (an update, going back to an older version, a branch switch) in the last 14 days, until "Done"
  function gameChange() {
    const l = S.st && S.st.gameWatch, at = l && !l.done && toDate(l.at);
    if (!at || Date.now() - at > 14 * 864e5) return null;
    const f = arr(l.files), ok = f.filter(x => !x.error).length, bad = f.length - ok, to = l.to || {}, from = l.from || {};
    const title = l.kind === 'rollback' ? `Cyberpunk went back from ${from.version} to ${to.version}` : l.kind === 'update' ? `Cyberpunk updated from ${from.version} to ${to.version}` : `Steam changed the game files (build ${from.build} to ${to.build})`;
    const text = (to.branch ? `Steam branch ${to.branch}. ` : '') + (l.kind === 'update' ? 'Mods with code may need an update before they work again. ' : '')
      + (ok ? `cpmods put your mods' copies back in ${plural(ok, 'game file')} Steam wrote over. ` : '') + (bad ? `${plural(bad, 'file')} could not be fixed: see the Game page.` : '');
    return { title, text, bad };
  }
  // game files your mods replace (settings lists, input files): Steam writes its own copy over them when the game changes
  async function loadGameFiles() {
    const w = S.st && S.st.gameWatch ? S.st.gameWatch.at : null;
    S.gf = Object.assign(S.gf || {}, { loading: true });
    try { S.gf = { data: await api('/api/gamefiles'), at: Date.now(), w }; } catch (e) { S.gf = { error: e.message, at: Date.now(), w }; }
    if ($('#g-patch-body')) renderPatchCard();
  }
  function gameFilesHtml() {
    const G = S.gf;
    if (!G || !G.data) return G && G.error ? `<div class="err">${h(G.error)}</div>` : '';
    const d = G.data, l = d.last, pend = arr(d.pending), out = [];
    if (l) {
      const f = arr(l.files), to = l.to || {}, from = l.from || {};
      const what = l.kind === 'rollback' ? `Cyberpunk went back from ${h(from.version)} to ${h(to.version)}` : l.kind === 'update' ? `Cyberpunk updated from ${h(from.version)} to ${h(to.version)}` : `Steam changed the game files (build ${h(from.build)} to ${h(to.build)})`;
      out.push(`<p class="gm-note"><b>${what}</b> ${h(fmtWhen(l.at))}${to.branch ? `, branch <code>${h(to.branch)}</code>` : ''}. ${f.length ? 'Game files your mods replace that Steam wrote over:' : 'No game file your mods replace needed fixing.'}</p>`);
      if (f.length) out.push(`<div class="gm-list">${f.map(x => `<div class="gm-li"><span class="pill ${x.error ? 'bad' : 'ok'}">${x.error ? 'Not fixed' : x.how === 'combined' ? 'Combined' : 'Put back'}</span><code title="${h(x.path)}">${h(x.path.split('\\').pop())}</code><span class="dim small">${h(x.error || (x.how === 'combined' ? 'The game\'s new copy with the changes of ' : 'The copy of ') + arr(x.mods).join(', '))}</span></div>`).join('')}</div>`);
      if (l.kind === 'update' && d.branch) out.push(`<p class="dim small gm-note">If your mods do not load on ${h(to.version)} yet, you can go back: in Steam, Cyberpunk 2077 &gt; Properties &gt; Game Versions &amp; Betas, pick <code>${h(d.branch)}</code>. cpmods fixes the game files again once Steam is done.</p>`);
      if (d.settings) out.push(`<p class="dim small gm-note">If FOV, crowd density or other options were reset, bring back your game settings from ${h(fmtWhen(d.settings.at))}. <button class="link-btn" data-act="gf-settings" data-id="${h(d.settings.id)}">Restore game settings</button></p>`);
    }
    if (pend.length) out.push(callout('warn', `<b>${plural(pend.length, 'game file')} your mods replace ${pend.length === 1 ? 'was' : 'were'} written over</b> (by Steam's Verify integrity, or by hand): ${pend.map(x => `<code title="${h(x.path)}">${h(x.path.split('\\').pop())}</code>`).join(', ')}. <button class="link-btn" data-act="gf-repair">Put the mods' copies back</button>`));
    return out.join('');
  }
  // mods with code not updated since the patch came out, worst first (from the compatibility check); null until it ran
  function outdatedIssues() {
    const c = S.lib.compat;
    return c && !c.error ? (c.issues || []).filter(i => i.kind === 'outdated' && !i.ignored).sort((a, b) => ['high', 'medium', 'low', 'ok'].indexOf(a.risk) - ['high', 'medium', 'low', 'ok'].indexOf(b.risk) || a.title.localeCompare(b.title)) : null;
  }
  // the patch mods are checked against follows the game version: found once per new version (Steam's announcement gives the day)
  function maybeDetectPatch() {
    const g = S.st && S.st.game, s = S.st && S.st.settings;
    if (!g || !g.version || !s || s.patchAuto === false || g.running) return;
    const v = patchName(g.version);
    if (patchName(s.patchFor) === v || S.patchTried === v) return;
    S.patchTried = v;
    api('/api/patch', { op: 'detect' }).then(r => {
      // the mod check compares against the new release day
      S.lib.compatStale = true;
      if (r && r.patchPrev && patchName(r.patchFor) === v) toast(`Cyberpunk updated to ${v}`, 'Mods with code may need an update: see the Game page.', 'warn', 10000);
      refreshState();
    }).catch(() => { });
  }
  function patchCardHtml() {
    const st = S.st, g = st.game, s = st.settings, pd = patchDay(), out = outdatedIssues(), gv = patchName(g.version);
    const src = { steam: 'from Steam\'s announcement', local: 'the day Steam installed it', manual: 'set by you' }[s.patchSource] || '';
    let html = `<div class="kv gm-kv"><span>Game version</span><b>${g.version ? h(g.version) : 'unknown'}${g.build ? ` <span class="dim small">build ${h(g.build)}</span>` : ''}</b></div>
      <div class="kv gm-kv"><span>Mods checked against</span><b>Patch ${h(s.patchLabel)}, released ${h(fmtDate(s.patchDate))}${src ? ` <span class="dim small">(${src})</span>` : ''}</b><button class="link-btn" data-act="patch-edit" data-v="1">Change</button></div>`;
    if (S.patchEdit) html += `<div class="toolbar gm-edit"><input type="text" id="s-label" value="${h(s.patchLabel)}" style="width:96px" aria-label="Patch"><input type="date" id="s-date" value="${h(s.patchDate)}" aria-label="Release date"><button class="btn sm primary" data-act="patch-save">Save</button><button class="btn sm ghost" data-act="patch-detect" title="Reads the game version and finds the day it came out">Find it again</button><button class="btn sm ghost" data-act="patch-edit" data-v="0">Cancel</button></div>`;
    if (g.version && s.patchAuto === false && gv !== patchName(s.patchLabel)) html += callout('warn', `The game is ${h(gv)} but mods are checked against ${h(s.patchLabel)}. <button class="link-btn" data-act="patch-detect">Use ${h(gv)}</button>`);
    html += gameFilesHtml();
    if (pd) html += callout('warn', `<b>The game updated from ${h(pd.from)} to ${h(pd.to)}</b> (${h(fmtWhen(pd.at))}). Native plugins and some script mods stop working until their authors update them. Until then, turn them off or play without mods.`);
    if (!out) html += `<p class="dim small gm-note">${S.lib.compat && S.lib.compat.error ? h(S.lib.compat.error) : '<span class="spin"></span> Checking which mods were updated since...'}</p>`;
    else if (!out.length) html += `<p class="gm-ok">${ic('check')}Every mod with code was updated after ${h(s.patchLabel)} came out.</p>`;
    else {
      const high = out.filter(i => i.risk === 'high'), shown = S.patchAll ? out : out.slice(0, 6);
      html += `<p class="gm-note"><b>${plural(out.length, 'mod')} with code ${out.length === 1 ? 'was' : 'were'} not updated since</b>${high.length ? `: ${high.length} with a native plugin may be broken` : ': scripts, usually still fine'}.</p>
        <div class="gm-list">${shown.map(i => { const n = arr(i.mods)[0], m = findItem(n); return `<div class="gm-li"><span class="pill ${i.risk === 'high' ? 'bad' : i.risk === 'medium' ? 'warn' : 'muted'}">${i.risk === 'high' ? 'May be broken' : i.risk === 'medium' ? 'Worth a check' : 'Loaded fine'}</span><button class="link-btn" data-act="lib-open" data-name="${h(n)}">${h(n)}</button><span class="dim small">${h(arr(i.why)[0] || '')}</span>${m && m.on && !m.fw ? `<button class="btn sm ghost" data-act="issue-off" data-name="${h(n)}" data-from="compat">Turn off</button>` : m && !m.on ? '<span class="pill muted">Off</span>' : ''}</div>`; }).join('')}</div>
        ${out.length > shown.length ? `<button class="link-btn" data-act="patch-all">Show all ${out.length}</button>` : ''}`;
    }
    const off = (prefs.patchOff && prefs.patchOff.names || []).filter(n => stDis().some(d => d.name === n));
    if (off.length) html += callout('info', `${plural(off.length, 'mod')} you turned off for ${h(prefs.patchOff.ver)} ${off.length === 1 ? 'is' : 'are'} still off. <button class="link-btn" data-act="patch-on">Turn ${off.length === 1 ? 'it' : 'them'} back on</button>`);
    const high = (out || []).filter(i => i.risk === 'high' && arr(i.mods).some(n => { const m = findItem(n); return m && m.on && !m.fw; }));
    html += `<div class="toolbar gm-acts-row">${out && out.length ? '<button class="btn sm" data-act="lib-updates">Check for updates</button>' : ''}${high.length ? `<button class="btn sm" data-act="patch-off">Turn off the ${plural(high.length, 'mod')} that may be broken</button>` : ''}${pd ? '<button class="btn sm ghost" data-act="vanilla-start">Play without mods</button><span class="spacer"></span><button class="btn sm ghost" data-act="patch-done" title="Hides the update notice">Done</button>' : ''}</div>`;
    return html + srow('Follow the game version', 'When the game updates, cpmods reads its new version and finds the day it came out in Steam\'s announcements.', ssw('patchAuto', s.patchAuto !== false, 'Follow the game version'));
  }
  function overlayCardHtml() {
    const O = S.overlays;
    if (!O || (O.loading && !O.items)) return '<p class="dim small gm-note"><span class="spin"></span> Looking for overlays and injectors...</p>';
    if (O.error) return `<div class="err">${h(O.error)}</div>`;
    const items = O.items || [], open = S.compatOpen || {}, where = x => x.where === 'running' ? ['info', 'running now'] : x.where === 'windows' ? ['muted', 'Windows setting'] : ['muted', 'in the game folder'];
    if (!items.length) return `<p class="gm-ok">${ic('check')}Nothing found: no overlay running now and no injector in the game folder.</p>`;
    const hooking = items.filter(x => x.on !== false).length;
    return `<p class="dim small ov-hint">${hooking ? `${plural(hooking, 'program')} can hook the game. Usually fine` : 'Nothing hooks the game now'}. If the game crashes at launch or has GPU crashes, switch one off to test without it: it counts from the next launch.</p><div class="ov-list">${items.map(x => `<details class="ov-row ${x.on === false ? 'off' : x.level === 'warn' ? 'warn' : 'info'}" data-grp="ov:${h(x.id)}"${open['ov:' + x.id] ? ' open' : ''}>
      <summary><span class="gl-ic">${ic(x.on === false ? 'check' : x.level === 'warn' ? 'alert' : 'info')}</span><b>${h(x.name)}</b><span class="pill ${x.on === false ? 'ok' : where(x)[0]}">${x.on === false ? 'switched off for the game' : where(x)[1]}</span>${hookCtl(x)}<span class="chev">${ic('fwd')}</span></summary>
      <div class="ov-more"><span>${h(x.what)}</span><span><b>What to try:</b> ${h(x.fix)}</span>${x.file ? `<code class="ov-file">${h(x.file)}${x.on === false ? '.cpmods-off' : ''}</code>` : ''}${x.mod ? `<span class="dim small">Installed by ${h(x.mod)}: turning the mod off removes it.</span>` : ''}</div></details>`).join('')}</div>`;
  }
  // the switch of a row: a button (a checkbox in a summary would also open the row); a mod's file goes with its mod
  function hookCtl(x) {
    if (x.can === 'mod') { const m = findItem(x.mod); return m && m.on && !m.fw ? `<button class="btn sm ghost ov-act" data-act="issue-off" data-name="${h(x.mod)}" data-from="compat">Turn off the mod</button>` : ''; }
    if (!x.can) return '';
    const on = x.on !== false, busy = (S.st.jobs || []).some(j => j.kind === 'hooks' && j.status === 'running'), locked = x.can === 'file' && S.st.game.running;
    return `<button class="sw-btn${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-act="hook-switch" data-id="${h(x.id)}" data-name="${h(x.name)}" data-can="${h(x.can)}" data-on="${on ? '0' : '1'}" aria-label="${h(x.name)} hooks the game" title="${locked ? 'Close the game first' : on ? 'Switch it off for Cyberpunk' : 'Switch it back on'}"${busy || locked ? ' disabled' : ''}></button>`;
  }
  async function hookSwitch(t) {
    const d = t.dataset, on = d.on === '1';
    if (d.can === 'rtss' && !await ask({ title: `${on ? 'Let RTSS hook' : 'Stop RTSS hooking'} Cyberpunk?`, body: `cpmods sets <b>Application detection level ${on ? 'back to what it was' : 'None'}</b> for Cyberpunk2077.exe in RivaTuner Statistics Server${on ? '' : ': no on-screen display or frame limiter from RTSS in the game'}. RTSS keeps its settings in Program Files, so Windows asks for permission.`, ok: on ? 'Switch on' : 'Switch off' })) return;
    try { await api('/api/hooks', { id: d.id, name: d.name, on }); toast(`${on ? 'Switching on' : 'Switching off'} ${d.name}`, d.can === 'rtss' ? 'Answer the Windows prompt.' : '', '', 3000); await refreshState(); }
    catch (e) { toast('Could not switch it', e.message, 'bad', 10000); }
  }
  async function loadOverlays() {
    S.overlays = Object.assign(S.overlays || {}, { loading: true });
    try { const r = await api('/api/overlays'); S.overlays = { items: arr(r.items), at: Date.now() }; } catch (e) { S.overlays = { error: e.message, at: Date.now() }; }
    setHtml($('#g-overlays-body'), overlayCardHtml());
  }
  function renderPatchCard() { setHtml($('#g-patch-body'), patchCardHtml()); }
  // folders: what each one holds right now, measured when the Game page opens (at most once a minute)
  const sinceTxt = (w, v) => v ? `${w} ${fmtWhen(v)}` : '';
  const FOLDER_STAT = {
    game: x => x.drive ? [`${fmtSize(x.free)} free`, 'on ' + x.drive] : ['', ''], mods: x => [plural(x.n, 'archive'), fmtSize(x.bytes)], scripts: x => [plural(x.n, 'script file'), fmtSize(x.bytes)],
    cet: x => [plural(x.n, 'mod folder'), sinceTxt('changed', x.newest)], red4ext: x => [plural(x.n, 'plugin'), sinceTxt('changed', x.newest)], tweaks: x => [plural(x.n, 'tweak file'), fmtSize(x.bytes)],
    saves: x => [plural(x.n, 'save'), sinceTxt('newest', x.newest)], config: x => ['', sinceTxt('changed', x.newest)], logs: x => [plural(x.n, 'log'), sinceTxt('newest', x.newest)],
    crashes: x => [x.n ? plural(x.n, 'report') : 'None', sinceTxt('newest', x.newest)], downloads: x => [plural(x.n, 'file'), fmtSize(x.bytes)],
  };
  function foldersHtml() {
    const F = S.folders, d = F && F.data;
    return `${F && F.error ? `<div class="err" style="margin-bottom:12px">${h(F.error)}</div>` : ''}<div class="fd-groups">${FOLDERS.map(([g, list]) => `<div class="fd-group"><div class="sub-label">${h(g)}</div><div class="fd-list">${list.map(([k, t, i, c, w]) => {
      const x = d && d[k], st = x && x.exists ? FOLDER_STAT[k](x) : null;
      const stat = !d ? (F && F.error ? '' : '<span class="spin"></span>') : x && !x.exists ? '<em>Not created yet</em>' : st ? `${st[0] ? `<b>${h(st[0])}</b>` : ''}${st[1] ? `<em>${h(st[1])}</em>` : ''}` : '';
      return `<button class="fd-row" data-act="open-loc" data-loc="${k}"${x && !x.exists ? ' disabled' : ''} title="${h(x ? x.path : 'Open ' + t)}"><span class="loc-ic ${c}">${ic(i)}</span><span class="fd-txt"><b>${h(t)}</b><span>${h(w)}</span>${x ? `<span class="mono-path">${h(x.show)}</span>` : ''}</span><span class="fd-stat">${stat}</span><span class="fd-go">${ic('ext')}</span></button>`;
    }).join('')}</div></div>`).join('')}</div>`;
  }
  async function loadFolders() {
    S.folders = Object.assign(S.folders || {}, { loading: true });
    try { S.folders = { data: await api('/api/folders'), at: Date.now() }; } catch (e) { S.folders = { error: e.message, at: Date.now() }; }
    setHtml($('#g-folders-body'), foldersHtml());
  }
  // turn off the mods with a native plugin that were not updated since the patch; remembered so they can come back on
  async function patchOff() {
    const names = [...new Set((outdatedIssues() || []).filter(i => i.risk === 'high').flatMap(i => arr(i.mods)))].filter(n => { const m = findItem(n); return m && m.on && !m.fw; });
    if (!names.length) return;
    if (!await ask({ title: `Turn off ${plural(names.length, 'mod')}?`, body: `Their native plugins were not updated since ${h(S.st.settings.patchLabel)} came out:<ul class="ask-list">${names.map(n => `<li>${h(n)}</li>`).join('')}</ul>Their files are set aside, not deleted. When they are updated, turn them back on from the Game page or the Library.`, ok: 'Turn them off' })) return;
    prefs.patchOff = { ver: S.st.settings.patchLabel, names: [...new Set(((prefs.patchOff && prefs.patchOff.ver === S.st.settings.patchLabel && prefs.patchOff.names) || []).concat(names))] };
    savePrefs();
    for (const n of names) await action({ op: 'disable', name: n });
    toast(`Turning off ${plural(names.length, 'mod')}`, 'Progress shows in the bar at the bottom.', '', 4000);
  }
  async function patchOn() {
    const names = ((prefs.patchOff && prefs.patchOff.names) || []).filter(n => stDis().some(d => d.name === n));
    for (const n of names) await action({ op: 'enable', name: n });
    prefs.patchOff = undefined; savePrefs();
    if (names.length) toast(`Turning ${plural(names.length, 'mod')} back on`, 'Progress shows in the bar at the bottom.', '', 4000);
  }
  function pageGame(el) {
    const st = S.st, g = st.game, s = st.settings, lt = launchSt(), L = S.launch, left = gameProcs().filter(x => x !== 'Cyberpunk2077');
    const state = g.missing ? ['bad', 'Not found in its folder'] : g.running ? ['run', 'Running'] : left.length ? ['warn', 'Closing'] : g.updatePending ? ['warn', 'Steam has an update pending'] : ['ok', 'Ready to play'];
    const last = lt && lt.start ? `<button class="gm-last" data-act="go" data-page="reports" title="Open the report of that launch"><span class="dot ${resultDot(lt.result)}"></span><span>Last launch ${h(fmtWhen(lt.start))}: ${h(resultWord(lt.result))}</span>${ic('fwd')}</button>` : '<span class="dim small">No launch recorded yet.</span>';
    el.innerHTML = `
      <header class="page-head"><div class="ph-top">
        <div><h1>Game</h1><p class="sub">Play, launch options and backups, the game version against your mods, programs that hook the game and its folders.</p></div>
        <div class="ph-actions">${killBtn(true)}<button class="btn primary" data-act="play"${g.running || g.missing ? ' disabled' : ''}>${ic('play')}${g.running ? 'Running' : 'Play'}</button><button class="btn icon-only" data-act="play-menu" title="Other ways to launch" aria-label="Other ways to launch">${ic('down')}</button></div>
      </div></header>
      <div class="page-body gm">
        <div class="card gm-hero"><div class="gm-top"><span class="gm-ic ${state[0]}">${ic('game')}</span>
          <div class="gm-txt"><b>Cyberpunk 2077${g.version ? ' ' + h(g.version) : ''}</b><span><span class="dot ${state[0] === 'ok' ? 'ok' : state[0]}"></span>${h(state[1])}${g.build ? ` &middot; build ${h(g.build)}` : ''}</span><span class="mono-path">${h(st.paths.game)}</span></div>
          <div class="gm-acts"><button class="btn sm ghost" data-act="steam" data-what="validate" title="Steam checks the game's own files and repairs damaged ones">${ic('shield')}Verify game files</button><button class="btn sm ghost" data-act="steam" data-what="page">${ic('ext')}Open in Steam</button></div></div>
          <div class="gm-foot">${last}</div></div>
        <div class="gm-grid">
          <section class="card" id="g-launch"><div class="card-head"><h3>${ic('play')} Launch</h3></div><div class="card-body" id="g-launch-body">${launchSettingsHtml(s)}</div></section>
          <section class="card" id="g-backups"><div class="card-head"><h3>${ic('history')} Saves and backups</h3><button class="btn sm" data-act="tool" data-tool="saves" title="Each save with its picture, grouped by playthrough">${ic('save')}Browse saves</button></div><div class="card-body">${backupSettingsHtml(s)}</div></section>
          <section class="card" id="g-patch"><div class="card-head"><h3>${ic('refresh')} Game version and your mods</h3></div><div class="card-body" id="g-patch-body">${patchCardHtml()}</div></section>
          <section class="card" id="g-overlays"><div class="card-head"><h3>${ic('eye')} Programs that hook the game</h3><button class="icon-btn" data-act="overlays-check" title="Check again" aria-label="Check again">${ic('refresh')}</button></div><div class="card-body" id="g-overlays-body">${overlayCardHtml()}</div></section>
        </div>
        <section class="card" id="g-folders"><div class="card-head"><h3>${ic('folder')} Folders</h3><span class="dim small">Click one to open it</span></div><div class="card-body" id="g-folders-body">${foldersHtml()}</div></section>
      </div>`;
    if (!L.data && !L.loading && !L.err) loadLaunch(false);
    if (!S.lib.compat && !S.lib.compatLoading) ensureCompat(false);
    if (!S.overlays || (!S.overlays.loading && Date.now() - (S.overlays.at || 0) > 60000)) loadOverlays();
    if (!S.steam || Date.now() - (S.steam.at || 0) > 60000) loadSteam();
    if (!S.folders || (!S.folders.loading && Date.now() - (S.folders.at || 0) > 60000)) loadFolders();
    if (!S.gf || (!S.gf.loading && (Date.now() - (S.gf.at || 0) > 60000 || S.gf.w !== (st.gameWatch ? st.gameWatch.at : null)))) loadGameFiles();
  }
  function backupSettingsHtml(s) {
    return srow('Automatic restore points', 'Before installs, removals and switches (one per batch), and after a launch that closes normally. Going back switches mods off or on and reinstalls older versions from Downloads.', ssw('autoRestore', s.autoRestore !== false, 'Automatic restore points'))
      + srow('Copy saves before changed launches', 'When the mods changed since the last copy, cpmods copies your newest saves before the game starts. Copies only: saves are never moved.', ssw('saveBackup', s.saveBackup !== false, 'Copy saves before changed launches'))
      + srow('Copy saves and settings after playing', 'When the game closes, cpmods copies your manual saves and your newest save, and your settings (the mods\' and the game\'s own: graphics, FOV, keys), when they changed. The newest 10 copies of each are kept.', ssw('exitBackup', s.exitBackup !== false, 'Copy saves and settings after playing'))
      + srow('Save copies to keep', 'Older copies are deleted from cpmods\' backup folder.', `<select data-setsel="saveKeep" aria-label="Save copies to keep">${opt([3, 5, 10, 20].map(n => [String(n), String(n)]), String(s.saveKeep || 5))}</select>`)
      + `<div class="toolbar sx-foot"><button class="btn sm" data-act="tool" data-tool="backups">${ic('history')}Open backups</button><button class="btn sm ghost" data-act="bk-point">${ic('plus')}Make a restore point now</button><button class="btn sm ghost" data-act="bk-saves-now">${ic('save')}Copy my saves now</button></div>`;
  }
  // the Game page opened at one of its cards (from the play menu, Settings...)
  function openGameAt(k) {
    go('game');
    const el = $('#g-' + k);
    if (el) el.scrollIntoView({ block: 'start' });
  }
  // Steam launch options offered with a switch: only ones found in the game's files and described on the RED Modding wiki
  const LAUNCH_OPTS = [
    { a: '--launcher-skip', g: 'start', rec: true, t: 'Skip the CD Projekt launcher', d: 'Starts the game right away instead of opening the REDlauncher window first.' },
    { a: '-skipStartScreen', g: 'start', t: 'Skip the start screen', d: 'Skips the "Breaching" screen where you press a key before the main menu. If a Phantom Liberty reward does not show up in the game, turn this off for one launch.' },
    { a: '-modded', g: 'mods', t: 'Load REDmod mods', d: 'Builds and loads the mods in the game\'s mods folder (REDmod) at start, which adds a few seconds.' },
    { a: '-gpuFlag noOpacityMicromap', g: 'fix', t: 'No opacity micromaps', d: 'Opacity micromaps speed up ray tracing through see-through surfaces such as leaves and fences. Turning them off can stop GPU crashes ("device removed") with ray or path tracing, at some cost in fps.' },
    { a: '-gpuFlag noAsync', g: 'fix', t: 'No async compute', d: 'The graphics card stops running some work side by side. Can stop GPU hangs and crashes; usually costs a few fps.' },
    { a: '-gpuFlag noRayTracing', g: 'fix', t: 'No ray tracing at all', d: 'Turns ray and path tracing off completely, whatever the graphics settings say. A quick way to find out whether a crash comes from ray tracing.' },
    { a: '-gpuFlag forceAftermath', g: 'fix', t: 'Write a GPU crash log', d: 'On NVIDIA cards the game writes a log of what the GPU was doing when it crashes (Aftermath), which crash tools and modders can read. Costs a little speed.' },
  ];
  const LAUNCH_GROUPS = [['start', 'Starting the game'], ['mods', 'Mods'], ['fix', 'Crash fixes and tests']];
  // Steam's text split into the switches above and the rest as typed; anything up to %command% stays in front
  function splitLaunch(v) {
    v = String(v || '');
    const i = v.indexOf('%command%'), pre = i >= 0 ? v.slice(0, i + 9).trim() : '', toks = (i >= 0 ? v.slice(i + 9) : v).match(/"[^"]*"|\S+/g) || [], on = new Set(), other = [];
    for (let k = 0; k < toks.length; k++) {
      const two = toks[k] + ' ' + (toks[k + 1] || ''), o = LAUNCH_OPTS.find(x => x.a === toks[k] || x.a === two);
      if (!o) other.push(toks[k]);
      else { on.add(o.a); if (o.a === two) k++; }
    }
    return { pre, on, other: other.join(' ') };
  }
  const joinLaunch = d => [d.pre, ...LAUNCH_OPTS.filter(o => d.on.has(o.a)).map(o => o.a), String(d.other || '').trim()].filter(Boolean).join(' ');
  async function loadSteam() {
    try { S.steam = Object.assign(await api('/api/steam'), { at: Date.now() }); } catch (e) { S.steam = { error: e.message, at: Date.now() }; }
    if (S.page === 'game' && S.st) setHtml($('#g-launch-body'), launchSettingsHtml(S.st.settings));
    // a draft with no change, or the one just saved, follows what Steam has now; one being edited stays (and is not redrawn while typed in)
    const p = S.pane, o = S.steam.options, same = v => joinLaunch(p.draft) === joinLaunch(splitLaunch(v));
    if (p && p.kind === 'launchopts' && !(typing() && $('#pane').contains(document.activeElement))) { if (p.draft && !p.saving && (same(p.base) || (o && same(o.value)))) p.draft = null; renderPane(); }
  }
  function launchSettingsHtml(s) {
    const mode = s.launchMode === 'direct' ? 'direct' : 'steam', st = S.steam, o = st && st.options, d = o ? splitLaunch(o.value) : null;
    const chips = !st ? '<span class="dim small"><span class="spin"></span> Reading Steam\'s settings...</span>' : !o ? `<span class="dim small">${h(st.error || 'Steam\'s settings were not found.')}</span>`
      : d.on.size || d.other || d.pre ? [d.pre ? `<span class="lo-chip raw" title="Steam runs this in front of the game">${h(d.pre)}</span>` : '', ...LAUNCH_OPTS.filter(x => d.on.has(x.a)).map(x => `<span class="lo-chip" title="${h(x.a)}">${h(x.t)}</span>`), d.other ? `<span class="lo-chip raw" title="Options you typed in Steam">${h(d.other)}</span>` : ''].join('') : '<span class="dim small">None set.</span>';
    return srow('How the game starts', mode === 'steam' ? 'Through Steam, like its Play button. Recommended: playtime, cloud saves and the Steam overlay work.' : 'cpmods starts Cyberpunk2077.exe itself and Steam opens in the background. For when Play in Steam does nothing.',
      `<div class="seg" role="group" aria-label="How the game starts">${segBtn('launch-mode', mode, 'steam', 'Through Steam', 'Steam starts the game')}${segBtn('launch-mode', mode, 'direct', 'Directly', 'cpmods starts Cyberpunk2077.exe')}</div>`)
      + `<div class="setting lo-set"><div class="setting-text"><b>Launch options</b><span>Extra switches the game starts with, kept in Steam and used both ways. Choose from the ones known to work, each explained.</span><div class="lo-chips">${chips}</div></div><button class="btn sm" data-act="tool" data-tool="launchopts"${o ? '' : ' disabled'}>${ic('gear')}Choose</button></div>`
      + srow('Report when the game closes', 'A short note when the game closes: whether it crashed and whether every mod loaded, with a link to the full report. Off: the report is still on the Reports page.', ssw('reportOnExit', s.reportOnExit !== false, 'Report when the game closes'))
      + srow('Warn before launching', 'Play asks first when the compatibility check found a problem likely to crash the game, such as a missing requirement.', ssw('warnRisk', s.warnRisk !== false, 'Warn before launching'));
  }
  // one switch per known option, the rest as typed, and what Steam gets; saving closes a running Steam for a moment
  function launchOptsPane(p) {
    const st = S.steam, head = paneHead('Launch options');
    if (!st) return head + '<div class="pane-body"><span class="spin"></span> Reading Steam\'s settings...</div>';
    if (st.error || !st.options) return head + `<div class="pane-body"><div class="err">${h(st.error || 'Steam\'s settings were not found. Start Steam once and sign in, then try again.')}</div></div>`;
    if (!p.draft) { p.draft = splitLaunch(st.options.value); p.base = st.options.value; }
    const d = p.draft, rm = +st.redmod || 0;
    const note = o => o.a === '-modded' ? ` <b>${rm ? `You have ${plural(rm, 'REDmod mod')}: keep it on.` : 'You have no REDmod mods, so it only slows the start.'}</b>` : '';
    const rows = LAUNCH_GROUPS.map(([g, t]) => `<div class="sub-label">${h(t)}</div>` + LAUNCH_OPTS.filter(o => o.g === g).map(o => `<div class="setting lo-opt"><div class="setting-text"><b>${h(o.t)}${o.rec ? ' <span class="pill ok">Recommended</span>' : ''}</b><span>${h(o.d)}${note(o)}</span><code class="lo-arg">${h(o.a)}</code></div><label class="switch"><input type="checkbox" data-lo="${h(o.a)}"${d.on.has(o.a) ? ' checked' : ''} aria-label="${h(o.t)}"><span></span></label></div>`).join('')).join('');
    return head + `<div class="pane-body lo-pane"><h2>Launch options</h2><p class="muted" style="margin:0 0 14px">Switches Cyberpunk 2077 starts with. cpmods keeps them in Steam (game Properties, General), so they count through Steam and when cpmods starts the game directly. A change counts from the next launch.</p>
      ${rows}<div class="sub-label">Other options</div><input type="text" id="lo-other" value="${h(d.other)}" placeholder="As you would type them in Steam" spellcheck="false" autocomplete="off" aria-label="Other launch options">
      <p class="dim small" style="margin:6px 0 0">Passed as typed. The <button class="link-btn" data-act="open-url" data-url="https://wiki.redmodding.org/cyberpunk-2077-modding/for-mod-users/users-modding-cyberpunk-2077/the-cyberpunk-2077-game-directory/launch-parameters">RED Modding wiki</button> lists more, but warns that many do nothing.</p>
      <div id="lo-foot">${launchOptsFoot(p)}</div></div>`;
  }
  function launchOptsFoot(p) {
    const st = S.steam, d = p.draft, val = joinLaunch(d), was = joinLaunch(splitLaunch(st.options.value)), changed = val !== was, run = S.st.game.running;
    return `<div class="lo-prev"><span class="dim small">Steam gets</span><code>${val ? h(val) : '(nothing)'}</code></div>
      ${run ? callout('warn', 'Close the game first: Steam reads launch options when the game starts.') : st.running && changed ? callout('info', 'Steam is open: it closes for a few seconds while cpmods saves, then opens again. Steam keeps its own copy of these options and would write it back otherwise.') : ''}
      <div class="toolbar" style="margin-top:12px"><button class="btn primary" data-act="lo-save"${changed && !run && !p.saving ? '' : ' disabled'}>${p.saving ? '<span class="spin"></span>Saving' : 'Save in Steam'}</button><button class="btn ghost" data-act="lo-reset"${changed && !p.saving ? '' : ' disabled'}>Undo changes</button></div>`;
  }
  async function launchSave() {
    const p = S.pane, st = S.steam;
    if (!p || p.kind !== 'launchopts' || !p.draft || !st || !st.options) return;
    // asked now: Steam may have started or closed since the panel read it
    const running = await api('/api/steam').then(r => r.running, () => st.running);
    if (running && !await ask({ title: 'Close Steam for a moment?', body: 'Steam reads launch options when it starts and writes its own copy when it closes. cpmods closes Steam, saves the options and opens Steam again: you show as offline for a few seconds.', ok: 'Close Steam and save' })) return;
    p.saving = true; renderPane();
    try { await api('/api/steam', { value: joinLaunch(p.draft) }); await refreshState(); }
    catch (e) { p.saving = false; renderPane(); toast('Could not save', e.message, 'bad', 10000); }
  }
  function bisectCard() {
    const bs = S.st.bisect;
    if (!bs || !bs.active) return '';
    const busy = S.st.jobs.some(j => j.kind === 'bisect' && j.status === 'running'), run = S.st.game.running;
    const lt = launchSt(), since = lt && lt.start && toDate(lt.start) > toDate(bs.stepAt);
    const guess = since && !run ? (lt.result === 'crash' || lt.result === 'ended' ? 'problem' : lt.result === 'clean' ? 'ok' : null) : null;
    if (bs.phase === 'done') {
      const msg = bs.outcome === 'found' ? `<b>Found it: ${h(bs.culprit)}.</b> It is off and everything else is back on. Keep it off and look for an update, or tell its author what happens.`
        : bs.outcome === 'notInScope' ? '<b>It is not one of these mods.</b> The problem happened even with all of them off. It may come from a framework, another mod, or the game itself.'
          : '<b>The answers do not point to a single mod.</b> The problem may need two mods together, or it does not happen every time.';
      return `<div class="card bisect"><div class="card-head"><h3>${ic('bug')} Troubleshooting finished</h3></div><div class="card-body">${callout(bs.outcome === 'found' ? 'ok' : 'warn', msg)}
        <div class="toolbar" style="margin-top:12px">${bs.outcome === 'found' ? `<button class="btn primary" data-act="bisect-stop" data-keep="1"${busy ? ' disabled' : ''}>Keep it off and finish</button>` : ''}<button class="btn" data-act="bisect-stop"${busy ? ' disabled' : ''}>Turn everything back on</button>${bs.outcome === 'found' ? `<button class="btn ghost" data-act="lib-open" data-name="${h(bs.culprit)}">Open ${h(bs.culprit)}</button>` : ''}</div>${bisectHistory(bs)}</div></div>`;
    }
    const left = (bs.suspects || []).length, more = Math.ceil(Math.log2(Math.max(1, left))) + (bs.phase === 'verify' ? 1 : 0), off = bs.off || [];
    return `<div class="card bisect"><div class="card-head"><h3>${ic('bug')} Troubleshooting, round ${+bs.round}</h3><span class="dim small">${plural(left, 'mod')} still suspected, about ${more} more launch${more === 1 ? '' : 'es'}</span></div><div class="card-body">
      <ol class="steps"><li><b>Launch the game</b> and do what made the problem happen (load the save, open the menu...).</li><li><b>Close the game</b> or let it crash, then answer below.</li></ol>
      ${bs.phase === 'verify' ? callout('info', `For this first launch all ${plural(left, 'suspected mod')} are off. If the problem still happens, it is not one of them.`) : callout('info', `Right now <b>${plural(off.length, 'suspected mod')}</b> ${off.length === 1 ? 'is' : 'are'} off and <b>${plural((bs.testing || []).length, 'mod')}</b> ${(bs.testing || []).length === 1 ? 'is' : 'are'} being tested.`)}
      ${guess ? callout(guess === 'ok' ? 'ok' : 'warn', `Your launch at ${h(fmtTime(lt.start))} ${guess === 'ok' ? 'closed normally' : lt.result === 'crash' ? 'crashed' : 'stopped without closing normally'}.`) : ''}
      ${(bs.errors || []).length ? callout('bad', 'Some mods could not be switched: ' + h(bs.errors.join('; '))) : ''}
      <div class="toolbar" style="margin-top:12px"><button class="btn" data-act="play"${run || busy ? ' disabled' : ''}>${ic('play')}Play</button><span class="spacer"></span>
        <button class="btn${guess === 'ok' ? ' primary' : ''}" data-act="bisect-result" data-ok="1"${busy || run ? ' disabled' : ''}>${ic('check')}It worked</button>
        <button class="btn${guess === 'problem' ? ' primary' : ' danger'}" data-act="bisect-result" data-ok="0"${busy || run ? ' disabled' : ''}>${ic('alert')}The problem happened</button></div>
      ${busy ? '<div class="helper"><span class="spin"></span> Switching mods; progress shows in the bar at the bottom.</div>' : ''}
      <details class="old" style="margin-top:12px"><summary>Mods off right now (${off.length})</summary><div class="mchips" style="margin-top:8px">${off.map(n => `<span class="mchip static">${h(n)}</span>`).join('')}</div></details>
      ${bisectHistory(bs)}
      <div class="toolbar" style="margin-top:10px"><button class="btn sm ghost" data-act="bisect-stop"${busy ? ' disabled' : ''}>Stop and turn everything back on</button></div></div></div>`;
  }
  function bisectHistory(bs) {
    const hist = bs.history || [];
    if (!hist.length) return '';
    return `<div class="sub-label" style="margin-top:16px">Answers so far</div><div class="card"><div class="list">${hist.map(x => `<div class="li"><span class="pill ${x.result === 'ok' ? 'ok' : 'bad'}">${x.result === 'ok' ? 'Worked' : 'Problem'}</span><div class="li-main"><div class="li-sub"><span>Round ${+x.round}: ${x.phase === 'verify' ? 'all suspects off' : `${plural((x.on || []).length, 'mod')} back on, ${plural((x.off || []).length, 'mod')} off`}</span><span>${h(fmtTime(x.at))}</span></div></div></div>`).join('')}</div></div>`;
  }

  // ---------- performance card: settings with memory estimates, live numbers from the server ----------
  const fmtMb = mb => mb >= 10 ? Math.round(mb) + ' MB' : (Math.round(mb * 10) / 10) + ' MB';
  function perfNowHtml() {
    const m = S.perfNow, st = IMG.stats(), mb = b => fmtMb(b / 1048576);
    if (!m) return '<span class="spin"></span><span>Measuring...</span>';
    if (m.error) return `<span class="err">${h(m.error)}</span>`;
    // "in use" = Task Manager's Memory column; "reserved" = committed memory Windows can page out
    const one = (name, x) => x ? `<span>${name} <b>${mb(x.ram || x.private)}</b> <span class="dim">in use, ${mb(x.private)} reserved</span></span>` : `<span>${name} <b>?</b> <span class="dim">(measured in the built-in window only)</span></span>`;
    return one('Window', m.window) + one('Server', m.server) + `<span>Pictures <b>${st.n}</b> <span class="dim">loaded</span></span>${m.lean ? '<span class="pill ok">Light mode on</span>' : ''}`;
  }
  async function loadPerfNow() {
    try { S.perfNow = await api('/api/perf'); } catch (e) { S.perfNow = { error: e.message }; }
    const el = $('#perf-now');
    if (el) el.innerHTML = perfNowHtml();
  }
  // Logitech onboard profile while playing: the server switches when the game starts and puts the previous one back after.
  // perf.mouse is what the server reads (0 = off); perf.mouseLast keeps the chosen profile while it is off
  const mouseSuggest = () => { const m = S.mouse, ps = m && m.found ? arr(m.profiles) : [], p = ps.find(x => x.on && x.n !== m.current) || ps[0]; return p ? p.n : 2; };
  function mouseHtml() {
    const P = perf(), m = S.mouse, found = m && m.found ? arr(m.profiles) : null, on = P.mouse > 0, pick = P.mouse || P.mouseLast || mouseSuggest();
    const list = (found || [1, 2, 3, 4, 5].map(n => ({ n, on: true }))).map(p => [p.n, `Profile ${p.n}${p.hz ? ` · ${p.hz} Hz` : ''}${p.on ? '' : ' (off on the mouse)'}`]);
    if (!list.some(x => x[0] === pick)) list.push([pick, `Profile ${pick} (not on this mouse)`]);
    const cur = found && found.find(p => p.n === m.current);
    const now = !m ? '<span class="spin"></span><span>Looking for the mouse...</span>'
      : m.error ? `<span class="dim">${h(m.error)}</span>`
        : !m.found ? '<span class="dim">No Logitech mouse with onboard profiles answered. Wired or wireless both work; a sleeping mouse wakes when moved.</span>'
          : `<span>${h(m.name || 'Logitech mouse')}: <b>profile ${m.current}</b> <span class="dim">active${cur && cur.hz ? `, ${cur.hz} Hz` : ''}</span></span>${m.onboard ? '' : '<span class="pill warn">Software mode: G HUB controls it</span>'}`;
    return `<div class="setting"><div class="setting-text"><b>Mouse profile while playing</b><span>For Logitech mice with onboard profiles (Onboard Memory Manager or G HUB). When the game starts, cpmods switches to the profile you pick, for example one with a lower polling rate if 8000 Hz drops your fps. The profile that was active comes back when the game closes.</span></div>
      <div class="mouse-ctl"><select data-perf="mouse" aria-label="Profile while playing"${on ? '' : ' disabled'}>${opt(list, pick)}</select><label class="switch"><input type="checkbox" data-perf="mouseOn"${on ? ' checked' : ''} aria-label="Mouse profile while playing"><span></span></label></div></div>
      <div class="perf-now">${now}<button class="link-btn small" data-act="mouse-refresh">Check again</button></div>`;
  }
  // a redraw while a lookup runs must not start another (a mouse that is off takes about 4 s to rule out)
  let mouseBusy = false;
  async function loadMouse() {
    mouseBusy = true;
    try { S.mouse = await api('/api/mouse'); } catch (e) { S.mouse = { error: e.message }; } finally { mouseBusy = false; }
    const el = $('#mouse-set');
    if (el) el.innerHTML = mouseHtml();
  }
  // compact rows; the measured memory numbers behind each choice show on request
  function perfHtml() {
    const P = perf(), info = prefs.perfInfo === true, gal = n => n ? PIC_MB.full + (n - 1) * PIC_MB.small : 0;
    const sel = (key, label, list) => `<select data-perf="${key}" aria-label="${h(label)}">${opt(list, P[key])}</select>`;
    const sw = (key, label) => `<label class="switch"><input type="checkbox" data-perf="${key}"${P[key] ? ' checked' : ''} aria-label="${h(label)}"><span></span></label>`;
    const row = (title, text, est, ctl) => `<div class="setting"><div class="setting-text"><b>${title}</b><span>${text}</span>${info && est ? `<em class="perf-est">${est}</em>` : ''}</div>${ctl}</div>`;
    return `<div class="sub-label">Memory</div><div class="perf-now" id="perf-now">${perfNowHtml()}</div>
      <div class="toolbar perf-tools"><button class="btn sm" data-act="perf-free">Free memory now</button><button class="btn sm ghost" data-act="perf-refresh">Measure again</button><span class="spacer"></span><button class="link-btn small" data-act="perf-info" aria-pressed="${info}">${info ? 'Hide memory numbers' : 'Show memory numbers'}</button></div>
      <div class="sub-label">Pictures</div>
      <div class="set-grid">
      ${row('Tile pictures', 'On Discover and Collections.', `About 20 on screen: large ${fmtMb(20 * PIC_MB.large)}, small ${fmtMb(20 * PIC_MB.small)}.`, sel('pics', 'Tile pictures', [['large', 'Large'], ['small', 'Small'], ['off', 'Off']]))}
      ${row('Kept loaded', 'Far-off pictures unload above this.', 'Matters for big description pictures (2 to 8 MB each).', sel('maxPics', 'Pictures kept loaded', [[24, '24'], [48, '48'], [96, '96'], [160, '160'], [0, 'No limit']]))}
      ${row('Mod gallery', 'Pictures in a mod\'s details.', `One open mod: about ${fmtMb(gal(P.galMax))}.`, sel('galMax', 'Mod gallery pictures', [[0, 'Off'], [4, '4'], [8, '8'], [12, '12'], [20, '20'], [40, '40']]))}
      ${row('Video previews', 'YouTube pictures in the gallery.', `About ${fmtMb(PIC_MB.ytSmall)} each, ${fmtMb(PIC_MB.yt)} shown big.`, sel('vidMax', 'Video previews', [[0, 'Off'], [1, '1'], [2, '2'], [4, '4'], [8, '8']]))}
      ${row('In descriptions', 'Off shows a "Show picture" link.', 'Full size, usually 2 to 8 MB each.', sw('descPics', 'Pictures in descriptions'))}
      </div>
      <div class="sub-label">Window</div>
      <div class="set-grid">
      ${row('Effects', 'Blurred backdrops, loading animations.', 'Off saves a little graphics and CPU work.', sw('fx', 'Effects'))}
      ${row('App window', 'Built-in (part of Windows) or your browser. Next start.', '', sel('window', 'App window', [['app', 'Built-in'], ['browser', 'My browser']]))}
      ${row('Graphics card', 'Off draws the window with the CPU. While the game runs, light mode does that anyway.', GPU_NOTE, sw('gpu', 'Use the graphics card for the window'))}
      ${row('Close the page when minimized', 'The window keeps only its frame while minimized and reloads the page when you bring it back (about 1 s).', 'Measured: about 300 MB (the page and graphics processes of the window) are freed until you restore it.', sel('park', 'Close the page when minimized', [['off', 'Never'], ['game', 'While the game runs'], [1, 'After 1 minute'], [10, 'After 10 minutes'], [30, 'After 30 minutes']]))}
      ${row('Skip off-screen rows', 'Long lists draw only what is on screen.', 'Faster scrolling and opening of long lists; scroll bars may move a little while scrolling.', sw('cv', 'Skip off-screen rows'))}
      </div>`;
  }
  const GPU_NOTE = 'Measured off: 15 to 30 MB less in use, 150 to 350 MB less reserved, no graphics memory (100 to 300 MB with it on), but scrolling a big window takes several times more CPU.';
  // disk space: mods in the game folder, cpmods' own data, free space, and what a cleanup can delete safely
  function diskHtml() {
    const d = S.disk;
    if (!d) return '<div class="perf-now"><span class="spin"></span><span>Measuring...</span></div>';
    if (d.error) return `<div class="err">${h(d.error)}</div>`;
    const x = d.data, parts = [['Downloads', x.downloads, 'Archives kept so mods can be turned off and on, updated back or reinstalled'], ['Save copies', x.saves, `${plural(d.saveCopies, 'copy', 'copies')} of your saves`], ['App data', x.app, 'Window cache, settings, logs'],
      ['Replaced game files', x.backup, 'Originals of game files that mods replaced; they go back when you remove the mod'], ['Mod settings backups', x.settings, ''], ['Mods set aside', x.parked, 'Files of turned-off mods that were installed before cpmods'], ['Temporary files', x.tmp, 'Left by interrupted installs']].filter(p => p[1].bytes > 0);
    const total = parts.reduce((s, p) => s + p[1].bytes, 0), top = Math.max(1, ...parts.map(p => p[1].bytes));
    const bar = (b, max) => `<span class="du-bar"><i style="width:${Math.max(1.5, b / max * 100).toFixed(1)}%"></i></span>`;
    const sp = d.spare, free = sp.free.length + (x.tmp.bytes ? 1 : 0);
    const drives = (d.drives || []).map(v => `<span>${h(v.name)} <b>${fmtSize(v.free)}</b> <span class="dim">free of ${fmtSize(v.total)}${v.game && v.cpmods ? ' (game and cpmods)' : v.game ? ' (game)' : ' (cpmods)'}</span></span>`).join('');
    return `<div class="du">
        <div class="du-head"><span><b>${fmtSize(d.mods.bytes)}</b> in the game folder for ${plural(d.mods.count, 'mod')}</span><span class="dim small">Largest: ${d.mods.top.filter(m => m.bytes).map(m => `${h(m.name)} ${fmtSize(m.bytes)}`).join(', ') || 'none'}</span></div>
        <div class="du-head"><span><b>${fmtSize(total)}</b> used by cpmods itself</span></div>
        <div class="du-list">${parts.map(([l, u, t]) => `<div class="du-row"${t ? ` title="${h(t)}"` : ''}><span class="du-l">${h(l)}</span>${bar(u.bytes, top)}<span class="du-n">${fmtSize(u.bytes)}</span></div>`).join('')}</div>
        <div class="perf-now du-drives">${drives}</div>
        <div class="du-clean">${free || sp.old.length ? `<span>${sp.free.length ? `<b>${plural(sp.free.length, 'download')}</b> (${fmtSize(sp.freeBytes)}) no mod uses any more.` : 'Every download is used by a mod.'}${sp.old.length ? ` ${plural(sp.old.length, 'older version')} (${fmtSize(sp.oldBytes)}) kept for going back.` : ''}</span><button class="btn sm" data-act="disk-clean">Free space...</button>` : '<span class="dim small">Nothing to clean up: every download belongs to a mod.</span>'}<button class="btn sm ghost" data-act="disk-refresh">Measure again</button></div>
      </div>`;
  }
  let diskBusy = false;
  async function loadDisk() {
    diskBusy = true;
    try { S.disk = await api('/api/storage'); } catch (e) { S.disk = { error: e.message }; } finally { diskBusy = false; }
    const el = $('#disk-now');
    if (el) el.innerHTML = diskHtml();
  }
  async function diskClean() {
    const sp = S.disk && S.disk.spare;
    if (!sp) return;
    const list = sp.free.slice(0, 8).map(f => `<li>${h(f.file)} <span class="dim">${fmtSize(f.size)}</span></li>`).join('') + (sp.free.length > 8 ? `<li class="dim">and ${sp.free.length - 8} more</li>` : '');
    const body = `${sp.free.length ? `These downloads are not used by any mod (installed, off or waiting) or restore point:<ul class="ask-list">${list}</ul>` : 'No download is unused right now.'}
      ${sp.old.length ? `<label class="check-row"><input type="checkbox" class="check" data-pick="old"> <span>Also delete ${plural(sp.old.length, 'older version')} (${fmtSize(sp.oldBytes)}) kept for going back (by restore points, or as a mod's previous download). Going back can then not bring those versions back.</span></label>` : ''}
      <p class="dim small">Temporary files left by interrupted installs go too. Mods, saves and backups are not touched.</p>`;
    const r = await choose({ title: 'Free disk space?', body, options: [{ v: 'go', label: 'Delete', kind: 'danger' }] });
    if (!r) return;
    try { await api('/api/storage', { op: 'clean', old: r.picked.includes('old') }); toast('Freeing disk space', 'Progress shows in the bar at the bottom.', '', 3000); }
    catch (e) { toast('Could not clean up', e.message, 'bad', 8000); }
  }

  // ---------- settings: one collapsible section per topic; the closed header still shows the current values ----------
  // ---------- updates of cpmods itself (an installed copy; a git copy says it does not update) ----------
  function updateHtml() {
    const u = S.update, v = S.st.version || '?';
    const text = !u ? 'Checking GitHub for a newer version...'
      : u.error ? `Could not check GitHub: ${h(u.error)}`
        : !u.can ? 'This copy does not update itself: it is a developer copy (git), or it was installed before cpmods 1.10. Install.cmd from the latest release sets up a copy that does.'
          : u.newer ? `Version ${h(u.latest)} is out. You choose when to install it; cpmods closes and opens again, your mods and settings stay.`
            : 'Up to date. cpmods checks GitHub when it starts.';
    const ctl = !u ? '<span class="spin"></span>' : u.newer ? `<button class="btn sm primary" data-act="app-update">Update to ${h(u.latest)}</button>` : u.can || u.error ? '<button class="btn sm ghost" data-act="app-update-check">Check again</button>' : '';
    return srow(`cpmods ${h(v)}`, text, ctl);
  }
  async function loadUpdate(fresh) {
    try { S.update = await api('/api/update' + (fresh ? '?fresh=1' : '')); } catch (e) { S.update = { error: e.message }; }
    renderBanner();
    const el = $('#upd-set');
    if (el) el.innerHTML = updateHtml();
  }
  // release notes (GitHub markdown): paragraphs, "- **Title.** text" bullets, ## headings, `code`, **bold**, [links](https://...)
  function mdHtml(md) {
    const inl = s => h(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
    const out = [], li = [], par = [];
    const item = x => { const m = /^\*\*(.+?)\*\*\s*(.*)$/.exec(x); return m ? `<li><b class="li-h">${inl(m[1].replace(/[.:]$/, ''))}</b>${m[2] ? `<span>${inl(m[2])}</span>` : ''}</li>` : `<li><span>${inl(x)}</span></li>`; };
    const flush = () => { if (par.length) out.push(`<p>${inl(par.join(' '))}</p>`); if (li.length) out.push(`<ul>${li.map(item).join('')}</ul>`); par.length = li.length = 0; };
    for (const raw of String(md || '').replace(/\r/g, '').split('\n')) {
      const l = raw.trim(), b = /^[-*+]\s+(.*)$/.exec(l), hd = /^#{1,6}\s+(.*)$/.exec(l);
      if (!l) flush();
      else if (hd) { flush(); out.push(`<h4>${inl(hd[1])}</h4>`); }
      else if (b) { if (par.length) flush(); li.push(b[1]); }
      else if (li.length && /^\s/.test(raw)) li[li.length - 1] += ' ' + l;
      else { if (li.length) flush(); par.push(l); }
    }
    flush();
    return out.join('');
  }
  // the update window: what changed in every version since yours, newest first (older ones folded)
  function updateDialog(u) {
    return new Promise(res => {
      const m = $('#modal'), list = (u.history && u.history.length ? u.history : [{ v: u.latest, date: u.date, notes: u.notes }]).filter(x => x && x.v);
      const ver = (x, i) => {
        const body = mdHtml(x.notes) || '<p class="dim">No notes for this version.</p>', head = `<span class="ver new">${h(x.v)}</span>${x.date ? `<span class="dim small">${h(fmtDate(x.date))}</span>` : ''}`;
        return i ? `<details class="upd-ver older"><summary>${head}<span class="spacer"></span><span class="dim small">What changed</span></summary>${body}</details>`
          : `<section class="upd-ver"><div class="upd-vh">${head}${list.length > 1 ? '<span class="pill info">newest</span>' : ''}</div>${body}</section>`;
      };
      m.innerHTML = `<div class="modal-card upd-card" role="dialog" aria-modal="true" aria-labelledby="upd-t">
        <div class="upd-hero"><span class="upd-badge">${ic('dl')}</span><div class="upd-ht"><span class="upd-kicker">Update available</span><h3 id="upd-t">cpmods ${h(u.latest)}</h3>
          <div class="upd-vers"><span class="ver old" title="Your version">${h(u.current || '?')}</span>${ic('fwd')}<span class="ver new">${h(u.latest)}</span>${u.date ? `<span class="dim small">released ${h(fmtDate(u.date))}</span>` : ''}${list.length > 1 ? `<span class="pill">${list.length} versions since yours</span>` : ''}</div></div></div>
        <div class="upd-body">${list.map(ver).join('')}</div>
        <div class="upd-facts"><span>${ic('shield')}Checked against its checksum first</span><span>${ic('check')}Mods, downloads and settings stay</span><span>${ic('refresh')}Closes and opens again by itself</span></div>
        <div class="modal-actions">${u.page ? `<a class="btn ghost" href="${h(u.page)}">${ic('ext')}Release page</a>` : ''}<span class="spacer"></span><button class="btn ghost" data-m="0">Later</button><button class="btn primary" data-m="1">${ic('dl')}Update now</button></div></div>`;
      m.hidden = false;
      const done = v => { m.hidden = true; m.innerHTML = ''; document.removeEventListener('keydown', kd, true); m.onclick = null; res(v); };
      const kd = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } };
      document.addEventListener('keydown', kd, true);
      m.onclick = e => { const b = e.target.closest('[data-m]'); if (b) done(b.dataset.m === '1'); else if (e.target === m) done(false); };
      m.querySelector('[data-m="1"]').focus();
    });
  }
  async function appUpdate() {
    const u = S.update;
    if (!u || !u.newer) return;
    if (!await updateDialog(u)) return;
    try { await api('/api/update', {}); toast('Updating cpmods', 'It closes and opens again by itself in a few seconds.', '', 20000); }
    catch (e) { toast('Could not update', e.message, 'bad', 10000); }
  }

  // kw: words the settings search finds a whole section by, besides its name and what it shows
  const SECTIONS = [
    { k: 'downloads', t: 'Downloads and installs', i: 'downloads', kw: 'conflict overwrite queue browser links' },
    { k: 'play', t: 'While you play', i: 'game', kw: 'game lean light mouse logitech dpi polling hz profile' },
    { k: 'look', t: 'Appearance', i: 'palette', kw: 'theme colour accent dark light layout text size zoom font navigation top bar sidebar color strength vivid subtle' },
    { k: 'perf', t: 'Memory and window', i: 'gauge', kw: 'ram performance speed images pictures gpu graphics' },
    { k: 'disk', t: 'Disk space', i: 'box', kw: 'storage free clean delete downloads backups' },
    { k: 'nexus', t: 'Nexus account', i: 'key2', kw: 'login nxm api' },
    { k: 'share', t: 'Share with friends', i: 'share', kw: 'export friend zip' },
    { k: 'app', t: 'App', i: 'gear', kw: 'update version beta quit log' },
  ];
  // the section shown on the right; 'mouse' was a section of its own before 1.18
  const setTab = () => { const k = prefs.setTab === 'mouse' ? 'play' : prefs.setTab; return SECTIONS.some(x => x.k === k) ? k : 'downloads'; };
  const srow = (title, text, ctl) => `<div class="setting"><div class="setting-text"><b>${title}</b><span>${text}</span></div>${ctl}</div>`;
  const ssw = (key, on, label) => `<label class="switch"><input type="checkbox" data-setting="${key}"${on ? ' checked' : ''} aria-label="${h(label)}"><span></span></label>`;
  function sectionSummary(k) {
    const st = S.st, s = st.settings, P = perf(), th = THEMES.find(x => x.id === themeId()), bg = BGS.find(x => x.id === bgId());
    const parts = {
      downloads: [s.autoInstall ? 'Installs when downloaded' : 'Installs when you choose', s.askOverwrite !== false ? 'asks when two mods share a file' : 'last installed mod wins shared files', s.browser ? 'links in ' + browserName() : 'links in your default browser'],
      look: [th.name, bg.id === 'match' ? 'matching background' : bg.name.toLowerCase() + ' background', lookOf('nav') === 'top' ? 'top bar' : '', lookOf('zoom') !== 1 ? 'text ' + Math.round(lookOf('zoom') * 100) + '%' : '', lookOf('tint') !== 'normal' ? lookOf('tint') + ' colors' : ''],
      play: [P.lean ? 'Lighter while playing' : 'Same while playing', P.mouse ? `mouse profile ${P.mouse}` : 'mouse unchanged'],
      perf: [`${P.pics} tile pictures`, P.window === 'browser' ? 'browser window' : 'built-in window', P.gpu === false ? 'drawn by the CPU' : ''],
      disk: [S.disk && S.disk.mods ? fmtSize(S.disk.mods.bytes) + ' of mods' : 'Mods, downloads and backups'],
      nexus: [st.key ? 'API key set' : 'API key missing', st.handler ? 'download links work' : 'download links not set up'],
      share: ['App zip, your mod list, your mod settings'],
      app: [st.version ? 'version ' + st.version : '', /-/.test(st.version || '') ? 'test version' : '', S.update && S.update.newer ? 'update available' : '', prefs.sideMin ? 'compact sidebar' : '', prefs.explain === true ? 'folders explained' : ''],
    }[k] || [];
    return parts.filter(Boolean).join(' · ');
  }
  function sectionBody(k) {
    const st = S.st, s = st.settings;
    if (k === 'downloads') return srow('Install automatically', 'Install each file as soon as it finishes downloading.', ssw('autoInstall', s.autoInstall, 'Install automatically'))
      + srow('Ask when two mods have the same file', 'On: you choose (combine both, use the new copy, or keep the old one). Off: no question. Both mods install, the one installed last is used, and the other\'s copy is kept underneath: it comes back if you remove the newer mod.', ssw('askOverwrite', s.askOverwrite !== false, 'Ask when two mods have the same file'))
      + srow('Delete older downloads after updates', 'When a mod updates, its two previous downloads stay so you can go back; older ones are deleted. A restore point that needs a deleted version can no longer bring it back.', ssw('pruneOld', s.pruneOld !== false, 'Delete older downloads after updates'))
      + srow('Continue the queue', 'Open the next queued download page by itself.', ssw('autoNext', s.autoNext, 'Continue the queue'))
      + srow('Open links in', 'Pages open in this browser and come to the front.', `<select id="s-browser" aria-label="Open links in">${opt([['', 'Windows default']].concat((st.browsers || []).map(b => [b.path, b.name])), s.browser || '')}</select>`);
    if (k === 'look') return appearanceHtml();
    if (k === 'perf') return perfHtml();
    if (k === 'play') return srow('Lighter while the game runs', 'cpmods shows only the Reports page, loads no pictures, draws without the graphics card, refreshes less often and runs at lower priority. Measured: the window goes from about 167 to 43 MB and gives back the 100 to 300 MB of graphics memory it holds.', `<label class="switch"><input type="checkbox" data-perf="lean"${perf().lean ? ' checked' : ''} aria-label="Lighter while the game runs"><span></span></label>`)
      + `<div id="mouse-set">${mouseHtml()}</div>`
      + `<div class="sx-foot">${callout('info', 'Launch options, programs that hook the game, save copies and backups are on the <button class="link-btn" data-act="game-at" data-k="launch">Game page</button>.')}</div>`;
    if (k === 'disk') return `<div id="disk-now">${diskHtml()}</div>`;
    if (k === 'nexus') return srow('API key', st.key ? 'Stored encrypted for your Windows account.' : 'Downloads need it. A free Nexus account is enough.', `<span class="pill ${st.key ? 'ok' : 'warn'}">${st.key ? 'Set' : 'Missing'}</span>`)
      + `<div class="keyrow"><input type="password" id="s-key" autocomplete="off" spellcheck="false" placeholder="${st.key ? 'Paste a new key to replace it' : 'Paste your Personal API Key'}" aria-label="Nexus API key"><button class="btn sm primary" data-act="key-save">Save</button><button class="btn sm ghost" data-act="open-url" data-url="https://next.nexusmods.com/settings/api-keys" title="Opens the Nexus page with your key">${ic('ext')}Get my key</button></div>`
      + srow('Download links', '"Slow download" on Nexus hands the file to cpmods.', st.handler ? '<span class="pill ok">Working</span>' : '<button class="btn sm primary" data-act="sys" data-op="register">Fix</button>');
    if (k === 'share') return `<p class="dim small" style="margin:0 0 12px">Creates a zip on your desktop with the app and an Install.cmd. No API key or downloads are included. Mods your friend already has are left alone.</p>
      <label class="check-row"><input type="checkbox" class="check" id="s-share-set"${S.shareSettings ? ' checked' : ''}> Include my mod settings (CET mods, Mod Settings, hotkeys). Your friend restores them in Backups, Mod settings.</label>
      <div class="toolbar" style="margin-top:12px"><button class="btn primary" data-act="package" data-apponly="1">App only</button><button class="btn" data-act="package">App + my mod list</button><button class="btn ghost" data-act="modlist-export">Save mod list file</button></div>`;
    return (/-/.test(st.version || '') ? srow('Test version', 'This is a beta of cpmods: new features that may still have rough edges. Updates it offers are test versions too, until the next release.', '<span class="pill warn">Beta</span>') : '')
      + `<div id="upd-set">${updateHtml()}</div>` + srow('Only show missing requirements', 'In a mod\'s details, hide requirements you already have. A "Show" link there brings them back.', `<label class="switch"><input type="checkbox" data-pref="reqMissingOnly"${prefs.reqMissingOnly ? ' checked' : ''} aria-label="Only show missing requirements"><span></span></label>`)
      + srow('Explain game folders', 'In file trees and the folder map, describe what each folder holds.', `<label class="switch"><input type="checkbox" data-pref="explain"${prefs.explain === true ? ' checked' : ''} aria-label="Explain game folders"><span></span></label>`)
      + srow('Compact sidebar', 'Show only icons on the left (Ctrl+B).', `<label class="switch"><input type="checkbox" data-pref="sideMin"${prefs.sideMin ? ' checked' : ''} aria-label="Compact sidebar"><span></span></label>`)
      + srow('Activity log', 'What cpmods did, newest last.', '<button class="btn sm" data-act="tool" data-tool="log">Show log</button>')
      + srow('Quit cpmods', 'Running downloads finish first.', '<button class="btn sm danger" data-act="sys" data-op="quit">Quit</button>');
  }
  function pageSettings(el) {
    // a search shows every section, filtered down to what matches; otherwise the one picked on the left
    const q = (S.setQ || '').trim(), cur = setTab();
    el.innerHTML = `
      <header class="page-head"><div class="ph-top"><div><h1>Settings</h1><p class="sub">Pick a topic on the left. Changes save as soon as you make them.</p></div>
        <div class="ph-actions"><div class="searchbar sm">${ic('search')}<input type="search" id="set-q" placeholder="Search settings   ( / )" value="${h(S.setQ || '')}" autocomplete="off" spellcheck="false" aria-label="Search settings"></div></div></div></header>
      <div class="page-body"><div class="sx-wrap">
        <nav class="sx-nav" aria-label="Settings topics">${SECTIONS.map(x => { const on = !q && x.k === cur; return `<button class="sx-nav-item${on ? ' on' : ''}" id="sxn-${x.k}" data-act="sx" data-k="${x.k}"${on ? ' aria-current="true"' : ''}><span class="sx-ic">${ic(x.i)}</span><span class="sx-t"><b>${h(x.t)}</b><span>${h(sectionSummary(x.k))}</span></span></button>`; }).join('')}
          <div class="sx-note">${ic('game')}<span>Launch options, hooks, backups and the game version are on the <button class="link-btn" data-act="go" data-page="game">Game page</button>.</span></div></nav>
        <div class="sx-main">${SECTIONS.filter(x => q || x.k === cur).map(x => `<section class="sx open" id="sx-${x.k}"><div class="sx-head"><span class="sx-ic">${ic(x.i)}</span><span class="sx-t"><b>${h(x.t)}</b><span>${h(sectionSummary(x.k))}</span></span></div>
          <div class="sx-body" id="sxb-${x.k}">${sectionBody(x.k)}</div></section>`).join('')}<p class="dim" id="set-none" hidden>No setting matches this search.</p></div>
      </div></div>`;
    if (q) filterSettings();
    loadShown(true);
  }
  // search: only the matching parts of a section show; when nothing inside matches, its name or keywords show all of it.
  // A heading that matches shows its group, and a block that is not a setting row (key box, status line, color wheel)
  // stays with the block before it
  function filterSettings() {
    const words = (S.setQ || '').toLowerCase().split(/\s+/).filter(Boolean), has = s => { s = s.toLowerCase(); return words.every(w => s.includes(w)); };
    let any = false;
    for (const x of SECTIONS) {
      const sec = $('#sx-' + x.k), body = $('#sxb-' + x.k);
      if (!sec || !body) continue;
      const units = [...body.children].flatMap(c => c.classList.contains('set-grid') ? [...c.children] : [c]);
      const show = whole => {
        let head = null, headHit = false, prev = false, n = 0;
        for (const u of units) {
          if (u.classList.contains('sub-label')) { head = u; headHit = has(u.textContent); u.hidden = !(whole || headHit); prev = false; continue; }
          prev = whole || headHit || has(u.textContent) || (prev && !u.classList.contains('setting'));
          u.hidden = !prev;
          if (prev) { n++; if (head) head.hidden = false; }
        }
        return n;
      };
      const n = show(false) || (has(`${x.t} ${x.kw}`) ? show(true) : 0);
      body.querySelectorAll('.set-grid').forEach(g => { g.hidden = ![...g.children].some(c => !c.hidden); });
      sec.hidden = !n;
      const nav = $('#sxn-' + x.k);
      if (nav) nav.classList.toggle('dimmed', !n);
      any = any || n > 0;
    }
    $('#set-none').hidden = any;
  }
  // data of the sections in view: memory numbers on each full redraw (one WMI query), disk space and the mouse once per opening
  function loadShown(fresh) {
    const vis = k => { const s = $('#sx-' + k); return !!s && !s.hidden; };
    if (vis('perf') && (fresh || !S.perfNow)) loadPerfNow();
    if (vis('disk') && !S.disk && !diskBusy) loadDisk();
    if (vis('play') && !S.mouse && !mouseBusy) loadMouse();
  }
  function selectSection(k) {
    // disk space and the mouse are checked again each time their section opens
    if (k === 'disk') S.disk = null;
    if (k === 'play') S.mouse = null;
    prefs.setTab = k; S.setQ = ''; savePrefs();
    if (S.page === 'settings') { pageSettings($('#page')); $('#page').scrollTop = 0; }
  }
  // settings opened at one section (from the command palette...)
  function openSettings(k) {
    if (S.page === 'settings') return selectSection(k);
    prefs.setTab = k; S.setQ = ''; savePrefs();
    go('settings');
  }

  // ---------- pane ----------
  // mode: 'push' (new history entry, default), 'replace' (rewrite the current one), 'restore' (no history change)
  function openPane(p, mode) {
    closeMenu(); closeLightbox();
    const same = S.pane && routeOf(S.page, S.pane) === routeOf(S.page, p);
    if (mode !== 'restore') saveScroll();
    S.pane = p; S.paneMin = false;
    renderPane(true); markSelection();
    if (mode === 'restore') return;
    setEntry(!(mode === 'replace' || same));
  }
  function closePane() {
    if (!S.pane) return;
    closeMenu(); closeLightbox();
    // closing right after opening from the list is the same as going back: keeps forward available
    const prev = H.entries[H.idx - 1];
    if (prev && prev.page === S.page && !prev.pane) { history.back(); return; }
    saveScroll();
    S.pane = null; S.paneMin = false;
    renderPane(); markSelection();
    setEntry(true);
  }
  const canPaneBack = () => { const prev = H.entries[H.idx - 1]; return !!(prev && prev.pane && prev.page === S.page && prev.pane !== S.pane); };
  function paneTitle(p) {
    if (p.kind === 'mod') return p.data ? decode(p.data.mod.name) : 'Mod';
    if (p.kind === 'col') return p.data ? decode(p.data.name) : 'Collection';
    if (p.kind === 'author') return p.data ? p.data.user.name : 'Modder';
    return { launchopts: 'Launch options', profiles: 'Profiles', discover: 'Find existing mods', gamelog: 'Game logs', log: 'Activity log', files: p.name || 'Files', crash: 'Crash report', preview: p.file || 'Archive', bisect: 'Find the problem mod', backups: 'Backups', keys: 'Key bindings', packs: 'Modpacks', authors: 'Authors of your mods', saves: 'Saves', cfg: p.name ? 'Settings: ' + p.name : 'Settings files' }[p.kind] || 'Details';
  }
  let cfgShown = null;
  function renderPane(reset) {
    if (cfgShown && cfgShown !== S.pane) { cfgLeft(cfgShown); cfgShown = null; }
    if (S.pane && S.pane.kind === 'cfg') cfgShown = S.pane;
    const box = $('#paneBox'), el = $('#pane'), strip = $('#paneStrip');
    if (!S.pane) { box.hidden = true; el.innerHTML = ''; strip.hidden = true; strip.innerHTML = ''; box.classList.remove('min', 'overlay'); $('#scrim').hidden = true; return; }
    box.hidden = false;
    const top = el.scrollTop;
    el.innerHTML = paneHtml(S.pane);
    if (!S.paneMin) el.scrollTop = reset ? 0 : top;
    strip.hidden = !S.paneMin;
    strip.innerHTML = S.paneMin ? `<button class="icon-btn" data-act="pane-expand" title="Show the panel" aria-label="Show the panel">${ic('expand')}</button><div class="vt" data-act="pane-expand" title="Show the panel">${h(paneTitle(S.pane))}</div><button class="icon-btn" data-act="pane-close" title="Close (Esc)" aria-label="Close">${ic('x')}</button>` : '';
    layoutPane();
  }
  // docked beside the list when both fit, otherwise floats over it
  function paneDefaultW() { return Math.round(Math.min(640, Math.max(400, window.innerWidth * 0.4))); }
  function layoutPane() {
    const box = $('#paneBox'), scrim = $('#scrim');
    if (!S.pane) { scrim.hidden = true; return; }
    const total = $('.workspace').clientWidth, w = Math.max(PANE_MIN_W, prefs.paneW || paneDefaultW());
    const overlay = !S.paneMin && total - w < LIST_MIN_W;
    box.classList.toggle('overlay', overlay);
    box.classList.toggle('min', !!S.paneMin);
    box.style.setProperty('--pane-w', (overlay ? Math.min(w, window.innerWidth - 40) : w) + 'px');
    scrim.hidden = !overlay;
  }
  function setPaneMin(min) {
    if (!S.pane || S.paneMin === min) return;
    if (min) { S.paneMinScroll = $('#pane').scrollTop; S.paneMin = true; renderPane(); }
    else { S.paneMin = false; renderPane(); restoreScroll($('#pane'), S.paneMinScroll || 0); }
  }
  function markSelection() {
    const k = selKey();
    document.querySelectorAll('[data-sel]').forEach(n => n.classList.toggle('selected', n.dataset.sel === k));
  }
  function paneHead(title, extra) {
    return `<div class="pane-head">${canPaneBack() ? `<button class="icon-btn" data-act="pane-back" title="Back (Alt+Left)" aria-label="Back">${ic('back')}</button>` : ''}<div class="pane-title">${h(title)}</div>${extra || ''}<button class="icon-btn" data-act="pane-min" title="Minimize the panel" aria-label="Minimize the panel">${ic('collapse')}</button><button class="icon-btn" data-act="pane-close" title="Close (Esc)" aria-label="Close">${ic('x')}</button></div>`;
  }
  const paneLoading = title => paneHead(title) + '<div class="sk" style="aspect-ratio:2/1;border-radius:0"></div><div class="pane-body"><div class="sk sk-line" style="width:70%;height:22px"></div><div class="sk sk-line" style="width:45%"></div><div class="sk" style="height:90px;margin-top:18px"></div><div class="sk" style="height:120px;margin-top:14px"></div></div>';
  function paneHtml(p) {
    if (p.kind === 'mod') return p.data ? modPane(p) : p.error ? paneHead('Mod') + `<div class="pane-body"><div class="err">${h(p.error)}</div></div>` : paneLoading('Loading mod');
    if (p.kind === 'author') return p.data ? authorPane(p) : p.error ? paneHead('Modder') + `<div class="pane-body"><div class="err">${h(p.error)}</div></div>` : paneLoading('Loading modder');
    if (p.kind === 'col') return p.data ? colPane(p) : p.error ? paneHead('Collection') + `<div class="pane-body"><div class="err">${h(p.error)}</div></div>` : paneLoading('Loading collection');
    if (p.kind === 'discover') return discoverPane(p);
    if (p.kind === 'authors') return authorsPane(p);
    if (p.kind === 'log') return logPane(p);
    if (p.kind === 'gamelog') return gameLogPane(p);
    if (p.kind === 'files') return filesPane(p);
    if (p.kind === 'crash') return crashPane(p);
    if (p.kind === 'preview') return previewPane(p);
    if (p.kind === 'bisect') return bisectPane(p);
    if (p.kind === 'backups') return backupsPane(p);
    if (p.kind === 'profiles') return profilesPane(p);
    if (p.kind === 'keys') return keysPane(p);
    if (p.kind === 'packs') return packsPane(p);
    if (p.kind === 'saves') return savesPane(p);
    if (p.kind === 'cfg') return cfgPane(p);
    if (p.kind === 'launchopts') return launchOptsPane(p);
    return '';
  }

  // mod details
  // mods shown on cards (what the panel can show before Nexus answers) and full details opened in the last 10 minutes
  const KNOWN = new Map(), MODCACHE = new Map();
  const known = m => { if (m && +m.modId) { KNOWN.delete(+m.modId); KNOWN.set(+m.modId, m); if (KNOWN.size > 600) KNOWN.delete(KNOWN.keys().next().value); } };
  async function openMod(id, mode) {
    id = +id;
    if (!id) return;
    if (S.pane && S.pane.kind === 'mod' && S.pane.id === id && S.pane.data && !S.pane.data.partial && mode !== 'restore') { setPaneMin(false); return; }
    const p = { kind: 'mod', id, data: null, inspect: {}, showOld: false, filesOpen: null, descOpen: false, gal: null };
    const hit = MODCACHE.get(id);
    if (hit && Date.now() - hit.at < 600e3) {
      p.data = { mod: hit.mod, files: hit.files }; p.gal = { list: galleryOf(hit.mod), i: 0, skip: new Set() };
      openPane(p, mode); return;
    }
    // what the card already knows shows at once; the description, files and pictures follow
    const k = KNOWN.get(id);
    if (k) { const mod = Object.assign({}, k, { pictureUrl: k.thumbnailLargeUrl || k.thumbnailUrl, description: '' }); p.data = { mod, files: [], partial: true }; p.gal = { list: galleryOf(mod), i: 0, skip: new Set() }; }
    openPane(p, mode);
    try {
      const d = await gql(`{ legacyModsByDomain(ids: [{gameDomain: "${GAME}", modId: ${id}}]) { nodes { ${MOD_FIELDS} ${REQ_FIELDS} pictureUrl description } } modFiles(modId: ${id}, gameId: 3333) { fileId name version category date sizeInBytes description changelogText } }`);
      const m = d.legacyModsByDomain && d.legacyModsByDomain.nodes && d.legacyModsByDomain.nodes[0];
      if (!m) throw new Error('Mod not found. It may be hidden, removed or adult-only.');
      p.data = { mod: m, files: d.modFiles || [] };
      p.gal = { list: galleryOf(m), i: 0, skip: new Set() };
      MODCACHE.delete(id); MODCACHE.set(id, { at: Date.now(), mod: m, files: p.data.files });
      if (MODCACHE.size > 30) MODCACHE.delete(MODCACHE.keys().next().value);
    } catch (e) { p.data = null; p.error = e.message; }
    if (S.pane === p) renderPane();
  }

  // pictures: the Nexus main image, then images and videos from the description
  function galleryOf(m) {
    const list = [], seen = new Set();
    const add = x => { const k = x.kind === 'yt' ? 'yt:' + x.id : x.u; if (!x.u || seen.has(k) || list.length >= 40) return; seen.add(k); list.push(x); };
    if (m.pictureUrl) add({ u: m.pictureUrl, kind: 'img', keep: true });
    const d = decode(String(m.description || '').replace(/<br\s*\/?>/gi, '\n'));
    for (const x of d.matchAll(/\[img(?:=[^\]]*)?\]\s*(https?:\/\/[^\s\[\]"<>]+?)\s*\[\/img\]/gi)) add({ u: x[1], kind: 'img' });
    for (const x of d.matchAll(/(?:\[youtube\]\s*|youtube\.com\/watch\?(?:[^\s\[\]"]*&)?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{11})/gi)) add({ u: `https://i.ytimg.com/vi/${x[1]}/hqdefault.jpg`, kind: 'yt', id: x[1] });
    return list;
  }
  const badImgs = new Set();
  const cssUrl = u => String(u).replace(/["'()\\\s]/g, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'));
  // shown pictures and videos, capped by the Performance limits
  function galVisible(p) {
    const g = p.gal, P = perf();
    if (!g) return [];
    let pics = 0, vids = 0;
    return g.list.map((x, k) => k).filter(k => {
      const x = g.list[k];
      if (g.skip.has(x.u)) return false;
      return x.kind === 'yt' ? vids++ < P.vidMax : pics++ < P.galMax;
    });
  }
  // small copies for the strip: Nexus keeps a 385 px thumbnail of every picture, YouTube a 320 px one
  const thumbOf = x => x.kind === 'yt' ? String(x.u).replace('/hqdefault.', '/mqdefault.') : String(x.u).replace(/^(https?:\/\/staticdelivery\.nexusmods\.com\/mods\/\d+\/images\/)(\d+\/)/i, '$1thumbnails/$2');
  function galCur(p) { const vis = galVisible(p); return !vis.length ? -1 : vis.includes(p.gal.i) ? p.gal.i : vis[0]; }
  function galleryHtml(p) {
    const g = p.gal, vis = g ? galVisible(p) : [];
    if (!vis.length) return '';
    if (IMG.paused) return '<div class="gal-off">Pictures are paused while the game runs.</div>';
    const i = galCur(p), x = g.list[i], pos = vis.indexOf(i), img = `${perf().fx ? `<div class="gal-bg" style="background-image:url('${h(cssUrl(x.u))}')"></div>` : ''}<img class="gimg" data-u="${h(x.u)}" ${IMG.attr(x.u)} referrerpolicy="no-referrer" alt="">`;
    const main = x.kind === 'yt'
      ? `<a class="gal-main" href="https://www.youtube.com/watch?v=${h(x.id)}" title="Watch on YouTube">${img}<span class="gal-play">${ic('play')}</span></a>`
      : `<div class="gal-main" data-act="gal-zoom" title="Click to enlarge">${img}</div>`;
    const nav = vis.length > 1 ? `<button class="gal-nav prev" data-act="gal-step" data-v="-1" aria-label="Previous picture">${ic('back')}</button><button class="gal-nav next" data-act="gal-step" data-v="1" aria-label="Next picture">${ic('fwd')}</button>` : '';
    const strip = vis.length > 1 ? `<div class="gal-strip">${vis.map(k => { const y = g.list[k]; return `<button class="gal-thumb${k === i ? ' on' : ''}" data-act="gal-pick" data-v="${k}" aria-label="${y.kind === 'yt' ? 'Video' : 'Picture'} ${vis.indexOf(k) + 1}"><img class="gthumb" data-u="${h(y.u)}" ${IMG.attr(thumbOf(y))} referrerpolicy="no-referrer" alt="">${y.kind === 'yt' ? `<span class="vid">${ic('play')}</span>` : ''}</button>`; }).join('')}</div>` : '';
    return `<div class="gal" id="gal"><div class="gal-stage">${main}${nav}<span class="gal-count">${x.kind === 'yt' ? 'Video &middot; ' : ''}${pos + 1} / ${vis.length}</span></div>${strip}</div>`;
  }
  function galRefresh() {
    const p = S.pane, el = $('#gal');
    if (!p || !p.gal || !el) return;
    const strip = el.querySelector('.gal-strip'), left = strip ? strip.scrollLeft : 0;
    const tmp = document.createElement('div');
    tmp.innerHTML = galleryHtml(p);
    const nu = tmp.firstElementChild;
    if (!nu) { el.remove(); return; }
    el.replaceWith(nu);
    const s2 = nu.querySelector('.gal-strip'), on = s2 && s2.querySelector('.on');
    if (s2) s2.scrollLeft = left;
    if (on) { const x = on.offsetLeft - s2.scrollLeft; if (x < 0 || x + on.offsetWidth > s2.clientWidth) s2.scrollLeft = on.offsetLeft - (s2.clientWidth - on.offsetWidth) / 2; }
  }
  function galStep(d) {
    const p = S.pane;
    if (!p || !p.gal) return;
    const vis = galVisible(p), pos = vis.indexOf(galCur(p));
    if (vis.length < 2) return;
    p.gal.i = vis[(pos + d + vis.length) % vis.length];
    galRefresh();
  }
  // badges, buttons and banner headings from descriptions are not screenshots
  function galCheck(img) {
    const p = S.pane;
    if (!p || !p.gal) return;
    if (img.getAttribute('src') !== img.dataset.src) return;
    const x = p.gal.list.find(y => y.u === img.dataset.u);
    if (!x || x.keep) return;
    const w = img.naturalWidth, ht = img.naturalHeight;
    if (w && ht && (w < 240 || ht < 135 || w / ht > 3 || ht / w > 2.2)) galDrop(x.u);
  }
  function galDrop(u) {
    const p = S.pane;
    if (!p || !p.gal || p.gal.skip.has(u)) return;
    p.gal.skip.add(u);
    debounce('gal', galRefresh, 60);
  }
  function galItems(p) { return galVisible(p).map(k => p.gal.list[k]); }

  // full-screen picture viewer
  function openLightbox(items, i, title) {
    if (!items || !items.length) return;
    S.lb = { items, i: Math.max(0, Math.min(i, items.length - 1)), title: title || '' };
    renderLightbox();
  }
  function closeLightbox() { if (!S.lb) return; S.lb = null; renderLightbox(); }
  function lbStep(d) { if (!S.lb) return; const n = S.lb.items.length; S.lb.i = (S.lb.i + d + n) % n; renderLightbox(); }
  function renderLightbox() {
    const el = $('#lightbox');
    if (!S.lb) { el.hidden = true; el.innerHTML = ''; return; }
    const { items, i, title } = S.lb, x = items[i], n = items.length;
    const body = x.kind === 'yt'
      ? `<a class="lb-yt" href="https://www.youtube.com/watch?v=${h(x.id)}"><img src="${h(x.u)}" referrerpolicy="no-referrer" alt=""><span class="gal-play">${ic('play')}</span><span class="lb-ytl">Watch on YouTube</span></a>`
      : `<img src="${h(x.u)}" referrerpolicy="no-referrer" alt=""${n > 1 ? ' data-act="lb-step" data-v="1" title="Next picture"' : ' data-act="lb-noop"'}>`;
    el.innerHTML = `<div class="lb-top"><span class="lbx-title">${h(title)}</span><span class="dim">${i + 1} / ${n}</span><button class="icon-btn" data-act="lb-close" title="Close (Esc)" aria-label="Close">${ic('x')}</button></div>
      <div class="lb-stage" data-act="lb-close">${body}${n > 1 ? `<button class="lb-nav prev" data-act="lb-step" data-v="-1" aria-label="Previous picture">${ic('back')}</button><button class="lb-nav next" data-act="lb-step" data-v="1" aria-label="Next picture">${ic('fwd')}</button>` : ''}</div>`;
    el.hidden = false;
  }
  function familyMatch(modId, f) {
    const same = stMods().filter(x => +x.modId === +modId);
    if (!same.length) return null;
    const byName = same.filter(x => x.fileName && norm(x.fileName) === norm(f.name));
    if (byName.length === 1) return byName[0];
    if (same.length === 1 && !same[0].fileName && f.category === 'MAIN') return same[0];
    return null;
  }
  function modAction(m, files) {
    if (FW[m.modId]) return { kind: 'fw' };
    const inst = stMods().filter(x => +x.modId === +m.modId);
    if (inst.length) {
      for (const e of inst) {
        const cur = files.find(f => +f.fileId === +e.fileId);
        const cand = files.filter(f => LIVE.includes(f.category) && +f.fileId !== +e.fileId && (cur ? norm(f.name) === norm(cur.name) && f.date > cur.date : f.category === 'MAIN')).sort((a, b) => b.date - a.date)[0];
        if (cand) return { kind: 'installed', entry: e, upd: cand, cur };
      }
      return { kind: 'installed', entry: inst[0] };
    }
    const dis = stDis().find(x => +x.modId === +m.modId);
    if (dis) return { kind: 'disabled', entry: dis };
    const mains = files.filter(f => f.category === 'MAIN').sort((a, b) => b.date - a.date);
    if (mains.length === 1) return { kind: 'get', file: mains[0] };
    if (mains.length > 1) return { kind: 'choose', n: mains.length };
    return { kind: 'none' };
  }
  function queueName(m, f, files) {
    const mains = files.filter(x => x.category === 'MAIN');
    return f.category === 'MAIN' && mains.length <= 1 ? decode(m.name) : `${decode(m.name)} - ${decode(f.name)}`;
  }
  // the mod at a glance, one line per question: works with the patch? needs anything? loaded? conflicts? crashes?
  const LAUNCH_WORD = { error: ['bad', 'Had a problem'], warn: ['warn', 'Worth a check'], new: ['info', 'Not tested yet', 'added after the last launch'], ok: ['ok', 'Loaded fine'], assets: ['ok', 'Loaded by the game', 'assets: the game loads them without logging'], wait: ['info', 'Still loading', 'its framework has not finished yet'], unchecked: ['muted', 'Not checked', 'the game stopped before its framework finished loading'] };
  const LAUNCH_RANK = ['error', 'warn', 'wait', 'unchecked', 'new', 'ok', 'assets'];
  function glanceHtml(entries, nx) {
    const rows = [], names = new Set(entries.map(e => e.name)), L = S.launch.data;
    const row = (tone, k, v, sub, act) => rows.push(`<div class="gl-row ${tone}"><span class="gl-ic">${ic(tone === 'ok' ? 'check' : tone === 'info' || tone === 'muted' ? 'info' : 'alert')}</span><span class="gl-k">${k}</span><span class="gl-v"><b>${v}</b>${sub ? `<span>${sub}</span>` : ''}</span>${act || ''}</div>`);
    if (nx) {
      const { m, c, reqs, missing } = nx, pt = patch(), ext = reqs.filter(r => r.externalRequirement || !+r.modId).length;
      if (FW[m.modId]) row('ok', 'Game patch', 'Framework', 'cpmods installs and updates it from GitHub (Library, More tools, Update frameworks)');
      else if (c.k === 'ok') row('ok', 'Game patch', `Updated for ${h(pt.label)}`, `last update ${h(fmtDate(m.updatedAt))}`);
      else if (c.k === 'warn') row('warn', 'Game patch', `Not updated since ${h(pt.label)}`, 'it runs scripts, so it may be broken: read the Posts tab first', `<a class="btn sm ghost" href="${NEXUS}/mods/${+m.modId}?tab=posts" target="_blank" rel="noopener">${ic('ext')}Posts</a>`);
      else row('ok', 'Game patch', 'Asset mod', `no scripts, usually keeps working across patches (last update ${h(fmtDate(m.updatedAt))})`);
      if (!reqs.length) row('ok', 'Needs', 'Nothing listed', 'it works on its own, or the author did not list requirements');
      else if (missing) row('warn', 'Needs', `${missing} of ${plural(reqs.length, 'requirement')} missing`, 'get them before playing', '<button class="btn sm" data-act="pane-jump" data-to="reqs">Show</button>');
      else row('ok', 'Needs', reqs.length > ext ? `All ${plural(reqs.length - ext, 'requirement')} installed` : 'Nothing from Nexus', ext ? `${ext} outside Nexus: check ${ext === 1 ? 'it' : 'them'} yourself` : '');
    }
    if (entries.length) {
      if (L) {
        const lm = (L.mods || []).filter(x => names.has(x.name)).sort((a, b) => LAUNCH_RANK.indexOf(a.status) - LAUNCH_RANK.indexOf(b.status))[0];
        if (lm) {
          const w = LAUNCH_WORD[lm.status] || ['muted', lm.status], note = (lm.notes || []).find(x => x.level === 'error' || x.level === 'warn') || (lm.notes || [])[0];
          row(w[0], 'Last launch', h(w[1]), h(note ? note.text : w[2] || ''), ['error', 'warn'].includes(lm.status) ? '<button class="btn sm ghost" data-act="go" data-page="reports">Report</button>' : '');
        } else if (entries.some(isNewSinceLaunch)) row('info', 'Last launch', 'Not tested yet', 'added after the last launch');
        else if (entries.every(e => !e.on)) row('muted', 'Last launch', 'Off', 'it was not part of the game');
      } else if (!S.launch.loading && !S.launch.err) setTimeout(() => loadLaunch(false), 0);
      if (S.lib.compat && !S.lib.compat.error) {
        const iss = [...new Map(entries.flatMap(e => modIssues(e.name)).map(i => [i.key || i.title, i])).values()], cr = iss.filter(crashy);
        const see = `<button class="btn sm ghost" data-act="compat-for" data-name="${h(entries[0].name)}">See</button>`;
        if (cr.length) row('bad', 'Conflicts', `${plural(cr.length, 'problem')} that can crash the game`, h(cr[0].title), see);
        else if (iss.length) row('warn', 'Conflicts', `${plural(iss.length, 'thing')} worth a look`, h(iss[0].title), see);
        else row('ok', 'Conflicts', 'None found', 'no clashes or missing pieces with your other mods');
      } else if (!S.lib.compat && !S.lib.compatLoading) setTimeout(() => ensureCompat(false), 0);
      if (L && (L.crashes || []).length) {
        const hit = L.crashes.filter(c => (c.suspects || []).some(x => names.has(x.mod))), strong = hit.filter(c => c.suspects.some(x => x.strong && names.has(x.mod)));
        if (strong.length) row('bad', 'Crashes', `Suspect in ${plural(strong.length, 'crash report')}`, `the latest ${h(fmtWhen(strong[0].time))}`, `<button class="btn sm ghost" data-act="open-crash" data-id="${h(strong[0].id)}">Open</button>`);
        else if (hit.length) row('warn', 'Crashes', `Around in ${plural(hit.length, 'crash report')}`, 'weak evidence: it was involved, not proven', `<button class="btn sm ghost" data-act="open-crash" data-id="${h(hit[0].id)}">Open</button>`);
        else row('ok', 'Crashes', 'Not named in recent crash reports', `${plural(L.crashes.length, 'report')} checked`);
      }
    }
    return rows.length ? `<div class="glance">${rows.join('')}</div>` : '';
  }
  // ---------- get a mod with its missing requirements ----------
  // optional when the author's note says so, unless it also says required
  const reqOptional = notes => { const t = stripBB(notes || '').toLowerCase(); return !!t && /optional|recommend|only (if|for|when)|(if|when) you (want|use|have|play)|compatib|patch for|suggest|not (strictly )?(required|needed|necessary)/.test(t) && !/\b(required|needed|necessary|must|mandatory)\b/.test(t.replace(/not (strictly )?(required|needed|necessary)|(only )?(required|needed|necessary) (only )?(if|when)\b/g, '')); };
  const reqNodes = m => (m.modRequirements && m.modRequirements.nexusRequirements && m.modRequirements.nexusRequirements.nodes) || [];
  // requirements of requirements too (3 levels); installed ones already have theirs
  async function resolveReqs(rootId) {
    const seen = new Set([+rootId]), out = [], ext = [];
    let level = [{ id: +rootId, opt: false }];
    for (let depth = 0; depth < 3 && level.length; depth++) {
      const d = await gql(`{ legacyModsByDomain(ids: [${level.map(x => `{gameDomain: "${GAME}", modId: ${x.id}}`).join(', ')}]) { nodes { modId name ${REQ_FIELDS} } } }`);
      const next = [];
      for (const m of (d.legacyModsByDomain && d.legacyModsByDomain.nodes) || []) {
        const parent = level.find(x => x.id === +m.modId);
        for (const r of reqNodes(m)) {
          const id = +r.modId, opt = reqOptional(r.notes) || !!(parent && parent.opt);
          if (r.externalRequirement || !id) { if (!opt) ext.push({ name: decode(r.modName || 'External requirement'), for: decode(m.name) }); continue; }
          if (seen.has(id)) { const o = out.find(x => x.id === id); if (o && !opt) o.opt = false; continue; }
          seen.add(id);
          const st = modStatus(id), dis = stDis().find(x => +x.modId === id);
          out.push({ id, name: decode(r.modName || 'Mod ' + id), notes: stripBB(r.notes || ''), opt, for: decode(m.name), depth, st, fw: !!FW[id], dis: dis && dis.name });
          if (st !== 'inst' && !FW[id]) next.push({ id, opt });
        }
      }
      level = next;
    }
    // one main file: queued; several: the user picks
    const need = out.filter(x => x.st !== 'inst' && x.st !== 'q' && !x.fw && !x.dis);
    const fd = need.length ? await gql(`{ ${need.map(x => `f${x.id}: modFiles(modId: ${x.id}, gameId: 3333) { fileId name version category date }`).join(' ')} }`) : {};
    for (const x of need) {
      const files = fd['f' + x.id] || [], mains = files.filter(f => f.category === 'MAIN').sort((a, b) => b.date - a.date);
      if (mains.length === 1) { x.file = mains[0]; x.qname = queueName({ name: x.name }, mains[0], files); }
      else x.manual = mains.length ? `${mains.length} versions` : 'no main file';
    }
    return { reqs: out, ext };
  }
  // missing requirements in words: the optional ones apart
  function reqLine(reqs) {
    const miss = reqs.filter(r => !r.externalRequirement && +r.modId && modStatus(r.modId) !== 'inst'), opt = miss.filter(r => reqOptional(r.notes)).length, req = miss.length - opt;
    return req ? `Needs ${plural(req, 'other mod')} first${opt ? ` (and ${opt} optional)` : ''}: see Requirements below.` : `${plural(opt, 'optional requirement')} not installed: see Requirements below.`;
  }
  async function getWithReqs(t) {
    const p = S.pane;
    if (!p || p.kind !== 'mod' || !p.data) return;
    const m = p.data.mod, files = p.data.files, file = files.find(f => +f.fileId === +t.dataset.file);
    if (!file) return;
    t.disabled = true;
    let r;
    try { r = await resolveReqs(m.modId); } catch (e) { toast('Could not read the requirements', e.message, 'bad'); return; } finally { t.disabled = false; }
    const todo = r.reqs.filter(x => x.st !== 'inst' && x.st !== 'q'), pickable = todo.filter(x => !x.manual).sort((a, b) => a.opt - b.opt || a.depth - b.depth), manual = todo.filter(x => x.manual);
    const have = r.reqs.filter(x => x.st === 'inst').length, queued = r.reqs.filter(x => x.st === 'q').length;
    const row = x => `<label class="pick"><input type="checkbox" class="check" data-pick="${x.id}"${x.opt ? '' : ' checked'}><span>${h(x.name)}${x.opt ? ' <span class="pill muted">optional</span>' : ''}${x.notes ? `<em title="${h(x.notes)}">${h(short(x.notes, 140))}</em>` : x.depth ? `<em>needed by ${h(x.for)}</em>` : ''}</span><span class="dim small">${x.fw ? 'framework' : x.dis ? 'turned off: turned back on' : ''}</span></label>`;
    const body = `<p style="margin-top:0">Ticked mods are downloaded before ${h(decode(m.name))}. Authors mark some requirements as optional or as patches for other mods: those start unticked; their note says when you need them.</p>
      <div class="pick-list"><label class="pick"><input type="checkbox" class="check" data-pick="self" checked disabled><span>${h(decode(m.name))}<em>this mod</em></span></label>${pickable.map(row).join('')}</div>
      ${manual.length ? `<p class="dim small">Pick the file yourself (open the mod):</p><div class="mchips">${manual.map(x => `<button class="mchip sm" data-act="open-mod" data-id="${x.id}" data-m="">${h(x.name)}<span>${h(x.manual)}</span></button>`).join('')}</div>` : ''}
      ${r.ext.length ? `<p class="dim small">Not on Nexus, get ${r.ext.length === 1 ? 'it' : 'them'} yourself: ${r.ext.map(x => h(x.name)).join(', ')}.</p>` : ''}
      ${have || queued ? `<p class="dim small">${[have && `${plural(have, 'requirement')} already installed`, queued && `${queued} already queued`].filter(Boolean).join(', ')}.</p>` : ''}`;
    const res = await choose({ title: `Get ${decode(m.name)} with its requirements`, body, options: [{ v: 'go', label: 'Download', kind: 'primary' }] });
    if (!res) return;
    const pick = new Set(res.picked), chosen = pickable.filter(x => pick.has(String(x.id)));
    if (chosen.some(x => x.fw)) await action({ op: 'sync' }, 'Installing frameworks and waiting mods');
    for (const x of chosen.filter(x => x.dis)) await action({ op: 'enable', name: x.dis });
    const items = chosen.filter(x => x.file).sort((a, b) => b.depth - a.depth).map(x => ({ modId: x.id, fileId: +x.file.fileId, name: x.qname, why: `Required by ${x.for}` }));
    items.push({ modId: +m.modId, fileId: +file.fileId, name: queueName(m, file, files), why: 'Added by you' });
    await queueAdd(items, true);
  }
  function modPane(p) {
    const m = p.data.mod, files = p.data.files, c = compatOf(m), part = !!p.data.partial, a = part ? { kind: 'wait' } : modAction(m, files);
    const reqs = (m.modRequirements && m.modRequirements.nexusRequirements && m.modRequirements.nexusRequirements.nodes) || [];
    const missing = reqs.filter(r => !r.externalRequirement && +r.modId && modStatus(r.modId) !== 'inst').length;
    const liveFiles = files.filter(f => LIVE.includes(f.category)), entries = localEntries(m.modId);
    const how = `Opens the file on Nexus in ${h(browserName())}. Click <b>Slow download</b> there and cpmods installs it automatically.`;
    let action = '';
    if (a.kind === 'get') action = `<div class="action-row"><div class="action-file"><b>${h(decode(a.file.name))}</b><span>v${h(a.file.version || '?')} &middot; ${fmtSize(a.file.sizeInBytes)} &middot; ${fmtDate(a.file.date)}</span></div>
        <button class="btn lg primary" data-act="get" data-mod="${+m.modId}" data-file="${+a.file.fileId}" data-name="">${ic('dl')}Download</button>
        <button class="btn lg" data-act="queue-add" data-mod="${+m.modId}" data-file="${+a.file.fileId}" data-name="${h(queueName(m, a.file, files))}" title="Download later; queued pages open one after another">${ic('plus')}Queue</button></div><div class="helper">${how}</div>${missing ? `<div class="helper req-get"><span>${reqLine(reqs)}</span><button class="btn sm" data-act="get-reqs" data-file="${+a.file.fileId}">${ic('dl')}Get it with its requirements</button></div>` : ''}`;
    else if (a.kind === 'installed' && a.upd && heldOf(a.entry) && +heldOf(a.entry).f === +a.upd.fileId) action = `<div class="action-row"><div class="action-file"><b>Installed${a.entry.version ? ' v' + h(a.entry.version) : ''}, kept as it is</b><span>You skipped version ${h(a.upd.version || '?')}. A newer one shows as an update again.</span></div><button class="btn lg" data-act="hold-off" data-name="${h(a.entry.name)}">Allow this update</button><button class="btn lg" data-act="go-lib">Open in Library</button></div>`;
    else if (a.kind === 'installed') action = `<div class="action-row"><div class="action-file"><b>Installed${a.entry.version ? ' v' + h(a.entry.version) : ''}</b><span>${a.upd ? `Version ${h(a.upd.version || '?')} is available (${fmtDate(a.upd.date)}).` : 'This is in your Library.'}</span></div>
        ${a.upd ? `<button class="btn lg primary" data-act="get" data-mod="${+m.modId}" data-file="${+a.upd.fileId}" data-name="${h(a.entry.name)}">${ic('refresh')}Update</button><button class="btn lg ghost" data-act="hold-on" data-name="${h(a.entry.name)}" data-file="${+a.upd.fileId}" data-ver="${h(a.upd.version || '')}" title="Skip this version; a newer one still shows">Keep this version</button>` : ''}<button class="btn lg" data-act="go-lib">Open in Library</button></div>${a.upd ? `<div class="helper">${how} The old version is replaced.</div>${(c => c.length ? changesHtml(c, chgOpen(a.entry.name) ? 0 : 8, a.entry.name) : '')(changesBetween(files, a.cur, a.upd))}` : ''}`;
    else if (a.kind === 'disabled') action = `<div class="action-row"><div class="action-file"><b>Disabled</b><span>Its files are set aside. Turn it back on any time.</span></div><button class="btn lg primary" data-act="mod-enable" data-name="${h(a.entry.name)}">Enable</button></div>`;
    else if (a.kind === 'choose') action = `<div class="action-row"><div class="action-file"><b>${a.n} main files</b><span>This mod comes in several versions. Pick one under Files below.</span></div></div>`;
    else if (a.kind === 'none') action = `<div class="action-row"><div class="action-file"><b>No downloadable files</b><span>Check the mod page on Nexus.</span></div></div>`;
    else if (a.kind === 'wait') action = '<div class="action-row"><div class="action-file"><div class="sk sk-line" style="width:55%;height:16px"></div><div class="sk sk-line" style="width:35%"></div></div><div class="sk" style="width:130px;height:40px;border-radius:10px"></div></div>';
    const filesOpen = p.filesOpen != null ? p.filesOpen : a.kind === 'choose';
    const desc = m.description ? bbToHtml(m.description) : '', long = desc.length > 1400 || /<img/.test(desc), sum = stripBB(m.summary);
    const reqHead = reqs.length ? `<span class="n${missing ? ' hot' : ''}">${missing ? missing + ' missing' : reqs.length}</span>` : '';
    // optional setting: hide requirements that are already installed
    const isInst = r => !r.externalRequirement && +r.modId && modStatus(r.modId) === 'inst';
    const instN = reqs.filter(isInst).length, hideInst = !!prefs.reqMissingOnly && !p.allReqs;
    const shownReqs = hideInst ? reqs.filter(r => !isInst(r)) : reqs;
    let reqBody = '<p class="dim small" style="margin:0">None listed on Nexus. It works on its own, or the author did not list them.</p>';
    if (reqs.length) {
      reqBody = (shownReqs.length ? `<div class="card"><div class="list">${shownReqs.map(reqRow).join('')}</div></div>` : '');
      if (hideInst && instN) reqBody += shownReqs.length
        ? `<p class="req-note">${plural(instN, 'installed requirement')} hidden. <button class="link-btn" data-act="reqs-all">Show</button></p>`
        : `<p class="req-note ok">${ic('check')}${instN === 1 ? 'The requirement is' : `All ${instN} requirements are`} installed. <button class="link-btn" data-act="reqs-all">Show</button></p>`;
      else if (prefs.reqMissingOnly && p.allReqs && instN) reqBody += '<p class="req-note"><button class="link-btn" data-act="reqs-all">Hide installed ones</button></p>';
    }
    return paneHead(decode(m.name), `<a class="icon-btn" href="${NEXUS}/mods/${+m.modId}" target="_blank" rel="noopener" title="Open on Nexus">${ic('ext')}</a>`)
      + galleryHtml(p)
      + `<div class="pane-body">
        <h2>${h(decode(m.name))}</h2>
        <div class="facts"><span>by ${byHtml(m) || 'unknown'}</span>${m.modCategory ? `<span>${h(m.modCategory.name)}</span>` : ''}<span>v${h(m.version || '?')}</span></div>
        <div class="statline">${stats(m)}</div>
        ${sum ? `<p class="lead">${h(sum)}</p>` : ''}
        ${action ? `<div class="action-card">${action}</div>` : ''}
        ${glanceHtml(entries, { m, c, reqs, missing })}
        ${localSection(p, entries)}
        <section class="sect" id="sect-reqs"><div class="sect-head"><h3>Requirements</h3>${reqHead}</div>${reqBody}</section>
        <section class="sect"><div class="sect-head"><h3>About this mod</h3></div>
          ${part ? '<div class="sk sk-line"></div><div class="sk sk-line" style="width:92%"></div><div class="sk sk-line" style="width:70%"></div>' : desc ? `<div class="bb${long && !p.descOpen ? ' clamp' : ''}">${desc}</div>${long ? `<button class="btn sm" data-act="desc-more" style="margin-top:10px">${p.descOpen ? 'Show less' : 'Show the full description'}</button>` : ''}` : '<p class="dim small" style="margin:0">No description.</p>'}</section>
        <section class="sect"><button class="sect-toggle" data-act="toggle-files" aria-expanded="${filesOpen}"><span class="chev">${ic(filesOpen ? 'down' : 'fwd')}</span><h3>Files</h3><span class="n">${part ? '...' : liveFiles.length}</span><span class="hint">Versions, optional files, what is inside</span></button>
          ${filesOpen ? `<div class="sect-body">${filesTab(p, m, files)}</div>` : ''}</section>
        ${moreByHtml(p, m)}
      </div>`;
  }
  function filesTab(p, m, files) {
    const isFw = !!FW[m.modId];
    const groups = FILE_CATS.map(([k, l]) => [l, files.filter(f => f.category === k).sort((a, b) => b.date - a.date)]).filter(g => g[1].length);
    const old = files.filter(f => f.category === 'OLD_VERSION').sort((a, b) => b.date - a.date);
    if (!groups.length && !old.length) return '<div class="empty">No files listed.</div>';
    return groups.map(([l, list]) => `<div class="sub-label">${h(l)}</div><div class="flist">${list.map(f => fileRow(p, m, f, files, isFw)).join('')}</div>`).join('')
      + (old.length ? `<details class="old"${p.showOld ? ' open' : ''} style="margin-top:14px"><summary data-act="toggle-old">Old versions (${old.length})</summary><div class="flist" style="margin-top:8px">${old.map(f => fileRow(p, m, f, files, isFw)).join('')}</div></details>` : '');
  }
  function fileRow(p, m, f, files, isFw) {
    const pt = patch(), pre = f.date < pt.epoch, ins = p.inspect[f.fileId];
    let acts;
    if (isFw) acts = '<span class="pill">via GitHub</span>';
    else if (stMods().some(x => +x.fileId === +f.fileId)) acts = '<span class="pill accent">Installed</span>';
    else if (stDis().some(x => +x.fileId === +f.fileId)) acts = '<span class="pill">Disabled</span>';
    else {
      const fam = familyMatch(m.modId, f), queued = stQueue().some(x => +x.fileId === +f.fileId && !x.done);
      acts = `<button class="btn sm primary" data-act="get" data-mod="${+m.modId}" data-file="${+f.fileId}" data-name="${h(fam ? fam.name : '')}">${fam ? 'Update' : 'Download'}</button>`
        + (queued ? '<span class="pill info">Queued</span>' : `<button class="btn sm" data-act="queue-add" data-mod="${+m.modId}" data-file="${+f.fileId}" data-name="${h(fam ? fam.name : queueName(m, f, files))}">Queue</button>`);
    }
    acts += `<button class="btn sm ghost" data-act="inspect" data-mod="${+m.modId}" data-file="${+f.fileId}" title="What is inside this file">${ins ? 'Hide' : 'Contents'}</button>`;
    return `<div class="frow"><div class="frow-top"><div class="frow-main"><div class="frow-name">${h(decode(f.name))} <span class="pill ${pre ? '' : 'ok'}">${pre ? 'pre-' + h(pt.label) : h(pt.label) + '+'}</span></div>
      <div class="frow-sub">v${h(f.version || '?')} &middot; ${fmtDate(f.date)} &middot; ${fmtSize(f.sizeInBytes)}</div></div><div class="frow-acts">${acts}</div></div>
      ${f.description ? `<div class="frow-desc">${h(stripBB(f.description))}</div>` : ''}${ins ? inspectHtml(ins, f) : ''}</div>`;
  }
  function inspectHtml(info, f) {
    if (info.loading) return '<div class="inspect"><span class="spin"></span> Reading the file list from Nexus</div>';
    if (info.error) return `<div class="inspect err">${h(info.error)}</div>`;
    const k = info.kinds || {}, pt = patch(), pre = f.date < pt.epoch, parts = [];
    if (k.native) parts.push('native plugin (.dll)'); if (k.redscript) parts.push('redscript'); if (k.cet) parts.push('CET Lua'); if (k.tweak) parts.push('TweakXL'); if (k.archivexl) parts.push('ArchiveXL'); if (k.archive) parts.push('game archives'); if (k.input) parts.push('XML'); if (k.config) parts.push('ini');
    let cls = 'ok', v;
    if (!info.fileCount) { cls = ''; v = 'Nexus has no file list for this upload.'; }
    else if (!pre) v = `Uploaded after ${h(pt.label)} came out.`;
    else if (k.native) { cls = 'bad'; v = `Native plugin built before ${h(pt.label)}: almost always needs an update after a patch.`; }
    else if (k.redscript || k.cet) { cls = 'warn'; v = `Scripts from before ${h(pt.label)}: many still work, some break.`; }
    else v = 'Assets only: usually keeps working across patches.';
    return `<div class="inspect"><div><span class="pill ${cls}">${pre ? 'pre-' + h(pt.label) : h(pt.label) + '+'}</span> ${v}</div><div class="dim" style="margin-top:6px">${info.fileCount} files${parts.length ? ': ' + h(parts.join(', ')) : ''}${info.fomod ? ' &middot; has installer options' : ''}${info.sha256 ? ' &middot; checksum verified on download' : ''}</div>${info.files && info.files.length ? `<pre>${h(info.files.join('\n'))}</pre>` : ''}</div>`;
  }
  function reqRow(r) {
    const id = +r.modId;
    if (r.externalRequirement || !id) return `<div class="li"><div class="li-main"><div class="li-title"><span class="t">${h(decode(r.modName || 'External requirement'))}</span><span class="pill">not on Nexus</span></div><div class="li-sub"><span>${h(stripBB(r.notes || ''))}</span></div></div></div>`;
    const st = modStatus(id);
    const right = st === 'inst' ? '<span class="pill ok">Installed</span>' : FW[id] ? '<button class="btn sm" data-act="fw-sync">Install frameworks</button>' : st === 'q' ? '<span class="pill info">Queued</span>' : st === 'dis' ? '<span class="pill">Disabled</span>' : '<span class="pill warn">Missing</span>';
    return `<div class="li click" data-act="open-mod" data-id="${id}" tabindex="0" role="button" title="Show this mod"><div class="li-main"><div class="li-title"><span class="t">${h(decode(r.modName || 'Mod ' + id))}</span></div>${r.notes ? `<div class="li-sub"><span>${h(stripBB(r.notes))}</span></div>` : ''}</div><div class="li-acts">${right}<span class="li-go">${ic('fwd')}</span></div></div>`;
  }
  async function inspect(modId, fileId) {
    const p = S.pane;
    if (!p || p.kind !== 'mod') return;
    if (p.inspect[fileId]) { delete p.inspect[fileId]; renderPane(); return; }
    p.inspect[fileId] = { loading: true }; renderPane();
    try { p.inspect[fileId] = await api(`/api/fileinfo?mod=${+modId}&file=${+fileId}`); } catch (e) { p.inspect[fileId] = { error: e.message }; }
    if (S.pane === p) renderPane();
  }

  // ---------- modders: a profile and every Cyberpunk mod they uploaded ----------
  // shared by the mod panel ("More by") and the modder panel; kept 10 minutes
  const AUTHORS = new Map();
  function fetchAuthor(id) {
    id = +id;
    const c = AUTHORS.get(id);
    if (c && Date.now() - c.at < 600e3) return c.p;
    const f = { gameDomainName: [{ value: GAME, op: 'EQUALS' }], uploaderId: [{ value: String(id), op: 'EQUALS' }] };
    const page = (o, who) => gql(`query($f: ModsFilter, $o: Int) { ${who ? `user(id: ${id}) { memberId name avatar recognizedAuthor joined kudos modCount }` : ''} mods(filter: $f, sort: [{ endorsements: { direction: DESC } }], offset: $o, count: 100) { totalCount nodes { ${MOD_FIELDS} } } }`, { f, o });
    const p = (async () => {
      const d = await page(0, true);
      if (!d.user) throw new Error('This modder is not on Nexus any more.');
      const mods = (d.mods && d.mods.nodes) || [], total = (d.mods && d.mods.totalCount) || mods.length;
      // shortcut: stops at 500 mods, more than any Cyberpunk modder has today
      while (mods.length < Math.min(total, 500)) { const n = ((await page(mods.length)).mods || {}).nodes || []; if (!n.length) break; mods.push(...n); }
      return { user: d.user, mods, total };
    })();
    // a modder's list can hold hundreds of mods: expired ones go, and at most 30 are kept (every mod panel asks for its author)
    for (const [k, v] of AUTHORS) if (AUTHORS.size >= 30 || Date.now() - v.at >= 600e3) AUTHORS.delete(k);
    AUTHORS.set(id, { at: Date.now(), p });
    p.catch(() => AUTHORS.delete(id));
    return p;
  }
  const follows = () => prefs.follow || (prefs.follow = []);
  const followOf = id => follows().find(x => +x.id === +id);
  async function openAuthor(id, mode) {
    id = +id;
    if (!id) return;
    if (S.pane && S.pane.kind === 'author' && S.pane.id === id && S.pane.data && mode !== 'restore') { setPaneMin(false); return; }
    const p = { kind: 'author', id, data: null, q: '', cat: '', show: 'all', likely: false };
    openPane(p, mode);
    try { p.data = await fetchAuthor(id); } catch (e) { p.error = e.message; }
    // what changed since the last visit stays marked during this one
    const f = followOf(id);
    if (f && p.data) {
      p.since = f.seen || 0;
      Object.assign(f, { seen: Date.now(), name: p.data.user.name, avatar: p.data.user.avatar });
      if (S.fnews.counts) delete S.fnews.counts[id];
      savePrefs(); renderModders();
    }
    if (S.pane === p) renderPane();
  }
  function toggleFollow(id) {
    const L = follows(), i = L.findIndex(x => +x.id === id), p = S.pane, d = p && p.kind === 'author' && p.id === id ? p.data : null;
    if (i >= 0) L.splice(i, 1);
    else if (L.length >= 50) { toast('You follow 50 modders', 'Stop following one first.', 'warn', 4000); return; }
    else L.push({ id, name: d ? d.user.name : '', avatar: d ? d.user.avatar : '', seen: Date.now() });
    savePrefs(); renderPane(); renderModders();
    toast(i >= 0 ? 'Not following any more' : `Following ${d ? d.user.name : 'this modder'}`, i >= 0 ? '' : 'Discover shows a badge when they add or update a mod.', 'ok', 3500);
  }
  const AUTHOR_SORTS = [['endorsements', 'Most endorsed'], ['downloads', 'Most downloaded'], ['updatedAt', 'Recently updated'], ['createdAt', 'Newest'], ['name', 'Name']];
  const catOf = m => (m.modCategory && m.modCategory.name) || 'Other';
  const msOf = v => (toDate(v) || new Date(0)).getTime();
  const changedSince = (m, t) => !!t && msOf(m.updatedAt) > t;
  const haveMod = id => ['inst', 'dis'].includes(modStatus(id));
  function authorList(p) {
    const q = p.q.trim().toLowerCase(), s = prefs.authorSort || 'endorsements';
    let list = p.data.mods;
    if (p.cat) list = list.filter(m => catOf(m) === p.cat);
    if (p.show === 'not') list = list.filter(m => !haveMod(m.modId));
    else if (p.show === 'have') list = list.filter(m => haveMod(m.modId));
    else if (p.show === 'since') list = list.filter(m => changedSince(m, p.since));
    if (p.likely) list = list.filter(m => compatOf(m).k !== 'warn');
    if (q) list = list.filter(m => (decode(m.name) + ' ' + stripBB(m.summary)).toLowerCase().includes(q));
    const cmp = s === 'name' ? (a, b) => decode(a.name).localeCompare(decode(b.name)) : s === 'updatedAt' || s === 'createdAt' ? (a, b) => msOf(b[s]) - msOf(a[s]) : (a, b) => (+b[s] || 0) - (+a[s] || 0);
    return list.slice().sort(cmp);
  }
  function authorRow(m, since) {
    const img = perf().pics === 'off' ? '' : m.thumbnailUrl || m.thumbnailLargeUrl;
    const chg = changedSince(m, since) ? `<span class="pill info">${msOf(m.createdAt) > since ? 'New' : 'Updated'}</span>` : '';
    return `<div class="li click au-row" data-act="open-mod" data-id="${+m.modId}" tabindex="0" title="Show this mod">${img ? `<img class="au-thumb" ${IMG.attr(img)} alt="">` : '<span class="au-thumb"></span>'}<div class="li-main"><div class="li-title"><span class="t">${h(decode(m.name))}</span>${chg}${statusPill(modStatus(m.modId))}${compatPill(compatOf(m))}</div>
      <div class="li-sub"><span>${h(catOf(m))}</span><span class="stat" title="Endorsements">${ic('thumb')}${fmtNum(m.endorsements)}</span><span class="stat" title="Downloads">${ic('dl')}${fmtNum(m.downloads)}</span><span>updated ${h(fmtDate(m.updatedAt))}</span></div>${m.summary ? `<div class="au-sum">${h(stripBB(m.summary))}</div>` : ''}</div><span class="li-go">${ic('fwd')}</span></div>`;
  }
  function authorListHtml(p) {
    const list = authorList(p), since = p.since || 0;
    if (!list.length) return '<div class="card"><div class="empty" style="padding:24px 16px">No mod matches these filters.</div></div>';
    if ((prefs.authorGroup || 'none') !== 'cat') return `<div class="card"><div class="list">${list.map(m => authorRow(m, since)).join('')}</div></div>`;
    const groups = {};
    list.forEach(m => (groups[catOf(m)] = groups[catOf(m)] || []).push(m));
    return `<div class="card">${Object.keys(groups).sort((a, b) => groups[b].length - groups[a].length || a.localeCompare(b)).map(c => `<div class="list-group"><div class="lg-head">${h(c)}<span class="n">${groups[c].length}</span></div><div class="list">${groups[c].map(m => authorRow(m, since)).join('')}</div></div>`).join('')}</div>`;
  }
  const avatarHtml = (u, cls) => u.avatar && perf().pics !== 'off' ? `<img class="${cls}" ${IMG.attr(u.avatar)} alt="">` : `<span class="${cls}">${h(String(u.name || '?').slice(0, 1).toUpperCase())}</span>`;
  function authorPane(p) {
    const d = p.data, u = d.user, all = d.mods, since = p.since || 0, g = prefs.authorGroup || 'none';
    const have = all.filter(m => haveMod(m.modId)).length, chg = since ? all.filter(m => changedSince(m, since)).length : 0, fol = !!followOf(u.memberId);
    const cats = {};
    all.forEach(m => { cats[catOf(m)] = (cats[catOf(m)] || 0) + 1; });
    const sum = k => all.reduce((s, m) => s + (+m[k] || 0), 0);
    const shows = [['all', 'All', all.length], ['not', 'Not installed', all.length - have], ['have', 'Installed', have]].concat(chg ? [['since', 'New since last visit', chg]] : []);
    const nexus = `${NEXUS}/users/${+u.memberId}?tab=user+files`;
    return paneHead(u.name, `<a class="icon-btn" href="${h(nexus)}" target="_blank" rel="noopener" title="Open their page on Nexus">${ic('ext')}</a>`)
      + `<div class="pane-body">
        <div class="au-head">${avatarHtml(u, 'au-av')}<div class="au-id"><h2>${h(u.name)}</h2><div class="facts">${u.recognizedAuthor ? '<span>Recognized author</span>' : ''}<span>${plural(d.total, 'Cyberpunk mod')}</span>${u.joined ? `<span>on Nexus since ${h(String(u.joined).slice(0, 4))}</span>` : ''}</div></div>
          <button class="btn${fol ? '' : ' primary'}" data-act="author-follow" data-id="${+u.memberId}" title="${fol ? 'Stop following' : 'Discover shows a badge when they add or update a mod'}">${ic(fol ? 'check' : 'plus')}${fol ? 'Following' : 'Follow'}</button></div>
        <div class="statline"><span class="stat" title="Endorsements of their Cyberpunk mods">${ic('thumb')}${fmtNum(sum('endorsements'))}</span><span class="stat" title="Downloads of their Cyberpunk mods">${ic('dl')}${fmtNum(sum('downloads'))}</span>${have ? `<span class="stat">${ic('check')}you have ${have}</span>` : ''}</div>
        ${chg ? callout('info', `<b>${plural(chg, 'mod')} new or updated since your last visit</b> (${h(fmtWhen(new Date(since)))}). <button class="link-btn" data-act="author-show" data-v="since">Show only those</button>`) : ''}
        <div class="au-tools">
          <div class="searchbar sm">${ic('search')}<input type="search" id="au-q" placeholder="Filter their mods" value="${h(p.q)}" aria-label="Filter their mods"></div>
          <select id="au-sort" aria-label="Sort">${opt(AUTHOR_SORTS, prefs.authorSort || 'endorsements')}</select>
          <select id="au-cat" aria-label="Category">${opt([['', `All categories (${all.length})`]].concat(Object.keys(cats).sort().map(c => [c, `${c} (${cats[c]})`])), p.cat)}</select>
        </div>
        <div class="au-tools"><div class="seg">${shows.map(([v, l, n]) => `<button data-act="author-show" data-v="${v}" class="${p.show === v ? 'on' : ''}">${h(l)} <span class="n">${n}</span></button>`).join('')}</div>
          <label class="chip${p.likely ? ' on' : ''}" title="Hide script mods not updated since ${h(patch().label)}"><input type="checkbox" id="au-likely"${p.likely ? ' checked' : ''}>Likely working</label><span class="spacer"></span>
          <div class="seg">${segBtn('author-group', g, 'none', 'List', 'One list')}${segBtn('author-group', g, 'cat', 'By category', 'One group per Nexus category')}</div></div>
        <div id="au-list">${authorListHtml(p)}</div>
        ${d.total > all.length ? `<p class="dim small">Showing the ${all.length} most endorsed of ${d.total}. <a href="${h(nexus)}" target="_blank" rel="noopener">All of them on Nexus</a></p>` : ''}
      </div>`;
  }
  // in the mod panel: a few more of the same modder's mods, the most endorsed first
  function moreByHtml(p, m) {
    const id = m.uploader && +m.uploader.memberId;
    if (!id) return '';
    if (!p.more) {
      p.more = { loading: true };
      setTimeout(() => fetchAuthor(id).then(d => { p.more = { data: d }; }, e => { p.more = { error: e.message }; }).then(() => { if (S.pane === p) renderPane(); }), 0);
    }
    const d = p.more.data, name = m.uploader.name;
    if (!d) return p.more.error ? '' : `<section class="sect"><div class="sect-head"><h3>More by ${h(name)}</h3></div><div class="sk" style="height:96px"></div></section>`;
    const others = d.mods.filter(x => +x.modId !== +m.modId);
    if (!others.length) return '';
    return `<section class="sect"><div class="sect-head"><h3>More by ${h(d.user.name)}</h3><span class="n">${others.length}</span><span class="spacer"></span><button class="btn sm" data-act="open-author" data-id="${id}">${ic('fwd')}All their mods</button></div><div class="card"><div class="list">${others.slice(0, 5).map(x => authorRow(x, 0)).join('')}</div></div></section>`;
  }

  // ---------- modders on Discover: the ones matching the search, the ones you follow, the ones behind your mods ----------
  // who made each installed Nexus mod and its category, from the update check; kept between starts
  const META = (() => { try { return JSON.parse(localStorage.getItem('cpmods.meta') || '{}') || {}; } catch (e) { return {}; } })();
  const saveMeta = () => { try { localStorage.setItem('cpmods.meta', JSON.stringify(META)); } catch (e) { /* storage blocked */ } };
  const metaOf = m => (m && m.modId && META[+m.modId]) || null;
  // r: the Nexus mods it lists as requirements (removing a mod offers the ones nothing else needs)
  let metaBusy = null, metaRetry = 0;
  const metaTried = new Set();
  async function fetchMeta(ids) {
    while (metaBusy) await metaBusy;
    // a failed lookup (Nexus busy or offline) waits 5 minutes: the Library redraws every second during downloads
    if (Date.now() < metaRetry) return;
    const need = [...new Set(ids.map(Number))].filter(id => id && (!META[id] || !Array.isArray(META[id].r)) && !metaTried.has(id));
    if (!need.length) return;
    need.forEach(id => metaTried.add(id));
    metaBusy = (async () => {
      for (let i = 0; i < need.length; i += 50) {
        const part = need.slice(i, i + 50);
        try {
          const d = await gql(`{ legacyModsByDomain(ids: [${part.map(id => `{gameDomain: "${GAME}", modId: ${+id}}`).join(', ')}]) { nodes { modId author modCategory { name } uploader { memberId name avatar } modRequirements { nexusRequirements { nodes { modId } } } } } }`);
          for (const n of (d.legacyModsByDomain && d.legacyModsByDomain.nodes) || []) META[+n.modId] = { u: n.uploader ? +n.uploader.memberId : 0, n: n.uploader ? n.uploader.name : '', av: n.uploader ? n.uploader.avatar : '', a: n.author || '', c: n.modCategory ? n.modCategory.name : '', r: reqIds(n).filter(Boolean) };
          // hidden or removed on Nexus: no requirements known, so none counted
          part.forEach(id => { if (!META[id]) META[id] = { u: 0, n: '', av: '', a: '', c: '', r: [] }; else if (!Array.isArray(META[id].r)) META[id].r = []; });
        } catch (e) { part.forEach(id => metaTried.delete(id)); metaRetry = Date.now() + 300e3; break; }
      }
      saveMeta();
    })();
    try { await metaBusy; } finally { metaBusy = null; }
  }
  // the modders behind your installed mods, the most mods first, each with the mods you have from them
  function myModders() {
    const by = new Map(), seen = new Set(), dis = new Set(stDis());
    for (const m of stMods().concat(stDis())) {
      const x = metaOf(m);
      if (!x || !x.u || seen.has(+m.modId)) continue;
      seen.add(+m.modId);
      const e = by.get(x.u) || { id: x.u, name: x.n, avatar: x.av, n: 0, mods: [] };
      e.n++; e.mods.push({ id: +m.modId, name: m.name, off: dis.has(m) }); by.set(x.u, e);
    }
    return [...by.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  }
  const modderChip = (x, extra) => `<button class="mdr" data-act="open-author" data-id="${+x.id}" title="See all mods by ${h(x.name || 'this modder')}">${avatarHtml(x, 'mdr-av')}<span class="mdr-name">${h(x.name || 'Modder ' + x.id)}</span>${extra || ''}</button>`;
  const moreTxt = n => n ? '+' + plural(n, 'author') : 'All authors';
  // "Behind your mods" stays one line: chips that do not fit join the box at the end
  function fitModders() {
    const s = $('#b-modders .mdr-strip.one'), more = s && s.querySelector('.mdr-more');
    if (!more) return;
    const chips = [...s.querySelectorAll('.mdr:not(.mdr-more)')];
    let n = +more.dataset.rest;
    chips.forEach(c => { c.hidden = false; });
    more.textContent = moreTxt(n);
    for (let i = chips.length - 1; i >= 0 && s.scrollWidth > s.clientWidth; i--) { chips[i].hidden = true; more.textContent = moreTxt(++n); }
  }
  const modderRO = new ResizeObserver(() => fitModders());
  function renderModders() {
    const box = $('#b-modders');
    if (!box) return;
    const b = S.b, rows = [];
    if (b.q.trim()) { if (b.modders && b.modders.length) rows.push(['Modders', b.modders.map(x => modderChip(x)).join('')]); }
    else {
      const fol = follows(), cnt = S.fnews.counts || {};
      if (fol.length) rows.push(['You follow', fol.slice().sort((x, y) => (cnt[y.id] || 0) - (cnt[x.id] || 0)).map(x => modderChip(x, cnt[x.id] ? `<span class="pill info">${cnt[x.id]} new</span>` : '')).join('')]);
      // everyone with 3 mods or more, the others counted in the box
      const all = myModders(), mine = all.filter(x => !followOf(x.id)), big = mine.filter(x => x.n >= 3), rest = mine.length - big.length;
      if (all.length) rows.push(['Behind your mods', big.map(x => modderChip(x, `<span class="mdr-n">${x.n}</span>`)).join('') + `<button class="mdr mdr-more" data-act="tool" data-tool="authors" data-rest="${rest}" title="Everyone behind your mods, with the mods you have from each">${moreTxt(rest)}</button>`, ' one']);
    }
    setHtml(box, rows.map(([l, chips, cls]) => `<div class="mdr-strip${cls || ''}"><span class="mdr-label">${h(l)}</span>${chips}</div>`).join(''));
    fitModders();
    if (modderRO.box !== box) { modderRO.disconnect(); modderRO.observe(box); modderRO.box = box; }
  }
  // everyone behind your installed mods, with what you have from each
  function authorsPane(p) {
    const all = myModders(), n = all.reduce((s, x) => s + x.n, 0), ids = new Set(all.flatMap(x => x.mods.map(m => m.id)));
    const none = new Set(stMods().concat(stDis()).filter(m => !ids.has(+m.modId)).map(m => +m.modId || m.name)).size;
    return paneHead('Authors of your mods') + `<div class="pane-body">
      <p class="dim" style="margin:0 0 12px">${plural(n, 'mod')} from ${plural(all.length, 'author')}. Click one to see all their mods.</p>
      ${all.length > 8 ? `<div class="searchbar sm" style="margin-bottom:12px">${ic('search')}<input type="search" id="aus-q" placeholder="Filter by author or mod" value="${h(p.q)}" aria-label="Filter by author or mod"></div>` : ''}
      <div id="aus-list">${authorsListHtml(p, all)}</div>
      ${none ? `<p class="dim small">${plural(none, 'installed mod')} without a known Nexus author: installed by hand, or not looked up on Nexus yet.</p>` : ''}
    </div>`;
  }
  function authorsListHtml(p, all) {
    const q = p.q.trim().toLowerCase();
    const list = q ? all.filter(x => (x.name + '\n' + x.mods.map(m => m.name).join('\n')).toLowerCase().includes(q)) : all;
    if (!list.length) return `<div class="card"><div class="empty" style="padding:24px 16px">${all.length ? 'No author or mod matches.' : 'No author known yet.'}</div></div>`;
    return `<div class="card"><div class="list">${list.map(x => `<div class="li click aus-row" data-act="open-author" data-id="${+x.id}" tabindex="0" role="button" title="See all mods by ${h(x.name)}">${avatarHtml(x, 'mdr-av')}<div class="li-main">
      <div class="li-title"><span class="t">${h(x.name || 'Modder ' + x.id)}</span><span class="mdr-n">${plural(x.n, 'mod')}</span>${followOf(x.id) ? '<span class="pill info">Following</span>' : ''}</div>
      <div class="aus-mods">${x.mods.slice().sort((a, b) => a.name.localeCompare(b.name)).map(m => `<button class="aus-mod${m.off ? ' off' : ''}" data-act="open-mod" data-id="${m.id}" title="${m.off ? 'Turned off. ' : ''}Show this mod">${h(m.name)}</button>`).join('')}</div></div><span class="li-go">${ic('fwd')}</span></div>`).join('')}</div></div>`;
  }
  function openAuthors(mode) {
    openPane({ kind: 'authors', q: '' }, mode);
    // who made each mod comes from the update check; look up the missing ones once
    const L = S.lib, need = [...new Set(stMods().concat(stDis()).filter(m => srcOf(m) === 'nexus' && m.modId && !META[+m.modId]).map(m => +m.modId))];
    if (need.length && !L.metaTried) { L.metaTried = true; fetchMeta(need).then(() => { if (S.pane && S.pane.kind === 'authors') renderPane(); renderModders(); }); }
  }
  // how many mods each followed modder added or updated since your last visit to their page (one request, every 10 minutes)
  async function loadFollowNews() {
    const L = follows(), F = S.fnews;
    if (!L.length || F.loading || Date.now() - F.at < 600e3) return;
    F.loading = true;
    try {
      const min = Math.min(...L.map(x => x.seen || Date.now()));
      const d = await gql('query($f: ModsFilter) { mods(filter: $f, sort: [{ updatedAt: { direction: DESC } }], count: 100) { nodes { updatedAt uploader { memberId } } } }', { f: { gameDomainName: [{ value: GAME, op: 'EQUALS' }], filter: [{ op: 'OR', uploaderId: L.map(x => ({ value: String(x.id), op: 'EQUALS' })) }], updatedAt: [{ value: String(Math.floor(min / 1000)), op: 'GTE' }] } });
      const c = {};
      for (const n of (d.mods && d.mods.nodes) || []) { const f = followOf(n.uploader && n.uploader.memberId); if (f && msOf(n.updatedAt) > (f.seen || 0)) c[f.id] = (c[f.id] || 0) + 1; }
      F.counts = c;
    } catch (e) { /* no badges this time */ }
    F.at = Date.now(); F.loading = false;
    renderModders();
  }
  // modders whose name matches the search (part of a word works: "cyanide" finds theCyanideX)
  async function loadModderMatches() {
    const b = S.b, q = b.q.replace(/[*%?]/g, ' ').trim(), seq = b.seq;
    b.modders = null;
    renderModders();
    if (q.length < 3) return;
    try {
      const d = await gql('query($f: ModsFilter) { mods(filter: $f, sort: [{ endorsements: { direction: DESC } }], count: 60) { nodes { uploader { memberId name avatar } } } }', { f: { gameDomainName: [{ value: GAME, op: 'EQUALS' }], uploader: [{ value: q, op: 'WILDCARD' }] } });
      if (seq !== b.seq) return;
      const by = new Map();
      for (const n of (d.mods && d.mods.nodes) || []) { const u = n.uploader; if (u && +u.memberId && !by.has(+u.memberId)) by.set(+u.memberId, { id: +u.memberId, name: u.name, avatar: u.avatar }); }
      b.modders = [...by.values()].slice(0, 8);
    } catch (e) { b.modders = null; }
    renderModders();
  }

  // collection details
  async function openCollection(slug, mode) {
    if (!slug) return;
    if (S.pane && S.pane.kind === 'col' && S.pane.slug === slug && S.pane.data && mode !== 'restore') { setPaneMin(false); return; }
    const p = { kind: 'col', slug, data: null, filter: 'all', q: '', showAll: false };
    openPane(p, mode);
    try {
      const d = await gql(`query($s: String!) { collection(slug: $s, domainName: "${GAME}") { slug name summary description endorsements totalDownloads user { name } tileImage { url } headerImage { url } category { name } latestPublishedRevision { revisionNumber modCount totalSize updatedAt adultContent gameVersions { reference } modFiles { fileId optional file { fileId name version category date sizeInBytes mod { modId name author updatedAt adultContent modCategory { name } } } } } } }`, { s: slug });
      if (!d.collection) throw new Error('Collection not found');
      p.data = d.collection;
    } catch (e) { p.error = e.message; }
    if (S.pane === p) renderPane();
  }
  function colRows(col) {
    const mf = ((col.latestPublishedRevision && col.latestPublishedRevision.modFiles) || []).filter(x => x.file && x.file.mod), per = {};
    mf.forEach(x => { per[x.file.mod.modId] = (per[x.file.mod.modId] || 0) + 1; });
    return mf.map(x => {
      const mod = x.file.mod, id = +mod.modId, fid = +x.fileId;
      let status = 'missing';
      if (stMods().some(m => +m.fileId === fid)) status = 'inst';
      else if (FW[id] && stMods().some(m => +m.modId === id)) status = 'fw';
      else if (stMods().some(m => +m.modId === id)) status = 'other';
      else if (stDis().some(m => +m.modId === id)) status = 'dis';
      else if (stQueue().some(q => +q.fileId === fid && !q.done)) status = 'q';
      return { x, mod, id, fid, status, optional: !!x.optional, name: per[mod.modId] > 1 ? `${decode(mod.name)} - ${decode(x.file.name)}` : decode(mod.name) };
    }).sort((a, b) => (a.optional - b.optional) || a.name.localeCompare(b.name));
  }
  function colPane(p) {
    const col = p.data, r = col.latestPublishedRevision || {}, pt = patch(), rows = colRows(col), ok = gvOk(col);
    const missReq = rows.filter(x => x.status === 'missing' && !x.optional && !FW[x.id]), missAll = rows.filter(x => x.status === 'missing' && !FW[x.id]);
    const have = rows.filter(x => ['inst', 'fw', 'other'].includes(x.status)).length;
    const segs = [['all', 'All', rows.length], ['missing', 'Missing', missAll.length], ['have', 'Installed', have], ['optional', 'Optional', rows.filter(x => x.optional).length]];
    const hero = [col.headerImage && col.headerImage.url, col.tileImage && col.tileImage.url].find(u => u && !badImgs.has(u));
    return paneHead(decode(col.name), `<a class="icon-btn" href="${NEXUS_NEXT}/collections/${encodeURIComponent(col.slug)}" target="_blank" rel="noopener" title="Open on Nexus">${ic('ext')}</a>`)
      + (hero && perf().pics !== 'off' ? `<img class="pane-hero" ${IMG.attr(hero)} alt="">` : '')
      + `<div class="pane-body">
        <h2>${h(decode(col.name))}</h2>
        <div class="facts"><span>by ${h(col.user ? col.user.name : '?')}</span>${col.category ? `<span>${h(col.category.name)}</span>` : ''}<span>revision ${h(r.revisionNumber)}</span><span>${fmtSize(r.totalSize)}</span></div>
        <div class="statrow"><div class="statbox"><b>${rows.length}</b><span>mods</span></div><div class="statbox"><b>${have}</b><span>you have</span></div><div class="statbox"><b>${missReq.length}</b><span>required, missing</span></div></div>
        ${ok ? callout('ok', `<b>Built for game ${h(gvList(col)[0] || '?')}</b>, your version.`) : callout('warn', `<b>Built for game ${h(gvList(col)[0] || '?')}.</b> Some of these mods may be broken on ${h(pt.label)}.`)}
        <div class="action-card"><div class="action-row"><div class="action-file"><b>Get what you are missing</b><span>Each mod needs one "Slow download" click on Nexus; pages open one after another.</span></div></div>
          <div class="toolbar" style="margin-top:12px"><button class="btn primary" data-act="col-queue" data-scope="req"${missReq.length ? '' : ' disabled'}>Queue ${missReq.length} required</button><button class="btn" data-act="col-queue" data-scope="all"${missAll.length ? '' : ' disabled'}>Queue all ${missAll.length} missing</button></div></div>
        <div class="tabs" style="gap:8px;padding-top:10px;padding-bottom:10px"><div class="seg">${segs.map(([v, l, n]) => `<button data-act="col-filter" data-v="${v}" class="${p.filter === v ? 'on' : ''}">${l} <span class="n">${n}</span></button>`).join('')}</div><input type="search" id="col-q" placeholder="Filter" value="${h(p.q)}" style="flex:1;min-width:120px"></div>
        <div id="colrows">${colRowsHtml(p, rows)}</div>
        ${col.description || col.summary ? `<div class="sub-label" style="margin-top:24px">About</div><div class="bb">${bbToHtml(col.description || col.summary)}</div>` : ''}
      </div>`;
  }
  function colRowsHtml(p, rows) {
    const q = p.q.trim().toLowerCase();
    let list = rows;
    if (p.filter === 'missing') list = list.filter(x => x.status === 'missing' && !FW[x.id]);
    else if (p.filter === 'have') list = list.filter(x => ['inst', 'fw', 'other'].includes(x.status));
    else if (p.filter === 'optional') list = list.filter(x => x.optional);
    if (q) list = list.filter(x => x.name.toLowerCase().includes(q));
    const shown = p.showAll ? list : list.slice(0, 120), pt = patch();
    if (!list.length) return '<div class="empty">No mods match.</div>';
    const st = { inst: '<span class="pill accent">Installed</span>', fw: '<span class="pill ok">Framework</span>', other: '<span class="pill muted">Other version</span>', dis: '<span class="pill">Disabled</span>', q: '<span class="pill info">Queued</span>', missing: '' };
    return `<div class="card"><div class="list">${shown.map(row => {
      const f = row.x.file, pre = f.date < pt.epoch;
      return `<div class="li click" data-act="open-mod" data-id="${row.id}" tabindex="0" role="button" title="Show this mod"><div class="li-main"><div class="li-title"><span class="t">${h(decode(row.mod.name))}</span>${row.optional ? '<span class="pill">optional</span>' : ''}${st[row.status]}</div>
        <div class="li-sub"><span>${h(decode(f.name))} v${h(f.version || '?')}</span><span style="color:${pre ? 'var(--text3)' : 'var(--ok)'}">${fmtDate(f.date)}</span></div></div>
        <div class="li-acts">${row.status === 'missing' ? `<button class="btn sm" data-act="get" data-mod="${row.id}" data-file="${row.fid}" data-name="${h(row.name)}">Download</button>` : ''}<span class="li-go">${ic('fwd')}</span></div></div>`;
    }).join('')}</div></div>${list.length > shown.length ? `<div class="foot"><button class="btn sm" data-act="col-all">Show all ${list.length}</button></div>` : ''}`;
  }
  async function colQueue(scope) {
    const p = S.pane;
    if (!p || p.kind !== 'col') return;
    const rows = colRows(p.data).filter(x => x.status === 'missing' && !FW[x.id] && (scope === 'all' || !x.optional));
    if (!rows.length) return;
    if (!await ask({ title: `Queue ${plural(rows.length, 'mod')}?`, body: `From <b>${h(decode(p.data.name))}</b>. The first Nexus page opens now. After each <b>Slow download</b> click, cpmods installs the file and opens the next page.`, ok: 'Queue and start' })) return;
    queueAdd(rows.map(x => ({ modId: x.id, fileId: x.fid, name: x.name, why: 'Collection: ' + decode(p.data.name) })), true);
  }

  // ---------- saves browser: each save with its picture, grouped by playthrough ----------
  const SAVE_KIND = { Manual: 'Manual', Auto: 'Auto', Quick: 'Quick', PointOfNoReturn: 'Point of no return', EndGame: 'End game' };
  const savePic = n => `/api/savepic?n=${encodeURIComponent(n)}&t=${TOKEN}`;
  function savesPane(p) {
    const intro = 'Newest first, grouped by playthrough. Name a playthrough (yours, a friend\'s) and protect it: cpmods then copies its saves before every launch.';
    return toolShell(p, 'Saves', intro, () => {
      const d = p.data, pts = d.playthroughs || {}, copies = d.copies || {}, by = new Map();
      for (const s of d.saves || []) { const k = s.pt || ''; if (!by.has(k)) by.set(k, []); by.get(k).push(s); }
      for (const l of by.values()) l.sort((a, b) => String(b.time).localeCompare(String(a.time)));
      const groups = [...by.entries()].sort((a, b) => String(b[1][0].time).localeCompare(String(a[1][0].time)));
      const top = `<div class="toolbar" style="margin-bottom:14px"><span class="dim small">${plural((d.saves || []).length, 'save')} in ${plural(groups.length, 'playthrough')}</span><span class="spacer"></span><button class="btn sm" data-act="open-loc" data-loc="saves">${ic('folder')}Open the saves folder</button><button class="btn sm" data-act="saves-copies">${ic('history')}Save copies</button></div>`;
      if (!groups.length) return top + '<div class="card"><div class="empty"><h3>No saves yet</h3>Play once and your saves show here.</div></div>';
      return top + groups.map(([id, list]) => {
        const s0 = list[0], info = pts[id] || {}, open = !!(p.open && p.open[id]), shown = open ? list : list.slice(0, 6);
        const who = [s0.life, s0.body ? (s0.body === 'Female' ? 'female V' : 'male V') : ''].filter(Boolean).join(', ');
        const facts = [who, s0.level != null ? 'level ' + Math.round(s0.level) : '', s0.cred != null ? 'street cred ' + Math.round(s0.cred) : '', s0.play ? fmtDur(s0.play) + ' played' : '', s0.diff].filter(Boolean).join(' · ');
        const ctl = id ? `<div class="pt-ctl"><input class="pt-name" data-pt="${h(id)}" value="${h(info.label || '')}" placeholder="Name it, e.g. Alex's game" maxlength="40" aria-label="Name of this playthrough">
            <label class="check-row pt-prot" title="Copies the saves of this playthrough before every launch (only when they changed), so nobody can lose them by saving over them"><span class="switch"><input type="checkbox" data-ptprot="${h(id)}"${info.protect ? ' checked' : ''} aria-label="Copy before every launch"><span></span></span><span>Copy before every launch</span></label></div>` : '';
        const prot = info.protect ? `<div class="pt-copy">${ic('shield')}<span>${copies[id] ? `Last copy ${h(fmtWhen(copies[id]))}.` : 'Copied before the next launch.'} cpmods keeps the last 10 copies.</span><button class="link-btn" data-act="saves-copies">Restore from a copy</button></div>` : '';
        const tiles = shown.map(s => `<div class="save-tile" title="${h(s.name)}${s.patch ? ' · game ' + h(s.patch) : ''}${s.modded ? ' · made with mods' : ''}"><div class="save-pic">${s.pic ? `<img ${IMG.attr(savePic(s.name))} alt="">` : ''}<span class="save-kind k-${h(s.kind)}">${h(SAVE_KIND[s.kind] || s.kind)}</span></div><div class="save-info"><b>${h(fmtWhen(s.time))}</b><span>${s.level != null ? 'Level ' + Math.round(s.level) : ''}${s.play ? ' · ' + fmtDur(s.play) : ''}</span></div></div>`).join('');
        return `<section class="card pt-card${info.protect ? ' prot' : ''}"><div class="pt-head"><div class="pt-title"><b>${h(info.label || (id ? 'Playthrough' : 'Saves without details'))}</b><span>${h(facts)}</span></div><span class="dim small">${plural(list.length, 'save')}, last ${h(fmtWhen(s0.time))}</span></div>${ctl}${prot}
          <div class="save-grid">${tiles}</div>${list.length > 6 ? `<button class="link-btn small pt-more" data-act="saves-more" data-pt="${h(id)}">${open ? 'Show fewer' : `Show all ${list.length} saves`}</button>` : ''}</section>`;
      }).join('');
    });
  }
  async function savePlaythrough(id, ch) {
    const p = S.pane;
    if (!p || p.kind !== 'saves' || !p.data) return;
    const cur = (p.data.playthroughs || {})[id] || {};
    const label = ch.label != null ? ch.label : cur.label || '', protect = ch.protect != null ? ch.protect : !!cur.protect;
    try {
      const r = await api('/api/saves', { op: 'label', id, label, protect });
      p.data.playthroughs = r.playthroughs || {};
      if (S.pane === p) renderPane();
      toast(ch.protect != null ? (protect ? 'Protected' : 'No longer copied before every launch') : 'Saved', ch.protect ? 'Its saves are copied now and before every launch when they changed.' : '', 'ok', 3500);
    } catch (e) { toast('Could not save', e.message, 'bad', 8000); }
  }

  // ---------- play sessions: every launch, how long, how it ended, and which mods changed since the one before ----------
  function sessionsHtml(j) {
    const sets = (j.sets || []).map(x => arr(x)), ses = (j.sessions || []).filter(Boolean), g = S.st && S.st.game, now = Date.now();
    const crashes = (j.crashes || []).map(c => Object.assign({ t: +toDate(c.time) }, c)).filter(c => c.t);
    let last = null;
    const rows = ses.map((s, i) => {
      const at = +toDate(s.at), next = ses[i + 1] ? +toDate(ses[i + 1].at) : Infinity, end = s.end ? +toDate(s.end) : null;
      const running = !end && i === ses.length - 1 && !!(g && g.running);
      const crash = crashes.find(c => c.t >= at - 60e3 && c.t < Math.min(next, (end || next) + 3 * 60e3));
      const cur = s.vanilla ? null : sets[s.set] || [], prev = last;
      if (cur) last = cur;
      return { s, at, crash, result: crash ? 'crash' : running ? 'running' : end ? 'clean' : 'ended', secs: end ? (end - at) / 1000 : running ? (now - at) / 1000 : null,
        add: cur && prev ? cur.filter(x => !prev.includes(x)) : [], rem: cur && prev ? prev.filter(x => !cur.includes(x)) : [], n: cur ? cur.length : 0 };
    }).reverse().slice(0, 80);
    const total = rows.reduce((a, r) => a + (r.secs || 0), 0), nCrash = rows.filter(r => r.result === 'crash').length, max = Math.max(60, ...rows.map(r => r.secs || 0));
    const LBL = { clean: ['ok', 'Closed normally'], crash: ['bad', 'Crashed'], running: ['info', 'Playing now'], ended: ['muted', 'End not recorded'] };
    const names = (l, cls, sign) => l.length ? `<span class="ses-${cls}" title="${h(l.join('\n'))}"><b>${sign}${l.length}</b> ${h(l.slice(0, 3).join(', '))}${l.length > 3 ? ` and ${l.length - 3} more` : ''}</span>` : '';
    let day = '';
    const body = rows.map(r => {
      const d = new Date(r.at).toDateString(), head = d !== day ? `<div class="ses-day">${h(fmtDay(r.at))}</div>` : '';
      day = d;
      const L = LBL[r.result], tags = (r.s.vanilla ? '<span class="pill muted">Without mods</span>' : `<span class="dim small">${plural(r.n, 'mod')}</span>`) + (r.s.bisect ? '<span class="pill info">Troubleshooting</span>' : '');
      const crash = r.crash ? `<button class="link-btn small" data-act="open-crash" data-id="${h(r.crash.id)}">Crash report</button>` : '';
      const chg = r.add.length || r.rem.length ? `<div class="ses-chg">${names(r.add, 'add', '+')}${names(r.rem, 'rem', '-')}</div>` : '';
      return `${head}<div class="ses s-${r.result}"><span class="ses-dot"></span><div class="ses-main"><div class="ses-top"><b>${h(new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</b><span class="stag s-${L[0]}">${L[1]}</span>${tags}${crash}<span class="spacer"></span><span class="ses-dur">${r.secs != null ? fmtDur(r.secs) : ''}</span></div>
        ${r.secs != null ? `<div class="ses-bar"><i style="width:${Math.max(1.5, Math.min(100, r.secs / max * 100)).toFixed(1)}%"></i></div>` : ''}${chg}</div></div>`;
    }).join('');
    return `<div class="card"><div class="card-head"><span class="dim small">${plural(rows.length, 'session')} · ${fmtDur(total)} played · ${plural(nCrash, 'crash', 'crashes')}. Changes are the mods turned on or off since the session before.</span></div><div class="card-body ses-list">${body}</div></div>`;
  }
  function fmtDay(t) {
    const d = new Date(t), today = new Date(); today.setHours(0, 0, 0, 0);
    const diff = Math.round((today - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  // ---------- Ctrl+K: one box for pages, actions, settings, your mods and Nexus ----------
  function paletteItems(q) {
    const out = [], add = (group, label, sub, run, kw, icon) => out.push({ group, label, sub: sub || '', run, icon, k: `${label} ${sub || ''} ${kw || ''}`.toLowerCase() });
    const g = S.st && S.st.game;
    PAGES.forEach(([k, l]) => add('Pages', l, 'Open the ' + l + ' page', () => go(k), k, k));
    if (g && !g.missing && !g.running) { add('Actions', 'Play', 'Launch Cyberpunk 2077', () => sys('play'), 'launch start game run', 'play'); if (!S.st.vanilla) add('Actions', 'Play without mods, once', 'Your mods come back when the game closes', () => vanillaStart(), 'vanilla launch', 'play'); }
    if (g && g.running) add('Actions', 'Force close the game', '', () => killGame(), 'kill stop', 'stop');
    add('Actions', 'Check for updates', 'Look for newer versions of your mods', () => { go('library'); checkUpdates(); }, 'update', 'refresh');
    add('Actions', 'Saves', 'Browse saves and protect a playthrough', () => openTool('saves'), 'save game playthrough friend', 'save');
    add('Actions', 'Backups', 'Restore points, save copies, mod settings', () => openTool('backups'), 'restore undo', 'history');
    add('Actions', 'Profiles', 'Named sets of mods', () => openTool('profiles'), 'profile set', 'collections');
    add('Actions', 'Key bindings', 'Which key does what, and clashes', () => openTool('keys'), 'keys hotkeys keyboard', 'key2');
    add('Actions', 'Modpacks', 'Share or get a set of mods with a code', () => openTool('packs'), 'share code friend', 'share');
    add('Actions', 'Find the problem mod', 'Troubleshoot crashes by halves', () => openBisect(), 'bisect troubleshoot crash', 'bug');
    add('Actions', 'Find existing mods', 'Mods installed before cpmods', () => openTool('discover'), 'adopt scan', 'scan');
    add('Actions', 'Game logs', 'Read the game and mod logs', () => openTool('gamelog'), 'log check', 'file');
    add('Actions', 'Activity log', 'What cpmods did', () => openTool('log'), 'log history', 'file');
    add('Actions', 'Open the game folder', '', () => sysQuiet({ op: 'folder' }), 'folder explorer', 'folder');
    add('Actions', 'Open the downloads folder', '', () => sysQuiet({ op: 'downloads' }), 'folder', 'folder');
    SECTIONS.forEach(x => add('Settings', x.t, 'Settings', () => openSettings(x.k), x.kw, x.i));
    if (S.st) libItems().forEach(m => add('Your mods', m.name, [m.on ? 'On' : 'Off', m.version ? 'v' + String(m.version).replace(/^v/i, '') : '', m.fw ? 'framework' : ''].filter(Boolean).join(' · '), () => { if (m.modId) openMod(m.modId); else openFiles(m.name); }, (metaOf(m) || {}).a || '', 'library'));
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = words.length ? out.filter(x => words.every(w => x.k.includes(w))).sort((a, b) => (b.label.toLowerCase().startsWith(words[0]) - a.label.toLowerCase().startsWith(words[0]))) : out.filter(x => x.group !== 'Your mods');
    const order = ['Pages', 'Actions', 'Your mods', 'Settings'], list = order.flatMap(gr => hits.filter(x => x.group === gr).slice(0, gr === 'Your mods' ? 8 : 6));
    if (q.trim()) {
      list.push({ group: 'Search', label: `Search Nexus for "${q.trim()}"`, sub: 'On the Discover page', icon: 'search', run: () => { S.b.q = q.trim(); go('discover'); loadBrowse(true); } });
      list.push({ group: 'Search', label: `Search settings for "${q.trim()}"`, sub: '', icon: 'gear', run: () => { S.setQ = q.trim(); go('settings'); } });
    }
    return list;
  }
  function openPalette() {
    const m = $('#modal');
    if (!m.hidden) return;
    let q = '', sel = 0, list = [];
    m.innerHTML = `<div class="modal-card cmdk" role="dialog" aria-modal="true" aria-label="Search everything"><div class="cmdk-in">${ic('search')}<input id="cmdk-q" type="text" placeholder="Pages, actions, settings, your mods, Nexus..." autocomplete="off" spellcheck="false" aria-label="Search everything"><kbd>Esc</kbd></div><div class="cmdk-list" id="cmdk-list" role="listbox"></div></div>`;
    m.hidden = false;
    const box = $('#cmdk-list'), inp = $('#cmdk-q');
    const draw = () => {
      list = paletteItems(q); sel = Math.min(sel, Math.max(0, list.length - 1));
      let gr = '';
      box.innerHTML = list.length ? list.map((x, i) => { const head = x.group !== gr ? `<div class="cmdk-group">${h(x.group)}</div>` : ''; gr = x.group; return `${head}<button class="cmdk-item${i === sel ? ' on' : ''}" data-i="${i}" role="option" aria-selected="${i === sel}">${ic(x.icon || 'fwd')}<span class="cmdk-t">${h(x.label)}</span>${x.sub ? `<span class="cmdk-s">${h(x.sub)}</span>` : ''}</button>`; }).join('') : '<div class="cmdk-none">Nothing matches.</div>';
      const on = box.querySelector('.cmdk-item.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const done = run => { m.hidden = true; m.innerHTML = ''; document.removeEventListener('keydown', kd, true); m.onclick = null; m.oninput = null; m.onmousemove = null; if (run) run(); };
    const kd = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % Math.max(1, list.length); draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const x = list[sel]; if (x) done(x.run); }
    };
    document.addEventListener('keydown', kd, true);
    m.oninput = e => { if (e.target === inp) { q = inp.value; sel = 0; draw(); } };
    m.onclick = e => { const b = e.target.closest('.cmdk-item'); if (b) done(list[+b.dataset.i].run); else if (e.target === m) done(); };
    m.onmousemove = e => { const b = e.target.closest('.cmdk-item'); if (b && +b.dataset.i !== sel) { sel = +b.dataset.i; box.querySelectorAll('.cmdk-item').forEach(x => x.classList.toggle('on', +x.dataset.i === sel)); } };
    draw(); inp.focus();
  }

  // ---------- settings editor: a mod's own config files, checked as you type ----------
  async function openCfg(name, mode) {
    const p = { kind: 'cfg', name, files: null, cur: null };
    openPane(p, mode);
    try { p.files = (await api('/api/modfiles?name=' + encodeURIComponent(name))).files || []; } catch (e) { p.error = e.message; }
    if (p.files && p.files.length === 1) return cfgLoad(p, p.files[0].path);
    if (S.pane === p) renderPane();
  }
  // typed changes not saved yet, per mod and file: leaving the editor (Escape, Back, another file) keeps them until that file opens again
  const CFG_DRAFTS = new Map(), cfgKey = (p, path) => p.name + '|' + path;
  function cfgKeep(p) { const c = p.cur; if (!c || c.text == null) return; if (c.text !== c.orig) CFG_DRAFTS.set(cfgKey(p, c.path), { orig: c.orig, text: c.text }); else CFG_DRAFTS.delete(cfgKey(p, c.path)); }
  function cfgLeft(p) { const c = p && p.cur; if (c && c.text != null && c.text !== c.orig) toast('Not saved yet', `Your changes to ${c.path.split('\\').pop()} are kept until you open it again in ${p.name}'s settings files.`, 'warn', 8000); }
  async function cfgLoad(p, path) {
    cfgLeft(p);
    p.cur = { path, loading: true };
    if (S.pane === p) renderPane();
    try { const r = await api(`/api/modfile?name=${encodeURIComponent(p.name)}&path=${encodeURIComponent(path)}`), d = CFG_DRAFTS.get(cfgKey(p, r.path)); p.cur = { path: r.path, text: d && d.orig === r.text ? d.text : r.text, orig: r.text, reset: r.reset, undo: r.undo, own: r.own }; }
    catch (e) { p.cur = { path, error: e.message }; }
    if (S.pane === p) { renderPane(); cfgCheck(p); }
  }
  // JSON and XML must be valid to save; INI, YAML and TOML get a lighter look (the file may use a dialect)
  function cfgProblem(path, text) {
    const ext = (path.match(/\.[^.\\]+$/) || [''])[0].toLowerCase(), lineOf = i => text.slice(0, i).split('\n').length;
    if (ext === '.json') {
      try { JSON.parse(text); return null; }
      catch (e) { const pos = /position (\d+)/.exec(e.message), lc = /line (\d+) column (\d+)/.exec(e.message); return { hard: true, msg: lc ? `Line ${lc[1]}, column ${lc[2]}: ${e.message.replace(/ in JSON.*$/, '')}` : pos ? `Line ${lineOf(+pos[1])}: ${e.message.replace(/ in JSON.*$/, '')}` : e.message }; }
    }
    if (ext === '.xml') { const d = new DOMParser().parseFromString(text, 'application/xml'), er = d.querySelector('parsererror'); return er ? { hard: true, msg: er.textContent.split('\n').filter(Boolean).slice(0, 2).join(' ') } : null; }
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].replace(/\r$/, ''), t = l.trim();
      if (!t || /^[#;]/.test(t)) continue;
      if (ext === '.yaml' || ext === '.yml') { if (/^\t/.test(l)) return { msg: `Line ${i + 1}: YAML cannot indent with tabs` }; if ((t.match(/"/g) || []).length % 2) return { msg: `Line ${i + 1}: a quote is not closed` }; }
      else if (ext === '.ini' || ext === '.cfg' || ext === '.conf' || ext === '.toml') { if (!/^\[[^\]]+\]$/.test(t) && !/^[^=]+=/.test(t) && !/^[^:]+:/.test(t)) return { msg: `Line ${i + 1}: expected [section] or name = value` }; }
    }
    return null;
  }
  function cfgCheck(p) {
    const c = p.cur, el = $('#cfg-check'), btn = $('#cfg-save');
    if (!c || c.text == null || !el) return;
    const pr = cfgProblem(c.path, c.text), changed = c.text !== c.orig;
    c.bad = pr;
    el.className = 'cfg-check ' + (pr ? (pr.hard ? 'bad' : 'warn') : 'ok');
    el.innerHTML = pr ? `${ic('alert')}<span>${h(pr.msg)}</span>` : `${ic('check')}<span>${changed ? 'Looks valid. Not saved yet.' : 'Saved. Looks valid.'}</span>`;
    if (btn) { btn.disabled = !changed; btn.textContent = pr && pr.hard ? 'Save anyway' : 'Save'; btn.classList.toggle('danger', !!(pr && pr.hard)); }
    const rv = $('#cfg-revert'); if (rv) rv.disabled = !changed;
  }
  function cfgPane(p) {
    const head = paneHead('Settings files');
    if (p.error) return head + `<div class="pane-body"><div class="err">${h(p.error)}</div></div>`;
    if (!p.files) return paneLoading('Settings files');
    const c = p.cur, short = x => x.split('\\').slice(-2).join('\\');
    const files = `<div class="cfg-files">${p.files.map(f => `<button class="cfg-file${c && c.path === f.path ? ' on' : ''}" data-act="cfg-file" data-path="${h(f.path)}" title="${h(f.path)}">${ic('file')}<span class="cfg-fn">${h(short(f.path))}</span>${f.own ? '' : '<span class="pill muted" title="Written by the mod itself, not part of its download">written by the mod</span>'}${CFG_DRAFTS.has(cfgKey(p, f.path)) ? '<span class="pill warn" title="You typed changes here that are not saved yet">not saved</span>' : ''}${f.edited ? '<span class="pill info" title="Changed after the mod was installed">changed</span>' : ''}</button>`).join('')}</div>`;
    let ed = '';
    if (c && c.loading) ed = '<div class="sk" style="height:320px;margin-top:14px"></div>';
    else if (c && c.error) ed = `<div class="err">${h(c.error)}</div>`;
    else if (c) ed = `<div class="cfg-ed"><div class="cfg-path mono-path">${h(c.path)}</div><textarea id="cfg-text" class="cfg-text" spellcheck="false" autocomplete="off" aria-label="Contents of ${h(c.path)}">${h(c.text)}</textarea>
        <div class="cfg-check" id="cfg-check"></div>
        <div class="toolbar cfg-acts"><button class="btn primary" id="cfg-save" data-act="cfg-save" disabled>Save</button><button class="btn" id="cfg-revert" data-act="cfg-revert" disabled>Undo my typing</button><span class="spacer"></span>${c.undo ? '<button class="btn ghost" data-act="cfg-undo" title="The file as it was before the last save from here">Put back the previous version</button>' : ''}${c.reset ? '<button class="btn ghost" data-act="cfg-default" title="The file as the mod\'s download has it">Reset to the mod\'s default</button>' : ''}<button class="icon-btn" data-act="reveal" data-path="${h(c.path)}" title="Show in its folder" aria-label="Show in its folder">${ic('folder')}</button></div>
        <p class="dim small">Ctrl+S saves. The game reads most settings when it starts, so changes apply at the next launch.</p></div>`;
    return head + `<div class="pane-body"><h2>${h(p.name)}</h2><p class="muted" style="margin:0 0 14px">Settings files of this mod. JSON and XML must be valid to save; the others get a quick check.</p>${p.files.length ? files : '<div class="card"><div class="empty"><h3>No settings files</h3>This mod has no text settings files (.json, .ini, .yaml, .xml, .toml) in the game folder.</div></div>'}${ed}</div>`;
  }
  async function cfgSave(p, op) {
    const c = p.cur;
    if (!c) return;
    if (op === 'default' && !await ask({ title: 'Reset to the mod\'s default?', body: `<b>${h(c.path)}</b> goes back to the file in the mod's download. "Put back the previous version" undoes it.`, ok: 'Reset' })) return;
    try {
      const r = await api('/api/modfile', op === 'save' ? { op, name: p.name, path: c.path, text: c.text, force: !!(c.bad && c.bad.hard) } : { op, name: p.name, path: c.path });
      Object.assign(c, { text: r.text, orig: r.text, undo: r.undo }); cfgKeep(p);
      const f = p.files.find(x => x.path === c.path); if (f) f.edited = true;
      if (S.pane === p) { renderPane(); cfgCheck(p); }
      toast(op === 'save' ? 'Saved' : op === 'undo' ? 'Previous version back' : 'Default back', 'Applies the next time the game starts.', 'ok', 3000);
    } catch (e) { toast('Not saved', e.message, 'bad', 10000); }
  }

  // tool panes
  function openTool(tool, mode) {
    // old links (#/library/tool/compat): it is a page now
    if (tool === 'compat') return go('compat');
    if (tool === 'bisect') return openBisect(mode);
    if (tool === 'discover') return runTool({ kind: 'discover', sel: {}, open: {} }, '/api/discover', (d, p) => { (d.mods || []).forEach(m => { if (!m.vortex && !m.framework) p.sel[m.id] = true; }); }, mode);
    if (tool === 'gamelog') return runTool({ kind: 'gamelog' }, '/api/check', null, mode);
    if (tool === 'log') return runTool({ kind: 'log' }, '/api/log', null, mode);
    if (tool === 'backups') return runTool({ kind: 'backups', tab: S.pane && S.pane.kind === 'backups' ? S.pane.tab : 'points', plans: {} }, '/api/backups', null, mode);
    if (tool === 'profiles') return runTool({ kind: 'profiles' }, '/api/profiles', null, mode);
    if (tool === 'keys') return runTool({ kind: 'keys' }, '/api/keymap', null, mode);
    if (tool === 'packs') return openPane({ kind: 'packs' }, mode);
    if (tool === 'saves') return runTool({ kind: 'saves', open: {} }, '/api/saves', null, mode);
    if (tool === 'authors') return openAuthors(mode);
    if (tool === 'launchopts') { openPane({ kind: 'launchopts' }, mode); loadSteam(); }
  }
  async function runTool(p, url, after, mode) {
    p.loading = true;
    openPane(p, mode);
    try { p.data = await api(url); if (after) after(p.data, p); } catch (e) { p.error = e.message; }
    p.loading = false;
    if (S.pane === p) renderPane();
  }
  function toolShell(p, title, intro, inner) {
    return paneHead(title) + `<div class="pane-body"><h2>${h(title)}</h2><p class="muted" style="margin:0 0 16px">${intro}</p>${p.loading ? '<div class="callout neutral"><span class="spin"></span><div>Working on it. This can take a few seconds.</div></div>' : p.error ? `<div class="err">${h(p.error)}</div>` : inner()}</div>`;
  }
  const ISSUE_KIND = { requirement: 'Missing requirement', files: 'Same files', archive: 'Asset overlap', note: 'Author note', script: 'Script clash', tweak: 'Shared tweaks', outdated: 'Not updated' };
  function pageCompat(el) {
    const L = S.lib, d = L.compat;
    el.innerHTML = `<header class="page-head"><div class="ph-top">
        <div><h1>Compatibility</h1><p class="sub">Problems between your mods, worst first, each with its fixes on the right: missing requirements, files or game assets two mods both change, and code not updated for the current patch.</p></div>
        <div class="ph-actions"><button class="btn" data-act="compat-run"${L.compatLoading ? ' disabled' : ''}>${L.compatLoading ? '<span class="spin"></span>Checking' : ic('refresh') + 'Run again'}</button></div></div></header>
      <div class="page-body">${!d ? '<div class="callout neutral"><span class="spin"></span><div>Checking your mods. This can take a few seconds.</div></div>' : d.error ? `<div class="err">${h(d.error)}</div>` : (d.stale && L.compatLoading ? '<div class="callout neutral stale-note"><span class="spin"></span><div>This is the result of the last check. cpmods is checking your mods again.</div></div>' : '') + compatHtml(d)}</div>`;
    // only the first visit starts a check: a failed one waits for "Run again" (drawing this page must not retry it)
    if (!d) ensureCompat(false);
  }
  // each kind of finding: [group title, what it means, how to fix it]
  const COMPAT_KIND = {
    requirement: ['Missing requirements', 'A mod needs another mod that is not installed, so it (or part of it) does not work.', 'Get the requirement with its button, or turn the mod off if you do not use it. Installed it by hand? Mark it as fine.'],
    files: ['Same file installed twice', 'Two mods install the same file. Only the copy installed last is used, so the other mod loses its changes to that file.', 'Pick the copy to use: "Use ...\'s copy" installs that mod again so its copy is the one in use (the other stays underneath). If one is a patch made for the other, keep it as it is.'],
    archive: ['Same game assets changed', 'Two asset mods change the same models, textures or other game files. The one that loads first wins those assets; the other partly does not show.', 'Pick the winner with "Let ... win": cpmods renames its file so it loads first, keeps that after updates, and you can undo it.'],
    script: ['Script function replaced twice', 'Two script mods replace the same game function. Only one replacement is used, so one of them partly stops working.', 'Turn one of them off, or look on their Nexus pages (Posts) for a compatibility patch.'],
    tweak: ['Same database entries', 'Two tweak mods set the same game database entries (items, vehicles, stats). The value read last wins.', 'Usually fine. If an item or vehicle does not behave as either mod says, turn one off.'],
    outdated: ['Not updated for this game version', 'These code mods were last updated before the current game patch. Many keep working; some break after a patch.', 'Check for updates. If one misbehaves, read the Posts and Bugs tabs of its Nexus page, or turn it off.'],
    note: ['Author warnings', 'The author of a mod says it does not work with another mod you have.', 'Read the note and keep only one of them, unless the author explains how to combine them.'],
  };
  const RISK_ORDER = { high: 0, medium: 1, low: 2, ok: 3 };
  const riskSort = (a, b) => (RISK_ORDER[a.risk] ?? 2) - (RISK_ORDER[b.risk] ?? 2) || String(a.title).localeCompare(String(b.title));
  function compatHtml(d) {
    const L = S.lib, all = d.issues || [], live = all.filter(i => !i.ignored && i.risk !== 'ok');
    const n = r => live.filter(i => (i.risk || 'low') === r).length, hi = n('high'), me = n('medium'), lo = n('low');
    const head = !live.length ? callout('ok', `<b>No problems found</b> across ${d.mods} mods and ${fmtNum(d.assets)} game assets.`)
      : callout(hi ? 'bad' : me ? 'warn' : 'ok', `<b>${[hi && `${hi} likely to break something`, me && `${me} worth a look`, lo && `${lo} usually fine`].filter(Boolean).join(', ')}.</b> ${hi ? 'Start with the high-risk ones: their fixes are on the right.' : me ? 'Nothing likely to break; the medium ones are worth a look when you have time.' : 'You can leave these alone, or mark them all as fine.'} <span class="dim">Checked ${h(fmtTime(d.checked))}.</span>`);
    const rules = arr(d.loadOrder);
    const loCard = rules.length ? `<div class="card lo-card"><div class="card-head"><h3>${ic('list')} Winners you chose</h3><span class="dim small">These archives load first and win; cpmods keeps it that way after updates</span></div><div class="list">${rules.map(r => `<div class="li slim"><div class="li-main"><div class="li-title"><span class="t">${h(r.mod)}</span></div><div class="li-sub"><span class="mono-path">${h(r.name)}</span><span>wins over ${h(arr(r.over).join(', '))}</span></div></div><button class="btn sm ghost" data-act="lo-undo" data-archive="${h(r.name)}">${ic('undo')}Undo</button></div>`).join('')}</div></div>` : '';
    const g = prefs.compatGroup || 'kind', rf = L.compatRisk || 'all';
    const tools = all.length ? `<div class="toolbar compat-tools"><div class="seg" role="group" aria-label="Group by">${segBtn('compat-group', g, 'kind', 'By problem', 'One group per kind of problem, with how to fix it')}${segBtn('compat-group', g, 'risk', 'By risk', 'High risk first')}${segBtn('compat-group', g, 'mod', 'By mod', 'Every finding under each mod involved')}</div>
      <div class="seg" role="group" aria-label="Risk">${[['all', 'All', live.length], ['high', 'High', hi], ['medium', 'Medium', me], ['low', 'Low', lo]].map(([v, l, c]) => `<button data-act="compat-risk" data-v="${v}" class="${rf === v ? 'on' : ''}"${c || v === 'all' ? '' : ' disabled'}>${l} <span class="n">${c}</span></button>`).join('')}</div>
      <div class="searchbar sm">${ic('search')}<input type="search" id="cp-q" placeholder="Filter by mod or text" value="${h(L.compatQ || '')}" aria-label="Filter findings"></div><span class="spacer"></span>${lo ? `<button class="btn sm ghost" data-act="compat-fine-low" title="They move to Settled; undo any of them there">Mark all low risk as fine</button>` : ''}</div>` : '';
    return loCard + head + tools + `<div id="cp-body">${compatBody(d)}</div>`;
  }
  function compatBody(d) {
    const L = S.lib, g = prefs.compatGroup || 'kind', rf = L.compatRisk || 'all', q = String(L.compatQ || '').trim().toLowerCase();
    const match = i => !q || [i.title, ...(i.mods || []), ...(i.why || [])].some(x => String(x || '').toLowerCase().includes(q));
    const all = (d.issues || []).filter(match);
    const open = all.filter(i => !i.ignored && i.risk !== 'ok' && (rf === 'all' || i.risk === rf)).sort(riskSort), settled = all.filter(i => i.ignored || i.risk === 'ok');
    // a group you opened or closed stays that way when the page is drawn again (S.compatOpen, kept by the toggle listener)
    const isOpen = (key, def) => S.compatOpen && key in S.compatOpen ? S.compatOpen[key] : def;
    const group = (key, title, list, def, extra, bodyFn) => list.length ? `<details class="risk-group" data-grp="${h(key)}"${isOpen(key, def) ? ' open' : ''}><summary>${title} <span class="n">${list.length}</span></summary>${extra || ''}${(bodyFn || (x => x.map(issueCard).join('')))(list)}</details>` : '';
    let out = '';
    if (g === 'kind') {
      // groups with the worst finding first; the kind order breaks ties
      const kinds = Object.keys(COMPAT_KIND).filter(k => open.some(i => i.kind === k)), worstOf = k => open.find(i => i.kind === k).risk;
      out = kinds.sort((a, b) => (RISK_ORDER[worstOf(a)] ?? 2) - (RISK_ORDER[worstOf(b)] ?? 2)).map(k => {
        const list = open.filter(i => i.kind === k), K = COMPAT_KIND[k];
        const worst = list[0].risk, help = `<div class="kind-help"><b>What it means.</b> ${h(K[1])} <b>How to fix it.</b> ${h(K[2])}</div>`;
        return group(K[0], `${riskPill(worst)} ${h(K[0])}`, list, worst !== 'low' || open.length < 8, help, k === 'outdated' ? outdatedRows : null);
      }).join('');
    } else if (g === 'risk') {
      out = ['high', 'medium', 'low'].map(r => group(RISK[r][1], h(RISK[r][1]), open.filter(i => i.risk === r), r !== 'low' || open.length < 8)).join('');
    } else {
      const by = new Map();
      open.forEach(i => (i.mods || []).forEach(m => { if (!by.has(m)) by.set(m, []); by.get(m).push(i); }));
      out = [...by.entries()].sort((a, b) => riskSort(a[1][0], b[1][0]) || b[1].length - a[1].length || a[0].localeCompare(b[0]))
        .map(([m, list]) => group('mod:' + m, `${riskPill(list[0].risk)} ${h(m)}`, list, false)).join('');
    }
    if (!out) out = `<div class="empty" style="padding:22px 4px">${q || rf !== 'all' ? 'Nothing matches this filter.' : 'Nothing to fix.'}</div>`;
    return out + group('Settled', 'Settled: intended overlaps, your choices and marked as fine', settled.sort(riskSort), false);
  }
  // mods not updated for the patch: one compact row each instead of a card each
  function outdatedRows(list) {
    return `<div class="card compact-rows"><div class="list">${list.map(i => {
      const name = (i.mods || [])[0], m = findItem(name), up = m && upOf(m), last = (i.why || [])[0] || '', loaded = S.launch.data && (S.launch.data.mods || []).find(x => x.name === name);
      return `<div class="li slim issue-row ${h(i.risk)}"><div class="li-main"><div class="li-title"><button class="link-btn t" data-act="lib-open" data-name="${h(name)}">${h(name)}</button>${riskPill(i.risk)}${loaded && loaded.status === 'ok' ? '<span class="pill ok" title="It loaded without errors on your last launch">Loaded fine last time</span>' : ''}</div><div class="li-sub"><span>${h(last)}</span>${i.version ? `<span>v${h(String(i.version).replace(/^v/i, ''))}</span>` : ''}</div></div>
        <div class="li-acts">${up && m.modId ? `<button class="btn sm primary" data-act="get" data-mod="${+m.modId}" data-file="${+up.fileId}" data-name="${h(name)}">${ic('dl')}Update</button>` : ''}${m && m.modId ? `<button class="btn sm ghost" data-act="open-url" data-url="${NEXUS}/mods/${+m.modId}?tab=posts" title="What other players report about it">${ic('ext')}Posts</button>` : ''}${m && m.on && !m.fw ? `<button class="btn sm ghost" data-act="issue-off" data-name="${h(name)}" data-from="compat">Turn off</button>` : ''}${i.key ? `<button class="btn sm ghost" data-act="compat-ignore" data-key="${h(i.key)}" data-on="1" title="Hide it from the summary; it moves to Settled">Mark as fine</button>` : ''}</div></div>`;
    }).join('')}</div></div>${S.lib.updates ? '' : `<div class="toolbar" style="margin-top:8px"><button class="btn sm" data-act="lib-updates"${S.lib.checking ? ' disabled' : ''}>${ic('refresh')}${S.lib.checking ? 'Checking for updates...' : 'Check these mods for updates'}</button></div>`}`;
  }
  // asset overlap: a "Let X win" for each mod (files[0] is the one that wins now); the one you chose shows as chosen
  function winBtn(i, k) {
    const name = i.mods[k];
    if (!findItem(name)) return '';
    if (i.chosen === name) return `<span class="pill ok" title="Undo it under Winners you chose">${h(short(name, 22))} wins, your choice</span>`;
    const tip = k === 0 ? 'It wins now. This keeps it that way and settles this overlap.' : `Renames ${i.files[1]} with a ! in front so it loads first. cpmods keeps the name after updates; you can undo it.`;
    return `<button class="btn sm" data-act="lo-win" data-archive="${h(i.files[k])}" data-over="${h(i.files[1 - k])}" data-mod="${h(name)}" title="${h(tip)}">Let ${h(short(name, 22))} win</button>`;
  }
  // same file from several mods: the copy in use is the mod installed last; another one's copy comes back by installing it again
  function fileBtn(i, k) {
    const name = i.mods[k], m = findItem(name);
    if (!m || !m.on || i.ignored || i.risk === 'ok') return '';
    if (i.winner === name) return i.key ? `<button class="btn sm" data-act="compat-ignore" data-key="${h(i.key)}" data-on="1" title="Its copy is the one in use now. This keeps it and settles this overlap.">Keep ${h(short(name, 22))}'s copy</button>` : '';
    // a mod found in the game folder has no download to install again
    return srcOf(m) === 'adopted' ? '' : `<button class="btn sm" data-act="prefer" data-name="${h(name)}" data-over="${h(i.winner || '')}" data-key="${h(i.key || '')}" title="Installs ${h(name)} again from its download, so its copies are the ones in use">Use ${h(short(name, 22))}'s copy</button>`;
  }
  // the mods named in a finding's title open their details
  function issueTitle(i) {
    let segs = [h(i.title)];
    for (const n of [...new Set(arr(i.mods))].filter(n => findItem(n)).sort((a, b) => b.length - a.length)) {
      const e = h(n), link = { l: `<button class="link-btn t" data-act="lib-open" data-name="${e}">${e}</button>` };
      segs = segs.flatMap(s => typeof s !== 'string' ? [s] : s.split(e).flatMap((p, j) => j ? [link, p] : [p]));
    }
    return segs.map(s => typeof s === 'string' ? s : s.l).join('');
  }
  // one finding: what and why on the left, every fix on the right (one per side), the rest of the reasons on request
  function issueCard(i) {
    const mods = i.mods || [], two = mods.length > 1, items = mods.map(n => findItem(n)), live = !i.ignored && i.risk !== 'ok', id = i.key || i.title, more = !!(S.compatMore && S.compatMore[id]), why = arr(i.why);
    // one choice per side: either mod can be the one to turn off (a framework never)
    const offs = live && i.kind !== 'tweak' ? items.filter(m => m && m.on && !m.fw).map(m => `<button class="btn sm ghost" data-act="issue-off" data-name="${h(m.name)}" data-from="compat" title="Its files are set aside, not deleted. Turn it back on in the Library at any time.">Turn off ${h(short(m.name, 22))}</button>`).join('') : '';
    const fixes = i.kind === 'requirement' && i.reqId ? `<button class="btn sm primary" data-act="open-mod" data-id="${+i.reqId}">${ic('dl')}Get ${h(short(i.reqName || 'it', 26))}</button>`
      : i.kind === 'archive' && arr(i.files).length === 2 && !i.ignored ? winBtn(i, 0) + winBtn(i, 1) : i.kind === 'files' ? mods.map((_, k) => fileBtn(i, k)).join('') : '';
    const posts = two && live ? items.filter(m => m && m.modId).map(m => `<button class="link-btn small" data-act="open-url" data-url="${NEXUS}/mods/${+m.modId}?tab=posts" title="Patches and answers often show up in the comments">${ic('ext')}Posts about ${h(short(m.name, 24))}</button>`).join('') : '';
    const files = i.kind === 'files' ? arr(i.files) : [];
    return `<div class="issue ${h(i.risk || 'low')}${i.ignored ? ' ignored' : ''}${more ? ' more' : ''}">
      <div class="issue-top">${riskPill(i.risk)}<span class="issue-kind">${h(ISSUE_KIND[i.kind] || i.kind)}</span><b>${issueTitle(i)}</b>${why.length ? `<span class="issue-why1">${h(why[0])}</span>` : ''}</div>
      <div class="issue-acts">${fixes}${offs}${i.key ? `<button class="btn sm ghost" data-act="compat-ignore" data-key="${h(i.key)}" data-on="${i.ignored ? '0' : '1'}" title="${i.ignored ? 'Count it again' : 'Hide it from the summary; it moves to Settled'}">${i.ignored ? 'Undo' : 'Mark as fine'}</button>` : ''}<button class="icon-btn issue-more-btn" data-act="issue-more" data-id="${h(id)}" aria-expanded="${more}" title="${more ? 'Less' : 'All the reasons, files and links'}" aria-label="Details">${ic('down')}</button></div>
      ${more ? `<div class="issue-more">${why.length > 1 ? `<ul class="why">${why.slice(1).map(w => `<li>${h(w)}</li>`).join('')}</ul>` : ''}${i.detail && i.kind !== 'archive' ? `<p class="issue-detail">${h(i.detail)}</p>` : ''}${files.length ? `<div class="issue-files">${files.map(f => `<code>${h(f)}</code>`).join('')}</div>` : ''}${posts ? `<div class="issue-links">${posts}</div>` : ''}</div>` : ''}</div>`;
  }
  async function preferCopy(t) {
    const n = t.dataset.name, over = t.dataset.over, key = t.dataset.key, c = S.lib.compat;
    // its other shared files: it ends on top of those too
    const also = [...new Set(((c && c.issues) || []).filter(i => i.kind === 'files' && i.key !== key && !i.ignored && arr(i.mods).includes(n) && i.winner && i.winner !== n).map(i => i.winner))];
    if (!await ask({ title: `Use the copies of ${n}?`, body: `cpmods installs <b>${h(n)}</b> again from its download, so its copies of the files it shares with ${h(over)} are the ones the game uses. The copies of ${h(over)} stay underneath and come back if you remove ${h(n)}.${also.length ? `<br><br>Its copies also go over those of ${h(also.join(', '))} for the files they share.` : ''}`, ok: 'Use its copies' })) return;
    action({ op: 'prefer', name: n, over, key }, `Using the copies of ${n}`);
  }
  async function compatFineLow() {
    const c = S.lib.compat, keys = ((c && c.issues) || []).filter(i => !i.ignored && i.risk === 'low' && i.key).map(i => i.key);
    if (!keys.length || !await ask({ title: `Mark ${plural(keys.length, 'low-risk finding')} as fine?`, body: 'They move to Settled at the bottom of the page and stop counting in the summary. Undo any of them there.', ok: 'Mark as fine' })) return;
    try {
      await api('/api/compat', { op: 'ignore', keys, on: true });
      c.issues.forEach(i => { if (keys.includes(i.key)) i.ignored = true; });
      if (S.page === 'compat') renderPage();
      renderNav();
      toast(`Marked ${plural(keys.length, 'finding')} as fine`, '', 'ok', 2500);
    } catch (e) { toast('Could not save', e.message, 'bad'); }
  }
  function discoverPane(p) {
    return toolShell(p, 'Find existing mods', 'Mods in your game folder that cpmods did not install, matched against Nexus. Adopting only starts tracking their files: nothing is moved or changed.', () => {
      const d = p.data, mods = d.mods || [], can = m => !m.vortex && !m.framework, n = mods.filter(m => p.sel[m.id] && can(m)).length;
      const fwHand = (d.frameworks || []).filter(f => !f.managed).map(f => f.name);
      if (!mods.length) return callout('ok', '<b>Nothing to adopt.</b> Every mod in your game folder is already managed by cpmods.') + (fwHand.length ? callout('info', `Frameworks installed by hand: <b>${h(fwHand.join(', '))}</b>. "Update frameworks" takes them over and backs up the current files.`) : '');
      return (fwHand.length ? callout('info', `Frameworks installed by hand: <b>${h(fwHand.join(', '))}</b>. "Update frameworks" takes them over and backs up the current files.`) : '')
        + `<div class="toolbar" style="margin:12px 0"><button class="btn primary" data-act="disc-adopt"${n ? '' : ' disabled'}>Adopt ${n} selected</button><button class="btn sm ghost" data-act="disc-all" data-v="1">Select all</button><button class="btn sm ghost" data-act="disc-all" data-v="0">Select none</button></div>
        <div class="card"><div class="list">${mods.map(m => {
          const pill = m.vortex ? '<span class="pill warn">Managed by Vortex</span>' : m.framework ? '<span class="pill">Framework</span>' : m.match === 'files' ? '<span class="pill ok">Identified</span>' : m.match === 'name' ? '<span class="pill muted">Matched by name</span>' : '<span class="pill">Not identified</span>';
          return `<div class="li" style="flex-wrap:wrap"><input type="checkbox" class="check" data-disc="${h(m.id)}"${can(m) ? '' : ' disabled'}${p.sel[m.id] && can(m) ? ' checked' : ''} aria-label="Select ${h(m.name)}">
            <div class="li-main"><div class="li-title"><span class="t">${h(decode(m.name))}</span>${pill}</div><div class="li-sub"><span>${m.fileCount} files</span><span>${h((m.roots || []).slice(0, 2).join(', '))}${(m.roots || []).length > 2 ? ', ...' : ''}</span>${m.vortex ? '<span>keep using Vortex for it</span>' : ''}</div></div>
            <div class="li-acts">${m.modId ? `<button class="btn sm ghost" data-act="open-mod" data-id="${+m.modId}">Nexus</button>` : ''}<button class="btn sm ghost" data-act="disc-files" data-id="${h(m.id)}">${p.open[m.id] ? 'Hide' : 'Files'}</button></div>
            ${p.open[m.id] ? `<pre class="mono" style="flex-basis:100%">${h((m.files || []).join('\n'))}</pre>` : ''}</div>`;
        }).join('')}</div></div>`;
    });
  }
  function gameLogPane(p) {
    return toolShell(p, 'Game logs', 'Errors from RED4ext, redscript and Cyber Engine Tweaks logs in the last 24 hours, plus mods with missing files.', () => {
      const c = p.data, parts = [];
      if (!c.checkedLogs) parts.push(callout('neutral', 'No mod logs yet. Launch the game once, then check again.'));
      if (c.missing.length) parts.push(callout('bad', `Files missing for: ${c.missing.map(x => `<b>${h(x.name)}</b> (${x.count})`).join(', ')}. Reinstall those mods.`));
      if (c.logs.length) parts.push(c.logs.map(l => `<div class="card" style="margin-top:12px"><div class="card-head"><h3>${h(l.file)}</h3><span class="dim small">${fmtDate(l.modified)}</span></div><div class="card-body"><pre class="mono" style="margin:0">${h(l.lines.join('\n'))}</pre></div></div>`).join(''));
      else if (c.checkedLogs) parts.push(callout('ok', `<b>No errors</b> in ${c.checkedLogs} mod logs from the last 24 hours.`));
      return parts.join('') + `<div class="toolbar" style="margin-top:14px"><button class="btn" data-act="tool" data-tool="gamelog">${ic('refresh')}Check again</button></div>`;
    });
  }
  function logPane(p) {
    return toolShell(p, 'Activity log', 'What cpmods did, newest at the bottom.', () => `<pre class="mono" style="max-height:none">${h((p.data.lines || []).join('\n'))}</pre>`);
  }
  // files grouped by game folder and drawn as a tree from the game folder down
  function fileSchema(files, opts) {
    opts = opts || {};
    const groups = new Map(), explain = prefs.explain === true;
    for (const f of files) { const L = locOf(f.path); if (!groups.has(L.k)) groups.set(L.k, []); groups.get(L.k).push(f); }
    const nodes = LOCS.filter(L => groups.has(L.k)).map(L => {
      const list = groups.get(L.k), size = list.reduce((s, f) => s + (+f.size || 0), 0);
      return `<div class="loc">${locHead(L, `${plural(list.length, 'file')}${size ? ' &middot; ' + fmtSize(size) : ''}`)}${explain ? `<p class="loc-d"><b>${h(L.by)}.</b> ${h(L.d)}</p>` : ''}<div class="loc-tree">${treeHtml(buildTree(list, L.p), opts)}</div></div>`;
    }).join('');
    return `<div class="schema compact"><div class="schema-root">${ic('folder')}<b>Cyberpunk 2077</b><span>game folder</span><span class="spacer"></span><button class="link-btn small" data-act="toggle-explain">${explain ? 'Hide' : 'Explain'} folders</button></div><div class="schema-branches">${nodes}</div></div>`;
  }
  function buildTree(items, base) {
    const root = { d: new Map(), f: [] }, cut = base ? base.length + 1 : 0;
    for (const it of items) {
      const parts = String(it.path).slice(cut).split('\\');
      let n = root;
      for (let i = 0; i < parts.length - 1; i++) { if (!n.d.has(parts[i])) n.d.set(parts[i], { d: new Map(), f: [] }); n = n.d.get(parts[i]); }
      n.f.push(Object.assign({ leaf: parts[parts.length - 1] }, it));
    }
    return root;
  }
  const treeCount = n => n.f.length + [...n.d.values()].reduce((s, x) => s + treeCount(x), 0);
  function treeHtml(n, opts) {
    const dirs = [...n.d.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    return '<ul class="tr">' + dirs.map(([name, sub]) => { const c = treeCount(sub); return `<li class="tr-dir"><details${c <= 24 ? ' open' : ''}><summary>${ic('folder')}<span class="tr-name">${h(name)}</span><span class="tr-n">${c}</span></summary>${treeHtml(sub, opts)}</details></li>`; }).join('')
      + n.f.sort((a, b) => a.leaf.localeCompare(b.leaf)).map(f => fileLeaf(f, opts)).join('') + '</ul>';
  }
  function fileLeaf(f, opts) {
    const flags = [];
    if (f.exists === false && !opts.preview) flags.push('<span class="pill bad" title="cpmods installed it, but it is not in the game folder any more">Missing</span>');
    if ((f.shared || []).length) flags.push(`<span class="pill warn" title="Also installed by ${h(f.shared.join(', '))}. The copy installed last is used.">Also in ${h(f.shared[0])}${f.shared.length > 1 ? ' +' + (f.shared.length - 1) : ''}</span>`);
    if (f.backup) flags.push('<span class="pill muted" title="It replaced an original game file. The original is backed up and comes back when you remove the mod.">Replaces a game file</span>');
    if (opts.preview && f.owner) flags.push(`<span class="pill warn" title="This file is installed now by ${h(f.owner)}">Replaces a file of ${h(f.owner)}</span>`);
    else if (opts.preview && f.exists) flags.push('<span class="pill muted">Replaces an existing file</span>');
    const canReveal = !opts.preview && f.exists !== false;
    return `<li class="tr-file${f.exists === false && !opts.preview ? ' missing' : ''}">${kindChip(f.kind, false)}<span class="tr-name" title="${h(f.path)}&#10;${h(kindInfo(f.kind).t)}">${h(f.leaf)}</span>${flags.join('')}${f.size != null ? `<span class="tr-size">${fmtSize(f.size)}</span>` : ''}${canReveal ? `<button class="icon-btn xs" data-act="reveal" data-path="${h(f.path)}" title="Open its folder" aria-label="Open the folder of ${h(f.leaf)}">${ic('folder')}</button>` : ''}</li>`;
  }

  // what a library mod has in the game folder: status, download, files tree, last launch, conflicts
  async function loadLocal(p, name) {
    p.local = p.local || {};
    const cur = p.local[name];
    if (cur && (cur.loading || cur.sig === S.sig)) return;
    p.local[name] = { loading: true };
    try { p.local[name] = { data: await api('/api/modinfo?name=' + encodeURIComponent(name)), sig: S.sig }; }
    catch (e) { p.local[name] = { error: e.message, sig: S.sig }; }
    if (S.pane === p) renderPane();
  }
  const localEntries = modId => { const id = +modId; return id && S.st ? libItems().filter(m => +m.modId === id) : []; };
  function localSection(p, entries) {
    if (!entries.length) return '';
    return `<section class="sect"><div class="sect-head"><h3>In your game</h3>${entries.length > 1 ? `<span class="n">${entries.length} entries from this mod</span>` : ''}</div>${entries.map(e => localBlock(p, e)).join('')}</section>`;
  }
  function localBlock(p, m) {
    const L = p.local && p.local[m.name];
    if (!L || (!L.loading && L.sig !== S.sig)) setTimeout(() => loadLocal(p, m.name), 0);
    const d = L && L.data;
    const sw = m.fw ? '<span class="pill">Framework, always on</span>' : `<label class="switch" title="${m.on ? 'On: click to disable (files are set aside)' : 'Off: click to enable'}"><input type="checkbox" data-toggle="${h(m.name)}"${m.on ? ' checked' : ''} aria-label="${m.on ? 'Disable' : 'Enable'} ${h(m.name)}"><span></span></label>`;
    const meta = [m.on ? 'On' : 'Off', m.version ? 'v' + String(m.version).replace(/^v/i, '') : '', SRC_LABEL[srcOf(m)], m.on && m.installed ? 'added ' + fmtDate(m.installed) : !m.on && m.disabledAt ? 'off since ' + fmtDate(m.disabledAt) : ''].filter(Boolean).map(h).join(' &middot; ');
    const head = `<div class="lb-head">${sw}<div class="lb-title"><b>${h(m.name)}</b><span>${meta}</span></div>${isNewSinceLaunch(m) ? '<span class="pill info" title="Installed after your last launch">New</span>' : ''}<button class="icon-btn" data-act="row-menu" data-name="${h(m.name)}" title="More actions" aria-label="More actions">${ic('more')}</button></div>`;
    if (!d) return `<div class="lblock">${head}${L && L.error ? `<div class="err">${h(L.error)}</div>` : '<div class="sk sk-line" style="width:60%"></div><div class="sk" style="height:110px;margin-top:10px"></div>'}</div>`;
    const parts = [], arch = d.archive;
    if (arch) parts.push(arch.exists ? `<div class="kv">${ic('dl')}<span>Download</span><b title="${h(arch.file)}">${h(arch.file)}</b><em>${fmtSize(arch.size)}, ${h(fmtDate(arch.date))}</em><button class="link-btn" data-act="reveal-dl" data-file="${h(arch.file)}">Show</button></div>` : callout('warn', 'Its download was deleted, so turning it off and on again needs a new download.'));
    else if (m.adopted || d.adopted) parts.push(callout('neutral', 'Installed before cpmods: there is no download to reinstall from. Turning it off moves its files aside; removing sends them to the Recycle Bin.'));
    if (!m.on && d.planned) parts.push(callout('neutral', 'It is off. These are the files that come back when you turn it on.'));
    else if (!m.on && !d.files.length) parts.push(callout('neutral', 'It is off and its files are set aside.'));
    const bk = (d.backups || []).length, sharedN = d.files.filter(f => (f.shared || []).length).length, missing = d.files.filter(f => f.exists === false).length;
    if (m.on && missing) parts.push(callout('bad', `${plural(missing, 'file')} of this mod ${missing === 1 ? 'is' : 'are'} missing from the game folder. Turn it off and on again to reinstall.`));
    if (bk) parts.push(callout('info', `It replaced ${plural(bk, 'original game file')}. cpmods keeps the originals and puts them back when you remove it.`));
    if (sharedN) parts.push(callout('warn', `${plural(sharedN, 'file')} also ${sharedN === 1 ? 'comes' : 'come'} from another mod: the copy installed last is the one in use.`));
    if (d.files.length) {
      // collapsed by default (open by default in the files-only panel); the button says where the files go
      const fs = p.filesShown = p.filesShown || {}, open = m.name in fs ? fs[m.name] : p.kind === 'files';
      const where = [...new Set(d.files.map(f => locOf(f.path).t))].slice(0, 3).join(', ');
      parts.push(`<button class="files-toggle${open ? ' open' : ''}" data-act="local-files" data-name="${h(m.name)}" aria-expanded="${open}"><span class="chev">${ic(open ? 'down' : 'fwd')}</span>${ic('folder')}<span class="ft-txt"><b>${open ? 'Hide files' : 'Show files'}</b><span>${plural(d.files.length, 'file')}${d.total ? ', ' + fmtSize(d.total) : ''}${d.planned ? ', when turned on' : ''}${where ? ' &middot; ' + h(where) : ''}</span></span></button>${open ? `<div class="files-box">${fileSchema(d.files, {})}</div>` : ''}`);
    }
    return `<div class="lblock">${head}${parts.join('')}</div>`;
  }
  function filesPane(p) {
    const m = findItem(p.name);
    if (!m) return paneHead(p.name) + `<div class="pane-body"><div class="err">${h(p.name)} is not in your library any more.</div></div>`;
    return paneHead(p.name, m.modId ? `<button class="icon-btn" data-act="open-mod" data-id="${+m.modId}" title="Nexus details">${ic('info')}</button>` : '')
      + `<div class="pane-body"><h2>${h(p.name)}</h2><div class="facts"><span>${h(SRC_LABEL[srcOf(m)])}</span>${m.fw ? '<span>Framework</span>' : ''}${(m.kinds || []).length ? `<span class="kchips">${kindChips(m.kinds, 6)}</span>` : ''}</div>
        ${!m.modId ? callout('neutral', 'cpmods has no Nexus page for this mod, so only what is in your game folder is shown.') : ''}${glanceHtml([m])}${localSection(p, [m])}</div>`;
  }
  function openFiles(name, mode) {
    if (S.pane && S.pane.kind === 'files' && S.pane.name === name && mode !== 'restore') { setPaneMin(false); return; }
    openPane({ kind: 'files', name, local: {} }, mode);
  }

  // what a downloaded archive holds and where each file would go
  async function openPreview(file, mode) {
    const p = { kind: 'preview', file, data: null };
    openPane(p, mode);
    try { p.data = await api('/api/preview?file=' + encodeURIComponent(file)); } catch (e) { p.error = e.message; }
    if (S.pane === p) renderPane();
  }
  function previewPane(p) {
    const d = p.data, dl = (S.st.downloads || []).find(x => x.file === p.file);
    const head = paneHead(p.file, `<button class="icon-btn" data-act="reveal-dl" data-file="${h(p.file)}" title="Show in folder">${ic('folder')}</button>`);
    if (p.error) return head + `<div class="pane-body"><div class="err">${h(p.error)}</div></div>`;
    if (!d) return head + '<div class="pane-body"><span class="spin"></span> Reading the archive</div>';
    const files = d.files || [], clash = files.filter(f => f.exists);
    const st = dl ? { installed: 'installed', disabled: 'disabled', pending: 'waiting to install', failed: 'needs attention', unused: 'not installed' }[dl.status] || dl.status : '';
    return head + `<div class="pane-body">
      <h2>${h((dl && dl.name) || p.file)}</h2>
      <div class="facts"><span>${plural(d.count, 'file')} inside</span><span>${fmtSize(d.size)} unpacked</span>${st ? `<span>${h(st)}</span>` : ''}</div>
      ${d.error ? callout('warn', h(d.error) + ((d.variants || []).length ? `<br>Versions inside: ${d.variants.map(h).join(', ')}` : '')) : callout('info', `This is where the ${plural(files.length, 'file')} ${files.length === 1 ? 'goes' : 'go'} when installed.${clash.length ? ` <b>${plural(clash.length, 'file')}</b> already exist${clash.length === 1 ? 's' : ''} and would be replaced.` : ''}`)}
      ${files.length ? fileSchema(files, { preview: true }) : ''}
      ${(d.skipped || []).length ? `<details class="old" style="margin-top:14px"><summary>${plural(d.skipped.length, 'file')} not installed (readmes, images, other versions)</summary><pre class="mono">${h(d.skipped.join('\n'))}</pre></details>` : ''}
      <div class="toolbar" style="margin-top:16px">${dl && dl.status === 'unused' && !d.error ? `<button class="btn primary" data-act="dl-install" data-archive="${h(p.file)}">Install</button>` : ''}${dl && dl.modId ? `<button class="btn" data-act="open-mod" data-id="${+dl.modId}">Mod page</button>` : ''}<button class="btn ghost" data-act="reveal-dl" data-file="${h(p.file)}">${ic('folder')}Show in folder</button></div>
    </div>`;
  }

  // crash report details
  async function openCrash(id, mode) {
    const p = { kind: 'crash', id };
    openPane(p, mode);
    if (!S.launch.data) await loadLaunch(false);
    if (S.pane === p) renderPane();
  }
  // what can be done about one mod: update, turn off, read Nexus, see details
  function modActs(name, others) {
    const m = findItem(name);
    if (!m) return `<span class="pill muted">not installed with cpmods</span>`;
    const nx = String(m.source || '').match(/nexus:(\d+)/), up = upOf(m), acts = [];
    if (up && nx) acts.push(`<button class="btn sm primary" data-act="get" data-mod="${nx[1]}" data-file="${+up.fileId}" data-name="${h(m.name)}" title="Opens the new file on Nexus; click Slow download there">${ic('dl')}Update to v${h(String(up.version).replace(/^v/i, ''))}</button>`);
    if (m.on && !m.fw) acts.push(`<button class="btn sm" data-act="issue-off" data-name="${h(m.name)}" title="Its files are set aside, not deleted. Turn it back on in the Library at any time.">Turn off${others ? ' ' + h(short(m.name, 24)) : ''}</button>`);
    else if (!m.on) acts.push('<span class="pill muted">Off now</span>');
    if (m.modId) acts.push(`<button class="btn sm ghost" data-act="open-url" data-url="${NEXUS}/mods/${+m.modId}?tab=posts" title="What other players report about it">${ic('ext')}Nexus posts</button>`);
    acts.push(`<button class="btn sm ghost" data-act="lib-open" data-name="${h(m.name)}">${ic('info')}Details</button>`);
    return acts.join('');
  }
  function crashPane(p) {
    const d = S.launch.data, all = (d && d.crashes) || [], c = all.find(x => x.id === p.id);
    if (!c) return paneHead('Crash report') + `<div class="pane-body">${S.launch.loading || !d ? '<span class="spin"></span> Reading the crash report' : '<div class="err">This crash report is not there any more.</div>'}</div>`;
    const k = crashKind(c), a = c.acr, game = c.source !== 'acr';
    const sameSpot = all.filter(x => x.id !== c.id && c.signature && x.signature === c.signature), sameKind = all.filter(x => x.id !== c.id && x.kind === c.kind);
    const strong = (c.suspects || []).filter(x => x.strong), weak = (c.suspects || []).filter(x => !x.strong);
    const steps = a && a.steps && a.steps.length ? a.steps : k[3];
    const first = firstOfKind(all, c.kind), ch = sameKind.length ? changedBefore(first) : [];
    const ev = c.events || [], mmu = ev.some(e => /mmu fault/i.test(e.text));
    const vram = c.vramUsed && c.vramTotal ? `${(c.vramUsed / 1024).toFixed(1)} of ${(c.vramTotal / 1024).toFixed(1)} GB (${Math.round(100 * c.vramUsed / c.vramTotal)}%)` : '';
    const folder = game ? `<button class="icon-btn" data-act="reveal-crash" data-id="${h(c.id)}" title="Open the crash folder">${ic('folder')}</button>` : a && a.log ? `<button class="icon-btn" data-act="reveal" data-path="${h(a.log)}" title="Show the report file">${ic('folder')}</button>` : '';
    const susRow = (x, many) => `<div class="suspect"><div class="suspect-head"><b>${h(x.mod)}</b><span class="dim small">${h(x.why)}</span></div><div class="issue-acts">${modActs(x.mod, many)}</div></div>`;
    return paneHead(k[0], folder) + `<div class="pane-body">
      <h2>${h(k[0])}</h2>
      <div class="facts"><span>${h(fmtWhen(c.time))}</span><span>${h(c.when)}</span>${c.uptime != null ? `<span>after ${h(fmtDur(c.uptime))}</span>` : ''}${c.patch ? `<span>game ${h(c.patch)}</span>` : ''}${a ? '<span>seen by Advanced Crash Reporter</span>' : ''}</div>
      ${callout(k[1], `<b>${h((a && a.summary) || k[2])}</b>${a && a.summary ? '' : c.message ? `<br><span class="dim small">${h(c.message)}</span>` : ''}`)}
      <section class="sect"><div class="sect-head"><h3>Most likely cause</h3></div>
        ${a && a.verdict ? `<p class="verdict${/^unknown/i.test(a.verdict) ? ' dim' : ''}">${h(a.verdict)}</p>` : ''}
        ${a ? (a.what || []).slice(1).map(t => `<p class="muted small-p">${h(t)}</p>`).join('') : `<p class="muted small-p">${h(k[2])}</p>`}
        ${!a && c.moduleMod ? callout('warn', `It crashed inside <b>${h(c.module)}</b>, a file of <b>${h(c.moduleMod)}</b>.`) : ''}
      </section>
      ${strong.length ? `<section class="sect"><div class="sect-head"><h3>Suspects</h3><span class="n">${strong.length}</span></div>${strong.map(x => susRow(x, strong.length > 1)).join('')}</section>` : ''}
      <section class="sect"><div class="sect-head"><h3>What to try</h3>${a && a.steps && a.steps.length ? '<span class="dim small">from Advanced Crash Reporter</span>' : ''}</div><ol class="steps">${steps.map(s => `<li>${h(s)}</li>`).join('')}</ol>
        <div class="issue-acts"><button class="btn sm" data-act="bisect-open">${ic('bug')}Find the problem mod</button>${a && a.log ? `<button class="btn sm ghost" data-act="open-log" data-path="${h(a.log)}">${ic('file')}Open the full report</button>` : ''}<button class="btn sm ghost" data-act="copy-crash" data-id="${h(c.id)}" title="A short text to paste in a forum or Discord">${ic('share')}Copy summary</button><button class="btn sm ghost" data-act="crash-bundle" data-id="${h(c.id)}" title="crash-report.md: this crash, your PC, mods, recent changes and the end of each log, to give an AI chat or attach to a forum post. A zip of the full logs comes with it.">${ic('file')}Full report for AI or forums</button></div></section>
      <section class="sect"><div class="sect-head"><h3>Does it come back?</h3></div>
        ${sameSpot.length ? callout('warn', `<b>Same crash spot as ${plural(sameSpot.length, 'other report')}</b> (${sameSpot.slice(0, 5).map(x => h(fmtWhen(x.time))).join(', ')}). It comes back, so it is worth tracking down.`) : ''}
        ${sameKind.length ? `<p class="muted small-p">${plural(sameKind.length, 'other recent report')} ${sameKind.length === 1 ? 'is' : 'are'} the same kind (${h(k[0])})${first ? `, the oldest on ${h(fmtWhen(first))}` : ''}.${ch.length ? ' Mods added or updated in the 2 days before that one:' : ''}</p>${ch.length ? `<div class="mchips">${ch.slice(0, 10).map(m => `<button class="mchip sm" data-act="lib-open" data-name="${h(m.name)}">${h(m.name)}</button>`).join('')}</div>` : ''}` : '<p class="muted small-p">No other recent report is the same kind, so it may have been a one-off.</p>'}
      </section>
      ${ev.length ? `<section class="sect"><div class="sect-head"><h3>What Windows logged</h3></div><p class="muted small-p">${mmu ? 'The graphics driver reported a memory access error (MMU fault) on the card at that moment: a shader read memory it should not have.' : 'The graphics driver logged an error at that moment and the card was reset.'}</p>${ev.map(e => `<div class="kv"><span>${h(e.source)} ${h(e.id)}${e.n > 1 ? ` &times;${e.n}` : ''}</span><b title="${h(e.text)}">${h(e.text)}</b></div>`).join('')}</section>` : ''}
      ${weak.length ? `<section class="sect"><div class="sect-head"><h3>Also involved (weaker evidence)</h3></div>${weak.map(x => `<div class="issue-link"><button class="mchip sm" data-act="lib-open" data-name="${h(x.mod)}">${h(x.mod)}</button><span>${h(x.why)}</span></div>`).join('')}</section>` : ''}
      <section class="sect"><div class="sect-head"><h3>System</h3></div>${c.gpu ? `<div class="kv"><span>Graphics card</span><b>${h(c.gpu)}</b></div>` : ''}${c.driver ? `<div class="kv"><span>Driver</span><b>${h(c.driver)}</b></div>` : ''}${vram ? `<div class="kv"><span>Graphics memory</span><b>${vram}</b></div>` : ''}${game ? `<div class="kv"><span>Out of memory</span><b>${c.oom === 'true' ? 'yes' : 'no'}</b></div>` : ''}${c.stage ? `<div class="kv"><span>Loading stage</span><b>${h(c.stage)}</b></div>` : ''}</section>
      ${game ? `<details class="sect tech"><summary>Technical details</summary>
        <div class="kv"><span>Code location</span><b class="mono">${h(c.signature || 'unknown')}</b></div>${c.modulePath && c.modulePath !== c.module ? `<div class="kv"><span>File</span><b class="mono" title="${h(c.modulePath)}">${h(c.modulePath)}</b></div>` : ''}
        ${c.reason ? `<div class="kv"><span>Error</span><b>${h(c.reason)}${c.expression && c.expression !== '<Unknown>' ? ' &middot; ' + h(c.expression) : ''}</b></div>` : ''}${c.access ? `<div class="kv"><span>Memory access</span><b class="mono">${h(c.access)} at ${h(c.target || '?')}</b></div>` : ''}
        ${(c.stack || []).filter(x => x.mod).length ? `<p class="dim small">Mod files seen on the crashed thread (leftovers of what it ran recently: a hint, not proof):</p><div class="mchips">${c.stack.filter(x => x.mod).map(x => `<button class="mchip" data-act="lib-open" data-name="${h(x.mod)}">${h(x.mod)}<span>${h(x.module)}</span></button>`).join('')}</div>` : ''}
        ${(c.plugins || []).length ? `<p class="dim small">Mod plugins loaded at the time: ${[...new Set(c.plugins.map(x => x.mod))].sort((x, y) => x.localeCompare(y)).map(h).join(', ')}</p>` : ''}
        ${a && a.technical ? `<p class="dim small mono-p">${h(a.technical)}</p>` : ''}</details>` : a && a.technical ? `<details class="sect tech"><summary>Technical details</summary><p class="dim small mono-p">${h(a.technical)}</p></details>` : ''}
    </div>`;
  }
  // plain text for a forum post: kind, when, verdict, suspects, system
  function crashSummary(c) {
    const k = crashKind(c), a = c.acr;
    return [`Cyberpunk 2077 ${k[0].toLowerCase()} ${c.when}${c.uptime != null ? ` after ${fmtDur(c.uptime)}` : ''} (${fmtWhen(c.time)})${c.patch ? `, game ${c.patch}` : ''}`,
      a && a.summary ? a.summary : c.message || '', a && a.verdict ? `Verdict (Advanced Crash Reporter): ${a.verdict}` : '',
      c.signature ? `Crash spot: ${c.signature}` : '', (c.suspects || []).length ? `Mods involved: ${c.suspects.map(x => x.mod + (x.strong ? '' : ' (weak)')).join(', ')}` : '',
      [c.gpu, c.driver && `driver ${c.driver}`, c.vramUsed && c.vramTotal && `VRAM ${c.vramUsed}/${c.vramTotal} MB`].filter(Boolean).join(', ')].filter(Boolean).join('\n');
  }

  // troubleshooting setup: pick the suspects
  function openBisect(mode) {
    openPane({ kind: 'bisect', sel: null, scope: '' }, mode);
    if (!S.launch.data) loadLaunch(false);
  }
  function bisectCandidates() {
    const fw = new Set(S.st.frameworks.map(f => f.name));
    return S.st.mods.filter(m => !fw.has(m.name) && !/^github:/.test(m.source || '') && (m.archive || m.adopted)).sort((a, b) => a.name.localeCompare(b.name));
  }
  // mods added after the last launch that closed normally are the usual suspects
  function lastGoodStart() { const d = S.launch.data, g = d && (d.history || []).find(x => x.result === 'clean'); return g ? toDate(g.start) : null; }
  function bisectPane(p) {
    const bs = S.st.bisect;
    if (bs && bs.active) return paneHead('Find the problem mod') + `<div class="pane-body"><h2>Troubleshooting is running</h2><p class="muted">Answer on the Reports page after each launch.</p><button class="btn primary" data-act="go" data-page="reports">Go to the Reports page</button></div>`;
    const cands = bisectCandidates(), good = lastGoodStart();
    const changed = good ? cands.filter(m => { const t = toDate(m.installed); return t && t > good; }) : [];
    if (!p.sel) { p.sel = {}; (changed.length ? changed : cands).forEach(m => { p.sel[m.name] = true; }); p.scope = changed.length ? 'changed' : 'all'; }
    const n = cands.filter(m => p.sel[m.name]).length, rounds = n > 1 ? 1 + Math.ceil(Math.log2(n)) : 1;
    return paneHead('Find the problem mod') + `<div class="pane-body">
      <h2>Find the problem mod</h2>
      <p class="muted" style="margin:0 0 12px">For a crash or bug that happens every time. cpmods turns the suspects off, you launch the game and say whether the problem happened, then it brings half of them back. Each answer halves the list until one mod is left.</p>
      <ol class="steps"><li>Pick the suspects below: usually the mods added since the game last worked.</li><li>cpmods turns them off. Their files are set aside, not deleted.</li><li>Launch, check, answer. About <b>${rounds} launch${rounds === 1 ? '' : 'es'}</b> for ${plural(n, 'mod')}.</li></ol>
      <div class="toolbar" style="margin:14px 0 10px"><div class="seg">
        <button data-act="bisect-scope" data-v="changed" class="${p.scope === 'changed' ? 'on' : ''}"${changed.length ? '' : ' disabled'} title="${good ? 'Installed after your launch of ' + h(fmtWhen(good)) + ', which closed normally' : 'No launch that closed normally yet'}">Added since last good launch <span class="n">${changed.length}</span></button>
        <button data-act="bisect-scope" data-v="all" class="${p.scope === 'all' ? 'on' : ''}">All mods <span class="n">${cands.length}</span></button>
        <button data-act="bisect-scope" data-v="none" class="${p.scope === 'none' ? 'on' : ''}">None</button></div></div>
      <div class="card"><div class="list">${cands.map(m => `<label class="li check-row"><input type="checkbox" class="check" data-bsel="${h(m.name)}"${p.sel[m.name] ? ' checked' : ''}><div class="li-main"><div class="li-title"><span class="t">${h(m.name)}</span>${changed.includes(m) ? '<span class="pill info">new</span>' : ''}</div><div class="li-sub"><span class="kchips">${kindChips(m.kinds, 3)}</span><span>added ${h(fmtDate(m.installed))}</span></div></div></label>`).join('')}</div></div>
      <p class="dim small">Frameworks (RED4ext, Cyber Engine Tweaks, redscript, ArchiveXL...) stay on: other mods need them.</p>
      <div class="action-card"><div class="action-row"><div class="action-file"><b>${plural(n, 'mod')} selected</b><span>The game must be closed. cpmods turns them off now, then you launch the game.</span></div><button class="btn lg primary" data-act="bisect-start"${n ? '' : ' disabled'}>${ic('bug')}Start</button></div></div>
    </div>`;
  }
  async function adoptSelected() {
    const p = S.pane;
    if (!p || p.kind !== 'discover' || !p.data) return;
    const items = p.data.mods.filter(m => p.sel[m.id] && !m.vortex && !m.framework).map(m => ({ name: decode(m.name), modId: m.modId || 0, files: m.files, roots: m.roots }));
    if (!items.length) return;
    if (await action({ op: 'adopt', items }, `Adopting ${plural(items.length, 'mod')}`)) closePane();
  }

  // ---------- menus, modal, toasts ----------
  let menuAnchor = null;
  function openMenu(anchor, items) {
    const m = $('#menu');
    if (menuAnchor === anchor && !m.hidden) { closeMenu(); return; }
    // an item with sub shows it as a second, smaller line
    m.innerHTML = items.map(it => it === '-' ? '<div class="menu-sep"></div>' : `<button class="menu-item${it.danger ? ' danger' : ''}${it.sub ? ' two' : ''}" role="menuitem" data-act="${it.act}" ${Object.entries(it.data || {}).map(([k, v]) => `data-${k}="${h(v)}"`).join(' ')}>${it.icon ? ic(it.icon) : ''}${it.sub ? `<span><b>${h(it.label)}</b><em>${h(it.sub)}</em></span>` : h(it.label)}</button>`).join('');
    m.hidden = false; menuAnchor = anchor;
    const r = anchor.getBoundingClientRect(), w = m.offsetWidth, ht = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + 'px';
    m.style.top = (r.bottom + ht + 8 > window.innerHeight ? Math.max(8, r.top - ht - 4) : r.bottom + 4) + 'px';
  }
  function closeMenu() { const m = $('#menu'); if (!m.hidden) { m.hidden = true; m.innerHTML = ''; } menuAnchor = null; }
  function ask({ title, body, ok = 'Confirm', danger = false, cancel = 'Cancel' }) {
    return new Promise(res => {
      const m = $('#modal');
      m.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true" aria-label="${h(title)}"><h3>${h(title)}</h3><div class="modal-body">${body}</div><div class="modal-actions"><button class="btn ghost" data-m="0">${h(cancel)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-m="1">${h(ok)}</button></div></div>`;
      m.hidden = false;
      const done = v => { m.hidden = true; m.innerHTML = ''; document.removeEventListener('keydown', kd, true); m.onclick = null; res(v); };
      const kd = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(true); } };
      document.addEventListener('keydown', kd, true);
      m.onclick = e => { const b = e.target.closest('[data-m]'); if (b) done(b.dataset.m === '1'); else if (e.target === m) done(false); };
      m.querySelector('[data-m="1"]').focus();
    });
  }
  // several answers: resolves { v, picked } (picked = checked [data-pick] boxes in the body) or null for "decide later"/Esc
  function choose({ title, body, options, cancel = 'Cancel' }) {
    return new Promise(res => {
      const m = $('#modal');
      // options with a description (desc: trusted HTML) show as a list of full-width choices instead of a button row
      const list = options.some(o => o.desc);
      const choices = list ? `<div class="choices">${options.map(o => `<button class="choice${o.kind === 'primary' ? ' rec' : ''}" data-m="${h(o.v)}"><b>${h(o.label)}${o.kind === 'primary' ? '<em class="rec-tag">Recommended</em>' : ''}</b>${o.desc ? `<span>${o.desc}</span>` : ''}</button>`).join('')}</div>` : '';
      const acts = list ? `<span class="spacer"></span><button class="btn ghost" data-m="">${h(cancel)}</button>`
        : `<button class="btn ghost" data-m="">${h(cancel)}</button><span class="spacer"></span>${options.map(o => `<button class="btn ${o.kind || ''}" data-m="${h(o.v)}"${o.disabled ? ' disabled' : ''}>${h(o.label)}</button>`).join('')}`;
      m.innerHTML = `<div class="modal-card wide" role="dialog" aria-modal="true" aria-labelledby="m-title"><h3 id="m-title">${h(title)}</h3><div class="modal-body">${body}${choices}</div><div class="modal-actions">${acts}</div></div>`;
      m.hidden = false;
      const done = v => { const picked = [...m.querySelectorAll('[data-pick]:checked')].map(x => x.dataset.pick); m.hidden = true; m.innerHTML = ''; document.removeEventListener('keydown', kd, true); m.onclick = null; m.onchange = null; res(v ? { v, picked } : null); };
      const kd = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(''); } };
      document.addEventListener('keydown', kd, true);
      m.onclick = e => { const b = e.target.closest('button[data-m]'); if (b) done(b.dataset.m); else if (e.target === m) done(''); };
      // when picking items, the main button follows how many are ticked
      m.onchange = () => { const n = m.querySelectorAll('[data-pick]:checked').length, b = m.querySelector('.btn.primary'); if (b && m.querySelector('[data-pick]')) b.disabled = !n; };
      const first = m.querySelector('.choice.rec') || m.querySelector('.choice') || m.querySelector('.modal-actions .btn.primary') || m.querySelector('.modal-actions .btn:not(.ghost)');
      if (first) first.focus();
    });
  }
  // act: optional { label, act, data } button that runs a normal data-act action and closes the toast
  function toast(title, msg, kind, ms, act) {
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    const btn = act ? `<button class="btn sm" data-act="${h(act.act)}" data-toast="1" ${Object.entries(act.data || {}).map(([k, v]) => `data-${k}="${h(v)}"`).join(' ')}>${h(act.label)}</button>` : '';
    el.innerHTML = `<div class="tx"><b>${h(title)}</b>${msg ? h(msg) : ''}${btn ? `<div class="toast-act">${btn}</div>` : ''}</div><button class="icon-btn" data-act="toast-close" aria-label="Dismiss" style="width:26px;height:26px">${ic('x')}</button>`;
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), ms || 7000);
  }

  // ---------- actions ----------
  async function getFile(modId, fileId, name) {
    try { await api('/api/get', { modId: +modId, fileId: +fileId, name: name || undefined }); toast('Download page opened', `In ${browserName()}: click "Slow download". cpmods installs it when it arrives.`, '', 6000); }
    catch (e) { toast('Could not open the download page', e.message, 'bad'); }
  }
  async function queueAdd(items, start) {
    try {
      const r = await api('/api/queue', { op: 'add', items, start: !!start });
      await refreshState();
      if (start && r.opened) toast('Queue started', `Download page opened for ${r.opened}. Click "Slow download"; the next page follows automatically.`, 'ok', 9000);
      else toast('Added to queue', items.length === 1 ? `${items[0].name}. Start it from the bar at the bottom.` : r.result, 'ok', 5000);
    } catch (e) { toast('Could not add to queue', e.message, 'bad'); }
  }
  async function queueOp(body) {
    try { const r = await api('/api/queue', body); if (r.opened) toast('Download page opened', `${r.opened}: click "Slow download" in ${browserName()}.`, '', 6000); else if (body.op === 'next') toast('The queue is empty', '', '', 3000); await refreshState(); }
    catch (e) { toast('Queue', e.message, 'bad'); }
  }
  async function action(body, msg) {
    try { const r = await api('/api/action', body); if (msg) toast(msg, 'Progress shows in the bar at the bottom.', '', 3500); await refreshState(); return r || true; }
    catch (e) { toast('That did not work', e.message, 'bad', 10000); return null; }
  }
  async function saveSettings(ch, resetBrowse) {
    try { await api('/api/settings', ch); if (resetBrowse) { S.b.loaded = false; S.b.items = []; S.b.seq++; } await refreshState(); toast('Saved', '', 'ok', 2000); }
    catch (e) { toast('Could not save', e.message, 'bad'); }
  }
  // before launching: point out high-risk conflicts once (setting "Warn before launching")
  async function playCheck() {
    const s = S.st && S.st.settings, c = S.lib.compat;
    if (!s || s.warnRisk === false || !c || !c.issues) return true;
    const hi = c.issues.filter(crashy);
    if (!hi.length) return true;
    return ask({ title: 'Launch anyway?', body: `The compatibility check found ${plural(hi.length, 'problem')} that can crash the game:<ul class="ask-list">${hi.slice(0, 5).map(i => `<li>${h(i.title)}</li>`).join('')}</ul>Launching does not harm your files, but these mods may not work or may crash the game.`, ok: 'Launch anyway', cancel: 'Not now' });
  }
  async function sys(op, extra) {
    if (op === 'quit' && !await ask({ title: 'Quit cpmods?', body: 'Running downloads finish first. Reopen it from the "Cyberpunk Mods" shortcut.', ok: 'Quit', danger: true })) return;
    if (op === 'play' && !await playCheck()) return;
    try {
      await api('/api/system', Object.assign({ op }, extra || {}));
      if (op === 'register') { toast('Download links now open cpmods', '', 'ok'); refreshState(); }
      if (op === 'play') { const direct = extra && extra.mode ? extra.mode === 'direct' : S.st.settings.launchMode === 'direct'; toast('Starting Cyberpunk 2077', direct ? 'Directly from Cyberpunk2077.exe.' : 'Through Steam.', '', 4000); }
      if (op === 'quit') { S.offline = true; renderBanner(); setTimeout(() => window.close(), 400); }
    } catch (e) { toast(op === 'play' ? 'Could not start the game' : 'Failed', e.message, 'bad', 12000); }
  }
  const sysQuiet = (body, fail) => api('/api/system', body).catch(e => toast(fail || 'Could not open it', e.message, 'bad', 8000));
  // ways to launch only: through Steam or directly, without mods, force close
  function playMenuItems() {
    const g = S.st && S.st.game, items = [], def = S.st && S.st.settings.launchMode === 'direct' ? 'direct' : 'steam';
    if (g && !g.running) {
      items.push({ label: 'Play through Steam', sub: def === 'steam' ? 'What Play does' : 'Steam starts the game', act: 'play-mode', data: { mode: 'steam' }, icon: 'play' },
        { label: 'Play directly', sub: def === 'direct' ? 'What Play does: Cyberpunk2077.exe' : 'Starts Cyberpunk2077.exe', act: 'play-mode', data: { mode: 'direct' }, icon: 'play' });
      if (!S.st.vanilla) items.push('-', { label: 'Play without mods, once', sub: 'Your mods come back when the game closes', act: 'vanilla-start', icon: 'play' });
    }
    if (gameProcs().length) items.push(...(items.length ? ['-'] : []), { label: 'Force close the game', act: 'kill', icon: 'stop', danger: true });
    items.push('-', { label: 'Launch options', act: 'game-at', data: { k: 'launch' }, icon: 'gear' });
    return items;
  }
  // force-closes the game, or what is left of it (crash reporter, launcher) when Steam still says "Running"
  async function killGame() {
    const procs = gameProcs(), game = procs.includes('Cyberpunk2077');
    if (!procs.length) { toast('Nothing to close', 'The game is not running.', '', 3000); return; }
    const names = procs.map(x => PROC_LABEL[x] || x);
    const ok = await ask(game ? { title: 'Force close the game?', body: 'Cyberpunk 2077 closes right away and anything since your last save is lost. Use this when the game froze or will not close.', ok: 'Force close', danger: true }
      : { title: 'Close what is left of the game?', body: `Still open: <b>${h(names.join(', '))}</b>. While it runs, Steam counts the game as running and will not start it again.`, ok: 'Close it', danger: true });
    if (!ok) return;
    S.killedAt = Date.now();
    try {
      const r = await api('/api/system', { op: 'kill' }), left = arr(r.left);
      toast(left.length ? 'Some of it is still open' : 'Game closed', left.length ? left.map(x => PROC_LABEL[x] || x).join(', ') + ' did not close. It may need administrator rights.' : 'Everything that belonged to the game is closed.', left.length ? 'warn' : 'ok', 6000);
    } catch (e) { toast('Could not close the game', e.message, 'bad', 10000); }
    await refreshState();
  }
  async function saveKey() {
    const inp = $('#s-key'), key = inp ? inp.value.trim() : '';
    if (!key) { toast('Paste your key first', 'Get it from the Nexus page with the button next to the field.', 'warn', 5000); return; }
    try { const r = await api('/api/key', { key }); inp.value = ''; toast('API key saved', `Nexus account ${r.name}${r.premium ? ' (premium)' : ''}.`, 'ok', 5000); await refreshState(); if (S.page === 'settings') renderPage(); }
    catch (e) { toast('Key not saved', e.message, 'bad', 10000); }
  }
  async function steamOp(what) {
    if (what === 'validate' && !await ask({ title: 'Verify game files?', body: 'Steam checks the game\'s own files and re-downloads damaged or missing ones. Files in mod folders stay, but any original game file that a mod replaced is put back, which can switch that mod off.', ok: 'Open Steam' })) return;
    sysQuiet({ op: 'steam', what }, 'Could not open Steam');
  }
  async function bisectStart() {
    const p = S.pane;
    if (!p || p.kind !== 'bisect') return;
    const names = bisectCandidates().filter(m => p.sel && p.sel[m.name]).map(m => m.name);
    if (!names.length) return;
    if (S.st.game.running) { toast('Close the game first', 'Mods cannot be switched while it runs.', 'warn', 5000); return; }
    if (!await ask({ title: `Turn off ${plural(names.length, 'mod')}?`, body: 'Their files are set aside, not deleted. Then launch the game and answer on the Reports page. You can stop at any time: everything is turned back on.', ok: 'Start' })) return;
    try { await api('/api/bisect', { op: 'start', names }); toast('Troubleshooting started', 'Turning the mods off. Launch the game when it is done.', 'ok', 6000); await refreshState(); go('reports'); }
    catch (e) { toast('Could not start', e.message, 'bad', 10000); }
  }
  async function bisectResult(ok) {
    try { await api('/api/bisect', { op: 'result', ok }); toast(ok ? 'Noted: it worked' : 'Noted: the problem happened', 'Switching mods for the next round.', '', 4000); await refreshState(); }
    catch (e) { toast('Could not save the answer', e.message, 'bad', 10000); }
  }
  async function bisectStop(keep) {
    const bs = S.st.bisect;
    const body = keep ? `<b>${h(bs.culprit)}</b> stays off; every other mod cpmods switched off comes back.` : 'Every mod cpmods switched off for troubleshooting is turned back on.';
    if (!await ask({ title: keep ? 'Finish troubleshooting?' : 'Turn everything back on?', body, ok: keep ? 'Finish' : 'Turn back on' })) return;
    try { await api('/api/bisect', { op: 'stop', keep }); await refreshState(); }
    catch (e) { toast('Could not stop', e.message, 'bad', 10000); }
  }
  async function compatIgnore(key, on) {
    try {
      await api('/api/compat', { op: 'ignore', key, on });
      if (S.lib.compat && S.lib.compat.issues) S.lib.compat.issues.forEach(i => { if (i.key === key) i.ignored = on; });
      if (S.page === 'compat') renderPage();
      if (S.page === 'library') { renderLibSum(); renderLibList(); }
      renderNav();
      toast(on ? 'Marked as fine' : 'Counted again', '', 'ok', 2000);
    } catch (e) { toast('Could not save', e.message, 'bad'); }
  }
  // the game just closed: refresh the report and say how it went
  async function onGameExit() {
    // a launch without mods writes no mod logs: the report would describe the launch before it
    if (S.vanillaRun) { S.vanillaRun = false; toast('Game closed', 'Bringing your mods back.', '', 6000); return; }
    await new Promise(r => setTimeout(r, 2500));
    await loadLaunch(true);
    const d = S.launch.data, s = d && d.session, bs = S.st && S.st.bisect;
    if (bs && bs.active && bs.phase !== 'done') { toast('Game closed', 'Tell cpmods whether the problem happened.', 'warn', 20000, { label: 'Answer', act: 'go', data: { page: 'reports' } }); return; }
    if (!s || (S.st.settings && S.st.settings.reportOnExit === false) || Date.now() - S.killedAt < 30000) return;
    const n = (d.issues || []).filter(i => i.level === 'bad' || i.level === 'warn').length;
    const title = s.result === 'crash' ? 'The game crashed' : s.result === 'clean' ? 'Game closed normally' : 'The game stopped';
    const msg = s.result === 'crash' && s.crash ? `${s.crash.when}${s.crash.moduleMod ? ', inside ' + s.crash.moduleMod : ''}.` : n ? `${plural(n, 'thing')} to check in the launch report.` : 'Every mod loaded without errors.';
    toast(title, msg, s.result === 'crash' ? 'bad' : n ? 'warn' : 'ok', 15000, { label: 'See report', act: 'go', data: { page: 'reports' } });
  }
  async function exportModList() {
    try {
      const r = await api('/api/modlist'), a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' }));
      a.download = 'cpmods-modlist.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('Mod list saved to Downloads', `${r.mods.length} Nexus mods. A friend opens it in Downloads, Modpacks.`, 'ok', 8000);
    } catch (e) { toast('Could not export', e.message, 'bad'); }
  }
  // a mod list file goes through the same checks and choices as a modpack code
  async function importModList(file) {
    let j;
    try { j = JSON.parse(await file.text()); } catch (e) { toast('Could not import', 'This is not a cpmods mod list file.', 'bad'); return; }
    packFlow({ list: j });
  }
  async function makePackage(appOnly) {
    toast('Creating share package', '', '', 2500);
    try { const r = await api('/api/system', { op: 'package', appOnly: !!appOnly, settings: !!S.shareSettings }); toast('Share package created', `${r.path} (its folder is open).`, 'ok', 12000); }
    catch (e) { toast('Could not create the package', e.message, 'bad'); }
  }
  async function loadVariant(archive, name) {
    S.dl.variant = { archive, name, loading: true, sub: null }; renderDlBody();
    try { const r = await api('/api/archive?file=' + encodeURIComponent(archive)); Object.assign(S.dl.variant, { loading: false, candidates: r.candidates || [], fomod: !!r.fomod }); }
    catch (e) { Object.assign(S.dl.variant, { loading: false, error: e.message }); }
    if (S.page === 'downloads') renderDlBody();
  }
  function findItem(name) { return libItems().find(m => m.name === name); }
  // on/off: the list shows the new state at once; it goes back if the server refuses or the job fails
  function redrawLib() {
    if (S.page === 'library') { if (!typing()) renderLibBody(); else renderLibList(); }
    if (S.pane && ['mod', 'files'].includes(S.pane.kind)) renderPane();
  }
  async function toggleMod(name, on) {
    S.optim[name] = { on, at: Date.now(), job: null };
    redrawLib();
    const r = await action({ op: on ? 'enable' : 'disable', name });
    if (!r) { delete S.optim[name]; redrawLib(); return; }
    if (S.optim[name]) S.optim[name].job = r.job;
  }
  async function removeMod(name) {
    const m = findItem(name);
    if (!m) return;
    const adopted = /^adopted/.test(m.source || '');
    const body = !m.on ? `Forget <b>${h(name)}</b>? It is disabled; its set-aside files are deleted${adopted ? ' (sent to the Recycle Bin)' : ''}.`
      : adopted ? `<b>${h(name)}</b> was installed before cpmods, so its files go to the <b>Recycle Bin</b>. You can restore them from there.`
        : `The files of <b>${h(name)}</b> are deleted from the game folder, and any game files it replaced are restored. To keep it for later, use the switch to disable it instead.`;
    // requirements only this mod needed: offered ticked (frameworks stay; a mod you turned off still counts as needing them)
    if (m.modId && srcOf(m) === 'nexus') { try { await fetchMeta(libItems().filter(x => x.modId).map(x => +x.modId)); } catch (e) { /* offline: none offered */ } }
    const orph = m.modId ? orphansOf(m) : [];
    if (!orph.length) { if (await ask({ title: `Remove ${name}?`, body, ok: 'Remove', danger: true })) action({ op: 'remove', name }, `Removing ${name}`); return; }
    const list = orph.map(x => `<label class="check-row"><input type="checkbox" class="check" data-pick="${h(x.name)}" checked><span><b>${h(x.name)}</b> <span class="dim small">${x.on ? '' : 'off, '}needed only by ${h(orph.some(y => y !== x && (reqIdsOf(y) || []).includes(+x.modId)) ? 'what you remove' : name)}</span></span></label>`).join('');
    const r = await choose({ title: `Remove ${name}?`, body: `<p style="margin-top:0">${body}</p><div class="sub-label">Also remove what only it needed</div><div class="pick-list">${list}</div><p class="dim small">Untick one to keep it.</p>`, options: [{ v: 'go', label: 'Remove', kind: 'danger' }] });
    if (!r) return;
    if (!await action({ op: 'remove', name }, `Removing ${name}${r.picked.length ? ` and ${plural(r.picked.length, 'requirement')}` : ''}`)) return;
    for (const n of r.picked) { try { await api('/api/action', { op: 'remove', name: n }); } catch (e) { toast(`Could not remove ${n}`, e.message, 'bad', 8000); } }
    refreshState();
  }

  // ---------- installs that need a choice: another mod already installed some of the same files ----------
  async function chooseConflict(archive) {
    const list = needChoice(), p = list.find(x => x.archive === archive) || list[0];
    if (!p) return;
    const cf = arr(p.conflict), by = {};
    cf.forEach(c => arr(c.owners).forEach(o => { (by[o] = by[o] || []).push(c.path); }));
    const owners = Object.keys(by);
    // combining is offered when every shared file can be merged (game JSON files both mods edited)
    const canMerge = cf.every(c => c.merge), clashes = [...new Set(cf.flatMap(c => arr(c.merge && c.merge.clashes)))];
    const nm = short(p.name, 30), old = owners.length === 1 ? short(owners[0], 30) : 'the other mods';
    const body = `<p style="margin-top:0"><b>${h(p.name)}</b> has ${plural(cf.length, 'file')} that ${owners.length === 1 ? `<b>${h(owners[0])}</b> already installed` : 'other mods already installed'}. The game can only use one copy of each file.</p>
      ${owners.map(o => `<div class="cf-owner"><b>${h(o)}</b><ul class="cf-files">${by[o].slice(0, 5).map(x => `<li class="mono-path">${h(x)}</li>`).join('')}${by[o].length > 5 ? `<li class="dim">and ${by[o].length - 5} more</li>` : ''}</ul></div>`).join('')}`;
    const options = [
      canMerge && { v: 'merge', label: 'Combine both', kind: 'primary', desc: `One file with the changes of both mods.${clashes.length ? ` Where both change the same setting, ${h(nm)}'s value is used: <span class="mono-path">${h(clashes.slice(0, 4).join(', '))}</span>${clashes.length > 4 ? ` and ${clashes.length - 4} more` : ''}.` : ' They change different settings, so nothing is lost.'} Removing either mod later gives the other its own copy back.` },
      { v: 'overwrite', label: `Use ${nm}'s files`, kind: canMerge ? '' : 'primary', desc: `${h(nm)}'s copy replaces it. ${h(old)} gets its files back if you remove ${h(nm)} later.` },
      { v: 'keep', label: `Keep ${old}'s files`, desc: `${h(nm)} installs everything else and leaves these files alone.` },
      { v: 'skip', label: 'Don\'t install', desc: 'Nothing changes. The download stays in Downloads.' },
    ].filter(Boolean);
    const r = await choose({ title: `Install ${p.name}?`, body, cancel: 'Decide later', options });
    if (!r) return;
    if (r.v === 'skip') { action({ op: 'dismiss', name: p.name }); return; }
    action({ op: 'install', archive: p.archive, name: p.name, conflict: r.v }, `Installing ${p.name}`);
  }

  // ---------- profiles: named sets of mods to switch between ----------
  async function reloadProfiles() {
    const p = S.pane;
    if (!p || p.kind !== 'profiles') return;
    try { p.data = await api('/api/profiles'); p.error = null; } catch (e) { p.error = e.message; }
    if (S.pane === p) renderPane();
  }
  const profChanges = x => [[arr(x.off).length, 'off'], [arr(x.on).length, 'on'], [arr(x.install).length, 'reinstalled']].filter(c => c[0]).map(c => `${c[0]} ${c[1]}`).join(', ');
  function profilesPane(p) {
    return toolShell(p, 'Profiles', 'A profile remembers which mods are on. Switching turns mods off and on, and reinstalls ones you removed from their download. Versions stay as they are, frameworks stay on, and cpmods makes a restore point first.', () => {
      const list = arr(p.data.profiles), busy = S.st.jobs.some(j => j.kind === 'profile' && j.status === 'running'), run = S.st.game.running;
      const save = `<div class="keyrow prof-new"><input type="text" id="prof-name" maxlength="60" spellcheck="false" placeholder="A name for the mods on now, like Story or Photo mode" aria-label="Profile name"><button class="btn sm primary" data-act="prof-save">${ic('plus')}Save as a profile</button></div>`;
      if (!list.length) return save + '<div class="card"><div class="empty"><h3>No profiles yet</h3>Save the mods that are on now as a profile. Change your mods, save another one, then switch between them with one click.</div></div>';
      return save + `<div class="card"><div class="list">${list.map(x => {
        const ch = profChanges(x), miss = arr(x.missing).length;
        const sub = x.inUse ? '<span class="pill ok">In use</span>' : `<span>${ch ? 'Switching: ' + h(ch) : 'Nothing to switch'}${miss ? ` &middot; ${plural(miss, 'mod')} cannot come back` : ''}</span>`;
        return `<div class="li bk-row"><span class="st-ic ${x.inUse ? 'ok' : 'muted'}">${ic(x.inUse ? 'check' : 'collections')}</span><div class="li-main"><div class="li-title"><span class="t">${h(x.name)}</span></div><div class="li-sub"><span>${plural(x.mods, 'mod')} on</span><span>saved ${h(fmtWhen(x.at))}</span>${sub}</div></div>
          <div class="li-acts">${x.inUse ? '' : `<button class="btn sm primary" data-act="prof-apply" data-name="${h(x.name)}"${busy || run || !ch ? ' disabled' : ''}${run ? ' title="Close the game first"' : ''}>Switch</button>`}<button class="btn sm ghost" data-act="prof-update" data-name="${h(x.name)}" title="Save the mods that are on now into this profile">Update</button><button class="icon-btn" data-act="prof-del" data-name="${h(x.name)}" title="Delete this profile" aria-label="Delete the profile ${h(x.name)}">${ic('x')}</button></div></div>`;
      }).join('')}</div></div>${busy ? '<div class="helper"><span class="spin"></span> Switching mods; progress shows in the bar at the bottom.</div>' : ''}`;
    });
  }
  async function profSave(name, replace) {
    name = String(name || '').trim();
    if (!name) { toast('Name the profile first', 'For example Story or Photo mode.', 'warn', 4000); return; }
    const p = S.pane, exists = p && p.data && arr(p.data.profiles).some(x => x.name === name);
    if ((exists || replace) && !await ask({ title: `Update ${name}?`, body: `<b>${h(name)}</b> then holds the mods that are on now (${plural(stMods().length, 'mod')}).`, ok: 'Update' })) return;
    try {
      const r = await api('/api/profiles', { op: 'save', name });
      toast(`Profile ${r.name} saved`, plural(r.mods, 'mod') + ' on.', 'ok', 4000);
      const i = $('#prof-name'); if (i) i.value = '';
      await reloadProfiles(); refreshState();
    } catch (e) { toast('Could not save the profile', e.message, 'bad', 8000); }
  }
  async function profApply(name) {
    const x = arr(S.pane && S.pane.data && S.pane.data.profiles).find(y => y.name === name);
    if (!x) return;
    if (S.st.game.running) { toast('Close the game first', 'Mods cannot change while it runs.', 'warn', 5000); return; }
    const body = planGrp('Turned off', arr(x.off)) + planGrp('Turned back on', arr(x.on)) + planGrp('Installed again', arr(x.install)) + planGrp('Cannot come back', arr(x.missing).map(m => `${m.name}: ${m.why}`), 'bad-t') + '<p class="dim small">cpmods makes a restore point first, so you can go back.</p>';
    if (!await ask({ title: `Switch to ${name}?`, body, ok: 'Switch' })) return;
    try { await api('/api/profiles', { op: 'apply', name }); toast(`Switching to ${name}`, 'Progress shows in the bar at the bottom.', '', 4000); await refreshState(); if (S.pane && S.pane.kind === 'profiles') renderPane(); }
    catch (e) { toast('Could not switch', e.message, 'bad', 10000); }
  }
  async function profDelete(name) {
    if (!await ask({ title: `Delete the profile ${name}?`, body: 'Only the profile goes. Your mods stay as they are.', ok: 'Delete', danger: true })) return;
    try { await api('/api/profiles', { op: 'delete', name }); await reloadProfiles(); refreshState(); }
    catch (e) { toast('Could not delete it', e.message, 'bad', 8000); }
  }
  // ---------- modpacks: a code (or mod list file) with Nexus mods to get, or one made from yours ----------
  function packsPane(p) {
    return toolShell(p, 'Modpacks', 'A modpack code is a short line of letters and digits listing Nexus mods and their versions. Paste a friend\'s code to get their mods, or make one from the mods you have on. Mods you already have are skipped, and cpmods makes a restore point first.', () => {
      const busy = S.st.jobs.some(j => j.kind === 'pack' && j.status === 'running');
      return `<div class="card"><div class="card-head"><h3>Get a modpack</h3></div><div class="card-body">
          <textarea class="pack-code" id="pack-code" rows="4" spellcheck="false" autocomplete="off" placeholder="Paste a modpack code here, or the whole message with it. It starts with CPMODS" aria-label="Modpack code">${h(p.input || '')}</textarea>
          <div class="toolbar" style="margin-top:10px"><button class="btn sm primary" data-act="pack-check"${busy ? ' disabled' : ''}>See what it changes</button><button class="btn sm ghost" data-act="modlist-import">Use a mod list file instead</button><input type="file" id="ml-file" accept=".json,application/json" hidden></div>
          ${busy ? '<div class="helper"><span class="spin"></span> Getting a modpack; progress shows in the bar at the bottom.</div>' : ''}</div></div>
        <div class="card" style="margin-top:12px"><div class="card-head"><h3>Share your mods</h3></div><div class="card-body">
          <div class="keyrow prof-new"><input type="text" id="pack-name" maxlength="60" spellcheck="false" placeholder="A name for your modpack (optional)" aria-label="Modpack name" value="${h(p.name || '')}"><button class="btn sm primary" data-act="pack-make">Make a code</button></div>
          ${p.code ? `<textarea class="pack-code" id="pack-out" rows="4" readonly aria-label="Your modpack code">${h(p.code)}</textarea>
          <div class="toolbar" style="margin-top:10px"><button class="btn sm primary" data-act="pack-copy">Copy the code</button><button class="btn sm ghost" data-act="pack-copy" data-long="1" title="Also lists each file's mod, so it does not need Nexus to find them. Works with cpmods 1.4.0 too.">Copy the long code</button><span class="dim small">${plural(p.count, 'mod')}, ${p.code.length} characters (long code: ${p.long.length}).${p.code.length > 2000 ? ' Discord sends a code this long as a file: your friend opens it and copies the text.' : ''}</span></div>`
          : '<p class="dim small" style="margin:0">The code lists the Nexus mods you have on, with their versions. Frameworks are left out: cpmods installs them by itself.</p>'}
          <div class="toolbar" style="margin-top:10px"><button class="btn sm ghost" data-act="modlist-export">Save as a file instead</button></div></div></div>`;
    });
  }
  // src: { code } or { list } (a mod list file). Shows what changes, lets you tick the mods to get, then gets them
  async function packFlow(src) {
    let pl;
    toast('Reading the modpack', 'Looking up its mods on Nexus.', '', 2500);
    try { pl = await api('/api/pack', Object.assign({ op: 'plan' }, src)); }
    catch (e) { toast('Could not read the modpack', e.message, 'bad', 10000); return; }
    const gone = arr(pl.gone);
    if (!arr(pl.new).length && !arr(pl.turnOn).length && !arr(pl.versions).length && !arr(pl.frameworks).length) { toast('Nothing to get', gone.length ? `You have the rest; ${plural(gone.length, 'mod')} of it no longer on Nexus.` : `You already have all ${plural(pl.total, 'mod')} of this modpack.`, 'ok', 6000); return; }
    if (S.st.game.running) { toast('Close the game first', 'Mods cannot change while it runs.', 'warn', 5000); return; }
    const r = await packPick(pl);
    if (!r) return;
    try {
      await api('/api/pack', Object.assign({ op: 'apply' }, r, src));
      toast('Getting the modpack', 'Progress shows in the bar at the bottom.', '', 5000);
      await refreshState();
      if (S.pane && S.pane.kind === 'packs') renderPane();
    } catch (e) { toast('Could not get the modpack', e.message, 'bad', 10000); }
  }
  // modpack picker, as a list or as cards: tick the mods to get; ticking one ticks the mods it needs, shown under it.
  // Resolves { files, on, use } (new file ids, your mods to turn back on, yours that take the pack's version) or null
  function packPick(pl) {
    const fw = arr(pl.frameworks), gone = arr(pl.gone), have = arr(pl.have), inst = new Set(stMods().map(m => +m.modId));
    const items = [...arr(pl.new).map(m => ({ kind: 'new', m, sel: true })), ...arr(pl.turnOn).map(m => ({ kind: 'on', m, sel: true })), ...arr(pl.versions).map(m => ({ kind: 'ver', m, sel: !!m.newer }))];
    // a mod's dependencies among the others (a version you keep stays installed, so it is never one)
    const byMod = {};
    items.forEach((it, i) => { it.i = i; if (it.kind !== 'ver') (byMod[it.m.modId] = byMod[it.m.modId] || []).push(it); });
    items.forEach(it => {
      const needs = arr(it.m.needs).map(Number).filter(id => !inst.has(id));
      it.req = needs.flatMap(id => byMod[id] || []).filter(d => d !== it);
      it.miss = arr(pl.missing).filter(x => needs.includes(+x.modId));
    });
    items.forEach(it => { const out = new Set(), walk = x => x.req.forEach(d => { if (d !== it && !out.has(d)) { out.add(d); walk(d); } }); walk(it); it.deps = [...out]; });
    // top level: mods nothing else needs; mods that need each other start from the first one
    const needed = new Set(items.flatMap(it => it.req)), roots = items.filter(it => !needed.has(it)), placed = new Set(roots.flatMap(r => [r, ...r.deps]));
    items.forEach(it => { if (!placed.has(it)) { roots.push(it); [it, ...it.deps].forEach(x => placed.add(x)); } });
    const unmet = it => !it.sel && items.some(x => x.sel && x.req.includes(it));
    const names = l => l.slice(0, 3).map(x => x.m.name).join(', ') + (l.length > 3 ? ` and ${l.length - 3} more` : '');
    const missOf = r => { const seen = new Set(); return [r, ...r.deps].flatMap(x => x.miss).filter(x => !seen.has(x.modId) && seen.add(x.modId)); };
    const pic = m => perf().pics !== 'off' && m.thumb ? m.thumb : '';
    const pill = it => it.kind === 'on' ? '<span class="pill">Turned back on</span>' : it.kind === 'ver' ? (it.m.newer ? '<span class="pill ok">Newer in the pack</span>' : it.m.older ? '<span class="pill">Older in the pack</span>' : '')
      : it.m.extra ? '<span class="pill warn" title="A mod of the pack needs it, but the code does not list it">Not in the modpack</span>' : '';
    const what = (it, brief) => {
      const m = it.m;
      if (it.kind === 'on') return 'You have it, turned off';
      if (it.kind !== 'ver') return [brief && m.version ? 'v' + m.version : '', m.fileName].filter(Boolean).join(' · ');
      return `Yours ${m.mine || '?'}${m.on ? '' : ' (off, comes back on)'}, the pack's ${m.pack || '?'}` + (brief ? '' : `. Ticked: the pack's version replaces yours${m.back ? '' : ', and yours has no download left to go back to'}`);
    };
    const nexus = x => `<a href="${NEXUS}/mods/${+x.modId}" target="_blank" rel="noopener">Nexus</a>`;
    const row = (it, top) => {
      const m = it.m, img = pic(m), by = top ? [] : items.filter(x => x.req.includes(it));
      return `<label class="pk-row${top ? '' : ' dep'}${it.sel ? ' on' : ''}">${top ? '' : `<span class="pk-arrow">${ic('dep')}</span>`}<input type="checkbox" class="check" data-pk="${it.i}"${it.sel ? ' checked' : ''} aria-label="${h(m.name)}">`
        + (perf().pics === 'off' ? '' : img ? `<img class="pk-thumb" ${IMG.attr(img)} alt="">` : '<span class="pk-thumb"></span>')
        + `<div class="li-main"><div class="li-title"><span class="t">${h(m.name)}</span>${m.version ? `<span class="ver">${h(m.version)}</span>` : ''}${top ? '' : '<span class="pill info">Dependency</span>'}${pill(it)}</div>
        <div class="li-sub">${what(it) ? `<span>${h(what(it))}</span>` : ''}${by.length ? `<span data-pkw="${it.i}">Needed by ${h(names(by))}</span>` : ''}</div></div></label>`;
    };
    const missRow = x => `<div class="pk-row dep miss"><span class="pk-arrow">${ic('dep')}</span><span class="st-ic warn">${ic('alert')}</span><div class="li-main"><div class="li-title"><span class="t">${h(x.name)}</span><span class="pill warn">Dependency, not included</span></div><div class="li-sub"><span>${h(x.why)}</span>${nexus(x)}</div></div></div>`;
    const card = r => {
      const m = r.m, img = pic(m), miss = missOf(r), sub = what(r, true);
      return `<div class="tile pk-tile${r.sel ? ' on' : ''}"><label class="pk-tile-main">
        <div class="tile-img">${img ? `<img ${IMG.attr(img)} alt="">` : `<div class="noimg">${perf().pics === 'off' ? '' : 'No image'}</div>`}<div class="tile-flags"><input type="checkbox" class="check" data-pk="${r.i}"${r.sel ? ' checked' : ''} aria-label="${h(m.name)}">${pill(r)}</div></div>
        <div class="tile-body"><div class="tile-title">${h(m.name)}</div>${sub ? `<div class="tile-meta" title="${h(what(r))}">${h(sub)}</div>` : ''}${m.summary ? `<p class="tile-sum">${h(stripBB(m.summary))}</p>` : ''}</div></label>`
        + (r.deps.length || miss.length ? `<div class="pk-deps"><div class="pk-deps-h">${ic('dep')}${plural(r.deps.length + miss.length, 'dependency', 'dependencies')}</div>`
          + r.deps.map(d => `<label class="pk-dep${d.sel ? ' on' : ''}" data-pkw="${d.i}" title="${h(what(d))}"><input type="checkbox" class="check" data-pk="${d.i}"${d.sel ? ' checked' : ''} aria-label="${h(d.m.name)}"><span class="t">${h(d.m.name)}${d.m.extra ? `<small>${d.kind === 'on' ? 'yours, turned back on' : 'not in the modpack'}</small>` : ''}</span></label>`).join('')
          + miss.map(x => `<div class="pk-dep miss" title="${h(x.why)}">${ic('alert')}<span class="t">${h(x.name)}<small>not included</small></span>${nexus(x)}</div>`).join('') + '</div>' : '') + '</div>';
    };
    const cards = () => prefs.packView === 'cards';
    const body = () => (!items.length ? '<p class="dim">You have every mod of it already.</p>'
      : cards() ? `<div class="pk-tiles">${roots.map(card).join('')}</div>`
        : `<div class="pk-list">${roots.map(r => row(r, true) + r.deps.map(d => row(d, false)).join('') + missOf(r).map(missRow).join('')).join('')}</div>`)
      + `<div class="pk-more">${planGrp('Frameworks installed', fw)}${planGrp(`No longer on Nexus, skipped (${gone.length})`, gone, 'bad-t')}<p class="dim small">${have.length ? `You already have ${plural(have.length, 'mod')} of it. ` : ''}Before anything changes, cpmods makes a restore point and a backup of your mod settings (Library, Backups), and it keeps the downloads of replaced versions, so you can go back. Each download needs one "Slow download" click on Nexus; the next page opens by itself.</p></div>`;
    const views = () => [['list', 'list', 'List', 'One mod per line'], ['cards', 'grid', 'Cards', 'Cards with pictures']].map(([v, i, l, t]) => { const on = (cards() ? 'cards' : 'list') === v; return `<button data-pkv="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}" title="${t}">${ic(i)}<span>${l}</span></button>`; }).join('');
    const summary = () => {
      const s = items.filter(x => x.sel), c = k => s.filter(x => x.kind === k).length;
      const parts = [c('new') ? plural(c('new'), 'download') : '', c('on') ? `${c('on')} turned back on` : '', c('ver') ? `${c('ver')} replaced by the pack's version` : '', fw.length ? plural(fw.length, 'framework') : ''].filter(Boolean);
      return `<b>${s.length} of ${plural(items.length, 'mod')} ticked</b><span>${parts.length ? h(parts.join(', ')) + '.' : 'Nothing ticked.'} Ticking a mod also ticks the mods it needs.</span>`;
    };
    return new Promise(res => {
      const m = $('#modal'), title = pl.name ? `Get the modpack ${pl.name}?` : 'Get this modpack?';
      m.innerHTML = `<div class="modal-card pack" role="dialog" aria-modal="true" aria-labelledby="m-title">
        <div class="pk-head"><div><h3 id="m-title">${h(title)}</h3>${pl.game ? `<p class="dim small">Made with game version ${h(pl.game)}.</p>` : ''}</div><div class="seg icons" role="group" aria-label="Layout" id="pk-views">${views()}</div></div>
        <div class="action-card pk-bar"><div class="action-row">${items.length ? '<label class="check-row" style="flex:none" title="Tick all"><input type="checkbox" class="check" id="pk-all" aria-label="Tick all"></label>' : ''}<div class="action-file" id="pk-sum"></div></div></div>
        <div class="pk-scroll" id="pk-body">${body()}</div>
        <div class="modal-actions"><button class="btn ghost" data-m="">Cancel</button><span class="spacer"></span><button class="btn primary" data-m="go" id="pk-go"></button></div></div>`;
      m.hidden = false;
      const update = () => {
        const n = items.filter(x => x.sel).length, all = $('#pk-all'), go = $('#pk-go');
        m.querySelectorAll('[data-pk]').forEach(c => { const it = items[+c.dataset.pk], box = c.closest('.pk-dep, .pk-row, .pk-tile'); c.checked = it.sel; if (box) box.classList.toggle('on', it.sel); });
        m.querySelectorAll('[data-pkw]').forEach(e => { const it = items[+e.dataset.pkw], bad = unmet(it); e.classList.toggle('warn-t', bad); if (e.matches('.pk-dep')) e.title = bad ? `Unticked, but ${names(items.filter(x => x.sel && x.req.includes(it)))} needs it` : what(it); });
        $('#pk-sum').innerHTML = summary();
        if (all) { all.checked = n === items.length; all.indeterminate = n > 0 && n < items.length; }
        go.textContent = n ? `Get ${plural(n, 'mod')}` : fw.length ? 'Install the frameworks' : 'Get the mods';
        go.disabled = !n && !fw.length;
      };
      // ticking a mod ticks what it needs; unticking it unticks what no other ticked mod needs
      const pick = (it, on) => {
        it.sel = on;
        if (on) it.deps.forEach(d => { d.sel = true; });
        else it.deps.forEach(d => { if (!roots.some(r => r !== it && r.sel && r.deps.includes(d))) d.sel = false; });
      };
      const done = v => {
        m.hidden = true; m.innerHTML = ''; document.removeEventListener('keydown', kd, true); m.onclick = null; m.onchange = null;
        const s = items.filter(x => x.sel);
        res(v ? { files: s.filter(x => x.kind === 'new').map(x => +x.m.fileId), on: s.filter(x => x.kind === 'on').map(x => x.m.name), use: s.filter(x => x.kind === 'ver').map(x => x.m.name) } : null);
      };
      const kd = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(''); } };
      document.addEventListener('keydown', kd, true);
      m.onclick = e => {
        const v = e.target.closest('[data-pkv]');
        if (v) { prefs.packView = v.dataset.pkv; savePrefs(); $('#pk-views').innerHTML = views(); $('#pk-body').innerHTML = body(); update(); return; }
        const b = e.target.closest('button[data-m]');
        if (b) done(b.dataset.m); else if (e.target === m) done('');
      };
      m.onchange = e => {
        const c = e.target;
        if (c.id === 'pk-all') items.forEach(x => { x.sel = c.checked; });
        else if (c.dataset.pk) pick(items[+c.dataset.pk], c.checked);
        update();
      };
      update();
      $('#pk-go').focus();
    });
  }
  async function packMake() {
    const p = S.pane;
    if (!p || p.kind !== 'packs') return;
    try { const r = await api('/api/pack', { op: 'make', name: ($('#pack-name') || {}).value || '' }); p.code = r.code; p.long = r.long; p.count = r.count; renderPane(); }
    catch (e) { toast('Could not make a code', e.message, 'bad', 8000); }
  }
  async function packCopy(long) {
    const t = $('#pack-out'), p = S.pane;
    if (!t || !p) return;
    try { await navigator.clipboard.writeText(long ? p.long : p.code); toast(long ? 'Long code copied' : 'Code copied', 'Your friend pastes it in cpmods: Downloads, Modpacks.', 'ok', 5000); }
    catch (e) { t.value = long ? p.long : p.code; t.focus(); t.select(); toast('Press Ctrl+C to copy', 'The code is selected.', '', 5000); }
  }

  // groups of mod names in a "what changes" list (restore points, profiles, modpacks)
  const planGrp = (title, items, cls) => items.length ? `<div class="bk-grp"><b class="${cls || ''}">${title}</b><div class="mchips">${items.map(t => `<span class="mchip sm static">${h(t)}</span>`).join('')}</div></div>` : '';

  // ---------- backups: restore points, save copies, mod settings ----------
  const POINT_KIND ={ clean: ['ok', 'check', 'Known good'], auto: ['muted', 'history', 'Automatic'], manual: ['info', 'pin', 'Made by you'] };
  async function reloadBackups() {
    const p = S.pane;
    if (!p || p.kind !== 'backups') return;
    try { p.data = await api('/api/backups'); p.error = null; p.plans = {}; } catch (e) { p.error = e.message; }
    if (S.pane === p) renderPane();
  }
  function backupsPane(p) {
    return toolShell(p, 'Backups', 'Ways back when something goes wrong: restore points for your mod setup, copies of your saves, and your mod settings.', () => {
      const d = p.data, tab = p.tab || 'points';
      const tabs = [['points', 'Restore points', d.points.length], ['saves', 'Saves', d.saves.length], ['settings', 'Mod settings', d.settings.length]];
      return `<div class="seg bk-tabs" role="tablist" aria-label="Backups">${tabs.map(([v, l, n]) => `<button data-act="bk-tab" data-v="${v}" class="${tab === v ? 'on' : ''}" role="tab" aria-selected="${tab === v}">${l} <span class="n">${n}</span></button>`).join('')}</div>`
        + ({ points: bkPoints, saves: bkSaves, settings: bkSettings }[tab] || bkPoints)(p, d, S.st.settings);
    });
  }
  function bkPoints(p, d, s) {
    const bar = `<div class="bk-bar"><p class="dim small">${s.autoRestore !== false ? 'Made by cpmods before installs, removals and switches, and after a launch that closed normally.' : 'Automatic restore points are off in Settings.'}</p><button class="btn sm primary" data-act="bk-point">${ic('plus')}Make one now</button></div>`;
    if (!d.points.length) return bar + '<div class="card"><div class="empty"><h3>No restore points yet</h3>cpmods makes the first one before your next install or removal.</div></div>';
    return bar + `<div class="card"><div class="list">${d.points.map(x => {
      const k = POINT_KIND[x.kind] || POINT_KIND.auto, diff = x.added + x.gone + x.changed, open = p.open === x.id;
      const since = diff ? [x.added ? `${x.added} added` : '', x.gone ? `${x.gone} gone` : '', x.changed ? `${x.changed} changed` : ''].filter(Boolean).join(', ') + ' since then' : 'Same as now';
      return `<div class="li bk-row${open ? ' open' : ''}"><span class="st-ic ${k[0]}" title="${k[2]}">${ic(k[1])}</span><div class="li-main"><div class="li-title"><span class="t">${h(x.label || k[2])}</span></div><div class="li-sub"><span>${h(fmtWhen(x.at))}</span><span>${plural(x.mods, 'mod')} on</span><span class="${diff ? 'warn-t' : ''}">${h(since)}</span></div>${open ? planHtml(p, x) : ''}</div>
        <div class="li-acts"><button class="btn sm" data-act="bk-plan" data-id="${h(x.id)}" aria-expanded="${open}">${open ? 'Hide' : 'Go back...'}</button><button class="icon-btn" data-act="bk-del" data-what="point" data-id="${h(x.id)}" title="Delete this restore point" aria-label="Delete this restore point">${ic('x')}</button></div></div>`;
    }).join('')}</div></div>`;
  }
  function planHtml(p, x) {
    const pl = p.plans && p.plans[x.id];
    if (!pl) return '<div class="bk-plan"><span class="spin"></span> Working out what would change</div>';
    if (pl.error) return `<div class="bk-plan err">${h(pl.error)}</div>`;
    const grp = planGrp;
    const n = arr(pl.off).length + arr(pl.on).length + arr(pl.install).length + arr(pl.version).length;
    return `<div class="bk-plan">${!n && !arr(pl.missing).length ? '<p class="dim small" style="margin:0">Nothing to change: your mods are already like this.</p>'
      : grp('Turned off', arr(pl.off)) + grp('Turned back on', arr(pl.on)) + grp('Installed again', arr(pl.install)) + grp('Back to an older version', arr(pl.version).map(v => `${v.name} ${v.from} → ${v.to}`)) + grp('Cannot come back', arr(pl.missing).map(m => `${m.name}: ${m.why}`), 'bad-t')}
      ${n ? `<div class="toolbar" style="margin-top:10px"><button class="btn sm primary" data-act="bk-restore" data-id="${h(x.id)}">${ic('undo')}Go back to this point</button><span class="dim small">${plural(pl.same, 'mod')} stay as they are.</span></div>` : ''}</div>`;
  }
  function bkSaves(p, d, s) {
    const bar = `<div class="bk-bar"><p class="dim small">${s.saveBackup !== false ? `Copied before a launch when your mods changed; the newest ${s.saveKeep || 5} copies are kept.` : 'Automatic copies are off in Settings.'} Copies only: your saves are never moved.</p><button class="btn sm primary" data-act="bk-saves-now">${ic('save')}Copy saves now</button></div>`;
    if (!d.saves.length) return bar + `<div class="card"><div class="empty"><h3>No save copies yet</h3>The first copy is made before your next launch with changed mods.<br><span class="mono-path">${h(d.savesDir)}</span></div></div>`;
    return bar + `<div class="card"><div class="list">${d.saves.map(x => `<div class="li bk-row"><span class="st-ic muted">${ic('save')}</span><div class="li-main"><div class="li-title"><span class="t">${h(fmtWhen(x.at))}</span></div><div class="li-sub"><span>${h(x.reason || '')}</span><span>${plural(arr(x.saves).length, 'save')}</span><span>${fmtSize(x.size)}</span></div></div>
      <div class="li-acts"><button class="btn sm" data-act="bk-saves-restore" data-id="${h(x.id)}">Restore...</button><button class="icon-btn" data-act="bk-open" data-id="${h(x.id)}" title="Open this copy's folder" aria-label="Open this copy's folder">${ic('folder')}</button><button class="icon-btn" data-act="bk-del" data-what="saves" data-id="${h(x.id)}" title="Delete this copy" aria-label="Delete this copy">${ic('x')}</button></div></div>`).join('')}</div></div>`;
  }
  function bkSettings(p, d) {
    const bar = `<div class="bk-bar"><p class="dim small">What mods write for themselves (CET mods, Mod Settings, plugin options, CET hotkeys) and config files you edited. Backed up with every automatic restore point.</p><span class="btn-pair"><button class="btn sm primary" data-act="bk-set-now">${ic('plus')}Back up now</button><button class="btn sm" data-act="bk-set-import" title="A mod-settings.zip from a friend's share package">Import file</button></span><input type="file" id="bk-file" accept=".zip,application/zip" hidden></div>`;
    if (!d.settings.length) return bar + '<div class="card"><div class="empty"><h3>No settings backups yet</h3>The first one is made with your next automatic restore point.</div></div>';
    const KINDS = { auto: 'Automatic', manual: 'Made by you', imported: 'Imported' };
    return bar + `<div class="card"><div class="list">${d.settings.map(x => `<div class="li bk-row"><span class="st-ic muted">${ic('gear')}</span><div class="li-main"><div class="li-title"><span class="t">${h(fmtWhen(x.at))}</span><span class="pill">${h(KINDS[x.kind] || x.kind)}</span></div><div class="li-sub"><span>${h(x.reason || '')}</span><span>${plural(x.count, 'file')}</span><span>${fmtSize(x.size)}</span></div></div>
      <div class="li-acts"><button class="btn sm" data-act="bk-set-restore" data-id="${h(x.id)}">Restore...</button><button class="icon-btn" data-act="bk-del" data-what="settings" data-id="${h(x.id)}" title="Delete this backup" aria-label="Delete this backup">${ic('x')}</button></div></div>`).join('')}</div></div>`;
  }
  async function bkPlan(id) {
    const p = S.pane;
    if (!p || p.kind !== 'backups') return;
    p.open = p.open === id ? null : id; p.plans = p.plans || {};
    renderPane();
    if (!p.open || p.plans[id]) return;
    try { p.plans[id] = await api('/api/restoreplan?id=' + encodeURIComponent(id)); } catch (e) { p.plans[id] = { error: e.message }; }
    if (S.pane === p) renderPane();
  }
  async function bkRestorePoint(id) {
    const p = S.pane, pl = p && p.plans && p.plans[id];
    if (!pl || pl.error) return;
    if (S.st.game.running) { toast('Close the game first', 'Mods cannot change while it runs.', 'warn', 5000); return; }
    const c = [[arr(pl.off).length, 'turned off'], [arr(pl.on).length, 'turned back on'], [arr(pl.install).length, 'installed again'], [arr(pl.version).length, 'back to an older version']].filter(x => x[0]).map(x => `${plural(x[0], 'mod')} ${x[1]}`);
    if (!await ask({ title: 'Go back to this restore point?', body: `${h(c.join(', '))}.${arr(pl.missing).length ? `<br>${plural(arr(pl.missing).length, 'mod')} cannot come back.` : ''}<br><br>Mods that get turned off keep their downloads, and a restore point of your current setup is made first, so you can return to it.`, ok: 'Go back' })) return;
    try { await api('/api/backups', { op: 'point-restore', id }); toast('Going back', 'Progress shows in the bar at the bottom.', '', 4000); p.plans = {}; p.open = null; await refreshState(); }
    catch (e) { toast('Could not go back', e.message, 'bad', 10000); }
  }
  async function bkOp(body, okMsg) {
    try { const r = await api('/api/backups', body); if (okMsg) toast(okMsg, '', 'ok', 3000); await reloadBackups(); return r || true; }
    catch (e) { toast('That did not work', e.message, 'bad', 10000); return null; }
  }
  async function bkDelete(what, id) {
    const label = { point: 'restore point', saves: 'copy of your saves', settings: 'settings backup' }[what];
    if (!label || !await ask({ title: `Delete this ${label}?`, body: what === 'saves' ? 'Only cpmods\' copy is deleted. Your saves in the game folder stay.' : 'Only this backup is deleted; your mods stay as they are.', ok: 'Delete', danger: true })) return;
    bkOp({ op: what + '-delete', id });
  }
  async function bkRestoreSaves(id) {
    const p = S.pane, x = p && p.data && p.data.saves.find(b => b.id === id);
    if (!x) return;
    if (S.st.game.running) { toast('Close the game first', 'Saves cannot be replaced while it runs.', 'warn', 5000); return; }
    const body = `<p style="margin-top:0">Tick the saves to put back. Your current versions of those saves are copied aside first, so this can be undone.</p><div class="pick-list">${arr(x.saves).map(sv => `<label class="pick"><input type="checkbox" class="check" data-pick="${h(sv.name)}" checked><span>${h(sv.name)}</span><span class="dim small">saved ${h(fmtWhen(sv.time))}</span></label>`).join('')}</div>`;
    const r = await choose({ title: `Restore saves copied ${fmtWhen(x.at)}?`, body, options: [{ v: 'go', label: 'Restore ticked saves', kind: 'primary' }] });
    if (!r || !r.picked.length) return;
    try { await api('/api/backups', { op: 'saves-restore', id, names: r.picked }); toast('Restoring saves', 'The current versions are copied aside first.', '', 4000); }
    catch (e) { toast('Could not restore', e.message, 'bad', 10000); }
  }
  async function bkRestoreSettings(id) {
    let pv;
    try { pv = await api('/api/settingsplan?id=' + encodeURIComponent(id)); } catch (e) { toast('Could not read the backup', e.message, 'bad', 8000); return; }
    const w = arr(pv.write), sk = arr(pv.skip);
    const body = `<p style="margin-top:0">${plural(w.length, 'file')} would be put back${sk.length ? `, ${sk.length} skipped` : ''}. Your current settings are backed up first.</p>${sk.length ? `<details class="old"><summary>Skipped (${sk.length})</summary><ul class="ask-list">${sk.slice(0, 12).map(x => `<li><span class="mono-path">${h(x.path)}</span>: ${h(x.why)}</li>`).join('')}</ul></details>` : ''}`;
    if (!w.length) { await ask({ title: 'Nothing to restore', body, ok: 'OK', cancel: 'Close' }); return; }
    if (S.st.game.running) { toast('Close the game first', 'Mods read their settings while it runs.', 'warn', 5000); return; }
    if (!await ask({ title: 'Restore mod settings?', body, ok: 'Restore' })) return;
    const r = await bkOp({ op: 'settings-restore', id });
    if (r) toast('Mod settings restored', `${plural(arr(r.write).length, 'file')} put back.`, 'ok', 5000);
  }
  async function bkImport(file) {
    if (!file) return;
    if (file.size > 50 * 1048576) { toast('That file is too big for a settings backup', '', 'bad'); return; }
    const buf = new Uint8Array(await file.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 32768));
    const r = await bkOp({ op: 'settings-import', data: btoa(bin) });
    if (r) toast('Settings file imported', `${plural(r.count, 'file')}.${r.code ? ` ${plural(r.code, 'mod code file')} (.lua, .reds) left out: those are not settings.` : ''} Use Restore on it to apply them.`, 'ok', 9000);
  }

  // ---------- key bindings ----------
  const KEY_NAME = { LShift: 'Left Shift', RShift: 'Right Shift', LControl: 'Left Ctrl', RControl: 'Right Ctrl', LAlt: 'Left Alt', RAlt: 'Right Alt', LeftMouse: 'Left mouse', RightMouse: 'Right mouse', MiddleMouse: 'Middle mouse', MouseX1: 'Mouse 4', MouseX2: 'Mouse 5', MouseWheelUp: 'Wheel up', MouseWheelDown: 'Wheel down', Escape: 'Esc', Semicolon: '; ($ on AZERTY)', Tilde: '`', Comma: ',', Period: '.', Slash: '/', Minus: '-', Equals: '=', LeftBracket: '[', RightBracket: ']', Backslash: '\\', SingleQuote: '\'', PageUp: 'Page up', PageDown: 'Page down', CapsLock: 'Caps Lock' };
  const keyName = k => { const n = String(k).replace(/^IK_/, ''); return KEY_NAME[n] || n.replace(/^NumPad(\d)$/, 'Num $1'); };
  const actName = a => { const s = String(a || '').replace(/(_Button|_Axis)$/, '').replace(/_+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim(); return s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : ''; };
  const GAME_CTX = { Locomotion: 'on foot', General: 'general', Braindance: 'braindance', UI: 'menus', Vehicle: 'vehicles' };
  const KEY_SRC = { input: 'the mod\'s key file in r6\\input', modsettings: 'the Mod Settings menu in game', cet: 'the CET overlay, Bindings', game: 'the game\'s Settings, Controls' };
  function keysPane(p) {
    return toolShell(p, 'Key bindings', 'Keys your mods use, next to the game controls as you set them. Two mods on one key can both react; that is only fine when they work in different situations, like on foot and in a car.', () => {
      const d = p.data, c = d.counts;
      if (!p.filter) p.filter = c.clash ? 'clash' : 'mod';
      const head = c.clash ? callout('warn', `<b>${plural(c.clash, 'key')} used by two or more mods.</b> If one key does two things at once, change one of them where its tooltip says.`) : callout('ok', '<b>No two mods share a key.</b>');
      const seg = `<div class="toolbar" style="margin:12px 0"><div class="seg" role="group" aria-label="Show">${[['clash', 'Used by 2 mods', c.clash], ['mod', 'All mod keys', c.mod], ['all', 'Everything', d.keys.length]].map(([v, l, n]) => `<button data-act="keys-filter" data-v="${v}" class="${p.filter === v ? 'on' : ''}">${l} <span class="n">${n}</span></button>`).join('')}</div><div class="searchbar sm" style="flex:1;min-width:160px">${ic('search')}<input type="search" id="keys-q" placeholder="Key, mod or action" value="${h(p.q || '')}" aria-label="Filter keys"></div></div>`;
      const foot = `<p class="dim small" style="margin-top:12px">Where to change a key: game keys in the game's Settings, Controls. Mod Settings keys in its menu in game. CET hotkeys in the CET overlay, Bindings. Keys from key files only in that mod's file in r6\\input.${d.userSettings ? '' : ' The game\'s settings file was not found, so game keys are missing.'}</p>`;
      return head + seg + `<div id="keyrows">${keyRowsHtml(p)}</div>` + foot;
    });
  }
  function keyRowsHtml(p) {
    const d = p.data, q = String(p.q || '').trim().toLowerCase(), order = { clash: 0, shared: 1, mod: 2, game: 3 };
    let keys = d.keys.filter(k => p.filter === 'clash' ? k.state === 'clash' : p.filter === 'mod' ? k.state !== 'game' : true);
    if (q) keys = keys.filter(k => keyName(k.key).toLowerCase().includes(q) || arr(k.uses).some(u => `${u.who} ${actName(u.action)}`.toLowerCase().includes(q)));
    keys.sort((a, b) => order[a.state] - order[b.state] || keyName(a.key).localeCompare(keyName(b.key)));
    if (!keys.length) return '<div class="card"><div class="empty" style="padding:24px 16px">Nothing matches.</div></div>';
    return `<div class="card"><div class="list">${keys.map(k => {
      const mods = {}, game = [];
      arr(k.uses).forEach(u => {
        if (u.src === 'game') { game.push(u); return; }
        const m = mods[u.who] = mods[u.who] || { acts: new Set(), src: new Set() };
        m.acts.add(actName(u.action) + (u.ctx ? ` (${u.ctx})` : '')); m.src.add(KEY_SRC[u.src]);
      });
      const chips = Object.entries(mods).map(([who, m]) => `<span class="kuse" title="Change it in ${h([...m.src].join(' or '))}"><b>${h(who)}</b> ${h([...m.acts].slice(0, 2).join(', '))}${m.acts.size > 2 ? ` +${m.acts.size - 2}` : ''}</span>`).join('')
        + (game.length ? `<span class="kuse game" title="Change it in ${h(KEY_SRC.game)}"><b>Game</b> ${h(game.slice(0, 3).map(u => actName(u.action)).join(', '))}${game.length > 3 ? ` +${game.length - 3}` : ''}<em>${h([...new Set(game.map(u => GAME_CTX[u.ctx] || u.ctx))].join(', '))}</em></span>` : '');
      const pill = k.state === 'clash' ? `<span class="pill warn">${plural(arr(k.mods).length, 'mod')}</span>` : k.state === 'shared' ? '<span class="pill muted" title="A mod uses a key the game also uses, usually in another situation">Game key too</span>' : '';
      return `<div class="li key-row"><kbd class="keycap">${h(keyName(k.key))}</kbd><div class="li-main key-uses">${chips}</div>${pill}</div>`;
    }).join('')}</div></div>`;
  }

  // ---------- load order: let the losing archive win by renaming it ----------
  async function loWin(t) {
    try {
      const r = await api('/api/loadorder', { op: 'win', archive: t.dataset.archive, over: t.dataset.over });
      toast(`${t.dataset.mod} wins, as you chose`, r.name === t.dataset.archive ? 'It already loads first; cpmods remembers your choice.' : `Its archive is now ${r.name}. cpmods keeps that name after updates.`, 'ok', 9000, { label: 'Undo', act: 'lo-undo', data: { archive: r.name } });
      ensureCompat(true);
    } catch (e) { toast('Could not change the load order', e.message, 'bad', 10000); }
  }
  async function loUndo(archive) {
    try {
      await api('/api/loadorder', { op: 'undo', archive });
      toast('Choice undone', '', 'ok', 4000);
      ensureCompat(true);
    } catch (e) { toast('Could not undo', e.message, 'bad', 10000); }
  }

  // ---------- one launch without mods ----------
  async function vanillaStart() {
    const g = S.st && S.st.game;
    if (!g || g.running) { toast('The game is running', 'Close it first.', 'warn', 4000); return; }
    if (!await ask({ title: 'Play without mods, once?', body: 'cpmods sets your mods aside (moved to a folder inside the game folder, nothing is deleted), starts the game, and puts every mod back as soon as the game closes, along with your game settings (the game resets them when it starts without mods). Settings you change while playing without mods are not kept.<br><br>Use it to check whether a problem comes from a mod. Saving while playing without mods can drop items that mods added, so avoid saving over your main saves.', ok: 'Play without mods' })) return;
    try { await api('/api/vanilla', { op: 'start' }); toast('Setting your mods aside', 'The game starts in a moment.', '', 5000); await refreshState(); }
    catch (e) { toast('Could not start', e.message, 'bad', 10000); }
  }
  async function vanillaBack() {
    try { await api('/api/vanilla', { op: 'restore' }); toast('Bringing your mods back', '', '', 3000); await refreshState(); }
    catch (e) { toast('Could not bring them back', e.message, 'bad', 10000); }
  }

  const A = {
    'go': t => go(t.dataset.page),
    'go-lib': () => go('library'),
    'play': () => sys('play'),
    'open-mod': t => openMod(t.dataset.id),
    'open-col': t => openCollection(t.dataset.slug),
    'open-author': t => openAuthor(t.dataset.id),
    'pane-jump': t => { const e = $('#sect-' + t.dataset.to); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    'compat-for': t => { S.lib.compatQ = t.dataset.name; S.lib.compatRisk = 'all'; go('compat'); },
    'author-follow': t => toggleFollow(+t.dataset.id),
    'author-show': t => { if (S.pane && S.pane.kind === 'author') { S.pane.show = t.dataset.v; renderPane(); } },
    'author-group': t => { prefs.authorGroup = t.dataset.v; savePrefs(); if (S.pane && S.pane.kind === 'author') renderPane(); },
    'pane-close': () => closePane(),
    'pane-back': () => history.back(),
    'pane-min': () => setPaneMin(true),
    'pane-expand': () => setPaneMin(false),
    'hist-back': () => history.back(),
    'hist-fwd': () => history.forward(),
    'toggle-files': () => { const p = S.pane; if (p && p.kind === 'mod' && p.data) { p.filesOpen = !(p.filesOpen != null ? p.filesOpen : modAction(p.data.mod, p.data.files).kind === 'choose'); renderPane(); } },
    'desc-more': () => {
      const p = S.pane;
      if (!p) return;
      p.descOpen = !p.descOpen; renderPane();
      if (!p.descOpen) { const s = $('#pane .bb'); if (s && s.getBoundingClientRect().top < 0) s.closest('.sect').scrollIntoView({ block: 'start' }); }
    },
    'gal-step': t => galStep(+t.dataset.v),
    'gal-pick': t => { const p = S.pane; if (p && p.gal) { p.gal.i = +t.dataset.v; galRefresh(); } },
    'gal-zoom': () => { const p = S.pane; if (p && p.gal) { const items = galItems(p); openLightbox(items, items.indexOf(p.gal.list[galCur(p)]), paneTitle(p)); } },
    'bb-copy': async t => {
      const pre = t.closest('.bb-code').querySelector('pre');
      try { await navigator.clipboard.writeText(pre.textContent); toast('Copied', '', 'ok', 2000); } catch (e) { toast('Could not copy', e.message, 'bad'); }
    },
    'bb-img': t => {
      const p = S.pane, u = t.dataset.u, items = p && p.gal ? galItems(p) : [];
      const i = items.findIndex(x => x.u === u);
      if (i >= 0) openLightbox(items, i, paneTitle(p)); else openLightbox([{ u, kind: 'img' }], 0, p ? paneTitle(p) : '');
    },
    'reqs-all': () => { const p = S.pane; if (p) { p.allReqs = !p.allReqs; renderPane(); } },
    'pick-preset': t => { const k = t.dataset.k; S[k] = cwOf(t.dataset.v, k); PICKERS[k].set(t.dataset.v, true); },
    'lb-close': () => closeLightbox(),
    'lb-step': t => lbStep(+t.dataset.v),
    'lb-noop': () => { },
    'toggle-old': () => { if (S.pane) { S.pane.showOld = !S.pane.showOld; renderPane(); } },
    'col-filter': t => { if (S.pane) { S.pane.filter = t.dataset.v; S.pane.showAll = false; renderPane(); } },
    'col-all': () => { if (S.pane) { S.pane.showAll = true; renderPane(); } },
    'col-queue': t => colQueue(t.dataset.scope),
    'get': t => getFile(t.dataset.mod, t.dataset.file, t.dataset.name),
    'queue-add': t => queueAdd([{ modId: +t.dataset.mod, fileId: +t.dataset.file, name: t.dataset.name, why: 'Added by you' }], false),
    'inspect': t => inspect(t.dataset.mod, t.dataset.file),
    'b-more': () => { S.b.err = null; loadBrowse(false); },
    'b-view': t => { S.b.view = t.dataset.v; savePrefs(); pageDiscover($('#page')); },
    'b-compat': t => { S.b.compat = t.dataset.v; savePrefs(); document.querySelectorAll('[data-act="b-compat"]').forEach(b => b.classList.toggle('on', b.dataset.v === S.b.compat)); loadBrowse(true); },
    'lib-filter': t => { S.lib.filter = t.dataset.v; renderLibBody(); },
    'lib-updates': () => checkUpdates(),
    'upd-batch': () => updateSelected(),
    'compat-run': () => ensureCompat(true),
    'compat-group': t => { prefs.compatGroup = t.dataset.v; savePrefs(); if (S.page === 'compat') renderPage(); },
    'compat-risk': t => { S.lib.compatRisk = t.dataset.v; if (S.page === 'compat') renderPage(); },
    'compat-fine-low': () => compatFineLow(),
    'prefer': t => preferCopy(t),
    'issue-more': t => { const id = t.dataset.id, m = S.compatMore || (S.compatMore = {}); m[id] = !m[id]; const b = $('#cp-body'); if (b && S.lib.compat) b.innerHTML = compatBody(S.lib.compat); },
    'lib-more': t => openMenu(t, [{ label: 'Key bindings', act: 'tool', data: { tool: 'keys' }, icon: 'key' }, { label: 'Find existing mods', act: 'tool', data: { tool: 'discover' }, icon: 'scan' }, { label: 'Check game logs', act: 'tool', data: { tool: 'gamelog' }, icon: 'info' }, { label: 'Update frameworks', act: 'fw-sync', icon: 'refresh' }, { label: 'Modpacks: share or get mods', act: 'tool', data: { tool: 'packs' }, icon: 'collections' }, '-', { label: 'Open game folder', act: 'sys', data: { op: 'folder' }, icon: 'folder' }]),
    'map-loc': t => { const o = S.lib.mapOpen, k = t.dataset.k; if (o.has(k)) o.delete(k); else o.add(k); renderLibList(); },
    'map-all': () => { const o = S.lib.mapOpen, ks = [...document.querySelectorAll('[data-act="map-loc"]')].map(b => b.dataset.k), all = ks.every(k => o.has(k)); ks.forEach(k => { if (all) o.delete(k); else o.add(k); }); renderLibList(); },
    'local-files': t => { const p = S.pane; if (!p) return; const fs = p.filesShown = p.filesShown || {}, n = t.dataset.name, cur = n in fs ? fs[n] : p.kind === 'files'; fs[n] = !cur; renderPane(); },
    'kill': () => killGame(),
    'key-save': () => saveKey(),
    'rep-tab': t => { S.rep.tab = t.dataset.v; renderReportsBody(); },
    'toggle-flowhelp': () => { prefs.flowHelp = !prefs.flowHelp; savePrefs(); renderReportsBody(); },
    'rep-hidden': () => { S.rep.showHidden = !S.rep.showHidden; renderReportsBody(); },
    'issue-hide': t => setIssueHidden(t.dataset.key, t.dataset.on === '1'),
    'issue-off': async t => {
      const n = t.dataset.name, compat = t.dataset.from === 'compat';
      if (!await ask({ title: `Turn off ${n}?`, body: `Its files are set aside, not deleted, and the game starts without it. Turn it back on in the Library at any time.${compat ? '' : '<br><br>This report changes after your next launch.'}`, ok: 'Turn off' })) return;
      action({ op: 'disable', name: n }, `Turning off ${n}`);
    },
    'open-log': t => sysQuiet({ op: 'openFile', path: t.dataset.path }, 'Could not open the log'),
    'game-at': t => openGameAt(t.dataset.k),
    'disk-clean': () => diskClean(),
    'dl-clean': async () => { if (!S.disk || S.disk.error) await loadDisk(); diskClean(); },
    'prof-save': () => profSave(($('#prof-name') || {}).value),
    'prof-update': t => profSave(t.dataset.name, true),
    'prof-apply': t => profApply(t.dataset.name),
    'prof-del': t => profDelete(t.dataset.name),
    'pack-check': () => { const c = (($('#pack-code') || {}).value || '').trim(); if (c) packFlow({ code: c }); else toast('Paste a code first', 'It starts with CPMODS.', 'warn', 4000); },
    'pack-make': () => packMake(),
    'pack-copy': t => packCopy(!!t.dataset.long),
    'disk-refresh': () => { S.disk = null; const el = $('#disk-now'); if (el) el.innerHTML = diskHtml(); loadDisk(); },
    'row-menu': t => {
      const m = findItem(t.dataset.name);
      if (!m) return;
      const nx = String(m.source || '').match(/nexus:(\d+)/), items = [];
      items.push({ label: 'Details and files', act: 'lib-open', data: { name: m.name }, icon: 'info' });
      if (m.modId) items.push({ label: 'Files only', act: 'show-files', data: { name: m.name }, icon: 'map' });
      if (nx) items.push({ label: 'Open on Nexus', act: 'open-url', data: { url: `${NEXUS}/mods/${nx[1]}` }, icon: 'ext' });
      if (m.archive) items.push({ label: 'Open the folder of its download', act: 'reveal-dl', data: { file: m.archive }, icon: 'folder' });
      if (m.fw) items.push({ label: 'Reinstall or update frameworks', act: 'fw-sync', icon: 'refresh' });
      const sk = skippedOf(m), nu = upOf(m) ? upOf(m).version : fwOf(m) ? fwOf(m).latest : '';
      if (sk) items.push({ label: 'Allow this update', sub: `${sk} shows as an update again`, act: 'hold-off', data: { name: m.name }, icon: 'refresh' });
      else if (nu) items.push({ label: 'Keep this version', sub: `Skip ${nu}; a newer one still shows`, act: 'hold-on', data: { name: m.name }, icon: 'pin' });
      if (m.on) items.push({ label: 'Edit settings files', act: 'cfg-open', data: { name: m.name }, icon: 'code' });
      if (!m.fw) { items.push('-'); items.push({ label: m.on ? 'Remove...' : 'Forget...', act: 'mod-remove', data: { name: m.name }, danger: true }); }
      openMenu(t, items);
    },
    'lib-open': t => { const m = findItem(t.dataset.name); if (!m) { toast('Not in your library', t.dataset.name, 'warn', 3000); return; } if (m.modId) openMod(m.modId); else openFiles(m.name); },
    'lib-view': t => { S.lib.view = t.dataset.v; savePrefs(); renderLibBody(); },
    'hold-on': t => holdVersion(t.dataset.name, true, t.dataset.file ? { f: +t.dataset.file, v: t.dataset.ver } : null),
    'hold-off': t => holdVersion(t.dataset.name, false),
    'cfg-open': t => openCfg(t.dataset.name),
    'open-url': t => sysQuiet({ op: 'open', url: t.dataset.url }, 'Could not open the link'),
    'side-toggle': () => toggleSide(),
    'play-menu': t => openMenu(t, playMenuItems()),
    'play-mode': t => sys('play', { mode: t.dataset.mode }),
    'open-loc': t => sysQuiet({ op: 'openLoc', loc: t.dataset.loc }),
    'reveal': t => sysQuiet({ op: 'reveal', path: t.dataset.path }),
    'reveal-dl': t => sysQuiet({ op: 'reveal', file: t.dataset.file }),
    'reveal-crash': t => sysQuiet({ op: 'reveal', crash: t.dataset.id }),
    'steam': t => steamOp(t.dataset.what),
    'launch-refresh': () => loadLaunch(true),
    'open-crash': t => openCrash(t.dataset.id),
    'rep-mods': t => { S.rep.mods = t.dataset.v; renderReportsBody(); },
    'rep-mgroup': t => { S.rep.modsGroup = t.dataset.v; renderReportsBody(); },
    'crash-kind': t => { S.rep.crashKind = t.dataset.v; renderReportsBody(); },
    'crash-group': t => { S.rep.crashGroup = t.dataset.v; renderReportsBody(); },
    'copy-crash': async t => {
      const c = ((S.launch.data && S.launch.data.crashes) || []).find(x => x.id === t.dataset.id);
      if (!c) return;
      try { await navigator.clipboard.writeText(crashSummary(c)); toast('Summary copied', 'Paste it in a forum post or on Discord.', 'ok', 4000); }
      catch (e) { toast('Could not copy', e.message, 'bad'); }
    },
    'crash-bundle': async t => {
      const c = ((S.launch.data && S.launch.data.crashes) || []).find(x => x.id === t.dataset.id);
      if (!c) return;
      t.disabled = true;
      try {
        await ensureCompat(false);
        const k = crashKind(c), steps = c.acr && c.acr.steps && c.acr.steps.length ? c.acr.steps : k[3], co = S.lib.compat;
        const intro = [crashSummary(c), '', `What this kind of crash means: ${k[2]}`, '', 'What cpmods suggests trying:', ...steps.map((s, i) => `${i + 1}. ${s}`)].join('\n');
        const compat = co && !co.error ? (co.issues || []).filter(i => !i.ignored && (i.risk === 'high' || i.risk === 'medium')).map(i => `[${i.risk}] ${i.title}${arr(i.why)[0] ? ': ' + arr(i.why)[0] : ''}`) : [];
        await api('/api/support', { crash: c.id, intro, compat, kinds: Object.fromEntries(Object.entries(CRASH_KIND).map(([kk, v]) => [kk, v[0]])) });
        toast('Crash report ready', 'Give crash-report.md to an AI chat or attach it to a forum post; crash-logs.zip has the full logs.', 'ok', 9000);
      } catch (e) { toast('Could not make the report', e.message, 'bad', 8000); }
      finally { t.disabled = false; }
    },
    'blame-bisect': t => {
      const cands = new Set(bisectCandidates().map(m => m.name)), sel = {};
      JSON.parse(t.dataset.names || '[]').filter(n => cands.has(n)).forEach(n => { sel[n] = true; });
      openPane({ kind: 'bisect', sel: Object.keys(sel).length ? sel : null, scope: '' });
    },
    'get-reqs': t => getWithReqs(t),
    'bisect-open': () => openBisect(),
    'bisect-scope': t => {
      const p = S.pane;
      if (!p || p.kind !== 'bisect') return;
      const v = t.dataset.v, cands = bisectCandidates(), good = lastGoodStart();
      p.scope = v; p.sel = {};
      if (v === 'all') cands.forEach(m => { p.sel[m.name] = true; });
      else if (v === 'changed' && good) cands.filter(m => { const x = toDate(m.installed); return x && x > good; }).forEach(m => { p.sel[m.name] = true; });
      renderPane();
    },
    'bisect-start': () => bisectStart(),
    'bisect-result': t => bisectResult(t.dataset.ok === '1'),
    'bisect-stop': t => bisectStop(t.dataset.keep === '1'),
    'compat-ignore': t => compatIgnore(t.dataset.key, t.dataset.on === '1'),
    'preview': t => openPreview(t.dataset.file),
    'dl-menu': t => {
      const f = t.dataset.file, st = t.dataset.status, mod = +t.dataset.mod, items = [];
      items.push({ label: 'What is inside, and where it goes', act: 'preview', data: { file: f }, icon: 'eye' });
      if (mod) items.push({ label: 'Mod page', act: 'open-mod', data: { id: mod }, icon: 'info' });
      items.push({ label: 'Open its folder', act: 'reveal-dl', data: { file: f }, icon: 'folder' });
      if (st === 'unused') items.push({ label: 'Install', act: 'dl-install', data: { archive: f }, icon: 'dl' });
      items.push('-', { label: 'Delete archive...', act: 'dl-delete', data: { file: f, status: st }, danger: true });
      openMenu(t, items);
    },
    'dl-jobs': t => { S.dl.jobs = t.dataset.v; savePrefs(); renderDlBody(); },
    'toggle-explain': () => {
      prefs.explain = prefs.explain !== true; savePrefs();
      if (S.pane) renderPane();
      if (S.page === 'library' && S.lib.view === 'map') renderLibList();
    },
    'show-files': t => openFiles(t.dataset.name),
    'tool': t => openTool(t.dataset.tool),
    'fw-sync': () => action({ op: 'sync' }, 'Installing frameworks and waiting mods'),
    'mod-remove': t => removeMod(t.dataset.name),
    'mod-enable': t => action({ op: 'enable', name: t.dataset.name }, `Enabling ${t.dataset.name}`),
    'disc-adopt': () => adoptSelected(),
    'disc-all': t => { const p = S.pane; if (p && p.data) { p.data.mods.forEach(m => { p.sel[m.id] = t.dataset.v === '1'; }); renderPane(); } },
    'disc-files': t => { const p = S.pane; if (p) { p.open[t.dataset.id] = !p.open[t.dataset.id]; renderPane(); } },
    'queue-next': () => queueOp({ op: 'next' }),
    'queue-clear': () => queueOp({ op: 'clear' }),
    'queue-skip': t => queueOp({ op: 'skip', fileId: +t.dataset.file }),
    'queue-remove': t => queueOp({ op: 'remove', fileId: +t.dataset.file }),
    'jobs-clear': () => action({ op: 'clearJobs' }),
    'job-cancel': (t) => action({ op: 'cancelJob', id: t.dataset.id }),
    'dl-arch': t => { S.dl.arch = t.dataset.v; savePrefs(); renderDlBody(); },
    'dl-done': () => { S.dl.showDone = !S.dl.showDone; renderDlBody(); },
    'variant': t => loadVariant(t.dataset.archive, t.dataset.name),
    'variant-cancel': () => { S.dl.variant = null; renderDlBody(); },
    'variant-install': () => { const v = S.dl.variant; if (!v || !v.sub) { toast('Pick a folder first', '', 'warn', 3000); return; } action({ op: 'install', archive: v.archive, name: (v.name || '').trim(), sub: v.sub }, 'Installing'); S.dl.variant = null; },
    'dl-install': t => action({ op: 'install', archive: t.dataset.archive }, 'Installing'),
    'dl-delete': async t => {
      const used = t.dataset.status === 'installed' || t.dataset.status === 'disabled';
      if (await ask({ title: 'Delete this archive?', body: `<b>${h(t.dataset.file)}</b>${used ? '<br><br>The mod stays installed, but you would have to download it again to turn it off and on or reinstall it.' : ''}`, ok: 'Delete', danger: true })) action({ op: 'deleteDownload', file: t.dataset.file });
    },
    'dismiss': t => action({ op: 'dismiss', name: t.dataset.name }),
    'modlist-export': () => exportModList(),
    'modlist-import': () => { const f = $('#ml-file'); if (f) { f.value = ''; f.click(); } },
    'package': t => makePackage(t.dataset.apponly === '1'),
    'patch-save': async () => {
      const g = S.st.game;
      await saveSettings({ patchLabel: $('#s-label').value, patchDate: $('#s-date').value, patchSource: 'manual', patchFor: g.version ? patchName(g.version) : S.st.settings.patchFor }, true);
      S.patchEdit = false; S.lib.compatStale = true; ensureCompat(true); renderPatchCard();
    },
    'patch-detect': async () => {
      try {
        const r = await api('/api/patch', { op: 'detect', force: true });
        toast(`Patch ${r.patchLabel}`, `Released ${fmtDate(r.patchDate)}${r.patchSource === 'steam' ? ', from Steam\'s announcement' : r.patchSource === 'local' ? ', the day Steam installed it' : ''}.`, 'ok', 6000);
        S.patchEdit = false; S.lib.compatStale = true; S.b.loaded = false; S.b.items = []; S.b.seq++;
        await refreshState(); ensureCompat(true); renderPatchCard();
      } catch (e) { toast('Could not find the patch', e.message, 'bad', 8000); }
    },
    'patch-edit': t => { S.patchEdit = t.dataset.v === '1'; renderPatchCard(); if (S.patchEdit) { const i = $('#s-label'); if (i) i.focus(); } },
    'patch-all': () => { S.patchAll = true; renderPatchCard(); },
    'patch-off': () => patchOff(),
    'patch-on': () => patchOn(),
    'patch-done': () => saveSettings({ patchPrev: '', patchAt: '' }),
    'overlays-check': () => loadOverlays(),
    'hook-switch': t => hookSwitch(t),
    'launch-mode': t => saveSettings({ launchMode: t.dataset.v }, false),
    'lo-save': () => launchSave(),
    'lo-reset': () => { if (S.pane && S.pane.kind === 'launchopts') { S.pane.draft = null; renderPane(); } },
    'gf-repair': () => api('/api/gamefiles', { op: 'repair' }).then(() => toast('Putting your mods\' copies back', 'Progress shows in the bar at the bottom.', '', 3000)).catch(e => toast('Could not start', e.message, 'bad', 8000)),
    'gf-settings': t => api('/api/gamefiles', { op: 'settings', id: t.dataset.id }).then(r => {
      const n = arr(r.write).length;
      toast(n ? 'Game settings restored' : 'Nothing restored', n ? 'They apply the next time the game starts. The settings from before are in Backups.' : ((arr(r.skip)[0] || {}).why || 'That backup has no game settings'), n ? 'ok' : 'warn', 8000);
    }).catch(e => toast('Could not restore the game settings', e.message, 'bad', 8000)),
    'gw-done': () => api('/api/gamefiles', { op: 'done' }).then(() => refreshState()).catch(e => toast('Could not hide it', e.message, 'bad', 6000)),
    'sys': t => sys(t.dataset.op),
    'win': t => window.chrome.webview.postMessage(t.dataset.v),
    'tb-reload': () => location.reload(),
    'perf-free': () => { IMG.free(); api('/api/free', {}).catch(() => { }); toast('Freeing memory', 'New numbers in a few seconds.', '', 2500); setTimeout(loadPerfNow, 4000); },
    'app-update': () => appUpdate(),
    'app-update-check': () => { S.update = null; const el = $('#upd-set'); if (el) el.innerHTML = updateHtml(); loadUpdate(true); },
    'mouse-refresh': () => { S.mouse = null; const el = $('#mouse-set'); if (el) el.innerHTML = mouseHtml(); loadMouse(); },
    'perf-refresh': () => { S.perfNow = null; const el = $('#perf-now'); if (el) el.innerHTML = perfNowHtml(); loadPerfNow(); },
    'toast-close': t => { const x = t.closest('.toast'); if (x) x.remove(); },
    'sx': t => selectSection(t.dataset.k),
    'perf-info': () => { prefs.perfInfo = prefs.perfInfo !== true; savePrefs(); pageSettings($('#page')); },
    'conflict-open': t => chooseConflict(t.dataset.archive),
    'saves-copies': () => runTool({ kind: 'backups', tab: 'saves', plans: {} }, '/api/backups'),
    'saves-more': t => { const p = S.pane; if (p && p.kind === 'saves') { p.open[t.dataset.pt] = !p.open[t.dataset.pt]; renderPane(); } },
    'cfg-file': t => { const p = S.pane; if (p && p.kind === 'cfg') cfgLoad(p, t.dataset.path); },
    'cfg-save': () => { const p = S.pane; if (p && p.kind === 'cfg') cfgSave(p, 'save'); },
    'cfg-undo': () => { const p = S.pane; if (p && p.kind === 'cfg') cfgSave(p, 'undo'); },
    'cfg-default': () => { const p = S.pane; if (p && p.kind === 'cfg') cfgSave(p, 'default'); },
    'cfg-revert': () => { const p = S.pane; if (p && p.kind === 'cfg' && p.cur) { p.cur.text = p.cur.orig; cfgKeep(p); const ta = $('#cfg-text'); if (ta) ta.value = p.cur.orig; cfgCheck(p); } },
    'palette': () => openPalette(),
    'look': t => setLook(t.dataset.k, t.dataset.v),
    'bk-tab': t => { const p = S.pane; if (p && p.kind === 'backups') { p.tab = t.dataset.v; renderPane(); } },
    'bk-point': async () => { const r = await bkOp({ op: 'point' }, 'Restore point made'); if (r && !(S.pane && S.pane.kind === 'backups')) openTool('backups'); },
    'bk-plan': t => bkPlan(t.dataset.id),
    'bk-restore': t => bkRestorePoint(t.dataset.id),
    'bk-del': t => bkDelete(t.dataset.what, t.dataset.id),
    'bk-saves-now': () => api('/api/backups', { op: 'saves-backup' }).then(() => toast('Copying your saves', 'Progress shows in the bar at the bottom.', '', 3000)).catch(e => toast('Could not copy your saves', e.message, 'bad', 8000)),
    'bk-saves-restore': t => bkRestoreSaves(t.dataset.id),
    'bk-open': t => api('/api/backups', { op: 'open', id: t.dataset.id }).catch(e => toast('Could not open it', e.message, 'bad')),
    'bk-set-now': async () => { const r = await bkOp({ op: 'settings-backup' }); if (r) toast('Mod settings backed up', plural(r.count, 'file'), 'ok', 4000); },
    'bk-set-import': () => { const f = $('#bk-file'); if (f) { f.value = ''; f.click(); } },
    'bk-set-restore': t => bkRestoreSettings(t.dataset.id),
    'keys-filter': t => { const p = S.pane; if (p && p.kind === 'keys') { p.filter = t.dataset.v; renderPane(); } },
    'lo-win': t => loWin(t),
    'lo-undo': t => loUndo(t.dataset.archive),
    'vanilla-start': () => vanillaStart(),
    'chg-more': t => { (S.chgAll || (S.chgAll = new Set())).add(t.dataset.k); renderLibList(); if (S.pane && S.pane.kind === 'mod') renderPane(); },
    'vanilla-back': () => vanillaBack(),
  };

  document.addEventListener('click', ev => {
    const inMenu = ev.target.closest('#menu');
    if (!inMenu && menuAnchor && !menuAnchor.contains(ev.target)) closeMenu();
    const a = ev.target.closest('a[href^="http"]');
    if (a) { ev.preventDefault(); api('/api/system', { op: 'open', url: a.href }).catch(e => toast('Could not open link', e.message, 'bad')); return; }
    const t = ev.target.closest('[data-act]');
    if (!t) return;
    // a switch or checkbox inside a clickable row only toggles itself
    const ctl = ev.target.closest('input, select, textarea, label');
    if (ctl && ctl !== t && t.contains(ctl)) return;
    const fn = A[t.dataset.act];
    if (!fn) return;
    ev.preventDefault();
    if (inMenu) closeMenu();
    if (t.dataset.toast) { const x = t.closest('.toast'); if (x) x.remove(); }
    fn(t, ev);
  });
  // a click on the page background closes the side panel: not on a control, not in anything drawn as a box (own background, border or shadow),
  // and not when the press started on one (a drag that ends outside)
  const onBack = el => {
    if (el.closest('[data-act], button, a, input, select, textarea, label, summary, [tabindex]')) return false;
    for (let x = el; x && x.id !== 'page'; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage !== 'none' || s.boxShadow !== 'none' || parseFloat(s.borderTopWidth) || parseFloat(s.borderLeftWidth) || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(s.backgroundColor)) return false; }
    return true;
  };
  // a press that selected new text keeps it open; an older selection does not (Chrome may clear it only after the click)
  let downBack = false, downSel = '';
  $('#page').addEventListener('pointerdown', ev => { downBack = ev.button === 0 && onBack(ev.target); downSel = String(getSelection()); });
  $('#page').addEventListener('click', ev => { const sel = String(getSelection()); if (S.pane && !S.paneMin && downBack && onBack(ev.target) && (!sel.trim() || sel === downSel)) closePane(); });
  // toggle does not bubble: caught on the way down
  document.addEventListener('toggle', ev => { const d = ev.target; if (d && d.dataset && d.dataset.grp) (S.compatOpen || (S.compatOpen = {}))[d.dataset.grp] = d.open; }, true);
  // a hidden note: her name typed in any search box (once per few seconds of typing)
  let loveAt = 0;
  function love() {
    if (Date.now() - loveAt < 6000) return;
    loveAt = Date.now();
    const el = document.createElement('div');
    el.className = 'love'; el.setAttribute('role', 'status');
    el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3 15 3 8.8C3 6.1 5.1 4 7.7 4c1.8 0 3.3 1 4.3 2.5C13 5 14.5 4 16.3 4 18.9 4 21 6.1 21 8.8 21 15 12 20.5 12 20.5z"/></svg><b>I love Edlira</b>';
    el.onclick = () => el.remove();
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }
  document.addEventListener('input', ev => {
    const t = ev.target;
    if ((t.type === 'search' || t.id === 'cmdk-q') && /edlira/i.test(t.value)) love();
    const pk = (t.id || '').match(/^(cw|bw)-(l|hex)$/);
    if (pk) {
      const k = pk[1], P = PICKERS[k];
      if (pk[2] === 'l') { const cw = S[k] || cwOf(P.cur(), k); S[k] = Object.assign({}, cw, { l: +t.value }); P.set(hslHex(S[k].h, S[k].s, S[k].l)); }
      else if (validHex(t.value)) { const x = normHex(t.value); S[k] = cwOf(x, k); P.set(x); }
      return;
    }
    if (t.id === 'b-q') { S.b.q = t.value; debounce('bq', () => loadBrowse(true), 380); }
    else if (t.id === 'c-q') { S.c.q = t.value; debounce('cq', renderColResults, 150); }
    else if (t.id === 'lib-q') { S.lib.q = t.value; renderLibList(); }
    else if (t.id === 'cp-q') { S.lib.compatQ = t.value; debounce('cpq', () => { const b = $('#cp-body'); if (b && S.lib.compat && !S.lib.compat.error) b.innerHTML = compatBody(S.lib.compat); }, 120); }
    else if (t.id === 'rm-q') { S.rep.modsQ = t.value; debounce('rmq', () => { const b = $('#rm-list'); if (b && S.launch.data) b.innerHTML = launchModsList(S.launch.data); }, 120); }
    else if (t.id === 'dl-q') { S.dl.q = t.value; debounce('dlq', renderDlBody, 120); }
    else if (t.id === 'set-q') {
      // starting or clearing a search redraws (every section's body shows while searching); further typing only filters
      const was = !!(S.setQ || '').trim(); S.setQ = t.value;
      if (was !== !!t.value.trim()) { pageSettings($('#page')); const i = $('#set-q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
      else if (was) { filterSettings(); loadShown(false); }
    }
    else if (t.id === 'aus-q' && S.pane && S.pane.kind === 'authors') { S.pane.q = t.value; debounce('ausq', () => { const box = $('#aus-list'); if (box && S.pane && S.pane.kind === 'authors') box.innerHTML = authorsListHtml(S.pane, myModders()); }, 120); }
    else if (t.id === 'au-q' && S.pane && S.pane.kind === 'author') { S.pane.q = t.value; debounce('auq', () => { const box = $('#au-list'); if (box && S.pane && S.pane.kind === 'author') box.innerHTML = authorListHtml(S.pane); }, 120); }
    else if (t.id === 'col-q' && S.pane && S.pane.kind === 'col') { S.pane.q = t.value; const box = $('#colrows'); if (box) box.innerHTML = colRowsHtml(S.pane, colRows(S.pane.data)); }
    else if (t.id === 'v-name' && S.dl.variant) S.dl.variant.name = t.value;
    else if (t.id === 'lo-other' && S.pane && S.pane.kind === 'launchopts' && S.pane.draft) { S.pane.draft.other = t.value; setHtml($('#lo-foot'), launchOptsFoot(S.pane)); }
    else if (t.id === 'keys-q' && S.pane && S.pane.kind === 'keys') { S.pane.q = t.value; const box = $('#keyrows'); if (box) box.innerHTML = keyRowsHtml(S.pane); }
    else if (S.pane && S.pane.kind === 'packs' && (t.id === 'pack-code' || t.id === 'pack-name')) S.pane[t.id === 'pack-code' ? 'input' : 'name'] = t.value;
    else if (t.id === 'cfg-text' && S.pane && S.pane.kind === 'cfg' && S.pane.cur) { S.pane.cur.text = t.value; cfgKeep(S.pane); debounce('cfgck', () => { if (S.pane && S.pane.kind === 'cfg') cfgCheck(S.pane); }, 150); }
  });
  document.addEventListener('change', ev => {
    const t = ev.target, d = t.dataset;
    if (d.look) setLook(d.look, t.value);
    else if (d.pt != null && t.matches('input.pt-name')) savePlaythrough(d.pt, { label: t.value.trim() });
    else if (d.ptprot != null) savePlaythrough(d.ptprot, { protect: t.checked });
    else if (t.id === 'b-sort') { S.b.sort = t.value; savePrefs(); loadBrowse(true); }
    else if (t.id === 'b-cat') { S.b.cat = t.value; savePrefs(); loadBrowse(true); }
    else if (t.id === 'b-tag') { S.b.tag = t.value; savePrefs(); loadBrowse(true); }
    else if (d.chip) { S.b[d.chip] = t.checked; t.closest('.chip').classList.toggle('on', t.checked); savePrefs(); loadBrowse(true); }
    else if (t.id === 'c-sort') { S.c.sort = t.value; savePrefs(); renderColResults(); }
    else if (t.id === 'c-cat') { S.c.cat = t.value; savePrefs(); renderColResults(); }
    else if (t.id === 'c-size') { S.c.size = t.value; savePrefs(); renderColResults(); }
    else if (d.cchip) { S.c[d.cchip] = t.checked; t.closest('.chip').classList.toggle('on', t.checked); savePrefs(); renderColResults(); }
    else if ((t.id === 'au-sort' || t.id === 'au-cat' || t.id === 'au-likely') && S.pane && S.pane.kind === 'author') {
      if (t.id === 'au-sort') { prefs.authorSort = t.value; savePrefs(); } else if (t.id === 'au-cat') S.pane.cat = t.value; else { S.pane.likely = t.checked; t.closest('.chip').classList.toggle('on', t.checked); }
      const box = $('#au-list'); if (box) box.innerHTML = authorListHtml(S.pane);
    }
    else if (t.id === 'lib-kind') { S.lib.kind = t.value; savePrefs(); renderLibList(); }
    else if (t.id === 'lib-src') { S.lib.src = t.value; savePrefs(); renderLibList(); }
    else if (t.id === 'lib-sort') { S.lib.sort = t.value; savePrefs(); renderLibList(); }
    else if (t.id === 'lib-group') { S.lib.group = t.value; savePrefs(); renderLibList(); }
    else if (t.id === 'dl-sort') { S.dl.sort = t.value; savePrefs(); renderDlBody(); }
    else if (t.id === 'dl-group') { S.dl.group = t.value; savePrefs(); renderDlBody(); }
    else if (d.usel) { S.lib.updSel[d.usel] = t.checked; renderLibList(); }
    else if (t.id === 'upd-all') { batchable().forEach(m => { S.lib.updSel[m.name] = t.checked; }); renderLibList(); }
    else if (d.toggle) toggleMod(d.toggle, t.checked);
    else if (d.lo && S.pane && S.pane.kind === 'launchopts' && S.pane.draft) { S.pane.draft.on[t.checked ? 'add' : 'delete'](d.lo); setHtml($('#lo-foot'), launchOptsFoot(S.pane)); }
    else if (d.disc && S.pane && S.pane.sel) { S.pane.sel[d.disc] = t.checked; renderPane(); }
    else if (d.bsel && S.pane && S.pane.kind === 'bisect') { S.pane.sel = S.pane.sel || {}; S.pane.sel[d.bsel] = t.checked; S.pane.scope = 'custom'; renderPane(); }
    else if (t.name === 'variant' && S.dl.variant) S.dl.variant.sub = t.value;
    else if (t.name === 'theme') setTheme(t.value);
    else if (t.name === 'bg') setBg(t.value);
    else if (t.id === 'cw-l' || t.id === 'bw-l') savePrefs();
    else if (t.id === 'cw-hex' || t.id === 'bw-hex') { if (validHex(t.value)) { t.value = normHex(t.value); savePrefs(); } else { t.value = PICKERS[t.id.slice(0, 2)].cur(); toast('Not a color code', 'Use 6 hex digits, like #ff3349.', 'warn', 4000); } }
    else if (d.perf === 'mouseOn' || d.perf === 'mouse') {
      // the switch keeps the chosen profile (mouseLast) for the next time it is turned on; the server reads mouse (0 = off)
      const n = +($('#mouse-set select') || {}).value || mouseSuggest(), on = d.perf === 'mouse' || t.checked;
      prefs.perf = Object.assign({}, prefs.perf || {}, { mouse: on ? n : 0, mouseLast: n });
      savePrefs(); applyPerf('mouse');
    }
    else if (d.perf) {
      prefs.perf = Object.assign({}, prefs.perf || {}, { [d.perf]: t.type === 'checkbox' ? t.checked : /^\d+$/.test(t.value) ? +t.value : t.value });
      savePrefs(); applyPerf(d.perf);
    }
    else if (d.pref) {
      prefs[d.pref] = t.checked; savePrefs();
      if (d.pref === 'sideMin') { applySide(); renderSideFoot(); layoutPane(); }
      if (S.pane) renderPane();
      toast('Saved', '', 'ok', 2000);
    }
    else if (d.setsel) saveSettings({ [d.setsel]: t.value }, false);
    else if (d.setting) saveSettings({ [d.setting]: t.checked }, false);
    else if (t.id === 's-browser') saveSettings({ browser: t.value }, false);
    else if (t.id === 'ml-file' && t.files && t.files[0]) importModList(t.files[0]);
    else if (t.id === 'bk-file' && t.files && t.files[0]) bkImport(t.files[0]);
    else if (t.id === 's-share-set') S.shareSettings = t.checked;
  });
  document.addEventListener('keydown', ev => {
    if (!$('#modal').hidden) return;
    if (S.lb) {
      if (ev.key === 'Escape') { ev.preventDefault(); closeLightbox(); }
      else if (ev.key === 'ArrowLeft' && !ev.altKey) { ev.preventDefault(); lbStep(-1); }
      else if (ev.key === 'ArrowRight' && !ev.altKey) { ev.preventDefault(); lbStep(1); }
      return;
    }
    if (ev.key === 'Escape') { if (!$('#menu').hidden) { closeMenu(); return; } if (S.pane) { closePane(); return; } }
    if (ev.key === 'Enter' && ev.target.matches('[data-act][tabindex]')) { ev.preventDefault(); ev.target.click(); return; }
    if (ev.key === 'Enter' && ev.target.id === 's-key') { ev.preventDefault(); saveKey(); return; }
    if (ev.key === 'Enter' && ev.target.id === 'prof-name') { ev.preventDefault(); profSave(ev.target.value); return; }
    if ((ev.key === 'b' || ev.key === 'B') && (ev.ctrlKey || ev.metaKey) && !ev.altKey && !typing()) { ev.preventDefault(); toggleSide(); return; }
    if ((ev.key === 'k' || ev.key === 'K') && (ev.ctrlKey || ev.metaKey) && !ev.altKey) { ev.preventDefault(); openPalette(); return; }
    if ((ev.key === 's' || ev.key === 'S') && (ev.ctrlKey || ev.metaKey) && !ev.altKey && S.pane && S.pane.kind === 'cfg') { ev.preventDefault(); const b = $('#cfg-save'); if (b && !b.disabled) cfgSave(S.pane, 'save'); return; }
    if (ev.key === '/' && !typing()) { const s = $('#b-q') || $('#c-q') || $('#lib-q') || $('#dl-q') || $('#set-q'); if (s) { ev.preventDefault(); s.focus(); } }
    // color wheels: left/right = color, up/down = strength
    if ((ev.target.id === 'cw' || ev.target.id === 'bw') && /^Arrow/.test(ev.key) && !ev.altKey) {
      ev.preventDefault();
      const k = ev.target.id, cw = Object.assign({}, S[k] || cwOf(PICKERS[k].cur(), k)), step = ev.shiftKey ? 15 : 4;
      if (ev.key === 'ArrowLeft') cw.h = (cw.h - step + 360) % 360; else if (ev.key === 'ArrowRight') cw.h = (cw.h + step) % 360;
      else if (ev.key === 'ArrowUp') cw.s = Math.min(100, cw.s + step); else cw.s = Math.max(0, cw.s - step);
      S[k] = cw; PICKERS[k].set(hslHex(cw.h, cw.s, cw.l), true);
    }
  });
  // color wheel drag: angle = color, distance from the center = strength (one update per frame)
  document.addEventListener('pointerdown', e => {
    const w = e.target.closest && e.target.closest('#cw, #bw');
    if (!w || e.button !== 0) return;
    e.preventDefault(); w.focus(); w.setPointerCapture(e.pointerId);
    const k = w.id;
    let last = e, queued = false;
    const pick = () => {
      queued = false;
      const r = w.getBoundingClientRect(), dx = last.clientX - (r.left + r.width / 2), dy = last.clientY - (r.top + r.height / 2);
      const base = S[k] || cwOf(PICKERS[k].cur(), k);
      S[k] = { h: Math.round((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360), s: Math.round(Math.min(1, Math.hypot(dx, dy) / (r.width / 2)) * 100), l: base.l };
      PICKERS[k].set(hslHex(S[k].h, S[k].s, S[k].l));
    };
    pick();
    const move = ev => { last = ev; if (!queued) { queued = true; requestAnimationFrame(pick); } };
    const up = () => { w.removeEventListener('pointermove', move); w.removeEventListener('pointerup', up); w.removeEventListener('pointercancel', up); savePrefs(); };
    w.addEventListener('pointermove', move); w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up);
  });
  ['#page', '#pane'].forEach(sel => $(sel).addEventListener('scroll', () => closeMenu(), { passive: true }));
  window.addEventListener('resize', () => { layoutPane(); closeMenu(); });
  // gallery images: drop ones that fail or look like badges (load/error do not bubble, so capture)
  $('#pane').addEventListener('load', e => { const t = e.target; if (t.classList && (t.classList.contains('gthumb') || t.classList.contains('gimg'))) galCheck(t); }, true);
  $('#pane').addEventListener('error', e => {
    const t = e.target;
    if (!t.classList) return;
    // a small copy that does not exist: fall back to the full picture before giving up
    if (t.classList.contains('gthumb') && t.dataset.src && t.dataset.src !== t.dataset.u) { t.dataset.src = t.dataset.u; t.src = t.dataset.u; return; }
    if (t.classList.contains('gthumb') || t.classList.contains('gimg')) galDrop(t.dataset.u);
    else if (t.classList.contains('pane-hero')) { badImgs.add(t.getAttribute('src')); t.remove(); }
  }, true);
  // drag the left edge of the panel to resize it; double-click resets
  (() => {
    const grip = $('#paneGrip');
    let drag = null;
    grip.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      const box = $('#paneBox');
      drag = { right: box.getBoundingClientRect().right, overlay: box.classList.contains('overlay') };
      document.body.classList.add('resizing');
    });
    grip.addEventListener('pointermove', e => {
      if (!drag) return;
      const max = drag.overlay ? window.innerWidth - 40 : $('.workspace').clientWidth - LIST_MIN_W;
      prefs.paneW = Math.round(Math.max(PANE_MIN_W, Math.min(max, drag.right - e.clientX)));
      layoutPane();
    });
    const end = () => { if (!drag) return; drag = null; document.body.classList.remove('resizing'); savePrefs(); };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    grip.addEventListener('dblclick', () => { delete prefs.paneW; savePrefs(); layoutPane(); });
  })();
  window.addEventListener('pagehide', () => { flushPrefs(true); try { navigator.sendBeacon('/api/bye?t=' + encodeURIComponent(TOKEN)); } catch (e) { /* closing */ } });

  // ---------- state polling ----------
  function notifyJobs(st) {
    const first = S.jobsSeen === null, seen = S.jobsSeen || {}, next = {};
    for (const j of st.jobs) {
      next[j.id] = j.status;
      if (first) continue;
      const prev = seen[j.id];
      if (j.status !== 'running' && prev !== j.status) {
        // an install that stopped to ask gets a button to answer
        if (j.status === 'done' && /waiting for your choice/.test(j.detail || '')) toast(j.title, j.detail, 'warn', 20000, { label: 'Choose', act: 'conflict-open' });
        else if (j.status === 'done') toast(j.title, j.detail || 'Done', 'ok');
        else toast(j.title, j.error || 'Failed', 'bad', 14000);
        if (['restore', 'saves', 'vanilla'].includes(j.kind)) reloadBackups();
        if (j.kind === 'cleanup' || (j.kind === 'saves' && $('#disk-now'))) loadDisk();
        if (j.kind === 'profile') reloadProfiles();
        if (j.kind === 'gamefiles' && $('#g-patch-body')) loadGameFiles();
        if (j.kind === 'pack' && S.pane && S.pane.kind === 'packs') renderPane();
        if (j.kind === 'hooks') loadOverlays();
        if (j.kind === 'steam') { if (S.pane && S.pane.kind === 'launchopts') S.pane.saving = false; loadSteam(); }
        if (j.kind === 'prefer' && S.lib.compat) { S.lib.compatStale = true; ensureCompat(true); }
      }
    }
    S.jobsSeen = next;
  }
  function stateSig(st) {
    const lt = st.launch, bs = st.bisect;
    return JSON.stringify([st.mods.map(m => [m.name, m.version, m.fileId, m.fileCount, m.broken, m.size]), st.disabled.map(d => d.name), st.pending.map(p => p.name),
      st.failed.map(f => [f.name, f.error]), st.queue.map(q => [q.fileId, q.done]), st.downloads.map(d => [d.file, d.status]), st.settings, st.game, st.gameWatch, st.key, st.handler, (st.browsers || []).length,
      lt ? [lt.log, lt.result, lt.lastCrash, lt.running] : null, bs ? [bs.round, bs.phase, bs.stepAt, (bs.off || []).length, (bs.errors || []).length] : null, st.vanilla ? [st.vanilla.seen, st.vanilla.parked] : null, needChoice().length,
      st.jobs.some(j => j.kind === 'bisect' && j.status === 'running'), st.profile]);
  }
  function onState(st) {
    S.st = st; S.offline = false;
    // switches flipped a moment ago: done when the state agrees, dropped when their job failed (or after 2 minutes)
    let back = false;
    for (const [n, o] of Object.entries(S.optim)) {
      const now = st.mods.some(m => m.name === n) ? true : st.disabled.some(m => m.name === n) ? false : null, j = o.job && st.jobs.find(x => x.id === o.job);
      if (now === o.on || (j && j.status !== 'running') || Date.now() - o.at > 120000) { delete S.optim[n]; back = back || now !== o.on; }
    }
    if (back) setTimeout(redrawLib, 0);
    notifyJobs(st);
    const run = !!(st.game && st.game.running);
    if (st.vanilla) S.vanillaRun = true;
    if (S.wasRunning === true && !run) onGameExit();
    S.wasRunning = run;
    applyLean();
    // installed mods changed: compatibility and the launch report need a fresh look
    const modSig = JSON.stringify(st.mods.map(m => [m.name, m.fileId, m.fileCount]));
    if (S.modSig && modSig !== S.modSig) { if (S.lib.compat) S.lib.compatStale = true; S.launch.key = ''; }
    S.modSig = modSig;
    renderNav(); renderSideFoot(); renderBanner(); renderActivity();
    maybeDetectPatch();
    const sig = stateSig(st);
    if (!S.booted) { S.booted = true; S.sig = sig; renderPage(); if (S.pane) renderPane(); loadUpdate(); return; }
    if (sig !== S.sig) {
      S.sig = sig;
      if (S.lib.compatStale && (S.page === 'library' || S.page === 'compat' || S.page === 'game')) debounce('compat', () => ensureCompat(true), 1500);
      if (S.page === 'discover') { renderResults(true); renderModders(); }
      else if (S.page === 'collections') renderColResults();
      // the Compatibility page has its own data (redrawn when its check reruns), not this state
      else if (!typing()) { if (S.page === 'library') renderLibBody(); else if (S.page === 'downloads') { pageDownloads($('#page')); } else if (S.page !== 'compat') renderPage(); }
      if (S.pane && ['mod', 'col', 'author', 'files', 'bisect', 'crash', 'preview'].includes(S.pane.kind) && (S.pane.data || ['files', 'bisect', 'crash'].includes(S.pane.kind)) && !(typing() && $('#pane').contains(document.activeElement))) renderPane();
    } else if (S.page === 'downloads') {
      // the Activity card shows only with jobs: it comes or goes with a redraw, otherwise its list updates in place
      const j = $('#jobs');
      if (j && S.st.jobs.length) j.innerHTML = jobsHtml(); else if (!!j !== !!S.st.jobs.length) renderDlBody();
    }
  }
  // wait: the server holds the request until something changes (up to 25 s), so changes show at once without polling
  async function refreshState(wait) {
    try {
      // the server answers {same:true} when nothing changed since the copy we have
      const r = await api('/api/state' + (S.stSig ? '?have=' + S.stSig + (wait ? '&wait=25' : '') : ''));
      if (r && r.same) { if (S.offline) { S.offline = false; renderBanner(); } return; }
      S.stSig = (r && r.sig) || '';
      onState(r);
    }
    catch (e) { S.offline = true; renderBanner(); }
  }
  // every few seconds while visible, every 20 s while hidden; coming back refreshes at once
  let pollTimer = 0, polling = false;
  async function pollLoop() {
    clearTimeout(pollTimer);
    if (polling) return;
    polling = true;
    // frameworks still loading: the report the user is looking at refreshes every 8 s, so no long wait meanwhile
    const L = S.launch, unsettled = () => L.data && L.data.settled === false && !document.hidden && (S.page === 'reports' || (S.pane && ['mod', 'crash'].includes(S.pane.kind)));
    // visible and not in light mode: wait for changes; otherwise ask on a timer
    const wait = !document.hidden && !S.lean && !S.offline && !!S.stSig && !unsettled();
    try { await refreshState(wait); } finally { polling = false; }
    if (unsettled() && !L.loading && Date.now() - (L.at || 0) > 8000) loadLaunch(false);
    const st = S.st, busy = st && st.jobs.some(j => j.status === 'running'), live = st && st.game && arr(st.game.procs).length;
    // light mode while the game runs: 6 s visible, 60 s hidden
    pollTimer = setTimeout(pollLoop, S.offline ? 5000 : wait && !document.hidden && !S.lean ? 30 : busy ? (document.hidden ? 5000 : 1000) : document.hidden ? (S.lean ? 60000 : 20000) : S.lean ? 6000 : live ? 2500 : 4000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollLoop(); });

  // deep links: #/library, #/discover/mod/8144, #/collections/col/slug, #/library/tool/compat
  const boot = parseRoute(location.hash);
  if (boot) { S.page = boot.page; savePrefs(); }
  try { history.scrollRestoration = 'manual'; } catch (e) { /* unsupported */ }
  renderTitlebar();
  applyTheme();
  applyPerfClasses();
  if (prefsMoved) savePrefs();
  applySide();
  renderNav();
  renderPage();
  setEntry(false);
  const early = boot && (boot.kind === 'mod' || boot.kind === 'col' || boot.kind === 'author');
  if (early) openRoute(boot, 'replace');
  pollLoop().then(() => { if (boot && boot.kind && !early) openRoute(boot, 'replace'); });
})();
