# WebDAV Bidirectional Sync / WebDAV 双向同步

Tavre operates local-first: every edit saves immediately on this device first, then reconciles asynchronously in the background after a short debounce, on New Tab open, on network recovery, and via a 3-minute periodic background alarm. The UI never blocks on WebDAV network I/O.

Tavre 保持本地优先的工作方式：所有编辑首先持久化到本机，随后通过短防抖、页面唤醒、网络恢复与每 3 分钟后台闹钟触发异步双向同步，界面操作永不等待网络完成。

---

## Architecture & Module Ownership / 架构与职责划分

- `src/newtab/sync/policy.js`: Strict allowlists separating shared data (`WEBDAV_SYNC_KEYS`) from device-local state (`LOCAL_ONLY_KEYS`).
- `src/newtab/sync/protocol.js`: Pure, deterministic JSON comparison (`stableStringify`), unit decomposition, logical clock updates, multi-device causal merging (`mergeDeviceDocuments`), rebase reconciliation (`mergeDocuments`), and bounded conflict history (`MAX_CONFLICT_HISTORY = 20`).
- `src/newtab/sync/webdav.js`: Safe WebDAV directory discovery (`PROPFIND Depth: 1`) parsing XML `href` entries for `device-*.json` files without requiring `ETag` or `If-Match`.
- `src/newtab/sync/service.js`: Serialized local transaction queue (`localQueue`), hydration without bumping layout timestamps, network round-trip execution (`read -> merge -> write -> apply`), and concurrent trigger coalescing (upgrading `auto` runs when a manual `sync` is triggered concurrently and flushing mid-flight edits).
- `src/newtab/sync/storage.js`: Page client forwarding storage/sync actions via `chrome.runtime.sendMessage` to `src/background/index.js` in extension builds, or running the same `createSyncService` against `localStorage` in web development/demo builds.
- `src/newtab/sync/presentation.js` & `SyncStatus.vue`: Real-phase UI state mapping (Read → Merge → Write → Apply) without fake percentage bars.

---

## Remote Layout & Data Partitioning / 远程目录与数据分层

### Per-device storage in `tavre-sync/`

Each device writes **only** to its own file:

```text
<webdav-host>/tavre-sync/
  device-<deviceId>.json
  tavre-sync.json   # Legacy single-file backup (read-only seed when no device-*.json exists yet)
```

Because each device owns its own file, two devices never overwrite one another's upload, and WebDAV servers without `ETag` or `If-Match` locks work reliably. Connection tests write and delete a temporary `connection-<uuid>.json` probe file; ordinary syncs do not create probe files.

每台设备**只写入自己专属的** `device-<deviceId>.json` 文件，并通过 `PROPFIND Depth: 1` 读取同一目录下的其他设备文件；因此不依赖服务器支持 `ETag`、条件请求或文件锁。仅在**测试连接**时会创建并立即删除临时探测文件 `connection-<uuid>.json`。

### Shared (`WEBDAV_SYNC_KEYS`) vs. Local-Only (`LOCAL_ONLY_KEYS`)

- **Synced (`WEBDAV_SYNC_KEYS`)**:
  - `workspaces` (canonical workspace metadata, deletion tombstones, bookmark coordinates/sizes, widget items & props)
  - `workspaceSettings` (shared grid density only; `activeWorkspaceId` stays local)
  - `pinnedBookmarks` (normalized URL/title/bookmarkKey without device-specific numeric Chrome `id`)
  - `settings` (theme tint, wallpaper, globe starting city, language, search engine URL, link behavior, Dock visibility, new tab elements, favicon provider)
  - `translationConfig` (**includes endpoint URL, model name, custom prompt, default languages, and configured translation API key**)
  - `theme` (`light`, `dark`, `auto`)
- **Never Synced (`LOCAL_ONLY_KEYS`)**:
  - `webdavConfig` (WebDAV server URL, username, password, auto-sync toggle)
  - `webdavSyncState` (device UUID, logical counter, clocks vector, pending dirty state, bounded conflicts)

> **Security & Plaintext Disclosure / 明文存储说明**
> Synced documents written to `<webdav-host>/tavre-sync/device-<id>.json` are stored as **plaintext JSON (Protocol v5)** and **include translation API keys (`translationConfig`)** so you do not need to re-enter keys on every device. Your WebDAV credentials (`webdavConfig`) remain strictly local on each device. Always connect to an `https://` WebDAV endpoint under your control.

---

## Reconciliation & Conflict Rules / 冲突合并与恢复机制

1. **Logical clocks, not wall-clock time**: User edits increment a monotonic logical counter keyed by `(counter, deviceId)` version vectors. Computer clock skew never decides winners.
2. **Whole-workspace units**: Each workspace (`workspace:<id>`) is reconciled atomically — bookmark coordinates from two divergent layouts are never spliced together, preventing overlapping tiles. Responsive/packed viewport coordinates are derived solely at render time and never synced.
   - A cross-workspace transfer marks both changed layout revisions with `move`. A metadata-only change records its last observed layout vector in `layout`. A concurrent rename can keep its name alongside the full transferred grid. A competing layout remains recoverable in history. A later causal revision or a deletion still takes precedence.
   - When a 4.4.1 peer normalizes an unchanged revision, the copy with a known landscape wins the tie. Update all clients before editing the same workspace on an older device.
3. **Field-level settings merge**: `settings:*` and `translationConfig:*` compare per field so changing language on Device A and hiding the Dock on Device B both survive cleanly. The three new tab switches use independent fields (`showLogo`, `showWallpaperButton`, `showActionBar`). A missing field means visible. The `orbitCity` preference stores the starting city ID for Explore Earth. Camera angles and time offsets are transient. The `lakeLight` preference is a number from 0 to 100 or `auto`, which follows each device’s local time. Audio playback, focus sessions and uploaded image files remain local.
4. **Placeholder Daily workspaces**: Empty default `Daily` canvases on newly installed devices are flagged `isPlaceholder: true` and excluded until edited, so connecting a fresh browser cleanly adopts existing cloud workspaces instead of adding blank duplicates.
5. **Tombstones & deletion precedence**: Deleted workspaces retain deletion tombstones (`deletedAt`) to prevent stale offline devices from resurrecting removed workspaces. In a concurrent edit-vs-delete conflict, deletion wins and the edited layout snapshot is preserved in conflict history.
6. **Bounded conflict history**: Discarded concurrent edits are stored in `conflicts` (deterministically capped at **`MAX_CONFLICT_HISTORY = 20`** entries across all devices so remote files and local storage never grow unbounded). Restoring any entry in **Settings → WebDAV Sync → Conflict history** writes a fresh logical revision and syncs to other devices.

---

## Verification & Server Compatibility / 验证与服务兼容性

- **Minimum WebDAV methods required**: `MKCOL` (directory setup), `PROPFIND` (`Depth: 1` directory listing returning XML `<multistatus>` with `<href>`), `GET`, `PUT`, and `DELETE` (connection probe cleanup only).
- **Compatible servers**: Nextcloud, OwnCloud, Nutstore (坚果云), Synology WebDAV Server, Caddy WebDAV, Nginx WebDAV modules, and any standard RFC 4918 server.
- **Automated coverage**:
  - Unit tests (`tests/sync.test.js`, `tests/webdav.test.js`, `tests/sync-presentation.test.js`, `tests/workspace-sync.test.js`): cover first-time onboarding, offline/restart recovery, clock skew, stale tab edits, delete-vs-edit conflicts, unbounded conflict capping (`MAX_CONFLICT_HISTORY`), concurrent manual+auto trigger coalescing, malformed remote files, and XML namespace parsing.
  - Extension E2E (`tests/e2e/extension.spec.js`): spins up two temporary Chrome extension profiles against a synthetic no-ETag WebDAV server to verify background alarms, multi-device convergence, offline UX, conflict restoration, and permission checks.
