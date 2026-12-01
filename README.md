# time-visualizer

A zero-dependency TypeScript/SVG library (with optional Web Components) for creating interactive circular time visualizations:

- **Day Circle (`DayCircle`)** — 96 wedges, each representing **15 minutes** (24 hours), with hourly perimeter ticks and automatic merged block labels for contiguous time slots.
- **Week Circle (`WeekCircle`)** — 7 day wedges (`Mon–Sun` or `Sun–Sat`).
- **Month Circle (`MonthCircle`)** — 4–6 calendar week wedges using continuous week-of-the-year numbers (`W1`–`W53`) with daily perimeter ticks.
- **Quarter Circle (`QuarterCircle`)** — 3 month wedges (proportional or equal thirds) with daily perimeter ticks (~90–92 days), or optional `granularity: 'weeks'`.
- **Year Circle (`YearCircle`)** — 4 quarter wedges (`Q1–Q4`) with 12 month perimeter ticks.

Each wedge supports **colors**, **labels**, **categories** (`schedule`, `habit`, `chore`, `custom`), **completion toggles**, **evaluations** (`great`, `good`, `okay`, `missed`, or `1–5`), and **notes**, along with built-in click/drag-select editing, hover tooltips, and JSON serialization.

---

## Quick Start

```ts
import {
  DayCircle,
  WeekCircle,
  QuarterCircle,
  YearCircle,
} from 'time-visualizer';

// 1. Day: 96 wedges × 15 minutes
const day = new DayCircle('#day-container', {
  size: 420,
  showCurrentTime: true,
  onWedgeChange: (wedge) => console.log('Updated:', wedge),
});

day.setTimeRange('06:30', '07:30', {
  label: 'Morning Run',
  category: 'habit',
  completed: true,
  evaluation: 'great',
  notes: '5km around the park',
});

day.setTimeRange('09:00', '11:30', {
  label: 'Deep Work',
  category: 'schedule',
});

// 2. Week: 7 day wedges
const week = new WeekCircle('#week-container', { weekStartsOn: 'monday' });
week.setWedge('mon', { label: 'Sprint Kickoff', category: 'schedule', completed: true });

// 3. Quarter: 3 month wedges + daily rim ticks
const quarter = new QuarterCircle('#quarter-container', { quarter: 4, year: 2026 });
quarter.setWedge(0, { label: 'Habits Sprint', category: 'habit', evaluation: 'great' });

// 4. Year: 4 quarter wedges + 12 month rim ticks
const year = new YearCircle('#year-container', { year: 2026 });
year.setWedge('q1', { label: 'Foundation', category: 'schedule', completed: true });
```

### Drill-Down Navigation (`Year → Quarter → Month → Week → Day`)

Enable `drillDown: true` on `YearCircle` (or `QuarterCircle` / `MonthCircle` / `WeekCircle`) so clicking wedges pops open the next level down with breadcrumbs, back navigation, and shared per-day schedule storage:

```ts
import schedule from './sample-day-schedule.json' with { type: 'json' };
import { YearCircle } from 'time-visualizer';

const year = new YearCircle('#year-container', {
  year: 2026,
  drillDown: true,
  schedules: {
    [schedule.date]: schedule,
  },
  onDayScheduleChange: (date, updatedDoc) => {
    console.log('Saved day schedule for', date, updatedDoc);
  },
});
```

- Clicking **Q1–Q4** on `YearCircle` pops open a `QuarterCircle` with its 3 months.
- Clicking any **month wedge** opens that month's `MonthCircle` divided into its calendar weeks (continuous week-of-year numbers `W1`–`W53`).
- Clicking any **week wedge** opens that week's `WeekCircle` with real calendar dates.
- Clicking any **day wedge** opens that date's 96-wedge `DayCircle` loaded with its `DayScheduleDocument`.
- Hold **Shift + Click** on a Year/Quarter/Month/Week wedge to edit that wedge's own label, notes, or evaluation directly.

### Interactive Editing

- **Click** any wedge to open the built-in editor popover to change its label, category (`schedule` / `habit` / `chore` / `custom`), color, completion status, evaluation, and notes.
- **Click and drag** across contiguous wedges (especially handy on the 96-wedge Day circle) to assign or edit an entire block at once.
- Pass `enablePopover: false` to use the library headlessly with your own custom UI via `onWedgeClick` / `onSelectionChange`.

### Day Schedule JSON Storage (`sample-day-schedule.json`)

`DayCircle` natively loads and exports the compact schedule JSON format in [sample-day-schedule.json](sample-day-schedule.json) — including `is_break`, `order`, ISO timestamps (`start` / `end`), and structured JSON `notes` (such as `{ menu: [...] }` or `{ task_list: [...] }`):

```ts
import schedule from './sample-day-schedule.json' with { type: 'json' };
import { DayCircle } from 'time-visualizer';

// Load on construction or via day.loadSchedule(schedule)
const day = new DayCircle('#day-container', { schedule });

// Interactive or programmatic edits (notes, completed, evaluation, isBreak)...
day.markTimeRangeCompleted('06:15', '06:45', true);

// Export back to the compact `{ date, schedule: [...] }` JSON format
const updatedSchedule = day.toScheduleJSON();
```

### Programmatic Updates & Serialization

```ts
day.markCompleted('09:00', true);
day.markTimeRangeCompleted('09:00', '11:30', true);
day.evaluate('09:00', 'great');
day.setNotes('09:00', { task_list: ['task 1', 'task 2'] });

const summary = day.getSummary();
const scheduleJson = day.toScheduleJSON(); // { date, schedule: [...] }
day.loadSchedule(scheduleJson);

// Works without a DOM too (SSR / export):
const svgMarkup = new DayCircle(null, { schedule: scheduleJson }).toSVGString();
```

### Optional Web Components

```ts
import { registerTimeVisualizerElements } from 'time-visualizer/web-components';

registerTimeVisualizerElements();
```

```html
<tv-day-circle size="400" show-current-time></tv-day-circle>
<tv-week-circle size="360" week-starts-on="sunday" drill-down></tv-week-circle>
<tv-month-circle size="360" month="11" year="2026" drill-down></tv-month-circle>
<tv-quarter-circle size="360" quarter="4" year="2026" drill-down></tv-quarter-circle>
<tv-year-circle size="360" year="2026" drill-down></tv-year-circle>
```

---

## Development

```bash
npm install
npm run build
npm test
npm run dev   # Opens interactive demo at http://localhost:4173/
```
