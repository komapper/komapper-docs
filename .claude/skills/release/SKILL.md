---
name: release
description: Release the Komapper documentation for a new Komapper version. Runs the release workflow, which opens a pull request with the new version numbers, and publishes it by merging. Use when asked to release the docs for a new Komapper version, e.g. "/release 8.1.0".
---

# Komapper docs release

**Argument**: the full Komapper version to release, e.g. `8.1.0`. If not given, ask the user. The version must
already be tagged in komapper/komapper.

## 1. Create the pull request

Run the `Release` workflow (`.github/workflows/release.yml`) on `main` with the version:

```bash
gh workflow run release.yml --ref main -f version=<VERSION>
```

It updates the version numbers, builds the site, and opens a pull request from the branch `release-<VERSION>`. For a new
major version, it first saves the current version to `archive/`, so that it stays available under a path such as `/v8/`.

If you cannot run the workflow, do the same on a new branch, and open the pull request yourself:

```bash
npm ci
npm run archive-version   # Only for a new major version. Run it before the next command
npm run release-version -- <VERSION>
npm run build
```

Pages about features of a new major version must be merged after this pull request. Otherwise, they get into the saved
pages of the previous version.

## 2. Review and merge

1. Check the changes:
   - `versions.json`: `komapper`, `kotlin`, and `ksp`. For a new minor version, the first entry of `docs` is replaced.
     For a new major version, an entry is added, and the previous one gets a path such as `/v8/`.
   - The six pages (en/ja `quickstart`, `annotation-processing`, `gradle-plugin`) show the new versions.
   - The workflow does not change the required versions in the text, such as "Kotlin 2.4.0 or later" in `overview`. If the
     release changes the minimum version of Kotlin, Java, or another tool, correct these pages on the same branch.
   - `archive/`: one new file for a new major version, and no change otherwise.
2. If the workflow created the pull request, its checks wait until a person selects "Approve workflows to run" there.
3. When the checks pass, ask the user to approve the merge, then merge. This publishes the site.
4. For v9, also change the redirect of `v8-0.komapper.org` (see `archive/README.md`).

## 3. Verify

1. The `deploy` job of the `Build` workflow on `main` succeeded.
2. The version selector of https://www.komapper.org/ shows the new version. For a new major version, the previous
   one opens under its new path.
3. Report what succeeded, what failed, and what the user still has to do.

## Safety rules

- Never force-push.
- Do not merge if the changes differ from the description above. Show them to the user first.
