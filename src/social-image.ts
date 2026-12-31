// Adds the image that social media, such as X, show for a link to a page.
// X puts the page title over the bottom left of the image, so the images have no text there.
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';

const images = {
	en: { file: 'og-en.png', alt: 'Komapper: the type-safe ORM for server-side Kotlin' },
	ja: { file: 'og-ja.png', alt: 'Komapper: サーバーサイドKotlinのためのタイプセーフなORM' },
};

export const onRequest = defineRouteMiddleware((context) => {
	const { head, locale } = context.locals.starlightRoute;
	const { file, alt } = locale === 'ja' ? images.ja : images.en;
	const properties = {
		'og:image': `https://www.komapper.org/${file}`,
		'og:image:width': '1200',
		'og:image:height': '630',
		'og:image:alt': alt,
	};
	for (const [property, content] of Object.entries(properties)) {
		head.push({ tag: 'meta', attrs: { property, content } });
	}
});
