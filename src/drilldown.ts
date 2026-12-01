import type { TimeCircle } from './TimeCircle.js';
import { addDays, formatLocalDate, getMonthInfo, parseLocalDate } from './presets.js';
import { injectStyles } from './styles.js';
import type {
  CircleKind,
  DayCircleOptions,
  DayScheduleDocument,
  DrillDownOptions,
  MonthCircleOptions,
  QuarterCircleOptions,
  TimeCircleTheme,
  WeekCircleOptions,
} from './types.js';

export interface DrillDownLevel {
  kind: CircleKind;
  year?: number;
  quarter?: 1 | 2 | 3 | 4;
  month?: number;
  weekStartDate?: string;
  weekLabel?: string;
  date?: string;
}

export interface DrillDownFactories {
  createQuarter: (container: HTMLElement, options: QuarterCircleOptions) => TimeCircle;
  createMonth: (container: HTMLElement, options: MonthCircleOptions) => TimeCircle;
  createWeek: (container: HTMLElement, options: WeekCircleOptions) => TimeCircle;
  createDay: (
    container: HTMLElement,
    options: DayCircleOptions
  ) => TimeCircle & { toScheduleJSON(): DayScheduleDocument };
}

export interface DrillDownControllerOptions extends DrillDownOptions {
  rootLabel?: string;
  size?: number;
  date?: Date;
  showCurrentTime?: boolean;
  theme?: Partial<TimeCircleTheme>;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDayHeading(dateStr: string): string {
  try {
    const dt = parseLocalDate(dateStr);
    return dt.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

/**
 * Interactive drill-down popup controller that manages the
 * Year → Quarter → Month → Week → Day navigation stack and shared day schedules.
 */
export class TimeDrillDown {
  private factories: DrillDownFactories;
  private options: DrillDownControllerOptions;
  private schedules: Map<string, DayScheduleDocument> = new Map();
  private stack: DrillDownLevel[] = [];

  private backdropEl: HTMLDivElement | null = null;
  private activeCircle: TimeCircle | null = null;
  private boundKeyDown: ((e: KeyboardEvent) => void) | null = null;

  constructor(factories: DrillDownFactories, options: DrillDownControllerOptions = {}) {
    this.factories = factories;
    this.options = { ...options };
    if (options.schedules) {
      for (const [date, doc] of Object.entries(options.schedules)) {
        this.schedules.set(date, JSON.parse(JSON.stringify(doc)) as DayScheduleDocument);
      }
    }
  }

  setDaySchedule(doc: DayScheduleDocument): void {
    this.schedules.set(doc.date, JSON.parse(JSON.stringify(doc)) as DayScheduleDocument);
  }

  getDaySchedule(date: string): DayScheduleDocument | undefined {
    const doc = this.schedules.get(date);
    return doc ? (JSON.parse(JSON.stringify(doc)) as DayScheduleDocument) : undefined;
  }

  getAllDaySchedules(): Record<string, DayScheduleDocument> {
    const out: Record<string, DayScheduleDocument> = {};
    for (const [date, doc] of this.schedules.entries()) {
      out[date] = JSON.parse(JSON.stringify(doc)) as DayScheduleDocument;
    }
    return out;
  }

  getStack(): DrillDownLevel[] {
    return this.stack.map((item) => ({ ...item }));
  }

  isOpen(): boolean {
    return this.stack.length > 0;
  }

  /** Open a QuarterCircle popup (3 clickable months). */
  openQuarter(year: number, quarter: 1 | 2 | 3 | 4): void {
    this.stack = [{ kind: 'quarter', year, quarter }];
    this.renderCurrentLevel();
  }

  /** Open a MonthCircle popup (clickable calendar weeks using continuous week-of-year numbers). */
  openMonth(
    year: number,
    month: number,
    meta?: { quarter?: 1 | 2 | 3 | 4 }
  ): void {
    const quarter = meta?.quarter ?? ((Math.floor((month - 1) / 3) + 1) as 1 | 2 | 3 | 4);
    const level: DrillDownLevel = {
      kind: 'month',
      year,
      quarter,
      month,
    };
    if (this.stack.length > 0 && this.stack[this.stack.length - 1].kind === 'quarter') {
      this.stack.push(level);
    } else {
      this.stack = [level];
    }
    this.renderCurrentLevel();
  }

  /** Open a WeekCircle popup (pushed on top of Month/Quarter, or directly as root of popup). */
  openWeek(
    weekStartDate: string,
    meta?: { year?: number; quarter?: 1 | 2 | 3 | 4; month?: number; weekLabel?: string }
  ): void {
    const level: DrillDownLevel = {
      kind: 'week',
      year: meta?.year,
      quarter: meta?.quarter,
      month: meta?.month,
      weekStartDate,
      weekLabel: meta?.weekLabel,
    };
    const topKind = this.stack[this.stack.length - 1]?.kind;
    if (topKind === 'month' || topKind === 'quarter') {
      this.stack.push(level);
    } else {
      this.stack = [level];
    }
    this.renderCurrentLevel();
  }

  /** Open a 96-wedge DayCircle popup for a specific "YYYY-MM-DD" date. */
  openDay(
    date: string,
    meta?: { year?: number; quarter?: 1 | 2 | 3 | 4; month?: number; weekStartDate?: string }
  ): void {
    const level: DrillDownLevel = {
      kind: 'day',
      year: meta?.year,
      quarter: meta?.quarter,
      month: meta?.month,
      weekStartDate: meta?.weekStartDate,
      date,
    };
    if (this.stack.length > 0 && this.stack[this.stack.length - 1].kind === 'week') {
      this.stack.push(level);
    } else {
      this.stack = [level];
    }
    this.renderCurrentLevel();
  }

  /** Step back one level in the navigation stack, or close if at the top. */
  goBack(): void {
    if (this.stack.length <= 1) {
      this.close();
      return;
    }
    this.stack.pop();
    this.renderCurrentLevel();
  }

  /** Jump directly to a specific index in the stack. */
  goToLevel(index: number): void {
    if (index < 0) {
      this.close();
      return;
    }
    if (index >= this.stack.length) return;
    this.stack = this.stack.slice(0, index + 1);
    this.renderCurrentLevel();
  }

  /** Close the drill-down modal and clean up listeners. */
  close(): void {
    this.activeCircle?.destroy();
    this.activeCircle = null;
    if (this.backdropEl) {
      this.backdropEl.remove();
      this.backdropEl = null;
    }
    if (this.boundKeyDown && typeof document !== 'undefined') {
      document.removeEventListener('keydown', this.boundKeyDown);
      this.boundKeyDown = null;
    }
    const hadStack = this.stack.length > 0;
    this.stack = [];
    if (hadStack) {
      this.options.onDrillDownNavigate?.(null);
    }
  }

  destroy(): void {
    this.close();
  }

  private countScheduledDaysInRange(startIso: string, endIso: string): { days: number; blocks: number } {
    let days = 0;
    let blocks = 0;
    let cursor = parseLocalDate(startIso);
    const end = parseLocalDate(endIso);
    while (cursor <= end) {
      const iso = formatLocalDate(cursor);
      const doc = this.schedules.get(iso);
      if (doc && doc.schedule.length > 0) {
        days++;
        blocks += doc.schedule.length;
      }
      cursor = addDays(cursor, 1);
    }
    return { days, blocks };
  }

  private renderCurrentLevel(): void {
    const level = this.stack[this.stack.length - 1];
    if (!level) {
      this.close();
      return;
    }

    this.options.onDrillDownNavigate?.({
      kind: level.kind,
      year: level.year,
      quarter: level.quarter,
      month: level.month,
      weekStartDate: level.weekStartDate,
      date: level.date,
    });

    if (typeof document === 'undefined') {
      return;
    }

    injectStyles(document);
    this.activeCircle?.destroy();
    this.activeCircle = null;

    if (!this.backdropEl) {
      const backdrop = document.createElement('div');
      backdrop.className = 'tv-modal-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.addEventListener('mousedown', (e) => {
        if (e.target === backdrop) {
          this.close();
        }
      });
      document.body.appendChild(backdrop);
      this.backdropEl = backdrop;

      this.boundKeyDown = (e: KeyboardEvent) => {
        if (e.key !== 'Escape') return;
        // Let an open inner wedge editor popover handle Escape first
        if (this.backdropEl?.querySelector('.tv-popover')) return;
        this.goBack();
      };
      document.addEventListener('keydown', this.boundKeyDown);
    }

    const rootLabel = this.options.rootLabel ?? (level.year ? String(level.year) : 'Overview');
    const crumbsHtml: string[] = [
      `<button type="button" class="tv-crumb-btn" data-crumb="-1">${escapeHtml(rootLabel)}</button>`,
    ];

    this.stack.forEach((item, idx) => {
      const isLast = idx === this.stack.length - 1;
      let label = '';
      if (item.kind === 'quarter') {
        label = `Q${item.quarter}`;
      } else if (item.kind === 'month' && item.month != null) {
        label = getMonthInfo(item.month).short;
      } else if (item.kind === 'week') {
        label = item.weekLabel ?? `Week of ${item.weekStartDate}`;
      } else if (item.kind === 'day') {
        label = item.date ? formatDayHeading(item.date) : 'Day';
      }
      crumbsHtml.push(`<span class="tv-crumb-sep">›</span>`);
      if (isLast) {
        crumbsHtml.push(`<span class="tv-crumb-current">${escapeHtml(label)}</span>`);
      } else {
        crumbsHtml.push(
          `<button type="button" class="tv-crumb-btn" data-crumb="${idx}">${escapeHtml(label)}</button>`
        );
      }
    });

    const hint =
      level.kind === 'quarter'
        ? 'Click any month wedge to open its MonthCircle'
        : level.kind === 'month'
          ? 'Click any week wedge to open its WeekCircle'
          : level.kind === 'week'
            ? 'Click any day wedge to open its 96-wedge DayCircle'
            : 'Click or drag 15-min wedges to edit schedule, notes, evaluation, or completion';

    const backText = this.stack.length > 1 ? '← Back' : `← ${rootLabel}`;

    this.backdropEl.innerHTML = `
      <div class="tv-modal-card">
        <div class="tv-modal-topbar">
          <div class="tv-modal-nav">
            <button type="button" class="tv-modal-back">${escapeHtml(backText)}</button>
            <nav class="tv-breadcrumbs" aria-label="Time hierarchy">${crumbsHtml.join('')}</nav>
          </div>
          <button type="button" class="tv-popover-close tv-modal-close" aria-label="Close">&times;</button>
        </div>
        <p class="tv-modal-hint">${escapeHtml(hint)}</p>
        <div class="tv-modal-body"></div>
      </div>
    `;

    this.backdropEl.querySelector('.tv-modal-back')?.addEventListener('click', () => this.goBack());
    this.backdropEl.querySelector('.tv-modal-close')?.addEventListener('click', () => this.close());
    this.backdropEl.querySelectorAll<HTMLButtonElement>('.tv-crumb-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.goToLevel(Number(btn.dataset.crumb));
      });
    });

    const host = this.backdropEl.querySelector<HTMLDivElement>('.tv-modal-body')!;
    const circleSize = Math.min(440, Math.max(320, this.options.size ?? 420));

    if (level.kind === 'quarter' && level.year != null && level.quarter != null) {
      const quarterCircle = this.factories.createQuarter(host, {
        size: circleSize,
        year: level.year,
        quarter: level.quarter,
        granularity: 'months',
        weekStartsOn: this.options.weekStartsOn ?? 'monday',
        showCurrentTime: this.options.showCurrentTime,
        date: this.options.date,
        theme: this.options.theme,
        enablePopover: false,
        enableDragSelect: false,
        onWedgeClick: (wedge) => {
          const monthNum = wedge.period?.month;
          if (monthNum == null) return;
          this.openMonth(level.year!, monthNum, { quarter: level.quarter });
        },
      });

      // Highlight months that already contain scheduled days
      for (const w of quarterCircle.getWedges()) {
        if (w.period?.startDate && w.period?.endDate) {
          const stats = this.countScheduledDaysInRange(w.period.startDate, w.period.endDate);
          if (stats.days > 0) {
            quarterCircle.setWedge(w.index, {
              label: `${stats.days}d · ${stats.blocks} blk`,
              category: 'schedule',
              color: '#6366f1',
            });
          }
        }
      }
      this.activeCircle = quarterCircle;
      return;
    }

    if (level.kind === 'month' && level.year != null && level.month != null) {
      const monthCircle = this.factories.createMonth(host, {
        size: circleSize,
        year: level.year,
        month: level.month,
        weekStartsOn: this.options.weekStartsOn ?? 'monday',
        showCurrentTime: this.options.showCurrentTime,
        date: this.options.date,
        theme: this.options.theme,
        enablePopover: false,
        enableDragSelect: false,
        onWedgeClick: (wedge) => {
          const startDate = wedge.period?.startDate;
          if (!startDate) return;
          this.openWeek(startDate, {
            year: level.year,
            quarter: level.quarter,
            month: level.month,
            weekLabel: wedge.shortLabel,
          });
        },
      });

      // Highlight weeks that already contain scheduled days
      for (const w of monthCircle.getWedges()) {
        if (w.period?.startDate && w.period?.endDate) {
          const stats = this.countScheduledDaysInRange(w.period.startDate, w.period.endDate);
          if (stats.days > 0) {
            monthCircle.setWedge(w.index, {
              label: `${stats.days}d · ${stats.blocks} blk`,
              category: 'schedule',
              color: '#6366f1',
            });
          }
        }
      }
      this.activeCircle = monthCircle;
      return;
    }

    if (level.kind === 'week' && level.weekStartDate) {
      const weekCircle = this.factories.createWeek(host, {
        size: circleSize,
        weekStartsOn: this.options.weekStartsOn ?? 'monday',
        weekStartDate: level.weekStartDate,
        showCurrentTime: this.options.showCurrentTime,
        date: this.options.date,
        theme: this.options.theme,
        enablePopover: false,
        enableDragSelect: false,
        onWedgeClick: (wedge) => {
          const dayDate = wedge.period?.date;
          if (!dayDate) return;
          this.openDay(dayDate, {
            year: wedge.period?.year ?? level.year,
            quarter: wedge.period?.quarter ?? level.quarter,
            month: wedge.period?.month ?? level.month,
            weekStartDate: level.weekStartDate,
          });
        },
      });

      // Populate day summary badges from stored DayScheduleDocuments
      for (const w of weekCircle.getWedges()) {
        const dayDate = w.period?.date;
        if (!dayDate) continue;
        const doc = this.schedules.get(dayDate);
        if (doc && doc.schedule.length > 0) {
          const allDone = doc.schedule.every((item) => item.completed);
          const count = doc.schedule.length;
          weekCircle.setWedge(w.index, {
            label: `${count} ${count === 1 ? 'block' : 'blocks'}`,
            category: 'schedule',
            completed: allDone,
            notes: doc.schedule.map((s) => s.label).join(', '),
          });
        }
      }
      this.activeCircle = weekCircle;
      return;
    }

    if (level.kind === 'day' && level.date) {
      const targetDate = level.date;
      const existingDoc = this.schedules.get(targetDate) ?? {
        date: targetDate,
        schedule: [],
      };

      const dayCircle = this.factories.createDay(host, {
        size: circleSize,
        title: formatDayHeading(targetDate),
        subtitle: targetDate,
        schedule: existingDoc,
        showCurrentTime: this.options.showCurrentTime,
        date: this.options.date,
        theme: this.options.theme,
        enablePopover: true,
        enableDragSelect: true,
        onWedgeChange: () => {
          const nextDoc = dayCircle.toScheduleJSON();
          this.schedules.set(targetDate, nextDoc);
          this.options.onDayScheduleChange?.(targetDate, nextDoc);
        },
      });

      this.activeCircle = dayCircle;
    }
  }
}
