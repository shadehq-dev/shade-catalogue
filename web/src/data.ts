import fs from 'node:fs';
import path from 'node:path';

/**
 * The catalogue data behind the public frontend, read at build time from the
 * repo root (one level up from web/): the signed index.json, the signed
 * package files it names, the preset manifests in presets/ and the signed
 * revocations.json. Nothing here is fetched at runtime; the pages are static.
 *
 * Run the build from web/ (pnpm build) so process.cwd() is web/; set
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
  /** Format 2 name; format 1 files called the same thing `adminPlaces`. */
  dashPlaces: Record<string, unknown>;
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
    dashPlaces: pkg.dashPlaces ?? pkg.adminPlaces ?? {},
  };
});

// Presets: the signed index names them (format 2 calls the list `presets`;
// format 1 called it `flavours`). Fall back to scanning presets/ when the index
// names none, so an older index still builds.
const presetsDir = path.join(root, 'presets');
const presetEntries: { name: string; file: string }[] =
  Array.isArray(index.presets) && index.presets.length > 0
    ? index.presets
    : Array.isArray(index.flavours) && index.flavours.length > 0
      ? index.flavours
      : fs.existsSync(presetsDir)
        ? fs
            .readdirSync(presetsDir)
            .filter((f) => f.endsWith('.json'))
            .sort()
            .map((f) => ({ name: '', file: `presets/${f}` }))
        : [];
const presets: PresetInfo[] = presetEntries.map((entry) => {
  const p = readJson(entry.file);
  return {
    name: p.name ?? entry.name,
    file: entry.file,
    title: p.title ?? {},
    description: p.description ?? {},
    language: p.language ?? '',
    packages: p.packages ?? {},
    settings: p.settings ?? {},
    sample: p.sample ?? false,
  };
});

export const catalogue = { index, revocations, modules, presets };

/** The presets whose package list names this module. */
export const presetsUsing = (moduleName: string): PresetInfo[] =>
  presets.filter((p) => moduleName in p.packages);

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

/**
 * The raw revocation entries that name this module or preset. The list is
 * empty until a revocation happens; entries are matched defensively because
 * their exact shape is only fixed once the first one exists.
 */
export function revocationsFor(name: string): string[] {
  return (revocations.packages ?? [])
    .map((e: unknown) => (typeof e === 'string' ? e : JSON.stringify(e)))
    .filter(
      (e: string) => e === name || e.startsWith(`${name}@`) || e.includes(`"${name}"`),
    );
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
