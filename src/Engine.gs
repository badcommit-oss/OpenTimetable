// Independent implementation. No spreadsheet calls or mutable state across requests.
const Planner = (() => {
  const limits = { periods: 140, courses: 400, sessions: 800, blocks: 3000 };
  const clean = value => String(value == null ? '' : value).trim();
  const split = text => text ? text.split(',').map(clean) : [];
  const key = (kind, name) => kind + ' ' + name;
  const resources = c => [key('CLASS', c.group), key('TEACHER', c.teacher)];

  function check(condition, message) {
    if (!condition) throw new Error(message);
  }

  function clock(text, where) {
    check(/^([01]?\d|2[0-3]):[0-5]\d$/.test(text), where + ' · HH:MM expected');
    const [h, m] = text.split(':').map(Number);
    return h * 60 + m;
  }

  function rows(table, max, each) {
    check(table.length <= max, 'Row limit exceeded (' + max + ')');
    table.forEach((values, i) => {
      const row = values.map(clean);
      if (row.some(Boolean)) each(row, i + 2);
    });
  }

  function label(value, where) {
    check(value && value.length <= 60 && !/^[=+@'\-]|[\x00-\x1f]/.test(value),
      where + ' · expected a plain label (1–60 characters)');
    return value;
  }

  function parse(input) {
    const periods = [], courses = [], byId = new Map(), days = new Map();
    const blocked = new Map(), demand = new Map();
    rows(input.periods, limits.periods, ([id, day, start, end, kind], row) => {
      const at = 'OT_Slots ' + row;
      check(/^[A-Za-z][A-Za-z0-9_-]{0,23}$/.test(id) && !byId.has(id),
        at + ' · invalid or duplicate ID');
      label(day, at);
      check(kind === 'LESSON' || kind === 'BREAK', at + ' · LESSON / BREAK');
      const from = clock(start, at), to = clock(end, at);
      check(from < to, at + ' · start must precede end');
      if (!days.has(day)) days.set(day, days.size);
      const conflict = periods.find(p => p.day === day && p.from < to && from < p.to);
      check(!conflict, at + ' · overlaps ' + (conflict && conflict.id));
      const p = { id, day, start, end, from, to, kind };
      byId.set(id, p);
      periods.push(p);
    });
    periods.sort((a, b) => days.get(a.day) - days.get(b.day) || a.from - b.from);
    const open = periods.filter(p => p.kind === 'LESSON');
    check(open.length, 'OT_Slots · add a LESSON period');
    let total = 0;
    rows(input.courses, limits.courses, ([group, subject, teacher, count, raw, lock], row) => {
      const at = 'OT_Lessons ' + row;
      [group, subject, teacher].forEach(value => label(value, at));
      check(/^[1-9]\d*$/.test(count) && Number(count) <= limits.sessions,
        at + ' · weekly count must be a positive integer ≤ ' + limits.sessions);
      check(!lock || lock === 'X', at + ' · use X or leave Lock blank');
      check(raw.length <= 4096 && !/^[=+'@-]/.test(raw), at + ' · invalid slot list');
      const slots = split(raw);
      check(slots.length <= limits.periods && slots.every(s => s.length <= 24),
        at + ' · too many slots or oversized ID');
      const course = { row, group, subject, teacher, count: Number(count),
        slots, locked: lock === 'X' };
      course.keys = resources(course);
      course.keys.forEach(k => {
        demand.set(k, (demand.get(k) || 0) + course.count);
        if (!blocked.has(k)) blocked.set(k, new Set());
      });
      courses.push(course);
      total += course.count;
    });
    check(total > 0 && total <= limits.sessions, 'OT_Lessons · expected 1–800 weekly sessions');
    rows(input.blocks, limits.blocks, ([kind, name, id], row) => {
      const k = key(kind, name);
      check(['TEACHER','CLASS'].includes(kind) && blocked.has(k) &&
        byId.has(id) && byId.get(id).kind === 'LESSON',
        'OT_Blocks ' + row + ' · unknown resource or lesson slot');
      blocked.get(k).add(id);
    });
    return { periods, courses, byId, blocked, open, demand, total };
  }

  // The verifier runs independently of the search and checks every requested occurrence.
  function inspect(model, courses = model.courses) {
    const occupied = new Map(), issues = [];
    function add(type, c, slot = '', resource = '', other = null) {
      issues.push({ type, row: c.row, slot, resource, other });
    }
    for (const c of courses) {
      if (c.slots.length !== c.count) add('count', c, '', c.slots.length + ' / ' + c.count);
      const seen = new Set();
      for (const id of c.slots) {
        const p = model.byId.get(id);
        if (!p) { add('unknown', c, id); continue; }
        if (p.kind === 'BREAK') { add('break', c, id); continue; }
        if (seen.has(id)) { add('repeat', c, id); continue; }
        seen.add(id);
        for (const k of c.keys) {
          if (model.blocked.get(k).has(id)) add('blocked', c, id, k);
          const token = id + '|' + k;
          if (occupied.has(token)) add('overlap', c, id, k, occupied.get(token));
          else occupied.set(token, c.row);
        }
      }
    }
    return issues;
  }

  function solve(model, mode, budget = 6000000) {
    check(mode === 'generate' || mode === 'repair', 'Invalid mode');
    const fixed = model.courses.filter(c => c.locked);
    const invalid = inspect(model, fixed);
    if (invalid.length) return { error: 'locked', detail: 'OT_Lessons ' + invalid[0].row };
    for (const [k, n] of model.demand) {
      const available = model.open.length - model.blocked.get(k).size;
      if (n > available) return { error: 'capacity', detail: k + ' · ' + n + ' > ' + available };
    }
    // A repair tries a smaller problem first. If it gets stuck, only explicit locks stay fixed.
    if (mode === 'repair') {
      const locks = new Set(fixed.map(c => c.row));
      // The auditor reports a collision on the later row, which can itself be locked.
      const affected = new Set(inspect(model).map(issue =>
        issue.other && locks.has(issue.row) ? issue.other : issue.row));
      const pinned = model.courses.map(c => c.locked || affected.has(c.row) ? c : { ...c, locked: true });
      if (pinned.some((c, i) => c !== model.courses[i])) {
        const partial = assign({ ...model, courses: pinned }, mode, Math.floor(budget / 3));
        if (partial.courses) {
          partial.courses = partial.courses.map((c, i) => c === pinned[i] ? model.courses[i] : c);
          return partial;
        }
      }
    }
    return assign(model, mode, budget);
  }

  function assign(model, mode, budget) {
    const fixed = model.courses.filter(c => c.locked);
    const busy = new Map();
    for (const [k, ids] of model.blocked) busy.set(k, new Set(ids));
    for (const c of fixed) c.keys.forEach(k => c.slots.forEach(id => busy.get(k).add(id)));

    const work = model.courses.filter(c => !c.locked).map(c => ({
      c, chosen: [], previous: new Set(c.slots),
      classBusy: busy.get(c.keys[0]), teacherBusy: busy.get(c.keys[1])
    }));
    // Pick the tightest row first. Increasing ranks avoid permutations of identical sessions.
    const rank = new Map(model.open.map((p, i) => [p.id, i]));
    const preference = (w, p) => mode === 'repair' && w.previous.has(p.id) ? 0 : 1;
    const order = (w, p) => preference(w, p) * model.open.length + rank.get(p.id);
    // Linear pass for larger instances. Prefer light days and spread the load across slots.
    function greedy() {
      const load = new Map(model.open.map(p => [p.id, 0]));
      for (const c of fixed) c.slots.forEach(id => load.set(id, load.get(id) + 1));
      const queue = work.slice().sort((a, b) => b.c.count - a.c.count);
      for (const w of queue) {
        const perDay = new Map();
        while (w.chosen.length < w.c.count) {
          let best = null, score = Infinity;
          for (const p of model.open) {
            if (w.classBusy.has(p.id) || w.teacherBusy.has(p.id)) continue;
            const cost = preference(w, p) * 1000000 +
              (perDay.get(p.day) || 0) * 1000 + load.get(p.id);
            if (cost < score) { best = p; score = cost; }
          }
          if (!best) return false;
          w.chosen.push(best);
          w.classBusy.add(best.id);
          w.teacherBusy.add(best.id);
          perDay.set(best.day, (perDay.get(best.day) || 0) + 1);
          load.set(best.id, load.get(best.id) + 1);
        }
      }
      return true;
    }
    let stopped = false;
    function search() {
      let target = null, options, slack = Infinity;
      for (const w of work) {
        const remaining = w.c.count - w.chosen.length;
        if (!remaining) continue;
        const last = w.chosen.length ? order(w, w.chosen[w.chosen.length - 1]) : -1;
        const free = [];
        for (const p of model.open) {
          if (--budget < 0) { stopped = true; return false; }
          if (w.classBusy.has(p.id) || w.teacherBusy.has(p.id) || order(w, p) <= last) continue;
          free.push(p);
          // Once a row cannot beat our candidate, further slots cannot affect the choice.
          if (free.length - remaining >= slack) break;
        }
        if (free.length < remaining) return false;
        if (free.length - remaining < slack) {
          target = w;
          options = free;
          slack = free.length - remaining;
        }
      }
      if (!target) return true;
      const usedDays = new Set(target.chosen.map(p => p.day));
      options.sort((a, b) => preference(target, a) - preference(target, b) ||
        Number(usedDays.has(a.day)) - Number(usedDays.has(b.day)) ||
        rank.get(a.id) - rank.get(b.id));
      for (const p of options) {
        target.chosen.push(p);
        target.classBusy.add(p.id);
        target.teacherBusy.add(p.id);
        if (search()) return true;
        target.classBusy.delete(p.id);
        target.teacherBusy.delete(p.id);
        target.chosen.pop();
        if (stopped) return false;
      }
      return false;
    }
    if (!greedy()) {
      for (const w of work) {
        for (const p of w.chosen) {
          w.classBusy.delete(p.id);
          w.teacherBusy.delete(p.id);
        }
        w.chosen = [];
      }
      const allowance = budget;
      if (!search()) {
        if (!stopped) return { error: 'impossible', detail: '' };
        // A tight timetable can strand the first traversal in an unproductive subtree.
        // Retry once with a different tie-breaker, still honoring the tightest row first.
        stopped = false;
        budget = allowance;
        work.sort((a, b) => b.teacherBusy.size - a.teacherBusy.size ||
          (a.c.subject < b.c.subject ? 1 : a.c.subject > b.c.subject ? -1 : 0));
        if (!search()) return { error: stopped ? 'limit' : 'impossible', detail: '' };
      }
    }
    const assignments = new Map(work.map(w => [w.c.row, w.chosen.map(p => p.id)]));
    const courses = model.courses.map(c => {
      const next = assignments.get(c.row);
      if (!next || (next.length === c.slots.length && next.every(id => c.slots.includes(id)))) return c;
      return { ...c, slots: next.sort((a, b) => rank.get(a) - rank.get(b)) };
    });
    check(!inspect(model, courses).length, 'Internal verification failed');
    return { courses };
  }

  function preview(input, mode) {
    const model = parse(input);
    const issues = inspect(model);
    const result = { mode, total: model.total, issues: issues.slice(0, 100),
      issueCount: issues.length, changes: [], error: '', detail: '' };
    if (mode === 'check' || (mode === 'repair' && !issues.length)) return result;
    const plan = solve(model, mode);
    if (plan.error) return { ...result, ...plan };
    plan.courses.forEach((c, i) => {
      const old = model.courses[i];
      if (c === old) return;
      result.changes.push({ row: c.row, label: [c.group, c.subject, c.teacher].join(' · '),
        before: old.slots.join(', '), after: c.slots.join(', ') });
    });
    return result;
  }

  return { parse, inspect, solve, preview, limits };
})();
