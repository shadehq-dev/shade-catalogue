import fs from 'node:fs';
import path from 'node:path';

/**
 * The catalogue data behind the public frontend, read at build time from the
 * repo root: the signed index.json, the signed package manifests it names, the
 * preset manifests and resolved lists, the sample content and the signed
 * revocations.json. Nothing here is fetched at runtime; the pages are static.
 *
 * Run the build from the repo root (pnpm build does); set CATALOGUE_ROOT to
 * point at a different catalogue root explicitly.
 *
 * Two catalogue shapes are read, so the site keeps working across the
 * republication:
 *
 * - legacy (releases 1–3, format 2): the index names each package's file
 *   (`entry.file`) and each preset's file (`{ name, file, sha256 }`); a package
 *   file carries its files inline; a preset file is the manifest itself.
 * - format 3 (the rewritten release job): the index names no files — a
 *   package's manifest sits at the derived `packages/<name>-<version>.json`
 *   with its files' bytes at `packages/<name>-<version>.files/<sha256>`, and
 *   each preset's manifest is inline in the index (`presets`), its signed
 *   resolved list at `presets/<id>.json` and its sample content at
 *   `sample/<id>.json`. Revocations name keys as `{ id, fingerprint }` and
 *   packages by their sha256.
 *
 * The shape is detected from the index itself (`shape` below); both shapes
 * parse into the same ModuleInfo/PresetInfo views the pages render.
 */

export type CatalogueShape = 'legacy' | 'format-3';

export interface IndexEntry {
  name: string;
  version: string;
  /**
   * The signed package manifest's path, relative to the catalogue root: the
   * index's `file` field (legacy) or the derived `packages/<name>-<version>.json`
   * (format 3, whose index stores no paths).
   */
  file: string;
  sha256: string;
  shade: string;
  signer: string;
}

export interface Capability {
  need: string;
  params: Record<string, unknown>;
  lines: string[];
}

/** One file of a format-3 package manifest; the bytes sit at `bytesPath`. */
export interface PackageFileRef {
  path: string;
  hash: string;
  size?: number;
  binary?: boolean;
  /**
   * Where the file's bytes are served, relative to the catalogue root:
   * `packages/<name>-<version>.files/<hash>` (format 3); null for legacy
   * packages, whose files travel inline in the manifest.
   */
  bytesPath: string | null;
}

export interface ModuleInfo extends IndexEntry {
  description: string;
  capabilities: Record<string, Capability>;
  uses: string[];
  bundled: string[];
  /** Format 2 name; format 1 files called the same thing `adminPlaces`. */
  dashPlaces: Record<string, unknown>;
  /** Format 3: the modules this package builds on, name → version range. */
  requires: Record<string, string>;
  /** Format 3: the manifest's file list; legacy packages have none (files inline). */
  files: PackageFileRef[];
}

/** One module of a format-3 preset's resolved list, in install order. */
export interface ResolvedModule {
  name: string;
  version?: string;
  sha256?: string;
  requires?: string[];
}

export interface PresetInfo {
  /** The preset's id (format 3) or name (legacy); used in the page URLs. */
  name: string;
  /**
   * The signed preset file's path, relative to the catalogue root: the index's
   * `file` (legacy) or the derived `presets/<id>.json`, the resolved list
   * (format 3, whose manifest lives inline in the index).
   */
  file: string;
  title: Record<string, string>;
  description: Record<string, string>;
  language: string;
  /** Format 3: the starter's name (the owner-to-be); null for legacy presets. */
  starter: string | null;
  /** The packages the preset installs, name → version range, both shapes. */
  packages: Record<string, string>;
  /** Format 3: the built-in modules the preset switches on. */
  modules: string[];
  /** Format 3: the resolved list from presets/<id>.json, in install order. */
  resolved: ResolvedModule[];
  /** Legacy only: the preset's default settings. */
  settings: Record<string, unknown>;
  /** Whether the preset offers sample content (legacy `sample`, format 3 `sampleContent`). */
  sample: boolean;
  /** Format 3 with sample content: the signed sample file's path (`sample/<id>.json`). */
  sampleFile: string | null;
  /** Format 3 with sample content: how many files the sample bundle holds. */
  sampleFileCount: number;
}

export interface SampleInfo {
  id: string;
  /** The signed sample file's path, relative to the catalogue root. */
  file: string;
  sequence: number;
  date: string;
  files: Record<string, { text?: string; base64?: string }>;
}

export interface Catalogue {
  index: any;
  revocations: any;
  modules: ModuleInfo[];
  presets: PresetInfo[];
  samples: SampleInfo[];
  shape: CatalogueShape;
}

const readJson = (root: string, rel: string): any =>
  JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));

const exists = (root: string, rel: string): boolean => fs.existsSync(path.join(root, rel));

/** The package manifest's path, as the instance's fetch derives it (format 3). */
const packagePath = (name: string, version: string): string => `packages/${name}-${version}.json`;

/** A package file's bytes, by content hash, as the instance's fetch derives it (format 3). */
const packageFilePath = (name: string, version: string, hash: string): string =>
  `packages/${name}-${version}.files/${hash}`;

/**
 * Reads a catalogue root into the views the pages render, detecting the shape
 * from the index: a numeric `format` field or a `file` on a package entry means
 * the legacy shape; otherwise the format-3 shape (no `format`, no stored paths,
 * preset manifests inline).
 */
export function loadCatalogue(root: string): Catalogue {
  const index = readJson(root, 'index.json');
  const revocations = readJson(root, 'revocations.json');

  const entries: any[] = Array.isArray(index.packages) ? index.packages : [];
  const legacy =
    typeof index.format === 'number' || entries.some((entry) => typeof entry?.file === 'string');
  const shape: CatalogueShape = legacy ? 'legacy' : 'format-3';

  const modules: ModuleInfo[] = entries.map((entry) => {
    const file = typeof entry.file === 'string' ? entry.file : packagePath(entry.name, entry.version);
    const pkg = readJson(root, file);
    const refs: any[] = Array.isArray(pkg.files) ? pkg.files : [];
    return {
      name: entry.name,
      version: entry.version,
      file,
      sha256: entry.sha256,
      shade: entry.shade,
      signer: entry.signer,
      description: pkg.description ?? '',
      capabilities: pkg.capabilities ?? {},
      uses: pkg.uses ?? [],
      bundled: pkg.bundled ?? [],
      dashPlaces: pkg.dashPlaces ?? pkg.adminPlaces ?? {},
      requires: pkg.requires ?? {},
      files: refs.map((ref) => ({
        path: ref.path,
        hash: ref.hash,
        size: ref.size,
        binary: ref.binary,
        bytesPath: legacy ? null : packageFilePath(entry.name, entry.version, ref.hash),
      })),
    };
  });

  // Presets. Format 3: the index carries each preset's manifest inline (an
  // `id`, no `file`); the signed resolved list sits at the derived
  // presets/<id>.json and the sample content at sample/<id>.json. Legacy: the
  // index names the preset's file (`presets`, or format 1's `flavours`); fall
  // back to scanning presets/ when the index names none, so an older index
  // still builds.
  const presetsDir = path.join(root, 'presets');
  const presetEntries: any[] =
    Array.isArray(index.presets) && index.presets.length > 0
      ? index.presets
      : Array.isArray(index.flavours) && index.flavours.length > 0
        ? index.flavours
        : fs.existsSync(presetsDir)
          ? fs
              .readdirSync(presetsDir)
              .filter((f) => f.endsWith('.json'))
              .sort()
              .map((f) => ({ file: `presets/${f}` }))
          : [];

  const presets: PresetInfo[] = presetEntries.map((entry) => {
    if (typeof entry?.id === 'string' && typeof entry?.file !== 'string') {
      // Format 3: the manifest is inline in the signed index.
      const manifest = entry;
      const id = manifest.id;
      const listFile = `presets/${id}.json`;
      const list = exists(root, listFile) ? readJson(root, listFile) : null;
      const sampleFile = manifest.sampleContent ? `sample/${id}.json` : null;
      const sample = sampleFile && exists(root, sampleFile) ? readJson(root, sampleFile) : null;
      return {
        name: id,
        file: listFile,
        title: manifest.title ?? {},
        description: manifest.description ?? {},
        language: manifest.language ?? '',
        starter: typeof manifest.starter === 'string' ? manifest.starter : null,
        packages: Object.fromEntries(
          (Array.isArray(manifest.packages) ? manifest.packages : []).map((p: any) => [p.name, p.range]),
        ),
        modules: Array.isArray(manifest.modules) ? manifest.modules : [],
        resolved: (Array.isArray(list?.modules) ? list.modules : []).map((m: any) => ({
          name: m.name,
          version: m.version,
          sha256: m.sha256,
          requires: m.requires,
        })),
        settings: {},
        sample: manifest.sampleContent ?? false,
        sampleFile,
        sampleFileCount: sample ? Object.keys(sample.files ?? {}).length : 0,
      };
    }
    // Legacy: the index names the preset's file (or the directory scan found it).
    const file = typeof entry?.file === 'string' ? entry.file : `presets/${entry?.name}.json`;
    const p = readJson(root, file);
    return {
      name: p.name ?? entry?.name ?? path.basename(file, '.json'),
      file,
      title: p.title ?? {},
      description: p.description ?? {},
      language: p.language ?? '',
      starter: null,
      packages: p.packages ?? {},
      modules: [],
      resolved: [],
      settings: p.settings ?? {},
      sample: p.sample ?? false,
      sampleFile: null,
      sampleFileCount: 0,
    };
  });

  // Format 3 sample content: one signed file per preset that offers it.
  const samples: SampleInfo[] = presets
    .filter((p) => p.sampleFile !== null && exists(root, p.sampleFile))
    .map((p) => {
      const s = readJson(root, p.sampleFile as string);
      return {
        id: s.id ?? p.name,
        file: p.sampleFile as string,
        sequence: s.sequence ?? 0,
        date: s.date ?? '',
        files: s.files ?? {},
      };
    });

  return { index, revocations, modules, presets, samples, shape };
}

const root = process.env.CATALOGUE_ROOT ?? process.cwd();

export const catalogue: Catalogue = loadCatalogue(root);
export const shape: CatalogueShape = catalogue.shape;

/** The presets whose package list names this module. */
export const presetsUsingIn = (cat: Catalogue, moduleName: string): PresetInfo[] =>
  cat.presets.filter((p) => moduleName in p.packages);

/** The presets whose package list names this module, in the default catalogue. */
export const presetsUsing = (moduleName: string): PresetInfo[] => presetsUsingIn(catalogue, moduleName);

/**
 * The raw revocation entries that name this module or preset.
 *
 * Legacy shape: the list's package entries are matched defensively by name,
 * because their exact shape was only fixed once the first one existed.
 * Format 3: packages are revoked by their sha256, so a module matches when its
 * index entry's hash is listed, and a preset when any package in its resolved
 * list (or manifest) is revoked. The list is empty until a revocation happens.
 */
export function revocationsForIn(cat: Catalogue, name: string): string[] {
  const listed: unknown[] = Array.isArray(cat.revocations.packages) ? cat.revocations.packages : [];
  if (cat.shape === 'legacy') {
    return listed
      .map((e) => (typeof e === 'string' ? e : JSON.stringify(e)))
      .filter(
        (e) => e === name || e.startsWith(`${name}@`) || e.includes(`"${name}"`),
      );
  }
  const revoked = new Set(listed.filter((e): e is string => typeof e === 'string'));
  const found: string[] = [];
  const hashOf = new Map(cat.modules.map((m) => [m.name, m.sha256]));
  const own = hashOf.get(name);
  if (own && revoked.has(own)) found.push(own);
  const preset = cat.presets.find((p) => p.name === name);
  if (preset) {
    for (const m of preset.resolved) {
      if (m.sha256 && revoked.has(m.sha256) && !found.includes(m.sha256)) found.push(m.sha256);
    }
    for (const pkgName of Object.keys(preset.packages)) {
      const hash = hashOf.get(pkgName);
      if (hash && revoked.has(hash) && !found.includes(hash)) found.push(hash);
    }
  }
  return found;
}

/** The raw revocation entries that name this module or preset, in the default catalogue. */
export const revocationsFor = (name: string): string[] => revocationsForIn(catalogue, name);

/** A revoked key as the pages show it: its id and, format 3, its fingerprint. */
export interface RevokedKeyView {
  id: string;
  fingerprint: string | null;
}

/** The revocation list's keys, normalised for rendering (legacy entries may be plain strings). */
export const revokedKeysIn = (cat: Catalogue): RevokedKeyView[] =>
  (Array.isArray(cat.revocations.keys) ? cat.revocations.keys : []).map((k: any) =>
    k && typeof k === 'object'
      ? { id: String(k.id ?? ''), fingerprint: typeof k.fingerprint === 'string' ? k.fingerprint : null }
      : { id: String(k), fingerprint: null },
  );

/** The revocation list's keys, normalised, in the default catalogue. */
export const revokedKeys = (): RevokedKeyView[] => revokedKeysIn(catalogue);

/** The revocation list's revoked package hashes (format 3) or entries (legacy). */
export const revokedPackagesIn = (cat: Catalogue): string[] =>
  (Array.isArray(cat.revocations.packages) ? cat.revocations.packages : []).map((e: unknown) =>
    typeof e === 'string' ? e : JSON.stringify(e),
  );

/** The revocation list's revoked package hashes, in the default catalogue. */
export const revokedPackages = (): string[] => revokedPackagesIn(catalogue);

/**
 * A capability line that names an HTTP route, such as
 * "GET /components/:name (session)" or "POST /builds/report (token)".
 * Lines that are not routes (hosts, event names, plain words) parse to null.
 */
export interface RouteLine {
  method: string;
  path: string;
  auth: string | null;
  /** True for POST, PUT, PATCH and DELETE; GET reads stay outlined. */
  mutating: boolean;
}

const ROUTE = /^(GET|POST|PUT|PATCH|DELETE)\s+(\S+?)(?:\s+\(([^)]*)\))?$/;

export function parseRouteLine(line: string): RouteLine | null {
  const m = ROUTE.exec(line.trim());
  if (!m) return null;
  const method = m[1];
  return {
    method,
    path: m[2],
    auth: m[3] ?? null,
    mutating: method !== 'GET',
  };
}

const LABELS: Record<string, string> = {
  http: 'HTTP routes',
  network: 'Network access',
  subscribe: 'Event subscriptions',
  personalData: 'Personal data',
  allowedSources: 'Allowed sources',
  dashPlaces: 'Dash places',
  adminPlaces: 'Admin places',
  fromSettings: 'From settings',
};

/** A capability or param key as a human label: personalData -> "Personal data". */
export const humanize = (key: string): string =>
  LABELS[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

/** A param value (string, array or nested object) as one readable line. */
export const formatValue = (value: unknown): string => {
  if (Array.isArray(value)) return value.map(formatValue).join(', ');
  if (value && typeof value === 'object') {
    return Object.entries(value)
      .map(([k, v]) => `${humanize(k)}: ${formatValue(v)}`)
      .join('; ');
  }
  return String(value);
};
