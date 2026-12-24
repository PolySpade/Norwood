import { getContent, setRemoteFlagOverrides } from '@/content';
import {
  MASSAGE_INTERVENTION_ID,
  getMassageRoutineDetail,
  listMassageRoutines,
  splitDuration,
} from '@/features/routines/massageRoutineDetail';

const content = getContent();
const ROUTINE_IDS = content.massage.routines.map((routine) => routine.id);

/** Every string anywhere in a value, for "this must never appear" checks. */
function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
}

afterEach(() => {
  setRemoteFlagOverrides({});
});

describe('listMassageRoutines', () => {
  it('lists the four database routines with name, minutes and frequency', () => {
    const list = listMassageRoutines();
    expect(list.map((item) => item.id)).toEqual(['daily_4', 'ssm_starter', 'ssm_full', 'wind_down']);
    for (const item of list) {
      const source = content.massage.routines.find((routine) => routine.id === item.id);
      expect(item).toEqual({
        id: source?.id,
        name: source?.name,
        minutes: source?.minutes,
        frequency: source?.frequency,
      });
    }
  });
});

describe('getMassageRoutineDetail', () => {
  it('returns null for an unknown id', () => {
    expect(getMassageRoutineDetail('nope')).toBeNull();
    expect(getMassageRoutineDetail('')).toBeNull();
  });

  it.each(ROUTINE_IDS)('%s: step timings sum to the stated minutes', (id) => {
    const detail = getMassageRoutineDetail(id);
    expect(detail).not.toBeNull();
    expect(detail?.totalSeconds).toBe((detail?.minutes ?? 0) * 60);
    expect(detail?.steps.map((step) => step.position)).toEqual(
      detail?.steps.map((_, index) => index + 1)
    );
  });

  it.each(ROUTINE_IDS)('%s: copies name, frequency, fidelity and summary verbatim', (id) => {
    const source = content.massage.routines.find((routine) => routine.id === id);
    const detail = getMassageRoutineDetail(id);
    expect(detail?.name).toBe(source?.name);
    expect(detail?.frequency).toBe(source?.frequency);
    expect(detail?.fidelity).toBe(source?.fidelity);
    expect(detail?.about).toBe(content.massage.honest_summary);
  });

  it.each(ROUTINE_IDS)('%s: never exposes study, pressure or internal fields', (id) => {
    const output = strings(getMassageRoutineDetail(id));
    const joined = output.join('\n');

    expect(joined).not.toMatch(/\brpm\b/i);
    expect(joined).not.toMatch(/panasonic/i);
    expect(joined).not.toMatch(/\blb\b|\bpounds?\b|redness/i);

    const forbidden = [
      ...content.massage.studies.flatMap((study) => [
        study.what_was_done,
        study.study_forces,
        study.findings,
        study.note,
      ]),
      content.massage.pressure_guidance_for_app,
      content.massage.shedding_notice,
      ...content.massage.routines.flatMap((routine) => [
        routine.device_option,
        routine.region_rotation,
      ]),
      ...content.massage.techniques.flatMap((technique) => [technique.how, technique.from]),
      ...strings(content.massage.tracking),
      ...strings(content.massage.content_needed),
      ...strings(content.massage.pre_session_check),
    ].filter((text): text is string => typeof text === 'string' && text.length > 0);

    // Safety text, so it must be shown.
    expect(output).toEqual(expect.arrayContaining(content.massage.do_not_massage.draft_list));

    expect(forbidden.length).toBeGreaterThan(10);
    for (const text of forbidden) {
      expect(output).not.toContain(text);
    }
  });

  it('labels daily_4 steps from the zone labels in the database', () => {
    expect(getMassageRoutineDetail('daily_4')?.steps.map((step) => step.label)).toEqual([
      'Hairline and temples',
      'Top and crown',
      'Sides and back',
    ]);
  });

  it('prefers the own label of a step over its zone label', () => {
    const labels = getMassageRoutineDetail('wind_down')?.steps.map((step) => step.label);
    expect(labels?.[1]).toBe('Shoulders');
    expect(labels).not.toContain('Neck and shoulders');
  });

  it('leaves the label null where the database has none', () => {
    expect(getMassageRoutineDetail('ssm_starter')?.steps.map((step) => step.label)).toEqual([
      'Warm-up',
      null,
      null,
      null,
    ]);
  });

  it('takes the grade and its meaning from the linked evidence entry', () => {
    const intervention = content.interventions.find((entry) => entry.id === MASSAGE_INTERVENTION_ID);
    if (!intervention) throw new Error('scalp_massage intervention missing from the database');
    const grade = getMassageRoutineDetail('daily_4')?.grade;
    expect(grade?.grade).toBe(intervention.grade);
    expect(grade?.meaning).toBe(content.meta.grade_scale[intervention.grade]);
  });

  it('gives every step a distinct, stable art seed', () => {
    const seeds = getMassageRoutineDetail('wind_down')?.steps.map((step) => step.artSeed) ?? [];
    expect(new Set(seeds).size).toBe(seeds.length);
    expect(getMassageRoutineDetail('wind_down')?.steps.map((step) => step.artSeed)).toEqual(seeds);
  });
});

describe('splitDuration', () => {
  it.each([
    [80, { minutes: 1, seconds: 20 }],
    [120, { minutes: 2, seconds: 0 }],
    [45, { minutes: 0, seconds: 45 }],
    [0, { minutes: 0, seconds: 0 }],
    [-5, { minutes: 0, seconds: 0 }],
  ])('%i seconds', (input, expected) => {
    expect(splitDuration(input)).toEqual(expected);
  });
});
