const test = require('node:test');
const assert = require('node:assert/strict');
const { runtime } = require('./runtime.cjs');
const school = require('./school.cjs');
const { planner } = runtime();

function* schools() {
  for (const groups of [4, 8, 12, 16, 24, 26, 32]) {
    for (const subjects of [8, 9, 10]) {
      if (groups * subjects * 3 > 800) continue;
      for (const constrained of [false, true]) yield { groups, subjects, constrained };
    }
  }
}

for (const { groups, subjects, constrained } of schools()) {
  const kind = constrained ? 'with locks' : 'without locks';
  test(groups + ' classes and ' + (groups * subjects * 3) + ' sessions ' + kind, () => {
    const data = school(groups, subjects, constrained);
    const plan = planner.preview(data, 'generate');
    assert.equal(plan.error, '');
    assert.equal(plan.total, groups * subjects * 3);
    for (const change of plan.changes) {
      const row = data.courses[change.row - 2];
      assert.equal(row[5], '');
      row[4] = change.after;
    }
    assert.equal(planner.preview(data, 'check').issueCount, 0);
    // Check occupancy independently of the production verifier.
    const seen = new Set(data.blocks.map(([, resource, id]) => resource + '/' + id));
    const valid = new Set(data.periods.filter(p => p[4] === 'LESSON').map(p => p[0]));
    for (const [group, , teacher, count, slots] of data.courses) {
      const ids = slots.split(', ');
      assert.equal(ids.length, Number(count));
      for (const id of ids) {
        assert.ok(valid.has(id));
        for (const resource of [group, teacher]) {
          const key = resource + '/' + id;
          assert.ok(!seen.has(key), key);
          seen.add(key);
        }
      }
    }
  });
}
