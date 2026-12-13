# OpenTimetable

Plan weekly classes in Google Sheets. Check teacher and class conflicts, preview a repair or generate a new schedule, then save an aligned class and teacher view. The sidebar supports English, Spanish and Chinese.

[中文安装与使用](docs/zh-CN.md) · [Guía en español](docs/es.md) · [Source and release status](PROVENANCE.md)

**Private development version.** This is an independent implementation using synthetic examples. Historical school scripts and workbooks are excluded. Public licensing is pending review.

## First run in Google Sheets

1. Open a **new blank spreadsheet** on desktop. Choose **Extensions → Apps Script** to create a [bound script](https://developers.google.com/apps-script/guides/bound). Use a new project so existing scripts and triggers stay untouched.
2. Copy the contents of [Engine.gs](src/Engine.gs) and [Sheets.gs](src/Sheets.gs) into two script files named `Engine` and `Sheets`. You can rename the empty default file. Add an **HTML** file named `sidebar` and replace its contents with [sidebar.html](src/sidebar.html). Keep the lowercase name.
3. In Project Settings, enable showing [appsscript.json](https://developers.google.com/apps-script/concepts/manifests) in the editor. Replace that manifest with [the supplied file](src/appsscript.json). Save and reload the spreadsheet. No web deployment, API key, installable trigger, or package installation is needed.
4. Choose **OpenTimetable → Create demo**. Review the requested access to the current spreadsheet and its [sidebar UI](https://developers.google.com/apps-script/reference/base/ui#showsidebaruserinterface). If any of the three input tabs already exists, setup stops. Use **Planner** to reopen an existing setup.
5. Click **Check conflicts**. The synthetic week has **12 sessions and 5 issues**. Preview **Repair**, review the four changed rows and select **Apply changes**. Check again for zero conflicts. **Create class + teacher view** creates a new static tab. Look for three 11:30–12:00 breaks and two perspectives on each session.

## Configure a week

Keep the tab names and header row exactly as shown. Replace the example rows with your own **anonymous IDs**. Identifiers are case-sensitive after trimming. Empty rows are ignored. Use plain text in the managed range. Keep unrelated information in a separate tab.

| Tab | Columns in order | Example row |
| --- | --- | --- |
| `OT_Slots` | ID, Day, Start, End, Kind | M1 · Mon · 09:30 · 10:30 · LESSON |
| `OT_Lessons` | Class, Subject, Teacher, Weekly, Slots, Lock | A · Math · T01 · 2 · M1, T1 · X |
| `OT_Blocks` | Kind, Name, Slot | TEACHER · T03 · T3 |

- **Slots** form one shared weekly grid. Give each a unique ID starting with an ASCII letter, then letters, numbers, underscores or hyphens (24 characters max). Use 24-hour HH:MM and `LESSON` or `BREAK`. Include each day's breaks. Times can touch but cannot overlap on the same day. Days appear in first-seen order and periods in time order. Sheets time values are read in the spreadsheet time zone.
- **Lessons** define classes and teachers directly. Each row represents one class, subject and teacher. Weekly counts sessions of one period each, independent of period duration. Leave Slots blank to generate, or use comma-separated IDs. An uppercase `X` locks the entire row and requires a complete valid assignment. Split a row to lock just one occurrence and reduce the remaining weekly count accordingly. Plain labels may have 1–60 characters and cannot start with `=`, `+`, `-`, `@` or an apostrophe.
- **Blocks** exclude a named `CLASS` or `TEACHER` from one lesson slot per row. Keep the header even if there are no blocks.
- **Repair** first tries to leave unaffected rows in place and prioritizes existing assignments. If necessary it may move other unlocked lessons. **Generate** ignores current unlocked placements. Neither preview writes data. Review the full batch or discard it. To constrain a suggestion, edit the inputs or locks and preview again.

## What changes

Apply recomputes the plan under a [document lock](https://developers.google.com/apps-script/reference/lock/lock) and checks a digest of the input tables, mode and proposed values. A stale preview, failed search or invalid fixed row gets no write. The lock coordinates script runs. Avoid simultaneous manual editing during apply. Save a copy before experimenting.

The only schedule write is one [setValues](https://developers.google.com/apps-script/reference/spreadsheet/range#setvaluesvalues) call over the used part of **OT_Lessons!E2:E**. Unchanged slot lists are included in this write. Reserve the entire column for editable plain text. Formulas and merges there are rejected. Keep rich text, array outputs, notes to yourself and custom logic outside this column. Row order and cell formatting stay in place. The slot and block tables are read-only during planning.

Each view uses the saved schedule and gets a new name such as `OT_View_1`. Column B subject fills are carried into both class and teacher columns. Breaks get their own shaded rows. Custom workbook layouts, borders and conditional rules are not cloned into the new view. Editing a snapshot does not edit the source.

## Search and limits

A deterministic greedy pass spreads sessions across days and favors lightly loaded slots. If it gets stuck, bounded backtracking tries the most constrained remaining row first. An independent check validates counts, class and teacher occupancy, availability and breaks before proposing any changes. There is no guarantee of optimal spacing or fewest moves.

- Limits per input tab, excluding headers, are 140 periods, 400 course rows and 3,000 block rows, including gaps. Maximum total demand is 800 sessions. The report displays the first 100 issues.
- **Too few slots** indicates excess demand for one resource. **No solution** indicates an exhausted search. **Search limit** is inconclusive. Add periods, reduce constraints or fix some valid rows to simplify the problem. No partial plan is saved.
- One class and one teacher per lesson. Rooms, co-teaching, student enrollment and multi-period events are outside this model. There is no automatic import from legacy layouts.

## Run locally

Node.js 20+ and no dependencies. Run from the repository root.

```sh
npm test
node tools/demo.cjs > demo.html
```

Open the generated file in a browser. The Chinese demo shell uses the production sidebar, engine and view builder with in-memory sample data. Reload to reset. No Google connection or persistent storage is used.

Tests execute the actual Apps Script sources in Node, compare small instances with exhaustive enumeration and exercise the sidebar and spreadsheet adapter against simulated services. They cannot verify Google authorization, UI integration or service quotas. Use the first-run steps for a live check, then change a block after preview and confirm that applying the old plan is rejected.
