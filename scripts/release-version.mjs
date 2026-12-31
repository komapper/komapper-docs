// Updates the documentation for a Komapper release:
//   npm run release-version -- <komapper> <kotlin> <ksp>
// It rewrites the version numbers in the pages and in versions.json. For a new major.minor version,
// it also updates the version selector, which keeps only the last version of each major version.
import { readFileSync, writeFileSync } from 'node:fs';

const [komapper, kotlin, ksp] = process.argv.slice(2);
const docsVersion = /^(\d+\.\d+)\.\d+$/.exec(komapper ?? '')?.[1];
if (!docsVersion || !kotlin || !ksp) {
	console.error('Usage: npm run release-version -- <komapper X.Y.Z> <kotlin> <ksp>');
	process.exit(1);
}

const root = new URL('../', import.meta.url);
const latestUrl = 'https://www.komapper.org/';

const replacements = [
	[/(kotlin\("jvm"\) version ")[^"]*(")/g, kotlin],
	[/(id\("com\.google\.devtools\.ksp"\) version ")[^"]*(")/g, ksp],
	[/(val komapperVersion = ")[^"]*(")/g, komapper],
	[/(id\("org\.komapper\.gradle"\) version ")[^"]*(")/g, komapper],
];
const pages = ['quickstart/index.md', 'reference/annotation-processing.md', 'reference/gradle-plugin.md'];

for (const page of ['docs', 'ja/docs'].flatMap((dir) => pages.map((name) => `src/content/docs/${dir}/${name}`))) {
	const file = new URL(page, root);
	const text = readFileSync(file, 'utf8');
	if (!replacements.some(([pattern]) => text.search(pattern) >= 0)) {
		throw new Error(`No version number found in ${page}`);
	}
	writeFileSync(
		file,
		replacements.reduce(
			(result, [pattern, version]) => result.replace(pattern, (_, before, after) => before + version + after),
			text,
		),
	);
}

const versionsFile = new URL('versions.json', root);
const versions = JSON.parse(readFileSync(versionsFile, 'utf8'));
Object.assign(versions, { komapper, kotlin, ksp });
const latest = versions.docs[0];
if (latest.version !== `v${docsVersion}`) {
	const major = (version) => version.split('.')[0];
	if (major(latest.version) === `v${major(docsVersion)}`) {
		versions.docs.shift();
	} else {
		latest.url = `/${major(latest.version)}/`;
	}
	versions.docs.unshift({ version: `v${docsVersion}`, url: latestUrl });
}
writeFileSync(versionsFile, `${JSON.stringify(versions, null, 2)}\n`);
