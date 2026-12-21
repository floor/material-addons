# Development

Component metadata supplies the package entries and build inputs. Set `public` to expose the standard package entry and use `barrel` for exports in the shared barrel. Document the component in its own `README.md`, and link it from the root README.

The usual stylesheet lives at `src/styles/components/_<name>.scss`. To include a browser check, add its title to `checks` and put the script at `scripts/check-<name>.mjs`.

To ship a custom element, add `element` to the metadata and put the wrapper at `src/elements/<name>.ts`. Its optional `barrel` lists the exports to include in the shared element entry. A matching `src/styles/elements/_<name>.scss` ships as registered shadow styles and as plain CSS.

The build writes the local barrels and Sass index. The pack step writes the publishable manifest. Commit the component files and metadata. CI rejects committed copies of the generated lists.

```bash
bun install                 # dependencies
bun test                    # the tests
bun run ts:check            # the types
bun run dev                 # build into dist/, and again on each change
bun run build --production  # the build a release ships
bun run check:package       # the packed package: its files, its manifest, its entry points
bun run readme:check        # the examples of every README and guide, in Chromium
bun run check:components avatar        # avatar styles, native activation, and adapters, in Chromium
bun run check:components alert         # alert severities, variants, dismiss lifecycle, and adapters, in Chromium
bun run check:components rating        # rating half steps, form value, and adapters, in Chromium
bun run check:components stepper       # stepper focus and validation, in Chromium
bun run check:components stepper-adapters # framework stepper bindings, in Chromium
bun run link:material       # use the material checkout in ../material
```

Some of them need something first.

- `check:package` compares the packed files with the release's list, so it needs the production build.
- The browser checks need a build and Chromium. Install Chromium with `npx playwright install chromium`.
- `link:material` needs `../material` to be built.

## Releasing

Feature PRs go into next; a release PR goes from next into main, bumps `package.json` and is the only PR that edits `CHANGELOG.md`. Merging it into main publishes the version through the release workflow; see [RELEASING.md](../RELEASING.md).

`release:pack` runs the types, tests, production build, packed package check and Chromium checks. Use it in the source checkout to stage the published manifest. Plain npm pack stops before writing an archive.
