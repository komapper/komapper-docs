# Komapper Documentation

[![Netlify Status](https://api.netlify.com/api/v1/badges/ec21695f-242f-43af-8a30-2d13a84f0637/deploy-status)](https://app.netlify.com/sites/komapper/deploys)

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

Netlify serves https://www.komapper.org/ from version branches, such as `v8.0`. Merging to `main` does not change it.
It deploys `main` to the new hosting on AWS, https://d3m3y70tzkxa95.cloudfront.net/, which will replace Netlify.
See [infra/README.md](infra/README.md).

To release the documentation of a new Komapper version, run the
[Release workflow](https://github.com/komapper/komapper-docs/actions/workflows/release.yml) with the version, such as
`8.1.0`. It opens a pull request. Select "Approve workflows to run" there to start the checks, then merge it.

You can also run `/release 8.1.0` in Claude Code. See [.claude/skills/release/SKILL.md](.claude/skills/release/SKILL.md)
for the details, including the steps for Netlify.
