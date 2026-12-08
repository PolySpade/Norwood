/**
 * @jest-environment node
 */
import fs from 'node:fs';
import path from 'node:path';

import { getTableConfig, type SQLiteTable } from 'drizzle-orm/sqlite-core';

import migrations from '../../drizzle/migrations';
import * as schema from '@/db/schema';
import { createTestDatabase, MIGRATIONS_FOLDER, type TestDatabase } from '@/db/test-utils';

const EXPECTED_TABLES = [
  'hair_profile',
  'habit',
  'habit_schedule',
  'habit_log',
  'routine_run',
  'routine_step_log',
  'treatment',
  'treatment_log',
  'side_effect',
  'patch_test',
  'supplement',
  'checkin_morning',
  'checkin_evening',
  'scalp_checkin',
  'life_event',
  'photo_session',
  'photo',
  'breathing_session',
  'health_daily_summary',
  'consent_record',
  'content_version',
  'custom_routine',
  'refill_reminder',
  'app_preference',
] as const;

const BASE_COLUMNS = ['id', 'created_at', 'updated_at', 'deleted_at'] as const;

const DOSE_LIKE = /dose|dosage|amount|quantity|mg/i;

type ColumnInfo = { name: string; type: string; notnull: number; pk: number };

const schemaTables: SQLiteTable[] = [
  schema.hairProfile,
  schema.habit,
  schema.habitSchedule,
  schema.habitLog,
  schema.routineRun,
  schema.routineStepLog,
  schema.treatment,
  schema.treatmentLog,
  schema.sideEffect,
  schema.patchTest,
  schema.supplement,
  schema.checkinMorning,
  schema.checkinEvening,
  schema.scalpCheckin,
  schema.lifeEvent,
  schema.photoSession,
  schema.photo,
  schema.breathingSession,
  schema.healthDailySummary,
  schema.consentRecord,
  schema.contentVersion,
  schema.customRoutine,
  schema.refillReminder,
  schema.appPreference,
];

let db: TestDatabase;

function columnsOf(table: string): ColumnInfo[] {
  return db.$client.prepare(`PRAGMA table_info("${table}")`).all() as ColumnInfo[];
}

function tablesInDatabase(): string[] {
  const rows = db.$client
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_\\_drizzle%' ESCAPE '\\'"
    )
    .all() as { name: string }[];
  return rows.map((row) => row.name);
}

beforeAll(() => {
  db = createTestDatabase();
});

afterAll(() => {
  db.$client.close();
});

describe('generated migrations', () => {
  it('create exactly the 24 tables of the data model', () => {
    expect(EXPECTED_TABLES).toHaveLength(24);
    expect(tablesInDatabase().sort()).toEqual([...EXPECTED_TABLES].sort());
  });

  it.each(EXPECTED_TABLES)('%s has the four base columns', (table) => {
    const columns = columnsOf(table);
    const names = columns.map((column) => column.name);
    for (const base of BASE_COLUMNS) {
      expect(names).toContain(base);
    }
    // SQLite reports the declared type in upper case.
    const byName = new Map(
      columns.map((column) => [column.name, { ...column, type: column.type.toLowerCase() }])
    );
    expect(byName.get('id')).toMatchObject({ type: 'text', pk: 1 });
    expect(byName.get('created_at')).toMatchObject({ type: 'integer', notnull: 1 });
    expect(byName.get('updated_at')).toMatchObject({ type: 'integer', notnull: 1 });
    expect(byName.get('deleted_at')).toMatchObject({ type: 'integer', notnull: 0 });
  });

  it('match the Drizzle schema column for column', () => {
    expect(schemaTables).toHaveLength(EXPECTED_TABLES.length);
    for (const table of schemaTables) {
      const config = getTableConfig(table);
      const expected = config.columns.map((column) => column.name).sort();
      const actual = columnsOf(config.name)
        .map((column) => column.name)
        .sort();
      expect({ table: config.name, columns: actual }).toEqual({
        table: config.name,
        columns: expected,
      });
    }
  });

  it('are bundled for the app exactly as they are on disk', () => {
    const journal = JSON.parse(
      fs.readFileSync(path.join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8')
    ) as { entries: { idx: number; tag: string }[] };
    expect(journal.entries.length).toBeGreaterThan(0);
    expect(migrations.journal.entries.map((entry) => entry.tag)).toEqual(
      journal.entries.map((entry) => entry.tag)
    );
    const bundled: Record<string, string> = migrations.migrations;
    expect(Object.keys(bundled)).toHaveLength(journal.entries.length);
    for (const entry of journal.entries) {
      const key = `m${String(entry.idx).padStart(4, '0')}`;
      const onDisk = fs.readFileSync(path.join(MIGRATIONS_FOLDER, `${entry.tag}.sql`), 'utf8');
      expect(bundled[key]).toBe(onDisk);
    }
  });
});

describe('no dose fields (product rule)', () => {
  it('the dose pattern itself catches what it should', () => {
    for (const name of ['dose', 'dosage_text', 'amount', 'quantity', 'strength_mg', 'Dose']) {
      expect(name).toMatch(DOSE_LIKE);
    }
  });

  it('no column in any table looks like a dose', () => {
    const offenders: string[] = [];
    let checked = 0;
    for (const table of tablesInDatabase()) {
      for (const column of columnsOf(table)) {
        checked += 1;
        if (DOSE_LIKE.test(column.name)) offenders.push(`${table}.${column.name}`);
      }
    }
    expect(checked).toBeGreaterThan(EXPECTED_TABLES.length * BASE_COLUMNS.length);
    expect(offenders).toEqual([]);
  });

  it('no schema property name looks like a dose either', () => {
    const offenders: string[] = [];
    for (const table of schemaTables) {
      const config = getTableConfig(table);
      for (const key of Object.keys(table)) {
        if (DOSE_LIKE.test(key)) offenders.push(`${config.name}.${key}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('supplement holds a name and a schedule and nothing else', () => {
    expect(
      columnsOf('supplement')
        .map((column) => column.name)
        .sort()
    ).toEqual([...BASE_COLUMNS, 'name', 'schedule'].sort());
  });
});
