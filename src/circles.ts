import { TimeCircle } from './TimeCircle.js';
import { TimeDrillDown, type DrillDownFactories } from './drilldown.js';
import { timeStringToWedgeIndex } from './geometry.js';
import {
  createDayPreset,
  createMonthPreset,
  createQuarterPreset,
  createWeekPreset,
  createYearPreset,
  getMonthInfo,
} from './presets.js';
import {
  formatDateYYYYMMDD,
  isDayScheduleDocument,
  parseDaySchedule,
  serializeDaySchedule,
} from './schedule.js';
import type {
  CircleKind,
  DayCircleOptions,
  DayScheduleDocument,
  DrillDownOptions,
  MonthCircleOptions,
  QuarterCircleOptions,
  SerializedTimeCircle,
  WedgeEntry,
  WeekCircleOptions,
  YearCircleOptions,
} from './types.js';

function createDrillDownFactories(): DrillDownFactories {
  return {
    createQuarter: (container, opts) => new QuarterCircle(container, opts),
    createMonth: (container, opts) => new MonthCircle(container, opts),
    createWeek: (container, opts) => new WeekCircle(container, opts),
    createDay: (container, opts) => new DayCircle(container, opts),
  };
}

/**
 * Circular 24-hour Day visualizer composed of 96 wedges (15 minutes each).
 */
export class DayCircle extends TimeCircle {
  private scheduleDate: string;

  constructor(container: HTMLElement | string | null = null, options: DayCircleOptions = {}) {
    super('day', createDayPreset(options), container, options);
    this.scheduleDate = options.schedule?.date ?? formatDateYYYYMMDD(options.date ?? new Date());
    if (options.schedule) {
      this.loadSchedule(options.schedule);
    }
  }

  /** Get the "YYYY-MM-DD" date associated with this day schedule. */
  getScheduleDate(): string {
    return this.scheduleDate;
  }

  /** Set the "YYYY-MM-DD" date used when exporting `toScheduleJSON()`. */
  setScheduleDate(dateStr: string): this {
    this.scheduleDate = dateStr;
    if (!this.options.subtitle) {
      this.preset.defaultSubtitle = dateStr;
      this.render();
    }
    return this;
  }

  /**
   * Load a day schedule JSON document (`{ date, schedule: [{ label, start, end, is_break, order, notes? }] }`).
   */
  loadSchedule(doc: DayScheduleDocument): this {
    this.scheduleDate = doc.date || this.scheduleDate;
    if (!this.options.subtitle && this.scheduleDate) {
      this.preset.defaultSubtitle = this.scheduleDate;
    }

    for (const w of this.wedges) {
      w.data = {};
    }

    const mapped = parseDaySchedule(doc);
    for (const [idx, entry] of mapped.entries()) {
      if (this.wedges[idx]) {
        this.wedges[idx].data = entry;
      }
    }

    this.closeEditor();
    this.render();
    return this;
  }

  /**
   * Export the current 96-wedge day state into the compact `DayScheduleDocument` JSON format
   * (`{ date, schedule: [{ label, start, end, is_break, order, notes?, ... }] }`).
   */
  toScheduleJSON(): DayScheduleDocument {
    return serializeDaySchedule(this.wedges, this.scheduleDate);
  }

  /**
   * Hydrate from either a `DayScheduleDocument` (`{ date, schedule }`) or a generic `SerializedTimeCircle` (`{ wedges }`).
   */
  override fromJSON(payload: DayScheduleDocument | Pick<SerializedTimeCircle, 'wedges'>): this {
    if (isDayScheduleDocument(payload)) {
      return this.loadSchedule(payload);
    }
    return super.fromJSON(payload);
  }

  /**
   * Assign an entry across a half-open clock interval `[startTime, endTime)`,
   * e.g. `setTimeRange('09:00', '10:30', { label: 'Deep Work', category: 'schedule' })`.
   */
  setTimeRange(startTime: string, endTime: string, entry: WedgeEntry): this {
    const startIdx = timeStringToWedgeIndex(startTime);
    const endIdxExclusive = timeStringToWedgeIndex(endTime);
    if (endIdxExclusive <= startIdx) {
      throw new Error(`endTime "${endTime}" must be later than startTime "${startTime}".`);
    }
    return this.setRange(startIdx, endIdxExclusive - 1, entry);
  }

  /**
   * Mark every 15-minute wedge inside `[startTime, endTime)` as completed (or not).
   */
  markTimeRangeCompleted(startTime: string, endTime: string, completed = true): this {
    const startIdx = timeStringToWedgeIndex(startTime);
    const endIdxExclusive = timeStringToWedgeIndex(endTime);
    if (endIdxExclusive <= startIdx) {
      throw new Error(`endTime "${endTime}" must be later than startTime "${startTime}".`);
    }
    let lastChanged = this.wedges[startIdx];
    for (let i = startIdx; i < endIdxExclusive && i < this.wedges.length; i++) {
      this.wedges[i].data = { ...this.wedges[i].data, completed };
      lastChanged = this.wedges[i];
    }
    this.render();
    if (lastChanged) {
      this.options.onWedgeChange?.({ ...lastChanged, data: { ...lastChanged.data } }, this.getWedges());
    }
    return this;
  }
}

abstract class DrillableTimeCircle extends TimeCircle {
  protected drillDown: TimeDrillDown | null = null;

  protected initDrillDown(opts: DrillDownOptions & { rootLabel?: string }): void {
    if (!opts.drillDown) return;
    this.drillDown = new TimeDrillDown(createDrillDownFactories(), {
      ...opts,
      size: this.options.size,
      date: this.options.date,
      showCurrentTime: this.options.showCurrentTime,
      theme: this.options.theme,
    });
  }

  getDrillDown(): TimeDrillDown | null {
    return this.drillDown;
  }

  setDaySchedule(doc: DayScheduleDocument): this {
    this.drillDown?.setDaySchedule(doc);
    return this;
  }

  getDaySchedule(date: string): DayScheduleDocument | undefined {
    return this.drillDown?.getDaySchedule(date);
  }

  getAllDaySchedules(): Record<string, DayScheduleDocument> {
    return this.drillDown?.getAllDaySchedules() ?? {};
  }

  closeDrillDown(): this {
    this.drillDown?.close();
    return this;
  }

  override destroy(): void {
    this.drillDown?.destroy();
    this.drillDown = null;
    super.destroy();
  }
}

/**
 * Circular Week visualizer composed of 7 day wedges.
 * Set `drillDown: true` to pop open a 96-wedge `DayCircle` when clicking any day wedge.
 */
export class WeekCircle extends DrillableTimeCircle {
  constructor(container: HTMLElement | string | null = null, options: WeekCircleOptions = {}) {
    const userOnClick = options.onWedgeClick;
    const isDrill = Boolean(options.drillDown);

    const resolvedOptions: WeekCircleOptions = {
      ...options,
      enablePopover: isDrill ? false : options.enablePopover,
      enableDragSelect: isDrill ? false : options.enableDragSelect,
      onWedgeClick: (wedge, event) => {
        userOnClick?.(wedge, event);
        if (!isDrill) return;
        if (event.shiftKey) {
          this.openEditor(wedge.index);
          return;
        }
        const dayDate = wedge.period?.date;
        if (dayDate) {
          this.openDay(dayDate);
        }
      },
    };

    super('week', createWeekPreset(options), container, resolvedOptions);
    this.initDrillDown({
      ...options,
      rootLabel: options.title ?? this.preset.defaultTitle,
    });
  }

  /** Programmatically pop open the DayCircle for a specific `"YYYY-MM-DD"` date. */
  openDay(date: string): this {
    if (!this.drillDown) {
      this.initDrillDown({ drillDown: true, rootLabel: this.options.title ?? this.preset.defaultTitle });
    }
    this.drillDown?.openDay(date);
    return this;
  }
}

/**
 * Circular Month visualizer composed of its calendar weeks (typically 4–6 wedges),
 * using continuous week-of-the-year numbers (W1–W53).
 * Set `drillDown: true` to pop open `WeekCircle → DayCircle` when clicking any week wedge.
 */
export class MonthCircle extends DrillableTimeCircle {
  private displayYear: number;
  private displayMonth: number;
  private displayQuarter: 1 | 2 | 3 | 4;
  private weekStartsOn: 'monday' | 'sunday';

  constructor(container: HTMLElement | string | null = null, options: MonthCircleOptions = {}) {
    const isDrill = Boolean(options.drillDown);
    const userOnClick = options.onWedgeClick;
    const refDate = options.date ?? new Date();
    const y = options.year ?? refDate.getFullYear();
    const m = Math.max(1, Math.min(12, Math.round(options.month ?? refDate.getMonth() + 1)));
    const q = (Math.floor((m - 1) / 3) + 1) as 1 | 2 | 3 | 4;
    const weekStartDay = options.weekStartsOn ?? 'monday';

    const resolvedOptions: MonthCircleOptions = {
      ...options,
      enablePopover: isDrill ? false : options.enablePopover,
      enableDragSelect: isDrill ? false : options.enableDragSelect,
      onWedgeClick: (wedge, event) => {
        userOnClick?.(wedge, event);
        if (!isDrill) return;
        if (event.shiftKey) {
          this.openEditor(wedge.index);
          return;
        }
        const startDate = wedge.period?.startDate;
        if (startDate) {
          this.openWeek(startDate, wedge.shortLabel);
        }
      },
    };

    super('month', createMonthPreset(options), container, resolvedOptions);
    this.displayYear = y;
    this.displayMonth = m;
    this.displayQuarter = q;
    this.weekStartsOn = weekStartDay;

    const mInfo = getMonthInfo(m);
    this.initDrillDown({
      ...options,
      weekStartsOn: weekStartDay,
      rootLabel: options.title ?? `${mInfo.short} ${y}`,
    });
  }

  /** Programmatically pop open the WeekCircle starting on `weekStartDate` ("YYYY-MM-DD"). */
  openWeek(weekStartDate: string, weekLabel?: string): this {
    if (!this.drillDown) {
      const mInfo = getMonthInfo(this.displayMonth);
      this.initDrillDown({
        drillDown: true,
        weekStartsOn: this.weekStartsOn,
        rootLabel: this.options.title ?? `${mInfo.short} ${this.displayYear}`,
      });
    }
    this.drillDown?.openWeek(weekStartDate, {
      year: this.displayYear,
      quarter: this.displayQuarter,
      month: this.displayMonth,
      weekLabel,
    });
    return this;
  }
}

/**
 * Circular Quarter visualizer composed of 3 month wedges (default) or ~13–14 week wedges (`granularity: 'weeks'`).
 * Set `drillDown: true` to pop open `MonthCircle → WeekCircle → DayCircle` when clicking a month wedge.
 */
export class QuarterCircle extends DrillableTimeCircle {
  private quarterYear: number;
  private quarterNumber: 1 | 2 | 3 | 4;
  private weekStartsOn: 'monday' | 'sunday';

  constructor(container: HTMLElement | string | null = null, options: QuarterCircleOptions = {}) {
    const isDrill = Boolean(options.drillDown);
    const granularity = options.granularity ?? 'months';
    const effectiveOptions: QuarterCircleOptions = {
      ...options,
      granularity,
    };
    const userOnClick = options.onWedgeClick;
    const preset = createQuarterPreset(effectiveOptions);
    const refDate = options.date ?? new Date();
    const qYear = options.year ?? refDate.getFullYear();
    const qNum = (options.quarter ?? (Math.floor(refDate.getMonth() / 3) + 1)) as 1 | 2 | 3 | 4;
    const weekStartDay = options.weekStartsOn ?? 'monday';

    const resolvedOptions: QuarterCircleOptions = {
      ...effectiveOptions,
      enablePopover: isDrill ? false : options.enablePopover,
      enableDragSelect: isDrill ? false : options.enableDragSelect,
      onWedgeClick: (wedge, event) => {
        userOnClick?.(wedge, event);
        if (!isDrill) return;
        if (event.shiftKey) {
          this.openEditor(wedge.index);
          return;
        }
        if (granularity === 'months' && wedge.period?.month != null) {
          this.openMonth(wedge.period.month);
          return;
        }
        const startDate = wedge.period?.startDate;
        if (startDate) {
          this.openWeek(startDate, wedge.shortLabel);
        }
      },
    };

    super('quarter', preset, container, resolvedOptions);
    this.quarterYear = qYear;
    this.quarterNumber = qNum;
    this.weekStartsOn = weekStartDay;

    this.initDrillDown({
      ...effectiveOptions,
      weekStartsOn: weekStartDay,
      rootLabel: options.title ?? `Q${qNum} ${qYear}`,
    });
  }

  /** Programmatically pop open the MonthCircle for a 1-based month (`1`–`12`). */
  openMonth(month: number): this {
    if (!this.drillDown) {
      this.initDrillDown({
        drillDown: true,
        weekStartsOn: this.weekStartsOn,
        rootLabel: this.options.title ?? `Q${this.quarterNumber} ${this.quarterYear}`,
      });
    }
    this.drillDown?.openMonth(this.quarterYear, month, { quarter: this.quarterNumber });
    return this;
  }

  /** Programmatically pop open the WeekCircle starting on `weekStartDate` ("YYYY-MM-DD"). */
  openWeek(weekStartDate: string, weekLabel?: string): this {
    if (!this.drillDown) {
      this.initDrillDown({
        drillDown: true,
        weekStartsOn: this.weekStartsOn,
        rootLabel: this.options.title ?? `Q${this.quarterNumber} ${this.quarterYear}`,
      });
    }
    this.drillDown?.openWeek(weekStartDate, {
      year: this.quarterYear,
      quarter: this.quarterNumber,
      weekLabel,
    });
    return this;
  }
}

/**
 * Circular Year visualizer composed of 4 quarter wedges (Q1–Q4) with 12 month perimeter ticks.
 * Set `drillDown: true` so clicking a quarter pops open `QuarterCircle → WeekCircle → DayCircle`.
 */
export class YearCircle extends DrillableTimeCircle {
  private displayYear: number;
  private weekStartsOn: 'monday' | 'sunday';

  constructor(container: HTMLElement | string | null = null, options: YearCircleOptions = {}) {
    const isDrill = Boolean(options.drillDown);
    const userOnClick = options.onWedgeClick;
    const refDate = options.date ?? new Date();
    const y = options.year ?? refDate.getFullYear();
    const weekStartDay = options.weekStartsOn ?? 'monday';

    const resolvedOptions: YearCircleOptions = {
      ...options,
      enablePopover: isDrill ? false : options.enablePopover,
      enableDragSelect: isDrill ? false : options.enableDragSelect,
      onWedgeClick: (wedge, event) => {
        userOnClick?.(wedge, event);
        if (!isDrill) return;
        if (event.shiftKey) {
          this.openEditor(wedge.index);
          return;
        }
        const q = wedge.period?.quarter ?? ((wedge.index + 1) as 1 | 2 | 3 | 4);
        this.openQuarter(q);
      },
    };

    super('year', createYearPreset(options), container, resolvedOptions);
    this.displayYear = y;
    this.weekStartsOn = weekStartDay;

    this.initDrillDown({
      ...options,
      weekStartsOn: weekStartDay,
      rootLabel: options.title ?? String(y),
    });
  }

  /** Programmatically pop open the QuarterCircle for Q1, Q2, Q3, or Q4 of this year. */
  openQuarter(quarter: 1 | 2 | 3 | 4): this {
    if (!this.drillDown) {
      this.initDrillDown({
        drillDown: true,
        weekStartsOn: this.weekStartsOn,
        rootLabel: this.options.title ?? String(this.displayYear),
      });
    }
    this.drillDown?.openQuarter(this.displayYear, quarter);
    return this;
  }
}

export function createTimeCircle(
  kind: 'day',
  container: HTMLElement | string | null,
  options?: DayCircleOptions
): DayCircle;
export function createTimeCircle(
  kind: 'week',
  container: HTMLElement | string | null,
  options?: WeekCircleOptions
): WeekCircle;
export function createTimeCircle(
  kind: 'month',
  container: HTMLElement | string | null,
  options?: MonthCircleOptions
): MonthCircle;
export function createTimeCircle(
  kind: 'quarter',
  container: HTMLElement | string | null,
  options?: QuarterCircleOptions
): QuarterCircle;
export function createTimeCircle(
  kind: 'year',
  container: HTMLElement | string | null,
  options?: YearCircleOptions
): YearCircle;
export function createTimeCircle(
  kind: CircleKind,
  container: HTMLElement | string | null,
  options: DayCircleOptions &
    WeekCircleOptions &
    MonthCircleOptions &
    QuarterCircleOptions &
    YearCircleOptions = {}
): TimeCircle {
  switch (kind) {
    case 'day':
      return new DayCircle(container, options);
    case 'week':
      return new WeekCircle(container, options);
    case 'month':
      return new MonthCircle(container, options);
    case 'quarter':
      return new QuarterCircle(container, options);
    case 'year':
      return new YearCircle(container, options);
  }
}
