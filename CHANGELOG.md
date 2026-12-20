# Changelog

All notable changes to ZenMind are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/) (pre-1.0: minor versions may include breaking changes).

## [0.7.1] - 2026-12-20

### Added
- **See where a map is saved:** Hover over a tab to see the full path of its file. Maps that haven't been saved yet say so.

### Changed
- **The map title box is labelled:** The box at the top where you name the map now says **Map title**, and hovering over it explains that it's the title saved inside the file (use **Rename** on the File tab to rename the file itself).

## [0.7.0] - 2026-12-20

### Added
- **Open maps from your file manager (desktop app):** Double-click a `.zenmind` file, or use "Open with", to open it in ZenMind. If ZenMind is already running, the map opens as a new tab in the open window instead of starting a second copy. Launching ZenMind again also brings the open window to the front.
- **Recent files (desktop app):** **Recent** on the File tab lists the last 10 maps you opened or saved. Pick one to open it again. Files that were moved or deleted are removed from the list, and **Clear Recent Files** empties it.
- **The window title shows the map:** The title bar, taskbar and window switcher now show the active map's file name, with a ● while it has unsaved changes.

### Changed
- **Auto-save is on by default** for new installs. It still only saves maps that already have a `.zenmind` file, and pauses if the file was changed elsewhere. If you already have settings saved, your auto-save choice is kept.
- **Version history is stored on disk (desktop app):** Snapshots are now kept in a file in ZenMind's data folder (next to the program for the Windows portable version) instead of the app's browser storage, which had a small size limit and could be cleared. Your existing snapshots are moved over the first time you start this version.
- **Clearer save errors:** When a save fails, ZenMind says why in plain words (the disk is full, the folder is gone, you don't have permission, another program has the file open) and offers **Save As** when saving somewhere else would help. Export errors are explained the same way.

### Fixed
- **Safer saving (desktop app):** Saving a map or an export no longer writes over the old file directly. ZenMind writes the new version to a temporary file in the same folder, makes sure it's on disk, then swaps it in. If the app crashes, the computer loses power or the disk fills up in the middle of a save, your file keeps its previous contents instead of ending up empty or cut short.
- **Version history showed other maps' snapshots:** Snapshots were filed under the tab's position, which started over every launch, so a map's history could include snapshots of whatever map was in that tab in an earlier session. Snapshots are now filed under the map's file, and follow it when you rename it or save an untitled map. Older snapshots stay available with "Show all maps" in the History dialog.
- **Linux menus:** ZenMind now appears under Office/Productivity in application menus instead of "Other".

## [0.6.1] - 2026-12-04

### Added
- **Settings:** All of ZenMind's preferences are now in one place. Open Settings with **Ctrl+,**, the gear button at the top of the ribbon, or **Settings** on the File tab. Its sections cover saving and backup, security and encryption, defaults for new maps, workspace and canvas, keyboard and editing, AI, and export, updates and data. Choices you had already made, such as Vim mode, the tag options, a collapsed ribbon, and automatic update checks, carry over.
- **Auto-save (desktop app):** Turn on **Auto-save** in Settings → Saving & Backup to save your `.zenmind` files automatically a few seconds after you stop editing (you choose the delay, from 2 to 30 seconds). It can also save when you switch tabs or switch to another window. It only saves maps that already have a `.zenmind` file, so it never opens a Save dialog or overwrites a file you imported from another format. If the file was changed by another program or a sync folder, auto-save pauses and tells you instead of overwriting it. The status bar shows when auto-save is on, saving, done, or paused. Auto-save is off until you turn it on.
- **Password-protected maps:** Protect a map with a password from **Encrypt** on the File tab. The file is encrypted with AES-256-GCM, so it can't be read without the password. Opening it shows a locked tab until you enter the password. You can change or remove the password, lock a map right away, have maps lock themselves after 15, 30 or 60 minutes without use, and have ZenMind offer a password the first time you save a new map. Protected maps are never stored unencrypted on your device: session recovery remembers only where the file is, and version history snapshots are turned off for them. **There is no password recovery: if you forget the password, the map can't be opened.** Protected files can't be opened by ZenMind versions before 0.6.1.
- **Defaults for new maps:** Choose the layout, color theme, branch line style and rainbow lines that new blank maps start with, and which view (Mind Map, Kanban, 4 Quadrants, Daily Planner, or the last one you used) and panels ZenMind opens with.
- **Canvas and editing options:** Choose whether the mouse wheel moves or zooms the map, how big each zoom step is, and which scroll direction zooms in. You can turn off the automatic conversion of `**bold**`, `*italic*` and `` `code` `` when you finish editing a topic.
- **Version history options:** Turn automatic snapshots on or off, and choose how often they're taken and how many are kept for each map.
- **Export defaults:** Choose the format the Export dialog starts on, and whether PNG and PDF exports have a transparent background.
- **Back up your settings:** Export your settings to a file and import them on another computer. Importing changes only the settings in the file. API keys are never included. You can also see how much browser storage ZenMind uses, and clear the session recovery cache or old snapshots.

### Changed
- **Closing with unsaved changes:** You can now turn off the "unsaved changes" prompt when closing. Unsaved changes to password-protected maps still ask before closing, because they can't be recovered afterwards.

## [0.6.0] - 2026-12-03

### Added
- **Font picker and more text styles:** The Typography section of the Format inspector now has a font picker with 11 fonts, plus italic, underline and strikethrough next to bold (underline and strikethrough can be combined). You can also align text left, center or right, and pick a text color from swatches or a custom color picker. You can now type a font size from 8 to 72 as well as use the − and + buttons. **Clear text formatting** puts a topic's text back to the theme's look in one step, and one Undo reverses it.
- **Reshape relationship lines:** When you select a relationship line, a hint now explains that you can drag its two round handles to bend the line around other topics, and double-click it to add a label.

### Changed
- **New default font:** The default theme now uses your system's interface font (for example Segoe UI on Windows or San Francisco on macOS). It used a Windows-only font before, so on Linux and macOS your maps showed the browser's default font, which was often a serif. Existing maps change to the new font unless you set a font on a topic.

### Fixed
- **No more Chinese text on relationship lines:** Selecting a relationship line without a label showed a Chinese placeholder word. It now says "Relationship", and an empty boundary label says "Boundary". Other leftover Chinese text in the app's mind-map component has been translated too.
- **Attach a floating topic to the map:** Dragging a floating topic onto another topic now makes it a child of that topic, and dropping it beside a topic makes it a sibling. It gets a connecting line and the branch's normal styling. Before, it stayed detached.
- **Math formulas stay in their topic:** In the desktop app on Linux and macOS, **Insert Math** drew the formula in the top-left corner of the map instead of inside the selected topic. The formula now appears in the topic with a space before it. Its source (such as "E = mc^2") shows in the inspector instead of garbled text.

## [0.5.2] - 2026-12-02

### Fixed
- **Relationship arrows work again:** Clicking **Draw Relationship Arrow** did nothing, whether from the ribbon's **Relationship Line** button, the floating toolbar, the right-click menu, or the Format inspector. Now a dashed arrow follows your mouse from the selected topic: click another topic to connect them, or click an empty part of the map to cancel. Thanks to @nu-amzad for the fix (#19).
- **Notes, links and tags with nothing selected:** Setting a note, link or tag when no topic was selected could cause an error. It now does nothing.

### Security
- Updated the `cookie` library that the desktop app includes, which had a security advisory about encrypted cookies. ZenMind never used encrypted cookies, so nothing changes for you.

## [0.5.1] - 2026-11-25

### Added
- **Choose which tags show on the map:** A new **Tags** menu on the View tab lets you show or hide each kind of badge on your topics: Covey quadrant (Q1–Q4), dates, your own tags (including callout badges), priority, and progress. **Show all** and **Hide all** buttons switch them together. Hiding a badge only changes what you see; it stays saved in your map. Your choice is remembered and applies to every open map, and the button shows how many kinds are hidden.

- **Collapse the ribbon:** Click the **^** button at the right of the ribbon tabs, double-click any tab, or press **Ctrl+F1** to hide the ribbon's commands and give the map more room. Only the tab names (File, Home, Insert…) stay visible. Click one to show its commands over the map; they hide again when you run a command, click elsewhere, or press Esc. Click the pin button, double-click a tab, or press Ctrl+F1 again to keep the ribbon open. ZenMind remembers your choice.

### Changed
- **Simpler 4 Quadrants header:** The view no longer shows the map title and "Habit 3" subtitle above the quadrants, only the short how-to line, the counts, and the controls.

## [0.5.0] - 2026-11-25

### Added
- **4 Quadrants view:** A new view, next to Kanban and Daily Planner in the title bar, that sorts your topics into Stephen Covey's four quadrants: Q1 Urgent & Important (Do First), Q2 Not Urgent & Important (Schedule), Q3 Urgent & Not Important (Delegate), and Q4 Not Urgent & Not Important (Eliminate). Drag topics between quadrants, add new items straight into a quadrant, tick them off, filter them, and see what share of your classified work sits in Q2. A sidebar lists topics you haven't sorted yet, with one-click Q1–Q4 buttons.
- **Urgent and Important on any topic:** Set a topic's urgency and importance, or pick Q1–Q4 directly, from the Format inspector's Task tab or the right-click menu.
- **Quadrant badges:** Sorted topics show a coloured Q1–Q4 badge on the map (click it to open the topic's task settings), in the Outline, on Kanban cards, and in the Daily Planner.
- **OPML and FreeMind:** Quadrants are saved when you export to these formats and restored when you import them.

### Changed
- The Eisenhower Priority Matrix template is now the **Covey / Eisenhower 4-Quadrant Matrix**, and its example tasks come already sorted into their quadrants.

## [0.4.2] - 2026-11-16

### Changed
- **Cleaner `.rpm` file names:** The Fedora/RHEL package is now named `ZenMind-X.Y.Z.x86_64.rpm` instead of `ZenMind-X.Y.Z-1.x86_64.rpm`.

### Fixed
- **Inspector didn't work on topics picked in the Daily Planner or Kanban:** Selecting a task there highlighted it and showed it in the Format inspector, but didn't actually select it, so the inspector's buttons did nothing: Clear Dates, the start/end date and time fields, the date presets, priority, progress, and the Style tab's shape and colour. Selecting a topic from the Planner, Kanban, the Outline panel, search, or a date badge on the map now selects it the same way clicking it on the map does.
- **About → What's New:** Now says the view switcher is in the middle of the title bar (it moved there in 0.4.1).

### Security
- The desktop app no longer includes the `zip` library, which had open security advisories. ZenMind never used it to install updates, so nothing changes for you.

## [0.4.1] - 2026-11-16

### Changed
- **Easier to find Kanban and Daily Planner:** The Mind Map / Kanban / Daily Planner switcher now sits in the middle of the title bar, larger and with the current view highlighted, instead of at the far end of the tab bar. The Daily Planner button shows how many unfinished tasks are due today (amber) or overdue (red).
- On narrower windows, the switcher and the Templates, Outline, Format, and AI Brainstorm buttons show icons only (with tooltips) so the title bar doesn't overlap.

### Fixed
- **Drag and drop in the Windows desktop app:** Dragging tasks onto the Daily Planner's timeline, all-day list, or between Kanban columns did nothing on Windows, because the window's built-in file-drop handling swallowed every drag. Dropping a mind map file onto the window to open it now works the same way as in the browser.
- **About → What's New:** The list now describes this release's features. In 0.4.0 it still showed features from earlier releases.

## [0.4.0] - 2026-11-16

### Added
- **Task dates and time blocks:** Give any topic a start date, an end/due date, and an optional start and end time. Dates show as color-coded 📅 badges on the map and in the Outline (overdue, due today, upcoming, scheduled, done), and you can set them from the Task inspector with quick presets.
- **Kanban board view:** Each first-level branch becomes a column and its subtopics become cards. Drag cards between columns, rename them, tick them off, cycle their progress, and filter by status.
- **Daily Planner view:** A week strip, an hourly schedule, an all-day and overdue list, and a backlog of unscheduled topics you can drag onto the day.
- **View switcher:** Switch between Mind Map, Kanban, and Daily Planner from the tab bar or the Ribbon's View tab.
- **Save prompt when closing the desktop app:** Closing the window with unsaved changes now asks whether to save them, discard them, or cancel. Previously the window closed without asking.

## [0.3.2] - 2026-11-10

### Fixed
- **Automatic updates on Fedora and other RPM 6 systems:** Installing an update from the `.rpm` failed with "failed to install package" after asking for your password twice, because RPM 6 rejects packages without an OpenPGP signature by default. ZenMind now verifies the update with its own update signature and then installs it, asking for your password once.
- **Easier recovery when an update can't install:** The update notice now offers a **Copy download link** so you can install the new version yourself.

> **Fedora / `.rpm` users on 0.3.0 or 0.3.1:** those versions can't install this update themselves. Download `ZenMind-0.3.2-1.x86_64.rpm` and install it once with `sudo dnf install ./ZenMind-0.3.2-1.x86_64.rpm`; updates after that install automatically. Windows, macOS, AppImage, and `.deb` users are offered this update as usual.

## [0.3.1] - 2026-11-10

### Added
- **File tab:** A new **File** tab before **Home** groups **New**, **Open**, **Save**, **Save As** (Ctrl+Shift+S), **Rename**, **Export**, **Templates**, and **History**. Home is still the tab shown at startup.
- **Save As** saves a copy under a new name or location, and the tab switches to the new file. **Rename** renames or moves the file on disk (nothing is deleted), and the map title follows.

### Fixed
- **Maps edited on another device now show up:** ZenMind no longer restores open files from its own saved copy at launch. Saved files are reopened from disk, so changes made elsewhere (another device, a sync folder like pCloud or Dropbox, another app) appear. Only maps with unsaved changes are restored from ZenMind's recovery copy.
- **Unsaved edits are never lost to a newer file:** If a file changed elsewhere while you had unsaved edits (after a crash or quit), both open: the file as it is now, and your edits as **"<name> - recovered"**, which saves to a new file so it can't overwrite the newer one.
- **Opening a file that's already open** rereads it if it changed on disk, and asks first if that tab has unsaved changes.
- **Save no longer overwrites imported files:** Saving a map opened from Markdown, XMind, OPML, or FreeMind used to replace that file with ZenMind data. It now asks where to save a `.zenmind` copy.
- **Automatic updates:** Releases now include the signed update files, so ZenMind 0.3.0 and later can update themselves.

### Changed
- The update notice's **What's new** and each GitHub release now show this changelog.

> Files opened in 0.3.0 can't be reopened automatically the first time you start 0.3.1. Open them once with **File › Open**; after that they reopen on their own.

## [0.3.0] - 2026-11-10

### Added
- **Automatic updates (desktop):** ZenMind checks for a new release shortly after starting and shows an **Update available** notice with release notes, download progress, and **Install & restart**. It asks before restarting if any map has unsaved changes. The About dialog adds **Check for updates** and a setting to turn the startup check off. Updates are cryptographically signed and verified before installing, and work for the Windows installers, macOS, AppImage, `.rpm`, and `.deb` (which asks for your system password). The Windows portable ZIP shows a download link instead, so it never installs a second copy.
- **New ZenMind logo:** A "Z" drawn as a connected node graph replaces the default Tauri icon on every installer, the taskbar/dock, and the window, and it now also appears in the app header, the About dialog, and as the web favicon (previously none).

### Changed
- Release builds are now signed for the updater and publish a `latest.json` alongside the installers.
- `npm run icons` regenerates every platform icon from the single source logo, `src/assets/zenmind-logo.svg`.

> **Upgrading:** 0.3.0 is the first version that can update itself, so this one update must be installed manually. Future versions will be offered automatically.

## [0.2.7] - 2026-11-10

### Fixed
- **Unsaved changes lost when closing a tab (desktop):** The Tauri dialog plugin replaces `window.confirm` with an async version, so the "unsaved changes, close anyway?" check always passed and dirty tabs closed without asking. Closing a tab now waits for a native confirmation dialog.
- **Error messages never appeared on desktop:** `alert()` is routed through the dialog plugin's `message` command, which the app's capability did not allow, so AI, export, and import errors failed silently. The `dialog:allow-message` permission is now granted.
- **Gemini requests failing with 404:** The built-in default model `gemini-2.5-flash` has been retired. ZenMind now defaults to Google's `gemini-flash-latest` alias, which always points to the newest Flash model, and moves saved settings off the retired default (models you pinned yourself are kept). The Gemini API is pinned to `v1beta`, which serves these aliases; `@google/genai` 3 otherwise defaults to `v1`, which does not.
- **AI dialog showed a hardcoded "Gemini 2.5 Flash":** The brainstorm screen and provider card now show the configured model, and Test Connection reports which model answered an alias (for example `gemini-flash-latest → gemini-3.8-flash`).
- **Test Connection could hang indefinitely:** It now gives up after 15 seconds with a "try again" message (Gemini and OpenAI-compatible endpoints alike), and AI errors now log the API's message instead of only a stack trace.

### Changed
- **Vite 8** (with `@vitejs/plugin-react` 6): production builds are roughly 7× faster.
- **TypeScript 7:** type checking is roughly 5× faster.
- **lucide-react 1.x**, **`@google/genai` 3**, **jsdom 31**, and `@types/node` 24.
- Removed the unused `motion` and `dotenv` dependencies.
- `vite.config.ts` uses `import.meta.dirname` instead of `__dirname`, ahead of Vite's native config loader becoming the default.

## [0.2.6] - 2026-11-10

### Fixed
- **Desktop exports now ask where to save:** Every export format (PNG, SVG, PDF, XMind, Markdown, OPML, FreeMind, JSON, ZenMind) opens the native Save dialog and writes to the chosen location, instead of silently dropping files into `~/Downloads` with no feedback. A toast confirms the saved path, the Export dialog stays open if the Save dialog is cancelled, and exporter failures now show an error instead of failing silently. Document titles are sanitized before being used as file names.
- **`npm run lint` after a local desktop build:** `tsconfig.json` now excludes `src-tauri/target`, `src-tauri/gen`, and `dist`, so type checking no longer trips over generated binary assets.

### Security
- **DOMPurify 3.4.17** (via jsPDF): fixes one critical, one high, and one low severity sanitizer bypass.
- **Vite 6.4.6:** fixes a `server.fs.deny` bypass in the dev server.
- **undici 8.12.4** (test-only, via jsdom): fixes five advisories, including TLS certificate validation bypass and cache poisoning.
- **deepmerge prototype poisoning (GHSA-gcqx-w48m-w2h4):** No upstream fix exists, so the bundled `deepmerge` shim now strips `__proto__`, `constructor`, and `prototype` keys from all merge inputs.

### Changed
- **Tauri v3 alpha.6:** Updated `tauri` and `tauri-runtime-wry` to `3.0.0-alpha.6`, `tauri-build` to `alpha.4`, and the dialog, fs, and log plugins (Rust and JS) to their latest alphas.
- **Minimum Rust version is now 1.95** (required by the new Tauri alphas). This only affects building from source.
- Refreshed remaining npm dependencies within their semver ranges (React 19.3.1, Tailwind CSS 4.3.5, Vitest 5.1.0, and others).

### Known Issues
- `glib < 0.20` (RUSTSEC unsoundness in `VariantStrIter`) remains, pulled in by Tauri's GTK 0.18 stack on Linux; it will be resolved when upstream Tauri moves to newer GTK bindings.

## [0.2.5] - 2026-10-29

### Added
- **About & Version Dialog (`AboutDialog`):** Added clickable version badges (`v0.2.5`) in the Ribbon header and Status Bar, plus an About dialog showing version, runtime environment (`Tauri Native Desktop` vs `Web App`), license, release highlights, and 1-click **Copy Info** diagnostics.
- **Right-Click Context Menus (`CanvasContextMenu`):**
  - Right-click any topic node to edit text, add subtopic/sibling/parent, copy/cut/paste/clone (duplicate), move up/down, fold/unfold subtree, set task progress (`0%`–`100%`) or priority (`P1`–`P5`), attach summary/boundary/relationship/image/hyperlink/notes, or delete.
  - Right-click the canvas background to spawn a floating topic at the cursor position, paste, expand/collapse all branches, expand to level (`L1`/`L2`/`L3`), fit to view, reset zoom, or tidy layout.
- **Expand All, Collapse All & Level Folding Controls:** Added 1-click **Expand All**, **Collapse All**, and **`L1`/`L2`/`L3`** controls in the Ribbon (**Home** and **View** tabs), the **Outline Panel** header, and the **Status Bar**.
- **Interactive Task Progress & Priority Indicators:** Surfaced task completion percentage (`0%`–`100%`) and priority badges (`P1`–`P5`) in the Outline Panel and Floating Bubble Menu, and enabled clicking the progress icon directly on a canvas node to cycle `0% → 25% → 50% → 75% → 100%`.

### Fixed
- **Task percentage & completion icons on canvas nodes:** Registered `0`, `25`, `50`, `75`, and `100` SVG icons under the `progress` icon group in `simple-mind-map` so `progress_0`–`progress_100` render and export properly, and guarded against empty icon sources.
- **Trackpad pinch-to-zoom scaling the entire app:** Isolated trackpad pinch gestures to zoom only the mind map canvas around the pointer instead of scaling the entire application UI (including intercepting WebKitGTK's `"wk-view-zoom-gesture"` on Linux desktop and non-passive `wheel`/`gesture*` listeners).

## [0.2.0] - 2026-10-16

### Added
- **Starter Template Gallery & Custom Templates:** 10 built-in templates across Strategic Planning (SWOT, PESTEL, Porter's Five Forces), Project Management (Eisenhower Matrix, Sprint Roadmap, Risk Assessment), Engineering & Systems (5 Whys, Fishbone Ishikawa, System Architecture), and Organization & Team (Org Chart), plus saving/deleting custom personal templates in `localStorage`.
- **Map Versioning & History Snapshots:** Periodic non-destructive automatic snapshots and manual named checkpoints per document, with a timeline dialog to preview hierarchy and restore to the active map or open in a new tab.
- **Keyboard Mastery & Optional Vim Navigation Mode:** Press `?` to open the Keyboard Shortcuts & Vim Mode cheat-sheet and toggle single-key Vim navigation (`h`/`j`/`k`/`l` spatial movement, `o`/`O` child/sibling creation, `i`/`e` inline edit, `x` delete, `u` undo, `f` fit view).
- **Inline Rich Text Upgrades:** Direct canvas Markdown shortcuts (`**bold**`, `*italic*`, `` `code` ``, `~~strike~~`, `==highlight==`, `$formula$`, `[!NOTE]`/`[!WARNING]`), 1-click Text Highlighter Tints, Callout Badges (`NOTE`, `TIP`, `IMPORTANT`, `WARNING`, `CAUTION`), and a Live KaTeX Formula Preview Popover on the Floating Bubble Menu.
- **In-Canvas Find & Replace (`Ctrl+F`):** Search topics and notes with match counter, next/previous navigation, single replace, and undoable replace-all.
- **Accessible Hyperlink Dialog & Toast Notifications:** Replaced blocking browser `window.prompt` and `alert` calls with a keyboard-accessible modal dialog and dismissible toast notifications.
- **Session Recovery & Unsaved-Changes Guard:** Automatically persists open tabs to `localStorage` (`zenmind_session_v1`) and warns on `beforeunload` when any tab has unsaved changes.
- **GitHub Issue Templates:** Structured YAML forms for bug reports and feature requests.

### Fixed
- **Opening saved `.zenmind` files:** Fixed `Cannot read properties of undefined (reading 'replace')` crash when opening full-document `.zenmind` files (`{ layout, root, theme, view }`), restoring saved layout, theme, and rainbow lines and guarding `htmlEscape` against missing `data.text`.
- **Dirty tracking & UI synchronization:** Changing layout, theme, branch line style, or rainbow lines now updates dirty state and refreshes the Ribbon and Format Inspector immediately.
- **Destroyed canvas cleanup:** Closing a tab now cancels pending `requestAnimationFrame` and render callbacks in the underlying engine.

## [0.1.2] - 2026-10-13

A stabilisation release following a full code review. Details and status of every finding are in
[`docs/CODE_REVIEW.md`](docs/CODE_REVIEW.md).

### Added
- **Multiple maps in tabs.** Open, drag-and-drop and folder import each open a new tab. Every tab keeps its own undo history, zoom and unsaved-changes marker; closing a tab with unsaved changes asks first. Opening a file that is already open switches to its tab.
- **New Map** button and shortcut (Ctrl/Cmd+N in the desktop app, Alt+N in the browser, where Ctrl+N is reserved).
- Unit tests (`npm test`, Vitest) for sanitising, unsaved-changes detection, numbering, folder import and the OPML/FreeMind/JSON formats; run in CI.
- `docs/CODE_REVIEW.md` and `docs/RELEASE_PLAN_0.1.2.md`.

### Fixed
- **Keyboard shortcuts** (Tab, Enter, Delete) did nothing after clicking a topic on the canvas.
- **Export:** OPML and FreeMind export now keep notes, hyperlinks and tags (they were dropped), and read them back on import. OPML/`.mm` exports from a map no longer collapse into a single empty topic. Plain-text topics containing `<` or `>` are no longer stripped on export.
- **Themes:** changing the branch line style no longer resets the theme; Rainbow Branches now works.
- **Auto-numbering** only removes the numbers it added, so topics such as "2024 roadmap" are never altered.
- **Floating topics:** double-click places them at the click point when zoomed or panned, they are selected on creation, and they support undo.
- **Minimap:** the preview shows the whole map at the right proportions and the viewport box can be dragged correctly.
- **Unsaved-changes marker** no longer appears on fresh maps, ignores pan/zoom, clears after undoing back to the saved state, and reacts to title edits.
- **AI:** provider errors are shown instead of silently producing a generic template; malformed responses are validated; "Expand topic" adds children under the selected topic instead of overwriting it; the dialog no longer discards unsaved settings.
- **Opening files:** a `.zenmind` or Markdown file that merely mentions `<opml` opens normally; invalid JSON reports an error instead of importing as text; `.xmind` files open in the desktop app.
- **Desktop:** Save permission added to the app's capabilities (it was missing, so Save was likely denied); folder import grants access to subfolders, skips unreadable folders and caps very large trees with a warning.
- Outline rows select their topic when clicked and highlight by topic, not by matching text; the inspector switches to Notes/Tasks again on repeat requests; the image dialog resets per topic and enforces its 5 MB limit.
- Quick-export buttons in the ribbon report failures; the browser save fallback no longer cancels downloads by revoking the file URL too early.

### Security
- Content Security Policy for the desktop app and recommended headers for the web container.
- Desktop permissions narrowed to open/save dialogs and the specific file operations the app uses.
- Hyperlinks are limited to `http`, `https`, `mailto` and `tel`; imported and AI-generated maps are sanitised (scripts, event handlers and unsafe URLs removed).
- API keys are no longer bundled into the client build (enter them in the AI settings); clearing a Gemini key now removes every stored copy.

### Accessibility
- Tabs and dialogs are keyboard accessible (arrow keys between tabs; dialogs close on Escape, keep focus inside, and restore focus on close); icon-only buttons have labels.

### Known limitations
- Desktop builds use **Tauri v3 Alpha**; the new CSP and permissions have been checked against the plugin sources and the web build but need a full desktop smoke test before release.
- The Content Security Policy still allows inline styles and any `https` image or AI endpoint, because the canvas library and user-supplied URLs need them.

## [0.1.1] - 2026-10-13

### Changed
- Docker image is now a lightweight web (SPA) container; native RPM is bundled in the release workflow.
- Node.js 26 across workflows and containers; Tauri v3 runtime configuration.
- Windows portable package with local data isolation.

### Fixed
- Desktop startup crash on Windows; Rust 2024 `set_var` compliance.

### Documentation
- Roadmap, MIT attribution for the bundled mind map engine, and a Tauri v3 alpha notice.

## [0.1.0] - 2026-10-12

Initial desktop and web release: SVG mind map engine with multiple layouts, ribbon UI with synchronised outline and format inspector, floating topics, task and priority metadata, relationship lines, boundaries and summaries, AI copilot (Gemini and OpenAI-compatible endpoints), PNG/SVG/PDF/XMind/OPML/FreeMind import and export, and desktop packages for Linux, macOS and Windows.
