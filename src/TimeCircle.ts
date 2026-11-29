import {
  arcLengthPx,
  describeArcPath,
  describeWedgePath,
  getContrastTextColor,
  getWedgeCenter,
  polarToCartesian,
  round,
} from './geometry.js';
import type { CirclePreset } from './presets.js';
import { cloneNotes, formatNotesForDisplay, hasNotes } from './schedule.js';
import { injectStyles } from './styles.js';
import {
  COLOR_SWATCHES,
  DEFAULT_THEME,
  type CircleKind,
  type EvaluationRating,
  type EvaluationValue,
  type SerializedTimeCircle,
  type TickMark,
  type TimeCircleOptions,
  type TimeCircleSummary,
  type TimeCircleTheme,
  type WedgeCategory,
  type WedgeDescriptor,
  type WedgeEntry,
  type WedgeNotes,
} from './types.js';

const EVALUATION_RATINGS: EvaluationRating[] = ['great', 'good', 'okay', 'missed'];
const BUILT_IN_CATEGORIES: WedgeCategory[] = ['schedule', 'habit', 'chore', 'break', 'custom'];
const ORDERED_BLOCK_PALETTE = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#06b6d4',
  '#8b5cf6',
  '#ec4899',
  '#3b82f6',
  '#f97316',
] as const;

let instanceCounter = 0;

interface LabelSpan {
  startIndex: number;
  endIndex: number;
  startAngle: number;
  endAngle: number;
  label: string;
  fillColor: string;
  allCompleted: boolean;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isAssigned(entry: WedgeEntry): boolean {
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

function serializeNotesForInput(notes: WedgeNotes | undefined): string {
  if (!hasNotes(notes) || notes == null) return '';
  if (typeof notes === 'string') return notes;
  return JSON.stringify(notes, null, 2);
}

function parseNotesFromInput(raw: string): WedgeNotes | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Fall back to plain string if not valid JSON
    }
  }
  return trimmed;
}

function resolveEvaluationColor(
  evaluation: EvaluationValue | undefined,
  theme: TimeCircleTheme
): string | null {
  if (evaluation == null) return null;
  if (typeof evaluation === 'string') {
    return theme.evaluations[evaluation] ?? theme.accent;
  }
  if (evaluation >= 5) return theme.evaluations.great;
  if (evaluation >= 4) return theme.evaluations.good;
  if (evaluation >= 2) return theme.evaluations.okay;
  return theme.evaluations.missed;
}

function formatEvaluationLabel(evaluation: EvaluationValue | undefined): string {
  if (evaluation == null) return '';
  if (typeof evaluation === 'number') return `${evaluation}/5`;
  return evaluation.charAt(0).toUpperCase() + evaluation.slice(1);
}

export class TimeCircle {
  readonly kind: CircleKind;

  protected container: HTMLElement | null;
  protected options: TimeCircleOptions;
  protected theme: TimeCircleTheme;
  protected wedges: WedgeDescriptor[];
  protected ticks: TickMark[];
  protected preset: CirclePreset;
  protected uid: string;

  protected rootEl: HTMLDivElement | null = null;
  protected svgMountEl: HTMLDivElement | null = null;
  protected tooltipEl: HTMLDivElement | null = null;
  protected popoverEl: HTMLDivElement | null = null;

  protected hoveredIndex: number | null = null;
  protected selectedIndices: Set<number> = new Set();
  protected dragAnchorIndex: number | null = null;
  protected isDragging = false;
  protected suppressNextClick = false;
  protected boundDocumentPointerUp: ((e: PointerEvent) => void) | null = null;
  protected boundDocumentMouseDown: ((e: MouseEvent) => void) | null = null;
  protected boundKeyDown: ((e: KeyboardEvent) => void) | null = null;

  constructor(
    kind: CircleKind,
    preset: CirclePreset,
    container: HTMLElement | string | null = null,
    options: TimeCircleOptions = {}
  ) {
    this.kind = kind;
    this.preset = preset;
    this.options = { ...options };
    this.theme = this.mergeTheme(options.theme);
    this.uid = `tv-${kind}-${++instanceCounter}`;

    this.wedges = preset.wedges.map((w) => ({
      ...w,
      data: { ...w.data },
    }));
    this.ticks = [...preset.ticks];

    if (options.initialData) {
      for (const [key, entry] of Object.entries(options.initialData)) {
        const numeric = /^\d+$/.test(key) ? Number(key) : key;
        const wedge = this.findWedge(numeric);
        if (wedge) {
          wedge.data = { ...entry };
        }
      }
    }

    this.container = this.resolveContainer(container);
    if (this.container) {
      this.mount(this.container);
    }
  }

  private resolveContainer(container: HTMLElement | string | null): HTMLElement | null {
    if (!container) return null;
    if (typeof container === 'string') {
      if (typeof document === 'undefined') return null;
      const el = document.querySelector<HTMLElement>(container);
      if (!el) {
        throw new Error(`TimeCircle container not found for selector "${container}".`);
      }
      return el;
    }
    return container;
  }

  private mergeTheme(partial?: Partial<TimeCircleTheme>): TimeCircleTheme {
    if (!partial) {
      return {
        ...DEFAULT_THEME,
        categories: { ...DEFAULT_THEME.categories },
        evaluations: { ...DEFAULT_THEME.evaluations },
      };
    }
    return {
      ...DEFAULT_THEME,
      ...partial,
      categories: {
        ...DEFAULT_THEME.categories,
        ...(partial.categories ?? {}),
      },
      evaluations: {
        ...DEFAULT_THEME.evaluations,
        ...(partial.evaluations ?? {}),
      },
    };
  }

  /** Mount (or re-mount) the circle into a DOM element. */
  mount(container: HTMLElement): this {
    if (this.rootEl) {
      this.unmountDOM();
    }
    this.container = container;
    const rootNode = container.getRootNode();
    injectStyles(rootNode instanceof ShadowRoot ? rootNode : document);

    const rootEl = document.createElement('div');
    rootEl.className = 'tv-root';
    if (this.options.interactive !== false) {
      rootEl.classList.add('tv-interactive');
    }

    const svgMountEl = document.createElement('div');
    svgMountEl.className = 'tv-svg-wrap';
    rootEl.appendChild(svgMountEl);

    const tooltipEl = document.createElement('div');
    tooltipEl.className = 'tv-tooltip';
    tooltipEl.setAttribute('role', 'tooltip');
    rootEl.appendChild(tooltipEl);

    container.innerHTML = '';
    container.appendChild(rootEl);

    this.rootEl = rootEl;
    this.svgMountEl = svgMountEl;
    this.tooltipEl = tooltipEl;

    this.attachListeners();
    this.render();
    return this;
  }

  protected findWedge(indexOrId: number | string): WedgeDescriptor | undefined {
    if (typeof indexOrId === 'number') {
      return this.wedges[indexOrId];
    }
    return this.wedges.find((w) => w.id === indexOrId);
  }

  /** Replace the full data payload of a wedge. */
  setWedge(indexOrId: number | string, entry: WedgeEntry): this {
    const wedge = this.findWedge(indexOrId);
    if (!wedge) return this;
    wedge.data = { ...entry };
    this.render();
    this.emitChange(wedge);
    return this;
  }

  /** Merge partial fields into an existing wedge's data. */
  updateWedge(indexOrId: number | string, patch: Partial<WedgeEntry>): this {
    const wedge = this.findWedge(indexOrId);
    if (!wedge) return this;
    wedge.data = { ...wedge.data, ...patch };
    this.render();
    this.emitChange(wedge);
    return this;
  }

  /** Apply an entry to an inclusive range of wedge indices. */
  setRange(startIndex: number, endIndex: number, entry: WedgeEntry): this {
    const lo = Math.max(0, Math.min(startIndex, endIndex));
    const hi = Math.min(this.wedges.length - 1, Math.max(startIndex, endIndex));
    let lastChanged: WedgeDescriptor | null = null;
    for (let i = lo; i <= hi; i++) {
      this.wedges[i].data = { ...entry };
      lastChanged = this.wedges[i];
    }
    this.render();
    if (lastChanged) {
      this.emitChange(lastChanged);
    }
    return this;
  }

  /** Mark a wedge completed (or uncompleted). */
  markCompleted(indexOrId: number | string, completed = true): this {
    return this.updateWedge(indexOrId, { completed });
  }

  /** Set an evaluation value on a wedge. */
  evaluate(indexOrId: number | string, evaluation: EvaluationValue): this {
    return this.updateWedge(indexOrId, { evaluation });
  }

  /** Attach or update plain text or structured JSON notes on a wedge. */
  setNotes(indexOrId: number | string, notes: WedgeNotes): this {
    return this.updateWedge(indexOrId, { notes: cloneNotes(notes) });
  }

  /** Clear all data from a single wedge. */
  clearWedge(indexOrId: number | string): this {
    return this.setWedge(indexOrId, {});
  }

  /** Clear all entries across the entire circle. */
  clearAll(): this {
    for (const w of this.wedges) {
      w.data = {};
    }
    this.closeEditor();
    this.render();
    if (this.wedges[0]) {
      this.emitChange(this.wedges[0]);
    }
    return this;
  }

  getWedge(indexOrId: number | string): WedgeDescriptor | undefined {
    const w = this.findWedge(indexOrId);
    return w ? { ...w, data: { ...w.data } } : undefined;
  }

  getWedges(): WedgeDescriptor[] {
    return this.wedges.map((w) => ({ ...w, data: { ...w.data } }));
  }

  /** Compute aggregate statistics across all wedges. */
  getSummary(): TimeCircleSummary {
    let assignedCount = 0;
    let completedCount = 0;
    let evaluatedCount = 0;
    let withNotesCount = 0;
    const byCategory: Record<string, number> = {};

    for (const w of this.wedges) {
      const assigned = isAssigned(w.data);
      if (assigned) {
        assignedCount++;
        const cat = w.data.category ?? (w.data.isBreak ? 'break' : 'schedule');
        byCategory[cat] = (byCategory[cat] ?? 0) + 1;
      }
      if (w.data.completed) completedCount++;
      if (w.data.evaluation != null) evaluatedCount++;
      if (hasNotes(w.data.notes)) withNotesCount++;
    }

    const completionRate = assignedCount > 0 ? completedCount / assignedCount : 0;

    return {
      totalWedges: this.wedges.length,
      assignedCount,
      completedCount,
      evaluatedCount,
      withNotesCount,
      completionRate,
      byCategory,
    };
  }

  selectRange(startIndex: number, endIndex: number): this {
    this.selectedIndices.clear();
    const lo = Math.max(0, Math.min(startIndex, endIndex));
    const hi = Math.min(this.wedges.length - 1, Math.max(startIndex, endIndex));
    for (let i = lo; i <= hi; i++) {
      this.selectedIndices.add(i);
    }
    this.render();
    this.emitSelection();
    return this;
  }

  clearSelection(): this {
    if (this.selectedIndices.size === 0) return this;
    this.selectedIndices.clear();
    this.render();
    this.emitSelection();
    return this;
  }

  setOptions(partial: Partial<TimeCircleOptions>): this {
    this.options = { ...this.options, ...partial };
    if (partial.theme) {
      this.theme = this.mergeTheme(this.options.theme);
    }
    if (this.rootEl) {
      this.rootEl.classList.toggle('tv-interactive', this.options.interactive !== false);
    }
    this.render();
    return this;
  }

  /** Serialize the circle state to a JSON-friendly object. */
  toJSON(): SerializedTimeCircle {
    const wedges: Record<string, WedgeEntry> = {};
    for (const w of this.wedges) {
      if (isAssigned(w.data)) {
        wedges[w.id] = { ...w.data };
      }
    }
    return {
      kind: this.kind,
      version: 1,
      title: this.options.title ?? this.preset.defaultTitle,
      wedges,
    };
  }

  /** Hydrate wedge entries from a serialized JSON payload. */
  fromJSON(payload: Pick<SerializedTimeCircle, 'wedges'>): this {
    for (const w of this.wedges) {
      w.data = {};
    }
    for (const [id, entry] of Object.entries(payload.wedges ?? {})) {
      const wedge = this.findWedge(id);
      if (wedge) {
        wedge.data = { ...entry };
      }
    }
    this.render();
    return this;
  }

  protected getWedgeFill(wedge: WedgeDescriptor): string {
    if (wedge.data.color) return wedge.data.color;
    if (wedge.data.category && this.theme.categories[wedge.data.category]) {
      return this.theme.categories[wedge.data.category];
    }
    if (wedge.data.isBreak) {
      return this.theme.categories.break ?? '#64748b';
    }
    if (wedge.data.order != null && wedge.data.order > 0) {
      return ORDERED_BLOCK_PALETTE[(wedge.data.order - 1) % ORDERED_BLOCK_PALETTE.length];
    }
    if (isAssigned(wedge.data)) {
      return this.theme.categories.schedule ?? this.theme.accent;
    }
    return this.theme.emptyWedge;
  }

  /**
   * Merge adjacent wedges sharing the same non-empty label + category so
   * dense rings like the 96-wedge Day circle display readable block labels.
   */
  protected computeLabelSpans(): LabelSpan[] {
    const spans: LabelSpan[] = [];
    let current: LabelSpan | null = null;

    for (const w of this.wedges) {
      const label = w.data.label?.trim() ?? '';
      if (!label) {
        if (current) {
          spans.push(current);
          current = null;
        }
        continue;
      }

      const fill = this.getWedgeFill(w);
      const canMerge =
        current &&
        current.endIndex === w.index - 1 &&
        current.label === label &&
        current.fillColor === fill;

      if (canMerge && current) {
        current.endIndex = w.index;
        current.endAngle = w.endAngle;
        current.allCompleted = current.allCompleted && Boolean(w.data.completed);
      } else {
        if (current) spans.push(current);
        current = {
          startIndex: w.index,
          endIndex: w.index,
          startAngle: w.startAngle,
          endAngle: w.endAngle,
          label,
          fillColor: fill,
          allCompleted: Boolean(w.data.completed),
        };
      }
    }
    if (current) spans.push(current);
    return spans;
  }

  /** Render the complete standalone SVG string (works in browsers and Node/SSR). */
  toSVGString(): string {
    const size = this.options.size ?? 380;
    const cx = size / 2;
    const cy = size / 2;
    const half = size / 2;

    const innerRatio = this.options.innerRadiusRatio ?? this.preset.defaultInnerRadiusRatio;
    const outerRatio = this.options.outerRadiusRatio ?? this.preset.defaultOuterRadiusRatio;
    const padAngle = this.options.padAngle ?? this.preset.defaultPadAngle;

    const innerR = half * innerRatio;
    const outerR = half * outerRatio;
    const midR = (innerR + outerR) / 2;

    const showLabels = this.options.showLabels !== false;
    const showTicks = this.options.showTicks !== false;
    const showCompletion = this.options.showCompletionIndicator !== false;
    const showEvaluation = this.options.showEvaluationIndicator !== false;
    const showNotes = this.options.showNotesIndicator !== false;
    const isDense = this.wedges.length > 16;

    const defs: string[] = [];
    const wedgePaths: string[] = [];
    const indicatorNodes: string[] = [];
    const labelNodes: string[] = [];
    const tickNodes: string[] = [];

    // 1. Render wedges + completion / evaluation / notes indicators
    for (const w of this.wedges) {
      const assigned = isAssigned(w.data);
      const fill = this.getWedgeFill(w);
      const selected = this.selectedIndices.has(w.index);
      const d = describeWedgePath(cx, cy, innerR, outerR, w.startAngle, w.endAngle, padAngle);
      const opacity = assigned && !w.data.completed ? 0.82 : 1;
      const ariaParts = [w.title];
      if (w.data.label) ariaParts.push(w.data.label);
      if (w.data.category) ariaParts.push(w.data.category);
      if (w.data.completed) ariaParts.push('completed');

      wedgePaths.push(
        `<path class="tv-wedge${selected ? ' tv-wedge-selected' : ''}" ` +
          `data-index="${w.index}" data-id="${escapeXml(w.id)}" ` +
          `d="${d}" fill="${escapeXml(fill)}" fill-opacity="${opacity}" ` +
          `stroke="${escapeXml(this.theme.stroke)}" stroke-width="${isDense ? 0.6 : 1.4}" ` +
          `role="button" tabindex="0" aria-label="${escapeXml(ariaParts.join(' — '))}" />`
      );

      // Completion outer rim arc
      if (showCompletion && w.data.completed) {
        const halfPad = Math.min(padAngle / 2, (w.endAngle - w.startAngle) / 4);
        const compD = describeArcPath(
          cx,
          cy,
          outerR + (isDense ? 3.5 : 4.5),
          w.startAngle + halfPad,
          w.endAngle - halfPad,
          false
        );
        indicatorNodes.push(
          `<path d="${compD}" fill="none" stroke="${escapeXml(this.theme.completedColor)}" ` +
            `stroke-width="${isDense ? 3 : 4}" stroke-linecap="round" pointer-events="none" />`
        );
      }

      // Evaluation pip along inner rim
      const evalColor = showEvaluation
        ? resolveEvaluationColor(w.data.evaluation, this.theme)
        : null;
      if (evalColor) {
        const pt = getWedgeCenter(cx, cy, innerR, outerR, w.startAngle, w.endAngle, 0.14);
        const pipR = isDense ? Math.max(1.8, size * 0.0055) : Math.max(3.4, size * 0.011);
        indicatorNodes.push(
          `<circle cx="${pt.x}" cy="${pt.y}" r="${round(pipR)}" fill="${escapeXml(evalColor)}" ` +
            `stroke="#ffffff" stroke-width="${isDense ? 0.8 : 1.4}" pointer-events="none" />`
        );
      }

      // Notes pip near outer-right corner of the wedge
      if (showNotes && hasNotes(w.data.notes)) {
        const noteAngle = w.startAngle + (w.endAngle - w.startAngle) * (isDense ? 0.5 : 0.78);
        const noteR = innerR + (outerR - innerR) * 0.86;
        const pt = polarToCartesian(cx, cy, noteR, noteAngle);
        const pipR = isDense ? Math.max(1.6, size * 0.005) : Math.max(3, size * 0.0095);
        indicatorNodes.push(
          `<circle cx="${pt.x}" cy="${pt.y}" r="${round(pipR)}" fill="${escapeXml(this.theme.noteIndicator)}" ` +
            `stroke="#ffffff" stroke-width="${isDense ? 0.7 : 1.2}" pointer-events="none" />`
        );
      }
    }

    // 2. Render labels
    if (showLabels) {
      if (isDense) {
        // Grouped curved arc labels for contiguous schedule/habit/chore blocks on the 96-wedge Day circle
        const spans = this.computeLabelSpans();
        spans.forEach((span, idx) => {
          const degSpan = span.endAngle - span.startAngle;
          const availablePx = arcLengthPx(midR, degSpan) - 10;
          if (availablePx < 22) return;

          const pathId = `${this.uid}-arc-${idx}`;
          const arcD = describeArcPath(cx, cy, midR, span.startAngle, span.endAngle, true);
          defs.push(`<path id="${pathId}" d="${arcD}" />`);

          const fontSize = Math.max(9.5, Math.min(12, size * 0.029));
          const maxChars = Math.max(3, Math.floor(availablePx / (fontSize * 0.6)));
          const prefix = span.allCompleted ? '✓ ' : '';
          const rawText = `${prefix}${span.label}`;
          const text =
            rawText.length > maxChars ? `${rawText.slice(0, Math.max(2, maxChars - 1))}…` : rawText;
          const textColor = getContrastTextColor(span.fillColor);

          labelNodes.push(
            `<text class="tv-label-text" font-size="${round(fontSize)}" fill="${textColor}" dominant-baseline="central">` +
              `<textPath href="#${pathId}" startOffset="50%" text-anchor="middle">${escapeXml(text)}</textPath>` +
              `</text>`
          );
        });
      } else {
        // Direct centered labels inside each wedge for Week (7), Quarter (3), Year (4)
        for (const w of this.wedges) {
          const fill = this.getWedgeFill(w);
          const assigned = isAssigned(w.data);
          const textColor = assigned ? getContrastTextColor(fill) : this.theme.text;
          const subColor = assigned ? textColor : this.theme.mutedText;
          const center = getWedgeCenter(cx, cy, innerR, outerR, w.startAngle, w.endAngle, 0.52);

          const isMediumRing = this.wedges.length >= 10;
          const primaryFont = isMediumRing
            ? Math.max(9.5, Math.min(12.5, size * 0.03))
            : Math.max(11, Math.min(15, size * 0.038));
          const secondaryFont = isMediumRing
            ? Math.max(8, Math.min(9.5, size * 0.023))
            : Math.max(9.5, Math.min(12, size * 0.03));
          const userLabel = w.data.label?.trim();

          if (userLabel) {
            const availPx = arcLengthPx(midR, w.endAngle - w.startAngle) * 0.78;
            const maxChars = Math.max(6, Math.floor(availPx / (secondaryFont * 0.58)));
            const clipped =
              userLabel.length > maxChars
                ? `${userLabel.slice(0, maxChars - 1)}…`
                : userLabel;
            const checkPrefix = w.data.completed ? '✓ ' : '';

            labelNodes.push(
              `<g class="tv-label-text" text-anchor="middle">` +
                `<text x="${center.x}" y="${round(center.y - primaryFont * 0.48)}" font-size="${round(primaryFont)}" fill="${textColor}">${escapeXml(w.shortLabel)}</text>` +
                `<text x="${center.x}" y="${round(center.y + secondaryFont * 0.82)}" font-size="${round(secondaryFont)}" font-weight="500" fill="${subColor}" opacity="0.92">${escapeXml(checkPrefix + clipped)}</text>` +
                `</g>`
            );
          } else {
            labelNodes.push(
              `<text class="tv-label-text" x="${center.x}" y="${center.y}" text-anchor="middle" dominant-baseline="central" ` +
                `font-size="${round(primaryFont)}" fill="${textColor}">${escapeXml(w.shortLabel)}</text>`
            );
          }
        }
      }
    }

    // 3. Render outer perimeter ticks & tick labels
    if (showTicks) {
      const tickBaseR = outerR + (showCompletion ? 8 : 4);
      const labelOffsetR = tickBaseR + Math.max(12, size * 0.038);
      const tickFontSize = Math.max(9, Math.min(11.5, size * 0.028));

      for (const tick of this.ticks) {
        const len = tick.major ? 7 : 4;
        const p1 = polarToCartesian(cx, cy, tickBaseR, tick.angle);
        const p2 = polarToCartesian(cx, cy, tickBaseR + len, tick.angle);
        tickNodes.push(
          `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" ` +
            `stroke="${escapeXml(tick.major ? this.theme.majorTickColor : this.theme.tickColor)}" ` +
            `stroke-width="${tick.major ? 1.5 : 0.9}" stroke-linecap="round" />`
        );

        if (tick.label) {
          const lp = polarToCartesian(cx, cy, labelOffsetR, tick.angle);
          tickNodes.push(
            `<text class="tv-tick-label" x="${lp.x}" y="${lp.y}" text-anchor="middle" dominant-baseline="central" ` +
              `font-size="${round(tickFontSize)}" font-weight="${tick.major ? 600 : 500}" ` +
              `fill="${escapeXml(tick.major ? this.theme.text : this.theme.mutedText)}">${escapeXml(tick.label)}</text>`
          );
        }
      }
    }

    // 4. Optional current-time marker needle
    let currentMarker = '';
    if (this.options.showCurrentTime) {
      const refDate = this.options.date ?? new Date();
      const angle = this.preset.currentAngle(refDate);
      if (angle !== null) {
        const pInner = polarToCartesian(cx, cy, innerR - 3, angle);
        const pOuter = polarToCartesian(cx, cy, outerR + 6, angle);
        currentMarker =
          `<g class="tv-current-time" pointer-events="none">` +
          `<line x1="${pInner.x}" y1="${pInner.y}" x2="${pOuter.x}" y2="${pOuter.y}" stroke="#ef4444" stroke-width="2" stroke-linecap="round" />` +
          `<circle cx="${pOuter.x}" cy="${pOuter.y}" r="3.5" fill="#ef4444" stroke="#ffffff" stroke-width="1.2" />` +
          `</g>`;
      }
    }

    // 5. Center hub summary (updates dynamically on hover)
    const hub = this.renderCenterHub(cx, cy, innerR, size);

    const ariaLabel = this.options.ariaLabel ?? `${this.options.title ?? this.preset.defaultTitle} time circle`;
    const bgRect =
      this.theme.background !== 'transparent'
        ? `<rect width="${size}" height="${size}" fill="${escapeXml(this.theme.background)}" rx="16" />`
        : '';

    return [
      `<svg class="tv-svg" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${escapeXml(ariaLabel)}">`,
      defs.length ? `<defs>${defs.join('')}</defs>` : '',
      bgRect,
      `<g class="tv-wedges">${wedgePaths.join('')}</g>`,
      `<g class="tv-indicators">${indicatorNodes.join('')}</g>`,
      `<g class="tv-labels">${labelNodes.join('')}</g>`,
      `<g class="tv-ticks">${tickNodes.join('')}</g>`,
      currentMarker,
      hub,
      `</svg>`,
    ].join('');
  }

  private renderCenterHub(cx: number, cy: number, innerR: number, size: number): string {
    const titleFont = Math.max(13, Math.min(20, size * 0.048));
    const subFont = Math.max(10, Math.min(13, size * 0.031));
    const statFont = Math.max(9.5, Math.min(12, size * 0.028));

    let line1 = this.options.title ?? this.preset.defaultTitle;
    let line2 = this.options.subtitle ?? this.preset.defaultSubtitle;
    let line3 = '';
    let line3Color = this.theme.mutedText;

    const hovered = this.hoveredIndex != null ? this.wedges[this.hoveredIndex] : null;
    if (hovered) {
      line1 = hovered.shortLabel;
      line2 = hovered.data.label?.trim() || hovered.title;
      if (hovered.data.completed) {
        line3 = '✓ Completed';
        line3Color = this.theme.completedColor;
      } else if (hovered.data.category) {
        line3 = hovered.data.category.charAt(0).toUpperCase() + hovered.data.category.slice(1);
        line3Color = this.getWedgeFill(hovered);
      }
    } else {
      const summary = this.getSummary();
      if (summary.assignedCount > 0) {
        const pct = Math.round(summary.completionRate * 100);
        line3 = `${summary.completedCount}/${summary.assignedCount} done · ${pct}%`;
        line3Color = summary.completedCount > 0 ? this.theme.completedColor : this.theme.mutedText;
      }
    }

    const maxChars = Math.max(10, Math.floor((innerR * 1.75) / (subFont * 0.58)));
    const clip = (txt: string) =>
      txt.length > maxChars ? `${txt.slice(0, maxChars - 1)}…` : txt;

    return [
      `<g class="tv-center-group" text-anchor="middle">`,
      `<circle cx="${round(cx)}" cy="${round(cy)}" r="${round(Math.max(0, innerR - 4))}" fill="${escapeXml(this.theme.surface)}" />`,
      `<text x="${round(cx)}" y="${round(cy - (line3 ? titleFont * 0.55 : titleFont * 0.2))}" font-size="${round(titleFont)}" font-weight="700" fill="${escapeXml(this.theme.text)}">${escapeXml(clip(line1))}</text>`,
      `<text x="${round(cx)}" y="${round(cy + (line3 ? subFont * 0.55 : subFont * 0.95))}" font-size="${round(subFont)}" font-weight="500" fill="${escapeXml(this.theme.mutedText)}">${escapeXml(clip(line2))}</text>`,
      line3
        ? `<text x="${round(cx)}" y="${round(cy + subFont * 1.85)}" font-size="${round(statFont)}" font-weight="600" fill="${escapeXml(line3Color)}">${escapeXml(clip(line3))}</text>`
        : '',
      `</g>`,
    ].join('');
  }

  /** Re-render the SVG inside the mounted DOM container. */
  render(): this {
    if (!this.svgMountEl) return this;
    this.svgMountEl.innerHTML = this.toSVGString();
    return this;
  }

  private getWedgeFromEvent(event: Event): WedgeDescriptor | null {
    const target = event.target as Element | null;
    const pathEl = target?.closest?.('.tv-wedge');
    if (!pathEl) return null;
    const idxAttr = pathEl.getAttribute('data-index');
    if (idxAttr == null) return null;
    const idx = Number(idxAttr);
    return Number.isNaN(idx) ? null : this.wedges[idx] ?? null;
  }

  private attachListeners(): void {
    if (!this.svgMountEl || !this.rootEl) return;

    this.svgMountEl.addEventListener('pointerdown', (e) => {
      if (this.options.interactive === false || e.button !== 0) return;
      const wedge = this.getWedgeFromEvent(e);
      if (!wedge) return;

      if (this.options.enableDragSelect !== false) {
        this.dragAnchorIndex = wedge.index;
        this.isDragging = false;
      }
    });

    this.svgMountEl.addEventListener('pointermove', (e) => {
      if (this.options.interactive === false) return;
      const wedge = this.getWedgeFromEvent(e);

      if (this.dragAnchorIndex !== null && wedge) {
        if (wedge.index !== this.dragAnchorIndex) {
          this.isDragging = true;
          this.selectRange(this.dragAnchorIndex, wedge.index);
        }
      }

      const nextHover = wedge ? wedge.index : null;
      if (nextHover !== this.hoveredIndex) {
        this.hoveredIndex = nextHover;
        this.updateCenterHubInPlace();
        this.options.onWedgeHover?.(wedge, e);
      }

      if (wedge && this.options.enableTooltip !== false && !this.popoverEl) {
        this.showTooltip(wedge, e);
      } else {
        this.hideTooltip();
      }
    });

    this.svgMountEl.addEventListener('pointerleave', () => {
      if (this.hoveredIndex !== null) {
        this.hoveredIndex = null;
        this.updateCenterHubInPlace();
        this.options.onWedgeHover?.(null);
      }
      this.hideTooltip();
    });

    this.svgMountEl.addEventListener('click', (e) => {
      if (this.options.interactive === false) return;
      if (this.suppressNextClick) {
        this.suppressNextClick = false;
        return;
      }
      const wedge = this.getWedgeFromEvent(e);
      if (!wedge) return;

      this.selectRange(wedge.index, wedge.index);
      this.options.onWedgeClick?.(this.getWedge(wedge.index)!, e);

      if (this.options.enablePopover !== false) {
        this.openEditorForSelection(e);
      }
    });

    this.svgMountEl.addEventListener('keydown', (e) => {
      if (this.options.interactive === false) return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const wedge = this.getWedgeFromEvent(e);
      if (!wedge) return;
      e.preventDefault();
      this.selectRange(wedge.index, wedge.index);
      if (this.options.enablePopover !== false) {
        this.openEditor(wedge.index);
      }
    });

    this.boundDocumentPointerUp = (e: PointerEvent) => {
      if (this.dragAnchorIndex === null) return;
      const wasDragging = this.isDragging;
      this.dragAnchorIndex = null;
      this.isDragging = false;

      if (wasDragging && this.selectedIndices.size > 0) {
        this.suppressNextClick = true;
        if (this.options.enablePopover !== false) {
          this.openEditorForSelection(e);
        }
      }
    };
    document.addEventListener('pointerup', this.boundDocumentPointerUp);

    this.boundDocumentMouseDown = (e: MouseEvent) => {
      if (!this.popoverEl || !this.rootEl) return;
      const target = e.target as Node | null;
      if (target && !this.rootEl.contains(target)) {
        this.closeEditor();
      }
    };
    document.addEventListener('mousedown', this.boundDocumentMouseDown);

    this.boundKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.popoverEl) {
        this.closeEditor();
      }
    };
    document.addEventListener('keydown', this.boundKeyDown);
  }

  /** Lightweight update of just the center hub SVG group on hover without tearing down paths. */
  private updateCenterHubInPlace(): void {
    if (!this.svgMountEl) return;
    const svg = this.svgMountEl.querySelector('svg');
    const existing = svg?.querySelector('.tv-center-group');
    if (!svg || !existing) return;

    const size = this.options.size ?? 380;
    const innerR = (size / 2) * (this.options.innerRadiusRatio ?? this.preset.defaultInnerRadiusRatio);
    const wrapper = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    wrapper.innerHTML = this.renderCenterHub(size / 2, size / 2, innerR, size);
    const nextHub = wrapper.firstElementChild;
    if (nextHub) {
      existing.replaceWith(nextHub);
    }
  }

  private showTooltip(wedge: WedgeDescriptor, event: MouseEvent): void {
    if (!this.tooltipEl || !this.rootEl) return;
    const rect = this.rootEl.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    const badges: string[] = [];
    if (wedge.data.isBreak) {
      badges.push(`<span class="tv-badge">Break</span>`);
    }
    if (wedge.data.category && wedge.data.category !== 'break') {
      badges.push(`<span class="tv-badge">${escapeXml(wedge.data.category)}</span>`);
    }
    if (wedge.data.completed) {
      badges.push(`<span class="tv-badge tv-badge-done">✓ Completed</span>`);
    }
    if (wedge.data.evaluation != null) {
      badges.push(
        `<span class="tv-badge">Eval: ${escapeXml(formatEvaluationLabel(wedge.data.evaluation))}</span>`
      );
    }

    const noteLines = formatNotesForDisplay(wedge.data.notes);
    const notesHtml = noteLines.length
      ? `<div class="tv-tooltip-notes">${noteLines
          .map((line) =>
            line.key
              ? `<div class="tv-tooltip-note-line"><span class="tv-tooltip-note-key">${escapeXml(line.key)}:</span>${escapeXml(line.value)}</div>`
              : `<div class="tv-tooltip-note-line">${escapeXml(line.value)}</div>`
          )
          .join('')}</div>`
      : '';

    this.tooltipEl.innerHTML = [
      `<div class="tv-tooltip-header"><span>${escapeXml(wedge.title)}</span></div>`,
      wedge.data.label
        ? `<div class="tv-tooltip-title">${escapeXml(wedge.data.label)}</div>`
        : `<div style="color:#94a3b8;font-size:11.5px;">Click or drag to schedule</div>`,
      badges.length ? `<div class="tv-tooltip-meta">${badges.join('')}</div>` : '',
      notesHtml,
    ].join('');

    this.tooltipEl.style.left = `${Math.max(80, Math.min(rect.width - 80, x))}px`;
    this.tooltipEl.style.top = `${Math.max(12, y)}px`;
    this.tooltipEl.classList.add('tv-visible');
  }

  private hideTooltip(): void {
    this.tooltipEl?.classList.remove('tv-visible');
  }

  /** Find the contiguous block of wedges sharing the same label & break status around `index`. */
  private findContiguousBlock(index: number): { start: number; end: number } | null {
    const base = this.wedges[index];
    if (!base || !base.data.label?.trim()) return null;

    let start = index;
    let end = index;
    while (
      start > 0 &&
      this.wedges[start - 1].data.label === base.data.label &&
      Boolean(this.wedges[start - 1].data.isBreak) === Boolean(base.data.isBreak)
    ) {
      start--;
    }
    while (
      end < this.wedges.length - 1 &&
      this.wedges[end + 1].data.label === base.data.label &&
      Boolean(this.wedges[end + 1].data.isBreak) === Boolean(base.data.isBreak)
    ) {
      end++;
    }
    return end > start ? { start, end } : null;
  }

  /** Programmatically open the built-in interactive editor popover for a wedge. */
  openEditor(indexOrId: number | string): this {
    const wedge = this.findWedge(indexOrId);
    if (!wedge) return this;
    this.selectRange(wedge.index, wedge.index);
    this.openEditorForSelection();
    return this;
  }

  /** Close the interactive editor popover if open. */
  closeEditor(): this {
    if (this.popoverEl) {
      this.popoverEl.remove();
      this.popoverEl = null;
    }
    this.clearSelection();
    return this;
  }

  private openEditorForSelection(anchorEvent?: MouseEvent): void {
    if (!this.rootEl) return;
    this.hideTooltip();
    if (this.popoverEl) {
      this.popoverEl.remove();
      this.popoverEl = null;
    }

    const sorted = Array.from(this.selectedIndices).sort((a, b) => a - b);
    if (sorted.length === 0) return;

    const first = this.wedges[sorted[0]];
    const last = this.wedges[sorted[sorted.length - 1]];
    const isRange = sorted.length > 1;
    const enclosingBlock = !isRange ? this.findContiguousBlock(first.index) : null;

    const draft: WedgeEntry = {
      label: first.data.label ?? '',
      category: first.data.category ?? (first.data.isBreak ? 'break' : undefined),
      color: first.data.color ?? '',
      isBreak: Boolean(first.data.isBreak || first.data.category === 'break'),
      order: first.data.order,
      completed: Boolean(first.data.completed),
      evaluation: first.data.evaluation ?? null,
      notes: cloneNotes(first.data.notes),
    };

    const heading = isRange
      ? `${first.shortLabel} → ${last.title.split('–').pop()?.trim() ?? last.shortLabel}`
      : first.title;
    const subheading = isRange
      ? `${sorted.length} wedges selected`
      : `Wedge #${first.index + 1} (${first.id})`;

    const blockRangeLabel = enclosingBlock
      ? `${this.wedges[enclosingBlock.start].shortLabel} – ${this.wedges[enclosingBlock.end].title.split('–').pop()?.trim() ?? this.wedges[enclosingBlock.end].shortLabel}`
      : '';

    const pop = document.createElement('div');
    pop.className = 'tv-popover';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', `Edit ${heading}`);

    const currentFill = this.getWedgeFill(first);

    pop.innerHTML = `
      <div class="tv-popover-header">
        <div>
          <div class="tv-popover-title">${escapeXml(heading)}</div>
          <div class="tv-popover-subtitle">${escapeXml(subheading)}</div>
          ${
            enclosingBlock
              ? `<button type="button" class="tv-block-select-btn">Select full "${escapeXml(first.data.label ?? '')}" (${escapeXml(blockRangeLabel)})</button>`
              : ''
          }
        </div>
        <button type="button" class="tv-popover-close" aria-label="Close">&times;</button>
      </div>

      <div class="tv-field">
        <label>Label</label>
        <input type="text" class="tv-input tv-ed-label" placeholder="e.g. work, breakfast, meditation" value="${escapeXml(draft.label ?? '')}" />
      </div>

      <div class="tv-field">
        <label>Type</label>
        <div class="tv-pill-row tv-ed-categories">
          ${BUILT_IN_CATEGORIES.map(
            (cat) =>
              `<button type="button" class="tv-pill${(draft.category ?? 'schedule') === cat ? ' tv-active' : ''}" data-cat="${cat}">${cat}</button>`
          ).join('')}
        </div>
      </div>

      <div class="tv-field">
        <label>Color</label>
        <div class="tv-swatch-row tv-ed-colors">
          ${COLOR_SWATCHES.map(
            (hex) =>
              `<button type="button" class="tv-swatch${(draft.color || currentFill) === hex ? ' tv-active' : ''}" data-color="${hex}" style="background:${hex}" aria-label="Color ${hex}"></button>`
          ).join('')}
        </div>
      </div>

      <div class="tv-field">
        <div class="tv-toggle-grid">
          <label class="tv-checkbox-row">
            <input type="checkbox" class="tv-ed-completed" ${draft.completed ? 'checked' : ''} />
            <span>Completed</span>
          </label>
          <label class="tv-checkbox-row">
            <input type="checkbox" class="tv-ed-break" ${draft.isBreak ? 'checked' : ''} />
            <span>Break</span>
          </label>
        </div>
      </div>

      <div class="tv-field">
        <label>Evaluation</label>
        <div class="tv-pill-row tv-ed-evals">
          ${EVALUATION_RATINGS.map(
            (ev) =>
              `<button type="button" class="tv-pill${draft.evaluation === ev ? ' tv-active' : ''}" data-eval="${ev}">${ev}</button>`
          ).join('')}
        </div>
      </div>

      <div class="tv-field">
        <label>Notes (text or JSON object)</label>
        <textarea class="tv-textarea tv-ed-notes" placeholder='Notes or JSON e.g. {"task_list": ["task 1"]}'>${escapeXml(serializeNotesForInput(draft.notes))}</textarea>
      </div>

      <div class="tv-popover-actions">
        <button type="button" class="tv-btn tv-btn-danger tv-ed-clear">Clear</button>
        <div style="display:flex;gap:6px;">
          <button type="button" class="tv-btn tv-btn-ghost tv-ed-cancel">Cancel</button>
          <button type="button" class="tv-btn tv-btn-primary tv-ed-save">Save</button>
        </div>
      </div>
    `;

    // Allow selecting the full contiguous block with one click
    if (enclosingBlock) {
      pop.querySelector('.tv-block-select-btn')?.addEventListener('click', () => {
        this.selectRange(enclosingBlock.start, enclosingBlock.end);
        this.openEditorForSelection(anchorEvent);
      });
    }

    // Wire category pills
    const catBtns = Array.from(pop.querySelectorAll<HTMLButtonElement>('.tv-ed-categories .tv-pill'));
    const swatchBtns = Array.from(pop.querySelectorAll<HTMLButtonElement>('.tv-ed-colors .tv-swatch'));
    const breakInput = pop.querySelector<HTMLInputElement>('.tv-ed-break')!;

    const syncSwatches = (activeHex: string) => {
      swatchBtns.forEach((b) => b.classList.toggle('tv-active', b.dataset.color === activeHex));
    };

    catBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = (btn.dataset.cat ?? 'schedule') as WedgeCategory;
        draft.category = cat;
        catBtns.forEach((b) => b.classList.toggle('tv-active', b === btn));
        if (cat === 'break') {
          breakInput.checked = true;
          draft.isBreak = true;
        }
        const defaultHex = this.theme.categories[cat] ?? this.theme.accent;
        draft.color = defaultHex;
        syncSwatches(defaultHex);
      });
    });

    swatchBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.color = btn.dataset.color ?? '';
        syncSwatches(draft.color);
      });
    });

    breakInput.addEventListener('change', () => {
      draft.isBreak = breakInput.checked;
    });

    // Wire evaluation pills (clicking an active pill toggles it off)
    const evalBtns = Array.from(pop.querySelectorAll<HTMLButtonElement>('.tv-ed-evals .tv-pill'));
    evalBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const ev = btn.dataset.eval as EvaluationRating;
        draft.evaluation = draft.evaluation === ev ? null : ev;
        evalBtns.forEach((b) => b.classList.toggle('tv-active', b.dataset.eval === draft.evaluation));
      });
    });

    const labelInput = pop.querySelector<HTMLInputElement>('.tv-ed-label')!;
    const completedInput = pop.querySelector<HTMLInputElement>('.tv-ed-completed')!;
    const notesInput = pop.querySelector<HTMLTextAreaElement>('.tv-ed-notes')!;

    const applySave = () => {
      const nextEntry: WedgeEntry = {
        label: labelInput.value.trim() || undefined,
        isBreak: breakInput.checked,
      };
      if (draft.category) nextEntry.category = draft.category;
      if (draft.color) nextEntry.color = draft.color;
      if (draft.order != null) nextEntry.order = draft.order;
      if (completedInput.checked) nextEntry.completed = true;
      if (draft.evaluation != null) nextEntry.evaluation = draft.evaluation;
      const parsedNotes = parseNotesFromInput(notesInput.value);
      if (parsedNotes !== undefined) nextEntry.notes = parsedNotes;

      this.setRange(sorted[0], sorted[sorted.length - 1], nextEntry);
      this.closeEditor();
    };

    pop.querySelector('.tv-popover-close')?.addEventListener('click', () => this.closeEditor());
    pop.querySelector('.tv-ed-cancel')?.addEventListener('click', () => this.closeEditor());
    pop.querySelector('.tv-ed-save')?.addEventListener('click', applySave);
    pop.querySelector('.tv-ed-clear')?.addEventListener('click', () => {
      this.setRange(sorted[0], sorted[sorted.length - 1], {});
      this.closeEditor();
    });

    labelInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applySave();
      }
    });

    this.rootEl.appendChild(pop);
    this.popoverEl = pop;

    // Position the popover neatly inside or beside the circle
    const rootRect = this.rootEl.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    let left = (rootRect.width - popRect.width) / 2;
    let top = (rootRect.height - popRect.height) / 2;

    if (anchorEvent) {
      const relX = anchorEvent.clientX - rootRect.left;
      const relY = anchorEvent.clientY - rootRect.top;
      left = relX > rootRect.width / 2 ? relX - popRect.width - 14 : relX + 14;
      top = relY - popRect.height / 2;
      // Keep within reasonable horizontal bounds relative to the circle
      left = Math.max(-24, Math.min(rootRect.width - popRect.width + 24, left));
      top = Math.max(-12, Math.min(rootRect.height - popRect.height + 24, top));
    }

    pop.style.left = `${round(left)}px`;
    pop.style.top = `${round(top)}px`;
    labelInput.focus();
  }

  private emitChange(wedge: WedgeDescriptor): void {
    this.options.onWedgeChange?.({ ...wedge, data: { ...wedge.data } }, this.getWedges());
  }

  private emitSelection(): void {
    const selected = Array.from(this.selectedIndices)
      .sort((a, b) => a - b)
      .map((i) => this.getWedge(i)!)
      .filter(Boolean);
    this.options.onSelectionChange?.(selected);
  }

  private unmountDOM(): void {
    if (this.boundDocumentPointerUp) {
      document.removeEventListener('pointerup', this.boundDocumentPointerUp);
      this.boundDocumentPointerUp = null;
    }
    if (this.boundDocumentMouseDown) {
      document.removeEventListener('mousedown', this.boundDocumentMouseDown);
      this.boundDocumentMouseDown = null;
    }
    if (this.boundKeyDown) {
      document.removeEventListener('keydown', this.boundKeyDown);
      this.boundKeyDown = null;
    }
    this.popoverEl?.remove();
    this.popoverEl = null;
    this.rootEl?.remove();
    this.rootEl = null;
    this.svgMountEl = null;
    this.tooltipEl = null;
  }

  destroy(): void {
    this.unmountDOM();
    this.container = null;
  }
}
