import test from 'node:test';
import assert from 'node:assert/strict';
import { createRenderer, h, nextTick, ref } from 'vue';
import { setImmediate } from 'node:timers/promises';
import { createWidgetItem } from '../src/newtab/widgets/registry.js';
import { useWorkspaces } from '../src/newtab/workspace/useWorkspaces.js';
import { storage, webdavSync } from '../src/newtab/sync/storage.js';
import { createDav, remoteUrl } from './sync-fixtures.js';

// Mount the real composable without a browser DOM, including its lifecycle and watchers.
const renderer = createRenderer({
  createElement: () => ({}),
  createText: () => ({}),
  createComment: () => ({}),
  insert() {},
  remove() {},
  setElementText() {},
  patchProp() {},
  setText() {},
  parentNode: () => null,
  nextSibling: () => null,
});
const settle = async () => {
  await nextTick();
  await setImmediate();
  await nextTick();
};

test('cross-device bookmark resolution never makes an unchanged layout newer than the remote workspace', async () => {
  const bookmark = { id: 'device-b-bookmark', title: 'Example', url: 'https://example.org/' };
  const local = {
    schemaVersion: 3,
    webdavConfig: { host: 'https://dav.example.org/', autoSync: false },
    workspaceSettings: { activeWorkspaceId: 'shared-daily', updatedAt: 100 },
    workspaces: [
      {
        id: 'shared-daily',
        name: 'Daily',
        createdAt: 100,
        updatedAt: 100,
        isDefault: true,
        items: [
          {
            instanceId: 'link',
            bookmarkId: 'device-a-bookmark',
            cachedTitle: bookmark.title,
            cachedUrl: bookmark.url,
            x: 1,
            y: 1,
          },
          createWidgetItem('timestamp', { instanceId: 'clock', x: 4, y: 1, size: 'wide' }),
        ],
      },
    ],
  };
  const dav = createDav();
  const methods = [];
  globalThis.chrome = {
    storage: {
      local: {
        get(keys, callback) {
          callback(
            structuredClone(Object.fromEntries(keys.filter((key) => key in local).map((key) => [key, local[key]])))
          );
        },
        set(patch, callback) {
          Object.assign(local, structuredClone(patch));
          callback();
        },
        remove(keys, callback) {
          keys.forEach((key) => delete local[key]);
          callback();
        },
      },
      onChanged: { addListener() {} },
    },
    bookmarks: {
      getTree(callback) {
        callback([bookmark]);
      },
    },
    runtime: {
      sendMessage(message, callback) {
        methods.push(message.payload.method);
        void dav.request(message.payload).then((data) => callback({ data }));
      },
    },
  };
  let state;
  const bookmarks = ref([bookmark]);
  const app = renderer.createApp({
    setup() {
      state = useWorkspaces(bookmarks);
      return () => h('div');
    },
  });
  app.provide('initialDesk', await storage.getMany(['workspaces', 'workspaceSettings']));
  app.mount({});
  try {
    await settle();
    assert.equal(state.resolvedItems.value[0].bookmarkId, bookmark.id);
    assert.equal(state.resolvedItems.value[0].missing, false);
    assert.equal(local.workspaces[0].updatedAt, 100, 'opening on B must not count as a layout edit');
    assert.equal(local.workspaces[0].items[0].bookmarkId, 'device-a-bookmark');

    // A edits both a bookmark and a widget after its previous upload.
    const remoteWorkspace = structuredClone(local.workspaces[0]);
    remoteWorkspace.updatedAt = 200;
    remoteWorkspace.items[0].x = 9;
    remoteWorkspace.items[1].x = 7;
    remoteWorkspace.items[1].size = 'large';
    dav.seed(remoteUrl, {
      data: {
        schemaVersion: 3,
        workspaceSettings: local.workspaceSettings,
        workspaces: [remoteWorkspace],
      },
    });
    await webdavSync.download();
    await settle();
    assert.equal(state.visibleWorkspaces.value.length, 1);
    assert.equal(state.activeWorkspace.value.id, 'shared-daily');
    assert.equal(state.resolvedItems.value[0].x, 9);
    assert.equal(state.resolvedItems.value[0].bookmarkId, bookmark.id);
    assert.equal(state.resolvedItems.value[1].x, 7);
    assert.equal(state.resolvedItems.value[1].size, 'large');
    assert.equal(local.workspaces[0].updatedAt, 200, 'download and resolution must preserve the remote timestamp');
    assert.equal(local.workspaces[0].updatedAt, 200);

    bookmarks.value = [{ ...bookmark, id: 'device-b-reimported-bookmark' }];
    await settle();
    assert.equal(state.resolvedItems.value[0].bookmarkId, 'device-b-reimported-bookmark');
    assert.equal(local.workspaces[0].updatedAt, 200, 'bookmark import must not change layout revision');

    // A deliberate layout edit still advances LWW and survives an older download.
    await state.updateActiveWorkspaceItems((items) =>
      items.map((item) => (item.instanceId === 'link' ? { ...item, x: 2 } : item))
    );
    const editedAt = local.workspaces[0].updatedAt;
    assert.ok(editedAt > 200);
    await webdavSync.download();
    await settle();
    assert.equal(state.resolvedItems.value[0].x, 2);
    assert.equal(local.workspaces[0].updatedAt, editedAt);
    assert.equal((await storage.get('workspaces'))[0].items[0].x, 2);
  } finally {
    app.unmount();
    delete globalThis.chrome;
  }
});
