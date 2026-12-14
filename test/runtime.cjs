const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const source = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
const code = ['Engine.gs', 'Sheets.gs'].map(source).join('\n');
const plain = object => JSON.parse(JSON.stringify(object));

// Execute the exact Apps Script sources without transpilation or a Google account.
function runtime(globals = {}) {
  const ctx = vm.createContext(globals);
  vm.runInContext(code + '\nthis.planner = Planner;', ctx);
  return ctx;
}

function simulate() {
  const tabs = new Map(), writes = [], ui = { menus: [], sidebars: [] };
  let locked = false;
  const book = {
    getSpreadsheetTimeZone: () => 'Etc/UTC',
    getSheetByName: name => tabs.get(name) || null,
    setActiveSheet(sheet) { this.active = sheet; },
    insertSheet(name) {
      if (tabs.has(name)) throw new Error('Duplicate tab');
      const sheet = {
        values: [], fills: [], formulas: [], editable: true, merged: false, width: 26,
        getSheetId: () => id,
        getLastRow() { return this.values.length; },
        getMaxColumns() { return this.width; },
        insertColumnsAfter(_, n) { this.width += n; },
        setFrozenRows() {}, setRowHeight() {}, setColumnWidths() {}, setFrozenColumns() {}, setColumnWidth() {},
        getRange(row, column, h, w) {
          if (!(row >= 1 && column >= 1 && h >= 1 && w >= 1 && column + w - 1 <= this.width))
            throw new RangeError('Outside grid');
          const matrix = fn => Array.from({ length: h }, (_, i) =>
            Array.from({ length: w }, (_, j) => fn(i + row - 1, j + column - 1)));
          const put = (dst, values) => {
            if (values.length !== h || values.some(a => a.length !== w)) throw new Error('Wrong dimensions');
            matrix((i, j) => (dst[i] ||= [])[j] = values[i - row + 1][j - column + 1]);
          };
          return {
            getValues: () => matrix((i, j) => sheet.values[i]?.[j] ?? ''),
            getBackgrounds: () => matrix((i, j) => sheet.fills[i]?.[j] ?? '#ffffff'),
            getFormulas: () => matrix((i, j) => sheet.formulas[i]?.[j] ?? ''),
            setValues(values) {
              if (!locked) throw new Error('Unguarded write');
              writes.push({ name, row, column, h, w });
              put(sheet.values, values);
              return this;
            },
            setBackgrounds(values) { put(sheet.fills, values); return this; },
            setBackground(color) { put(sheet.fills, matrix(() => color)); return this; },
            setFontColor() { return this; }, setFontWeight() { return this; },
            setNumberFormat() { return this; }, setWrap() { return this; },
            isPartOfMerge: () => sheet.merged,
            canEdit: () => sheet.editable
          };
        }
      };
      const id = tabs.size + 1;
      tabs.set(name, sheet);
      return sheet;
    }
  };
  const ctx = runtime({
    Date,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => book,
      flush() { if (!locked) throw new Error('Flush outside lock'); },
      getUi: () => ({
        ButtonSet: { YES_NO: "YES_NO", OK: "OK", OK_CANCEL: "OK_CANCEL" },
        Button: { OK: "OK", YES: "YES" },
        alert: (...args) => ui.answer(...args),
        createMenu: () => ({
          addSeparator() { return this; },
          addItem(_, fn) { ui.menus.push(fn); return this; }, addToUi() {}
        }),
        showSidebar: html => ui.sidebars.push(html)
      })
    },
    HtmlService: {
      createHtmlOutputFromFile: file => ({ setTitle: title => ({ html: source(file + '.html'), title }) })
    },
    LockService: { getDocumentLock: () => ({
      tryLock: () => locked ? false : (locked = true),
      releaseLock: () => { locked = false; }
    }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (method, str, enc) => crypto.createHash(method).update(str, enc).digest(),
      base64EncodeWebSafe: b => b.toString('base64url'),
      formatDate: d => d.toISOString().slice(11, 16)
    }
  });
  return { ctx, book, tabs, writes, ui, isLocked: () => locked };
}

module.exports = { runtime, simulate, plain, source };
