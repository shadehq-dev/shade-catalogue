import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  loadCatalogue,
  presetsUsingIn,
  revocationsForIn,
  revokedKeysIn,
  type Catalogue,
} from '../src/data';

// The real output of the rewritten release job's dry run (throwaway test key,
// mock package payloads through the job's own --packages path) — see the
// fixture's README.md. These tests pin the frontend to the format-3 shapes:
// index entries without file paths, packages with .files/ bytes, inline preset
// manifests with signed resolved lists, sample content, revocations by hash.
const fixture = fileURLToPath(new URL('./fixtures/format3-dry-run', import.meta.url));
const cat: Catalogue = loadCatalogue(fixture);

const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(fixture, rel), 'utf8'));

describe('the format-3 dry-run fixture', () => {
  it('detects the format-3 shape', () => {
    expect(cat.shape).toBe('format-3');
  });

  it('reads index entries with derived package manifest paths and no stored file field', () => {
    const index = readJson('index.json');
    expect(index.kind).toBe('index');
    expect('format' in index).toBe(false);
    expect(cat.modules.length).toBe(index.packages.length);
    for (const m of cat.modules) {
      expect(m.file).toBe(`packages/${m.name}-${m.version}.json`);
      const entry = index.packages.find((e: any) => e.name === m.name);
      expect('file' in entry).toBe(false);
      expect(m.sha256).toBe(entry.sha256);
      expect(m.signer).toBe(entry.signer);
      expect(fs.existsSync(path.join(fixture, m.file)), m.file).toBe(true);
    }
  });

  it('reads each package manifest with its files and .files/ byte paths', () => {
    for (const m of cat.modules) {
      const manifest = readJson(m.file);
      expect(manifest.kind).toBe('package');
      expect(manifest.format).toBe(3);
      expect(m.description).toBe(manifest.description);
      expect(m.files.map((f) => f.path)).toEqual(manifest.files.map((f: any) => f.path));
      for (const ref of m.files) {
        expect(ref.bytesPath).toBe(`packages/${m.name}-${m.version}.files/${ref.hash}`);
        const bytes = fs.readFileSync(path.join(fixture, ref.bytesPath as string));
        expect(crypto.createHash('sha256').update(bytes).digest('hex')).toBe(ref.hash);
      }
    }
    // The mock commerce package requires payments; the view carries it.
    const commerce = cat.modules.find((m) => m.name === 'commerce');
    expect(commerce?.requires).toEqual({ payments: '^0.1.0' });
  });

  it('reads the inline preset manifest, its resolved list and its sample content', () => {
    expect(cat.presets.length).toBe(1);
    const p = cat.presets[0];
    expect(p.name).toBe('website');
    expect(p.starter).toBe('owner');
    expect(p.language).toBe('en');
    expect(p.title.en).toBe('Website');
    expect(p.packages).toEqual({ website: '^0.1.0', forms: '^0.1.0', analytics: '^0.1.0' });
    expect(p.sample).toBe(true);

    // The resolved list at the derived presets/<id>.json.
    expect(p.file).toBe('presets/website.json');
    const list = readJson(p.file);
    expect(list.kind).toBe('preset');
    expect(p.resolved.map((m) => m.name)).toEqual(['website', 'forms', 'analytics']);
    for (const m of p.resolved) {
      const entry = cat.modules.find((candidate) => candidate.name === m.name);
      expect(m.version).toBe(entry?.version);
      expect(m.sha256).toBe(entry?.sha256);
    }

    // The sample bundle at the derived sample/<id>.json.
    expect(p.sampleFile).toBe('sample/website.json');
    expect(p.sampleFileCount).toBe(2);
    expect(cat.samples.length).toBe(1);
    expect(cat.samples[0].id).toBe('website');
    expect(Object.keys(cat.samples[0].files).sort()).toEqual(['content/home.json', 'media/logo.txt']);
  });

  it('finds the presets using a module through the normalised package map', () => {
    expect(presetsUsingIn(cat, 'website').map((p) => p.name)).toEqual(['website']);
    expect(presetsUsingIn(cat, 'commerce')).toEqual([]);
  });

  it('matches format-3 revocations by package hash, not by name', () => {
    const website = cat.modules.find((m) => m.name === 'website');
    const revoked: Catalogue = {
      ...cat,
      revocations: { kind: 'revocations', keys: [], packages: [website!.sha256] },
    };
    expect(revocationsForIn(revoked, 'website')).toEqual([website!.sha256]);
    expect(revocationsForIn(revoked, 'forms')).toEqual([]);
    // A preset matches when a package in its resolved list is revoked.
    expect(revocationsForIn(revoked, 'website-preset-missing')).toEqual([]);
    const presetRevoked: Catalogue = {
      ...cat,
      revocations: { kind: 'revocations', keys: [], packages: [cat.presets[0].resolved[1].sha256!] },
    };
    expect(revocationsForIn(presetRevoked, 'website')).toEqual([cat.presets[0].resolved[1].sha256!]);
  });

  it('normalises revoked keys for rendering', () => {
    expect(revokedKeysIn(cat)).toEqual([]);
    const withKeys: Catalogue = {
      ...cat,
      revocations: {
        kind: 'revocations',
        keys: [{ id: 'main', fingerprint: 'a'.repeat(64) }],
        packages: [],
      },
    };
    expect(revokedKeysIn(withKeys)).toEqual([{ id: 'main', fingerprint: 'a'.repeat(64) }]);
  });
});
