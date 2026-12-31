# Komapper Documentation

[![Build](https://github.com/komapper/komapper-docs/actions/workflows/build.yml/badge.svg?branch=main)](https://github.com/komapper/komapper-docs/actions/workflows/build.yml)

The source of https://www.komapper.org/, built with [Starlight](https://starlight.astro.build/).

## Development

Node.js 24 or later is required.

```bash
npm ci
npm run dev      # Development server at http://localhost:4321 (the search works only after a build)
npm run build    # Build into dist/ and check the internal links
npm run preview  # Serve dist/
```

## Contributing to these docs

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Release steps

Merging to `main` publishes the site at https://www.komapper.org/, which runs on AWS. See
[infra/README.md](infra/README.md). Pages about unreleased features go to the `next` branch, and are published with the
next minor or major version.

To release the documentation of a new Komapper version, run the
[Release workflow](https://github.com/komapper/komapper-docs/actions/workflows/release.yml) with the version, such as
`8.1.0`. It opens a pull request. Select "Approve workflows to run" there to start the checks, then merge it.

You can also run `/release 8.1.0` in Claude Code. See [.claude/skills/release/SKILL.md](.claude/skills/release/SKILL.md)
for the details.
