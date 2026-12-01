import { formatHourLabel, formatMinutes24 } from './geometry.js';
import type {
  DayCircleOptions,
  MonthCircleOptions,
  QuarterCircleOptions,
  TickMark,
  WedgeDescriptor,
  WeekCircleOptions,
  YearCircleOptions,
} from './types.js';

export const DAY_WEDGE_COUNT = 96;
export const DAY_MINUTES_PER_WEDGE = 15;
export const WEEK_WEDGE_COUNT = 7;
export const QUARTER_WEDGE_COUNT = 3;
export const YEAR_WEDGE_COUNT = 4;

export interface CirclePreset {
  wedges: WedgeDescriptor[];
  ticks: TickMark[];
  defaultTitle: string;
  defaultSubtitle: string;
  defaultPadAngle: number;
  defaultInnerRadiusRatio: number;
  defaultOuterRadiusRatio: number;
  currentAngle: (date: Date) => number | null;
}

const MONTHS = [
  { id: 'jan', name: 'January', short: 'Jan' },
  { id: 'feb', name: 'February', short: 'Feb' },
  { id: 'mar', name: 'March', short: 'Mar' },
  { id: 'apr', name: 'April', short: 'Apr' },
  { id: 'may', name: 'May', short: 'May' },
  { id: 'jun', name: 'June', short: 'Jun' },
  { id: 'jul', name: 'July', short: 'Jul' },
  { id: 'aug', name: 'August', short: 'Aug' },
  { id: 'sep', name: 'September', short: 'Sep' },
  { id: 'oct', name: 'October', short: 'Oct' },
  { id: 'nov', name: 'November', short: 'Nov' },
  { id: 'dec', name: 'December', short: 'Dec' },
] as const;

export function parseLocalDate(dateStr: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) {
    throw new Error(`Invalid date "${dateStr}". Expected "YYYY-MM-DD".`);
  }
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function startOfWeek(date: Date, weekStartsOn: 'monday' | 'sunday' = 'monday'): Date {
  const jsDay = date.getDay(); // 0=Sun..6=Sat
  const offset = weekStartsOn === 'sunday' ? jsDay : (jsDay + 6) % 7;
  return addDays(date, -offset);
}

/**
 * Compute the 1-based week number within `year` (continuous across all 4 quarters, W1–W53),
 * using UTC day math so DST transitions never cause off-by-one errors.
 */
export function getWeekOfYear(
  date: Date,
  year: number = date.getFullYear(),
  weekStartsOn: 'monday' | 'sunday' = 'monday'
): number {
  const firstWeekStart = startOfWeek(new Date(year, 0, 1), weekStartsOn);
  const currentWeekStart = startOfWeek(date, weekStartsOn);
  const utcFirst = Date.UTC(
    firstWeekStart.getFullYear(),
    firstWeekStart.getMonth(),
    firstWeekStart.getDate()
  );
  const utcCurrent = Date.UTC(
    currentWeekStart.getFullYear(),
    currentWeekStart.getMonth(),
    currentWeekStart.getDate()
  );
  return Math.floor((utcCurrent - utcFirst) / (7 * 86_400_000)) + 1;
}

function formatMonthDay(date: Date): string {
  return `${MONTHS[date.getMonth()].short} ${date.getDate()}`;
}

/**
 * Generate a Day circle composed of 96 wedges (each representing 15 minutes).
 */
export function createDayPreset(options: DayCircleOptions = {}): CirclePreset {
  const use12Hour = options.use12Hour ?? false;
  const hourLabelStep = options.hourLabelStep ?? 3;
  const stepAngle = 360 / DAY_WEDGE_COUNT; // 3.75° per 15-min wedge

  const wedges: WedgeDescriptor[] = [];
  for (let i = 0; i < DAY_WEDGE_COUNT; i++) {
    const startMin = i * DAY_MINUTES_PER_WEDGE;
    const endMin = startMin + DAY_MINUTES_PER_WEDGE;
    const startStr = formatMinutes24(startMin);
    const endStr = formatMinutes24(endMin);

    wedges.push({
      index: i,
      id: startStr,
      title: `${startStr} – ${endStr}`,
      shortLabel: startStr,
      startAngle: i * stepAngle,
      endAngle: (i + 1) * stepAngle,
      data: {},
    });
  }

  const ticks: TickMark[] = [];
  for (let h = 0; h < 24; h++) {
    const isMajor = h % hourLabelStep === 0;
    ticks.push({
      angle: h * 15,
      major: isMajor,
      label: isMajor ? formatHourLabel(h, use12Hour) : undefined,
    });
  }

  return {
    wedges,
    ticks,
    defaultTitle: 'Day',
    defaultSubtitle: '96 × 15 min',
    defaultPadAngle: 0.45,
    defaultInnerRadiusRatio: 0.44,
    defaultOuterRadiusRatio: 0.82,
    currentAngle: (date: Date) => {
      const minutes = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
      return (minutes / 1440) * 360;
    },
  };
}

const DAYS_MONDAY_FIRST = [
  { id: 'mon', title: 'Monday', shortLabel: 'Mon' },
  { id: 'tue', title: 'Tuesday', shortLabel: 'Tue' },
  { id: 'wed', title: 'Wednesday', shortLabel: 'Wed' },
  { id: 'thu', title: 'Thursday', shortLabel: 'Thu' },
  { id: 'fri', title: 'Friday', shortLabel: 'Fri' },
  { id: 'sat', title: 'Saturday', shortLabel: 'Sat' },
  { id: 'sun', title: 'Sunday', shortLabel: 'Sun' },
] as const;

const DAYS_SUNDAY_FIRST = [
  { id: 'sun', title: 'Sunday', shortLabel: 'Sun' },
  { id: 'mon', title: 'Monday', shortLabel: 'Mon' },
  { id: 'tue', title: 'Tuesday', shortLabel: 'Tue' },
  { id: 'wed', title: 'Wednesday', shortLabel: 'Wed' },
  { id: 'thu', title: 'Thursday', shortLabel: 'Thu' },
  { id: 'fri', title: 'Friday', shortLabel: 'Fri' },
  { id: 'sat', title: 'Saturday', shortLabel: 'Sat' },
] as const;

/**
 * Generate a Week circle composed of 7 day wedges.
 */
export function createWeekPreset(options: WeekCircleOptions = {}): CirclePreset {
  const weekStartsOn = options.weekStartsOn ?? 'monday';
  const days = weekStartsOn === 'sunday' ? DAYS_SUNDAY_FIRST : DAYS_MONDAY_FIRST;
  const stepAngle = 360 / WEEK_WEDGE_COUNT;

  const hasExplicitStart = Boolean(options.weekStartDate);
  const weekStart = options.weekStartDate
    ? parseLocalDate(options.weekStartDate)
    : startOfWeek(options.date ?? new Date(), weekStartsOn);
  const weekEnd = addDays(weekStart, 6);

  const wedges: WedgeDescriptor[] = days.map((d, i) => {
    const dayDate = addDays(weekStart, i);
    const isoDate = formatLocalDate(dayDate);
    return {
      index: i,
      id: d.id,
      title: hasExplicitStart
        ? `${d.title} · ${formatMonthDay(dayDate)}, ${dayDate.getFullYear()}`
        : d.title,
      shortLabel: hasExplicitStart ? `${d.shortLabel} ${dayDate.getDate()}` : d.shortLabel,
      startAngle: i * stepAngle,
      endAngle: (i + 1) * stepAngle,
      period: {
        year: dayDate.getFullYear(),
        quarter: getQuarterForDate(dayDate),
        month: dayDate.getMonth() + 1,
        week: getWeekOfYear(dayDate, dayDate.getFullYear(), weekStartsOn),
        date: isoDate,
        startDate: isoDate,
        endDate: isoDate,
      },
      data: {},
    };
  });

  const ticks: TickMark[] = days.map((d, i) => ({
    angle: i * stepAngle,
    major: true,
    label: d.shortLabel,
  }));

  return {
    wedges,
    ticks,
    defaultTitle: 'Week',
    defaultSubtitle: hasExplicitStart
      ? `${formatMonthDay(weekStart)} – ${formatMonthDay(weekEnd)}`
      : '7 days',
    defaultPadAngle: 1.6,
    defaultInnerRadiusRatio: 0.36,
    defaultOuterRadiusRatio: 0.82,
    currentAngle: (date: Date) => {
      if (hasExplicitStart) {
        const startMs = weekStart.getTime();
        const endMs = addDays(weekStart, 7).getTime();
        const nowMs = date.getTime();
        if (nowMs < startMs || nowMs >= endMs) return null;
        return ((nowMs - startMs) / (endMs - startMs)) * 360;
      }
      const jsDay = date.getDay(); // 0=Sun..6=Sat
      const dayIdx = weekStartsOn === 'sunday' ? jsDay : (jsDay + 6) % 7;
      const dayFraction = (date.getHours() * 60 + date.getMinutes()) / 1440;
      return ((dayIdx + dayFraction) / 7) * 360;
    },
  };
}

export function getMonthInfo(month1Based: number): { id: string; name: string; short: string } {
  const idx = Math.max(0, Math.min(11, Math.round(month1Based) - 1));
  return MONTHS[idx];
}

export function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

export function getQuarterForDate(date: Date): 1 | 2 | 3 | 4 {
  return (Math.floor(date.getMonth() / 3) + 1) as 1 | 2 | 3 | 4;
}

/**
 * Generate a Month circle composed of its calendar weeks (typically 4–6 wedges),
 * using continuous week-of-the-year numbers (W1–W53) and daily perimeter ticks.
 */
export function createMonthPreset(options: MonthCircleOptions = {}): CirclePreset {
  const refDate = options.date ?? new Date();
  const year = options.year ?? refDate.getFullYear();
  const month = Math.max(1, Math.min(12, Math.round(options.month ?? refDate.getMonth() + 1)));
  const weekStartsOn = options.weekStartsOn ?? 'monday';

  const mIdx = month - 1;
  const mInfo = MONTHS[mIdx];
  const mDays = daysInMonth(year, mIdx);
  const monthStart = new Date(year, mIdx, 1);
  const monthEnd = new Date(year, mIdx, mDays);
  const quarter = getQuarterForDate(monthStart);

  const firstWeekStart = startOfWeek(monthStart, weekStartsOn);
  const weekStarts: Date[] = [];
  let cursor = firstWeekStart;
  while (cursor <= monthEnd) {
    weekStarts.push(cursor);
    cursor = addDays(cursor, 7);
  }

  const totalWeeks = weekStarts.length;
  const stepAngle = 360 / totalWeeks;
  const totalSpanMs = addDays(weekStarts[totalWeeks - 1], 7).getTime() - firstWeekStart.getTime();

  const wedges: WedgeDescriptor[] = weekStarts.map((ws, i) => {
    const we = addDays(ws, 6);
    const weekNum = getWeekOfYear(ws, year, weekStartsOn);
    return {
      index: i,
      id: `w${weekNum}`,
      title: `Week ${weekNum} · ${formatMonthDay(ws)} – ${formatMonthDay(we)}, ${year}`,
      shortLabel: `W${weekNum}`,
      startAngle: i * stepAngle,
      endAngle: (i + 1) * stepAngle,
      period: {
        year,
        quarter,
        month,
        week: weekNum,
        startDate: formatLocalDate(ws),
        endDate: formatLocalDate(we),
      },
      data: {},
    };
  });

  const ticks: TickMark[] = [];
  const totalDays = totalWeeks * 7;
  for (let d = 0; d < totalDays; d++) {
    const isWeekStart = d % 7 === 0;
    const tickDate = addDays(firstWeekStart, d);
    ticks.push({
      angle: (d / totalDays) * 360,
      major: isWeekStart,
      label: isWeekStart ? formatMonthDay(tickDate) : undefined,
    });
  }

  return {
    wedges,
    ticks,
    defaultTitle: `${mInfo.short} ${year}`,
    defaultSubtitle: `${totalWeeks} weeks · ${mDays}d`,
    defaultPadAngle: 1.6,
    defaultInnerRadiusRatio: 0.36,
    defaultOuterRadiusRatio: 0.82,
    currentAngle: (date: Date) => {
      const nowMs = date.getTime();
      const startMs = firstWeekStart.getTime();
      if (nowMs < startMs || nowMs >= startMs + totalSpanMs) return null;
      return ((nowMs - startMs) / totalSpanMs) * 360;
    },
  };
}

/**
 * Generate a Quarter circle composed of either:
 * - 3 month wedges with daily perimeter ticks (`granularity: 'months'`, default), or
 * - ~13–14 clickable calendar week wedges with month boundary ticks (`granularity: 'weeks'`).
 */
export function createQuarterPreset(options: QuarterCircleOptions = {}): CirclePreset {
  const refDate = options.date ?? new Date();
  const year = options.year ?? refDate.getFullYear();
  const quarter = options.quarter ?? getQuarterForDate(refDate);
  const granularity = options.granularity ?? 'months';

  const startMonth = (quarter - 1) * 3;
  const monthIndices = [startMonth, startMonth + 1, startMonth + 2];

  if (granularity === 'weeks') {
    const weekStartsOn = options.weekStartsOn ?? 'monday';
    const quarterStart = new Date(year, startMonth, 1);
    const quarterEnd = new Date(year, startMonth + 3, 0);

    const firstWeekStart = startOfWeek(quarterStart, weekStartsOn);
    const weekStarts: Date[] = [];
    let cursor = firstWeekStart;
    while (cursor <= quarterEnd) {
      weekStarts.push(cursor);
      cursor = addDays(cursor, 7);
    }

    const totalWeeks = weekStarts.length;
    const stepAngle = 360 / totalWeeks;
    const totalSpanMs = addDays(weekStarts[totalWeeks - 1], 7).getTime() - firstWeekStart.getTime();

    const wedges: WedgeDescriptor[] = weekStarts.map((ws, i) => {
      const we = addDays(ws, 6);
      const startIso = formatLocalDate(ws);
      const endIso = formatLocalDate(we);
      const weekNum = getWeekOfYear(ws, year, weekStartsOn);
      return {
        index: i,
        id: `w${weekNum}`,
        title: `Week ${weekNum} · ${formatMonthDay(ws)} – ${formatMonthDay(we)}, ${year}`,
        shortLabel: `W${weekNum}`,
        startAngle: i * stepAngle,
        endAngle: (i + 1) * stepAngle,
        period: {
          year,
          quarter,
          week: weekNum,
          startDate: startIso,
          endDate: endIso,
        },
        data: {},
      };
    });

    const ticks: TickMark[] = [];
    // Subtle week boundary ticks
    for (let i = 0; i < totalWeeks; i++) {
      ticks.push({
        angle: i * stepAngle,
        major: false,
      });
    }
    // Major labeled ticks for the 1st of each month in the quarter
    for (const mIdx of monthIndices) {
      const mStart = new Date(year, mIdx, 1);
      const frac = Math.max(0, Math.min(1, (mStart.getTime() - firstWeekStart.getTime()) / totalSpanMs));
      ticks.push({
        angle: frac * 360,
        major: true,
        label: MONTHS[mIdx].short,
      });
    }

    return {
      wedges,
      ticks,
      defaultTitle: `Q${quarter} ${year}`,
      defaultSubtitle: `${totalWeeks} weeks`,
      defaultPadAngle: 1.2,
      defaultInnerRadiusRatio: 0.36,
      defaultOuterRadiusRatio: 0.82,
      currentAngle: (date: Date) => {
        const nowMs = date.getTime();
        const startMs = firstWeekStart.getTime();
        if (nowMs < startMs || nowMs >= startMs + totalSpanMs) return null;
        return ((nowMs - startMs) / totalSpanMs) * 360;
      },
    };
  }

  const proportional = options.proportionalMonths ?? true;
  const monthDayCounts = monthIndices.map((m) => daysInMonth(year, m));
  const totalDays = monthDayCounts.reduce((acc, n) => acc + n, 0);

  const wedges: WedgeDescriptor[] = [];
  const ticks: TickMark[] = [];

  let cursorAngle = 0;
  for (let i = 0; i < QUARTER_WEDGE_COUNT; i++) {
    const mIdx = monthIndices[i];
    const mInfo = MONTHS[mIdx];
    const mDays = monthDayCounts[i];
    const span = proportional ? (mDays / totalDays) * 360 : 120;
    const startAngle = cursorAngle;
    const endAngle = i === QUARTER_WEDGE_COUNT - 1 ? 360 : cursorAngle + span;

    wedges.push({
      index: i,
      id: `q${quarter}-${mInfo.id}`,
      title: `${mInfo.name} ${year} (${mDays} days)`,
      shortLabel: mInfo.short,
      startAngle,
      endAngle,
      period: {
        year,
        quarter,
        month: mIdx + 1,
        startDate: formatLocalDate(new Date(year, mIdx, 1)),
        endDate: formatLocalDate(new Date(year, mIdx, mDays)),
      },
      data: {},
    });

    // Add daily ticks along this month's arc; day 1 is a major tick with the month label
    for (let day = 0; day < mDays; day++) {
      const tickAngle = startAngle + (day / mDays) * (endAngle - startAngle);
      ticks.push({
        angle: tickAngle,
        major: day === 0,
        label: day === 0 ? mInfo.short : undefined,
      });
    }

    cursorAngle = endAngle;
  }

  return {
    wedges,
    ticks,
    defaultTitle: `Q${quarter} ${year}`,
    defaultSubtitle: `3 months · ${totalDays}d`,
    defaultPadAngle: 2,
    defaultInnerRadiusRatio: 0.35,
    defaultOuterRadiusRatio: 0.82,
    currentAngle: (date: Date) => {
      if (date.getFullYear() !== year || getQuarterForDate(date) !== quarter) {
        return null;
      }
      const mOffset = date.getMonth() - startMonth;
      const wedge = wedges[mOffset];
      if (!wedge) return null;
      const mDays = monthDayCounts[mOffset];
      const dayProgress = (date.getDate() - 1 + date.getHours() / 24) / mDays;
      return wedge.startAngle + dayProgress * (wedge.endAngle - wedge.startAngle);
    },
  };
}

const QUARTER_DEFINITIONS = [
  { id: 'q1', quarter: 1 as const, shortLabel: 'Q1', title: 'Q1 · Jan–Mar' },
  { id: 'q2', quarter: 2 as const, shortLabel: 'Q2', title: 'Q2 · Apr–Jun' },
  { id: 'q3', quarter: 3 as const, shortLabel: 'Q3', title: 'Q3 · Jul–Sep' },
  { id: 'q4', quarter: 4 as const, shortLabel: 'Q4', title: 'Q4 · Oct–Dec' },
] as const;

/**
 * Generate a Year circle composed of 4 quarter wedges plus 12 outer month ticks.
 */
export function createYearPreset(options: YearCircleOptions = {}): CirclePreset {
  const refDate = options.date ?? new Date();
  const year = options.year ?? refDate.getFullYear();
  const stepAngle = 360 / YEAR_WEDGE_COUNT; // 90° per quarter

  const wedges: WedgeDescriptor[] = QUARTER_DEFINITIONS.map((q, i) => {
    const startMonth = i * 3;
    const endDate = new Date(year, startMonth + 3, 0);
    return {
      index: i,
      id: q.id,
      title: `${q.title} ${year}`,
      shortLabel: q.shortLabel,
      startAngle: i * stepAngle,
      endAngle: (i + 1) * stepAngle,
      period: {
        year,
        quarter: q.quarter,
        startDate: formatLocalDate(new Date(year, startMonth, 1)),
        endDate: formatLocalDate(endDate),
      },
      data: {},
    };
  });

  const ticks: TickMark[] = MONTHS.map((m, i) => ({
    angle: i * 30,
    major: i % 3 === 0,
    label: m.short,
  }));

  return {
    wedges,
    ticks,
    defaultTitle: `${year}`,
    defaultSubtitle: '4 quarters',
    defaultPadAngle: 2.4,
    defaultInnerRadiusRatio: 0.35,
    defaultOuterRadiusRatio: 0.82,
    currentAngle: (date: Date) => {
      if (date.getFullYear() !== year) return null;
      const startOfYear = new Date(year, 0, 1).getTime();
      const endOfYear = new Date(year + 1, 0, 1).getTime();
      return ((date.getTime() - startOfYear) / (endOfYear - startOfYear)) * 360;
    },
  };
}
