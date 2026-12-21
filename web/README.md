# web/ — the public frontend of catalogue.shadehq.dev

An [Astro](https://astro.build) static site that turns the signed catalogue files in the repo
root into human-readable pages. It is generated at build time; nothing is fetched at runtime.

Branding follows SHADE's design system: the tokens and components are the ones
`shade-site-static/src/styles/redesign.css` applies (monochrome neutrals, borders not shadows,
pills for badges and buttons, the dot-grid motif), with Geist and Geist Mono self-hosted from
`public/fonts/` (SIL OFL, `OFL.txt` alongside) and the logo and favicons from the site's
`public/`. Light and dark follow the visitor's system setting, as the docs do.

- `/` — the listing: modules, presets, revocations, the machine paths
- `/modules/<name>/` — one page per package: description, facts, capabilities, presets using it
- `/presets/<name>/` — one page per preset manifest: localized title/description, packages, settings
- `/404.html` — the not-found page

## The invariant

The repo root **is** the catalogue: instances fetch `index.json`, `revocations.json`,
`packages/*` and `presets/*.json` at their exact paths and verify signatures and SHA-256.
The frontend may only **add** files, never alter a catalogue file. `scripts/assemble.mjs`
enforces this at build time: it copies every top-level catalogue entry into the publish
directory byte-identical, verifies each copy against its source by hash, and fails the build
if any frontend output file would occupy a catalogue path.

## Develop

```sh
cd web
pnpm install
pnpm dev         # http://localhost:4321 — also serves the machine files (/index.json,
                 # /packages/…, /presets/….json) from the repo root, via the dev-only
                 # middleware in astro.config.mjs
pnpm build       # astro build + assemble into web/dist (the publish directory)
pnpm preview     # serves web/dist: the exact published output, machine files included
pnpm check       # astro check: types across the pages and src/
pnpm test        # vitest: catalogue integrity (the index's canonical-JSON hashes vs
                 # the files, as instances verify them), the route parser, revocations
```

The build reads the catalogue from the repo root (one level up); run it from `web/`, or set
`CATALOGUE_ROOT` to the repo root explicitly.

## Deploy (Cloudflare Pages)

The official site is a Cloudflare Pages project connected to this repo, building on every
push. `web/` is a standard Astro project, so Pages' **Root directory** setting does the work:
set it to `web` and the rest is auto-detected.

| Setting | Value |
| --- | --- |
| Root directory | `web` |
| Framework preset | Astro (auto-detected) |
| Build command | auto — runs the `build` script in `web/package.json` (`astro build` + the assemble step) |
| Publish directory | `dist` (relative to the root directory, so `web/dist`) |
| Node version | env var `NODE_VERSION=26` (see `engines` in `web/package.json`) |

Pages detects pnpm from `web/pnpm-lock.yaml` and installs with it. The build runs from
`web/`; the assemble step reads the machine files one level up, which works because Pages
clones the whole repo — the root directory only sets the working directory, not the clone.
The publish directory then contains the frontend **and** byte-identical copies of the machine
files, plus `_headers` (cache and security policy), `robots.txt`, `llms.txt`,
`.well-known/security.txt` and the sitemap.

If auto-detection ever picks something odd (an npm-flavored build command, say — the script
is package-manager agnostic, so it still works), or you prefer everything explicit, the
fallback with Root directory **unset** is:

| Setting | Value |
| --- | --- |
| Build command | `cd web && npx --yes pnpm@12.18.0 install --frozen-lockfile && npx --yes pnpm@12.18.0 run build` |
| Publish directory | `web/dist` |

On the first deploy, verify `/` serves the listing and `/index.json` serves the signed bytes;
if everything 404s, the publish directory is wrong — it is relative to the Root directory
(`dist` with Root directory `web`, `web/dist` without).

After the first deploy: add the custom domain `catalogue.shadehq.dev` in the Pages project,
point the DNS record at the project's `*.pages.dev` name (the zone is already on Cloudflare),
verify the machine paths serve byte-identical files (`/index.json`, `/packages/…`,
`/presets/website.json`), and only then retire the Coolify resource. Instances keep using the
same URL — they verify signatures, not the host.

Cache policy (`web/public/_headers`): `index.json`, `revocations.json` and `presets/*.json`
change in place at the same path, so they are `no-cache`; `packages/*` carries its version in
the filename and is hash-verified against the signed index, so it is cached immutable; HTML
revalidates. The catch-all rule is revalidate-only, so no rule-matching order can make a
machine file long-cacheable.

Security headers (CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`,
`Permissions-Policy`, COOP — the same set as the main site, minus its analytics) are repeated
in every `_headers` rule, so any rule-matching order keeps them. The pages carry no inline
scripts or styles (`build.inlineStylesheets: 'never'` and `vite.build.assetsInlineLimit: 0`
in `astro.config.mjs`; the listing filter is bundled to a file under `/_astro/`), so the CSP
needs no hashes. `public/` also carries `llms.txt`, `.well-known/security.txt`,
`site.webmanifest` with the app icons, and the brand OG image; `src/pages/sitemap.xml.ts`
builds the sitemap from the catalogue data, and every page gets canonical and Open Graph tags.

Custom domain: `catalogue.shadehq.dev` (DNS zone is on Cloudflare; point the record at the
Pages project's `*.pages.dev` name). Instances keep using the same URL — they verify
signatures, not the host.

## Mirrors

The root `Dockerfile` + `Caddyfile` are unchanged and still build a self-contained mirror that
serves the repo root as-is (machine files; the `web/` source comes along, harmlessly, like
`Caddyfile` itself). `.dockerignore` keeps `web/node_modules`, `web/dist` and `web/.astro`
out of that image. A mirror needs no frontend: instances only fetch the machine paths.
