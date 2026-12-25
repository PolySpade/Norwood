/** Dates, times and link names as people read them, in the app's language. */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function toDate(localDate: string): Date | null {
  const match = LOCAL_DATE.exec(localDate);
  // Noon keeps the day stable across daylight-saving changes.
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12) : null;
}

/** "2026-12-25" -> "Dec 25", with the year when it is not the current one. */
export function formatDay(localDate: string, language: string, now = new Date()): string {
  const date = toDate(localDate);
  if (!date) return localDate;
  return date.toLocaleDateString(language, {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() === now.getFullYear() ? null : { year: 'numeric' }),
  });
}

/** "2026-12-25" -> "Friday, December 25". */
export function formatFullDay(localDate: string, language: string): string {
  const date = toDate(localDate);
  if (!date) return localDate;
  return date.toLocaleDateString(language, { weekday: 'long', month: 'long', day: 'numeric' });
}

/** "December 2026" for a year and a zero-based month. */
export function formatMonth(year: number, monthIndex0: number, language: string): string {
  return new Date(year, monthIndex0, 15).toLocaleDateString(language, {
    month: 'long',
    year: 'numeric',
  });
}

/** Weekday name for 0 (Sunday) to 6 (Saturday). */
export function formatWeekday(
  day: number,
  language: string,
  style: 'short' | 'narrow' = 'short'
): string {
  // 4 January 2026 is a Sunday.
  return new Date(2026, 0, 4 + day, 12).toLocaleDateString(language, { weekday: style });
}

/** "20:00" -> "8:00 PM". */
export function formatClock(time: string, language: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  if (hours === undefined || minutes === undefined || Number.isNaN(hours + minutes)) return time;
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(language, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Moves "HH:MM" by a number of minutes, wrapping at midnight. */
export function shiftClock(time: string, deltaMinutes: number): string {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  const total = (((hours * 60 + minutes + deltaMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

const SITE_NAMES: Record<string, string> = {
  'pubmed.ncbi.nlm.nih.gov': 'PubMed',
  'pmc.ncbi.nlm.nih.gov': 'PubMed Central',
  'jamanetwork.com': 'JAMA Network',
  'dailymed.nlm.nih.gov': 'DailyMed',
};

/** The site a link goes to: "PubMed", "aad.org". */
export function siteName(url: string): string {
  const host = /^https?:\/\/([^/?#]+)/i.exec(url)?.[1]?.toLowerCase().replace(/^www\./, '');
  if (!host) return url;
  return SITE_NAMES[host] ?? host;
}

export function useFormat() {
  const { i18n } = useTranslation();
  const language = i18n.language;
  return useMemo(
    () => ({
      day: (localDate: string) => formatDay(localDate, language),
      fullDay: (localDate: string) => formatFullDay(localDate, language),
      month: (year: number, monthIndex0: number) => formatMonth(year, monthIndex0, language),
      weekday: (day: number, style?: 'short' | 'narrow') => formatWeekday(day, language, style),
      clock: (time: string) => formatClock(time, language),
    }),
    [language]
  );
}