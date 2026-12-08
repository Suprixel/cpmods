# cpmods

A simple mod manager for Cyberpunk 2077 on Windows. Find mods on Nexus, click "Slow download", and cpmods installs them, keeps track of every file, and can undo everything.

## What it does

- **Installs from Nexus.** Browse and search Nexus inside the app, or queue a list of mods. Clicking "Slow download" on Nexus hands the file to cpmods, which checks it and installs it.
- **Updates in one go.** "Check for updates" looks at all your Nexus mods and frameworks at once. Update them all with one button, or untick the ones to skip; a restore point is made first. Each update shows what changed since your version, from the author's changelog on Nexus (some authors don't write one). Keep this version skips an update you don't want; the next newer one shows again.
- **Never loses a game file.** Every file a mod replaces is backed up and put back when you remove the mod. When Steam writes over such a file (a game update, going back to an older version, Verify integrity), cpmods puts the mods' copies back on top of the new game file (JSON settings files are combined, so the game's own changes stay), and the newer game file is the one that comes back when you remove the mods. When two mods ship the same file, you choose: use the new copy, keep the old one, or combine both (for JSON settings files). Removing either mod gives the other its own copy back.
- **Removes what nothing needs.** Removing a mod offers to remove the requirements only it used (and theirs), never ones another mod still needs. The Library's Unused filter lists resources no mod needs any more.
- **Frameworks.** Installs and updates CET, RED4ext, redscript, ArchiveXL, TweakXL, Codeware, Mod Settings and Input Loader from their GitHub releases.
- **Safety nets.** Restore points of your whole mod setup, copies of your saves before a launch with changed mods, and backups of mod settings (CET mods, Mod Settings, hotkeys). When the game closes, cpmods copies your manual saves and newest save, and your settings including the game's own (graphics, FOV, crowd density, keys), whenever they changed; the last 10 of each are kept. A save that did not change since the previous copy is not stored twice (it is a hard link to that copy; on drives without them it is copied).
- **Saves.** Your saves newest first, grouped by playthrough, with picture, level, life path and play time. Name a playthrough (yours, a friend's) and protect it: cpmods copies its saves before every launch when they changed and keeps the last 10 copies, apart from the ordinary save copies.
- **Mod settings editor.** Edit settings files in a mod's menu opens its JSON, INI, TOML, YAML, XML and CFG files in the app. JSON and XML are checked before saving, the previous text is kept for Undo, and a file that came with the mod can be reset to the one in its download.
- **Play without mods.** One click sets every mod aside (also ReShade and other DLL injectors) for a vanilla launch; they come back when the game closes, even if you closed cpmods meanwhile.
- **When something breaks.** The Reports page reads the RED4ext, CET, redscript, ArchiveXL, TweakXL and Input Loader logs and crash reports. Each problem says which other mod is involved and what you can do: update or turn off the mod, open its log, or hide a message you already know about. A message that also showed up in an earlier launch that closed normally is not flagged again. While the game is still starting, mods wait for their framework to finish loading instead of being reported as not loaded. Troubleshooting turns half of your mods off per launch until it finds the one causing the problem. Play sessions shows each launch by day: how long it lasted, whether it closed normally or crashed (with its crash report), and which mods were turned on or off since the one before.
- **Crash reports you can act on.** Each crash gets a kind in plain words (GPU crash, graphics object limit, out of memory, crash in a mod, overlay, driver, freeze...), the likely cause, the suspect mods with Update and Turn off, steps to try, whether the same crash came back and which mods changed just before, and what Windows logged about the graphics card at that moment. With Advanced Crash Reporter installed, its verdict and steps are shown too. Copy summary gives a short text to paste in a forum; Full report for AI or forums writes crash-report.md (the crash, your PC, programs that hook the game, your mods, what changed in the 7 days before, the end of each log) and a zip of the logs, to give an AI chat or attach to a post. Your Windows user name is left out of both, and the crash dump stays on your PC.
- **Which mods the crashes follow.** cpmods writes down which mods are on at each launch, then compares crashes per hour played with each mod on and off. A mod only stands out when the difference is unlikely to be luck; mods always on together are shown as one group, and what crash reports and troubleshooting said about it is shown beside it. One click starts troubleshooting with them.
- **Modders.** Click a mod's author anywhere to see every Cyberpunk mod they made: search, sort, filter by category or by what you have, group by category. Follow a modder and Discover shows a badge when they add or update a mod. Discover also shows, on one line, everyone behind 3 or more of your mods; the box at the end opens the list of all the authors of your mods, each with the mods you have from them. It also finds modders by part of their name ("cyanide" finds theCyanideX).
- **Clear mod pages.** A mod's page starts with a summary: works with the current patch, requirements, how it did on the last launch, conflicts with your other mods, crash reports that name it. Descriptions keep the author's code blocks (with a Copy button), colors, quotes and spoilers. Get it with its requirements queues the missing ones (and theirs) before the mod; the ones their author marks optional start unticked. More mods by the same author are at the bottom.
- **Game page.** Play, launch options and save backups come first. Then the game version against your mods: when the game updates, cpmods reads the new version, finds the day it came out in Steam's announcements and lists the mods with code not updated since; the ones that may be broken can be turned off in one click and back on later. cpmods also notices any change Steam makes to the game (an update, going back to an older version in Game Versions & Betas, a branch switch), puts your mods' copies back in the game files Steam rewrote, and can bring back game settings (FOV, crowd density) the game reset. If RED4ext cannot start on a new game version, the launch report says so and names the Steam branch to go back to. Programs that hook the game (overlays such as RivaTuner or Discord, ReShade and other DLLs in the game folder) get one short row each; open one to see what it does and what to try if the game crashes. The Folders card opens each game and mod folder and shows what is in it: how many files, their size and the newest change.
- **Find things fast.** The Library groups by status, type, modder, Nexus category, source or date added, filters by name or modder, and has a Problems filter. Reports and Downloads group too (Downloads shows the space each group takes), Discover can hide mods you have, and Collections filter by size. Ctrl+K opens one box for pages, actions, settings, your mods and a Nexus search. Discover marks the mods added since your last visit.
- **Profiles.** Save which mods are on as a named profile (Story, Photo mode...) and switch between them with one click.
- **Disk space.** How much your mods and cpmods' own data take, the largest mods, and a cleanup of downloads no mod or restore point uses. After an update, a mod's two previous downloads stay so you can go back; older ones are deleted.
- **Mouse profile while playing.** For Logitech mice with onboard profiles (Onboard Memory Manager or G HUB): in Settings, Mouse, turn it on and pick a profile, for example one with a lower polling rate if 8000 Hz drops your fps. cpmods switches to it when the game starts, also from Steam, and puts the previous one back when the game closes. It only switches profiles and never writes to the mouse.
- **Settings search.** Type a word in the box at the top of Settings (or press /) to see only the settings about it.
- **Your look.** Yellow, red or your own color, on a matching, grey, black, OLED black, white or custom background. Text size, pages in a side bar or a top bar, and how much color cards and badges get.
- **Load order and conflicts.** A Compatibility page with every finding, its risk, what it means and how to fix it, grouped by problem, risk or mod; when two mods change the same game assets you pick which one wins (either of them), and any mod involved can be turned off from there. The Library only warns about what can crash the game. Plus a map of every key binding used by the game and your mods.
- **Modpacks.** Turn the mods you have on into a short code of letters and digits (about 300 characters for 125 mods; a longer code that also lists each file's mod is there too) to paste in any chat. A friend pastes it, or the whole message, in Downloads, Modpacks: cpmods looks the mods up on Nexus, skips mods they already have and lists the rest, as a list or as cards with pictures. Untick any mod you don't want; your older versions are ticked for an update, never for a downgrade. A mod's dependencies show under it and are ticked with it, including ones the code doesn't list (when Nexus has a single main file for them). Then cpmods makes a restore point and a mod settings backup and queues the downloads. A mistyped or cut code is refused.
- **Share with friends.** One click makes a zip with the app and your mod list (optionally your mod settings).
- **Light on your PC.** Made to run beside a modded game on a small computer. While the game runs, cpmods lowers its priority, gives memory back to Windows, checks less often and draws its window without the graphics card, so the game keeps the 100 to 300 MB of graphics memory the window would hold; minimized, its window is suspended (no CPU), and after 2 minutes behind other windows it gives its memory back (about 130 MB down to 15 MB). When nothing changes, the page's checks cost the server a few milliseconds each, and its full answer is only rebuilt when a file it watches changes (download progress re-sends only the downloads). Nothing is fetched from the internet on a timer: the background update check runs at most every 30 minutes, never while the game runs, and asks Nexus for file lists, with changelogs only for mods that have an update. The log and the window's crash dumps are kept small. The page gets changes as they happen instead of asking every second, keeps its files between starts, and shows the last compatibility result and Discover page at once. Optional: close the page while the window is minimized (about 300 MB freed, about 1 s to come back), and draw only the rows of long lists that are on screen.

## Install

1. Download `cpmods-*.zip` from [Releases](../../releases/latest).
2. Right-click the zip, "Extract All...", then double-click `Install.cmd` in the extracted folder.
3. Follow the window. It installs PowerShell 7 if needed, finds your game (Steam, GOG or Epic), and asks for your Nexus API key (a free account is enough: <https://next.nexusmods.com/settings/api-keys>).

Then open "Cyberpunk Mods" from the desktop or the Start menu. cpmods installs to `%LOCALAPPDATA%\Programs\cpmods` (no admin needed), starts from `cpmods.exe`, and shows in Windows Settings, Apps, where Uninstall removes the app but leaves your mods and data.

**Updates.** When a new release is out, cpmods says so (banner and Settings, App) and updates with one click: it downloads the release from GitHub, checks its SHA-256, then closes and opens again. Your mods and settings stay. Copies installed before 1.10 need `Install.cmd` from a newer release once; it moves them to the new layout and keeps everything.

From a clone of this repository: run `pwsh -File setup.ps1` (PowerShell 7.2 or newer). A git copy keeps its data beside the code and never updates itself.

## Requirements

- Windows 10 or 11
- PowerShell 7.2+ (the installer adds it)
- 7-Zip for `.7z` and `.rar` mods (`.zip` works without it)
- Microsoft Edge WebView2 Runtime for the app window (included in Windows 11; without it, cpmods opens in your browser)

## Your data

Everything stays on your PC, in `%LOCALAPPDATA%\cpmods`. The Nexus API key is stored encrypted for your Windows user. cpmods talks only to Nexus Mods and GitHub (for framework releases and its own updates). The app window talks to a small local server on `localhost`, protected by a random token made at each start.

## Tests

The backend tests run in a throwaway copy of the app with a fake game folder and never touch a real install:

```
pwsh -NoProfile -File tests\core.ps1
pwsh -NoProfile -File tests\merge-json.ps1
```

`tests\core.ps1` also starts a throwaway server and checks that it refuses requests without its token, from another host name or from another web page.

The UI tests (`tests\ui`) copy the app into `%TEMP%\cpmods-uisb` with a fake game folder, open a hidden app window (Microsoft Edge WebView2) and drive it. They never start the game or open Nexus pages, and only read a connected Logitech mouse (no profile switch):

```
Get-ChildItem tests\ui\*.ps1 -Exclude cdp.ps1, sandbox.ps1 | ForEach-Object { pwsh -NoProfile -File $_.FullName }
```

## Notes

cpmods is a fan project, not affiliated with CD PROJEKT RED or Nexus Mods. Mods change game files: keep the restore points and save copies turned on.

`lib/webview2` contains the Microsoft WebView2 SDK libraries, redistributed under their license (`lib/webview2/LICENSE.txt`).
