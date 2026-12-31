// CloudFront Function (cloudfront-js-2.0) that runs on every request before the cache lookup.
// S3 does not know directories, so `/docs/` is read from `/docs/index.html`.
function handler(event) {
	const request = event.request;
	const uri = request.uri;

	// The old versions used to have their own subdomains: `v5-3.komapper.org/docs/` -> `/v5/docs/` on the main site.
	// The last version of each major version is kept. v0 and v1 are gone. v8 is the current
	// version, and its redirect is temporary because it changes to `/v8/` when v9 is released.
	const host = request.headers.host ? request.headers.host.value.toLowerCase() : '';
	const version = /^v(\d+)-\d+\.komapper\.org$/.exec(host);
	if (version) {
		const major = Number(version[1]);
		const prefix = major >= 2 && major <= 7 ? '/v' + major : '';
		const page = major >= 2 ? '/' + uri.replace(/^\//, '') : '/';
		const location = 'https://www.komapper.org' + prefix + page + toQueryString(request.querystring);
		return redirect(location, major >= 8 ? 302 : 301);
	}

	if (uri.endsWith('/')) {
		request.uri = uri + 'index.html';
		return request;
	}

	const name = uri.slice(uri.lastIndexOf('/') + 1);
	if (name.includes('.')) {
		return request;
	}

	// `/docs` -> `/docs/`. The leading slashes are reduced to one, because browsers read `//host` and `/\host`
	// as another site. They also ignore control characters, so these are removed first.
	const path = uri.replace(/[\x00-\x1f\x7f]/g, '').replace(/^[/\\]+/, '');
	const location = path === '' ? '/' : '/' + path + '/';
	return redirect(location + toQueryString(request.querystring), 301);
}

function redirect(location, statusCode) {
	return {
		statusCode: statusCode,
		statusDescription: statusCode === 301 ? 'Moved Permanently' : 'Found',
		headers: { location: { value: location } },
	};
}

function toQueryString(querystring) {
	const pairs = [];
	Object.keys(querystring).forEach((key) => {
		const param = querystring[key];
		(param.multiValue || [param]).forEach((item) => {
			pairs.push(item.value === '' ? key : key + '=' + item.value);
		});
	});
	return pairs.length > 0 ? '?' + pairs.join('&') : '';
}
