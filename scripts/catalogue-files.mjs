/**
 * The repo root holds two kinds of top-level entries: the catalogue's machine
 * files (index.json, revocations.json, packages/, presets/ — and any future data
 * file a release adds) and the frontend project's own files. This set names the
 * project files; everything else at the root is catalogue data.
 *
 * Both the Pages assemble step (scripts/assemble.mjs) and the dev-only
 * middleware (astro.config.mjs) use this list, so a new machine file at the
 * root is published and served automatically, while project files never leak
 * into the publish directory. Dotfiles are always project files.
 */
export const PROJECT_ENTRIES = new Set([
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'astro.config.mjs',
  'tsconfig.json',
  'vitest.config.ts',
  'wrangler.jsonc',
  'README.md',
  'Caddyfile',
  'Dockerfile',
  'src',
  'public',
  'scripts',
  'test',
  'node_modules',
  'dist',
  '.astro',
  '.git',
]);

/** Whether a top-level entry name is catalogue data (not a project file). */
export const isCatalogueEntry = (name) => !PROJECT_ENTRIES.has(name) && !name.startsWith('.');
