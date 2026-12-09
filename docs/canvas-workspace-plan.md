# Tavre — Canvas Workspace Development Standard

## 1. Product Positioning

**Tavre** is a spatial browser workspace for the New Tab page:

- **Canvas-only architecture**: One canonical grid where bookmarks (`1×1` icon or `2×1` wide) and built-in widgets (`2×1` wide or `2×2` large) have stable coordinates.
- **Scale First, Pack Fallback**: Fits strictly within a single viewport height and width without vertical or horizontal scrollbars. Continuous scaling (`1.0` down to `0.8`) adapts across both width and height; below `0.8`, a temporary packed layout is derived for rendering without mutating saved coordinates.
- **Centered Search**: Search sits in the center of the surrounding Canvas inside a measured, non-droppable reserved region.
- **Liquid Glass UI**: A unified translucent material system (`src/newtab/style/glass.less`) with native controls (`GlassSelect`, `GlassSwitch`, `GlassSlider`, `GlassInput`, `GlassButton`, `GlassToast`), rim refraction (`v-glass-lens`), and pointer light response.
- **Local-first & WebDAV Sync**: No account required. Optional WebDAV sync backs up preferences, pinned bookmarks, canonical workspaces (including widgets), translation config, and theme to independently owned device files in `tavre-sync/` using whole-workspace snapshots, causal device revisions, and recoverable conflict history (including deletion tombstones). Basic WebDAV listing/read/write is sufficient; ETag and conditional writes are not required.

### Local customization and portability

- **Live Desk (`src/newtab/tabs/`)**: Uses `permissions: ["tabs"]` strictly locally for exact normalized URL (`normalizeStrictTabUrl`) Live Presence dots on Canvas/Dock/Search (focusing existing tabs instead of spawning duplicates, never colliding parent/child routes or distinct queries), an Open Tabs toolbar pill (`LiveTabsPopover.vue`) with one-click duplicate closing and Sweep into a staging workspace (`isStaging`, `sweptAt`, syncable via WebDAV without polluting Chrome bookmarks), plus Smart Resume ("Open unopened links") and workspace promotion.
- **Unified Command Bar**: `BookmarkSearch.vue` searches live open tabs, workspaces, and bookmarks (with folder-path tokens and dependency-free `Intl.Collator` pinyin/word initial matching via `pinyin.js` & `search.js`), and supports `>` built-in commands.
- Five curated ambient presets (Default, Fjord, Dune, Sage, Prism) support light and dark modes in **Settings → Appearance**. Local image uploads are stored in IndexedDB (`tavre-wallpapers`) with blur and dim controls; wallpapers use no remote image URLs.
- Favicon icons default to **Default Icons** (local circular letter monograms making zero external requests). Users can optionally switch to Google Favicon or `favicon.im` in **Settings → General**.
- Bookmark folder → workspace import is surfaced from the top workspace switcher (`FolderImportDialog.vue`), workspace/canvas context menus, and the Bookmark Library drawer (landing banner, folder top bar, and inline folder rows). It uses the existing `bookmarks` permission, imports up to 48 items, and respects Search's reserved grid cells.
- **Settings → Backup** provides local JSON export and import using the `WEBDAV_SYNC_KEYS` allowlist. WebDAV credentials are never exported; translation API keys are redacted by default with an explicit opt-in switch (`Include translation API keys`) to include them in plaintext when desired. WebDAV sync stores plaintext JSON on the user's server (including `translationConfig` API keys) while keeping WebDAV login credentials strictly on-device.
- Translation uses a single user-configured OpenAI-compatible Chat Completions endpoint (`baseUrl`, `model`, optional `apiKey`, `systemPrompt`, default source/target languages) with `{{sourceLang}}` and `{{targetLang}}` prompt variables.
- `npm run build:demo` creates a deployable static bundle in `dist-demo/` with synthetic demo bookmarks and `localStorage` persistence.

## 2. Module Boundaries

- `src/newtab/workspace/`: Canonical workspace model (`workspace.js`), reactive state (`useWorkspaces.js`), pure geometry & pointer inversion (`layout.js`), schema normalization & LWW merge (`migration.js`), folder & backup portability (`importExport.js`, `FolderImportDialog.vue`), and board/tile components.
- `src/newtab/bookmarks/`: Bookmark tree flattening with folder paths, dependency-free Chinese pinyin/word initial matching (`pinyin.js`), unified Search ranking (`search.js`), centered Search (`BookmarkSearch.vue`), reference resolution, and virtualized Bookmark Library drawer (`demo.js` provides synthetic bookmarks and workspaces for `npm run dev`).
- `src/newtab/tabs/`: Strict URL normalization, duplicate/sweep/resume selection (`liveTabs.js`), reactive Chrome/demo tab state (`useLiveTabs.js`), and top-center Live Tabs popover (`LiveTabsPopover.vue`).
- `src/newtab/dock/`: Bottom Dock layout metrics, magnification, and `+N` overflow popover.
- `src/newtab/widgets/`: Built-in widget registry (`registry.js`), World Time (`WorldClockWidget.vue`), Timestamp (`TimestampWidget.vue`), Countdown (`CountdownWidget.vue`), and property configuration dialog (`WidgetConfigDialog.vue`).
- `src/newtab/settings/`: Settings container (`SettingsDialog.vue`), General (`GeneralSettings.vue`), Appearance (`AppearanceSettings.vue`, `WallpaperSettings.vue`), Backup (`LocalBackupCard.vue`), WebDAV Sync (`WebDavSyncSettings.vue`), Translation (`TranslationSettings.vue`), Widgets (`WidgetsSettings.vue`), and About (`AboutTab.vue`).
- `src/newtab/sync/`: Page storage client (`storage.js`), WebDAV allowlist (`policy.js`), pure version reconciliation (`protocol.js`), background-owned synchronization service (`service.js`), and sync feedback (`SyncStatus.vue`). See `docs/webdav-sync.md` for protocol and recovery behavior.
- `src/newtab/shared/`: App shell, Liquid Glass directives/tokens, favicon multi-tier cache (`tavre-favicons` in IndexedDB), and native glass UI controls.

## 3. Invariants

1. Never persist derived responsive or packed coordinates back into user storage.
2. Never allow horizontal or vertical page/board/Dock scrollbars.
3. Keep English (`en`), Chinese (`zh`), and Japanese (`ja`) locale dictionaries in sync (`src/newtab/locales/index.js`).
4. Respect `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast: more`, and `forced-colors: active`.

Tavre targets Chrome / Chromium Manifest V3 and declares no install-time `host_permissions`. HTTP and HTTPS `optional_host_permissions` (`["https://*/*", "http://*/*"]`) are requested per origin strictly through a user gesture for user-configured WebDAV and translation endpoints.
