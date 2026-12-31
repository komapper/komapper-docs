// Shows a notice on every page of an archived version.
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { docs } from '../versions.json';

const { version } = docs[0];

export const onRequest = defineRouteMiddleware((context) => {
	const { entry, locale } = context.locals.starlightRoute;
	entry.data.banner = {
		content:
			locale === 'ja'
				? `これは${version}のドキュメントで、更新は終了しています。<a href="https://www.komapper.org/ja/">最新版</a>をご覧ください。`
				: `This is the documentation of ${version}, which is no longer updated. See the <a href="https://www.komapper.org/">latest version</a>.`,
	};
});
