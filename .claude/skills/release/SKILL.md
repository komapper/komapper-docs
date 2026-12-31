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

It updates the version numbers, builds the site, and opens a pull request from the branch `release-<VERSION>`.

- For a new major version, it first saves the current version to `archive/`, so that it stays available under a path such
  as `/v8/`.
- For a new minor or major version (`X.Y.0`), it merges the branch `next`, which has the pages about the new features. A
  patch version leaves `next` as it is.

If the merge of `next` has conflicts, the workflow fails and changes nothing. Merge `main` into `next` with a pull request
that resolves them, then run the workflow again.

If you cannot run the workflow, do the same on a new branch, and open the pull request yourself:

```bash
npm ci
npm run archive-version   # Only for a new major version. Run it before the next commands
git merge --no-ff origin/next   # Only for X.Y.0
npm ci
npm run release-version -- <VERSION>
npm run build
```

## 2. Review and merge

1. Check the changes:
   - `versions.json`: `komapper`, `kotlin`, and `ksp`. For a new minor version, the first entry of `docs` is replaced.
     For a new major version, an entry is added, and the previous one gets a path such as `/v8/`.
   - The six pages (en/ja `quickstart`, `annotation-processing`, `gradle-plugin`) show the new versions.
   - The workflow does not change the required versions in the text, such as "Kotlin 2.4.0 or later" in `overview`. If the
     release changes the minimum version of Kotlin, Java, or another tool, correct these pages on the same branch.
   - `archive/`: one new file for a new major version, and no change otherwise.
   - For `X.Y.0`, the pages from `next`. Check that the released version really has the features they describe.
2. If the workflow created the pull request, its checks wait until a person selects "Approve workflows to run" there.
3. When the checks pass, ask the user to approve the merge, then merge with a merge commit, not a
   squash, so that Git knows that `next` is merged. This publishes the site.
4. For v9, also change the redirect of `v8-0.komapper.org` (see `archive/README.md`).

## 3. Bring `next` up to date

After a release of `X.Y.0`, `main` contains all of `next`. Move `next` to `main`, so that pages about the following
version start from the published ones:

```bash
git fetch origin
git push origin origin/main:refs/heads/next
```

If the push is rejected, somebody has added commits to `next` in the meantime. Merge `main` into `next` with a pull request
instead.

## 4. Verify

1. The `deploy` job of the `Build` workflow on `main` succeeded.
2. The version selector of https://www.komapper.org/ shows the new version. For a new major version, the previous
   one opens under its new path.
3. Report what succeeded, what failed, and what the user still has to do.

## Safety rules

- Never force-push.
- Do not merge if the changes differ from the description above. Show them to the user first.
