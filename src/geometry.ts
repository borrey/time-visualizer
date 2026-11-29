export interface Point {
  x: number;
  y: number;
}

const DEG_TO_RAD = Math.PI / 180;

/**
 * Convert polar coordinates to SVG cartesian coordinates.
 * 0° sits at 12 o'clock (top) and increases clockwise.
 */
export function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number): Point {
  const rad = (angleDeg - 90) * DEG_TO_RAD;
  return {
    x: round(cx + radius * Math.cos(rad)),
    y: round(cy + radius * Math.sin(rad)),
  };
}

/**
 * Build an SVG path string (`d`) for an annular sector (donut wedge)
 * spanning [startAngle, endAngle] clockwise from 12 o'clock.
 */
export function describeWedgePath(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  startAngle: number,
  endAngle: number,
  padAngle = 0
): string {
  const halfPad = Math.min(padAngle / 2, Math.max(0, (endAngle - startAngle) / 3));
  const start = startAngle + halfPad;
  const end = endAngle - halfPad;
  const sweep = end - start;

  if (sweep <= 0) {
    return '';
  }

  const largeArcFlag = sweep > 180 ? 1 : 0;

  const outerStart = polarToCartesian(cx, cy, outerRadius, start);
  const outerEnd = polarToCartesian(cx, cy, outerRadius, end);

  if (innerRadius <= 0.01) {
    return [
      `M ${round(cx)} ${round(cy)}`,
      `L ${outerStart.x} ${outerStart.y}`,
      `A ${round(outerRadius)} ${round(outerRadius)} 0 ${largeArcFlag} 1 ${outerEnd.x} ${outerEnd.y}`,
      'Z',
    ].join(' ');
  }

  const innerEnd = polarToCartesian(cx, cy, innerRadius, end);
  const innerStart = polarToCartesian(cx, cy, innerRadius, start);

  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${round(outerRadius)} ${round(outerRadius)} 0 ${largeArcFlag} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${round(innerRadius)} ${round(innerRadius)} 0 ${largeArcFlag} 0 ${innerStart.x} ${innerStart.y}`,
    'Z',
  ].join(' ');
}

/**
 * Build an open SVG arc path along a single radius from startAngle to endAngle.
 * If reverseForBottomHalf is true and the midpoint sits in the bottom half (90°..270°),
 * the arc runs counter-clockwise so `<textPath>` renders upright and readable.
 */
export function describeArcPath(
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  reverseForBottomHalf = false
): string {
  const sweep = endAngle - startAngle;
  if (sweep <= 0) return '';

  const mid = (startAngle + endAngle) / 2;
  const normalizedMid = ((mid % 360) + 360) % 360;
  const shouldReverse = reverseForBottomHalf && normalizedMid > 90 && normalizedMid < 270;
  const largeArcFlag = sweep > 180 ? 1 : 0;

  if (shouldReverse) {
    const pStart = polarToCartesian(cx, cy, radius, endAngle);
    const pEnd = polarToCartesian(cx, cy, radius, startAngle);
    return `M ${pStart.x} ${pStart.y} A ${round(radius)} ${round(radius)} 0 ${largeArcFlag} 0 ${pEnd.x} ${pEnd.y}`;
  }

  const pStart = polarToCartesian(cx, cy, radius, startAngle);
  const pEnd = polarToCartesian(cx, cy, radius, endAngle);
  return `M ${pStart.x} ${pStart.y} A ${round(radius)} ${round(radius)} 0 ${largeArcFlag} 1 ${pEnd.x} ${pEnd.y}`;
}

/**
 * Compute the centroid point of a wedge for placing centered labels or badges.
 */
export function getWedgeCenter(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  startAngle: number,
  endAngle: number,
  radialWeight = 0.5
): Point {
  const midAngle = (startAngle + endAngle) / 2;
  const radius = innerRadius + (outerRadius - innerRadius) * radialWeight;
  return polarToCartesian(cx, cy, radius, midAngle);
}

/**
 * Compute linear arc length in pixels at a given radius for an angular span.
 */
export function arcLengthPx(radius: number, spanDegrees: number): number {
  return radius * spanDegrees * DEG_TO_RAD;
}

/**
 * Format total minutes since midnight (0..1440) as "HH:MM".
 */
export function formatMinutes24(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

/**
 * Format hour (0..23) for 12-hour or 24-hour clock tick labels.
 */
export function formatHourLabel(hour: number, use12Hour: boolean): string {
  const h = ((hour % 24) + 24) % 24;
  if (!use12Hour) {
    return `${String(h).padStart(2, '0')}`;
  }
  if (h === 0) return '12a';
  if (h < 12) return `${h}a`;
  if (h === 12) return '12p';
  return `${h - 12}p`;
}

/**
 * Parse a "HH:MM" time string into a 15-minute wedge index (0..96).
 * Returns 96 for "24:00".
 */
export function timeStringToWedgeIndex(time: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) {
    throw new Error(`Invalid time format "${time}". Expected "HH:MM" (e.g. "09:15").`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 24 || minutes < 0 || minutes >= 60 || (hours === 24 && minutes !== 0)) {
    throw new Error(`Time out of range: "${time}".`);
  }
  return Math.floor((hours * 60 + minutes) / 15);
}

export function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Choose a high-contrast foreground color (#0f172a or #ffffff) for a hex background color.
 */
export function getContrastTextColor(hexColor: string): string {
  const hex = hexColor.replace('#', '').trim();
  if (hex.length !== 6 && hex.length !== 3) return '#ffffff';
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '#ffffff';
  // Relative luminance heuristic
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.64 ? '#0f172a' : '#ffffff';
}
