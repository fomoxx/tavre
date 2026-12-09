import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
mkdirSync('releases', { recursive: true });
const output = resolve('releases', 'tavre-' + pkg.version + '.zip');
// Synchronize an existing archive too; removed chunks must never survive a rebuild.
execFileSync('zip', ['-q', '-r', '-FS', output, '.'], { cwd: 'build' });
console.log(output);
