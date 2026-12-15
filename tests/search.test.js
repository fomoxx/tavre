import test from 'node:test';
import assert from 'node:assert/strict';
import { getPinyinInitials, getWordInitials, matchesInitials } from '../src/newtab/bookmarks/pinyin.js';
import { flattenBookmarkTreeWithPath, searchUnified } from '../src/newtab/bookmarks/search.js';

test('pinyin and word initial extraction support common characters, polyphones, and English initials', () => {
  assert.equal(getPinyinInitials('前端文档'), 'qdwd');
  assert.equal(getPinyinInitials('日历'), 'rl');
  assert.equal(getPinyinInitials('书签管理'), 'sqgl');
  assert.equal(getPinyinInitials('Vue 文档'), 'vue wd');

  assert.equal(getWordInitials('MDN Web Docs'), 'mwd');
  assert.equal(getWordInitials('GitHub'), 'gh');
  assert.equal(getWordInitials('TypeScript'), 'ts');

  assert.equal(matchesInitials('重复标签', 'cf'), true);
  assert.equal(matchesInitials('重复标签', 'zf'), true);
  assert.equal(matchesInitials('查询日志', 'cx'), true);
  assert.equal(matchesInitials('Vue 文档', 'vwd'), true);
});

test('searchUnified matches live tabs, workspaces, bookmarks with folder paths/pinyin, and > commands', () => {
  const bookmarks = flattenBookmarkTreeWithPath([
    {
      id: 'f1',
      title: '前端工程',
      children: [
        { id: 'b1', title: '前端规范文档', url: 'https://docs.example.com/spec' },
        { id: 'b2', title: 'Playwright Testing', url: 'https://playwright.dev/' },
      ],
    },
  ]);

  const tabs = [{ id: 1, title: 'GitHub', url: 'https://github.com/', active: true }];
  const workspaces = [
    { id: 'w1', name: 'Daily', items: [] },
    { id: 'w2', name: '清桌暂存 12-07', isStaging: true, items: [{}, {}] },
  ];
  const commands = [
    { id: 'sweep', label: '一键清桌收纳当前标签页', hint: 'Sweep tabs', aliases: ['sweep', '清桌', 'qz'] },
    { id: 'theme', label: 'Toggle light / dark theme', hint: 'Appearance', aliases: ['theme', 'zt'] },
  ];

  // Cross-type query by English word initials
  const gh = searchUnified({ query: 'gh', tabs, workspaces, bookmarks, commands });
  assert.equal(gh.mode, 'search');
  assert.equal(gh.sections[0].id, 'tabs');
  assert.equal(gh.sections[0].items[0].tab.id, 1);

  // Folder path + title multi-token match via pinyin initials
  const folderAndTitle = searchUnified({ query: 'qdgc playwright', tabs, workspaces, bookmarks, commands });
  assert.equal(folderAndTitle.sections[0].id, 'bookmarks');
  assert.equal(folderAndTitle.sections[0].items[0].bookmark.id, 'b2');

  // Workspace query via pinyin
  const ws = searchUnified({ query: 'qzzc', tabs, workspaces, bookmarks, commands });
  assert.equal(ws.sections[0].id, 'workspaces');
  assert.equal(ws.sections[0].items[0].workspace.id, 'w2');

  // Command mode with '>'
  const allCmds = searchUnified({ query: '>', tabs, workspaces, bookmarks, commands });
  assert.equal(allCmds.mode, 'commands');
  assert.equal(allCmds.flatItems.length, 2);

  const sweepCmd = searchUnified({ query: '> qz', tabs, workspaces, bookmarks, commands });
  assert.equal(sweepCmd.flatItems.length, 1);
  assert.equal(sweepCmd.flatItems[0].command.id, 'sweep');
});

test('searchUnified indexes non-bookmark workspace links by title, pinyin, URL, and workspace name', () => {
  const workspaceLinks = [
    {
      instanceId: 'tmp-1',
      title: '临时调研笔记',
      url: 'https://notes.example.org/draft/123',
      workspaceId: 'ws-stage',
      workspaceName: '清桌暂存 12-07',
      isStaging: true,
    },
    {
      instanceId: 'tmp-2',
      title: 'Pull Request #42',
      url: 'https://github.com/org/repo/pull/42',
      workspaceId: 'ws-daily',
      workspaceName: 'Daily',
      isStaging: false,
    },
  ];

  // Match by Chinese pinyin initials
  const byPinyin = searchUnified({ query: 'lsdy', workspaceLinks });
  assert.equal(byPinyin.sections[0].id, 'workspaceLinks');
  assert.equal(byPinyin.sections[0].items[0].kind, 'workspace-link');
  assert.equal(byPinyin.sections[0].items[0].link.instanceId, 'tmp-1');

  // Match by workspace name + URL token
  const byWorkspaceAndUrl = searchUnified({ query: 'qzzc draft', workspaceLinks });
  assert.equal(byWorkspaceAndUrl.sections[0].id, 'workspaceLinks');
  assert.equal(byWorkspaceAndUrl.sections[0].items.length, 1);
  assert.equal(byWorkspaceAndUrl.sections[0].items[0].link.instanceId, 'tmp-1');

  // Match by English word initials
  const byInitials = searchUnified({ query: 'pr', workspaceLinks });
  assert.equal(byInitials.sections[0].items[0].link.instanceId, 'tmp-2');
});

test('typing and backspacing preserve case-sensitive initials and polyphone alternatives', () => {
  const bookmarks = [
    { id: 'camel', title: 'GitHub', folderPath: '前端文档' },
    { id: 'flat', title: 'github', folderPath: '重复标签' },
  ];
  for (const [query, ids] of [
    ['gh', ['camel']],
    ['qdw', ['camel']],
    ['cf', ['flat']],
    ['zf', ['flat']],
    ['前端', ['camel']],
    ['git', ['camel', 'flat']],
    ['gh', ['camel']],
  ]) {
    assert.deepEqual(
      searchUnified({ bookmarks, query }).flatItems.map((row) => row.bookmark.id),
      ids
    );
  }
});
