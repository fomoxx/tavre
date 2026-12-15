import { getPinyinInitialVariants, getWordInitials } from './pinyin.js';

const MAX_TAB_RESULTS = 6;
const MAX_WORKSPACE_RESULTS = 4;
const MAX_WORKSPACE_LINK_RESULTS = 8;
const MAX_BOOKMARK_RESULTS = 14;

export const flattenBookmarkTreeWithPath = (nodes = [], parentPath = [], acc = []) => {
  const folderPath = parentPath.join(' / ');
  for (const node of nodes || []) {
    if (node?.children) {
      const nextPath = node.title ? [...parentPath, node.title] : parentPath;
      flattenBookmarkTreeWithPath(node.children, nextPath, acc);
    } else if (node?.url) {
      acc.push({
        ...node,
        folderSegments: parentPath,
        folderPath,
      });
    }
  }
  return acc;
};

export const tokenizeQuery = (query = '') =>
  String(query || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

// Reuse the expensive transliteration across searches, including the same
// folder path on many rows. Never persist it or retain unbounded page titles.
const initials = new Map();
function scoreInitialsMatch(raw, token) {
  if (!token || !/^[a-z0-9]+$/.test(token)) return 0;
  const text = String(raw);
  let entry = initials.get(text);
  if (!entry) {
    entry = {
      words: getWordInitials(text),
      variants: getPinyinInitialVariants(text).map((variant) => ({
        compact: variant.replace(/\s+/g, ''),
        segments: variant.split(' '),
      })),
    };
    if (text.length <= 256 && initials.size < 8192) initials.set(text, entry);
  }
  const { words: wordInitials, variants } = entry;
  let best = 0;

  if (wordInitials) {
    if (wordInitials === token) best = Math.max(best, 62);
    else if (wordInitials.startsWith(token)) best = Math.max(best, 52);
    else if (token.length >= 2 && wordInitials.includes(token)) best = Math.max(best, 40);
  }

  for (const { compact, segments } of variants) {
    if (!compact) continue;
    if (compact === token) best = Math.max(best, 64);
    else if (compact.startsWith(token)) best = Math.max(best, 54);
    else if (token.length >= 2 && compact.includes(token)) best = Math.max(best, 42);
    else if (segments.some((segment) => segment.startsWith(token))) {
      best = Math.max(best, 46);
    }
  }

  return best;
}

export const scoreEntry = (tokens = [], { title = '', path = '', url = '', aliases = [] } = {}) => {
  if (!tokens.length) return 0;

  const normTitle = String(title || '')
    .trim()
    .toLowerCase();
  const normPath = String(path || '')
    .trim()
    .toLowerCase();
  const normUrl = String(url || '')
    .trim()
    .toLowerCase();
  const normAliases = (aliases || [])
    .map((entry) =>
      String(entry || '')
        .trim()
        .toLowerCase()
    )
    .filter(Boolean);

  let total = 0;
  for (const token of tokens) {
    let tokenBest = 0;

    if (normTitle) {
      if (normTitle === token) tokenBest = Math.max(tokenBest, 120);
      else if (normTitle.startsWith(token)) tokenBest = Math.max(tokenBest, 96);
      else if (normTitle.includes(token)) tokenBest = Math.max(tokenBest, 74);
      else tokenBest = Math.max(tokenBest, scoreInitialsMatch(title, token));
    }

    for (let i = 0; i < normAliases.length; i += 1) {
      const alias = normAliases[i];
      if (alias === token) tokenBest = Math.max(tokenBest, 92);
      else if (alias.startsWith(token)) tokenBest = Math.max(tokenBest, 76);
      else if (alias.includes(token)) tokenBest = Math.max(tokenBest, 60);
      else tokenBest = Math.max(tokenBest, scoreInitialsMatch(alias, token));
    }

    if (normPath && tokenBest < 48) {
      if (normPath.includes(token)) tokenBest = Math.max(tokenBest, 48);
      else tokenBest = Math.max(tokenBest, Math.min(44, scoreInitialsMatch(path, token)));
    }

    if (normUrl && normUrl.includes(token)) {
      tokenBest = Math.max(tokenBest, 36);
    }

    if (tokenBest === 0) return 0;
    total += tokenBest;
  }

  return total;
};

export const searchUnified = ({
  query = '',
  tabs = [],
  workspaces = [],
  workspaceLinks = [],
  bookmarks = [],
  commands = [],
} = {}) => {
  const trimmed = String(query || '').trim();
  if (!trimmed) {
    return { mode: 'search', sections: [], flatItems: [] };
  }

  if (trimmed.startsWith('>')) {
    const commandTokens = tokenizeQuery(trimmed.slice(1));
    const matched = (commands || [])
      .map((command, index) => {
        const score = commandTokens.length
          ? scoreEntry(commandTokens, {
              title: command.label || '',
              path: command.hint || '',
              aliases: command.aliases || [],
            })
          : 100 - index;
        return score > 0 ? { command, score, index } : null;
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map((entry) => ({
        key: `command:${entry.command.id}`,
        kind: 'command',
        command: entry.command,
        score: entry.score,
      }));

    return {
      mode: 'commands',
      sections: matched.length ? [{ id: 'commands', items: matched }] : [],
      flatItems: matched,
    };
  }

  const tokens = tokenizeQuery(trimmed);
  if (!tokens.length) {
    return { mode: 'search', sections: [], flatItems: [] };
  }

  const tabItems = (tabs || [])
    .map((tab) => {
      const score = scoreEntry(tokens, {
        title: tab.title || '',
        url: tab.url || tab.pendingUrl || '',
      });
      if (!score) return null;
      return {
        key: `tab:${tab.id}`,
        kind: 'tab',
        tab,
        score,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || (b.tab.active ? 1 : 0) - (a.tab.active ? 1 : 0))
    .slice(0, MAX_TAB_RESULTS);

  const workspaceItems = (workspaces || [])
    .filter((workspace) => workspace && !workspace.deletedAt)
    .map((workspace) => {
      const score = scoreEntry(tokens, {
        title: workspace.name || '',
        aliases: workspace.isStaging ? ['staging', '暂存', '清桌'] : [],
      });
      if (!score) return null;
      return {
        key: `workspace:${workspace.id}`,
        kind: 'workspace',
        workspace,
        score,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_WORKSPACE_RESULTS);

  const workspaceLinkItems = (workspaceLinks || [])
    .map((link) => {
      const score = scoreEntry(tokens, {
        title: link.title || '',
        path: link.workspaceName || '',
        url: link.url || '',
      });
      if (!score) return null;
      return {
        key: `workspace-link:${link.workspaceId || ''}:${link.instanceId || link.url}`,
        kind: 'workspace-link',
        link,
        score,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_WORKSPACE_LINK_RESULTS);

  const bookmarkItems = (bookmarks || [])
    .map((bookmark) => {
      const score = scoreEntry(tokens, {
        title: bookmark.title || '',
        path: bookmark.folderPath || '',
        url: bookmark.url || '',
      });
      if (!score) return null;
      return {
        key: `bookmark:${bookmark.id || bookmark.url}`,
        kind: 'bookmark',
        bookmark,
        score,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_BOOKMARK_RESULTS);

  const sections = [
    { id: 'tabs', items: tabItems },
    { id: 'workspaces', items: workspaceItems },
    { id: 'workspaceLinks', items: workspaceLinkItems },
    { id: 'bookmarks', items: bookmarkItems },
  ].filter((section) => section.items.length > 0);

  return {
    mode: 'search',
    sections,
    flatItems: sections.flatMap((section) => section.items),
  };
};
