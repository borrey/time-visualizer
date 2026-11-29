import { formatMinutes24, timeStringToWedgeIndex } from './geometry.js';
import { DAY_WEDGE_COUNT } from './presets.js';
import type {
  DayScheduleDocument,
  DayScheduleItem,
  WedgeDescriptor,
  WedgeEntry,
  WedgeNotes,
} from './types.js';

/**
 * Format a Date as local "YYYY-MM-DD".
 */
export function formatDateYYYYMMDD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Compute the next calendar day in "YYYY-MM-DD" format.
 */
function addOneDay(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + 1);
  return formatDateYYYYMMDD(dt);
}

/**
 * Parse an ISO local datetime ("2026-11-29T07:45:00") or clock string ("07:45", "07:45:00")
 * into a 15-minute wedge index in [0..96].
 */
export function parseScheduleTimestampToWedgeIndex(
  timestamp: string,
  baseDate?: string,
  isEnd = false
): number {
  const trimmed = timestamp.trim();

  // Match "YYYY-MM-DDTHH:MM(:SS)?" (with optional fractional seconds / timezone suffix)
  const isoMatch = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(trimmed);
  if (isoMatch) {
    const datePart = isoMatch[1];
    const hours = Number(isoMatch[2]);
    const minutes = Number(isoMatch[3]);

    // Handle midnight of the following day as end-of-day (index 96)
    if (isEnd && baseDate && datePart > baseDate && hours === 0 && minutes === 0) {
      return DAY_WEDGE_COUNT;
    }
    if (hours === 24 && minutes === 0) {
      return DAY_WEDGE_COUNT;
    }
    if (hours < 0 || hours > 23 || minutes < 0 || minutes >= 60) {
      throw new Error(`Invalid timestamp "${timestamp}".`);
    }
    return Math.floor((hours * 60 + minutes) / 15);
  }

  // Match "HH:MM:SS"
  const hmsMatch = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(trimmed);
  if (hmsMatch) {
    return timeStringToWedgeIndex(`${hmsMatch[1]}:${hmsMatch[2]}`);
  }

  // Fallback to "HH:MM"
  return timeStringToWedgeIndex(trimmed);
}

/**
 * Convert a 15-minute wedge index [0..96] and "YYYY-MM-DD" date into "YYYY-MM-DDTHH:MM:00".
 */
export function wedgeIndexToScheduleTimestamp(index: number, dateStr: string): string {
  const clamped = Math.max(0, Math.min(DAY_WEDGE_COUNT, Math.round(index)));
  if (clamped === DAY_WEDGE_COUNT) {
    return `${addOneDay(dateStr)}T00:00:00`;
  }
  const hhmm = formatMinutes24(clamped * 15);
  return `${dateStr}T${hhmm}:00`;
}

export function cloneNotes(notes: WedgeNotes | undefined): WedgeNotes | undefined {
  if (notes == null) return undefined;
  if (typeof notes === 'string') return notes;
  return JSON.parse(JSON.stringify(notes)) as Record<string, unknown>;
}

export function hasNotes(notes: WedgeNotes | undefined): boolean {
  if (notes == null) return false;
  if (typeof notes === 'string') return notes.trim().length > 0;
  return Object.keys(notes).length > 0;
}

export function notesEqual(a: WedgeNotes | undefined, b: WedgeNotes | undefined): boolean {
  if (!hasNotes(a) && !hasNotes(b)) return true;
  if (typeof a === 'string' && typeof b === 'string') return a.trim() === b.trim();
  if (typeof a !== typeof b) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Format plain or structured notes into human-readable lines for tooltips or previews.
 */
export function formatNotesForDisplay(notes: WedgeNotes | undefined): Array<{ key?: string; value: string }> {
  if (!hasNotes(notes) || notes == null) return [];
  if (typeof notes === 'string') {
    return [{ value: notes.trim() }];
  }

  const lines: Array<{ key?: string; value: string }> = [];
  for (const [key, val] of Object.entries(notes)) {
    const label = key.replace(/_/g, ' ');
    if (Array.isArray(val)) {
      lines.push({ key: label, value: val.map((item) => String(item)).join(', ') });
    } else if (val && typeof val === 'object') {
      lines.push({ key: label, value: JSON.stringify(val) });
    } else if (val != null) {
      lines.push({ key: label, value: String(val) });
    }
  }
  return lines;
}

/**
 * Parse a `DayScheduleDocument` (matching `sample-day-schedule.json`) into a map
 * of 15-minute wedge indices (`0..95`) to `WedgeEntry` objects.
 */
export function parseDaySchedule(doc: DayScheduleDocument): Map<number, WedgeEntry> {
  const result = new Map<number, WedgeEntry>();
  if (!doc || !Array.isArray(doc.schedule)) {
    return result;
  }

  const items = [...doc.schedule].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  for (const item of items) {
    const startIdx = parseScheduleTimestampToWedgeIndex(item.start, doc.date, false);
    const endIdxExclusive = parseScheduleTimestampToWedgeIndex(item.end, doc.date, true);
    if (endIdxExclusive <= startIdx) continue;

    for (let i = startIdx; i < endIdxExclusive && i < DAY_WEDGE_COUNT; i++) {
      const entry: WedgeEntry = {
        label: item.label,
        isBreak: Boolean(item.is_break),
        order: item.order,
      };
      if (item.category !== undefined) entry.category = item.category;
      if (item.color !== undefined) entry.color = item.color;
      if (item.completed !== undefined) entry.completed = item.completed;
      if (item.evaluation !== undefined) entry.evaluation = item.evaluation;
      if (hasNotes(item.notes)) entry.notes = cloneNotes(item.notes);
      if (item.meta !== undefined) entry.meta = JSON.parse(JSON.stringify(item.meta));

      result.set(i, entry);
    }
  }

  return result;
}

function isWedgePopulated(entry: WedgeEntry): boolean {
  return Boolean(
    entry.label?.trim() ||
      entry.category ||
      entry.color ||
      entry.isBreak ||
      entry.completed ||
      entry.evaluation != null ||
      hasNotes(entry.notes)
  );
}

function sameBlock(a: WedgeEntry, b: WedgeEntry): boolean {
  return (
    (a.label ?? '') === (b.label ?? '') &&
    Boolean(a.isBreak) === Boolean(b.isBreak) &&
    (a.category ?? '') === (b.category ?? '') &&
    (a.color ?? '') === (b.color ?? '') &&
    Boolean(a.completed) === Boolean(b.completed) &&
    (a.evaluation ?? null) === (b.evaluation ?? null) &&
    (a.order ?? null) === (b.order ?? null) &&
    notesEqual(a.notes, b.notes)
  );
}

/**
 * Serialize a 96-wedge DayCircle back into the compact `DayScheduleDocument` JSON format
 * (`{ date, schedule: [{ label, start, end, is_break, order, notes?, ... }] }`).
 */
export function serializeDaySchedule(
  wedges: WedgeDescriptor[],
  dateStr: string
): DayScheduleDocument {
  const schedule: DayScheduleItem[] = [];
  let orderCounter = 1;

  let i = 0;
  while (i < wedges.length) {
    const startWedge = wedges[i];
    if (!isWedgePopulated(startWedge.data)) {
      i++;
      continue;
    }

    let j = i + 1;
    while (
      j < wedges.length &&
      isWedgePopulated(wedges[j].data) &&
      sameBlock(startWedge.data, wedges[j].data)
    ) {
      j++;
    }

    const d = startWedge.data;
    const item: DayScheduleItem = {
      label: d.label?.trim() || (d.isBreak ? 'break' : d.category ?? 'scheduled'),
      start: wedgeIndexToScheduleTimestamp(i, dateStr),
      end: wedgeIndexToScheduleTimestamp(j, dateStr),
      is_break: Boolean(d.isBreak || d.category === 'break'),
      order: orderCounter++,
    };

    if (d.category && d.category !== 'break') {
      item.category = d.category;
    }
    if (d.color) {
      item.color = d.color;
    }
    if (d.completed !== undefined) {
      item.completed = d.completed;
    }
    if (d.evaluation != null) {
      item.evaluation = d.evaluation;
    }
    if (hasNotes(d.notes)) {
      item.notes = cloneNotes(d.notes);
    }
    if (d.meta && Object.keys(d.meta).length > 0) {
      item.meta = JSON.parse(JSON.stringify(d.meta));
    }

    schedule.push(item);
    i = j;
  }

  return {
    date: dateStr,
    schedule,
  };
}

export function isDayScheduleDocument(value: unknown): value is DayScheduleDocument {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    typeof (value as DayScheduleDocument).date === 'string' &&
    Array.isArray((value as DayScheduleDocument).schedule)
  );
}
