import fs from 'node:fs';
import path from 'node:path';

import en from '@/i18n/en.json';

const ROOT = path.resolve(__dirname, '../..');
const SCAN_DIRS = ['src/app', 'src/ui'];

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

function flatten(node: unknown, prefix = ''): string[] {
  if (typeof node === 'string') return [prefix];
  return Object.entries(node as Record<string, unknown>).flatMap(([key, value]) =>
    flatten(value, prefix ? `${prefix}.${key}` : key)
  );
}

const files = SCAN_DIRS.flatMap((dir) => sourceFiles(path.join(ROOT, dir)));
const defined = new Set(flatten(en));

// t('key') / t("key") / t(`key`), optionally followed by options.
const LITERAL_CALL = /\bt\(\s*(['"`])([^'"`]+)\1/g;
const ANY_CALL = /\bt\(/g;

describe('i18n keys', () => {
  it('finds source files and t() calls to check', () => {
    expect(files.length).toBeGreaterThan(0);
    const used = files.flatMap((file) => [...fs.readFileSync(file, 'utf8').matchAll(LITERAL_CALL)]);
    expect(used.length).toBeGreaterThan(0);
  });

  it('every t() call in src/app and src/ui uses a literal key', () => {
    const dynamic: string[] = [];
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      const all = [...source.matchAll(ANY_CALL)].length;
      const literal = [...source.matchAll(LITERAL_CALL)].length;
      if (all !== literal) dynamic.push(path.relative(ROOT, file));
    }
    expect(dynamic).toEqual([]);
  });

  it('every key used via t() exists in en.json', () => {
    const missing: string[] = [];
    for (const file of files) {
      for (const match of fs.readFileSync(file, 'utf8').matchAll(LITERAL_CALL)) {
        if (!defined.has(match[2])) missing.push(`${path.relative(ROOT, file)}: ${match[2]}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('keeps the app name in a single key', () => {
    expect(en.app.name).toBe('[APP_NAME]');
    const literalUses = flatten(en).filter((key) => {
      const value = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], en);
      return key !== 'app.name' && typeof value === 'string' && value.includes('[APP_NAME]');
    });
    expect(literalUses).toEqual([]);
  });
});
