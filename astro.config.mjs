import { satteri } from '@astrojs/markdown-satteri';
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import starlightLinksValidator from 'starlight-links-validator';

// Page labels come from the `sidebar.label` or `title` of each page, so only groups need a translation.
const group = (label, ja, items) => ({ label, translations: { ja }, items });
const pages = (base, names) => names.map((name) => `${base}/${name}`);

// `npm run archive-version` sets this to build the current version as an old one, under a path such as `/v8/`.
const archivePath = process.env.ARCHIVE_PATH;

const analyticsId = 'G-5Q1TPK6BTP';

export default defineConfig({
	site: 'https://www.komapper.org',
	trailingSlash: 'always',
	...(archivePath ? { base: archivePath } : { redirects: { '/en': '/' } }),
	markdown: {
		processor: satteri({
			features: {
				// Enables explicit heading IDs, such as `## Overview {#overview}`.
				headingAttributes: true,
				directive: true,
				// Enables definition lists: a term, and `: description` on the next line.
				definitionList: true,
			},
		}),
	},
	integrations: [
		starlight({
			title: 'Komapper',
			description: 'Kotlin ORM for JDBC and R2DBC',
			logo: { src: './src/assets/logo.svg' },
			favicon: '/favicons/favicon.ico',
			head: [
				{ tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/favicons/apple-touch-icon.png' } },
				{ tag: 'meta', attrs: { property: 'og:image', content: 'https://www.komapper.org/background.png' } },
				...(archivePath ? [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }] : []),
				{ tag: 'script', attrs: { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${analyticsId}` } },
				{
					tag: 'script',
					content: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${analyticsId}');`,
				},
			],
			locales: {
				root: { label: 'English', lang: 'en' },
				ja: { label: '日本語', lang: 'ja' },
			},
			social: [
				{ icon: 'github', label: 'GitHub', href: 'https://github.com/komapper/komapper' },
				{ icon: 'x.com', label: 'X', href: 'https://x.com/komapper' },
				{ icon: 'slack', label: 'Slack', href: 'https://kotlinlang.slack.com/messages/komapper/' },
			],
			...(archivePath
				? { routeMiddleware: './src/archive-banner.ts' }
				: { editLink: { baseUrl: 'https://github.com/komapper/komapper-docs/edit/main/' } }),
			lastUpdated: true,
			customCss: ['./src/styles/custom.css'],
			components: {
				Footer: './src/components/Footer.astro',
				ThemeSelect: './src/components/ThemeSelect.astro',
			},
			// The links in the pages have no base path yet, so `npm run archive-version` checks them itself.
			plugins: archivePath ? [] : [starlightLinksValidator()],
			sidebar: [
				...pages('docs', ['overview', 'quickstart', 'recipes', 'examples']),
				group('Reference', 'リファレンス', [
					...pages('docs/reference', [
						'database',
						'database-config',
						'dialect',
						'data-type',
						'entity-class',
						'annotation-processing',
					]),
					group('Queries', 'クエリ', [
						'docs/reference/query/introduction',
						group(
							'Query DSL',
							'クエリのDSL',
							pages('docs/reference/query/querydsl', [
								'select',
								'insert',
								'update',
								'delete',
								'template',
								'command',
								'schema',
								'script',
								'expression',
								'builder',
							]),
						),
						...pages('docs/reference/query', ['composition', 'debugging']),
					]),
					...pages('docs/reference', [
						'association',
						'transaction',
						'logging',
						'performance',
						'troubleshooting',
						'starter',
						'quarkus',
						'gradle-plugin',
					]),
				]),
			],
		}),
	],
});
