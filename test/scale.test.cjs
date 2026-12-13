const test = require('node:test');
const assert = require('node:assert/strict');
const { runtime } = require('./runtime.cjs');
const school = require('./school.cjs');
const { planner } = runtime();

for (const [groups, subjects] of [[4, 8], [12, 9], [24, 9], [24, 10], [26, 10], [32, 8]]) {
  test('constrained school with ' + groups + ' classes and ' + (groups * subjects * 3) + ' sessions', () => {
    const data = school(groups, subjects, true);
    const plan = planner.preview(data, 'generate');
    assert.equal(plan.error, '');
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
