const test = require('node:test');
const assert = require('node:assert/strict');
const { simulate, plain, source } = require('./runtime.cjs');

function setup() {
  const env = simulate();
  env.ctx.onOpen();
  env.ctx.createDemoAndOpen();
  env.writes.length = 0;
  return { ...env, lessons: env.tabs.get('OT_Lessons'), slots: env.tabs.get('OT_Slots') };
}
function repair(env) {
  const plan = env.ctx.previewTimetable('repair');
  return env.ctx.applyTimetable('repair', plan.token);
}

test('demo does not overwrite existing sheets, including partial installations', () => {
  const { ctx, book, tabs, isLocked, ui } = simulate();
  assert.throws(() => ctx.previewTimetable('check'), /Missing/);
  const old = book.insertSheet('OT_Blocks');
  old.values = [['Do not touch']];
  assert.throws(() => ctx.createDemo(), /already exists/);
  assert.equal(isLocked(), false);
  assert.equal(tabs.size, 1);
  assert.deepEqual(old.values, [['Do not touch']]);
  assert.equal(ui.sidebars.length, 0);
});

test('menu opens the included sidebar and uses narrow scopes', () => {
  const { ui, book, lessons } = setup();
  assert.deepEqual(ui.menus, ['openPlanner','createDemoAndOpen','menuCheck','menuRepair','menuGenerate','createTimetableView']);
  assert.equal(ui.sidebars[0].html, source('sidebar.html'));
  assert.equal(book.active, lessons);
  const config = JSON.parse(source('appsscript.json'));
  assert.deepEqual(config.oauthScopes.map(s => s.split('/').pop()),
    ['spreadsheets.currentonly', 'script.container.ui']);
  assert.equal(config.runtimeVersion, 'V8');
});

test('preview never writes; apply changes only column E, retaining notes columns, colors and break rows', () => {
  const { ctx, lessons, slots, writes, isLocked } = setup();
  lessons.values[2][6] = 'custom note';
  lessons.values.splice(2, 0, []);
  const before = plain(lessons.values), colors = plain(lessons.fills), times = plain(slots.values);
  const plan = ctx.previewTimetable('repair');
  assert.equal(writes.length, 0);
  assert.equal(plan.changes.length, 4);
  assert.equal(ctx.applyTimetable(plan.mode, plan.token), 4);
  assert.equal(isLocked(), false);
  assert.deepEqual(writes, [{ name: 'OT_Lessons', row: 2, column: 5, h: 7, w: 1 }]);
  assert.equal(ctx.previewTimetable('check').issueCount, 0);
  assert.equal(ctx.previewTimetable('repair').changes.length, 0);
  assert.deepEqual(lessons.fills, colors);
  assert.deepEqual(slots.values, times);
  for (const {row, after} of plan.changes) before[row - 1][4] = after;
  assert.equal(lessons.values[2][4], '');
  lessons.values[2] = [];
  assert.deepEqual(lessons.values, before);
});

test('edited inputs, mode changes, replay and forged tokens cannot apply stale changes', () => {
  const { ctx, tabs, writes, isLocked } = setup();
  const { token } = ctx.previewTimetable('repair');
  assert.throws(() => ctx.applyTimetable('repair','ignored'), /expired/);
  assert.throws(() => ctx.applyTimetable('generate',token), /expired/);
  tabs.get('OT_Blocks').values[1][2] = 'M3';
  assert.throws(() => ctx.applyTimetable('repair', token), /expired/);
  assert.equal(writes.length, 0);
  const fresh = ctx.previewTimetable('repair');
  fresh.changes[0].after = '=BAD()';
  ctx.applyTimetable('repair', fresh.token);
  assert.equal(ctx.previewTimetable('check').issueCount, 0);
  assert.throws(() => ctx.applyTimetable('repair', fresh.token), /expired/);
  assert.equal(writes.length, 1);
  assert.equal(isLocked(), false);
});

test('rejects invalid headers, formulas, merged ranges, protected destinations and busy documents', () => {
  const { ctx, lessons, writes, isLocked } = setup();
  const { token } = ctx.previewTimetable('repair');
  lessons.formulas[1] = ['','','','','=A1'];
  assert.throws(() => ctx.applyTimetable('repair', token), /formulas/);
  lessons.formulas = [];
  lessons.merged = true;
  assert.throws(() => ctx.applyTimetable('repair', token), /merged/);
  lessons.merged = false;
  lessons.editable = false;
  assert.throws(() => ctx.applyTimetable('repair', token), /editable/);
  lessons.values[0][1] = 'Unknown';
  assert.throws(() => ctx.previewTimetable('repair'), /expected/);
  ctx.locked_(() => assert.throws(() => ctx.applyTimetable('repair',token), /Busy/));
  assert.equal(writes.length, 0);
  assert.equal(isLocked(), false);
});

test('a failed plan cannot create a partial sheet or alter the saved schedule', () => {
  const { ctx, lessons, tabs, writes } = setup();
  lessons.values[2][3] = '30';
  assert.equal(ctx.previewTimetable('repair').error, 'capacity');
  assert.throws(() => ctx.applyTimetable('repair',undefined), /expired/);
  assert.throws(() => ctx.createTimetableView(), /Resolve/);
  assert.equal(writes.length, 0);
  assert.equal(tabs.size, 3);
});

test('views contain both perspectives, lesson backgrounds, actual time cells and untouched breaks', () => {
  const e = setup();
  e.slots.values[1][2] = new Date('2020-01-01T09:30:00Z');
  repair(e);
  const a = e.ctx.createTimetableView();
  assert.equal(a, 'OT_View_1');
  const first = e.tabs.get(a);
  const view = plain(first.values);
  assert.equal(view[1][1], '09:30–10:30');
  assert.equal(view[1][3], 'Math · T01');
  assert.equal(view[1][5], 'Math · A');
  assert.equal(first.fills[1][5], e.lessons.fills[1][1]);
  assert.ok(view[3].slice(3).every(x => x === 'BREAK'));
  assert.equal(view.slice(1).flat().filter(x => x.includes(' · ')).length, 24);
  assert.equal(e.ctx.createTimetableView(), 'OT_View_2');
  assert.deepEqual(first.values, view);
});

test('views expand past the default width', () => {
  const e = setup();
  e.lessons.values = [e.lessons.values[0], ...Array.from({ length: 14 }, (_, i) =>
    ['Class' + i, 'Math', 'Teacher' + i, 1, 'M1', ''])];
  e.tabs.get('OT_Blocks').values.length = 1;
  const view = e.tabs.get(e.ctx.createTimetableView());
  assert.equal(view.width, 31);
  assert.equal(view.values[1][30], 'Math · Class13');
});

test('demo creation can run without an editor UI', () => {
  const { ctx, tabs } = simulate();
  ctx.SpreadsheetApp.getUi = () => { throw new Error('No UI'); };
  ctx.createDemo();
  assert.equal(tabs.size, 3);
});

test('native menu check, cancel and apply use the same validated plan without a sidebar', () => {
  const { ui, ctx, writes, isLocked } = setup();
  const messages = [];
  let decision = 'NO';
  ui.answer = (...args) => {
    assert.equal(isLocked(), false);
    messages.push(args);
    return decision;
  };
  ctx.menuCheck();
  assert.match(messages[0][1], /TEACHER T01/);
  ctx.menuRepair();
  assert.equal(messages[1][2], 'YES_NO');
  assert.match(messages[1][1], /M1, W2 →/);
  assert.equal(writes.length, 0);
  decision = 'YES';
  ctx.menuRepair();
  assert.equal(writes.length, 1);
  assert.equal(ctx.previewTimetable('check').issueCount, 0);
  ui.answer = () => 'CLOSE';
  ctx.menuGenerate();
  assert.equal(writes.length, 1);
});

test('native menu pages changes and checks for edits during confirmation', () => {
  const { ctx, ui, lessons, writes } = setup();
  lessons.values.push(['C','Art','T04','1','',''],['D','Demo','T05','1','','']);
  const pages = [];
  ui.answer = (_, text, buttons) => {
    pages.push(buttons);
    if (buttons === 'OK_CANCEL') return 'OK';
    lessons.values[2][1] = 'Changed during preview';
    return 'YES';
  };
  assert.throws(() => ctx.menuGenerate(), /expired/);
  assert.deepEqual(pages, ['OK_CANCEL','YES_NO']);
  assert.equal(writes.length, 0);
});
