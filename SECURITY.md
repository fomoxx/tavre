# Security Policy

## Reporting a Vulnerability

If you discover a security or privacy vulnerability in Tavre, please **do not** disclose live credentials, exploit payloads, or sensitive details in a public issue before coordinated review.

- Preferred channel: Open a [GitHub Private Security Advisory](https://github.com/fomoxx/tavre/security/advisories/new).
- Alternative: Open a general issue requesting a private contact channel without including sensitive reproduction artifacts.

We aim to acknowledge reports promptly and verify fixes before publishing an advisory.

## Data Storage & Privacy Architecture

### Local browser storage

- Extension workspaces, pinned bookmarks, preferences, WebDAV configuration, sync state, and translation settings are stored in `chrome.storage.local` with `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` so content scripts cannot access extension storage.
- Local custom wallpapers and fetched favicons (when an external favicon provider is enabled) are stored locally in IndexedDB (`tavre-wallpapers` and `tavre-favicons`).

### Minimal permissions

- Tavre requests **zero** install-time `host_permissions`.
- Extension permissions are limited to `storage`, `bookmarks`, `alarms`, and `tabs` (`tabs` is used strictly locally for exact-URL live presence indicators, duplicate-tab cleanup, sweeping open tabs into staging workspaces, and resuming unopened links; open-tab data is never uploaded to any developer server).
- Cross-origin access (`optional_host_permissions: ["https://*/*", "http://*/*"]`) is requested strictly per origin through explicit user interaction when configuring or running WebDAV sync or testing/using a custom OpenAI-compatible translation endpoint.
- The default favicon provider (**Default Icons**) renders bundled icons or letter monograms and makes zero external network requests. Switching to **Google Favicon** or **favicon.im** loads icons directly from that provider (and only performs cross-origin `fetch()` caching into IndexedDB `tavre-favicons` if origin permission is already granted); `localhost`, `.local`, and private IP hosts are skipped.

### Credentials and plaintext JSON behavior

- **WebDAV Sync (`tavre-sync/`)**: WebDAV host, username, and password remain strictly local (`webdavConfig` / `webdavSyncState` are excluded from `WEBDAV_SYNC_KEYS`) and are never written into synced remote files. However, synced JSON payloads stored on your WebDAV server **are plaintext JSON** and **include configured translation service API keys** (`translationConfig`) so you do not need to re-enter them on each device. Choose a private, TLS-protected (`https://`) WebDAV endpoint you trust.
- **Local JSON Backup (`tavre-backup`)**: Exports exclude WebDAV credentials unconditionally. Translation API keys are redacted (`""`) by default; users may opt in via **Include translation API keys** when they explicitly want a full credential-carrying translation export.
- **Background message validation**: `src/background/index.js` only accepts extension messages originating from the extension's own `chrome.runtime.id` and `newtab.html`.
