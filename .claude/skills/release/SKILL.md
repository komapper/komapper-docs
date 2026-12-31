---
name: release
description: Release a new version of the Komapper documentation site. Performs the main-branch release (version bumps, version selector update, new version branch), archives the previous version branch, and updates the Netlify configuration. Use when asked to release the docs for a new Komapper version, e.g. "/release 6.2.0".
---

# Komapper docs release

Releases a new version of https://www.komapper.org/ following the process described in README.md.

**Argument**: the full Komapper version to release, e.g. `6.2.0`. If not given, ask the user.

**Derived values** (compute these up front and use them consistently):

- `NEW_BRANCH`: `v` + major.minor of the Komapper version (`6.2.0` → `v6.2`).
- `OLD_BRANCH`: the version at the top of the `docs` list in `versions.json` on main
  (the entry whose url is `https://www.komapper.org/`), e.g. `v6.1`.
- `OLD_SUBDOMAIN`: `OLD_BRANCH` with `.` replaced by `-`, plus the domain, e.g. `v6-1.komapper.org`.

**Netlify site**: name `komapper`, site_id `ec21695f-242f-43af-8a30-2d13a84f0637`
(the site_id also appears in the README status badge URL).

## 1. Preconditions

- Current branch is `main`, working tree is clean, and `git pull` reports up to date. Stop and ask if not.
- Check Netlify API access: `netlify api getSite --data '{"site_id": "ec21695f-242f-43af-8a30-2d13a84f0637"}'`.
  Requires the `netlify` CLI and either a logged-in session or `NETLIFY_AUTH_TOKEN`.
  If this fails, do NOT abort: continue with the git/gradle steps and collect the Netlify
  steps as manual instructions to present at the end.

## 2. Determine dependency versions

- Fetch `https://raw.githubusercontent.com/komapper/komapper/v<VERSION>/gradle/libs.versions.toml`
  and read `kotlin = "..."` and `ksp = "..."` from the `[versions]` section.
- If the tag does not exist yet, show the user what you found and ask for the Kotlin/KSP versions.

## 3. Release on main

1. Run `npm ci`, then `npm run release-version -- <VERSION> <KOTLIN> <KSP>`. This updates the version numbers
   in the pages and in `versions.json`. For a new major.minor version it also puts `NEW_BRANCH`
   at the top of the `docs` list in `versions.json`. `OLD_BRANCH` is removed from the list if it has the same major
   version, and gets a URL such as `/v8/` otherwise. In that case, the pages of `OLD_BRANCH` must be added to
   `archive/`, and the redirects of the old subdomains must include them (see `archive/README.md`). There is no step for this yet, so stop and ask the user.
2. Run `npm run build`, then review `git diff` and confirm it has the expected shape:
   - `versions.json`: the three version numbers, and the `docs` list updated as described above.
   - The six pages (en/ja `quickstart`, `annotation-processing`, `gradle-plugin`) show the new versions.
   Show the user a short diff summary. If anything looks wrong, stop before committing.
3. `main` accepts changes only through pull requests. Commit on a branch such as `release-<VERSION>` with message
   `Release <NEW_BRANCH>`, e.g. `Release v6.2` (same style as previous release commits), and open a pull request.
4. When the checks pass, ask the user to approve the merge, then merge. This also deploys `main` to AWS.
   Update the local branch: `git checkout main && git pull`.
5. Create the new branch from it and push: `git branch NEW_BRANCH && git push origin NEW_BRANCH`.
   Always push BEFORE switching the Netlify production branch, otherwise Netlify
   tries to build a branch that does not exist.

## 4. Switch the Netlify production branch

1. `netlify api getSite --data '{"site_id": "..."}'` — note `build_settings.repo_branch`
   (should be `OLD_BRANCH`) and `build_settings.allowed_branches`.
2. Update `repo_branch` to `NEW_BRANCH` by sending the FULL repo payload
   (the only shape that works — verified during the v7.0 release, June 2026). `cmd` and `dir` are for the
   Hugo-based version branches; `netlify.toml` overrides them on the branches built with Starlight:

   ```
   netlify api updateSite --data '{"site_id": "ec21695f-242f-43af-8a30-2d13a84f0637", "body": {"repo": {"provider": "github", "installation_id": 19700619, "repo_path": "komapper/komapper-docs", "repo_url": "https://github.com/komapper/komapper-docs", "repo_branch": "<NEW_BRANCH>", "allowed_branches": [], "cmd": "cd themes/docsy && git submodule update -f --init && cd ../.. && hugo", "dir": "public"}}}'
   ```

   Shapes that do NOT work (both tried during the v7.0 release):
   - `{"body": {"build_settings": {"repo_branch": ...}}}` — returns 200 but is silently
     ignored by Netlify.
   - `{"body": {"repo": {"repo_branch": ...}}}` with only `repo_branch` — rejected with
     422 Unprocessable Entity.

   CRITICAL — `allowed_branches` must be passed explicitly as `[]` in the payload.
   If it is omitted, Netlify resets it to `[<repo_branch>]`, which restricts branch deploys
   to only the production branch and breaks the old-version subdomain builds. An EMPTY list
   means ALL branches get branch deploys — this is the current configuration (verified
   June 2026). Never set it to a non-empty list; that would restrict branch deploys to only
   the listed branches and break the builds of the other version subdomains. Only if
   `getSite` showed an already non-empty list, preserve that list (with `OLD_BRANCH`
   included) instead of `[]`.
3. Verify with `getSite` that BOTH values are correct: `build_settings.repo_branch` is now
   `NEW_BRANCH` AND `build_settings.allowed_branches` is still `[]` (or the preserved
   non-empty list). Do not trust the updateSite response alone — a 200 does not mean the
   change was applied.
4. If the API does not work, tell the user to do it in the Netlify UI:
   Site configuration → Build & deploy → Continuous deployment → Branches and deploy contexts.

## 5. Archive the old branch

The steps depend on what `OLD_BRANCH` is built with.

- **v8.0 and older (Hugo, has `config.toml`)**:
  1. `git checkout OLD_BRANCH` (pull if it tracks a remote branch).
  2. Run `./gradlew archive`. This sets `archived_version = true`, `algolia_docsearch = false`,
     `offlineSearch = true`, uncomments the `latest` entry in the versions list, and moves
     `OLD_BRANCH` to its subdomain URL. Version branches older than v7.0 carry an `archive` task that does
     NOT update the `[[params.versions]]` list, so edit it manually there.
  3. Review `git diff` (compare with the previous `Archive vX.Y` commit), then commit with
     message `Archive vX.Y` and push.
  4. `git checkout main`.
- **v8.1 and later (Starlight, has `versions.json`)**: there is no archive step yet. Stop and ask the user.

## 6. Old-version subdomain

- Automatic deploy subdomains are enabled (`branch_deploy_custom_domain = "komapper.org"`,
  verified June 2026): every branch deploy is served at `<branch-slug>.komapper.org`, and
  branch `v6.1` slugifies to `v6-1`.
  So no action is needed — just check that `https://OLD_SUBDOMAIN/` resolves after the
  `OLD_BRANCH` branch deploy finishes.
- Fallback if `branch_deploy_custom_domain` is no longer set: the user must add the subdomain
  manually in the Netlify UI: Domain management → Branch subdomains → add `OLD_SUBDOMAIN`
  for branch `OLD_BRANCH`.

## 7. Verify end to end

1. Poll `netlify api listSiteDeploys --data '{"site_id": "..."}'` until the latest deploy for
   `NEW_BRANCH` and the latest deploy for `OLD_BRANCH` both have `"state": "ready"`
   (check every ~30s, give up after ~10 minutes and report).
2. `curl -s https://www.komapper.org/` — the page must contain `NEW_BRANCH` (version selector).
3. `curl -s https://OLD_SUBDOMAIN/` — must return the docs for `OLD_BRANCH`; ideally the
   archived-version banner is present.
4. Report a final checklist: what succeeded, what failed, and any remaining manual Netlify steps.

## Safety rules

- Never force-push.
- Never commit if the diff deviates from the expected shape — show the user first.
- If a step fails halfway, report exactly which steps are done and which remain, so the
  release can be resumed manually.
