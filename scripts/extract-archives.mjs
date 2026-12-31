// Adds the old versions to the built site. See archive/README.md.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

for (const file of readdirSync(`${root}archive`).filter((name) => name.endsWith('.tar.xz'))) {
	execFileSync('tar', ['-xJf', `archive/${file}`, '-C', 'dist'], { cwd: root, stdio: 'inherit' });
	console.log(`Extracted archive/${file} into dist/`);
}
