import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'astro/config';
import { isCatalogueEntry } from './scripts/catalogue-files.mjs';

// Dev only: serve the catalogue's machine files from the repo root at their
// exact paths, so the links on the pages (/index.json, /packages/…,
// /presets/….json) work in `pnpm dev` like they do on the published site, where
// scripts/assemble.mjs copies those files into the publish directory. Which
// top-level entries are catalogue data is defined in scripts/catalogue-files.mjs;
// anything else falls through to Astro. Builds are unaffected: this hook only
// runs for the dev server.
function catalogueDevFiles() {
  const root = process.cwd();
  const types = {
    '.json': 'application/json',
    '.md': 'text/markdown; charset=utf-8',
    '.svg': 'image/svg+xml',
  };
  return {
    name: 'catalogue-dev-files',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use((req, res, next) => {
          if (req.method !== 'GET' && req.method !== 'HEAD') return next();
          const url = (req.url ?? '').split('?')[0];
          let rel;
          try {
            rel = decodeURIComponent(url);
          } catch {
            return next();
          }
          const top = rel.replace(/^\/+/, '').split('/')[0];
          if (!top || !isCatalogueEntry(top)) return next();
          const file = path.resolve(root, `.${rel}`);
          if (!file.startsWith(root + path.sep)) return next();
          if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return next();
          res.statusCode = 200;
          res.setHeader('Content-Type', types[path.extname(file)] ?? 'application/octet-stream');
          if (req.method === 'HEAD') return res.end();
          fs.createReadStream(file).pipe(res);
        });
      },
    },
  };
}

// Static output. The build reads the signed catalogue files from the repo root
// and emits HTML into dist/; scripts/assemble.mjs then adds byte-identical
// copies of the machine files to the publish directory. See README.md.
export default defineConfig({
  site: 'https://catalogue.shadehq.dev',
  output: 'static',
  // Styles go to files, never inline <style> tags, so the CSP in public/_headers
  // can stay strict (style-src 'self'). Scripts are bundled to files the same way:
  // assetsInlineLimit 0 keeps even small hoisted scripts out of the HTML.
  build: { inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
  integrations: [catalogueDevFiles()],
});
