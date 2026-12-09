export const SYNC_PHASES = ['syncPhaseRead', 'syncPhaseMerge', 'syncPhaseWrite', 'syncPhaseApply'];
export function syncPresentation(status = {}, online = true) {
  const state = status.state || {};
  const configured = status.configured || !!status.config?.host;
  if (!configured) return { visible: false };
  const busy = !!state.phase && state.lastSyncResult !== 'error';
  const stage = { read: 0, merge: 1, check: 2, write: 2, apply: 3 }[state.phase] ?? 0;
  if (!online) return { visible: true, label: 'syncOffline', detail: 'syncOfflineSaved', tone: 'muted', retry: false };
  if (busy)
    return {
      visible: true,
      label: 'syncInProgress',
      detail: state.phase === 'check' ? 'syncPhaseCheck' : SYNC_PHASES[stage],
      busy,
      stage,
      tone: 'normal',
    };
  if (state.lastSyncResult === 'error') {
    const waiting = ['syncNetworkError', 'syncBusyRetry'].includes(state.lastSyncMessageKey);
    return {
      visible: true,
      label: waiting ? 'syncWaiting' : 'syncNeedsAttention',
      detail: state.lastSyncMessageKey || 'syncServerError',
      tone: waiting ? 'muted' : 'error',
      retry: waiting || !['syncAuthError', 'syncNotConfigured', 'syncListingFailed'].includes(state.lastSyncMessageKey),
      settings: true,
    };
  }
  if (state.dirty || state.lastSyncResult === 'pending')
    return {
      visible: true,
      label: status.config?.autoSync ? 'syncPending' : 'syncPaused',
      detail: status.config?.autoSync ? 'syncLocalSaved' : 'syncPausedSaved',
      tone: 'muted',
      retry: true,
    };
  if (state.conflicts?.length)
    return {
      visible: true,
      label: 'syncHistoryAvailable',
      detail: 'syncConflictsSaved',
      tone: 'normal',
      settings: true,
      retry: true,
    };
  return {
    visible: true,
    label: state.lastSyncAt ? 'syncComplete' : status.config?.autoSync ? 'syncPending' : 'syncPaused',
    detail: status.config?.autoSync ? 'syncAutomaticHint' : 'syncPausedSaved',
    tone: 'normal',
    retry: true,
  };
}
