import { SEMVER_PATTERN } from './schema';

interface ParsedVersion {
  core: [number, number, number];
  pre: string[];
}

function parse(version: string): ParsedVersion | null {
  const m = SEMVER_PATTERN.exec(version.trim());
  if (!m) return null;
  return {
    core: [Number(m[1]), Number(m[2]), Number(m[3])],
    pre: m[4] ? m[4].split('.') : [],
  };
}

export function isValidVersion(version: string): boolean {
  return parse(version) !== null;
}

function comparePre(a: string[], b: string[]): number {
  // A version without a pre-release part ranks above one with it.
  if (a.length === 0 || b.length === 0) return (a.length === 0 ? 1 : 0) - (b.length === 0 ? 1 : 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i];
    const y = b[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn) {
      const d = Number(x) - Number(y);
      if (d !== 0) return d < 0 ? -1 : 1;
    } else if (xn !== yn) {
      return xn ? -1 : 1;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

/**
 * Semver precedence compare. Returns -1, 0 or 1, or `null` when either side is
 * not a valid semver string (callers must treat `null` as "do not accept").
 * Build metadata (`+...`) is ignored.
 */
export function compareVersions(a: string, b: string): -1 | 0 | 1 | null {
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return null;
  for (let i = 0; i < 3; i++) {
    const d = pa.core[i]! - pb.core[i]!;
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  const p = comparePre(pa.pre, pb.pre);
  return p < 0 ? -1 : p > 0 ? 1 : 0;
}
