// Saves the current version as an old one, before the release of a new major version:
//   npm run archive-version
// It builds the pages for a path such as `/v8/` and writes them to archive/v8.tar.xz. See archive/README.md.
import { execFileSync } from 'node:child_process';
import { existsSync, globSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const { version } = JSON.parse(readFileSync(`${root}versions.json`, 'utf8')).docs[0];
const name = version.split('.')[0];
const output = `${root}.astro/archive/${name}`;

execFileSync('npx', ['--no-install', 'astro', 'build', '--outDir', output], {
	cwd: root,
	stdio: 'inherit',
	env: { ...process.env, ARCHIVE_PATH: `/${name}` },
});

// These belong to the whole site.
for (const file of globSync(['404.html', 'llms.txt', 'robots.txt', 'sitemap*.xml'], { cwd: output })) {
	rmSync(`${output}/${file}`);
}

// Starlight adds the base path to its own links, but not to the links written in the pages.
const pages = new Map();
for (const file of globSync('**/*.html', { cwd: output })) {
	const html = readFileSync(`${output}/${file}`, 'utf8')
		.replace(/<link rel="sitemap"[^>]*>/g, '')
		.replace(/(\s(?:href|src)=")(\/(?!\/)[^"]*)/g, (match, attribute, path) =>
			path.startsWith(`/${name}/`) ? match : `${attribute}/${name}${path}`,
		);
	writeFileSync(`${output}/${file}`, html);
	pages.set(`/${name}/${file}`, html);
}

const broken = new Set();
for (const [page, html] of pages) {
	for (const [, link] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
		const url = new URL(link, `https://site.invalid${page}`);
		if (url.host !== 'site.invalid') continue;
		const path = decodeURIComponent(url.pathname).replace(/\/$/, '/index.html');
		const target = pages.get(path);
		const id = decodeURIComponent(url.hash.slice(1));
		if (!existsSync(`${root}.astro/archive${path}`) || (target && id && !target.includes(` id="${id}"`))) {
			broken.add(`${page}: ${link}`);
		}
	}
}
if (broken.size > 0) {
	throw new Error(`Broken links:\n${[...broken].join('\n')}`);
}

execFileSync('tar', ['-cJf', `archive/${name}.tar.xz`, '-C', '.astro/archive', name], { cwd: root, stdio: 'inherit' });
console.log(`Saved ${version} to archive/${name}.tar.xz (${pages.size} pages)`);
