const parseBookmarkUrl = (url) => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};
const canonicalUrl = (parsed) => {
  // Hash routers identify documents. Plain fragments only scroll within one.
  if (!parsed.hash.startsWith('#/') && !parsed.hash.startsWith('#!/')) parsed.hash = '';
  if (parsed.pathname.endsWith('/')) parsed.pathname = parsed.pathname.slice(0, -1);
  return parsed.href;
};
const normalizeBookmarkUrl = (url) => {
  const parsed = parseBookmarkUrl(url);
  return parsed ? canonicalUrl(parsed) : url;
};
const isWeb = (parsed) => parsed?.protocol === 'http:' || parsed?.protocol === 'https:';
export const isWebBookmarkUrl = (raw) => isWeb(parseBookmarkUrl(raw));

const normalizeBookmarkTitle = (title = '') =>
  String(title || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

const createBookmarkKey = (bookmark = {}) => {
  const normalizedUrl = normalizeBookmarkUrl(bookmark?.url || '');
  if (!normalizedUrl) return '';
  return `${normalizedUrl}::${normalizeBookmarkTitle(bookmark?.title || '')}`;
};

const createBookmarkSnapshot = (bookmark = {}) => ({
  id: bookmark?.id ? String(bookmark.id) : '',
  title: bookmark?.title || '',
  url: bookmark?.url || '',
  bookmarkKey: createBookmarkKey(bookmark),
});

const createBookmarkIndex = (bookmarks = []) => {
  const byId = new Map();
  const byNormalizedUrl = new Map();
  let webLinkCount = 0;
  for (const bookmark of bookmarks || []) {
    if (!bookmark) continue;
    const id = bookmark.id != null ? String(bookmark.id) : '';
    if (id && !byId.has(id)) {
      byId.set(id, bookmark);
    }
    const parsed = parseBookmarkUrl(bookmark.url);
    if (isWeb(parsed)) webLinkCount++;
    const normalizedUrl = parsed ? canonicalUrl(parsed) : bookmark.url;
    if (normalizedUrl) {
      const list = byNormalizedUrl.get(normalizedUrl) || [];
      list.push(bookmark);
      byNormalizedUrl.set(normalizedUrl, list);
    }
  }
  return { bookmarks, byId, byNormalizedUrl, webLinkCount };
};

const resolveBookmarkReference = (reference = {}, bookmarksOrIndex = []) => {
  const index =
    bookmarksOrIndex?.byId instanceof Map && bookmarksOrIndex?.byNormalizedUrl instanceof Map
      ? bookmarksOrIndex
      : createBookmarkIndex(Array.isArray(bookmarksOrIndex) ? bookmarksOrIndex : []);
  const referenceId = reference?.id || reference?.bookmarkId || '';
  const referenceUrl = reference?.url || reference?.cachedUrl || '';
  const referenceTitle = reference?.title || reference?.cachedTitle || '';
  const referenceKey = reference?.bookmarkKey || createBookmarkKey({ title: referenceTitle, url: referenceUrl });
  const normalizedUrl = normalizeBookmarkUrl(referenceUrl);
  const normalizedTitle = normalizeBookmarkTitle(referenceTitle);
  const idMatch = referenceId ? index.byId.get(String(referenceId)) || null : null;

  if (idMatch && !normalizedUrl) {
    return idMatch;
  }

  if (idMatch && normalizeBookmarkUrl(idMatch.url) === normalizedUrl) {
    const idMatchKey = createBookmarkKey(idMatch);
    if (!referenceKey || idMatchKey === referenceKey || !referenceTitle) {
      return idMatch;
    }
  }

  const urlMatches = normalizedUrl ? index.byNormalizedUrl.get(normalizedUrl) || [] : [];

  if (urlMatches.length === 1) {
    return urlMatches[0];
  }

  if (referenceKey) {
    const keyMatches = urlMatches.filter((bookmark) => createBookmarkKey(bookmark) === referenceKey);
    if (keyMatches.length === 1) {
      return keyMatches[0];
    }
  }

  if (normalizedTitle) {
    const titleMatches = urlMatches.filter(
      (bookmark) => normalizeBookmarkTitle(bookmark?.title || '') === normalizedTitle
    );
    if (titleMatches.length === 1) {
      return titleMatches[0];
    }
  }

  if (referenceUrl) {
    const exactUrlMatches = urlMatches.filter((bookmark) => bookmark?.url === referenceUrl);
    if (exactUrlMatches.length === 1) {
      return exactUrlMatches[0];
    }
  }

  return normalizedUrl ? null : idMatch;
};

const flattenBookmarkTree = (nodes, acc = []) => {
  for (const node of nodes || []) {
    if (node.children) {
      flattenBookmarkTree(node.children, acc);
    } else if (node.url) {
      acc.push(node);
    }
  }
  return acc;
};

export {
  createBookmarkIndex,
  createBookmarkKey,
  createBookmarkSnapshot,
  normalizeBookmarkUrl,
  resolveBookmarkReference,
  flattenBookmarkTree,
};
