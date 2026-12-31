// CloudFront Function (cloudfront-js-2.0) that runs on every request before the cache lookup.
// S3 does not know directories, so `/docs/` is read from `/docs/index.html`.
function handler(event) {
	const request = event.request;
	const uri = request.uri;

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
	return {
		statusCode: 301,
		statusDescription: 'Moved Permanently',
		headers: { location: { value: location + toQueryString(request.querystring) } },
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
