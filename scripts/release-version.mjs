// Updates the documentation for a Komapper release:
//   npm run release-version -- <komapper>
// The Kotlin and KSP versions are read from the tag of that release in the komapper repository.
// It rewrites the version numbers in the pages and in versions.json. For a new major.minor version,
// it also updates the version selector, which keeps only the last version of each major version.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const [komapper] = process.argv.slice(2);
const docsVersion = /^(\d+\.\d+)\.\d+$/.exec(komapper ?? '')?.[1];
if (!docsVersion) {
	console.error('Usage: npm run release-version -- <komapper X.Y.Z>');
	process.exit(1);
}

const root = new URL('../', import.meta.url);
const latestUrl = 'https://www.komapper.org/';
const major = (version) => version.replace(/^v/, '').split('.')[0];

const versionsFile = new URL('versions.json', root);
const versions = JSON.parse(readFileSync(versionsFile, 'utf8'));
const latest = versions.docs[0];
if (komapper.localeCompare(versions.komapper, 'en', { numeric: true }) <= 0) {
	throw new Error(`${komapper} is not newer than ${versions.komapper}`);
}
const isNewMajor = major(komapper) !== major(latest.version);
if (isNewMajor && !existsSync(new URL(`archive/v${major(latest.version)}.tar.xz`, root))) {
	throw new Error(`Run \`npm run archive-version\` first to keep ${latest.version}`);
}

const catalog = `https://raw.githubusercontent.com/komapper/komapper/v${komapper}/gradle/libs.versions.toml`;
const response = await fetch(catalog);
if (!response.ok) {
	throw new Error(`${catalog}: ${response.status}`);
}
const toml = await response.text();
const [kotlin, ksp] = ['kotlin', 'ksp'].map((name) => {
	const version = new RegExp(`^${name} = "([0-9A-Za-z.-]+)"$`, 'm').exec(toml)?.[1];
	if (!version) throw new Error(`No version of ${name} in ${catalog}`);
	return version;
});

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

Object.assign(versions, { komapper, kotlin, ksp });
if (latest.version !== `v${docsVersion}`) {
	if (isNewMajor) {
		latest.url = `/v${major(latest.version)}/`;
	} else {
		versions.docs.shift();
	}
	versions.docs.unshift({ version: `v${docsVersion}`, url: latestUrl });
}
writeFileSync(versionsFile, `${JSON.stringify(versions, null, 2)}\n`);
