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
   - `forward-merge` opens a `main` -> `next` forward-merge PR. Merge it so
     `next` carries the release commit.

`workflow_dispatch` defaults to `dry_run=true`: verify runs, and publish,
github-release and forward-merge only print what they would do.
