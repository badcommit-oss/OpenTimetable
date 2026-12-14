# OpenTimetable for Google Sheets

Plan a school week in Google Sheets. Find teacher and class conflicts, review suggested slot changes before applying them, and see class and teacher schedules side by side. The planner respects breaks, locked lessons, availability and weekly lesson counts.

- **Try the fictional week.** [Open the interactive demo](https://badcommit-oss.github.io/OpenTimetable/#en) to check five issues, apply a repair and build a timetable in your browser.
- **Install in Google Sheets.** [Set up a blank sheet](#first-run-in-google-sheets) with the four included Apps Script files. No API key or web deployment is needed.

[Guía en español](docs/es.md) · [简体中文指南](docs/zh-CN.md) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)

![Fictional timetable in Google Sheets with class and teacher columns, subject colors and shaded breaks.](docs/timetable.jpg)

In the example, two classes need the same teacher on Monday morning. Repair moves one class while keeping the locked lesson in place. [See the four proposed changes in Google Sheets](docs/repair.jpg).

## First run in Google Sheets

1. Sign in to one Google account in a desktop browser. Open a **new blank spreadsheet**. Choose **Extensions → Apps Script** to create a [bound script](https://developers.google.com/apps-script/guides/bound). Use a new project so existing scripts and triggers stay untouched.
2. Copy the contents of [Engine.gs](src/Engine.gs) and [Sheets.gs](src/Sheets.gs) into two script files named `Engine` and `Sheets`. You can rename the empty default file. Add an **HTML** file named `sidebar` and replace its contents with [sidebar.html](src/sidebar.html). Keep the lowercase name.
3. In Project Settings, enable showing [appsscript.json](https://developers.google.com/apps-script/concepts/manifests) in the editor. Replace that manifest with [the supplied file](src/appsscript.json). Save and reload the spreadsheet. No web deployment, API key, installable trigger, or package installation is needed.
4. From the spreadsheet, choose **OpenTimetable → Create demo**. Review the requested access to the current spreadsheet and its [editor UI](https://developers.google.com/apps-script/reference/base/ui#showsidebaruserinterface). Only authorize your own reviewed script. Stop if the project or permissions differ. If any of the three input tabs already exists, setup stops. Use **Planner** to reopen an existing setup.
5. Click **Check conflicts**. The synthetic week has **12 sessions and 5 issues**. Preview **Repair**, review the four changed rows and select **Apply changes**. Check again for zero conflicts. **Create class + teacher view** creates a new static tab. Look for three 11:30–12:00 breaks and two perspectives on each session.

**If the sidebar reports access denied**, use **OpenTimetable → Check**, **Repair**, **Generate** or **New view** directly in Sheets. In a repair or generation dialog, review up to six rows per page. Only **Yes** on the last page applies the batch. Cancel or close any page to leave the schedule unchanged. Google [does not support multiple simultaneous sign-ins for Apps Script](https://developers.google.com/apps-script/guides/support/troubleshooting). Try a browser profile signed into just the spreadsheet owner account. If the menu is missing, save all four files, check that the project belongs to this spreadsheet and reload the sheet.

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

A deterministic greedy pass spreads sessions across days and favors lightly loaded slots. If it gets stuck, bounded backtracking tries the most constrained remaining row first. If that search hits its budget, a second ordering breaks ties differently. A separate check validates counts, class and teacher occupancy, availability and breaks before proposing any changes. There is no guarantee of optimal spacing or fewest moves.

- Limits per input tab, excluding headers, are 140 periods, 400 course rows and 3,000 block rows, including gaps. Maximum total demand is 800 sessions. The report displays the first 100 issues.
- **Too few slots** indicates excess demand for one resource. **No solution** indicates an exhausted search. **Search limit** is inconclusive. Add periods, reduce constraints or fix some valid rows to simplify the problem. No partial plan is saved.
- One class and one teacher per lesson. Rooms, co-teaching, student enrollment and multi-period events are outside this model. There is no automatic import from legacy layouts.

## Try the interactive demo

Open the [live demo](https://badcommit-oss.github.io/OpenTimetable/) in your browser. To build the offline page locally, use Node.js 20 or newer and run this command from the repository root.

```sh
node tools/demo.cjs > demo.html
```

Open `demo.html` in a browser and choose EN, ES or 中文. Select **Check conflicts → Repair → Apply changes (4) → Create class + teacher view**. Use **Reset** to try **Generate** from the original week. The demo uses the same planner as the spreadsheet, with a fixed fictional example. Changes stay in your browser tab until you reload or reset.

## Testing and contributing

Run `npm test` from the repository root. See the [verification record](docs/verification.md) for the automated cases, real Google Sheets checks and remaining limitations. The [source history](PROVENANCE.md) explains how the independent implementation relates to the earlier prototype. Follow the [contribution guide](CONTRIBUTING.md) or [security policy](SECURITY.md) when reporting a problem. Use fictional examples in reports.
