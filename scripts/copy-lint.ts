/**
 * Copy lint CLI. Run with `npm run lint:copy`.
 *
 *   tsx scripts/copy-lint.ts [--json] [--root <dir>]
 *
 * Exit code 1 when there is any error, 0 otherwise. Warnings (URLs, baselined
 * database hits, stale baseline entries) never fail the build.
 */

import path from 'node:path';

import { formatJsonReport, formatTextReport, runCopyLint } from './copy-lint/index';

function main(argv: readonly string[]): number {
  let json = false;
  let rootDir = process.cwd();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') {
      json = true;
    } else if (arg === '--root') {
      const value = argv[i + 1];
      if (value === undefined) {
        console.error('copy-lint: --root needs a directory.');
        return 2;
      }
      rootDir = path.resolve(value);
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: tsx scripts/copy-lint.ts [--json] [--root <dir>]');
      return 0;
    } else {
      console.error(`copy-lint: unknown argument "${String(arg)}".`);
      return 2;
    }
  }

  try {
    const result = runCopyLint({ rootDir });
    console.log(json ? formatJsonReport(result) : formatTextReport(result));
    return result.ok ? 0 : 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

process.exitCode = main(process.argv.slice(2));
