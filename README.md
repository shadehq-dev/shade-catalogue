# shade-catalogue

The official SHADE module catalogue, published at <https://catalogue.shadehq.dev>.

The repo root holds two things side by side:

- the **catalogue** — `index.json` (signed), `revocations.json` (signed),
  `packages/*.shade-module.json` (signed packages) and `presets/*.json` (signed preset
  manifests). SHADE instances fetch these at their exact paths and verify every signature
  and SHA-256, so they must stay byte-identical at their paths — a publication only ever
  adds files, never alters them;
- the **frontend project** — a standard [Astro](https://astro.build) static site (`src/`,
  `public/`, `scripts/`, `test/` and the config files) that turns the catalogue files into
  human-readable pages at build time. Nothing is fetched at runtime.

`Dockerfile` + `Caddyfile` build a self-contained static mirror of the machine files, for
self-hosting a byte-identical catalogue (Coolify builds it on every push while the VPS
hosting runs). `.dockerignore` keeps the frontend project out of that image.

## The frontend

- `/` — the listing: modules, presets, revocations, the machine paths
- `/modules/<name>/` — one page per package: description, facts, capabilities, presets using it
- `/presets/<name>/` — one page per preset manifest: localized title/description, packages, settings
- `/404.html` — the not-found page

Branding follows SHADE's design system: the tokens and components are the ones
`shade-site-static/src/styles/redesign.css` applies (monochrome neutrals, borders not
shadows, pills for badges and buttons, the dot-grid motif), with Geist and Geist Mono
self-hosted from `public/fonts/` (SIL OFL, `OFL.txt` alongside) and the logo and favicons
from the site's `public/`. Light and dark follow the visitor's system setting, as the docs do.

## The invariant

Instances fetch `index.json`, `revocations.json`, `packages/*` and `presets/*.json` at their
exact paths and verify signatures and SHA-256. The frontend may only **add** files, never
alter a catalogue file. `scripts/assemble.mjs` enforces this at build time: it copies every
top-level catalogue entry — everything that is not a frontend project file, named in
`scripts/catalogue-files.mjs` — into the publish directory byte-identical, verifies each
copy against its source by hash, and fails the build if any frontend output file would
occupy a catalogue path. A new machine file at the root is therefore published automatically.

## Develop

```sh
pnpm install
pnpm dev         # http://localhost:4321 — also serves the machine files (/index.json,
                 # /packages/…, /presets/….json), via the dev-only middleware in
                 # astro.config.mjs
pnpm build       # astro build + assemble into dist/ (the publish directory)
pnpm preview     # serves dist/: the exact published output, machine files included
pnpm check       # astro check: types across the pages and src/
pnpm test        # vitest: catalogue integrity (the index's canonical-JSON hashes vs
                 # the files, as instances verify them), the route parser, revocations
```

All commands run from the repo root. Set `CATALOGUE_ROOT` to point the build at a different
catalogue root explicitly. `pnpm-workspace.yaml` allows the esbuild and workerd install
scripts (`allowBuilds`, the pnpm v11+ mechanism) — without it, CI installs fail with
ERR_PNPM_IGNORED_BUILDS now that wrangler pulls in workerd.

## Deploy (Cloudflare)

The official site runs on Cloudflare as a Worker serving static assets — in the unified
Workers & Pages dashboard that is one project type. `wrangler.jsonc` at the root configures
it: `assets.directory` points at `dist/`, `not_found_handling` serves our `404.html`, and
the file's presence stops wrangler's auto-config from running `astro add cloudflare` — that
adapter would break the build, because it prerenders through a worker that cannot see the
machine files (assemble copies them into `dist/` only after `astro build`).

Dashboard settings:

| Setting | Value |
| --- | --- |
| Build command | `pnpm run build` (auto-detected; `astro build` + the assemble step) |
| Deploy command | `pnpm wrangler deploy` (wrangler pinned in devDependencies; `npx wrangler deploy` also works and prefers the local pin) |
| Output directory | `dist` (auto-detected) |
| Node version | env var `NODE_VERSION=26` (the build also passes on Node 24) |

`pnpm install --frozen-lockfile` runs automatically before the build, with pnpm pinned via
`packageManager`. The publish directory contains the frontend **and** byte-identical copies
of the machine files, plus `_headers` (cache and security policy — honored by Workers static
assets), `robots.txt`, `llms.txt`, `.well-known/security.txt` and the sitemap.

On the first deploy, verify `/` serves the listing, `/index.json` serves the signed bytes
(compare its SHA-256 with the repo's), and `curl -I` shows the `_headers` cache and security
headers applied.

After the first deploy: attach the custom domain `catalogue.shadehq.dev` to the Worker (the
zone is already on Cloudflare), verify the machine paths serve byte-identical files
(`/index.json`, `/packages/…`, `/presets/website.json`), and only then retire the Coolify
resource. Instances keep using the same URL — they verify signatures, not the host.

Cache policy (`public/_headers`): Workers static assets merges all matching `_headers`
rules (verified live on catalogue.shadehq.dev), so the file is designed for that — security
headers sit only on the `/*` catch-all, and `Cache-Control` sits only in non-overlapping
specific rules, so no path ever gets two concatenated values. `index.json` and
`revocations.json` are `no-cache` and `presets/*` revalidates (machine files that change in
place); `packages/*` and `/_astro/*` are immutable (versioned or content-hashed filenames,
hash-verified against the signed index — a stale copy fails verification rather than
installing wrong bytes); fonts cache for a day; HTML and misc files revalidate.

Security headers (CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`,
`Permissions-Policy`, COOP — the same set as the main site, minus its analytics) sit on the
`/*` catch-all only and merge into every path exactly once. The pages carry no inline
scripts or styles (`build.inlineStylesheets: 'never'` and `vite.build.assetsInlineLimit: 0`
in `astro.config.mjs`; the listing filter is bundled to a file under `/_astro/`), so the CSP
needs no hashes. `public/` also carries `llms.txt`, `.well-known/security.txt`,
`site.webmanifest` with the app icons, and the brand OG image; `src/pages/sitemap.xml.ts`
builds the sitemap from the catalogue data, and every page gets canonical and Open Graph tags.

## Mirrors

The root `Dockerfile` + `Caddyfile` build a self-contained mirror that serves the machine
files at their exact paths. `.dockerignore` keeps the frontend project (`src/`, `public/`,
`scripts/`, `test/`, the config files, `node_modules`, `dist`) out of that image, so a mirror
carries only the catalogue. A mirror needs no frontend: instances only fetch the machine
paths.
