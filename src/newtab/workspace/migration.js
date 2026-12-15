import { normalizeWorkspaceSettings, normalizeWorkspaces } from './workspace.js';

export const SCHEMA_VERSION = 3;

export function migrateConfig(config = {}) {
  if (
    Number(config.schemaVersion) >= SCHEMA_VERSION &&
    Array.isArray(config.workspaces) &&
    config.workspaceSettings &&
    typeof config.workspaceSettings === 'object'
  ) {
    return config;
  }
  return {
    ...config,
    schemaVersion: SCHEMA_VERSION,
    workspaceSettings: normalizeWorkspaceSettings(config.workspaceSettings),
    workspaces: normalizeWorkspaces(config.workspaces),
  };
}

// Whole-workspace last-write-wins, including deletion tombstones. No geometry merge.
export function mergeWorkspaces(local = [], remote = []) {
  const byId = new Map((local || []).map((workspace) => [workspace.id, workspace]));
  for (const workspace of remote || []) {
    const current = byId.get(workspace.id);
    if (!current || Number(workspace.updatedAt || 0) >= Number(current.updatedAt || 0))
      byId.set(workspace.id, workspace);
  }
  return normalizeWorkspaces([...byId.values()]);
}

// Only the extension update event identifies an old install reliably. A new
// install, a restored backup and a legacy user can all have schema version 3.
export function upgradeDesktop(previousVersion, { workspaces = [], settings = {} }) {
  const [major, minor] = String(previousVersion).split('.').map(Number);
  if (!(major < 4 || (major === 4 && minor < 5))) return null;
  const desks = workspaces.filter((w) => !w.deletedAt && !w.isPlaceholder);
  if (!desks.length) return null;
  if (settings.wallpaper !== undefined) return null;
  return { ...settings, wallpaper: { mode: 'preset', presetId: 'default', dim: 0, blur: 0 } };
}
