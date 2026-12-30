# RoleScout architecture and algorithms

## Why run locally?

A single review queue keeps public source checks, skills, draft preparation and application history together. Switching filters reuses the cached results. A local process is inexpensive to run and keeps the master profile under the user's Windows account. The tradeoff is that nothing runs while the machine is powered off. A local account compromise can expose the database. Never use it on a shared computer without protecting your account.

## Runtime boundaries

```mermaid
flowchart TD
  H[Windows tray host] -->|starts| N[Node loopback server]
  H -->|opens| UI[Chrome or Edge app window]
  UI <-->|local HTTP| N
  N -->|public GET| ATS[Lever, Ashby, Greenhouse]
  N <--> DB[(Local JSON file)]
  N -->|optional review| AI[Local Ollama]
  N -->|downloads| Files[Resume PDF and tracker CSV]
  UI -->|reviewed draft| Gmail[Gmail compose]
  UI -->|approved packet| Ext[Chrome helper]
  Ext -->|authorized forms| Form[Employer application site]
  Files -->|manual import| Sheets[Google Sheets]
```

The host uses a Windows session mutex and a per-launch readiness value. It tries the packaged runtime first, opens a browser window only after its child responds and signals shutdown by closing the child's input stream. The readiness value distinguishes processes and does not authenticate users. The HTTP service listens only on loopback, checks the Host header, and requires a local Origin for writes. Other software running as the same user may still read the local API. Keep the browser and OS updated.

## Repository map

| File or directory | Responsibility |
| --- | --- |
| `RoleScout.cs`, `Build_Windows.cmd`, `Start_RoleScout.cmd` | Windows process lifecycle, compile and launch |
| `package-windows.mjs` | Portable build, license inclusion, smoke test and archive |
| `public/`, `desktop.js` | Dashboard, job and profile views, CSV and sheet shortcut controls |
| `server.mjs` | HTTP routes, scheduled scans, normalization, scoring, state changes and persistence |
| `source-registry.mjs` | Default company board types and identifiers, assisted source links |
| `agents.mjs`, `filters.mjs` | Indexes, bounded workers, evidence excerpts, job type and pay rules |
| `resume-import.mjs`, `resume-pdf.mjs` | Parse profile text and generate a PDF from approved facts |
| `local-ai.mjs` | Optional advisory model query and response validation |
| `daily.mjs`, `tracker.mjs` | IST receipt counts, manual listing identity and CSV serialization |
| `chrome-extension/`, `Setup_Chrome_Helper.cmd` | Manifest V3 form interaction and batch runner |
| `*.test.mjs`, `test.mjs`, `chrome-test.mjs`, `live-check.mjs` | Unit, integration, volume, browser and public-network diagnostics |
| `Publish_GitHub.cmd` | Legacy helper for a fresh private fork only. Do not use to update this project. |

## Discovery and review

```mermaid
flowchart TD
  Start[Manual or scheduled scan] --> Pool[Three feed workers]
  Pool --> Result{Feed outcome}
  Result -->|Failed| Keep[Keep previous records]
  Result -->|Partial| Merge[Merge returned listings]
  Result -->|Complete| Reconcile[Mark missing roles closed]
  Reconcile --> Merge
  Merge --> Check{Fee, deadline or year conflict?}
  Check -->|Yes| Hold[Screen out]
  Check -->|No| Rank[Rank within current filters]
  Rank --> Review[Human evidence review]
  Review --> Approve[Approve and prepare PDF]
  Approve --> Apply[Submit through supported channel]
  Apply --> Proof{Confirmation available?}
  Proof -->|Yes| Record[Record receipt]
  Proof -->|No| Verify[Check outcome before retry]
```

**Scheduling.** The server checks once a minute. It records the IST day when enabling discovery or starting a scheduled scan. Manual scans are independent. One server instance allows one scan at a time. A stopped or failed scheduled scan can be retried manually. Keep the tray process running for future checks.

**Acquisition.** Workers wait 850 ms before starting a board. Ashby and Greenhouse get an 18-second request budget. Lever gets 65 seconds per board with pages of 100 and a ceiling of 20 pages. Failed subsequent pages or the ceiling produce a partial result. A partial board cannot close records missing from that response. Redirects are rejected. The registry is a list of leads, not an endorsement of an employer. Manual links do not imply automated access to LinkedIn, Indeed or other portals.

**Identity.** Each feed supplies a board key and a URL. The index strips common tracking parameters, fragments and supported ATS apply suffixes, then sorts remaining parameters. The program checks the board key and normalized URL before adding a row. For manual imports, company plus title disambiguate a shared careers page outside the supported ATS hosts. A repeated matching import is skipped. Changes to the listing URL, employer, deadline, employment, title, description or location reset verification. Saving a different profile also clears pending approvals.

**Filtering.** Role type uses the title and employment label. Research internships are included in the internship filter. Unpaid phrases take priority over paid phrases. Unknown compensation stays separate. Comma-separated alternatives within a field use OR. Filter fields combine with AND. A posting can be recorded even if it lies outside the current search.

## Scoring

The score orders work for review. It cannot certify an employer, salary, location or degree eligibility. The explicit gate blocks detected fees, past deadlines and a narrow set of graduation-year conflicts independently of score.

| Component | Points |
| --- | --- |
| Eligibility signal | 0 for detected year conflict, else 35 if verified, 20 for relevant student language, 8 otherwise |
| Skill overlap | 5 per matching comma-separated skill, up to 25 |
| Mentorship | 20 for mentorship or research-team signals, otherwise 5 |
| Source confidence | 15 for user verification, otherwise 10 for a feed or 3 for manual input |
| Review completion | 5 when verified |

Verified rows sort first, then by descending score. For example an unverified board role with student language, three matched skills and a mentor scores 20 + 15 + 20 + 10 = 65. Manual evidence is more important than the number. A short skill like Go can match inside another word. Location is displayed separately. Review real hours, seniority, visa restrictions, school year, recruiter identity and the original application link.

**Resume preparation.** The parser proposes profile fields. The user confirms them. Project lines are sorted by matched skills and retain their initial order on ties. The PDF uses the verified input and a job-specific objective. The optional model receives a truncated job and skills summary via localhost only. It cannot verify a listing or submit an application.

## Performance and failure handling

- Building key and URL maps costs linear space. Expected lookup time is constant per key apart from URL parsing. Text matching depends on listing length and skill count. Complete feeds currently scan cached rows to reconcile closures, making this step proportional to complete boards times cached jobs.
- A weak-map cache reuses classification and ranking for unchanged jobs in the same profile, filters and IST day. Rendering sorts matching records in O(m log m), returns up to 100 rows per page and leaves long descriptions for the detail endpoint.
- Persistence writes a temporary file and renames it over the previous store. During scans it checkpoints after 12 log entries and on completion. An abrupt termination can lose a recent scan segment. Full-file serialization and sorting can become expensive on large histories. Keep backups. For multi-user scale, use an indexed transactional database and explicit access control.
- A failed board, a closed role, an unverified listing and an unconfirmed application are different states. If the browser loses a response after attempting submission, inspect the employer portal or email before trying again. Duplicate controls cannot reconcile separate devices or a cleared browser profile.
- CSV quotes embedded delimiters, flattens line breaks and prefixes formula-like values. It omits personal profile data, email, evidence and receipt references. Job metadata can still reveal your interests. Remember that Google Sheets and the desktop database are separate.
