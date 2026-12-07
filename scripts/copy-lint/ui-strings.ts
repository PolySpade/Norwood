/**
 * Loading UI strings from src/i18n/*.json.
 */

import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_I18N_DIR = 'src/i18n';

/** Keys under this top-level prefix are exempt from the banned list (decision 10). */
export const DISCLAIMER_PREFIX = 'disclaimer.';

export interface UiString {
  /** File path relative to the repo root, forward slashes. */
  file: string;
  /** Dotted key, e.g. `onboarding.ageGate.title`; array items as `key[0]`. */
  key: string;
  value: string;
}

export interface UiFileError {
  file: string;
  message: string;
}

export interface UiStringsLoad {
  /** False when the i18n directory does not exist yet. */
  directoryExists: boolean;
  files: string[];
  strings: UiString[];
  errors: UiFileError[];
}

/** Flatten a parsed i18n file into one entry per string value. */
export function flattenStrings(value: unknown, file: string, prefix = ''): UiString[] {
  if (typeof value === 'string') return [{ file, key: prefix, value }];
  if (Array.isArray(value)) {
    return value.flatMap((item: unknown, index) => flattenStrings(item, file, `${prefix}[${index}]`));
  }
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, child]: [string, unknown]) =>
      flattenStrings(child, file, prefix.length === 0 ? key : `${prefix}.${key}`),
    );
  }
  return [];
}

export function isDisclaimerKey(key: string): boolean {
  return key.startsWith(DISCLAIMER_PREFIX);
}

function toPosix(filePath: string): string {
  return filePath.split(path.sep).join('/');
}

/**
 * Read every *.json file in the i18n directory. A missing directory or an
 * empty one is not an error: the caller reports "0 files".
 */
export function loadUiStrings(rootDir: string, i18nDir: string = DEFAULT_I18N_DIR): UiStringsLoad {
  const absoluteDir = path.resolve(rootDir, i18nDir);
  const result: UiStringsLoad = { directoryExists: false, files: [], strings: [], errors: [] };
  if (!fs.existsSync(absoluteDir) || !fs.statSync(absoluteDir).isDirectory()) return result;
  result.directoryExists = true;

  const names = fs
    .readdirSync(absoluteDir)
    .filter((name) => name.toLowerCase().endsWith('.json'))
    .sort();
  for (const name of names) {
    const absoluteFile = path.join(absoluteDir, name);
    const file = toPosix(path.relative(rootDir, absoluteFile));
    result.files.push(file);
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(absoluteFile, 'utf8'));
      result.strings.push(...flattenStrings(parsed, file));
    } catch (error) {
      result.errors.push({ file, message: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}
