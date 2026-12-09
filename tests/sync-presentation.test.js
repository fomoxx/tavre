import test from 'node:test';
import assert from 'node:assert/strict';
import { syncPresentation } from '../src/newtab/sync/presentation.js';

test('sync feedback reflects actual phases, local durability, offline status and actionable errors', () => {
  const status = { configured: true, config: { autoSync: true }, state: {} };
  assert.equal(syncPresentation({}).visible, false);
  assert.equal(syncPresentation(status, false).detail, 'syncOfflineSaved');
  status.state = { dirty: true, lastSyncResult: 'pending' };
  assert.equal(syncPresentation(status).detail, 'syncLocalSaved');
  status.config.autoSync = false;
  assert.equal(syncPresentation(status).detail, 'syncPausedSaved');
  for (const [phase, stage] of [
    ['read', 0],
    ['merge', 1],
    ['check', 2],
    ['write', 2],
    ['apply', 3],
  ]) {
    status.state = { phase, lastSyncResult: 'syncing' };
    assert.equal(syncPresentation(status).stage, stage);
    assert.equal(syncPresentation(status).busy, true);
  }
  status.state = { lastSyncResult: 'error', lastSyncMessageKey: 'syncAuthError' };
  assert.equal(syncPresentation(status).retry, false);
  assert.equal(syncPresentation(status).settings, true);
  status.state.lastSyncMessageKey = 'syncNetworkError';
  assert.equal(syncPresentation(status).retry, true);
  status.state = { lastSyncResult: 'success', conflicts: [{ id: 'fixture' }] };
  assert.equal(syncPresentation(status).label, 'syncHistoryAvailable');
});

test('missing permission offers retry and settings', () => {
  const view = syncPresentation({
    configured: true,
    state: { lastSyncResult: 'error', lastSyncMessageKey: 'syncPermissionRequired' },
  });
  assert.deepEqual(view, {
    visible: true,
    label: 'syncNeedsAttention',
    detail: 'syncPermissionRequired',
    tone: 'error',
    retry: true,
    settings: true,
  });
});
