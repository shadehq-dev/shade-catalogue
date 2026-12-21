/**
 * Canonical JSON, as SHADE's kernel defines it for signing and hashing
 * (shade/shade/kernel/canonical-json.ts in the shade workspace): object keys
 * sorted by code unit at every level, members that are `undefined` dropped,
 * compact separators. The index's SHA-256 entries are hashes of this text, not
 * of the raw file bytes — see `packageHash` in
 * shade/shade/kernel/modules/signing.ts and `checkIndexedPackage` in
 * shade/shade/kernel/modules/catalogue-index.ts. Keep in sync with the kernel;
 * the integrity test depends on these exact bytes.
 */
const byCodeUnit = ([a]: [string, unknown], [b]: [string, unknown]) => (a < b ? -1 : a > b ? 1 : 0);

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, member]) => member !== undefined)
      .sort(byCodeUnit);
    return `{${entries.map(([key, member]) => `${JSON.stringify(key)}:${canonicalJson(member)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}
