# Contributing

A small fictional timetable that exposes a bug is a useful contribution. Describe the constraint you need, the expected result and the result you saw. For an installation problem, include the step, interface, language and number of signed-in accounts. Leave out names, school data, workbook links, account identifiers and credentials. Use the [security policy](SECURITY.md) for sensitive findings.

## Change and check

1. Work on one problem in a branch. Add a failing case under `test/` for a bug. The engine is in `src/Engine.gs`, Google services in `src/Sheets.gs` and the sidebar in `src/sidebar.html`.
2. Run `npm test` on Node.js 20 or newer. There are no packages to install. Run `node tools/demo.cjs > demo.html` to check the offline UI. Keep generated files out of commits.
3. For Sheets changes, try the [live checks](docs/verification.md) on a new blank file. Label simulation and Google results separately. If a live check was unavailable, say so. Update the three guides when setup or labels change.
4. Explain the problem, change, test results and any permission changes in the pull request. Preserve locked rows, breaks, weekly counts and review before writing. Contribute only material you can license under [MIT](LICENSE).
