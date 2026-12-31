# Old versions

The pages of the old versions as built files. `npm run build` extracts them into `dist/`, so they are served under
paths such as `/v7/`. They are not rebuilt.

## v8 and later

Before the release of a new major version, `npm run archive-version` builds the current version for a path such as `/v8/`
and saves it as `v8.tar.xz`. The release workflow runs it. The pages show a notice and have `noindex`.

For v9, also extend the range of the redirects in `infra/lib/viewer-request.js` and its test, so that
`v8-0.komapper.org` leads to `/v8/`. The maintainer then runs `cdk deploy`. Later versions have no subdomain.

## v2 to v7

`v2-v7.tar.xz` holds the last version of each major version: v2.2, v3.1, v4.0, v5.7, v6.1, and v7.0. They were built
with Hugo and published at subdomains such as `v7-0.komapper.org`. The files were downloaded from there on 2026-12-31,
with these changes:

- The addresses within the site start with `/vN/`, including those used by the search
- The version menu lists only the versions above, and "latest" is a link to `/`
- `noindex` keeps the pages out of search engines
- The "Edit this page" and "Create child page" links, the Netlify badge, the RSS feeds, and the sitemaps are removed

## Correcting a file

Extract the archive, edit the file, and create the archive again:

```bash
mkdir /tmp/old-versions
tar -xJf archive/v2-v7.tar.xz -C /tmp/old-versions
tar -cJf archive/v2-v7.tar.xz -C /tmp/old-versions v2 v3 v4 v5 v6 v7
```
