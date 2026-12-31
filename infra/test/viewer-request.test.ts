import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = readFileSync(new URL('../lib/viewer-request.js', import.meta.url), 'utf8');
const handler = new Function(`${source}; return handler;`)();
const run = (uri: string, querystring = {}, host = 'www.komapper.org') =>
	handler({ request: { uri, querystring, headers: { host: { value: host } } } });

test('a directory is read from index.html', () => {
	assert.equal(run('/').uri, '/index.html');
	assert.equal(run('/ja/docs/quickstart/').uri, '/ja/docs/quickstart/index.html');
});

test('a file is passed as it is', () => {
	assert.equal(run('/llms.txt').uri, '/llms.txt');
	assert.equal(run('/_astro/index.abc.css').uri, '/_astro/index.abc.css');
});

test('a directory without the trailing slash is redirected', () => {
	const response = run('/docs/quickstart');
	assert.equal(response.statusCode, 301);
	assert.equal(response.headers.location.value, '/docs/quickstart/');
});

test('the redirect keeps the query string', () => {
	const querystring = {
		a: { value: '1' },
		b: { value: '2', multiValue: [{ value: '2' }, { value: '3' }] },
		c: { value: '' },
	};
	assert.equal(run('/docs', querystring).headers.location.value, '/docs/?a=1&b=2&b=3&c');
});

test('the redirect never leaves the site', () => {
	for (const uri of ['//localhost', '/\\localhost', '///localhost/docs', '/\t/localhost', '/\r\n\\localhost', '']) {
		const { value } = run(uri).headers.location;
		assert.equal(new URL(value, 'https://site.invalid/').origin, 'https://site.invalid');
	}
});

test('a subdomain of an old version is redirected to the same page of its major version', () => {
	const location = (host: string, uri: string, querystring = {}) => {
		const response = run(uri, querystring, host);
		assert.equal(response.statusCode, host.startsWith('v8-') ? 302 : 301);
		return response.headers.location.value;
	};
	const site = 'https://www.komapper.org';
	assert.equal(location('v7-0.komapper.org', '/'), `${site}/v7/`);
	assert.equal(location('v5-3.komapper.org', '/ja/docs/quickstart/'), `${site}/v5/ja/docs/quickstart/`);
	assert.equal(location('V2-0.komapper.org', '/docs/', { a: { value: '1' } }), `${site}/v2/docs/?a=1`);
	assert.equal(location('v8-0.komapper.org', '/docs/quickstart/'), `${site}/docs/quickstart/`);
	assert.equal(location('v1-18.komapper.org', '/docs/quickstart/'), `${site}/`);
	assert.equal(location('v0-9.komapper.org', '/'), `${site}/`);
	assert.equal(location('v7-0.komapper.org', '//site.invalid/'), `${site}/v7//site.invalid/`);
	assert.equal(location('v8-0.komapper.org', '@site.invalid/'), `${site}/@site.invalid/`);
});

test('the domain without www and other subdomains are redirected to the same page', () => {
	for (const host of ['komapper.org', 'main.komapper.org']) {
		const response = run('/ja/docs/', { a: { value: '1' } }, host);
		assert.equal(response.statusCode, 301);
		assert.equal(response.headers.location.value, 'https://www.komapper.org/ja/docs/?a=1');
	}
});

test('another host is not redirected', () => {
	for (const host of ['www.komapper.org', 'd1.cloudfront.net', 'v7-0.komapper.org.site.invalid', 'xkomapper.org']) {
		assert.equal(run('/docs/', {}, host).uri, '/docs/index.html');
	}
});
