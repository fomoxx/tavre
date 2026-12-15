// Identity follows the workspace, including renames, moves and restores on a second device.
export const stamps = ['bay', 'summit', 'dune', 'grove', 'moon', 'ice'];
export function stampFor(workspace) {
  if (stamps.includes(workspace.stamp)) return workspace.stamp;
  if (workspace.isDefault) return stamps[0];
  let hash = 0;
  for (const char of workspace.id) hash = (Math.imul(hash, 31) + char.codePointAt(0)) >>> 0;
  return stamps[1 + (hash % (stamps.length - 1))];
}

// Choose before previewing. A provisional workspace ID changes on every plan.
export function nextStamp(workspaces) {
  const live = workspaces.filter((s) => !s.deletedAt);
  const used = new Set(live.map(stampFor));
  return stamps.find((stamp) => !used.has(stamp)) || stamps[live.length % stamps.length];
}
