# Post-Quantum Cryptography Review

Reviewed 2026-12-04 (`main` at `85add24`, v0.6.0). Scope: `src/` (including vendored `src/vendor/simple-mind-map`), `src-tauri/` (`Cargo.toml`, `Cargo.lock`, `tauri.conf.json`, Rust sources), `.github/workflows/`, `nginx.conf`, and `Dockerfile`.

**Verdict: No post-quantum migration is required today.** Optional password-protected `.zenmind` file encryption uses WebCrypto **AES-256-GCM** (which already provides a 128-bit post-quantum security margin under Grover's algorithm) with **PBKDF2-SHA-512**. All other cryptographic primitives in the build are transport TLS (managed by the browser/OS WebView or `rustls`) and upstream Tauri update signatures (`minisign` / Ed25519).

## Summary

| Area | Location | Current Cryptography | Quantum Exposure | Action Needed |
|---|---|---|---|---|
| Password-protected `.zenmind` files (optional) | `src/lib/fileCrypto.ts`, `src/services/desktopFileService.ts` | WebCrypto AES-256-GCM + PBKDF2-HMAC-SHA-512 (600k / 1.2M iterations), AAD header binding, fresh 96-bit IV per save | Quantum-resistant symmetric cipher (128-bit post-quantum margin under Grover's algorithm) | None — already meets PQC symmetric guidance |
| Desktop updater signatures | `src-tauri/tauri.conf.json`, `src-tauri/Cargo.lock` (`minisign-verify` 0.3.0) | Ed25519 (minisign) | Shor's algorithm (forgery only once a CRQC exists; not HNDL) | None today — track upstream Tauri PQC/hybrid signing |
| Desktop updater TLS | `src-tauri/Cargo.toml` (`tauri-plugin-updater` `rustls-tls`), `Cargo.lock` (`rustls` 0.23.46 + `ring` 0.17.14) | Classical TLS key exchange (X25519 / ECDHE) | Classical KEX only (`ring` lacks `X25519MLKEM768`) | None required — updater fetches public GitHub Releases only |
| AI provider HTTPS calls | `src/services/aiService.ts` | Browser / OS WebView TLS | HNDL applies to prompts and API keys in transit | None in app code — relies on browser / OS WebView TLS stack |
| Unencrypted files & browser storage | `src/services/desktopFileService.ts`, `src/services/aiService.ts`, `src/services/snapshotService.ts` | None (plaintext; encrypted tabs are excluded from `localStorage` cache & snapshots) | N/A | N/A for PQC (see note on API key storage below) |
| Change / dirty detection | `src/lib/fingerprint.ts`, `src/lib/contentSignature.ts` | Non-cryptographic (`cyrb53`, `JSON.stringify`) | N/A | None |
| Peer-to-peer collaboration | `package.json` (`y-webrtc`, `yjs`), `src/vendor/simple-mind-map/src/plugins/Cooperate.js` | Unused / not registered | N/A while unused | Re-review if collaboration is ever enabled |
| Web container | `nginx.conf`, `Dockerfile` | Plain HTTP (port 80) | N/A (delegated to reverse proxy / host) | Configure PQC TLS at the terminating proxy if self-hosting |

---

## 1. Active Cryptography in the Build

### Password-protected `.zenmind` file encryption (WebCrypto AES-256-GCM + PBKDF2-SHA-512)

- **Where:** `src/lib/fileCrypto.ts`, `src/services/desktopFileService.ts`, `src/services/mindMapFormatService.ts`, `src/components/dialogs/PasswordDialog.tsx`, and `src/App.tsx`.
- **What it does:** Optionally encrypts `.zenmind` files with a user passphrase using native Web Crypto API (`crypto.subtle`): AES-256-GCM with a fresh random 96-bit IV on every save/auto-save, PBKDF2-HMAC-SHA-512 (`600,000` or `1,200,000` iterations) with a 128-bit random salt, canonical header AAD binding, and a non-extractable in-memory `CryptoKey` per unlocked tab. Decrypted contents of encrypted tabs are never cached in plaintext `localStorage` (`zenmind_session_v1` or `zenmind_snapshots_v1`).
- **Post-quantum assessment:** Symmetric AES-256-GCM and SHA-512 are quantum-resistant (Grover's algorithm reduces effective symmetric strength at most quadratically, leaving a 128-bit post-quantum security margin). No migration needed.

### Desktop self-updater signatures (`minisign` / Ed25519)

- **Where:** `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`), `.github/workflows/release.yml` (`TAURI_SIGNING_PRIVATE_KEY`), `src-tauri/src/rpm_update.rs`, and `minisign-verify 0.3.0` in `src-tauri/Cargo.lock`.
- **What it does:** Release bundles are signed in CI with Tauri's minisign key pair (Ed25519) and verified locally by `tauri-plugin-updater` before installation (including the custom RPM path in `rpm_update.rs`, where `Update::download` verifies the minisign signature before invoking `rpm -U --nosignature`).
- **Post-quantum assessment:** Ed25519 relies on elliptic-curve discrete logarithms and would be broken by a cryptographically relevant quantum computer (CRQC). However, digital signatures are **not** vulnerable to "harvest now, decrypt later" (HNDL) attacks — an attacker cannot retroactively forge an update until a CRQC exists in real time.
- **Status:** Controlled upstream by Tauri (`tauri-plugin-updater` / `minisign`). No change is possible in ZenMind until Tauri introduces post-quantum or hybrid update signing (e.g., ML-DSA).

### Desktop self-updater TLS (`rustls` + `ring`)

- **Where:** `src-tauri/Cargo.toml` enables `tauri-plugin-updater` with `features = ["rustls-tls", "system-proxy"]`. In `src-tauri/Cargo.lock`, `reqwest 0.13.5` and `rustls 0.23.46` are backed by `ring 0.17.14` (not `aws-lc-rs`).
- **What it does:** Downloads `latest.json` and release installers over HTTPS from `https://github.com/KYBT-Consulting/zenmind/releases/latest/download/latest.json`.
- **Post-quantum assessment:** `ring` only supports classical TLS key exchange (X25519 / ECDHE); `rustls`'s hybrid post-quantum key exchange (`X25519MLKEM768`) requires the `aws-lc-rs` crypto provider.
- **Status:** Practically no confidentiality risk, because the updater only retrieves public GitHub Releases artifacts and metadata. Switching to a `rustls` + `aws-lc-rs` provider (or `native-tls`) is only worth considering if a compliance policy explicitly mandates PQC key exchange on all outbound TLS connections.

### AI provider HTTPS requests

- **Where:** `src/services/aiService.ts` (`callOpenAI` via `fetch`, `generateGemini` via `@google/genai`) talking to configured AI endpoints (Google Gemini, OpenAI, Groq, DeepSeek, OpenRouter, or local/custom servers).
- **What it does:** Transmits user prompts, mind map content, and API keys over HTTPS.
- **Post-quantum assessment:** This is the **only** path where confidential user data crosses the network, making it the only place where HNDL theoretically applies. Transport encryption is handled entirely by the host browser or desktop WebView (WebView2/Chromium on Windows, WebKit on macOS, WebKitGTK/libsoup/OpenSSL on Linux), not by ZenMind code. Modern Chromium/WebView2 and current OS TLS stacks already negotiate hybrid `X25519MLKEM768` automatically when the remote API server supports it.
- **Status:** No application-code change needed; keep desktop runtime / OS dependencies current.

---

## 2. Non-Issues and Unreachable Code

- **Default unencrypted storage:** Unless a map is explicitly encrypted, mind map files (`.zenmind`, `.json`, `.md`, `.opml`, `.mm`, `.xmind`), snapshots, templates, and AI configuration are stored unencrypted on disk or in `localStorage`. *(Unrelated to PQC: AI API keys in `src/services/aiService.ts` are persisted in plaintext `localStorage`. Moving them to an OS keychain plugin on desktop is a separate general hardening option if desired.)*
- **Non-cryptographic hashes/signatures:** `src/lib/fingerprint.ts` (`cyrb53`, 53-bit non-cryptographic hash) and `src/lib/contentSignature.ts` (`JSON.stringify` normalizer) are used solely for local dirty/external-edit detection and carry no security requirements.
- **Unused WebRTC collaboration plugin:** `package.json` includes `y-webrtc` and `yjs`, and vendored `src/vendor/simple-mind-map/src/plugins/Cooperate.js` imports `WebrtcProvider`, but `src/vendor/simple-mind-map/full.js` never imports or registers `Cooperate`. No WebRTC or `y-webrtc` encryption code runs in the app. If real-time collaboration is enabled in the future, review WebRTC DTLS key exchange and `y-webrtc`'s optional room-password encryption (PBKDF2 + AES-GCM).
- **Static web container (`nginx.conf`):** Serves plain HTTP on port 80 with no TLS configuration. TLS termination (and any hybrid PQC key-exchange support such as `X25519MLKEM768`) is the responsibility of the upstream host or reverse proxy (e.g., GitHub Pages, Cloudflare, or a self-hosted proxy).

---

## 3. When to Revisit This Review

1. **Tauri updater adds PQC/hybrid signing** — rotate the updater key pair and update `plugins.updater.pubkey` in `src-tauri/tauri.conf.json` and the CI signing secret.
2. **Real-time collaboration (`Cooperate` / `y-webrtc`) or cloud sync is enabled** — review peer-to-peer / sync encryption, key derivation, and key exchange.
3. **Other encrypted export formats (e.g., encrypted PDF/ZIP) are added** — follow the same AES-256-GCM / strong KDF baseline established in `src/lib/fileCrypto.ts`.
