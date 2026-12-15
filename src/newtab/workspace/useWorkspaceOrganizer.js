import { computed, onUnmounted, ref, shallowRef, reactive } from 'vue';
import { translate as t } from '../locales/index.js';
import { resolveWorkspaceItem } from './workspace.js';
import { planTransfer, undoTransfer } from './transfer.js';

export function useWorkspaceOrganizer({
  workspaces,
  visibleWorkspaces,
  activeWorkspaceId,
  bookmarkIndex,
  persistWorkspaces,
  selectWorkspace,
  create,
}) {
  const busy = ref(false),
    notice = ref(''),
    visible = ref(false),
    destination = ref('');
  const history = shallowRef([]);
  let timer;
  const resolve = (space) => space.items.map((item) => resolveWorkspaceItem(item, bookmarkIndex.value));
  // Opening a preview must not resolve every bookmark on every other desk.
  const spaces = computed(() =>
    visibleWorkspaces.value.map((space) => {
      const items = computed(() => resolve(space));
      return {
        ...space,
        itemCount: space.items.length,
        get items() {
          return items.value;
        },
      };
    })
  );
  function plan({ targetId, entries }) {
    return planTransfer({
      workspaces: workspaces.value,
      bookmarkIndex: bookmarkIndex.value,
      targetId,
      entries,
      name: t('organizeNew') + ' ' + (spaces.value.length + 1),
    });
  }
  function preview(request) {
    const { workspaces: next, targetId, added, skipped } = plan(request);
    const space = next.find((s) => s.id === targetId);
    return {
      added,
      skipped,
      stamp: space?.stamp,
      name: space?.name || t('organizeNew'),
      items: space ? resolve(space) : [],
    };
  }
  function show(text, id = '') {
    clearTimeout(timer);
    destination.value = id;
    notice.value = text;
    visible.value = true;
    timer = setTimeout(() => {
      visible.value = false;
    }, 9000);
  }
  onUnmounted(() => clearTimeout(timer));

  function remember(change, from, created = null) {
    history.value = [...history.value.slice(-19), { change, from, created }];
  }
  async function reposition(moving, cell, insertion = null) {
    const from = activeWorkspaceId.value;
    const space = workspaces.value.find((s) => s.id === from && !s.deletedAt);
    if (!space || busy.value) return;
    const byId = new Map(space.items.map((item) => [item.instanceId, item]));
    const moves = [],
      additions = [];
    const items = space.items.map((item, index) => {
      const slot = insertion
        ? byId.get(insertion.get(item.instanceId))
        : item.instanceId === moving.instanceId
          ? cell
          : null;
      if (!slot || item.locked || (slot.x === item.x && slot.y === item.y)) return item;
      const moved = { ...item, x: slot.x, y: slot.y };
      moves.push({ sourceId: from, index, item });
      additions.push(moved);
      return moved;
    });
    if (!moves.length || (insertion && moves.length !== insertion.size)) return;
    const next = {
      ...space,
      updatedAt: Math.max(Date.now(), space.updatedAt + 1),
      items,
    };
    busy.value = true;
    try {
      await persistWorkspaces(workspaces.value.map((s) => (s === space ? next : s)));
      remember({ targetId: from, additions, moves }, from);
      show(t('organizeRepositioned'));
    } catch {
      show(t('organizeError'));
    } finally {
      busy.value = false;
    }
  }
  async function transfer(request) {
    if (busy.value) return;
    const result = plan(request);
    if (!result.added) {
      show(t('organizeUnchanged'));
      return result;
    }
    busy.value = true;
    try {
      const from = activeWorkspaceId.value;
      await persistWorkspaces(result.workspaces);
      remember(result.undo, from, !request.targetId ? result.targetId : null);
      const name = spaces.value.find((s) => s.id === result.targetId)?.name;
      const text = t('organizeDone')
        .replace('{count}', result.added)
        .replace('{name}', () => name);
      show(
        text + (result.skipped ? ' · ' + t('organizeSkipped').replace('{count}', result.skipped) : ''),
        result.targetId
      );
      return result;
    } catch {
      show(t('organizeError'));
    } finally {
      busy.value = false;
    }
  }
  async function undo() {
    if (!history.value.length || busy.value) return;
    const { change, from, created } = history.value.at(-1);
    const next = undoTransfer(workspaces.value, change);
    if (!next) {
      history.value = history.value.slice(0, -1);
      show(t('organizeStale'));
      return;
    }
    busy.value = true;
    try {
      const restore = created === activeWorkspaceId.value;
      await persistWorkspaces(next);
      history.value = history.value.slice(0, -1);
      if (restore && spaces.value.some((s) => s.id === from)) await selectWorkspace(from);
      show(t('organizeUndone'));
    } catch {
      show(t('organizeError'));
    } finally {
      busy.value = false;
    }
  }
  return reactive({
    spaces,
    activeId: activeWorkspaceId,
    preview,
    reposition,
    transfer,
    undo,
    open: selectWorkspace,
    create,
    notice,
    visible,
    busy,
    canUndo: computed(() => history.value.length > 0),
    destination: computed(() =>
      visibleWorkspaces.value.find((s) => s.id === destination.value && s.id !== activeWorkspaceId.value)
    ),
    dismiss: () => {
      visible.value = false;
    },
  });
}
