# shade-catalogue

The official SHADE module catalogue, published at <https://catalogue.shadehq.dev>.

The repo root **is** the catalogue: `index.json` (signed), `revocations.json` (signed),
`packages/*.shade-module.json` (signed packages) and `presets/*.json` (signed preset
manifests). SHADE instances fetch these at their exact paths and verify every signature and
SHA-256, so these files must stay byte-identical at their paths — a publication only ever
adds files, never alters them.

- `web/` — the public frontend (Astro static site) generated from these files at build time;
  see [web/README.md](web/README.md). Deployed on Cloudflare Pages, building on every push.
- `Dockerfile` + `Caddyfile` — a self-contained static mirror of the repo root, for
  self-hosting a byte-identical catalogue (Coolify builds it on every push while the VPS
  hosting runs).

## Known issue

The signed `index.json` (sequence 1, 2026-12-17) predates the "wire format 2 prep" commit
(`0eda175`), which rewrote every package file and renamed `flavours/` to `presets/` without
re-signing the index. As published today:

- every package's actual SHA-256 differs from the hash the index declares, so an instance
  verifying files against the index refuses them all (fail-closed: nothing installs wrong
  bytes, but nothing installs);
- the index's preset entry still points at `flavours/website.json`, which 404s — the file
  lives at `presets/website.json`.

Fixing it means re-signing and republishing the index (a new sequence) with the current file
hashes and the `presets/` paths — part of the release process, not of the frontend. The
integrity test in `web/` (`pnpm test`) checks exactly this and goes green once the re-signed
index lands.
