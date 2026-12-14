# Verification for the 0.1.0 candidate

Checks performed on 13–14 December 2026 used fictional data throughout.

## Google Sheets and Apps Script

One private spreadsheet, one bound Apps Script project and the two permissions in [the manifest](../src/appsscript.json) were used. The engine and adapter ran together in the same script file. The sidebar was a separate HTML file.

| Check | Observed result |
| --- | --- |
| Read and check six lesson rows | 12 sessions. One teacher collision, one class collision, one break, one unavailable slot and one count mismatch. |
| Preview and apply repair | Four proposed rows. Preview preserved the input. Applying cleared all five issues. |
| Generate and apply from the repaired week | 12 sessions, zero issues. The locked row, original slot values, lesson number formats and background colors were preserved. |
| Build a snapshot | Three 11:30–12:00 break rows, 24 occupied cells across both perspectives and a matching subject color in the sampled cell. |
| Repeat using the native spreadsheet menu on the original example | Declining the [repair dialog](repair.jpg) left five issues. Accepting a new preview updated four rows. Check returned zero issues. New view created a [second snapshot](timetable.jpg). |
| Open the sidebar with several Google accounts signed in | The panel opened. Server calls returned `PERMISSION_DENIED`. The precise cause is unconfirmed. |
| Recheck the sidebar in a separate browser signed into the owner account only | The sidebar found five issues across 12 sessions. Discarding the four-row repair preview preserved all five issues. Applying a fresh preview updated four rows and cleared the issues. **Generate** updated four rows. A new check returned 12 sessions and zero issues. |
| Verify the view created from the single-account sidebar | The new sheet contained 24 class and teacher entries and three break rows at 11:30–12:00. The locked Monday and Tuesday Math assignments appeared in both views. |

The large cases ran **in memory in Apps Script**. Six generated weeks with 96, 324, 648, 720, 780 and 768 sessions passed a second conflict check. An overloaded teacher and an empty intersection of available slots produced capacity and infeasibility errors respectively. These checks cover computation only. Large worksheet writes, quota behavior and simultaneous human edits remain unmeasured.

## Reproduce the checks

1. Follow [First run](../README.md#first-run-in-google-sheets) on a fresh blank spreadsheet. Use only a synthetic example. Try **Repair** in the menu and decline. Check again, then repeat and accept. Verify the three shaded break rows and the locked Math row in the snapshot.
2. On the input tabs, save a copy of the week. Try **Generate**. After applying, check the weekly counts and compare formatting to the copy. In the sidebar, preview a change, edit a block, then try applying the earlier preview. Expect an expired preview and no write. Record the browser, number of active accounts and which interface you used.
3. Run `npm test` locally. Node executes both Apps Script files, simulates Sheets and sidebar calls, and compares both search modes to exhaustive enumeration on 200 small seeded instances. The [scale suite](../test/scale.test.cjs) checks 38 generated weeks with 4–32 classes, 8–10 subjects per class and up to 780 sessions, including fixed rows and availability blocks. A separate sparse case reaches 800 sessions. The generated examples have known solutions. Hitting a search limit elsewhere can still be inconclusive.
4. Build the [offline demo](../README.md#try-the-interactive-demo). In a browser, check, repair, apply, build a view, switch language and reset. The original five issues should return. Generate a new plan and apply it. Both paths reached zero conflicts in the browser check. The demo simulates spreadsheet calls.

If a test fails, report only the smallest [synthetic reproduction](../CONTRIBUTING.md).
