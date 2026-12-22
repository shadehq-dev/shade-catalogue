import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../src/canonical-json';
import { catalogue, parseRouteLine, revocationsFor, shape } from '../src/data';

// Run from the repo root (pnpm test does), the same root src/data.ts reads;
// CATALOGUE_ROOT points at a different catalogue root explicitly. The tests
// are shape-aware: they pass against the legacy catalogue (releases 1–3) and
// against the format-3 catalogue the rewritten release job writes.
const root = process.env.CATALOGUE_ROOT ?? process.cwd();

// The index's SHA-256 entries are hashes of the file's canonical JSON, not of
// its raw bytes — the same hash an instance computes in checkIndexedPackage
// (shade/shade/kernel/modules/signing.ts: packageHash).
const hashFile = (file: string) =>
  crypto
    .createHash('sha256')
    .update(canonicalJson(JSON.parse(fs.readFileSync(file, 'utf8'))), 'utf8')
    .digest('hex');

const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));

describe('canonicalJson', () => {
  it('sorts keys by code unit at every level and drops undefined members', () => {
    expect(canonicalJson({ b: 1, a: { d: undefined, c: 2 } })).toBe('{"a":{"c":2},"b":1}');
    expect(canonicalJson([{ z: 1, a: 2 }, null, 'x'])).toBe('[{"a":2,"z":1},null,"x"]');
  });
});

describe('the signed catalogue', () => {
  it('names package manifests whose canonical JSON hash matches the index', () => {
    expect(catalogue.modules.length).toBeGreaterThan(0);
    for (const m of catalogue.modules) {
      const file = path.join(root, m.file);
      expect(fs.existsSync(file), m.file).toBe(true);
      expect(hashFile(file), m.file).toBe(m.sha256);
    }
  });

  it('loads every module with a description from its package manifest', () => {
    for (const m of catalogue.modules) {
      expect(m.description.length, m.name).toBeGreaterThan(0);
      expect(m.capabilities && typeof m.capabilities === 'object', m.name).toBe(true);
    }
  });

  it('serves presets that parse and name their packages', () => {
    expect(catalogue.presets.length).toBeGreaterThan(0);
    for (const p of catalogue.presets) {
      expect(p.name).toBeTruthy();
      expect(Object.keys(p.packages).length, p.name).toBeGreaterThan(0);
      expect(fs.existsSync(path.join(root, p.file)), p.file).toBe(true);
    }
  });

  it('parses revocations.json', () => {
    expect(Array.isArray(catalogue.revocations.keys)).toBe(true);
    expect(Array.isArray(catalogue.revocations.packages)).toBe(true);
  });

  // Legacy shape (releases 1–3): the index names each preset's file and hash.
  it.runIf(shape === 'legacy')('names preset files whose canonical JSON hash matches the index', () => {
    const entries = catalogue.index.presets ?? catalogue.index.flavours ?? [];
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      const file = path.join(root, entry.file);
      expect(fs.existsSync(file), entry.file).toBe(true);
      expect(hashFile(file), entry.file).toBe(entry.sha256);
    }
  });

  // Format 3: the index stores no paths; packages carry .files/ bytes, presets
  // are inline manifests with signed resolved lists, samples are signed bundles.
  it.runIf(shape === 'format-3')('stores no file paths in the index', () => {
    const index = readJson('index.json');
    expect('format' in index).toBe(false);
    for (const entry of index.packages) {
      expect('file' in entry, entry.name).toBe(false);
    }
    for (const manifest of index.presets ?? []) {
      expect(typeof manifest.id).toBe('string');
      expect('file' in manifest).toBe(false);
    }
  });

  it.runIf(shape === 'format-3')('serves each package file’s bytes under their content hash', () => {
    for (const m of catalogue.modules) {
      expect(m.files.length, m.name).toBeGreaterThan(0);
      for (const ref of m.files) {
        expect(ref.bytesPath, `${m.name}/${ref.path}`).toBeTruthy();
        const bytes = path.join(root, ref.bytesPath as string);
        expect(fs.existsSync(bytes), ref.bytesPath ?? ref.path).toBe(true);
        const hash = crypto.createHash('sha256').update(fs.readFileSync(bytes)).digest('hex');
        expect(hash, `${m.name}/${ref.path}`).toBe(ref.hash);
      }
    }
  });

  it.runIf(shape === 'format-3')('serves each preset’s signed resolved list, matching the index', () => {
    const index = readJson('index.json');
    for (const p of catalogue.presets) {
      const list = readJson(p.file);
      expect(list.kind).toBe('preset');
      expect(list.id).toBe(p.name);
      expect(list.modules.length).toBeGreaterThan(0);
      for (const m of list.modules) {
        if (m.sha256 === undefined) continue; // a built-in module
        const entry = index.packages.find((e: any) => e.name === m.name);
        expect(entry, m.name).toBeTruthy();
        expect(m.version).toBe(entry.version);
        expect(m.sha256).toBe(entry.sha256);
      }
      expect(p.resolved.map((m) => m.name)).toEqual(list.modules.map((m: any) => m.name));
    }
  });

  it.runIf(shape === 'format-3')('serves sample content for the presets that offer it', () => {
    for (const p of catalogue.presets) {
      if (!p.sample) {
        expect(p.sampleFile).toBeNull();
        continue;
      }
      expect(p.sampleFile).toBeTruthy();
      const sample = readJson(p.sampleFile as string);
      expect(sample.kind).toBe('sample');
      expect(sample.id).toBe(p.name);
      expect(Object.keys(sample.files).length).toBe(p.sampleFileCount);
    }
    expect(catalogue.samples.length).toBe(
      catalogue.presets.filter((p) => p.sample).length,
    );
  });

  it.runIf(shape === 'format-3')('names revoked keys by id and fingerprint, packages by sha256', () => {
    const list = readJson('revocations.json');
    expect(list.kind).toBe('revocations');
    for (const key of list.keys) {
      expect(typeof key.id).toBe('string');
      expect(key.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    }
    for (const hash of list.packages) {
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});

describe('parseRouteLine', () => {
  it('parses a route with an auth annotation', () => {
    expect(parseRouteLine('GET /components/:name (session)')).toEqual({
      method: 'GET',
      path: '/components/:name',
      auth: 'session',
      mutating: false,
    });
  });

  it('parses a route without an annotation and marks mutating methods', () => {
    expect(parseRouteLine('POST /builds')).toEqual({
      method: 'POST',
      path: '/builds',
      auth: null,
      mutating: true,
    });
    expect(parseRouteLine('DELETE /redirects/:id (session)')?.mutating).toBe(true);
  });

  it('leaves non-route lines alone', () => {
    expect(parseRouteLine('fonts.googleapis.com')).toBeNull();
    expect(parseRouteLine('hears packages.module.switched')).toBeNull();
    expect(parseRouteLine('rebuild')).toBeNull();
    expect(parseRouteLine('from setting buildHookUrl')).toBeNull();
  });
});

describe('revocationsFor', () => {
  it('finds nothing while the revocation list is empty', () => {
    expect(revocationsFor('website')).toEqual([]);
  });
});
