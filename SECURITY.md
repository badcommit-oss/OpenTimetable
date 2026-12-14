# Security and privacy

Please report issues involving data disclosure, unexpected writes, formula execution or permission changes privately. Use **Security → Report a vulnerability** on GitHub if available. Otherwise, open a neutral issue asking the maintainer to enable private reporting and wait for a private channel. Omit vulnerability details from that request.

Include the affected revision, expected behavior, observed impact and a minimal fictional example in the private report. Never send live workbooks, roster data, account screenshots, keys or tokens. Revoke exposed credentials at their issuer.

The [manifest](src/appsscript.json) requests access only to the current spreadsheet and the editor interface. Editors with access to the bound script can change its code. Use a fresh sheet, restrict sharing and review the script before authorizing it. The planner writes the used portion of the lesson slot column on confirmation. Keep a copy and avoid concurrent edits.

The current development branch is the target for fixes during pre-release testing.
