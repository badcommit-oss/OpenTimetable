/* Build a self-contained, in-memory demo using the real planner, matrix and sidebar.
   Usage: node tools/demo.cjs > demo.html */
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '../src/', file), 'utf8');
const sidebar = read('sidebar.html');
const head = sidebar.slice(0, sidebar.indexOf('<body>'));
const panel = sidebar.slice(sidebar.indexOf('<body>') + 6, sidebar.indexOf('<script>'));
const client = sidebar.slice(sidebar.indexOf('<script>') + 8, sidebar.indexOf('</script>'));

function demo() {
  const data = demoData_();
  const palette = ['#d3eee3', '#d3eee3', '#fce3cc', '#dee6ff', '#dee6ff', '#fce3cc'];
  const doc = document;
  const get = id => doc.getElementById(id);
  const views = {};
  let selected = 'courses';
  let saved = null;
  let revision = 0;
  let number = 0;

  function draw(name) {
    selected = name;
    const table = get('sheet');
    table.replaceChildren();
    for (const button of doc.querySelectorAll('[data-tab]')) {
      button.setAttribute('aria-pressed', button.dataset.tab === name);
    }
    const grid = views[name]?.grid || [OT_TABLES[name][1], ...data[name]];
    const report = Planner.preview(data, 'check');
    const invalid = new Set(report.issues.flatMap(issue => [issue.row, issue.other]));
    get('health').textContent = report.issueCount ? report.issueCount + ' 项待修复' : '✓ 无冲突';
    get('health').className = report.issueCount ? 'attention' : '';
    get('description').textContent = ({
      courses: '课程清单 · 6 门课，每周 12 课次。X 表示该行已锁定。',
      periods: '可用时段 · 灰色行是课间，排课时自动跳过。',
      blocks: '不可用时段 · 教师和班级可以分别设置。'
    })[name] || '已保存的课表快照 · 左侧为班级，右侧为教师。';
    grid.forEach((row, i) => {
      const tr = table.insertRow();
      const index = tr.insertCell();
      index.textContent = i + 1;
      row.forEach((value, j) => {
        const td = tr.insertCell();
        td.textContent = value || (name === 'courses' && j === 4 ? '—' : '');
        if (!i) return;
        if (name === 'courses' && j === 1) td.style.background = palette[i - 1];
        if (name === 'courses' && j === 4 && invalid.has(i + 1)) td.className = 'attention';
        if (name === 'periods' && row[4] === 'BREAK') td.style.background = '#e4ebee';
        if (views[name]) td.style.background = views[name].colors[i - 1][j];
      });
    });
  }

  function tab(name, caption) {
    const button = doc.createElement('button');
    button.dataset.tab = name;
    button.textContent = caption;
    button.onclick = () => draw(name);
    get('tabs').appendChild(button);
  }

  tab('courses', '课程');
  tab('periods', '时段');
  tab('blocks', '不可用');
  draw(selected);
  get('reset').onclick = () => location.reload();
  const api = {
    previewTimetable(mode) {
      draw('courses');
      saved = Planner.preview(data, mode);
      saved.token = String(revision);
      return saved;
    },
    applyTimetable(mode, token) {
      if (!saved || mode !== saved.mode || token !== String(revision)) throw new Error('请重新预览');
      for (const change of saved.changes) data.courses[change.row - 2][4] = change.after;
      revision++;
      draw('courses');
      return saved.changes.length;
    },
    createTimetableView() {
      const view = matrix_(Planner.parse(data), palette.map(c => [c]));
      const name = 'OT_View_' + (++number);
      views[name] = view;
      tab(name, '课表 ' + number);
      draw(name);
      return name;
    }
  };
  return { script: { run: { withFailureHandler(fail) {
    return { withSuccessHandler(success) {
      return Object.fromEntries(Object.entries(api).map(([name, fn]) => [name, (...args) => {
        try { success(fn(...args)); } catch (e) { fail(e); }
      }]));
    } };
  } } } };
}

const page = head.replace('</head>', `
  <title>OpenTimetable · 离线演示</title>
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
    body { margin:auto; max-width:1420px; padding:4vw; background:#eef4f1 }
    .mast { display:flex; gap:16px; justify-content:space-between; align-items:center; margin-bottom:22px }
    .mast strong { font-size:clamp(22px,3vw,34px); letter-spacing:-1.3px }
    .mast small { display:block; font-size:13px; font-weight:500; color:#486860; letter-spacing:0 }
    .mast button, nav button { width:auto; white-space:nowrap; padding:8px 14px }
    main { display:grid; grid-template-columns:minmax(0,1fr) 302px; gap:18px; align-items:start }
    article,aside { border-radius:14px; border:1px solid #d6e5e2; overflow:hidden; background:white }
    aside { padding:16px; background:#f6f9f8 }
    article .line { padding:18px; flex-wrap:wrap }
    #health { padding:4px 10px; background:#dbf4e7; color:#166046; border-radius:8px; font-weight:600 }
    .scroll { overflow:auto }
    table { white-space:nowrap; width:100%; border-collapse:collapse; text-align:left; font-variant-numeric:tabular-nums }
    td { padding:12px 9px; border:1px solid #e1ebe7 }
    td:first-child { width:32px; color:#6b827a; text-align:center; background:#f6f9f8 }
    tr:first-child td { color:white; background:#163d43; font-weight:600 }
    nav { padding:14px; display:flex; flex-wrap:wrap; gap:6px }
    nav button[aria-pressed=true] { background:#086355; border-color:#086355; color:white }
    .attention, #health.attention { background:#fff3e3; color:#873c10 }
    .guide { margin:16px 3px; line-height:1.9 }
    @media(max-width:850px){ main { grid-template-columns:minmax(0,1fr) } }
  </style>
</head>`) + `
<body>
  <div class="mast"><strong>OpenTimetable<small>离线演示 · 虚构数据 · 刷新即重置</small></strong><button id="reset">重置示例</button></div>
  <main>
    <div>
      <article>
        <div class="line"><span id="description"></span><span id="health"></span></div>
        <div class="scroll"><table id="sheet" aria-label="示例工作表"></table></div>
        <nav id="tabs"></nav>
      </article>
      <p class="guide">试一试　选择「建议修复」，核对时段后确认应用，再点「新建班级和教师课表」。<br>
      这里模拟 Google Sheets 的读写。只能操作示例，数据保留在当前页面内。</p>
    </div>
    <aside>${panel}</aside>
  </main>
  <script>
    ${read('Engine.gs')}
    ${read('Sheets.gs')}
    const google = (${demo.toString()})();
    ${client}
    el('lang').value = 'zh';
    translate();
  </script>
</body></html>\n`;

if (require.main === module) process.stdout.write(page);
module.exports = page;
