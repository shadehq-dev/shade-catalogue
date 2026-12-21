import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../src/canonical-json';
import { catalogue, parseRouteLine, revocationsFor } from '../src/data';

// Run from web/ (pnpm test), so the repo root — the catalogue — is one level up,
// the same relative root src/data.ts reads.
const root = path.resolve(process.cwd(), '..');

// The index's SHA-256 entries are hashes of the file's canonical JSON, not of
// its raw bytes — the same hash an instance computes in checkIndexedPackage
// (shade/shade/kernel/modules/signing.ts: packageHash).
const hashFile = (file: string) =>
  crypto
    .createHash('sha256')
    .update(canonicalJson(JSON.parse(fs.readFileSync(file, 'utf8'))), 'utf8')
    .digest('hex');

describe('canonicalJson', () => {
  it('sorts keys by code unit at every level and drops undefined members', () => {
    expect(canonicalJson({ b: 1, a: { d: undefined, c: 2 } })).toBe('{"a":{"c":2},"b":1}');
    expect(canonicalJson([{ z: 1, a: 2 }, null, 'x'])).toBe('[{"a":2,"z":1},null,"x"]');
  });
});

describe('the signed catalogue', () => {
  it('names package files whose canonical JSON hash matches the index', () => {
    expect(catalogue.index.packages.length).toBeGreaterThan(0);
    for (const entry of catalogue.index.packages) {
      const file = path.join(root, entry.file);
      expect(fs.existsSync(file), entry.file).toBe(true);
      expect(hashFile(file), entry.file).toBe(entry.sha256);
    }
  });

  it('names preset files whose canonical JSON hash matches the index', () => {
    const entries = catalogue.index.presets ?? catalogue.index.flavours ?? [];
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      const file = path.join(root, entry.file);
      expect(fs.existsSync(file), entry.file).toBe(true);
      expect(hashFile(file), entry.file).toBe(entry.sha256);
    }
  });

  it('loads every module with a description from its package file', () => {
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
