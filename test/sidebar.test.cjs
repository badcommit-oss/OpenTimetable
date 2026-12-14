const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { source, simulate, plain } = require('./runtime.cjs');

function client(language = 'zh-CN') {
  const { ctx, tabs, writes } = simulate();
  ctx.createDemo();
  writes.length = 0;
  const html = source('sidebar.html');
  function node() {
    return {
      children: [], textContent: '', dataset: {},
      appendChild(child) { this.children.push(child); },
      replaceChildren() { this.children = []; },
      get innerText() { return this.textContent + this.children.map(c => c.innerText).join(' '); },
      set innerHTML(_) { throw new Error('HTML injection'); }
    };
  }
  const elements = {};
  const labels = [];
  for (const [tag, id] of html.matchAll(/<[^<>]+? id="(\w+)"[^>]*>/g)) {
    const element = elements[id] = node();
    const key = tag.match(/data-i="(\w+)"/)?.[1];
    if (key) { element.dataset.i = key; labels.push(element); }
  }
  Object.defineProperty(elements.lang, 'selectedIndex', {
    get() { return ['en','es','zh'].indexOf(this.value); }
  });
  const document = {
    documentElement: {}, createElement: node, getElementById: name => elements[name],
    querySelectorAll: selector => selector === '[data-i]' ? labels : Object.values(elements)
  };
  const run = {
    withFailureHandler(fail) {
      return { withSuccessHandler(success) {
        const rpc = {};
        for (const call of ['previewTimetable','applyTimetable','createTimetableView']) {
          rpc[call] = (...args) => {
            let result;
            try { result = plain(ctx[call](...args)); } catch (e) { return fail(e); }
            success(result);
          };
        }
        return rpc;
      } };
    }
  };
  vm.runInNewContext(html.match(/<script>([\s\S]+?)<\/script>/)[1], {
    document, navigator: { language }, google: { script: { run } }
  });
  return { ctx, el: elements, lessons: tabs.get('OT_Lessons'), writes, tabs };
}

test('sidebar directs denied requests to the native menu and clears the old preview', () => {
  const { ctx, el, writes } = client();
  el.repair.onclick();
  assert.equal(el.confirm.hidden, false);
  ctx.previewTimetable = () => { throw new Error('PERMISSION_DENIED'); };
  el.check.onclick();
  assert.match(el.status.textContent, /OpenTimetable 菜单/);
  assert.ok(el.confirm.hidden);
  assert.equal(el.repair.disabled, false);
  assert.equal(writes.length, 0);
});

test('sidebar supports preview, discard, language changes, apply and snapshot via simulated RPC', () => {
  const { el, writes, tabs } = client();
  assert.equal(el.check.textContent, '检查冲突');
  el.repair.onclick();
  assert.equal(el.apply.textContent, '确认应用 (4)');
  el.cancel.onclick();
  assert.ok(el.confirm.hidden);
  assert.equal(writes.length, 0);
  el.repair.onclick();
  el.lang.value = 'es';
  el.lang.onchange();
  assert.equal(el.apply.textContent, 'Aplicar cambios (4)');
  el.apply.onclick();
  assert.equal(writes.length, 1);
  assert.equal(el.status.textContent, 'Filas actualizadas · 4');
  el.check.onclick();
  assert.match(el.report.innerText, /Sin conflictos/);
  el.view.onclick();
  assert.ok(tabs.has('OT_View_1'));
});

test('sidebar uses text for input and recovers after stale preview failure', () => {
  const { el, lessons, writes } = client('fr');
  lessons.values[2][1] = '<b>Art</b>';
  el.generate.onclick();
  assert.equal(el.repair.textContent, 'Repair');
  assert.match(el.report.innerText, /<b>Art<\/b>/);
  lessons.values[2][1] = 'Music';
  el.apply.onclick();
  assert.match(el.status.textContent, /expired/);
  assert.ok(el.confirm.hidden);
  assert.equal(el.repair.disabled, false);
  assert.equal(writes.length, 0);
});
