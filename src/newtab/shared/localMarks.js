// Only exact web hosts get a bundled mark. Never send a URL to a third party.
const marks = {
  'google.com': 'google',
  'youtube.com': 'youtube',
  'github.com': 'github',
  'open.spotify.com': 'spotify',
  'spotify.com': 'spotify',
  'notion.so': 'notion',
  'notion.com': 'notion',
  'chatgpt.com': 'openai',
  'openai.com': 'openai',
  'drive.google.com': 'drive',
  'discord.com': 'discord',
  'slack.com': 'slack',
  'figma.com': 'figma',
  'netflix.com': 'netflix',
  'reddit.com': 'reddit',
  'airbnb.com': 'airbnb',
  'pinterest.com': 'pinterest',
  'canva.com': 'canva',
  'claude.ai': 'claude',
  'wikipedia.org': 'wikipedia',
  'typescriptlang.org': 'typescript',
  'vite.dev': 'vite',
  'nodejs.org': 'nodejs',
  'developers.cloudflare.com': 'cloudflare',
};

export function localMark(url) {
  if (!/^https?:\/\//i.test(url)) return '';
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return Object.hasOwn(marks, host) ? './marks/' + marks[host] + '.svg' : '';
  } catch {
    return '';
  }
}
