import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DAY_WEDGE_COUNT,
  DayCircle,
  MonthCircle,
  QuarterCircle,
  WeekCircle,
  YearCircle,
  createMonthPreset,
  createQuarterPreset,
  createTimeCircle,
  createYearPreset,
  describeWedgePath,
  formatNotesForDisplay,
  polarToCartesian,
  timeStringToWedgeIndex,
} from '../dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sampleSchedulePath = path.resolve(__dirname, '../sample-day-schedule.json');

test('DayCircle generates exactly 96 wedges of 15 minutes covering 0° to 360°', () => {
  const day = new DayCircle(null);
  const wedges = day.getWedges();

  assert.equal(wedges.length, 96);
  assert.equal(wedges.length, DAY_WEDGE_COUNT);
  assert.equal(wedges[0].id, '00:00');
  assert.equal(wedges[0].title, '00:00 – 00:15');
  assert.equal(wedges[0].startAngle, 0);
  assert.equal(wedges[0].endAngle, 3.75);

  assert.equal(wedges[36].id, '09:00');
  assert.equal(wedges[95].id, '23:45');
  assert.equal(wedges[95].title, '23:45 – 24:00');
  assert.equal(wedges[95].endAngle, 360);
});

test('DayCircle setTimeRange and markTimeRangeCompleted update exact 15-min wedges', () => {
  const day = new DayCircle(null);
  day.setTimeRange('09:00', '10:30', {
    label: 'Deep Work',
    category: 'schedule',
    notes: 'Core implementation',
  });

  // 09:00..10:30 = 6 wedges: indices 36..41
  for (let i = 36; i <= 41; i++) {
    const w = day.getWedge(i);
    assert.equal(w.data.label, 'Deep Work');
    assert.equal(w.data.category, 'schedule');
    assert.equal(w.data.completed, undefined);
  }
  assert.equal(day.getWedge(35).data.label, undefined);
  assert.equal(day.getWedge(42).data.label, undefined);

  day.markTimeRangeCompleted('09:00', '10:00', true);
  assert.equal(day.getWedge('09:00').data.completed, true);
  assert.equal(day.getWedge('09:45').data.completed, true);
  assert.equal(day.getWedge('10:00').data.completed, undefined);
  assert.equal(day.getWedge('09:00').data.notes, 'Core implementation');

  const summary = day.getSummary();
  assert.equal(summary.totalWedges, 96);
  assert.equal(summary.assignedCount, 6);
  assert.equal(summary.completedCount, 4);
  assert.equal(summary.withNotesCount, 6);
  assert.equal(summary.byCategory.schedule, 6);
});

test('WeekCircle creates 7 day wedges with configurable start day', () => {
  const monStart = new WeekCircle(null, { weekStartsOn: 'monday' });
  assert.deepEqual(
    monStart.getWedges().map((w) => w.id),
    ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
  );

  const sunStart = new WeekCircle(null, { weekStartsOn: 'sunday' });
  assert.deepEqual(
    sunStart.getWedges().map((w) => w.id),
    ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
  );
});

test('QuarterCircle creates 3 month wedges and accurate daily ticks', () => {
  const q1Regular = createQuarterPreset({ quarter: 1, year: 2026 });
  assert.equal(q1Regular.wedges.length, 3);
  assert.deepEqual(
    q1Regular.wedges.map((w) => w.shortLabel),
    ['Jan', 'Feb', 'Mar']
  );
  // Jan (31) + Feb (28) + Mar (31) = 90 days
  assert.equal(q1Regular.ticks.length, 90);
  assert.equal(q1Regular.wedges[2].endAngle, 360);

  const q1Leap = createQuarterPreset({ quarter: 1, year: 2024 });
  // Jan (31) + Feb (29) + Mar (31) = 91 days
  assert.equal(q1Leap.ticks.length, 91);

  const q4 = new QuarterCircle(null, { quarter: 4, year: 2026 });
  assert.deepEqual(
    q4.getWedges().map((w) => w.id),
    ['q4-oct', 'q4-nov', 'q4-dec']
  );
});

test('YearCircle creates 4 quarter wedges and 12 month rim ticks', () => {
  const preset = createYearPreset({ year: 2026 });
  assert.equal(preset.wedges.length, 4);
  assert.equal(preset.ticks.length, 12);

  const year = new YearCircle(null, { year: 2026 });
  const wedges = year.getWedges();
  assert.deepEqual(
    wedges.map((w) => w.id),
    ['q1', 'q2', 'q3', 'q4']
  );
  assert.equal(wedges[0].startAngle, 0);
  assert.equal(wedges[0].endAngle, 90);
  assert.equal(wedges[3].endAngle, 360);
});

test('notes, evaluation, completion, serialization, and SVG rendering work end-to-end', () => {
  let changeEvents = 0;
  const week = createTimeCircle('week', null, {
    onWedgeChange: () => {
      changeEvents++;
    },
  });

  week.setWedge('tue', { label: 'Morning Run', category: 'habit' });
  week.markCompleted('tue', true);
  week.evaluate('tue', 'great');
  week.setNotes('tue', 'Felt strong on the hills');

  assert.equal(changeEvents, 4);

  const serialized = week.toJSON();
  assert.equal(serialized.kind, 'week');
  assert.equal(serialized.wedges.tue.label, 'Morning Run');
  assert.equal(serialized.wedges.tue.completed, true);
  assert.equal(serialized.wedges.tue.evaluation, 'great');
  assert.equal(serialized.wedges.tue.notes, 'Felt strong on the hills');

  const restored = new WeekCircle(null);
  restored.fromJSON(serialized);
  assert.deepEqual(restored.getWedge('tue').data, serialized.wedges.tue);

  const svg = restored.toSVGString();
  assert.match(svg, /^<svg /);
  assert.match(svg, /Morning Run/);
  assert.match(svg, /1\/1 done · 100%/);
  assert.match(svg, /data-id="tue"/);
});

test('DayCircle SVG renders merged textPath block labels for contiguous time ranges', () => {
  const day = new DayCircle(null);
  day.setTimeRange('09:00', '12:00', {
    label: 'Deep Work',
    category: 'schedule',
    completed: true,
    evaluation: 'great',
    notes: 'No distractions',
  });

  const svg = day.toSVGString();
  assert.match(svg, /<textPath /);
  assert.match(svg, /✓ Deep Work/);
  assert.equal((svg.match(/<path class="tv-wedge\b/g) ?? []).length, 96);
});

test('geometry helpers compute accurate polar coordinates and time indices', () => {
  assert.deepEqual(polarToCartesian(100, 100, 50, 0), { x: 100, y: 50 });
  assert.deepEqual(polarToCartesian(100, 100, 50, 90), { x: 150, y: 100 });
  assert.deepEqual(polarToCartesian(100, 100, 50, 180), { x: 100, y: 150 });
  assert.deepEqual(polarToCartesian(100, 100, 50, 270), { x: 50, y: 100 });

  assert.equal(timeStringToWedgeIndex('00:00'), 0);
  assert.equal(timeStringToWedgeIndex('09:15'), 37);
  assert.equal(timeStringToWedgeIndex('24:00'), 96);
  assert.throws(() => timeStringToWedgeIndex('25:00'));

  const path = describeWedgePath(100, 100, 40, 80, 0, 90, 1);
  assert.match(path, /^M .* A 80 80 0 0 1 .* L .* A 40 40 0 0 0 .* Z$/);
});

test('DayCircle loads and losslessly round-trips sample-day-schedule.json', () => {
  const sampleDoc = JSON.parse(fs.readFileSync(sampleSchedulePath, 'utf8'));
  const day = new DayCircle(null, { schedule: sampleDoc });

  assert.equal(day.getScheduleDate(), '2026-11-29');

  // sleep: 00:00..06:00 -> indices 0..23 (24 wedges), is_break: true
  assert.equal(day.getWedge('00:00').data.label, 'sleep');
  assert.equal(day.getWedge('00:00').data.isBreak, true);
  assert.equal(day.getWedge('05:45').data.label, 'sleep');

  // wake up: 06:00..06:15 -> index 24
  assert.equal(day.getWedge('06:00').data.label, 'wake up');
  assert.equal(day.getWedge('06:00').data.isBreak, false);

  // breakfast: 06:15..06:45 -> structured notes preserved
  assert.deepEqual(day.getWedge('06:15').data.notes, {
    menu: ['coffee', 'toast', 'salmon salad'],
  });
  assert.deepEqual(formatNotesForDisplay(day.getWedge('06:15').data.notes), [
    { key: 'menu', value: 'coffee, toast, salmon salad' },
  ]);

  // work: 07:45..12:00 -> indices 31..47 (17 wedges), structured task_list preserved
  assert.equal(day.getWedge('07:45').data.label, 'work');
  assert.equal(day.getWedge('11:45').data.label, 'work');
  assert.equal(day.getWedge('12:00').data.label, undefined);
  assert.deepEqual(day.getWedge('08:00').data.notes, {
    task_list: ['task 1', 'task 2', 'task 3'],
  });

  // Exact lossless round-trip back to sample-day-schedule.json schema
  const exported = day.toScheduleJSON();
  assert.deepEqual(exported, sampleDoc);

  // Also test fromJSON accepting DayScheduleDocument directly + midnight end time
  const day2 = new DayCircle(null);
  day2.fromJSON(sampleDoc);
  day2.setTimeRange('22:00', '24:00', {
    label: 'wind down',
    isBreak: true,
    completed: true,
    evaluation: 'great',
    notes: { book: 'Atomic Habits' },
  });

  const exported2 = day2.toScheduleJSON();
  assert.equal(exported2.schedule.length, 6);
  const lastBlock = exported2.schedule[5];
  assert.deepEqual(lastBlock, {
    label: 'wind down',
    start: '2026-11-29T22:00:00',
    end: '2026-11-30T00:00:00',
    is_break: true,
    order: 6,
    completed: true,
    evaluation: 'great',
    notes: { book: 'Atomic Habits' },
  });
});

test('QuarterCircle weeks granularity uses continuous week-of-year numbers across quarters', () => {
  const q1Weeks = createQuarterPreset({
    quarter: 1,
    year: 2026,
    granularity: 'weeks',
    weekStartsOn: 'monday',
  });
  const q2Weeks = createQuarterPreset({
    quarter: 2,
    year: 2026,
    granularity: 'weeks',
    weekStartsOn: 'monday',
  });
  const q4Weeks = createQuarterPreset({
    quarter: 4,
    year: 2026,
    granularity: 'weeks',
    weekStartsOn: 'monday',
  });

  // Q1 starts at W1 and does not reset in Q2 or Q4
  assert.equal(q1Weeks.wedges[0].shortLabel, 'W1');
  assert.equal(q1Weeks.wedges[0].period.week, 1);
  assert.equal(q2Weeks.wedges[0].shortLabel, 'W14');
  assert.equal(q2Weeks.wedges[0].period.week, 14);

  // Q4 2026 spans W40 (Sep 28) through W53 (Dec 28) = 14 weeks
  assert.equal(q4Weeks.wedges.length, 14);
  assert.equal(q4Weeks.wedges[0].shortLabel, 'W40');
  assert.equal(q4Weeks.wedges[0].id, 'w40');
  assert.equal(q4Weeks.wedges[0].period.startDate, '2026-09-28');
  assert.equal(q4Weeks.wedges[13].shortLabel, 'W53');
  assert.equal(q4Weeks.wedges[13].period.endDate, '2027-01-03');

  // Verify the week containing 2026-11-29 is W48 (Nov 23 – Nov 29)
  const targetWeek = q4Weeks.wedges.find(
    (w) => w.period.startDate <= '2026-11-29' && w.period.endDate >= '2026-11-29'
  );
  assert.ok(targetWeek);
  assert.equal(targetWeek.shortLabel, 'W48');
  assert.equal(targetWeek.id, 'w48');
  assert.equal(targetWeek.period.week, 48);
  assert.equal(targetWeek.period.startDate, '2026-11-23');
  assert.equal(targetWeek.period.endDate, '2026-11-29');

  // Major month ticks for Oct, Nov, Dec
  const majorTickLabels = q4Weeks.ticks.filter((t) => t.major).map((t) => t.label);
  assert.deepEqual(majorTickLabels, ['Oct', 'Nov', 'Dec']);

  // Dated WeekCircle for that exact week
  const week = new WeekCircle(null, { weekStartDate: '2026-11-23', weekStartsOn: 'monday' });
  const days = week.getWedges();
  assert.equal(days.length, 7);
  assert.equal(days[0].shortLabel, 'Mon 23');
  assert.equal(days[0].period.date, '2026-11-23');
  assert.equal(days[6].shortLabel, 'Sun 29');
  assert.equal(days[6].period.date, '2026-11-29');
});

test('MonthCircle creates continuous week-of-year wedges with daily perimeter ticks', () => {
  const novPreset = createMonthPreset({ month: 11, year: 2026, weekStartsOn: 'monday' });
  // Nov 2026 starts Sun Nov 1 (week of Oct 26 = W44) and ends Mon Nov 30 (week of Nov 30 = W49) -> 6 weeks
  assert.equal(novPreset.wedges.length, 6);
  assert.deepEqual(
    novPreset.wedges.map((w) => w.shortLabel),
    ['W44', 'W45', 'W46', 'W47', 'W48', 'W49']
  );
  assert.equal(novPreset.ticks.length, 42);
  assert.equal(novPreset.ticks.filter((t) => t.major).length, 6);

  const nov = new MonthCircle(null, { month: 11, year: 2026 });
  const w48 = nov.getWedge('w48');
  assert.ok(w48);
  assert.equal(w48.period.month, 11);
  assert.equal(w48.period.quarter, 4);
  assert.equal(w48.period.week, 48);
  assert.equal(w48.period.startDate, '2026-11-23');
  assert.equal(w48.period.endDate, '2026-11-29');

  const svg = nov.toSVGString();
  assert.match(svg, /Nov 2026/);
  assert.match(svg, /W48/);
});

test('YearCircle drillDown navigates Year -> Quarter -> Month -> Week -> Day and tracks schedules', () => {
  const sampleDoc = JSON.parse(fs.readFileSync(sampleSchedulePath, 'utf8'));
  const visited = [];

  const year = new YearCircle(null, {
    year: 2026,
    drillDown: true,
    schedules: { [sampleDoc.date]: sampleDoc },
    onDrillDownNavigate: (level) => visited.push(level),
  });

  // Year wedges carry quarter period metadata
  assert.deepEqual(
    year.getWedges().map((w) => w.period.quarter),
    [1, 2, 3, 4]
  );

  year.openQuarter(4);
  const dd = year.getDrillDown();
  assert.ok(dd);
  assert.equal(dd.getStack().length, 1);
  assert.equal(dd.getStack()[0].kind, 'quarter');
  assert.equal(dd.getStack()[0].quarter, 4);

  dd.openMonth(2026, 11, { quarter: 4 });
  assert.equal(dd.getStack().length, 2);
  assert.equal(dd.getStack()[1].kind, 'month');
  assert.equal(dd.getStack()[1].month, 11);

  dd.openWeek('2026-11-23', { year: 2026, quarter: 4, month: 11, weekLabel: 'W48' });
  assert.equal(dd.getStack().length, 3);
  assert.equal(dd.getStack()[2].kind, 'week');
  assert.equal(dd.getStack()[2].weekStartDate, '2026-11-23');

  dd.openDay('2026-11-29', { year: 2026, quarter: 4, month: 11, weekStartDate: '2026-11-23' });
  assert.equal(dd.getStack().length, 4);
  assert.equal(dd.getStack()[3].kind, 'day');
  assert.equal(dd.getStack()[3].date, '2026-11-29');

  // Schedule stored for 2026-11-29 is preserved
  assert.deepEqual(year.getDaySchedule('2026-11-29'), sampleDoc);

  // Back navigation steps cleanly from Day -> Week -> Month -> Quarter -> closed
  dd.goBack();
  assert.equal(dd.getStack().at(-1).kind, 'week');
  dd.goBack();
  assert.equal(dd.getStack().at(-1).kind, 'month');
  dd.goToLevel(0);
  assert.equal(dd.getStack().at(-1).kind, 'quarter');
  year.closeDrillDown();
  assert.equal(dd.isOpen(), false);

  assert.deepEqual(
    visited.map((v) => v?.kind ?? null),
    ['quarter', 'month', 'week', 'day', 'week', 'month', 'quarter', null]
  );
});
