// Browser bookmark IDs never enter the synced workspace when filing a bookmark.
// Keep its old index so undo can restore browser order even in a sorted view.
export function findLocation(tree, id) {
  for (const folder of tree) {
    if (!folder.children) continue;
    const index = folder.children.findIndex((child) => child.id === id);
    if (index !== -1) return { parentId: folder.id, index, item: folder.children[index] };
    const nested = findLocation(folder.children, id);
    if (nested) return nested;
  }
  return null;
}
export function folders(tree, prefix = '', list = []) {
  for (const node of tree) {
    if (!node.children) continue;
    const label = prefix + node.title;
    if (!node.unmodifiable) list.push({ label, value: node.id });
    folders(node.children, label + ' / ', list);
  }
  return list;
}

export function editDemoTree(tree, id, { destination, changes }) {
  const next = JSON.parse(JSON.stringify(tree));
  const location = findLocation(next, id);
  if (!location?.item.url) throw new Error('Missing bookmark');
  const { item, parentId, index } = location;
  if (changes) Object.assign(item, changes);
  if (destination && destination.parentId !== parentId) {
    const children = [{ children: next }];
    for (const folder of children) for (const child of folder.children) if (child.children) children.push(child);
    const to = children.find((node) => node.id === destination.parentId);
    if (!to) throw new Error('Missing folder');
    children.find((node) => node.id === parentId).children.splice(index, 1);
    to.children.splice(destination.index ?? to.children.length, 0, item);
    item.parentId = to.id;
  }
  return next;
}
