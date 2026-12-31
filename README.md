# RoleScout Desktop

[![Download RoleScout for Windows x64](https://img.shields.io/badge/Download_for_Windows_x64-3.3.0-1555ce?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/mohamedmubeels/RoleScout/releases/download/v3.3.0/RoleScout-Setup-x64.exe)

**[Download installer (.exe)](https://github.com/mohamedmubeels/RoleScout/releases/download/v3.3.0/RoleScout-Setup-x64.exe)** · [Open RoleScout online](https://mohamedmubeels.github.io/RoleScout/) · [Release notes and checksum](https://github.com/mohamedmubeels/RoleScout/releases/tag/v3.3.0)

Windows x64 · 34 MB · Unsigned prerelease. Search public boards and track applications in your browser. The web tracker is local to this browser. Gmail, tailored PDFs and scheduled scans require the Windows app.

**A local Windows application for finding internships and jobs, checking eligibility and preparing applications.** It combines 179 configured public employer boards and 20 links for manual research with a review queue, tailored PDFs and an application tracker.

Search for internships, research internships, full-time, part-time and contract work. Separate paid, unpaid and unknown compensation. The default rules run locally without an API key. A live scan requires internet access. Use the optional local Ollama integration only if you already have it configured.

## Resume import in 3.3

Open **Upload resume & edit profile** online or **Master profile** on Windows. Choose a text-based PDF, DOCX or TXT up to 4 MB. The file stays on your computer. Review suggested fields and any previous values before saving. The profile stores extracted details, not the original file. Browser and desktop profiles are separate. PDFs are read up to ten pages using the bundled Mozilla PDF.js 4.10.38 distribution ([license](docs/PDFJS-LICENSE)). For image-only scans use OCR or paste text on the website. The web version needs a connection to load its scripts.

## Inbox & schedule · 3.3 preview

- **Exams & events → Refresh updates** checks 11 official pages independently of the job filters. Indian Army officer and Agniveer notices, UPSC, DRDO, TCS, Wipro, Infosys, Microsoft and JPMorgan Chase are included. The status means the page responded and matched an expected format. PDFs may be historical. Verify deadlines, qualifications, fees and the specific hiring benefit on the original site.
- **Morning search** checks jobs and notices once at or after 8 AM IST while the app runs. Switching it on starts a scan immediately. **Run scan now** also refreshes notices. A date-only listing is a public notice, never a personal booking. Check registration separately.
- **Inbox & schedule → Add event** records local India time. Edit or cancel locally. Timed entries can be downloaded as calendar files. Leave the Windows tray running for a reminder within 30 minutes. Windows notification settings apply. Starts under an hour apart are flagged, irrespective of duration. No invitation is accepted and no external calendar is changed.
- **Set up Gmail** needs a Google Cloud project with Gmail API enabled and an OAuth Desktop app client. Configure the Google Auth Platform audience and test users as needed, download the client JSON, select it in the app and choose **Connect Gmail**. Complete Google's consent screen in your browser. Never share this file or upload it to GitHub. ChatGPT's mailbox permission cannot be transferred to this separate app.
- Gmail read-only permission allows reading the whole mailbox. The app queries up to 50 recent subject matches from 45 days every 15 minutes while running, even if job search is paused. It may miss generic replies. The local parser looks for calendar attachments, unambiguous time zones, cancellations and possible offers or rejections. Check the original thread. New interview updates in the same thread can replace a previous slot. Different threads require reconciliation. **Review** holds uncertain invitations. No automatic mail sending, interview booking or job-status changes.
- The local data directory holds gmail-client.json, gmail-token.json and agenda.local.json outside job exports. On Windows the refresh token is protected with DPAPI. On other platforms file permissions only are used. Subject, sender, message links, inferred dates and local notes are private local records. **Disconnect** clears the cached mail items, removes the saved token and requests Google revocation. Remove the client JSON manually if retiring this computer. Uninstall retains the data folder.
- Preview status: live Google consent, Windows token storage, tray reminders, setup and removal still need end-to-end verification. The earlier installer test was blocked by a telemetry safety check.

## Install on Windows x64

[Download RoleScout Setup for Windows](https://github.com/mohamedmubeels/RoleScout/releases/download/v3.3.0/RoleScout-Setup-x64.exe)

Open **RoleScout-Setup-x64.exe** once. Setup includes the Node runtime, installs under `%LOCALAPPDATA%\Programs\RoleScout`, creates Desktop and Start menu shortcuts, and launches the dashboard. No administrator rights or ZIP extraction are required. This community build is unsigned. Check the SHA-256 on the release page before opening it. Windows may show an unknown publisher warning.

Exit the old tray app before upgrading. To remove the installed version, exit the tray app and choose **Settings → Apps → Installed apps → RoleScout → Uninstall**. The separate profile and tracker in `%LOCALAPPDATA%\RoleScout` stay on disk. The Chrome helper is optional. Reload it from the installed folder if switching from the portable build.

The light dashboard puts the schedule and current counts first. Use **Show matches** to filter saved results or **Run scan now** for fresh listings. The schedule switch controls the morning search. **Start at sign-in** is a separate option in the tray menu.

## Portable alternative and first use

1. Extract the **entire** portable ZIP to a folder you control. Keep the runtime and application files together. Double-click **RoleScout.exe**. The portable build includes Node.js and its license. The executable is unsigned.
2. The tray icon opens a dedicated Chrome window, with Edge or your default browser as fallback. The address is [127.0.0.1:8790](http://127.0.0.1:8790/). Double-click the tray icon to reopen it. Right-click for the data folder, extension folder or **Exit RoleScout**.
3. Open **Master profile** and upload a text-based PDF, DOCX or TXT up to 4 MB. Check the extracted contact details, skills, graduation year and projects. Save the verified profile only after checking it. You can search without a profile.
4. Choose role type, compensation, location and keywords. Use commas for alternatives, such as `India, Bengaluru, Remote` and `Python, backend, machine learning`. **Run scan now** fetches public listings. **Apply filters** reuses saved listings.
5. Open **Opportunities**. Review the direct employer link, eligibility, dates, work location, hours, compensation and fees. Record your evidence and approve a role to prepare a PDF, email draft or Chrome packet.
6. Record a submission only with reliable evidence. The daily target is 100 distinct confirmations in India time. An application click is insufficient evidence. The activity log and source status explain gaps.

### Build from GitHub

The GitHub source archive contains the source and build tools. On Windows x64 with Node.js 22+ installed in the standard Program Files location and the Windows .NET Framework 4.x compiler:

```powershell
git clone https://github.com/mohamedmubeels/RoleScout.git
Set-Location RoleScout
npm test
.\Build_Windows.cmd
.\RoleScout.exe
```

Alternatively, double-click **Start_RoleScout.cmd** to compile and start. If compilation is unavailable the script can start the browser version using Node on PATH. For other platforms run `npm start` and open the loopback URL. There is no npm install step.

Run `npm run setup` to build both packages. Setup.cs embeds the ZIP as a managed resource. The build verifies the embedded payload. The separate installer self-test installs twice to a unique temporary folder, verifies two local shortcuts and the service, then removes known files and checks a separate fixture. This test skips actual Windows account registration. For offline builds set ROLESCOUT_NODE_LICENSE to the local license bundle matching the installed Node version. The package list in payload.mjs also drives uninstallation. build-icon.mjs creates the multi-size compass icon. glass.css and desktop.js style and arrange existing controls without changing application data.

Build the portable ZIP with `node package-windows.mjs`. This copies an explicit file list and the installed Windows x64 Node binary, downloads the license for that exact Node version from nodejs/node, runs the packaged self-test and writes `dist/RoleScout-Windows-x64.zip`. Windows tar.exe is required. Build from a clean checkout. Do not distribute an entire working directory.

## Workflows

| Workflow | What happens | What to check |
| --- | --- | --- |
| Morning scan | Enabling the switch starts a scan and schedules local checks from 08:00 IST | Leave the app running. A sleeping laptop checks after waking. No catch-up for previous days. |
| Matching | Title, employment, location, body and resume keywords drive filters and ranking | Remote work may have country restrictions. Pay language does not prove a guaranteed stipend. |
| Application prep | Matching projects move up in the PDF. Gmail opens a compose window | Inspect the generated file, attach it to email yourself and verify the recipient. |
| Tracking | Review, Approved, Applied, Interview, Offer and Rejected are separate states | Confirm employer receipts independently. An offer is never accepted by the app. |
| Sheets | **Download tracker CSV** exports the local jobs. **Set sheet link** remembers a shortcut in this browser | Import the CSV into a new Sheets tab. This desktop app does not have Google account write access. |
| Backup | Activity log → Export backup downloads local state | It contains profile and application details. Keep it private. |

To launch quietly when you log on, choose **Start at sign-in** from the tray menu. It is off by default. This writes a RoleScout entry under your Windows account's Run key. Uncheck it before moving or deleting the folder. The discovery switch is independent of sign-in startup.

The dashboard and any separately scheduled ChatGPT search use separate storage. The ChatGPT task can update its configured Google Sheet only when it has access. A browser shortcut alone does not grant that access.

### Local files and upgrades

The desktop build stores data at `%LOCALAPPDATA%\RoleScout\data.json`. Data is readable by your Windows account. It is not encrypted by the app. The Node-only version uses `data.json` next to the server, or a path set in `ROLESCOUT_STORE`. Do not run both on the same port. Close the app before moving or restoring a backup. To migrate an earlier workspace, copy its backup to the desktop data path with both servers stopped. Preserve a copy of any existing file first.

**Import jobs** accepts a JSON array (at most 2,000 per request, under one million characters). Imported items start in Review. A shared careers page may carry multiple role titles. Reimporting a matching title and employer skips the duplicate. Distinct records sharing a URL still require independent receipt checks.

```json
[{"company":"Example","title":"Software Intern","url":"https://example.org/jobs/42","location":"Remote","description":"Replace this example with the actual listing text."}]
```

## Chrome helper (optional)

Load the extracted `chrome-extension` folder in Chrome's extension manager using **Developer mode → Load unpacked**. Reload after upgrading. Review permissions first. The extension requests active-tab scripting, local storage, loopback and jobs.lever.co access.

- **Individual forms.** Paste the approved packet on the matching job page. Fill, inspect fields and review the attachment before confirming. The helper is limited to common contact inputs and a resume. It does not answer legal or eligibility questions.
- **Lever batch (experimental).** Keep the dashboard open on 127.0.0.1:8790. Open the extension's batch runner. Select verified, approved Lever feed jobs checked in the last 24 hours, then confirm the selection. Only use this where automation is allowed. The runner can send real applications. It skips unexpected questions, redirects, unsupported forms, declarations and challenges.
- **Limits.** At most 100 reservations per IST day per Chrome profile, additionally limited by dashboard progress. Stops cannot recall an application already sent. Uncertain outcomes stay locked against automatic retry. Clearing extension storage removes this protection. A recognized confirmation page is recorded with a URL reference. It is not an employer-issued unique ID. Check receipts and resolve discrepancies manually.

## Engineering

See [architecture, file map, ranking algorithm and workflow](ARCHITECTURE.md) for the data flow and tradeoffs. See [test results and reproduction steps](PERFORMANCE.md) for measured timings. No source registry guarantees a particular number of eligible jobs, paid offers or applications.

### Troubleshooting

| Symptom | Next check |
| --- | --- |
| Window closed | Reopen from the tray. Exit from its menu to stop the scheduler. |
| Port in use | Close another RoleScout server. The desktop host checks its own service before opening a window. |
| Empty or incomplete scan | Check source health and clear overly narrow filters. Failed and partial feeds leave older records available for rechecking. |
| PDF text missing | Export a text-based document or TXT. Optional pdftotext improves extraction. Image-only resumes need OCR elsewhere. Generated PDFs have limited character coverage. |
| Fewer than 100 applications | Review eligibility, verification, employer form support and actual receipts. Never invent missing confirmations. |
| Lost access to Google Sheets | Keep the CSV and import it once access returns. Never push a Google token, resume or local database. |
