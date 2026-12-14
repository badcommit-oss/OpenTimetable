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
  const word = (en, es, zh) => [en, es, zh][get('lang').selectedIndex];
  const labels = {
    courses: ['Lessons', 'Clases', '课程'],
    periods: ['Slots', 'Franjas', '时段'],
    blocks: ['Unavailable', 'Bloqueos', '不可用'],
    view: ['View', 'Vista', '课表']
  };
  const views = {};
  let selected = 'courses';
  let saved = null;
  let revision = 0;
  let number = 0;

  function draw(name) {
    selected = name;
    const table = get('sheet');
    table.replaceChildren();
    get('tag').textContent = word('Interactive demo · Synthetic week', 'Demo interactiva · Semana ficticia', '交互演示 · 虚构示例');
    get('reset').textContent = word('Reset', 'Reiniciar', '重置示例');
    get('guide').textContent = word(
      'Try Repair, review the four rows, then apply. Create a class + teacher view to see both schedules.',
      'Pulsa Reparar, revisa las cuatro filas y aplica los cambios. Crea una vista para comparar las clases y los docentes.',
      '选择「建议修复」，核对四行时段并确认应用，再点「新建班级和教师课表」。');
    get('local').textContent = word('Simulated Sheets interface. Changes stay in this tab and disappear on reload.',
      'Simulación de Google Sheets. Los cambios se pierden al recargar la página.',
      '模拟 Google Sheets 操作。数据仅保留在当前页面，刷新即重置。');
    table.setAttribute('aria-label', word('Sample timetable', 'Horario de ejemplo', '示例工作表'));
    for (const button of doc.querySelectorAll('[data-tab]')) {
      button.setAttribute('aria-pressed', button.dataset.tab === name);
      const key = button.dataset.tab;
      button.textContent = labels[key] ? word(...labels[key]) : word(...labels.view) + ' ' + key.split('_').pop();
    }
    const grid = views[name]?.grid || [OT_TABLES[name][1], ...data[name]];
    const report = Planner.preview(data, 'check');
    const invalid = new Set(report.issues.flatMap(issue => [issue.row, issue.other]));
    get('health').textContent = report.issueCount ? report.issueCount + word(' issues',' incidencias',' 项待修复') :
      '✓ ' + word('No conflicts','Sin conflictos','无冲突');
    get('health').className = report.issueCount ? 'attention' : '';
    get('description').textContent = ({
      courses: word('6 courses · 12 sessions · X locks a row', '6 clases · 12 sesiones · X fija una fila', '6 门课 · 每周 12 课次 · X 表示锁定'),
      periods: word('Shaded breaks are reserved.', 'Los recreos en gris quedan reservados.', '灰色行是课间，排课时自动跳过。'),
      blocks: word('Unavailable slots by teacher or class', 'Franjas no disponibles por docente o clase', '教师和班级的不可用时段')
    })[name] || word('Classes on the left · Teachers on the right', 'Clases a la izquierda · Docentes a la derecha', '左侧为班级，右侧为教师。');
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

  function tab(name) {
    const button = doc.createElement('button');
    button.dataset.tab = name;
    button.onclick = () => draw(name);
    get('tabs').appendChild(button);
  }

  ['courses', 'periods', 'blocks'].forEach(tab);
  get('lang').addEventListener('change', () => draw(selected));
  draw(selected);
  get('reset').onclick = () => {
    Object.assign(data, demoData_());
    for (const button of doc.querySelectorAll('[data-tab^="OT_View_"]')) button.remove();
    for (const name of Object.keys(views)) delete views[name];
    number = 0;
    revision++;
    saved = null;
    get('cancel').click();
    draw('courses');
  };
  const api = {
    previewTimetable(mode) {
      draw('courses');
      saved = Planner.preview(data, mode);
      saved.token = String(revision);
      return saved;
    },
    applyTimetable(mode, token) {
      if (!saved || mode !== saved.mode || token !== String(revision)) throw new Error(word('Preview again','Revisa de nuevo','请重新预览'));
      for (const change of saved.changes) data.courses[change.row - 2][4] = change.after;
      revision++;
      draw('courses');
      return saved.changes.length;
    },
    createTimetableView() {
      const view = matrix_(Planner.parse(data), palette.map(c => [c]));
      const name = 'OT_View_' + (++number);
      views[name] = view;
      tab(name);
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
  <title>OpenTimetable for Google Sheets · Demo</title>
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
    body { margin:auto; max-width:1420px; padding:3vw; background:#eef4f1 }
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
    .guide { margin:16px 3px 4px; line-height:1.6; font-weight:600 }
    #local { font-size:13px; margin:4px 3px }
    aside { overflow:visible }
    @media(max-width:850px){ main { grid-template-columns:minmax(0,1fr) } }
  </style>
</head>`) + `
<body>
  <div class="mast"><strong>OpenTimetable<small id="tag"></small></strong><button id="reset"></button></div>
  <main>
    <div>
      <article>
        <div class="line"><span id="description"></span><span id="health"></span></div>
        <div class="scroll"><table id="sheet" aria-label="示例工作表"></table></div>
        <nav id="tabs"></nav>
      </article>
      <p class="guide" id="guide"></p>
      <p id="local"></p>
    </div>
    <aside>${panel}</aside>
  </main>
  <script>
    ${read('Engine.gs')}
    ${read('Sheets.gs')}
    ${client}
    const locale = location.hash.slice(1);
    if (['en', 'es', 'zh'].includes(locale)) el('lang').value = locale;
    translate();
    const google = (${demo.toString()})();
  </script>
</body></html>\n`;

if (require.main === module) process.stdout.write(page);
module.exports = page;
