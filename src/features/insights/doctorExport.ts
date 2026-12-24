/**
 * Doctor export (printable HTML/PDF) and Philippine DPA full data export (JSON)
 * (master prompt 6.4 & section 9).
 *
 * Rules:
 * - Includes dated photo pair metadata, hair profile, active treatments and
 *   adherence, routine adherence, supplement log (name & schedule only — NO doses),
 *   side-effect log, and life event log.
 * - Flags biotin if present in the supplement log (for blood-test awareness).
 * - Never includes diagnostic language or dose recommendations.
 */
import type { HairProfileAnswers, IntakeSchedule, LifeEventType, Sex } from '@/db/schema';
import {
  ASSESSMENT_ANSWER_KEYS,
  formatAssessmentStageLabel,
  formatPatternCode,
  readAssessmentHistory,
} from '@/features/assessment/norwoodAssessment';
import type { AdherenceEntry } from './insightsLogic';

export interface DoctorExportInput {
  generatedDate: string;
  hairProfile: { answers: HairProfileAnswers; sex: Sex | null } | null;
  treatments: readonly {
    id: string;
    name: string;
    variant: string | null;
    strength: string | null;
    schedule: IntakeSchedule;
    courseStartDate: string | null;
    paused: boolean;
    endedAt: number | null;
    adherencePercent: number;
  }[];
  routineAdherence: readonly AdherenceEntry[];
  supplements: readonly { name: string; schedule: IntakeSchedule }[];
  sideEffects: readonly { localDate: string; note: string; treatmentName: string | null }[];
  lifeEvents: readonly { localDate: string; type: LifeEventType; note: string | null }[];
  photoSessions: readonly {
    localDate: string;
    viewCount: number;
    journalNote: string | null;
    thumbnails?: readonly { viewId: string; dataUri: string }[];
  }[];
}

export interface DoctorExportDocument {
  generatedDate: string;
  hasBiotinLogged: boolean;
  html: string;
  plainText: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isSafeImageUri(uri: string): boolean {
  const trimmed = uri.trim();
  if (!trimmed) return false;
  return !/^(?:javascript|vbscript|data:text\/html):/i.test(trimmed);
}

export function formatScheduleSummary(schedule: IntakeSchedule): string {
  switch (schedule.kind) {
    case 'daily':
      return schedule.times.length > 0 ? `Daily (${schedule.times.join(', ')})` : 'Daily';
    case 'weekdays': {
      const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const days = schedule.days.map((d) => names[d] ?? String(d)).join(', ');
      return `Weekdays (${days})`;
    }
    case 'every_n_days':
      return `Every ${schedule.intervalDays} days`;
    case 'as_directed':
      return 'As directed by prescriber';
  }
}

export function buildDoctorExport(input: DoctorExportInput): DoctorExportDocument {
  const hasBiotinLogged = input.supplements.some((s) => /\bbiotin\b|vitamin\s*b7/i.test(s.name));

  const lines: string[] = [
    `Personal Hair, Scalp & Stress Log Summary`,
    `Generated: ${input.generatedDate}`,
    `Note: User-recorded wellness log. Not a medical assessment.`,
    '',
  ];

  // Hair profile
  lines.push('== Hair Profile ==');
  if (!input.hairProfile || Object.keys(input.hairProfile.answers).length === 0) {
    lines.push('Not recorded.');
  } else {
    const profileEntries = Object.entries(input.hairProfile.answers).filter(
      ([k]) => !ASSESSMENT_ANSWER_KEYS.has(k)
    );
    for (const [k, v] of profileEntries) {
      lines.push(`- ${k}: ${Array.isArray(v) ? v.join(', ') : v}`);
    }
    const assessmentHistory = readAssessmentHistory(input.hairProfile.answers);
    if (assessmentHistory.length > 0) {
      const formatted = assessmentHistory
        .map(
          (entry) =>
            `${entry.assessedAt} (Pattern ${formatPatternCode(entry.pattern)}, ${formatAssessmentStageLabel(entry)})`
        )
        .join('; ');
      lines.push(`- Hairline self-check history: ${formatted}`);
    } else if (profileEntries.length === 0) {
      lines.push('Not recorded.');
    }
  }
  lines.push('');

  // Treatments
  lines.push('== Treatments & Adherence ==');
  if (input.treatments.length === 0) {
    lines.push('None recorded.');
  } else {
    for (const t of input.treatments) {
      const status = t.endedAt ? 'Stopped' : t.paused ? 'Paused' : 'Active';
      lines.push(
        `- ${t.name} [${status}] | Schedule: ${formatScheduleSummary(t.schedule)} | 30-day adherence: ${t.adherencePercent}%`
      );
    }
  }
  lines.push('');

  // Routine adherence
  lines.push('== Routine Adherence (30 days) ==');
  if (input.routineAdherence.length === 0) {
    lines.push('None recorded.');
  } else {
    for (const r of input.routineAdherence) {
      lines.push(`- ${r.name}: ${r.percent}% (${r.completedDays}/${r.scheduledDays} days)`);
    }
  }
  lines.push('');

  // Supplements (name and schedule ONLY)
  lines.push('== Supplements Logged (name & schedule only) ==');
  if (input.supplements.length === 0) {
    lines.push('None recorded.');
  } else {
    for (const s of input.supplements) {
      lines.push(`- ${s.name} | Schedule: ${formatScheduleSummary(s.schedule)}`);
    }
    if (hasBiotinLogged) {
      lines.push('Note: Biotin is logged. Inform your doctor and lab before any blood test.');
    }
  }
  lines.push('');

  // Side-effect log
  lines.push('== Side-Effect Log ==');
  if (input.sideEffects.length === 0) {
    lines.push('None recorded.');
  } else {
    for (const se of input.sideEffects) {
      const linked = se.treatmentName ? ` (${se.treatmentName})` : '';
      lines.push(`- ${se.localDate}${linked}: ${se.note}`);
    }
  }
  lines.push('');

  // Life events
  lines.push('== Life Event Log ==');
  if (input.lifeEvents.length === 0) {
    lines.push('None recorded.');
  } else {
    for (const ev of input.lifeEvents) {
      lines.push(`- ${ev.localDate} [${ev.type}]${ev.note ? `: ${ev.note}` : ''}`);
    }
  }
  lines.push('');

  // Photo sessions
  lines.push('== Dated Photo Sessions ==');
  if (input.photoSessions.length === 0) {
    lines.push('None recorded.');
  } else {
    for (const ps of input.photoSessions) {
      lines.push(
        `- ${ps.localDate}: ${ps.viewCount} views captured${ps.journalNote ? ` | Note: ${ps.journalNote}` : ''}`
      );
    }
  }

  const thumbnailBlocks = input.photoSessions
    .map((ps) => {
      const validThumbs = (ps.thumbnails ?? []).filter((th) => isSafeImageUri(th.dataUri));
      if (validThumbs.length === 0) return '';
      const imgs = validThumbs
        .map(
          (th) =>
            `<figure class="photo-card"><img src="${escapeHtml(th.dataUri)}" alt="${escapeHtml(th.viewId)}" /><figcaption>${escapeHtml(th.viewId)}</figcaption></figure>`
        )
        .join('');
      return `<div class="photo-session"><p class="meta">${escapeHtml(ps.localDate)}</p><div class="photo-grid">${imgs}</div></div>`;
    })
    .filter(Boolean)
    .join('\n');

  const thumbnailsSection = thumbnailBlocks
    ? `\n  <h2>Dated Photo Thumbnails</h2>\n  ${thumbnailBlocks}`
    : '';

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Doctor Visit Summary (${escapeHtml(input.generatedDate)})</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; color: #16171C; margin: 24px; line-height: 1.5; }
  h1 { font-size: 20px; margin-bottom: 4px; }
  h2 { font-size: 15px; margin-top: 20px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
  .meta { color: #555; font-size: 13px; }
  .notice { background: #f6f7f2; padding: 10px 12px; border-radius: 8px; font-size: 13px; margin: 12px 0; }
  ul { padding-left: 18px; }
  .photo-grid { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; }
  .photo-card { margin: 0; width: 130px; }
  .photo-card img { width: 130px; height: 130px; object-fit: cover; border-radius: 8px; border: 1px solid #ddd; }
  .photo-card figcaption { font-size: 11px; color: #555; margin-top: 4px; }
</style>
</head>
<body>
  <h1>Personal Hair, Scalp &amp; Stress Log Summary</h1>
  <p class="meta">Generated: ${escapeHtml(input.generatedDate)}</p>
  <div class="notice">User-recorded wellness and habit log for discussion with a clinician. Not a medical assessment.</div>
  <pre style="white-space: pre-wrap; font-family: inherit;">${escapeHtml(lines.slice(4).join('\n'))}</pre>${thumbnailsSection}
</body>
</html>`;

  return {
    generatedDate: input.generatedDate,
    hasBiotinLogged,
    html,
    plainText: lines.join('\n'),
  };
}
