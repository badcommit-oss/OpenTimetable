/** @OnlyCurrentDoc */

const OT_TABLES = {
  periods: ['OT_Slots', ['ID', 'Day', 'Start', 'End', 'Kind']],
  courses: ['OT_Lessons', ['Class', 'Subject', 'Teacher', 'Weekly', 'Slots', 'Lock']],
  blocks: ['OT_Blocks', ['Kind', 'Name', 'Slot']]
};

function onOpen() {
  SpreadsheetApp.getUi().createMenu('OpenTimetable')
    .addItem('Planner · Planificador · 排课', 'openPlanner')
    .addItem('Create demo · Crear ejemplo · 创建示例', 'createDemoAndOpen')
    .addSeparator()
    .addItem('Check · Revisar · 检查', 'menuCheck')
    .addItem('Repair · Reparar · 修复', 'menuRepair')
    .addItem('Generate · Generar · 重排', 'menuGenerate')
    .addItem('New view · Crear vista · 新建课表', 'createTimetableView')
    .addToUi();
}

// Keep UI calls inside menu actions. A bound script can also run without an open UI.
function createDemoAndOpen() {
  createDemo();
  openPlanner();
}

// Native dialogs also work when the Sheets sidebar cannot reach google.script.run.
function menuCheck() { nativePlan_('check'); }
function menuRepair() { nativePlan_('repair'); }
function menuGenerate() { nativePlan_('generate'); }

function nativePlan_(mode) {
  const ui = SpreadsheetApp.getUi();
  const plan = previewTimetable(mode);
  const heading = 'OpenTimetable · ' + mode + ' · ' + plan.total;
  const summary = 'Issues / Incidencias / 问题 · ' + plan.issueCount;
  if (!plan.changes.length) {
    const report = plan.issues.map(i => [
      '#' + i.row, i.other && '↔ #' + i.other, i.type, i.slot, i.resource
    ].filter(Boolean).join(' '));
    if (plan.issueCount > plan.issues.length) report.push('…');
    ui.alert(heading, [summary, plan.error, plan.detail, ...report].filter(Boolean).join('\n'), ui.ButtonSet.OK);
    return;
  }
  // Dialogs suspend server execution. Hold no locks and revalidate the preview on apply.
  const rows = plan.changes.map(c => '#' + c.row + ' ' + c.label + '\n' +
    (c.before || '—') + ' → ' + c.after);
  for (let i = 0; i < rows.length; i += 6) {
    const final = i + 6 >= rows.length;
    const prompt = final ? 'Apply all? / ¿Aplicar todo? / 确认全部应用？' : 'Next / Siguiente / 下一页';
    const title = heading + ' · ' + (i + 1) + '–' + Math.min(i + 6, rows.length) + '/' + rows.length;
    const body = [summary, ...rows.slice(i, i + 6), prompt].join('\n\n');
    const answer = ui.alert(title, body, final ? ui.ButtonSet.YES_NO : ui.ButtonSet.OK_CANCEL);
    if (answer !== (final ? ui.Button.YES : ui.Button.OK)) return;
  }
  const count = applyTimetable(mode, plan.token);
  ui.alert('Updated / Actualizadas / 已更新 · ' + count);
}

function openPlanner() {
  SpreadsheetApp.getUi().showSidebar(
    HtmlService.createHtmlOutputFromFile('sidebar').setTitle('OpenTimetable'));
}

function locked_(task) {
  const lock = LockService.getDocumentLock();
  if (!lock || !lock.tryLock(5000)) throw new Error('Busy · retry in a few seconds');
  try {
    const result = task(SpreadsheetApp.getActiveSpreadsheet());
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

function demoData_() {
  const periods = [];
  for (const [prefix, day] of [['M','Mon'], ['T','Tue'], ['W','Wed']]) {
    periods.push([prefix + '1', day, '09:30', '10:30', 'LESSON'],
      [prefix + '2', day, '10:30', '11:30', 'LESSON'],
      [prefix + 'B', day, '11:30', '12:00', 'BREAK'],
      [prefix + '3', day, '12:00', '13:00', 'LESSON']);
  }
  return {
    periods,
    courses: [
      ['A','Math','T01','2','M1, T1','X'],
      ['B','Math','T01','2','M1, W2',''],
      ['A','Art','T02','2','M1, TB',''],
      ['B','Science','T03','2','T3, W1',''],
      ['A','Science','T03','2','',''],
      ['B','Art','T02','2','M2, T2','']
    ],
    blocks: [['TEACHER','T03','T3'], ['CLASS','B','W3']]
  };
}

function header_(sheet, width) {
  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 34);
  sheet.getRange(1, 1, 1, width).setBackground('#163d43')
    .setFontColor('#ffffff').setFontWeight('bold');
}

function createDemo() {
  locked_(ss => {
    const data = demoData_();
    for (const [name] of Object.values(OT_TABLES)) {
      if (ss.getSheetByName(name)) throw new Error(name + ' already exists · no changes');
    }
    for (const [type, [name, heads]] of Object.entries(OT_TABLES)) {
      const sheet = ss.insertSheet(name);
      const grid = [heads, ...data[type]];
      sheet.getRange(1, 1, 500, heads.length).setNumberFormat('@');
      sheet.getRange(1, 1, grid.length, heads.length).setValues(grid);
      header_(sheet, heads.length);
      sheet.setColumnWidths(1, heads.length, 110);
      if (type === 'periods') {
        data.periods.forEach((p, i) => {
          if (p[4] === 'BREAK') sheet.getRange(i + 2, 1, 1, heads.length).setBackground('#e4ebee');
        });
      }
      if (type === 'courses') {
        sheet.setColumnWidth(5, 245);
        const colors = ['#d3eee3', '#d3eee3', '#fce3cc', '#dee6ff', '#dee6ff', '#fce3cc'];
        sheet.getRange(2, 1, colors.length, heads.length)
          .setBackgrounds(colors.map(color => heads.map(() => color)));
      }
    }
    ss.setActiveSheet(ss.getSheetByName('OT_Lessons'));
  });
}

// Dates must not cross the client boundary. Convert Sheets times in the workbook time zone.
function readInput_(ss) {
  const input = { sheetIds: [] };
  for (const [type, [name, headers]] of Object.entries(OT_TABLES)) {
    const sheet = ss.getSheetByName(name);
    if (!sheet) throw new Error('Missing ' + name + ' · see README');
    input.sheetIds.push(sheet.getSheetId());
    const height = Math.max(1, sheet.getLastRow());
    if (height > Planner.limits[type] + 1) throw new Error(name + ' · row limit ' + Planner.limits[type]);
    const range = sheet.getRange(1, 1, height, headers.length);
    const [head, ...rows] = range.getValues();
    if (headers.some((value, i) => value !== head[i])) {
      throw new Error(name + ' · expected ' + headers.join(' | '));
    }
    if (type === 'courses' && height > 1) {
      const output = sheet.getRange(2, 5, height - 1, 1);
      if (output.isPartOfMerge() || output.getFormulas().some(r => r[0])) {
        throw new Error('OT_Lessons E · remove formulas and merged cells before planning');
      }
    }
    input[type] = rows.map(row => row.map((v, col) => {
      if (v instanceof Date && type === 'periods' && (col === 2 || col === 3)) {
        return Utilities.formatDate(v, ss.getSpreadsheetTimeZone(), 'HH:mm');
      }
      return String(v);
    }));
  }
  return input;
}

function signature_(input, mode, changes) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    JSON.stringify([input, mode, changes]), Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(bytes);
}

function previewTimetable(mode) {
  const input = readInput_(SpreadsheetApp.getActiveSpreadsheet());
  const plan = Planner.preview(input, mode);
  if (plan.changes.length) plan.token = signature_(input, mode, plan.changes);
  return plan;
}

function applyTimetable(mode, token) {
  return locked_(ss => {
    const input = readInput_(ss);
    const plan = Planner.preview(input, mode);
    if (!plan.changes.length || signature_(input, mode, plan.changes) !== token) {
      throw new Error('Preview expired · preview again / Revisa de nuevo / 请重新预览');
    }
    // Never trust a list of cells or proposed values from the browser.
    const values = input.courses.map(row => [row[4]]);
    plan.changes.forEach(change => { values[change.row - 2] = [change.after]; });
    const output = ss.getSheetByName('OT_Lessons').getRange(2, 5, values.length, 1);
    if (!output.canEdit() || values.some(([v]) => /^\s*=/.test(v))) {
      throw new Error('OT_Lessons E · expected editable plain text');
    }
    output.setValues(values);
    return plan.changes.length;
  });
}

// A class and a teacher column show the same lesson.
function matrix_(model, fills) {
  if (Planner.inspect(model).length) throw new Error('Resolve conflicts first / Resuelve los conflictos / 请先解决冲突');
  const groups = [...new Set(model.courses.map(c => c.group))];
  const teachers = [...new Set(model.courses.map(c => c.teacher))];
  const header = ['Day', 'Time', 'ID',
    ...groups.map(g => 'Class · ' + g), ...teachers.map(t => 'Teacher · ' + t)];
  const grid = [header], colors = [];
  const positions = new Map();
  model.periods.forEach(p => {
    positions.set(p.id, grid.length);
    const rest = p.kind === 'BREAK';
    grid.push([p.day, p.start + '–' + p.end, p.id, ...Array(header.length - 3).fill(rest ? 'BREAK' : '')]);
    colors.push(Array(header.length).fill(rest ? '#e4ebee' : '#ffffff'));
  });
  model.courses.forEach(c => {
    const col = groups.indexOf(c.group) + 3;
    const teacherCol = teachers.indexOf(c.teacher) + groups.length + 3;
    c.slots.forEach(id => {
      const row = positions.get(id);
      grid[row][col] = c.subject + ' · ' + c.teacher;
      grid[row][teacherCol] = c.subject + ' · ' + c.group;
      colors[row - 1][col] = colors[row - 1][teacherCol] = fills[c.row - 2][0];
    });
  });
  return { grid, colors };
}

// Each export is a new, static matrix.
function createTimetableView() {
  return locked_(ss => {
    const model = Planner.parse(readInput_(ss));
    const fills = ss.getSheetByName('OT_Lessons').getRange(2, 2,
      model.courses[model.courses.length - 1].row - 1, 1).getBackgrounds();
    const { grid, colors } = matrix_(model, fills);
    let n = 1;
    while (ss.getSheetByName('OT_View_' + n)) n++;
    const name = 'OT_View_' + n;
    const sheet = ss.insertSheet(name);
    const width = grid[0].length;
    const columns = sheet.getMaxColumns();
    if (width > columns) sheet.insertColumnsAfter(columns, width - columns);
    sheet.getRange(1, 1, grid.length, width).setNumberFormat('@').setValues(grid).setWrap(true);
    sheet.getRange(2, 1, colors.length, width).setBackgrounds(colors);
    header_(sheet, width);
    sheet.setFrozenColumns(3);
    sheet.setColumnWidths(4, width - 3, 160);
    sheet.setColumnWidth(2, 125);
    return name;
  });
}
