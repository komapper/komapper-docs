// Adds the old versions to the built site. See archive/README.md.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

for (const file of readdirSync(`${root}archive`).filter((name) => name.endsWith('.tar.xz'))) {
	execFileSync('tar', ['-xJf', `archive/${file}`, '-C', 'dist'], { cwd: root, stdio: 'inherit' });
	console.log(`Extracted archive/${file} into dist/`);
}

// The deployment deletes the files that are not in dist/, so a missing version must stop the build.
const { docs } = JSON.parse(readFileSync(`${root}versions.json`, 'utf8'));
const missing = docs.filter(({ url }) => url.startsWith('/') && !existsSync(`${root}dist${url}index.html`));
if (missing.length > 0) {
	throw new Error(`Not found in archive/: ${missing.map(({ version }) => version).join(', ')}`);
}
