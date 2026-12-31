# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

The documentation site of Komapper, an ORM library for server-side Kotlin supporting JDBC and R2DBC.
It is a static site built with Astro and the Starlight theme, in English and Japanese, and deployed at
https://www.komapper.org/.

## Commands

```bash
npm ci
npm run dev      # Development server at http://localhost:4321
npm run build    # Build into dist/; fails on broken internal links and anchors
npm run release-version -- <komapper>  # Update the version numbers for a release
npm run archive-version  # Save the current version to archive/ before the release of a new major version
```

Always run `npm run build` before committing.

## Structure

- `src/content/docs/docs/`: English pages, served under `/docs/`
- `src/content/docs/ja/docs/`: Japanese pages, served under `/ja/docs/`
- `src/content/docs/index.mdx`, `src/content/docs/ja/index.mdx`: landing pages
- `astro.config.mjs`: site settings and the sidebar
- `src/components/`: overrides of Starlight components (version selector, footer), and components used in pages, such as `ChildPages` and `Supporters`
- `versions.json`: current versions and the entries of the version selector
- `archive/`: old versions as built files, which `npm run build` extracts into paths such as `dist/v7/` (see
  `archive/README.md`)
- `public/`: files served as they are, including the hand-written `llms.txt`
- `renovate.json`, `.npmrc`, `infra/.npmrc`: dependency updates by Renovate, which waits 7 days after a release. `npm install`
  also ignores younger releases (npm 11.10 or later)
- `infra/`: AWS CDK app for the hosting on S3 and CloudFront, and the DNS (see `infra/README.md`). Do not run
  `cdk deploy`; the maintainer reviews `cdk diff` and deploys

## Writing Pages

- Change the English and Japanese pages together
- Give every heading an explicit ID that is the same in both languages: `## Overview {#overview}`
- Do not change page paths or heading IDs, because other sites link to them
- Link to other pages with absolute paths: `/docs/reference/entity-class/#overview`, and
  `/ja/docs/...` from a Japanese page
- Use `:::note` and `:::caution` for notes and warnings, closed with `:::`
- When you add a page, add it to the sidebar in `astro.config.mjs` and to `public/llms.txt`

## Versions and Releases

- Merging to `main` publishes the site at https://www.komapper.org/ (the `deploy` job in `.github/workflows/build.yml`).
  Pages about released features and corrections go there
- Pages about unreleased features go to the `next` branch: start the branch from `next`, and set it as the base of the
  pull request. The release of the next minor or major version merges `next` into `main`. Change only pages there, not
  workflows or scripts, and do not open a pull request from `next` itself
- `main` always has the latest released version. The last version of each older major version is in `archive/`
- The version branches, such as `v8.0`, are from the time of Netlify. Do not change or delete them: they are kept for
  going back (see `infra/README.md`)
- To release, use the `release` skill (`.claude/skills/release/SKILL.md`)
