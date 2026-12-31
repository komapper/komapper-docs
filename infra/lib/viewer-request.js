// CloudFront Function (cloudfront-js-2.0) that runs on every request before the cache lookup.
// S3 does not know directories, so `/docs/` is read from `/docs/index.html`.
function handler(event) {
	const request = event.request;
	const uri = request.uri;

	const host = request.headers.host ? request.headers.host.value.toLowerCase() : '';
	if (host !== 'www.komapper.org' && /(^|\.)komapper\.org$/.test(host)) {
		return redirectToMainSite(host, uri, toQueryString(request.querystring));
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

// `komapper.org` and the other subdomains lead to the same page of www.komapper.org.
// The old versions used to have their own subdomains: `v5-3.komapper.org/docs/` -> `/v5/docs/` on the main site.
// The last version of each major version is kept. v0 and v1 are gone, and v8 is the current version.
// These redirects are temporary: Netlify has no `/v5/`, so browsers must not remember them if the domain goes back to
// Netlify, and the one of v8 changes to `/v8/` when v9 is released.
function redirectToMainSite(host, uri, querystring) {
	const version = /^v(\d+)-\d+\./.exec(host);
	const major = version ? Number(version[1]) : null;
	const prefix = major >= 2 && major <= 7 ? '/v' + major : '';
	const page = major === 0 || major === 1 ? '/' : '/' + uri.replace(/^\//, '');
	return redirect('https://www.komapper.org' + prefix + page + querystring, version ? 302 : 301);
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
