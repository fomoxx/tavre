import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceFileUrl, listDeviceFiles } from '../src/newtab/sync/webdav.js';
const root = 'https://dav.example.org/user%20files/tavre-sync/';

test('WebDAV listing accepts DAV prefixes, default namespaces, relative and encoded paths', () => {
  const xml = `<d:multistatus xmlns:d="DAV:">
    <d:response><d:href>/user%20files/tavre-sync/</d:href></d:response>
    <d:response><d:href>/user%20files/tavre-sync/device-A.json</d:href></d:response>
    <d:response><d:href>${root}device-B.json</d:href></d:response>
    <d:response><d:href>device-C.json</d:href></d:response>
    <d:response><d:href>${root}connection-probe.json</d:href></d:response>
    <d:response><d:href>https://other.example/device-foreign.json</d:href></d:response>
  </d:multistatus>`;
  assert.deepEqual(
    listDeviceFiles(xml, root),
    ['A', 'B', 'C'].map((id) => deviceFileUrl(root, id))
  );
  assert.deepEqual(
    listDeviceFiles('<multistatus xmlns="DAV:"><response><href>device-A.json</href></response></multistatus>', root),
    [deviceFileUrl(root, 'A')]
  );
  assert.deepEqual(listDeviceFiles('<d:multistatus xmlns:d="DAV:"/>', root), []);
  assert.throws(() => listDeviceFiles('<html>Login required</html>', root), /syncListingFailed/);
});
