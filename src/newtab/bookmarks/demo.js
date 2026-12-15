// Synthetic public demo data for local development (`npm run dev`) and screenshot generation.
export const demoBookmarks = [
  {
    id: '1',
    title: 'Daily',
    children: [
      { id: 'demo-google', title: 'Google', url: 'https://www.google.com/' },
      { id: 'demo-youtube', title: 'YouTube', url: 'https://www.youtube.com/' },
      { id: 'demo-notion', title: 'Notion', url: 'https://www.notion.so/' },
      { id: 'demo-spotify', title: 'Spotify', url: 'https://open.spotify.com/' },
      { id: 'demo-chatgpt', title: 'ChatGPT', url: 'https://chatgpt.com/' },
      { id: 'demo-drive', title: 'Google Drive', url: 'https://drive.google.com/' },
    ],
  },
  {
    id: '2',
    title: 'Media & Life',
    children: [
      { id: 'demo-netflix', title: 'Netflix', url: 'https://www.netflix.com/' },
      { id: 'demo-reddit', title: 'Reddit', url: 'https://www.reddit.com/' },
      { id: 'demo-airbnb', title: 'Airbnb', url: 'https://www.airbnb.com/' },
      { id: 'demo-claude', title: 'Claude', url: 'https://claude.ai/' },
      { id: 'demo-canva', title: 'Canva', url: 'https://www.canva.com/' },
      { id: 'demo-pinterest', title: 'Pinterest', url: 'https://www.pinterest.com/' },
      { id: 'demo-discord', title: 'Discord', url: 'https://discord.com/' },
      { id: 'demo-slack', title: 'Slack', url: 'https://slack.com/' },
      { id: 'demo-wikipedia', title: 'Wikipedia', url: 'https://www.wikipedia.org/' },
      { id: 'demo-duolingo', title: 'Duolingo', url: 'https://www.duolingo.com/' },
      { id: 'demo-amazon', title: 'Amazon', url: 'https://www.amazon.com/' },
    ],
  },
  {
    id: '3',
    title: 'Bookmarks',
    children: [
      { id: 'demo-vue', title: 'Vue Documentation', url: 'https://vuejs.org/' },
      { id: 'demo-mdn', title: 'MDN Web Docs', url: 'https://developer.mozilla.org/' },
      { id: 'demo-github', title: 'GitHub', url: 'https://github.com/' },
      { id: 'demo-vite', title: 'Vite', url: 'https://vite.dev/' },
      { id: 'demo-ts', title: 'TypeScript', url: 'https://www.typescriptlang.org/' },
      { id: 'demo-web', title: 'Web Platform', url: 'https://web.dev/' },
    ],
  },
  {
    id: '4',
    title: 'Engineering',
    children: [
      { id: 'demo-playwright', title: 'Playwright', url: 'https://playwright.dev/' },
      { id: 'demo-nodejs', title: 'Node.js Docs', url: 'https://nodejs.org/' },
      { id: 'demo-cloudflare', title: 'Cloudflare Docs', url: 'https://developers.cloudflare.com/' },
    ],
  },
  {
    id: '5',
    title: 'Design & Specs',
    children: [
      { id: 'demo-figma', title: 'Figma', url: 'https://www.figma.com/' },
      { id: 'demo-caniuse', title: 'Can I Use', url: 'https://caniuse.com/' },
      { id: 'demo-w3c', title: 'W3C Standards', url: 'https://www.w3.org/' },
    ],
  },
];

const shortcuts = (space, names, row) =>
  names.map((name, i) => {
    const site = demoBookmarks.flatMap((folder) => folder.children).find((entry) => entry.id === 'demo-' + name);
    return {
      instanceId: 'demo-' + space + '-' + name,
      bookmarkId: site.id,
      cachedTitle: site.title,
      cachedUrl: site.url,
      x: 6 - names.length + 2 * i,
      y: row,
      size: 'wide',
    };
  });

export const demoWorkspaces = [
  {
    id: 'demo-daily',
    name: 'Daily',
    order: 0,
    isDefault: true,
    updatedAt: 1,
    items: shortcuts('item', ['google', 'youtube', 'github', 'notion', 'chatgpt', 'spotify'], 4),
  },
  {
    id: 'demo-work',
    name: 'Work',
    stamp: 'summit',
    order: 1,
    updatedAt: 1,
    items: [
      {
        instanceId: 'demo-wc-tokyo',
        kind: 'widget',
        widgetType: 'world-clock',
        x: 3,
        y: 4,
        size: 'wide',
        props: {
          cityId: 'tokyo',
          cityName: 'Tokyo',
          country: 'Japan',
          timezone: 'Asia/Tokyo',
          customLabel: 'Tokyo',
          hour12: false,
          showSeconds: false,
        },
      },
      {
        instanceId: 'demo-ts-widget',
        kind: 'widget',
        widgetType: 'timestamp',
        x: 5,
        y: 4,
        size: 'wide',
        props: {
          unit: 'seconds',
          customLabel: 'Unix Epoch',
        },
      },
      {
        instanceId: 'demo-cd-release',
        kind: 'widget',
        widgetType: 'countdown',
        x: 7,
        y: 4,
        size: 'wide',
        props: {
          title: 'Weekly Sync',
          timezone: 'UTC',
          repeat: 'weekly',
          targetDate: '2026-11-20',
          targetTime: '16:00',
          weekday: 5,
          monthDay: 20,
          month: 11,
          showSeconds: false,
        },
      },
      ...shortcuts('work', ['drive', 'figma', 'slack', 'github', 'claude', 'vite'], 5),
    ],
  },
  {
    id: 'demo-travel',
    name: 'Travel',
    stamp: 'dune',
    order: 2,
    updatedAt: 1,
    items: [
      ...shortcuts('travel', ['airbnb', 'pinterest', 'wikipedia', 'google'], 4).map((entry, index) => ({
        ...entry,
        x: [1, 3, 5, 9][index],
      })),
      {
        instanceId: 'demo-travel-notion-plan',
        cachedTitle: 'Notion · Kyoto Trip Plan',
        cachedUrl: 'https://www.notion.so/kyoto-trip-plan',
        x: 7,
        y: 4,
        size: 'wide',
      },
    ],
  },
];
export default demoBookmarks;
