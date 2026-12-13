# Source and release status

Historical conversations from May 2025 contain timetable code fragments, including user-pasted scripts and assistant proposals. They establish that design work occurred. They do not establish which version was deployed, rights to redistribute it, or adoption.

This repository contains **new code only**. The implementation uses generic requirements, a new tab schema, a deterministic scheduling engine, synthetic fixtures, a sidebar and tests. No historical code, names, original data, chat exports, personal links, workbook identifiers, screenshots or credentials are part of this source tree. No historical commit dates are claimed.

Keep historical material separate from this repository, including branches, issues, attachments and test fixtures. The runtime has no outbound requests or telemetry. Its manifest requests access to the current spreadsheet and its editor UI.

## Before a public release

- Confirm ownership of the new code and review contributions and dependencies. Keep historical artifacts excluded unless separately cleared.
- Inspect the entire Git history, generated examples and documentation for personal data and secrets.
- Validate the bound script in a fresh Google Sheet with synthetic data. Record the test environment and any limitations.
- Choose and add a license with the owner's approval before making the repository public. No open-source license has been granted here.
