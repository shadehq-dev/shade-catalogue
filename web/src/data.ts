import fs from 'node:fs';
import path from 'node:path';

/**
 * The catalogue data behind the public frontend, read at build time from the
 * repo root (one level up from web/): the signed index.json, the signed
 * package files it names, the preset manifests in presets/ and the signed
 * revocations.json. Nothing here is fetched at runtime; the pages are static.
 *
 * Run the build from web/ (npm run build) so process.cwd() is web/; set
 * CATALOGUE_ROOT to point at the repo root explicitly if you run from elsewhere.
 */

export interface IndexEntry {
  name: string;
  version: string;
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

export interface ModuleInfo extends IndexEntry {
  description: string;
  capabilities: Record<string, Capability>;
  uses: string[];
  bundled: string[];
  adminPlaces: Record<string, unknown>;
}

export interface PresetInfo {
  name: string;
  file: string;
  title: Record<string, string>;
  description: Record<string, string>;
  language: string;
  packages: Record<string, string>;
  settings: Record<string, unknown>;
  sample: boolean;
}

const root = process.env.CATALOGUE_ROOT ?? path.resolve(process.cwd(), '..');

function readJson(rel: string): any {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
}

const index = readJson('index.json');
const revocations = readJson('revocations.json');

const modules: ModuleInfo[] = (index.packages as IndexEntry[]).map((entry) => {
  const pkg = readJson(entry.file);
  return {
    ...entry,
    description: pkg.description ?? '',
    capabilities: pkg.capabilities ?? {},
    uses: pkg.uses ?? [],
    bundled: pkg.bundled ?? [],
    adminPlaces: pkg.adminPlaces ?? {},
  };
});

// Presets are read from the presets/ directory: what is actually served.
// (The signed index still names them under flavours/ — see the repo README.)
const presetsDir = path.join(root, 'presets');
const presets: PresetInfo[] = fs.existsSync(presetsDir)
  ? fs
      .readdirSync(presetsDir)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => {
        const p = readJson(`presets/${f}`);
        return {
          name: p.name,
          file: `presets/${f}`,
          title: p.title ?? {},
          description: p.description ?? {},
          language: p.language ?? '',
          packages: p.packages ?? {},
          settings: p.settings ?? {},
          sample: p.sample ?? false,
        };
      })
  : [];

export const catalogue = { index, revocations, modules, presets };

/** The presets whose package list names this module. */
export const presetsUsing = (moduleName: string): PresetInfo[] =>
  presets.filter((p) => moduleName in p.packages);

const LABELS: Record<string, string> = {
  http: 'HTTP routes',
  network: 'Network access',
  subscribe: 'Event subscriptions',
  personalData: 'Personal data',
  allowedSources: 'Allowed sources',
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
