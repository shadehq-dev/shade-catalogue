#!/usr/bin/env node
/**
 * Assembles the Cloudflare Pages publish directory (web/dist) after `astro build`:
 * the generated frontend plus byte-identical copies of the catalogue's machine
 * files, then guards the invariant that no frontend file may ever occupy a
 * catalogue path.
 *
 * The repo root is the catalogue: every top-level entry except web/ itself,
 * .git and dotfiles is copied into the publish directory, so a file added at
 * the root for machines (a future flavours/ or sample/, say) is published
 * automatically, exactly like the mirror Dockerfile's `COPY .` does.
 *
 * Run from web/ (npm run build does this). Fails loudly on any collision or
 * byte difference: a publication that would alter a signed file must not ship.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const webRoot = process.cwd();
const root = path.resolve(webRoot, '..');
const dist = path.join(webRoot, 'dist');

const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function walk(dir, visit, prefix = '') {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, visit, rel);
    else visit(rel, abs);
  }
}

function copyRecursive(from, to) {
  const stat = fs.statSync(from);
  if (stat.isDirectory()) {
    fs.mkdirSync(to, { recursive: true });
    for (const entry of fs.readdirSync(from)) {
      copyRecursive(path.join(from, entry), path.join(to, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }
}

// Top-level entries that are not catalogue data.
const skipped = new Set(['web', '.git']);
const isCatalogueEntry = (name) => !skipped.has(name) && !name.startsWith('.');

if (!fs.existsSync(dist)) {
  console.error(`assemble: ${dist} does not exist — did astro build run first?`);
  process.exit(1);
}

// 1. What astro emitted, by relative path.
const emitted = new Map();
walk(dist, (rel, abs) => emitted.set(rel, sha256(abs)));

// 2. The catalogue's machine files, by relative path.
const machine = new Map();
for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  if (!isCatalogueEntry(entry.name)) continue;
  const abs = path.join(root, entry.name);
  if (entry.isDirectory()) walk(abs, (rel, file) => machine.set(rel, file), entry.name);
  else machine.set(entry.name, abs);
}

// 3. Guard: no frontend file may occupy a catalogue path.
const collisions = [...machine.keys()].filter((rel) => emitted.has(rel));
if (collisions.length > 0) {
  console.error('assemble: frontend output collides with catalogue paths, refusing to publish:');
  for (const rel of collisions) console.error(`  ${rel}`);
  process.exit(1);
}

// 4. Copy the machine files in, byte-identical.
for (const [rel, abs] of machine) {
  copyRecursive(abs, path.join(dist, rel));
}

// 5. Verify every copy against its source.
let bad = 0;
for (const [rel, abs] of machine) {
  const copy = path.join(dist, rel);
  if (!fs.existsSync(copy) || sha256(copy) !== sha256(abs)) {
    console.error(`assemble: copy differs from source: ${rel}`);
    bad++;
  }
}
if (bad > 0) process.exit(1);

console.log(
  `assemble: ${dist} ready — ${machine.size} catalogue files (byte-identical), ${emitted.size} frontend files.`,
);
