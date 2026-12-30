# Desktop validation · 30 December 2026

Windows x64 with Node.js 24.16.0. These numbers are single-run observations from the development environment. Public inventories and network timing change over time. No employer received an application during these tests.

## Public feed run

The final live run used a fresh temporary store, an empty profile and all 179 configured public feeds. It finished in **200.46 seconds**. The probe discarded its temporary database. It did not use browser logins, personal data or form submission.

| Network | Complete | Partial | Failed |
| --- | ---: | ---: | ---: |
| Ashby | 85 | 0 | 0 |
| Greenhouse | 64 | 0 | 0 |
| Lever | 29 | 1 | 0 |
| Total | 178 | 1 | 0 |

| Stage | Records |
| --- | ---: |
| Unique normalized listings across all roles and locations | 15,928 |
| Internship classification including research internships | 686 |
| Also matched technical title rules | 353 |
| Also had India location or remote signals | 33 |

The last number is a lead count. Remote roles can be restricted to other countries. No eligibility, employer authenticity, no-fee guarantee or pay verification follows from a feed response. The partial board returned some records. Its full inventory was not established. The test did not measure employer response rates.

An earlier 177-board run returned 12,927 unique records in 142.57 seconds with three timeouts and two 404 responses. Follow-up work replaced two broken defaults, added two boards, extended the Lever budget and retained earlier pages when later pages fail. The larger final run had different coverage, so comparing wall times alone would be misleading.

## Offline tests

**43 passed, 0 failed** in 2.12 seconds as reported by the Node test runner. The synthetic ingestion benchmark took **812 ms** within this run for 50,000 inputs, retaining 25,000 unique rows and recognizing 25,000 duplicates. An earlier run took 681 ms. The ingestion timing excludes network requests, disk persistence, browser interaction and PDF creation.

Tests cover role and pay filters, public feed normalization, per-source failure isolation, resume parsing and PDF structure, URL identity, changed approvals, CSV formula safety, import replay, HTTP origins, daily receipts, browser form fixtures and the batch attempt limit. The simulated 150-job batch stops at 100 attempts. A missing confirmation does not produce an Applied record.

## Reproduce

```powershell
npm test
npm run live
.\Build_Windows.cmd
$process = Start-Process .\RoleScout.exe -ArgumentList '--self-test' -Wait -PassThru
$process.ExitCode
node chrome-test.mjs
node package-windows.mjs
```

For a separate JSON lead file set `$env:ROLESCOUT_LEADS_FILE` to an unused destination path before the live run. The probe uses exclusive creation to avoid overwriting a previous export. Only public listing metadata and screening notes are exported. Prefer running a fresh scan in the app for full descriptions.

The executable self-test starts a child service on port 18790 in isolation, verifies readiness, HTML, state, workspace controls and CSV, and shuts it down. Exit code 0 means those checks passed. It does not exercise tray gestures, login startup or display rendering. The packaging script repeats this check with its bundled runtime.

The headless Chrome fixture exited with code 2147483651 on this Windows runner. Earlier normal Chrome tests used local synthetic forms, including 100 simulated submissions. They do not establish live employer compatibility. Real submissions, Gmail sending, Google Sheets background writes and optional model availability were not tested by the desktop build.
