import test from 'node:test';
import assert from 'node:assert/strict';
import { planTransfer } from '../src/newtab/workspace/transfer.js';
import { mergeDeviceDocuments } from '../src/newtab/sync/protocol.js';
import { createDav, createDevice, connect, remoteUrl, workspace } from './sync-fixtures.js';
import { createWidgetItem } from '../src/newtab/widgets/registry.js';

const document = (dav) =>
  JSON.parse([...dav.files].filter(([url]) => /\/device-[^/]+\.json$/.test(url)).at(-1)[1].text);

test('first sync adopts cloud on an empty device and preserves local view state and credentials', async () => {
  const dav = createDav();
  const a = createDevice(dav, 'A', { settings: { language: 'zh', hideDock: true } });
  await connect(a);
  await a.service.synchronize();
  const uploaded = document(dav);
  assert.equal(uploaded.version, 5);
  assert.ok(!JSON.stringify(uploaded).includes('synthetic-password'));
  assert.ok(!('bookmarkId' in uploaded.data.workspaces[0].items[0]));
  assert.ok(!('activeWorkspaceId' in uploaded.data.workspaceSettings));
  const b = createDevice(dav, 'B', { schemaVersion: 0, workspaces: undefined, workspaceSettings: undefined });
  await connect(b);
  assert.equal(b.config.workspaces[0].isPlaceholder, true);
  await b.service.synchronize();
  assert.equal(b.config.workspaces.length, 1);
  assert.equal(b.config.workspaces[0].id, 'w');
  assert.equal(b.config.workspaceSettings.activeWorkspaceId, 'w');
  assert.equal(b.config.settings.language, 'zh');
  assert.equal(b.config.settings.hideDock, true);
  assert.equal(b.config.webdavConfig.password, 'synthetic-password');
});

test('offline edits on different workspaces and preference fields survive restart and converge', async () => {
  const dav = createDav();
  const initial = {
    workspaces: [workspace('w'), workspace('other', { order: 1, isDefault: false })],
    settings: { language: 'en', hideDock: false },
  };
  const a = createDevice(dav, 'A', initial),
    b = createDevice(dav, 'B', initial);
  await connect(a);
  await connect(b);
  await a.service.synchronize();
  await b.service.synchronize();
  await a.service.set(
    'workspaces',
    a.config.workspaces.map((w) => (w.id === 'w' ? { ...w, name: 'A edited', updatedAt: 20 } : w))
  );
  await b.service.set(
    'workspaces',
    b.config.workspaces.map((w) => (w.id === 'other' ? { ...w, name: 'B edited', updatedAt: 30 } : w))
  );
  await a.service.set('settings', { ...a.config.settings, language: 'ja' });
  await b.service.set('settings', { ...b.config.settings, hideDock: true });
  dav.offline = true;
  await assert.rejects(a.service.synchronize());
  assert.equal(a.config.webdavSyncState.dirty, true);
  a.restart();
  dav.offline = false;
  await a.service.synchronize();
  await b.service.synchronize();
  await a.service.synchronize();
  for (const d of [a, b]) {
    assert.deepEqual(
      d.config.workspaces.map((w) => w.name),
      ['A edited', 'B edited']
    );
    assert.equal(d.config.settings.language, 'ja');
    assert.equal(d.config.settings.hideDock, true);
    assert.equal(d.config.webdavSyncState.dirty, false);
  }
});

test('simultaneous layout edits converge and the losing snapshot can be restored and synced', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A'),
    b = createDevice(dav, 'B');
  await connect(a);
  await connect(b);
  await a.service.synchronize();
  await b.service.synchronize();
  await a.service.set('workspaces', [
    workspace('w', {
      updatedAt: 99999999999,
      items: [createWidgetItem('timestamp', { instanceId: 'clock', x: 3, y: 1, size: 'large' })],
    }),
  ]);
  await b.service.set('workspaces', [
    workspace('w', { updatedAt: 2, items: [createWidgetItem('timestamp', { instanceId: 'clock', x: 7, y: 2 })] }),
  ]);
  await a.service.synchronize();
  await b.service.synchronize();
  await a.service.synchronize();
  assert.deepEqual(a.config.workspaces, b.config.workspaces);
  assert.equal(a.config.webdavSyncState.conflicts.length, 1);
  const lost = a.config.webdavSyncState.conflicts[0];
  assert.equal(lost.value.items[0].x, 3);
  await a.service.restore(lost.id);
  await a.service.synchronize();
  await b.service.synchronize();
  assert.equal(b.config.workspaces[0].items[0].x, 3);
  assert.equal(b.config.workspaces[0].items[0].size, 'large');
});

test('deletion wins over concurrent editing and remains deleted when an old device returns', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A'),
    b = createDevice(dav, 'B'),
    old = createDevice(dav, 'old');
  for (const d of [a, b, old]) {
    await connect(d);
    await d.service.synchronize();
  }
  await a.service.set('workspaces', [
    workspace('w', { updatedAt: 10, deletedAt: 10 }),
    workspace('new', { updatedAt: 10 }),
  ]);
  await b.service.set('workspaces', [workspace('w', { updatedAt: 20, name: 'Concurrent edit' })]);
  await a.service.synchronize();
  await b.service.synchronize();
  await old.service.synchronize();
  assert.equal(old.config.workspaces.find((w) => w.id === 'w').deletedAt, 10);
  assert.ok(b.config.webdavSyncState.conflicts.some((c) => c.value?.name === 'Concurrent edit'));
});

test('simultaneous device writes preserve both workspaces without conditional requests', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A'),
    b = createDevice(dav, 'B');
  await connect(a);
  await connect(b);
  await a.service.synchronize();
  await b.service.synchronize();
  await a.service.set('workspaces', [...a.config.workspaces, workspace('a-new')]);
  await b.service.set('workspaces', [...b.config.workspaces, workspace('b-new')]);
  let raced = false;
  dav.hook = async ({ method, url }) => {
    if (!raced && method === 'PUT' && /\/device-/.test(url)) {
      raced = true;
      dav.hook = null;
      await b.service.synchronize();
    }
  };
  await a.service.synchronize();
  assert.ok(raced);
  await b.service.synchronize();
  await a.service.synchronize();
  assert.deepEqual(
    document(dav)
      .data.workspaces.map((w) => w.id)
      .sort(),
    ['a-new', 'b-new', 'w']
  );
  assert.ok(
    dav.calls
      .filter((c) => c.method === 'PUT' && /\/device-/.test(c.url))
      .every((c) => !c.headers['If-Match'] && !c.headers['If-None-Match'])
  );
});

test('edits saved while upload is in flight stay dirty and survive the next sync', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A');
  await connect(a);
  await a.service.synchronize();
  await a.service.set('settings', { language: 'zh' });
  dav.hook = async ({ method, url }) => {
    if (method === 'PUT' && /\/device-/.test(url)) {
      dav.hook = null;
      await a.service.set('settings', { language: 'ja' });
    }
  };
  await a.service.synchronize();
  assert.equal(a.config.settings.language, 'ja');
  assert.equal(a.config.webdavSyncState.dirty, true);
  await a.service.synchronize();
  assert.equal(document(dav).data.settings.language, 'ja');
  assert.equal(a.config.webdavSyncState.dirty, false);
});

test('a normal WebDAV server without ETags or conditional writes supports synchronization', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A'),
    b = createDevice(dav, 'B', { schemaVersion: 0, workspaces: undefined, workspaceSettings: undefined });
  dav.unsafe = true;
  dav.noEtag = true;
  await connect(a);
  await connect(b);
  await a.service.testConnection();
  await a.service.synchronize();
  await b.service.synchronize();
  assert.equal(b.config.workspaces[0].items[0].x, 1);
  assert.equal(a.config.webdavSyncState.lastSyncResult, 'success');
  const writes = dav.calls.filter((c) => c.method === 'PUT');
  assert.ok(writes.length >= 3);
  assert.ok(writes.every((c) => !c.headers['If-Match'] && !c.headers['If-None-Match']));
  assert.equal(
    new Set(dav.calls.filter((c) => c.method === 'PUT' && /\/device-/.test(c.url)).map((c) => c.url)).size,
    2
  );
});

test('invalid remote data and failed reads leave local content intact', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A');
  await connect(a);
  const before = structuredClone(a.config.workspaces);
  dav.files.set(remoteUrl, { text: '{}', etag: '"bad"' });
  await assert.rejects(a.service.synchronize(), /syncInvalidFile/);
  assert.deepEqual(a.config.workspaces, before);
  a.failRead = true;
  await assert.rejects(a.service.getMany(['workspaces']), /read failed/);
  assert.deepEqual(a.config.workspaces, before);
});

test('unchanged syncs do not write and a selected workspace never changes another device view', async () => {
  const dav = createDav();
  const a = createDevice(dav, 'A', {
    workspaces: [workspace('w'), workspace('other', { order: 1, isDefault: false })],
  });
  await connect(a);
  await a.service.synchronize();
  const before = dav.calls.filter((c) => c.method === 'PUT').length;
  await a.service.set('workspaceSettings', { activeWorkspaceId: 'other', updatedAt: 99999 });
  await a.service.synchronize();
  assert.equal(a.config.workspaceSettings.activeWorkspaceId, 'other');
  assert.equal(dav.calls.filter((c) => c.method === 'PUT').length, before);
});

test('stale tabs preserve unrelated changes and real edits work after a remote clock jumps forward', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A', {
      workspaces: [workspace('w', { updatedAt: 9999999999999 }), workspace('other', { order: 1, isDefault: false })],
      settings: { language: 'en', hideDock: false },
    });
  await connect(a);
  await a.service.synchronize();
  const base = structuredClone(a.config.workspaces);
  await a.service.set(
    'workspaces',
    base.map((w) => (w.id === 'other' ? { ...w, name: 'Fresh change' } : w)),
    { base }
  );
  await a.service.set(
    'workspaces',
    base.map((w) => (w.id === 'w' ? { ...w, updatedAt: 2, name: 'Intentional edit' } : w)),
    { base }
  );
  assert.deepEqual(
    a.config.workspaces.map((w) => w.name),
    ['Intentional edit', 'Fresh change']
  );
  await a.service.set('settings', { language: 'zh', hideDock: false }, { base: { language: 'en', hideDock: false } });
  await a.service.set('settings', { language: 'en', hideDock: true }, { base: { language: 'en', hideDock: false } });
  assert.deepEqual(a.config.settings, { language: 'zh', hideDock: true });
  await a.service.synchronize();
  assert.equal(document(dav).data.workspaces[0].name, 'Intentional edit');
});

test('a stale tab editing the same workspace preserves the overwritten version in history', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A');
  await connect(a);
  await a.service.synchronize();
  const base = structuredClone(a.config.workspaces);
  await a.service.set('workspaces', [workspace('w', { name: 'First tab' })], { base });
  await a.service.set('workspaces', [workspace('w', { name: 'Second tab' })], { base });
  assert.equal(a.config.workspaces[0].name, 'Second tab');
  assert.ok(a.config.webdavSyncState.conflicts.some((c) => c.value?.name === 'First tab'));
});

test('preference conflicts can be restored without overwriting unrelated local settings', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A', { settings: { language: 'en', hideDock: false } }),
    b = createDevice(dav, 'B', { settings: { language: 'en', hideDock: false } });
  await connect(a);
  await connect(b);
  await a.service.synchronize();
  await b.service.synchronize();
  await a.service.set('settings', { language: 'zh', hideDock: true });
  await b.service.set('settings', { language: 'ja', hideDock: false });
  await a.service.synchronize();
  await b.service.synchronize();
  const conflict = b.config.webdavSyncState.conflicts.find((c) => c.key === 'settings:language');
  await b.service.restore(conflict.id);
  assert.equal(b.config.settings.language, 'zh');
  assert.equal(b.config.settings.hideDock, true);
});

test('a lost upload acknowledgement recovers on retry without discarding the saved local version', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A');
  await connect(a);
  await a.service.synchronize();
  await a.service.set('settings', { language: 'zh' });
  const request = dav.request.bind(dav);
  let failOnce = true;
  dav.request = async (input) => {
    const response = await request(input);
    if (failOnce && input.method === 'PUT' && /\/device-/.test(input.url)) {
      failOnce = false;
      throw new Error('lost acknowledgement');
    }
    return response;
  };
  await assert.rejects(a.service.synchronize(), /syncNetworkError/);
  assert.equal(a.config.webdavSyncState.dirty, true);
  a.restart();
  await a.service.synchronize();
  assert.equal(a.config.settings.language, 'zh');
  assert.equal(a.config.webdavSyncState.dirty, false);
});

test('an existing backup seeds device files while malformed peer documents never replace local data', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A');
  dav.seed(remoteUrl, {
    app: 'Tavre',
    version: 3,
    data: { schemaVersion: 3, workspaces: [workspace('w', { name: 'Legacy' })] },
  });
  await connect(a);
  await a.service.synchronize();
  assert.equal(a.config.workspaces[0].name, 'Legacy');
  assert.equal(document(dav).version, 5);
  for (const corrupt of [
    { version: 99, data: { workspaces: [workspace()] } },
    { version: 4, data: { workspaces: [workspace()] }, clocks: { 'workspace:w': null } },
    {
      version: 4,
      data: { workspaces: [workspace()] },
      conflicts: [{ id: 'fake', key: 'webdavConfig', value: { password: 'not-allowed' } }],
    },
  ]) {
    const peerUrl = [...dav.files.keys()].find((url) => /\/device-/.test(url));
    dav.seed(peerUrl, corrupt);
    await assert.rejects(a.service.synchronize(), /syncInvalidFile/);
    assert.equal(a.config.workspaces[0].name, 'Legacy');
    assert.equal(a.config.webdavConfig.password, 'synthetic-password');
  }
});

test('a recreated background clears interrupted progress without dropping pending edits', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A', { webdavSyncState: { dirty: true, phase: 'write', lastSyncResult: 'syncing' } });
  const status = await a.service.getStatus();
  assert.equal(status.state.phase, null);
  assert.equal(status.state.lastSyncResult, 'pending');
  assert.equal(status.state.dirty, true);
});

test('device-specific bookmark names and IDs cannot cause endless automatic uploads', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A'),
    b = createDevice(dav, 'B');
  a.bookmarks = [{ id: 'a', title: 'Local title A', url: 'https://example.org/' }];
  b.bookmarks = [{ id: 'b', title: 'Local title B', url: 'https://example.org/' }];
  await connect(a);
  await connect(b);
  await a.service.synchronize();
  await b.service.synchronize();
  const before = dav.calls.filter((c) => c.method === 'PUT').length;
  await a.service.synchronize();
  await b.service.synchronize();
  await a.service.synchronize();
  assert.equal(dav.calls.filter((c) => c.method === 'PUT').length, before);
  assert.equal(document(dav).data.workspaces[0].items[0].cachedTitle, 'Example');
});

test('restoring a concurrently deleted workspace survives all remaining device snapshots', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A'),
    b = createDevice(dav, 'B');
  dav.noEtag = true;
  await connect(a);
  await connect(b);
  await a.service.synchronize();
  await b.service.synchronize();
  await a.service.set('workspaces', [workspace('w', { updatedAt: 10, deletedAt: 10 }), workspace('other')]);
  await b.service.set('workspaces', [workspace('w', { updatedAt: 20, name: 'Edited while offline' })]);
  await a.service.synchronize();
  await b.service.synchronize();
  await a.service.synchronize();
  const alternative = a.config.webdavSyncState.conflicts.find((c) => c.key === 'workspace:w' && !c.value?.deletedAt);
  assert.ok(alternative);
  await a.service.restore(alternative.id);
  await a.service.synchronize();
  await b.service.synchronize();
  await a.service.synchronize();
  for (const device of [a, b]) {
    assert.equal(device.config.workspaces.find((w) => w.id === 'w').deletedAt, null);
    assert.equal(device.config.workspaces.find((w) => w.id === 'w').name, 'Edited while offline');
  }
});

test('normal sequential editing does not create conflict history or redundant uploads', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A'),
    b = createDevice(dav, 'B');
  await connect(a);
  await connect(b);
  await a.service.synchronize();
  await b.service.synchronize();
  for (const [writer, reader, title] of [
    [a, b, 'First'],
    [b, a, 'Second'],
    [a, b, 'Third'],
  ]) {
    await writer.service.set(
      'workspaces',
      writer.config.workspaces.map((w) => ({ ...w, name: title }))
    );
    await writer.service.synchronize();
    await reader.service.synchronize();
    assert.equal(reader.config.workspaces[0].name, title);
    assert.equal(reader.config.webdavSyncState.conflicts.length, 0);
  }
  const writes = dav.calls.filter((c) => c.method === 'PUT').length;
  await a.service.synchronize();
  await b.service.synchronize();
  assert.equal(dav.calls.filter((c) => c.method === 'PUT').length, writes);
});

test('a deleted Daily record does not keep successful syncs pending', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A', {
      workspaces: [
        workspace('daily', { order: 0 }),
        workspace('deleted-daily', { order: 1, isDefault: false, updatedAt: 20, deletedAt: 20 }),
      ],
    });
  await connect(a);
  await a.service.synchronize();
  assert.equal(a.config.webdavSyncState.dirty, false, 'a completed sync must acknowledge the canonical workspace list');
  assert.equal(a.config.webdavSyncState.lastSyncResult, 'success');
  const writes = dav.calls.filter((c) => c.method === 'PUT').length;
  const scheduled = a.schedules.length;
  for (let i = 0; i < 3; i++) await a.service.synchronize();
  assert.equal(a.schedules.length, scheduled, 'an unchanged sync must not schedule itself again');
  assert.equal(dav.calls.filter((c) => c.method === 'PUT').length, writes);
  assert.equal(a.config.workspaces.find((w) => w.id === 'deleted-daily').deletedAt, 20);
});

test('workspace order collisions converge without rescheduling or creating normalization conflicts', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A'),
    b = createDevice(dav, 'B');
  await connect(a);
  await connect(b);
  await a.service.synchronize();
  await b.service.synchronize();
  await a.service.set('workspaces', [...a.config.workspaces, workspace('a-new', { order: 1, isDefault: false })]);
  await b.service.set('workspaces', [...b.config.workspaces, workspace('b-new', { order: 1, isDefault: false })]);
  for (let i = 0; i < 3; i++) {
    await a.service.synchronize();
    await b.service.synchronize();
  }
  for (const device of [a, b]) {
    assert.equal(device.config.webdavSyncState.dirty, false);
    assert.equal(device.config.webdavSyncState.lastSyncResult, 'success');
    assert.equal(device.config.webdavSyncState.conflicts.length, 0);
    assert.deepEqual(
      device.config.workspaces.map((w) => w.order),
      [0, 1, 2]
    );
  }
  const writes = dav.calls.filter((c) => c.method === 'PUT').length;
  await a.service.synchronize();
  await b.service.synchronize();
  assert.equal(dav.calls.filter((c) => c.method === 'PUT').length, writes);
});

test('missing WebDAV permission is actionable and does not schedule a retry', async () => {
  const dav = createDav();
  const device = createDevice(dav, 'permission');
  await connect(device);
  device.schedules.length = 0;
  dav.request = async () => ({ permissionDenied: true });
  await assert.rejects(device.service.synchronize(), /syncPermissionRequired/);
  assert.equal(device.config.webdavSyncState.lastSyncMessageKey, 'syncPermissionRequired');
  assert.equal(device.config.webdavSyncState.retryAt, null);
  assert.equal(device.schedules.length, 0);
  await device.service.markPermissionRequired();
  assert.equal(device.config.webdavSyncState.lastSyncResult, 'error');
  assert.equal(device.config.webdavSyncState.lastSyncMessageKey, 'syncPermissionRequired');
  assert.equal(device.config.webdavSyncState.retryAt, null);
});

test('conflict history is bounded to MAX_CONFLICT_HISTORY and stays identical across devices', async () => {
  const { MAX_CONFLICT_HISTORY } = await import('../src/newtab/sync/protocol.js');
  const dav = createDav(),
    a = createDevice(dav, 'A'),
    b = createDevice(dav, 'B');
  await connect(a);
  await connect(b);
  await a.service.synchronize();
  await b.service.synchronize();

  for (let i = 1; i <= MAX_CONFLICT_HISTORY + 5; i += 1) {
    await a.service.set('settings', { ...a.config.settings, searchUrl: `https://a.example/?q=${i}` });
    await b.service.set('settings', { ...b.config.settings, searchUrl: `https://b.example/?q=${i}` });
    await a.service.synchronize();
    await b.service.synchronize();
    await a.service.synchronize();
  }

  assert.equal(a.config.webdavSyncState.conflicts.length, MAX_CONFLICT_HISTORY);
  assert.deepEqual(a.config.webdavSyncState.conflicts, b.config.webdavSyncState.conflicts);
  const putsBefore = dav.calls.filter((c) => c.method === 'PUT').length;
  await a.service.synchronize();
  await b.service.synchronize();
  assert.equal(dav.calls.filter((c) => c.method === 'PUT').length, putsBefore);
});

test('manual synchronize during an in-flight auto sync upgrades lastSyncType and flushes concurrent edits', async () => {
  const dav = createDav(),
    a = createDevice(dav, 'A');
  await connect(a);
  await a.service.synchronize();

  let releaseGet;
  const holdGet = new Promise((resolve) => {
    releaseGet = resolve;
  });
  const baseRequest = dav.request.bind(dav);
  let blocked = false;
  dav.request = async (input) => {
    if (!blocked && input.method === 'PROPFIND') {
      blocked = true;
      await holdGet;
    }
    return baseRequest(input);
  };

  await a.service.set('settings', { ...a.config.settings, hideDock: true });
  const autoRun = a.service.synchronize('auto');
  await new Promise((resolve) => setTimeout(resolve, 10));
  const manualRun = a.service.synchronize('manual');
  await a.service.set('settings', { ...a.config.settings, language: 'zh', hideDock: true });
  releaseGet();

  const [, manualResult] = await Promise.all([autoRun, manualRun]);
  assert.equal(manualResult.lastSyncType, 'sync');
  assert.equal(manualResult.dirty, false);
  assert.equal(a.config.settings.language, 'zh');
  assert.equal(document(dav).data.settings.language, 'zh');
});

test('same revision from a 4.4.1 peer cannot strip a chosen workspace stamp', async () => {
  for (const stamp of ['bay', 'dune', 'grove', 'ice', 'moon', 'summit']) {
    const current = {
      data: { workspaces: [workspace('w', { stamp })] },
      clocks: { 'workspace:w': { counter: 1, deviceId: 'A', vector: { A: 1 } } },
    };
    const legacy = structuredClone(current);
    delete legacy.data.workspaces[0].stamp;
    for (const documents of [
      [current, legacy],
      [legacy, current],
    ]) {
      const merged = mergeDeviceDocuments(documents);
      assert.equal(merged.data.workspaces[0].stamp, stamp);
      assert.deepEqual(merged.conflicts, []);
    }
    legacy.clocks['workspace:w'] = { counter: 2, deviceId: 'B', vector: { A: 1, B: 2 } };
    assert.equal(mergeDeviceDocuments([current, legacy]).data.workspaces[0].stamp, undefined);
  }
});

for (const renamed of ['w', 'target']) {
  test('a concurrent rename of ' + renamed + ' cannot split a cross-workspace move', async () => {
    const dav = createDav();
    const initial = {
      workspaces: [workspace(), workspace('target', { order: 1, isDefault: false, name: 'Work', items: [] })],
    };
    const a = createDevice(dav, 'A', initial),
      b = createDevice(dav, 'B', initial);
    for (const d of [a, b]) {
      await connect(d);
      await d.service.synchronize();
    }
    await a.service.synchronize();
    const moved = planTransfer({
      workspaces: a.config.workspaces,
      targetId: 'target',
      entries: [{ workspaceId: 'w', instanceId: 'link' }],
    });
    await a.service.set('workspaces', moved.workspaces, { base: a.config.workspaces });
    await b.service.set(
      'workspaces',
      b.config.workspaces.map((w) => (w.id === renamed ? { ...w, name: 'Renamed', updatedAt: 40 } : w)),
      { base: b.config.workspaces }
    );
    for (const d of [a, b, a, b]) await d.service.synchronize();
    for (const d of [a, b]) {
      const spaces = d.config.workspaces;
      assert.deepEqual(
        spaces.map((w) => w.items.map((i) => i.instanceId)),
        [[], ['link']]
      );
      assert.equal(spaces.find((w) => w.id === renamed).name, 'Renamed');
      assert.equal(d.config.webdavSyncState.dirty, false);
    }
    // Start a second, independent transfer from the acknowledged revision.
    const back = planTransfer({
      workspaces: a.config.workspaces,
      targetId: 'w',
      entries: [{ workspaceId: 'target', instanceId: 'link' }],
    });
    await a.service.set('workspaces', back.workspaces, { base: a.config.workspaces });
    await b.service.set(
      'workspaces',
      b.config.workspaces.map((space) => (space.id === renamed ? { ...space, stamp: 'grove' } : space)),
      { base: b.config.workspaces }
    );
    for (const d of [b, a, b, a]) await d.service.synchronize();
    for (const d of [a, b]) {
      assert.deepEqual(
        d.config.workspaces.map((w) => w.items.map((item) => item.instanceId)),
        [['link'], []]
      );
      assert.equal(d.config.workspaces.find((w) => w.id === renamed).stamp, 'grove');
      assert.equal(d.config.webdavSyncState.conflicts.length, 0);
    }
  });
}

test('background sync skips the browser bookmark tree when workspace links are complete', async () => {
  const dav = createDav();
  const device = createDevice(dav, 'cache');
  let reads = 0;
  Object.defineProperty(device, 'bookmarks', {
    get() {
      reads++;
      return [];
    },
  });
  await connect(device);
  await device.service.synchronize();
  await device.service.synchronize();
  assert.equal(reads, 0);
  const status = await device.service.getStatus();
  assert.ok(device.config.webdavSyncState.base);
  assert.ok(!('base' in status.state));
  assert.ok(!('clocks' in status.state));
  const items = Array.from({ length: 40 }, (_, i) => ({
    instanceId: 'item-' + i,
    bookmarkId: 'id-' + i,
    x: i % 10,
    y: Math.floor(i / 10),
  }));
  await device.service.set('workspaces', [workspace('w', { items })]);
  await device.service.synchronize();
  assert.equal(reads, 1);
});
