# Settings Menu & File Encryption Plan

Drafted 2026-12-04 (`main` at `28b91c2`, v0.6.0).

This document outlines the design and phased rollout for a centralized **Settings / Preferences** dialog in ZenMind, consolidating preferences currently scattered across dialogs alongside new capabilities—most notably **Auto-save to disk** and **password-protected `.zenmind` file encryption**.

---

## 1. Entry Points & UI Shell

- **Access:**
  - Add a **Settings** gear button to the Quick Action bar in `src/components/ribbon/Ribbon.tsx` (next to Shortcuts and About).
  - Bind **`Ctrl+,` / `Cmd+,`** globally and list it in `src/components/dialogs/ShortcutsDialog.tsx`.
- **Dialog design (`src/components/dialogs/SettingsDialog.tsx`):**
  - Two-pane modal using the existing `useDialogA11y` hook and Tailwind styling from `AboutDialog` / `ShortcutsDialog`: a left category rail and a right scrollable pane.
  - **Instant-apply** controls (toggles, selects, numeric inputs) persisted immediately, plus a **Reset to defaults** action in the footer.
  - Existing inline controls (`View > Tags`, `Ctrl+F1`, `About > Check for updates`, `AIDialog` config) stay where users already expect them, backed by the same central settings store so everything stays in sync.

---

## 2. Settings Categories & Options

### A. Saving & Backup

| Option | Details | Platform |
|---|---|---|
| **Auto-save to disk** | Off / On. Writes in-place only to already-saved `.zenmind` files (never pops unexpected Save As dialogs on untitled or imported `.md` / `.xmind` maps). | Desktop |
| **Auto-save delay** | Debounce after edits settle: `2s`, `5s` (default), `15s`, `30s`. | Desktop |
| **Save on tab switch / window blur** | Optional trigger in addition to idle debounce. | Desktop |
| **Session restore on startup** | Reopen last tabs and unsaved edits (`zenmind_session_v1`) vs. start fresh with a blank map. | Both |
| **Auto-snapshots (Version History)** | On / Off, interval (`15s`, `30s`, `1m`, `5m` — currently hardcoded `15s` in `src/App.tsx`), and max snapshots per map (`10`, `20`, `50` — currently hardcoded `20` in `src/services/snapshotService.ts`). | Both |
| **Confirm before closing unsaved maps** | Toggle exit/tab-close prompt when dirty tabs exist. | Both |

**Auto-save safety & status:**
- Before writing, check `diskFingerprint` (`src/App.tsx`) to ensure the file wasn't modified externally; if it changed on disk, pause auto-save for that tab and alert the user instead of overwriting external edits.
- Show a subtle save-state indicator in `src/components/statusbar/StatusBar.tsx` (`Saved`, `Saving…`, `Unsaved`, or `Auto-save paused`).

### B. Security & Encryption

| Option | Details | Platform |
|---|---|---|
| **Encrypt new maps by default** | Off (default) / On. When enabled, saving a new `.zenmind` file prompts for a passphrase and saves an encrypted envelope. | Both |
| **Per-map encryption controls** | Lock/unlock indicator in the header or status bar to **Encrypt this map**, **Change password**, or **Remove password** on any open `.zenmind` map. | Both |
| **Auto-lock encrypted tabs** | Keep unlocked while tab is open (default), or clear in-memory key after `15m` / `30m` / `60m` of inactivity (requiring passphrase re-entry to view/edit). | Both |
| **Key derivation strength** | `Standard` (recommended default) vs. `High` (higher memory/iteration cost for stronger offline brute-force resistance). | Both |
| **Encrypted-map privacy guard** | Always enforced (shown as an informational status): decrypted content of encrypted maps is never written in plaintext to `localStorage` session recovery (`zenmind_session_v1`) or version snapshots (`zenmind_snapshots_v1`). | Both |

*(See Section 3 below for the cryptographic design and post-quantum alignment.)*

### C. General & New-Map Defaults

| Option | Details |
|---|---|
| **Default layout** | Choose from `LAYOUT_OPTIONS` (`src/types/mindmap.ts`, currently hardcoded `mindMap`). |
| **Default theme** | Choose from `THEME_PRESETS` (currently hardcoded `ocean-breeze`). |
| **Default branch style** | `Curve`, `Straight`, or `Direct`, plus default **Rainbow lines** on/off. |
| **Default startup view** | `Mind Map`, `Kanban`, `4 Quadrants`, `Daily Planner`, or `Remember last view`. |

### D. Workspace & Canvas

| Option | Details |
|---|---|
| **Topic badge visibility** | Consolidates `TagVisibility` (`quadrant`, `date`, `custom`, `priority`, `progress`) from `src/lib/tagVisibility.ts`. |
| **Default panels on launch** | Start with Ribbon collapsed (`zenmind_ribbon_collapsed`), Inspector open, Outline open, Mini-Map visible. |
| **Canvas navigation** *(Phase 2)* | Scroll wheel behavior (zoom vs. pan), zoom sensitivity/step, trackpad pinch sensitivity. |
| **App appearance** *(Phase 2)* | Light / Dark / System chrome (when a dark UI theme is added). |

### E. Keyboard & Editing

| Option | Details |
|---|---|
| **Vim navigation mode** | Consolidates `zenmind_vim_mode_v1` from `ShortcutsDialog.tsx`, with a button to open the full shortcut cheatsheet. |
| **Inline Markdown formatting** *(Phase 2)* | Toggle `**bold**` / `*italic*` / `` `code` `` auto-formatting while typing. |
| **Default auto-numbering scheme** *(Phase 2)* | Default numbering style for newly created maps. |

### F. AI Copilot

| Option | Details |
|---|---|
| **Provider, endpoint, model & API key** | Embed or link directly to `src/services/aiService.ts` config so all app configuration is discoverable from Settings. |
| **Test connection** | Inline connection check from Settings. |

### G. Updates, Export & Data

| Option | Details | Platform |
|---|---|---|
| **Check for updates on startup** | Consolidates `zenmind_auto_update_check` from `AboutDialog.tsx`, plus a **Check now** action. | Desktop |
| **Export defaults** *(Phase 2)* | Default PNG scale (`1x` / `2x` / `3x`), transparent background, PDF orientation. | Both |
| **Local storage & maintenance** | Show approximate `localStorage` usage (snapshots, custom templates, session cache); actions to **Clear snapshots**, **Export / Import settings JSON**, and **Reset all settings**. | Both |

---

## 3. Password-Protected File Encryption Design

Aligned with [`docs/POST_QUANTUM_CRYPTO_REVIEW.md`](POST_QUANTUM_CRYPTO_REVIEW.md) (Section 3, trigger #3):

### Cryptographic Primitives
- **Cipher:** **AES-256-GCM** (authenticated encryption via standard Web Crypto API `crypto.subtle` — works identically in Web and Tauri desktop with zero external crypto dependencies, and provides a 128-bit post-quantum security margin under Grover's algorithm).
- **Key derivation (KDF):** **PBKDF2-HMAC-SHA-512** via standard Web Crypto API (`600,000` iterations for Standard, `1,200,000` iterations for High; OWASP recommends 210,000+ for PBKDF2-SHA-512), with bounded iteration validation (`100,000`–`5,000,000`) on decrypt. Storing the KDF name, hash, salt, and iteration count in the file header allows tuning parameters or migrating cleanly in the future without breaking old files.
- **Nonce / Salt hygiene:** Generate a fresh cryptographically random **128-bit salt** on key derivation and a fresh **96-bit IV** via `crypto.getRandomValues` on **every save**. Never reuse an IV across auto-saves.
- **Header authentication (AAD):** Pass the canonical header metadata (`version`, `kdf`, `cipher`) as AES-GCM Additional Authenticated Data (AAD) so tampering with KDF parameters or cipher metadata fails decryption.

### `.zenmind` Encrypted File Format
Keep the `.zenmind` file extension as valid JSON with an explicit envelope so ZenMind detects encrypted files cleanly while remaining 100% backward-compatible with plaintext `.zenmind` files:

```json
{
  "version": "1.0.0",
  "encrypted": true,
  "kdf": {
    "name": "PBKDF2",
    "hash": "SHA-512",
    "salt": "<base64-16-bytes>",
    "iterations": 600000
  },
  "cipher": {
    "name": "AES-256-GCM",
    "iv": "<base64-12-bytes>"
  },
  "ciphertext": "<base64-ciphertext-plus-gcm-tag>"
}
```

When decrypted, `ciphertext` yields the exact standard `.zenmind` JSON payload (`{ version, title, savedAt, content }`).

### Interaction with Auto-Save, Session Restore & Snapshots
1. **In-memory session key per tab:** When a user unlocks an encrypted file (or sets a password on a map), derive and hold the non-extractable `CryptoKey` (plus KDF params or salt/passphrase policy) in memory for that tab only.
   - **Auto-save** re-encrypts with a **new random 96-bit IV** (reusing the in-memory `CryptoKey` or re-deriving with a fresh salt on password change) without re-prompting the user on every edit.
   - Closing the tab (or hitting the optional auto-lock timeout) drops the key reference from memory.
2. **Zero plaintext leakage to `localStorage`:**
   - Encrypted tabs are **never** cached in plaintext inside `zenmind_session_v1`. On desktop restart, they are reopened by path in a locked state that prompts for the passphrase before rendering.
   - Auto-snapshots in `zenmind_snapshots_v1` are either skipped for encrypted tabs (Phase 1, simplest and safest) or stored encrypted with the tab's key (Phase 2).
3. **Password UX:**
   - Dedicated `PasswordDialog.tsx` supporting **Unlock** (open encrypted file), **Set Password** (with confirmation + strength indicator + clear "no password recovery" warning), **Change Password**, and **Remove Password**.
   - Wrong password shows a clear inline error (`Incorrect password or corrupted file`) without crashing or corrupting the file on disk.

---

## 4. Architecture Plan

1. **Centralized Settings Store (`src/lib/settings.ts`):**
   - Single versioned `AppSettings` JSON object under `zenmind_settings_v1` in `localStorage`.
   - One-time migration on first load from legacy standalone keys (`zenmind_vim_mode_v1`, `zenmind_auto_update_check`, `zenmind_tag_visibility`, `zenmind_ribbon_collapsed`) so existing users keep their preferences.
   - Lightweight `useSettings()` hook + subscriber mechanism so Ribbon, StatusBar, AboutDialog, ShortcutsDialog, and SettingsDialog stay in sync.
2. **File Crypto Module (`src/lib/fileCrypto.ts`):**
   - Pure async helpers: `isEncryptedZenMind(parsed)`, `encryptZenMindPayload(payload, password, profile)`, `encryptWithKey(payload, key, header)`, `decryptZenMindEnvelope(envelope, password)`.
   - Zero DOM/Tauri coupling so it is fast and straightforward to unit-test in Vitest (`src/lib/fileCrypto.test.ts`).
3. **Auto-Save Hook (`src/lib/useAutoSave.ts`):**
   - Watches dirty `.zenmind` file-backed tabs, debounces by `settings.autoSaveDelayMs` (plus optional blur/tab-switch trigger), verifies `diskFingerprint` before writing, uses the tab's in-memory key when encrypted, and exposes save status for `StatusBar.tsx`.
4. **UI Components:**
   - `src/components/dialogs/SettingsDialog.tsx` — categorized settings dialog; hides desktop-only items on Web via `DesktopFileService.isTauri()`.
   - `src/components/dialogs/PasswordDialog.tsx` — passphrase prompt for unlocking, encrypting, changing, or removing encryption on a `.zenmind` map.
5. **Testing:**
   - `src/lib/settings.test.ts`: defaults, corrupt JSON handling, legacy key migration, partial updates, reset.
   - `src/lib/fileCrypto.test.ts`: round-trip encrypt/decrypt, wrong password rejection, tampered ciphertext/header AAD rejection, fresh IV uniqueness across repeated saves.
   - Auto-save tests: debounce timing, conflict detection via `diskFingerprint`, skipping untitled/non-`.zenmind` tabs, and confirming encrypted tabs never write plaintext to `zenmind_session_v1`.

---

## 5. Phased Rollout

- **Phase 1 — Settings Shell + Auto-Save:**
  - `src/lib/settings.ts` store + legacy migration
  - `SettingsDialog.tsx` (`Ctrl+,` + Ribbon gear button)
  - Auto-save to disk (Desktop) with `diskFingerprint` guard and status-bar indicator
  - Configurable auto-snapshot interval/retention & session restore toggle
  - New-map defaults (layout, theme, branch style)
  - Unifying existing toggles (Vim, Updates, Tag visibility, Ribbon collapsed, AI config link)
- **Phase 2 — Password-Protected File Encryption:**
  - `src/lib/fileCrypto.ts` (WebCrypto AES-256-GCM + PBKDF2-SHA-512 envelope)
  - `PasswordDialog.tsx` (unlock, encrypt, change/remove password)
  - Security & Encryption section in `SettingsDialog.tsx` (default encryption, auto-lock timeout, KDF strength)
  - Plaintext-leak guards for `zenmind_session_v1` and `zenmind_snapshots_v1`, plus auto-save integration with in-memory `CryptoKey`
  - Update [`docs/POST_QUANTUM_CRYPTO_REVIEW.md`](POST_QUANTUM_CRYPTO_REVIEW.md) once shipped
- **Phase 3 — Ergonomics & Polish:**
  - Canvas scroll/zoom behavior, export defaults, inline Markdown toggle, settings JSON export/import, storage usage breakdown & cache cleanup.
