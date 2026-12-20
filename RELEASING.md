# Releasing material-addons

Feature PRs target `next`. Nothing publishes from `next`; `main` moves only by
release.

1. Open a release PR from `next` into `main`. It bumps `package.json`'s version
   and is the only PR that edits `CHANGELOG.md`.
2. Merge the release PR into `main`. The Release workflow runs on the push to
   `main`:
   - `verify` checks that the commit is on `main` and reads `package.json`'s
     version. If npm already has that version the run is a no-op; otherwise it
     runs `release:pack` and uploads the tarball.
   - `publish` publishes the tarball with npm trusted publishing
     (`--provenance`), under `next` for a prerelease version and `latest` for a
     stable one. No npm token is stored, and no hand-pushed tag is needed.
   - `github-release` creates tag `v<version>` at the release commit and the
     GitHub Release from that version's `CHANGELOG.md` section.
3. After the release, open the `main` -> `next` forward merge by hand so `next`
   carries the release commit. The workflow has no forward-merge job (the
   repository does not let Actions create pull requests).

`workflow_dispatch` is verify-only (a dry run): it runs the checks and never
publishes, tags, or opens a PR. It uses its own concurrency group so it cannot
cancel a pending release run.
