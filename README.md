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
