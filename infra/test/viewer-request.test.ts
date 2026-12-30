import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = readFileSync(new URL('../lib/viewer-request.js', import.meta.url), 'utf8');
const handler = new Function(`${source}; return handler;`)();
const run = (uri: string, querystring = {}) => handler({ request: { uri, querystring } });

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
