# RoleScout

Search employer boards, rank positions against a resume and track applications on one computer. Node.js 22+ runs the app with no package installation. Use npm start or double-click Start_RoleScout.cmd and visit http://127.0.0.1:8790.

1. Select Upload resume. Import TXT, DOCX or a text-based PDF. Check extracted text, remove repeated contact and education details from project entries, add any missing skills, then verify and save. The original document stays off disk in the app. Saved profile fields are stored in local data.json. Avoid shared computers and keep backups private.
2. Choose a role type and compensation, then Run scan now. All internships includes research internships. Unknown pay is separate. All includes unspecified arrangements. Fee signals and expired dates remain flagged. Use comma-separated keywords or locations for alternatives. Apply filters searches the local cache without making new requests.
3. Review source evidence before sending information. An employer board ID is a lead. Confirm the real employer, compensation, application fees and eligibility. Approve an individual listing to prepare contact fields and a generated PDF. Inspect the PDF and the destination before use. The optional Chrome helper requires loading the chrome-extension folder. Submission requires explicit review. Gmail opens a compose page and receipts are entered manually.
4. The local scheduler runs at 8 AM India time while the server is running. The daily progress target is 100 logged receipts. A separate ChatGPT task cannot read these filters.

The source directory includes 177 configured boards across Lever, Ashby and Greenhouse plus 20 manual links. Scans cache different types of jobs so switching filters can reuse results. Public APIs need network access. Use Activity log for source failures. Import JSON accepts an array of objects with company, title, url, description, location, employment and optional deadline (YYYY-MM-DD).

PDF extraction uses pdftotext on PATH when available. The built-in fallback reads basic PDF text commands. Image scans, protected files and complex encodings may require TXT export. Resume parsing is heuristic. Generated PDF layout uses basic Latin characters. The optional local model uses an existing Ollama service.

## Chrome batch runner (experimental, version 2.1)

Load or reload chrome-extension through chrome://extensions in developer mode. The helper requests storage, loopback and jobs.lever.co access. Keep the dashboard open at http://127.0.0.1:8790/ and run a fresh scan. Verify and approve the roles you want. Open the extension, choose Open Lever batch runner, load roles, select jobs and confirm the batch once. The runner opens jobs sequentially and uses your current verified profile. Only authorize sites where automated submission is permitted. The stop control cannot recall an application already sent.

Only approved Lever feed jobs checked within 24 hours with standard URLs and simple POST forms are supported. Questions, unexpected fields, consent controls, challenges and redirects can prevent submission. The local limit is 100 reservations per IST day per Chrome profile, also restricted by remaining dashboard progress. Keep one profile and one batch. Clearing extension storage removes retry protection. A reservation may consume a slot without sending. Unrecognized outcomes stay locked. Verify them with the employer and log receipts manually. Recognized /apply/thanks pages with success text generate a dashboard record based on the URL, not a unique employer-issued receipt. No unattended daily submission is enabled.

## Development

Run npm test for the offline suite. It uses synthetic data, a temporary HTTP server and simulated form elements. Run node chrome-test.mjs separately on Windows for a local Chrome fixture. Live ATS, Gmail and employer submissions require separate validation.

To publish a fresh copy from an extracted archive, run Publish_GitHub.cmd with Git and GitHub CLI installed. Confirm the account in gh auth status before proceeding. The script creates a new private RoleScout repository and does not force-push.
