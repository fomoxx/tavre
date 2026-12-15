// Run from the project root with node scripts/standalone.mjs.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { build } from 'vite';

const types = { '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
function dataUrl(path) {
  const bytes = readFileSync('public' + path);
  // Keep the filename selector used for sizing individual bundled marks.
  const fragment = path.startsWith('/marks/') ? '#' + path : '';
  return `data:${types[extname(path)]};base64,${bytes.toString('base64')}${fragment}`;
}

// Wrap the whole path expression, including concatenated texture names and
// template literals in wallpaper previews.
function rewritePaths(code, tree) {
  const expressions = [];
  function visit(node) {
    if (['Literal', 'TemplateLiteral', 'BinaryExpression'].includes(node.type)) {
      const text = code.slice(node.start, node.end);
      if (/^['"`](?:url\(")?\.?\/(?:img|marks|orbit)\//.test(text)) {
        expressions.push(node);
        return;
      }
    }
    for (const child of Object.values(node).flat()) {
      if (child?.type) visit(child);
    }
  }
  visit(tree);
  for (const { start, end } of expressions.sort((a, b) => b.start - a.start)) {
    code = code.slice(0, start) + '__image(' + code.slice(start, end) + ')' + code.slice(end);
  }
  return code;
}

function images() {
  const files = {};
  for (const dir of ['img', 'marks', 'orbit']) {
    for (const name of readdirSync('public/' + dir)) {
      if (!/\.(svg|webp)$/.test(name)) continue;
      const path = '/' + dir + '/' + name;
      files[path] = dataUrl(path);
    }
  }
  return files;
}

const { output } = await build({
  configFile: 'vite.demo.config.js',
  base: '/',
  build: {
    write: false,
    copyPublicDir: false,
    modulePreload: false,
    cssCodeSplit: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
  plugins: [
    {
      name: 'standalone-images',
      generateBundle(_, bundle) {
        for (const file of Object.values(bundle)) {
          if (file.type === 'chunk') file.code = rewritePaths(file.code, this.parse(file.code));
        }
      },
    },
  ],
});

const entry = output.find((item) => item.isEntry);
const css = output.find((item) => item.fileName.endsWith('.css'));
const page = output.find((item) => item.fileName === 'newtab.html');
if (!entry || !css || !page || output.length !== 3) throw new Error('Expected one JS, CSS and HTML file');

const licenses = [
  'LICENSE',
  'node_modules/vue/LICENSE',
  'public/fonts/OFL.txt',
  'public/orbit/CREDITS.txt',
  'public/marks/CREDITS.txt',
]
  .map((path) => readFileSync(path, 'utf8'))
  .join('\n');
// Share the two large horizon images between CSS and the wallpaper previews.
const styles = css.source.replace(/\/fonts\/[\w.-]+/g, dataUrl);
const script = String.raw`const __images = ${JSON.stringify(images())};
function __image(value) {
  return value.replace(/\.?(\/(?:img|marks|orbit)\/[\w.-]+\.(?:svg|webp))/g, (_, path) => __images[path]);
}
document.getElementById('tavre-styles').textContent = __image(${JSON.stringify(styles)});
${entry.code}`.replace(/<\/script/gi, '<\\/script');
const html = page.source
  .replace('/img/logo.ico', () => dataUrl('/img/logo.ico'))
  .replace(/<link rel="stylesheet"[^>]+>/, '<style id="tavre-styles"></style>')
  .replace(/<script [^>]+src="[^"]+"><\/script>/, () => `<script type="module">${script}</script>`)
  .replace('</head>', () => `<!--\n${licenses}\n-->\n</head>`);
if (html.includes(entry.fileName) || html.includes(css.fileName)) throw new Error('Demo assets were not inlined');

mkdirSync('releases', { recursive: true });
const path = resolve('releases/tavre.html');
writeFileSync(path, html);
console.log(path);
