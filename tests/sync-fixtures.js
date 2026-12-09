import { createSyncService } from '../src/newtab/sync/service.js';

export const workspace = (id = 'w', overrides = {}) => ({
  id,
  name: 'Daily',
  order: 0,
  isDefault: true,
  createdAt: 1,
  updatedAt: 1,
  items: [
    {
      instanceId: 'link',
      bookmarkId: 'a',
      cachedTitle: 'Example',
      cachedUrl: 'https://example.org/',
      x: 1,
      y: 1,
      size: 'icon',
    },
  ],
  ...overrides,
});
export function createDav() {
  const files = new Map(),
    calls = [];
  let revision = 0;
  const dav = {
    files,
    calls,
    offline: false,
    unsafe: false,
    noEtag: false,
    listingStatus: 207,
    hook: null,
    seed(url, data) {
      files.set(url, { text: JSON.stringify(data), etag: `"${++revision}"` });
    },
    async request(input) {
      calls.push(structuredClone(input));
      if (dav.hook) await dav.hook(input);
      if (dav.offline) throw new Error('offline');
      const { url, method, headers = {}, body } = input;
      const current = files.get(url);
      const reply = (status, text = '', etag) => ({
        status,
        ok: status >= 200 && status < 300,
        text,
        etag: dav.noEtag ? undefined : etag,
      });
      if (method === 'MKCOL') return reply(201);
      if (method === 'PROPFIND')
        return reply(
          dav.listingStatus,
          '<d:multistatus xmlns:d="DAV:">' +
            [...files.keys()]
              .filter((file) => file.startsWith(url))
              .map(
                (file) =>
                  `<d:response><d:href>${file.replaceAll('&', '&amp;')}</d:href><d:propstat><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`
              )
              .join('') +
            '</d:multistatus>'
        );
      if (method === 'GET') return current ? reply(200, current.text, current.etag) : reply(404);
      if (
        !dav.unsafe &&
        ((headers['If-None-Match'] === '*' && current) ||
          (headers['If-Match'] && headers['If-Match'] !== current?.etag))
      )
        return reply(412);
      if (method === 'DELETE') {
        files.delete(url);
        return reply(204);
      }
      if (method === 'PUT') {
        const etag = `"${++revision}"`;
        files.set(url, { text: body, etag });
        return reply(201, '', etag);
      }
      return reply(405);
    },
  };
  return dav;
}
export const remoteUrl = 'https://dav.example.org/tavre-sync/tavre-sync.json';
export function createDevice(dav, id, initial = {}) {
  let config = structuredClone({
    schemaVersion: 3,
    workspaceSettings: { activeWorkspaceId: 'w', updatedAt: 0 },
    workspaces: [workspace()],
    ...initial,
  });
  let serial = 0;
  const schedules = [];
  const device = {
    schedules,
    get config() {
      return config;
    },
    failRead: false,
    failWrite: false,
  };
  const adapters = {
    read: async () => {
      if (device.failRead) throw new Error('read failed');
      return structuredClone(config);
    },
    write: async (patch) => {
      if (device.failWrite) throw new Error('write failed');
      Object.assign(config, structuredClone(patch));
    },
    remove: async (keys) => {
      keys.forEach((key) => delete config[key]);
    },
    request: (payload) => dav.request(payload),
    bookmarks: async () => device.bookmarks || [],
    schedule: (...args) => schedules.push(args),
    uuid: () => `${id}-${++serial}`,
    now: () => 1000,
  };
  device.restart = () => {
    device.service = createSyncService(adapters);
  };
  device.restart();
  return device;
}
export const connect = (device) =>
  device.service.saveConfig({
    host: 'https://dav.example.org/',
    username: 'fixture',
    password: 'synthetic-password',
    autoSync: true,
  });
