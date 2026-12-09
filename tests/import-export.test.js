import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorkspaceFromFolder,
  buildLocalBackup,
  collectImportableFolders,
  parseLocalBackup,
  mergeImportedTranslationConfig,
} from '../src/newtab/workspace/importExport.js';
test('folder import deduplicates and respects blocked cells and cap', () => {
  const children = Array.from({ length: 50 }, (_, i) => ({ url: `https://example.com/${i}` }));
  children.push({ url: 'https://example.com/0#fragment' }, { url: 'javascript:bad' });
  const result = buildWorkspaceFromFolder({
    folder: { title: 'Links', children },
    isBlocked: ({ x, y }) => x === 0 && y === 0,
  });
  assert.equal(result.importedCount, 48);
  assert.equal(result.skippedCount, 2);
  assert.equal(result.truncatedCount, 2);
  assert.equal(result.workspaceSettings.activeWorkspaceId, result.workspace.id);
  assert.ok(result.workspace.items.every((item) => item.x !== 0 || item.y !== 0));
  assert.equal(buildWorkspaceFromFolder({ folder: { children: [] } }).workspace, null);
});
test('backups allowlist and remove credentials on export and import', () => {
  const backup = buildLocalBackup({
    webdavConfig: { password: 'secret' },
    translationConfig: { apiKey: 'secret', deeplx: { apiKey: 'secret' }, services: [{ apiKey: 'secret' }] },
  });
  assert.equal(backup.data.webdavConfig, undefined);
  assert.equal(backup.data.translationConfig.apiKey, '');
  assert.equal(backup.data.translationConfig.deeplx.apiKey, '');
  assert.equal(parseLocalBackup(backup).data.translationConfig.apiKey, '');
  assert.throws(() => parseLocalBackup('{'), /backupInvalidFile/);
});

test('backup clones proxy-backed values without mutating the source', () => {
  const config = new Proxy({ baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: 'secret' }, {});
  const result = buildLocalBackup({ translationConfig: config, webdavSyncState: { secret: true } });
  assert.equal(result.data.translationConfig.apiKey, '');
  assert.equal(config.apiKey, 'secret');
  assert.equal(result.data.webdavSyncState, undefined);
});

test('imported translation config retains existing local API key when redacted', () => {
  const current = { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: 'local-key' };
  const imported = { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: '' };
  const merged = mergeImportedTranslationConfig(imported, current);
  assert.equal(merged.baseUrl, 'https://api.deepseek.com/v1');
  assert.equal(merged.model, 'deepseek-chat');
  assert.equal(merged.apiKey, 'local-key');
});

test('nested folder import preserves traversal order and deduplicates across folders', () => {
  const folder = {
    children: [
      { title: 'A', url: 'https://example.com/a' },
      {
        title: 'Folder',
        children: [
          { title: 'B', url: 'https://example.com/b' },
          { children: [{ url: 'https://example.com/a#duplicate' }, { title: 'C', url: 'https://example.com/c' }] },
        ],
      },
    ],
  };
  const result = buildWorkspaceFromFolder({ folder });
  assert.equal(result.importedCount, 3);
  assert.equal(result.skippedCount, 1);
  assert.deepEqual(
    result.workspace.items.map((item) => item.cachedUrl),
    ['https://example.com/a', 'https://example.com/b', 'https://example.com/c']
  );
});

test('backup rejects incompatible or unrecognized data', () => {
  for (const value of [
    [],
    { format: 'other', version: 1, data: { translationConfig: {} } },
    { format: 'tavre-backup', version: 2, data: { translationConfig: {} } },
    { format: 'tavre-backup', version: 1, data: {} },
    { format: 'tavre-backup', version: 1, data: { unknown: true } },
  ]) {
    assert.throws(() => parseLocalBackup(value), /backupInvalidFile/);
  }
});

test('folder import places bookmarks in reading order and disambiguates duplicate names', () => {
  const folder = {
    title: 'Engineering',
    children: [
      { url: 'https://example.com/1' },
      { url: 'https://example.com/2' },
      { url: 'https://example.com/3' },
      { url: 'https://example.com/4' },
    ],
  };
  const result = buildWorkspaceFromFolder({
    folder,
    existingWorkspaces: [{ id: 'ws-1', name: 'Engineering', items: [], order: 0 }],
    maxCols: 4,
    maxRows: 3,
    isBlocked: ({ x, y }) => y === 0 && (x === 0 || x === 1),
  });
  assert.equal(result.workspace.name, 'Engineering 2');
  assert.deepEqual(
    result.workspace.items.map((item) => [item.x, item.y]),
    [
      [2, 0],
      [3, 0],
      [0, 1],
      [1, 1],
    ]
  );
});

test('backup opt-in plaintext mode exports translation API keys while never exposing WebDAV credentials', () => {
  const source = {
    webdavConfig: { host: 'https://dav.example.com', username: 'alice', password: 'dav-secret' },
    webdavSyncState: { dirty: true },
    translationConfig: {
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      apiKey: 'sk-plain',
    },
  };

  const withSecrets = buildLocalBackup(source, { includeSecrets: true });
  assert.equal(withSecrets.data.webdavConfig, undefined);
  assert.equal(withSecrets.data.webdavSyncState, undefined);
  assert.equal(withSecrets.data.translationConfig.apiKey, 'sk-plain');

  const parsed = parseLocalBackup(JSON.stringify(withSecrets));
  assert.equal(parsed.data.webdavConfig, undefined);
  assert.equal(parsed.data.translationConfig.apiKey, 'sk-plain');

  const merged = mergeImportedTranslationConfig(parsed.data.translationConfig, {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    apiKey: 'old-key',
  });
  assert.equal(merged.apiKey, 'sk-plain');
});

test('collectImportableFolders flattens nested folders with eligible links and skips empty folders', () => {
  const tree = [
    {
      id: '1',
      title: 'Bookmarks Bar',
      children: [
        { id: 'b1', title: 'Vue', url: 'https://vuejs.org/' },
        {
          id: '10',
          title: 'Engineering',
          children: [
            { id: 'b2', title: 'Node', url: 'https://nodejs.org/' },
            { id: 'b3', title: 'Invalid', url: 'javascript:void(0)' },
          ],
        },
        { id: '11', title: 'Empty Folder', children: [] },
      ],
    },
  ];
  const folders = collectImportableFolders(tree);
  assert.deepEqual(
    folders.map((entry) => ({
      id: entry.id,
      title: entry.title,
      pathLabel: entry.pathLabel,
      count: entry.eligibleCount,
    })),
    [
      { id: '1', title: 'Bookmarks Bar', pathLabel: '', count: 2 },
      { id: '10', title: 'Engineering', pathLabel: 'Bookmarks Bar', count: 1 },
    ]
  );
});
