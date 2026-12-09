// PROPFIND Depth:1 discovers independently owned device files; no mutable index is needed.
export const DEVICE_FILE_PREFIX = 'device-';
export const deviceFileUrl = (directory, id) =>
  new URL(`${DEVICE_FILE_PREFIX}${encodeURIComponent(id)}.json`, directory).href;
const decodeXml = (text) =>
  text.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (entity, name) => {
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    if (named[name]) return named[name];
    const number = name[1]?.toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : entity;
  });
export function listDeviceFiles(xml, directory) {
  if (!/<(?:[\w.-]+:)?multistatus(?:\s|>|\/)/i.test(xml)) throw new Error('syncListingFailed');
  const root = new URL(directory),
    result = new Set();
  for (const match of xml.matchAll(/<(?:[\w.-]+:)?href\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?href\s*>/gi)) {
    const href = decodeXml(match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim());
    let url;
    try {
      url = new URL(href, directory);
    } catch {
      continue;
    }
    const name = url.pathname.slice(root.pathname.length);
    if (
      url.origin === root.origin &&
      url.pathname.startsWith(root.pathname) &&
      /^device-[\w%-]+\.json$/.test(name) &&
      !url.search &&
      !url.hash
    )
      result.add(url.href);
  }
  return [...result].sort();
}
