# Format-3 dry-run fixture

Real output of the rewritten release job (workspace `scripts/module-catalogue/`,
format 3), produced by its dry run with a throwaway test key (id `test`) — never
a real release key. The package payloads are small mock format-3 builds passed
through the job's own `--packages` path (the path CI uses); the shapes, paths,
signatures and hashes are exactly what the job writes for a real release.

Regenerate from the shade-workspace root:

```sh
node scripts/module-catalogue/index.mjs <empty-checkout> --dry-run \
  --packages <folder of unsigned builds> --source <source folder>
```

The source folder was the job's own `scripts/module-catalogue/source` with the
website preset's `sampleContent` set to `true` and a `sample/website.json`
added, so the fixture also covers `sample/<id>.json`.

`test/format3-fixture.test.ts` reads this folder through `loadCatalogue` and
checks the frontend parses every new shape: index entries without `file`,
packages with `.files/` bytes, inline preset manifests with their resolved
lists, sample content and the revocation list.
