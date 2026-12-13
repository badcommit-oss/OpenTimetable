const test = require('node:test');
const assert = require('node:assert/strict');
const { runtime, plain } = require('./runtime.cjs');
const { planner: p, demoData_ } = runtime();
const unit = (group, teacher, slots = '', lock = '', n = 1) =>
  [group, 'Demo', teacher, String(n), slots, lock];
const input = (courses, blocks = [], count = 3) => ({
  periods: Array.from({ length: count }, (_, i) => ['S' + i, 'D' + i, '9:00', '10:00', 'LESSON']),
  courses, blocks
});

test('demo reports both resource collisions, a break, a block and a count mismatch', () => {
  const raw = demoData_();
  const report = p.preview(raw, 'check');
  assert.equal(report.total, 12);
  assert.deepEqual(plain(report.issues.map(i => i.type)), ['overlap','overlap','break','blocked','count']);
  assert.deepEqual(plain(report.issues.slice(0, 2).map(i => i.resource)), ['TEACHER T01','CLASS A']);
  assert.equal(report.changes.length, 0);
});

for (const mode of ['generate', 'repair']) {
  test(mode + ' keeps locks, preserves counts, respects recess, is reproducible and leaves input intact', () => {
    const raw = demoData_(), before = JSON.stringify(raw);
    const model = p.parse(raw);
    const plan = p.solve(model, mode);
    assert.deepEqual(plain(plan.courses[0].slots), ['M1','T1']);
    assert.equal(p.inspect(model, plan.courses).length, 0);
    for (const [i,c] of plan.courses.entries()) {
      assert.equal(c.count, +raw.courses[i][3]);
      assert.equal(c.slots.length, c.count);
      assert.ok(c.slots.every(id => model.byId.get(id).kind === 'LESSON'));
    }
    assert.deepEqual(plan, p.solve(model, mode));
    assert.equal(JSON.stringify(raw), before);
    if (mode === 'repair') {
      assert.deepEqual(plain(p.preview(raw, mode).changes.map(c => c.row)), [3,4,5,6]);
    }
  });
}

test('repair releases a soft pin only when necessary', () => {
  const raw = input([unit('A','P','S0'),unit('A','Q')],[['TEACHER','Q','S1']],2);
  assert.deepEqual(plain(p.preview(raw,'repair').changes.map(c => c.after)), ['S1','S0']);
  raw.courses[0][5] = 'X';
  assert.equal(p.preview(raw,'repair').error, 'impossible');
});

test('a later locked course takes priority over an earlier flexible one', () => {
  const raw = input([unit('A','P','S0'),unit('B','P','S0','X')]);
  const plan = p.preview(raw,'repair');
  assert.deepEqual(plain(plan.changes.map(c => [c.row, c.after])), [[2, 'S1']]);
});

test('variable times are half open; conflicts with break rows invalidate the grid', () => {
  const raw = input([unit('A','P')]);
  raw.periods.push(['R','D0','10:00','10:15','BREAK']);
  assert.equal(p.parse(raw).open.length, 3);
  raw.periods[0][3] = '10:01';
  assert.throws(() => p.parse(raw), /overlaps S0/);
  raw.periods[0][3] = '09:00';
  assert.throws(() => p.parse(raw), /precede/);
  raw.periods[0][3] = '25:00';
  assert.throws(() => p.parse(raw), /HH:MM/);
});

test('malformed and formula-like labels, duplicate IDs and invalid blocks fail closed', () => {
  for (const patch of [
    r => r.courses[0][0] = '=1+1', r => r.courses[0][1] = '  =NOW()',
    r => r.courses[0][2] = '', r => r.courses[0][3] = '1.5', r => r.courses[0][3] = '-1',
    r => r.courses[0][5] = 'yes', r => r.periods[0][0] = 'S1', r => r.periods[0][0] = '=S1',
    r => r.blocks.push(['STAFF','P','S0']), r => r.blocks.push(['CLASS','Z','S0']),
    r => r.periods[0][4] = 'LUNCH'
  ]) {
    const raw = input([unit('A','P')]);
    patch(raw);
    assert.throws(() => p.preview(raw, 'generate'));
  }
  assert.throws(() => p.preview(demoData_(), 'other'), /Invalid mode/);
});

test('no partial proposal on invalid locks, insufficient capacity or joint infeasibility', () => {
  const cases = [
    [input([unit('A','P','S0','X'),unit('B','P','S0','X')]), 'locked'],
    [input([unit('A','P','','X')]), 'locked'],
    [input([unit('A','P','','',3)], [['CLASS','A','S1']]), 'capacity'],
    [input([unit('A','P')],[['CLASS','A','S0'],['TEACHER','P','S1']],2),'impossible']
  ];
  for (const [raw,error] of cases) {
    const result = p.preview(raw,'repair');
    assert.equal(result.error, error);
    assert.equal(result.changes.length, 0);
  }
  assert.equal(p.solve(p.parse(cases[3][0]), 'generate', 0).error, 'limit');
});

test('unknowns and duplicates are detected; blank rows keep sheet row numbers', () => {
  const raw = input([[], unit('A','P','S0, S0, Bad','',3)]);
  const report = p.preview(raw,'repair');
  assert.deepEqual(plain(report.issues.map(i => i.type)), ['repeat','unknown']);
  assert.equal(report.changes[0].row, 3);
  assert.equal(report.changes[0].after, 'S0, S1, S2');
});

test('a blocked choice forces backtracking after the fast pass', () => {
  const raw = input([unit('A','P'),unit('A','Q')],[['TEACHER','Q','S1']],2);
  assert.equal(p.solve(p.parse(raw), 'generate', 0).error, 'limit');
  assert.deepEqual(plain(p.solve(p.parse(raw),'generate').courses.map(c => c.slots)),[['S1'],['S0']]);
});

test('solver agrees with independent exhaustive enumeration on 200 small random instances', () => {
  let seed = 41;
  const int = n => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n);
  for (let i = 0; i < 200; i++) {
    const courses = Array.from({length: 2 + int(4)}, () =>
      unit('C' + int(3), 'T' + int(3), 'S' + int(3), int(7) ? '' : 'X', int(5) ? 1 : 2));
    const raw = input(courses, [['CLASS',courses[0][0],'S' + int(3)],['TEACHER',courses[1][2],'S' + int(3)]]);
    const placed = [];
    function possible(i) {
      if (i === courses.length) return true;
      const [g,,t,n,id,lock] = courses[i];
      if (lock && n !== '1') return false;
      const options = n === '1' ? [['S0'],['S1'],['S2']] : [['S0','S1'],['S0','S2'],['S1','S2']];
      for (const ids of options) {
        if (lock && ids[0] !== id) continue;
        if (raw.blocks.some(([kind,name,slot]) => (kind === 'CLASS' ? g : t) === name && ids.includes(slot))) continue;
        if (placed.some(o => (o.g === g || o.t === t) && o.ids.some(x => ids.includes(x)))) continue;
        placed.push({g,t,ids});
        if (possible(i + 1)) return true;
        placed.pop();
      }
      return false;
    }
    const feasible = possible(0);
    for (const mode of ['repair','generate']) {
      const result = p.solve(p.parse(raw), mode);
      assert.equal(Boolean(result.courses), feasible, JSON.stringify(raw));
    }
  }
});

test('large sparse schedule with 800 sessions completes without recursion', () => {
  const raw = input(Array.from({length: 400}, (_, i) => unit('A' + i, 'P' + i, '', '', 2)));
  assert.equal(p.solve(p.parse(raw),'generate',0).courses.length, 400);
});

test('rejects unreasonable slot lists before building a large issue report', () => {
  for (const raw of [','.repeat(4095), 'A'.repeat(25)]) {
    assert.throws(() => p.preview(input([unit('A','P',raw)]), 'check'), /too many slots/);
  }
});

test('retry budget stays bounded even for tightly constrained schools', () => {
  const data = require('./school.cjs')(24, 10, true);
  assert.equal(p.solve(p.parse(data), 'generate', 10).error, 'limit');
});

test('conflicts involving locked courses, breaks and availability remain blocking', () => {
  const raw = demoData_();
  raw.courses[0][4] = 'MB, T1';
  assert.equal(p.preview(raw, 'repair').error, 'locked');
  raw.courses[0][4] = 'M1, T1';
  raw.blocks.push(['TEACHER', 'T01', 'T1']);
  assert.equal(p.preview(raw, 'generate').error, 'locked');
});
