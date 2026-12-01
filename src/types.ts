export type CircleKind = 'day' | 'week' | 'month' | 'quarter' | 'year';

export type BuiltInCategory = 'schedule' | 'habit' | 'chore' | 'break' | 'custom';
export type WedgeCategory = BuiltInCategory | (string & {});

export type EvaluationRating = 'great' | 'good' | 'okay' | 'missed';
export type EvaluationValue = EvaluationRating | 1 | 2 | 3 | 4 | 5 | null;

/** Notes may be plain text or a structured JSON object (e.g. `{ menu: [...], task_list: [...] }`). */
export type WedgeNotes = string | Record<string, unknown>;

export interface WedgeEntry {
  /** Human-readable label shown on the wedge and tooltip (e.g. "Deep Work", "Morning Run", "Laundry"). */
  label?: string;
  /** Semantic category used for default coloring and summary stats. */
  category?: WedgeCategory;
  /** Optional explicit CSS color override for the wedge fill. */
  color?: string;
  /** Whether this block represents a break/rest interval (matches `is_break` in DayScheduleItem). */
  isBreak?: boolean;
  /** Optional explicit order from a loaded schedule block. */
  order?: number;
  /** Whether this scheduled item / habit / chore is marked completed. */
  completed?: boolean;
  /** User evaluation of the wedge (e.g. 'great' | 'good' | 'okay' | 'missed' or 1-5). */
  evaluation?: EvaluationValue;
  /** Free-form text or structured JSON notes attached to this wedge. */
  notes?: WedgeNotes;
  /** Arbitrary custom metadata preserved during serialization. */
  meta?: Record<string, unknown>;
}

/**
 * Single block inside a day schedule JSON document (see `sample-day-schedule.json`).
 */
export interface DayScheduleItem {
  label: string;
  /** Local ISO datetime (e.g. "2026-11-29T07:45:00") or "HH:MM" / "HH:MM:SS". */
  start: string;
  /** Local ISO datetime (e.g. "2026-11-29T12:00:00") or "HH:MM" / "HH:MM:SS". */
  end: string;
  is_break: boolean;
  order: number;
  notes?: WedgeNotes;
  category?: WedgeCategory;
  color?: string;
  completed?: boolean;
  evaluation?: EvaluationValue;
  meta?: Record<string, unknown>;
}

/**
 * Top-level day schedule JSON object matching `sample-day-schedule.json`.
 */
export interface DayScheduleDocument {
  /** Calendar date in "YYYY-MM-DD" format. */
  date: string;
  /** Ordered list of scheduled time blocks for the day. */
  schedule: DayScheduleItem[];
}

export interface WedgePeriod {
  year?: number;
  quarter?: 1 | 2 | 3 | 4;
  /** 1-based calendar month (1 = January .. 12 = December). */
  month?: number;
  /** 1-based week number within the year (e.g. 1–53). */
  week?: number;
  /** Calendar date in "YYYY-MM-DD" format (used by Day wedges in WeekCircle). */
  date?: string;
  /** Inclusive start date in "YYYY-MM-DD" format (used by Week/Month/Quarter/Year wedges). */
  startDate?: string;
  /** Inclusive end date in "YYYY-MM-DD" format. */
  endDate?: string;
}

export interface WedgeDescriptor {
  /** Zero-based index of the wedge around the circle (clockwise from 12 o'clock). */
  index: number;
  /** Stable identifier (e.g. "09:15", "mon", "q1-jan", "q2"). */
  id: string;
  /** Full display title (e.g. "09:15 – 09:30", "Monday", "January 2026", "Q2 (Apr–Jun)"). */
  title: string;
  /** Compact label used inside or beside the wedge. */
  shortLabel: string;
  /** Start angle in degrees (0° is 12 o'clock, increasing clockwise). */
  startAngle: number;
  /** End angle in degrees (0° is 12 o'clock, increasing clockwise). */
  endAngle: number;
  /** Optional calendar period metadata for drill-down navigation. */
  period?: WedgePeriod;
  /** User-assigned schedule / habit / chore data. */
  data: WedgeEntry;
}

export interface TickMark {
  /** Angle in degrees (0° at 12 o'clock, increasing clockwise). */
  angle: number;
  /** Optional label drawn near the tick. */
  label?: string;
  /** Whether this tick is emphasized as a major tick. */
  major?: boolean;
}

export interface TimeCircleTheme {
  background: string;
  surface: string;
  emptyWedge: string;
  emptyWedgeHover: string;
  stroke: string;
  text: string;
  mutedText: string;
  accent: string;
  completedColor: string;
  noteIndicator: string;
  tickColor: string;
  majorTickColor: string;
  categories: Record<string, string>;
  evaluations: Record<EvaluationRating, string>;
}

export interface TimeCircleSummary {
  totalWedges: number;
  assignedCount: number;
  completedCount: number;
  evaluatedCount: number;
  withNotesCount: number;
  completionRate: number;
  byCategory: Record<string, number>;
}

export interface SerializedTimeCircle {
  kind: CircleKind;
  version: 1;
  title: string;
  wedges: Record<string, WedgeEntry>;
}

export interface TimeCircleOptions {
  /** Overall SVG width & height in pixels. Default: 380. */
  size?: number;
  /** Inner donut hole radius as a fraction of half-size (0 to 0.85). */
  innerRadiusRatio?: number;
  /** Outer ring radius as a fraction of half-size (0.4 to 0.96). */
  outerRadiusRatio?: number;
  /** Angular gap between adjacent wedges in degrees. */
  padAngle?: number;
  /** Center title displayed in the hub when no wedge is hovered. */
  title?: string;
  /** Center subtitle displayed beneath the title. */
  subtitle?: string;
  /** Enable hover, click, and drag interactions. Default: true. */
  interactive?: boolean;
  /** Show the built-in interactive editor popover on wedge click/drag. Default: true. */
  enablePopover?: boolean;
  /** Show the built-in hover tooltip. Default: true. */
  enableTooltip?: boolean;
  /** Allow click-and-drag across contiguous wedges to edit a range at once. Default: true. */
  enableDragSelect?: boolean;
  /** Render wedge text labels. Default: true. */
  showLabels?: boolean;
  /** Render outer perimeter ticks and tick labels. Default: true. */
  showTicks?: boolean;
  /** Render completion arc and checkmark cues on completed wedges. Default: true. */
  showCompletionIndicator?: boolean;
  /** Render evaluation pip indicators on evaluated wedges. Default: true. */
  showEvaluationIndicator?: boolean;
  /** Render subtle pip when a wedge contains notes. Default: true. */
  showNotesIndicator?: boolean;
  /** Optional current-time needle/marker for the circle. Default: false. */
  showCurrentTime?: boolean;
  /** Reference date used for calendar calculations and current-time marker. */
  date?: Date;
  /** Partial theme overrides. */
  theme?: Partial<TimeCircleTheme>;
  /** Initial wedge data keyed by numeric index or wedge id. */
  initialData?: Record<number | string, WedgeEntry>;
  /** Accessible aria-label for the root SVG. */
  ariaLabel?: string;

  /** Fired when a user clicks a wedge. */
  onWedgeClick?: (wedge: WedgeDescriptor, event: MouseEvent) => void;
  /** Fired when hover enters or leaves a wedge. */
  onWedgeHover?: (wedge: WedgeDescriptor | null, event?: MouseEvent) => void;
  /** Fired whenever a wedge's data is updated. */
  onWedgeChange?: (wedge: WedgeDescriptor, allWedges: WedgeDescriptor[]) => void;
  /** Fired when drag-selection or click-selection changes. */
  onSelectionChange?: (selected: WedgeDescriptor[]) => void;
}

export interface DayCircleOptions extends TimeCircleOptions {
  /** Use 12-hour clock labels (e.g. "12a", "6a", "12p", "6p") instead of 24-hour. Default: false. */
  use12Hour?: boolean;
  /** Show labels for every N hours on the perimeter. Default: 3. */
  hourLabelStep?: 1 | 2 | 3 | 6;
  /** Optional day schedule JSON document (`{ date, schedule }`) to load on initialization. */
  schedule?: DayScheduleDocument;
}

export interface DrillDownOptions {
  /**
   * Enable interactive drill-down popups when clicking wedges:
   * YearCircle → QuarterCircle → MonthCircle → WeekCircle → DayCircle.
   */
  drillDown?: boolean;
  /** First day of week used when drilling into Month/Quarter/Week circles. Default: 'monday'. */
  weekStartsOn?: 'monday' | 'sunday';
  /** Map of `"YYYY-MM-DD"` dates to `DayScheduleDocument` objects loaded when opening a DayCircle. */
  schedules?: Record<string, DayScheduleDocument>;
  /** Fired whenever a DayCircle inside the drill-down updates a day's schedule. */
  onDayScheduleChange?: (date: string, schedule: DayScheduleDocument) => void;
  /** Fired whenever the drill-down popup navigates to a new level or closes (`null`). */
  onDrillDownNavigate?: (level: {
    kind: CircleKind;
    year?: number;
    quarter?: 1 | 2 | 3 | 4;
    month?: number;
    weekStartDate?: string;
    date?: string;
  } | null) => void;
}

export interface WeekCircleOptions extends TimeCircleOptions, DrillDownOptions {
  /** First day of the week at 12 o'clock. Default: 'monday'. */
  weekStartsOn?: 'monday' | 'sunday';
  /** Optional "YYYY-MM-DD" date for the first wedge of this week (labels each day with its real calendar date). */
  weekStartDate?: string;
}

export interface MonthCircleOptions extends TimeCircleOptions, DrillDownOptions {
  /** 1-based calendar month (1–12). Defaults to `date.getMonth() + 1`. */
  month?: number;
  /** Calendar year. Defaults to `date.getFullYear()`. */
  year?: number;
  /** First day of each week wedge. Default: 'monday'. */
  weekStartsOn?: 'monday' | 'sunday';
}

export interface QuarterCircleOptions extends TimeCircleOptions, DrillDownOptions {
  /** Quarter number (1-4). Defaults to the quarter of `date` (or current date). */
  quarter?: 1 | 2 | 3 | 4;
  /** Calendar year used for month/week calculations. Defaults to `date.getFullYear()`. */
  year?: number;
  /**
   * Divide the quarter into 3 month wedges (`'months'`, default — opens MonthCircle on drill-down)
   * or ~13–14 week wedges (`'weeks'` — opens WeekCircle directly on drill-down).
   */
  granularity?: 'months' | 'weeks';
  /** Size the 3 month wedges proportionally by exact day count instead of equal 120° thirds. Default: true. */
  proportionalMonths?: boolean;
}

export interface YearCircleOptions extends TimeCircleOptions, DrillDownOptions {
  /** Calendar year displayed on the circle. Defaults to `date.getFullYear()`. */
  year?: number;
}

export const DEFAULT_THEME: TimeCircleTheme = {
  background: 'transparent',
  surface: '#ffffff',
  emptyWedge: '#f1f5f9',
  emptyWedgeHover: '#e2e8f0',
  stroke: '#ffffff',
  text: '#0f172a',
  mutedText: '#64748b',
  accent: '#4f46e5',
  completedColor: '#10b981',
  noteIndicator: '#f59e0b',
  tickColor: '#cbd5e1',
  majorTickColor: '#64748b',
  categories: {
    schedule: '#6366f1',
    habit: '#10b981',
    chore: '#f59e0b',
    break: '#64748b',
    custom: '#ec4899',
  },
  evaluations: {
    great: '#10b981',
    good: '#3b82f6',
    okay: '#f59e0b',
    missed: '#ef4444',
  },
};

export const COLOR_SWATCHES = [
  '#6366f1', // indigo (schedule)
  '#3b82f6', // blue
  '#06b6d4', // cyan
  '#10b981', // emerald (habit)
  '#84cc16', // lime
  '#f59e0b', // amber (chore)
  '#f97316', // orange
  '#ef4444', // red
  '#ec4899', // pink
  '#8b5cf6', // violet
] as const;
