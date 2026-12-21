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

## Deploy (Cloudflare Pages)

The official site is a Pages project connected to this repo, building on every push. `web/`
is a standard Astro project, so set Pages' **Root directory** to `web` and the framework,
package manager, build command and publish directory (`dist`) are auto-detected — the build
script in `web/package.json` already includes the assemble step that copies the machine files
into the publish directory. Also set env var `NODE_VERSION=26` and add the custom domain
`catalogue.shadehq.dev`, pointing its DNS record at the Pages project. Full details, a
fallback build command and the cutover order are in [web/README.md](web/README.md); the
`_headers` cache and security rules travel with the repo.
