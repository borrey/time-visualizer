import { TimeCircle } from './TimeCircle.js';
import { DayCircle, MonthCircle, QuarterCircle, WeekCircle, YearCircle } from './circles.js';
import type { CircleKind, TimeCircleOptions } from './types.js';

const BaseHTMLElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

abstract class BaseTimeCircleElement<T extends TimeCircle> extends BaseHTMLElement {
  protected instance: T | null = null;
  protected mountHost: HTMLDivElement | null = null;

  static get observedAttributes(): string[] {
    return [
      'size',
      'title',
      'subtitle',
      'readonly',
      'month',
      'quarter',
      'year',
      'granularity',
      'week-starts-on',
      'week-start-date',
      'use-12-hour',
      'show-current-time',
      'drill-down',
    ];
  }

  get circle(): T | null {
    return this.instance;
  }

  protected abstract get kind(): CircleKind;
  protected abstract createCircle(host: HTMLDivElement, baseOptions: TimeCircleOptions): T;

  connectedCallback(): void {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: 'open' });
    }
    this.rebuild();
  }

  disconnectedCallback(): void {
    this.instance?.destroy();
    this.instance = null;
  }

  attributeChangedCallback(): void {
    if (this.isConnected) {
      this.rebuild();
    }
  }

  protected readBaseOptions(): TimeCircleOptions {
    const sizeAttr = this.getAttribute('size');
    const size = sizeAttr ? Number(sizeAttr) : undefined;
    const readonly = this.hasAttribute('readonly') && this.getAttribute('readonly') !== 'false';
    const showCurrentTime =
      this.hasAttribute('show-current-time') && this.getAttribute('show-current-time') !== 'false';

    return {
      size: size && !Number.isNaN(size) ? size : undefined,
      title: this.getAttribute('title') ?? undefined,
      subtitle: this.getAttribute('subtitle') ?? undefined,
      interactive: !readonly,
      showCurrentTime,
      onWedgeClick: (wedge, originalEvent) => {
        this.dispatchEvent(
          new CustomEvent('tv-wedge-click', {
            detail: { wedge, originalEvent },
            bubbles: true,
            composed: true,
          })
        );
      },
      onWedgeChange: (wedge, allWedges) => {
        this.dispatchEvent(
          new CustomEvent('tv-wedge-change', {
            detail: { wedge, allWedges },
            bubbles: true,
            composed: true,
          })
        );
      },
      onSelectionChange: (selected) => {
        this.dispatchEvent(
          new CustomEvent('tv-selection-change', {
            detail: { selected },
            bubbles: true,
            composed: true,
          })
        );
      },
    };
  }

  protected rebuild(): void {
    const prevState = this.instance?.toJSON();
    this.instance?.destroy();

    if (!this.shadowRoot) return;
    if (!this.mountHost) {
      this.mountHost = document.createElement('div');
      this.shadowRoot.appendChild(this.mountHost);
    }

    const baseOpts = this.readBaseOptions();
    this.instance = this.createCircle(this.mountHost, baseOpts);
    if (prevState) {
      this.instance.fromJSON(prevState);
    }
  }
}

export class TvDayCircleElement extends BaseTimeCircleElement<DayCircle> {
  protected get kind(): CircleKind {
    return 'day';
  }

  protected createCircle(host: HTMLDivElement, baseOptions: TimeCircleOptions): DayCircle {
    const use12Hour =
      this.hasAttribute('use-12-hour') && this.getAttribute('use-12-hour') !== 'false';
    return new DayCircle(host, { ...baseOptions, use12Hour });
  }
}

export class TvWeekCircleElement extends BaseTimeCircleElement<WeekCircle> {
  protected get kind(): CircleKind {
    return 'week';
  }

  protected createCircle(host: HTMLDivElement, baseOptions: TimeCircleOptions): WeekCircle {
    const startAttr = this.getAttribute('week-starts-on');
    const weekStartsOn = startAttr === 'sunday' ? 'sunday' : 'monday';
    const weekStartDate = this.getAttribute('week-start-date') ?? undefined;
    const drillDown = this.hasAttribute('drill-down') && this.getAttribute('drill-down') !== 'false';
    return new WeekCircle(host, { ...baseOptions, weekStartsOn, weekStartDate, drillDown });
  }
}

export class TvMonthCircleElement extends BaseTimeCircleElement<MonthCircle> {
  protected get kind(): CircleKind {
    return 'month';
  }

  protected createCircle(host: HTMLDivElement, baseOptions: TimeCircleOptions): MonthCircle {
    const mAttr = Number(this.getAttribute('month'));
    const yAttr = Number(this.getAttribute('year'));
    const month = !Number.isNaN(mAttr) && mAttr >= 1 && mAttr <= 12 ? mAttr : undefined;
    const year = !Number.isNaN(yAttr) && yAttr > 0 ? yAttr : undefined;
    const startAttr = this.getAttribute('week-starts-on');
    const weekStartsOn = startAttr === 'sunday' ? 'sunday' : 'monday';
    const drillDown = this.hasAttribute('drill-down') && this.getAttribute('drill-down') !== 'false';
    return new MonthCircle(host, { ...baseOptions, month, year, weekStartsOn, drillDown });
  }
}

export class TvQuarterCircleElement extends BaseTimeCircleElement<QuarterCircle> {
  protected get kind(): CircleKind {
    return 'quarter';
  }

  protected createCircle(host: HTMLDivElement, baseOptions: TimeCircleOptions): QuarterCircle {
    const qAttr = Number(this.getAttribute('quarter'));
    const yAttr = Number(this.getAttribute('year'));
    const quarter = qAttr >= 1 && qAttr <= 4 ? (qAttr as 1 | 2 | 3 | 4) : undefined;
    const year = !Number.isNaN(yAttr) && yAttr > 0 ? yAttr : undefined;
    const granAttr = this.getAttribute('granularity');
    const granularity = granAttr === 'weeks' || granAttr === 'months' ? granAttr : undefined;
    const drillDown = this.hasAttribute('drill-down') && this.getAttribute('drill-down') !== 'false';
    return new QuarterCircle(host, { ...baseOptions, quarter, year, granularity, drillDown });
  }
}

export class TvYearCircleElement extends BaseTimeCircleElement<YearCircle> {
  protected get kind(): CircleKind {
    return 'year';
  }

  protected createCircle(host: HTMLDivElement, baseOptions: TimeCircleOptions): YearCircle {
    const yAttr = Number(this.getAttribute('year'));
    const year = !Number.isNaN(yAttr) && yAttr > 0 ? yAttr : undefined;
    const drillDown = this.hasAttribute('drill-down') && this.getAttribute('drill-down') !== 'false';
    return new YearCircle(host, { ...baseOptions, year, drillDown });
  }
}

/**
 * Register `<tv-day-circle>`, `<tv-week-circle>`, `<tv-month-circle>`, `<tv-quarter-circle>`, and `<tv-year-circle>`
 * custom elements in the browser's CustomElementRegistry.
 */
export function registerTimeVisualizerElements(): void {
  if (typeof customElements === 'undefined') return;

  const entries: Array<[string, CustomElementConstructor]> = [
    ['tv-day-circle', TvDayCircleElement],
    ['tv-week-circle', TvWeekCircleElement],
    ['tv-month-circle', TvMonthCircleElement],
    ['tv-quarter-circle', TvQuarterCircleElement],
    ['tv-year-circle', TvYearCircleElement],
  ];

  for (const [tag, ctor] of entries) {
    if (!customElements.get(tag)) {
      customElements.define(tag, ctor);
    }
  }
}
