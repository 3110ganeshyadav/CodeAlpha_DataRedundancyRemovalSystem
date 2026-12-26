# ClearSift | Data Redundancy Removal System

**Ganesh Yadav · CodeAlpha Cloud Computing · Task 1**

ClearSift checks incoming records against one another and the database. It excludes repeated rows, separates uncertain matches for human review, and stores only verified records. Use the included examples to demonstrate the project without personal data.


## Demo preview

![ClearSift scanner with built-in fictional sample records](docs/demo.jpg)

Download or clone this repository and open `START_HERE.html` locally to try the offline demo. The screenshot shows sample data, not a live production service.

## Start in one minute

1. Extract the ZIP. On Windows, right-click the file and choose **Extract All**.
2. Open **[START_HERE.html](START_HERE.html)** in Edge or Chrome. No Python, Node.js or package installation is needed for this offline edition.
3. The first screen contains a sample. Click **Needs review**, select Kavya Rao and compare her data with Priya Reddy. They share a phone number. If they are different people, select **Keep both**.
4. Open **Invalid**, fix Rohit's email to `rohit@example.com` and click **Update row**.
5. Click **Export CSV** and select **Clean CSV**. Click **Save 18 records**, review the summary and confirm.
6. Open **Database**, then **History**. Choose **Undo import** to remove just that batch if you want to repeat the demo.

The offline edition uses IndexedDB in the current browser profile. Keep the file at a stable location and export a backup before clearing browser data. A private browsing session may lose its data when closed. If local storage is blocked, use the hosted edition or a regular browser profile.

The cloud edition uses a server and Cloudflare D1. Both editions share the matching rules and user interface. Each has its own database. Saved rows do not sync between them. The supplied cloud adapter lets you deploy an independent copy under your own account.

## Expected results

| File and starting state | Total | Unique | Duplicates | Needs review | Invalid |
| --- | ---: | ---: | ---: | ---: | ---: |
| [students.csv](examples/students.csv) with an empty database | 24 | 16 | 4 | 3 | 1 |
| Same scan after the two corrections above | 24 | 18 | 4 | 2 | 0 |
| Same corrected scan immediately after saving | 24 | 0 | 22 | 2 | 0 |
| [follow-up.csv](examples/follow-up.csv) after saving the students | 5 | 1 | 2 | 1 | 1 |
| [products.csv](examples/products.csv) with an empty database | 5 | 3 | 1 | 1 | 0 |

Select **Import CSV** to choose another file. A preview stays in the current tab until you save. Export the full scan report before closing if you need the review reasons. Selecting a name or its eye icon opens all columns for that row.

## Rules and limitations

| Signal | Decision |
| --- | --- |
| Same normalized fields in any column order | Exclude the repeated row. |
| Same email or ID with changed details | Require correction or marking as a duplicate. Both values are unique keys. |
| Shared name or phone with different details | Allow an explicit decision. **Keep both** confirms a false positive. |
| Malformed email or phone, blank required field, empty row | Exclude until corrected. |
| No matching data | Eligible to save. |

- Use a comma-separated UTF-8 file with a header row. Names, IDs and emails are required when their columns exist. Leave an optional phone number blank if unknown.
- The app accepts up to 500 rows, 20 columns and 1 MB per scan. Each cell can contain up to 512 characters. Serialized records can occupy up to 1,500 bytes each. The workspace holds 2,000 records and displays its last 50 changes.
- The scanner accepts custom columns. Matching includes Unicode normalization, trimmed and collapsed whitespace, case folding to lowercase, common contact field aliases, and Indian phone formats. Empty optional fields are ignored. Phone numbers are compared after stripping formatting, +91 on a 12-digit number, and certain dialing prefixes.
- These are deterministic rules. They do not prove a person's identity, verify a mailbox, or detect every spelling variation. Case-sensitive data, international numbers and shared IDs may require a different policy. Use one dataset with consistent headers per workspace for the clearest results.
- To keep earlier matches valid, changing an earlier decision resets later decisions. Review rows in their original order. Reloading a page discards an unsaved scan.
- The cloud server receives all rows on confirmed save, rechecks them and retains the accepted rows and an import summary. It stores filenames in history. Deleting a saved record leaves the history summary in place. Avoid personal or confidential files in demonstrations.

## Implementation

The client uses TypeScript, React, CSS, Lucide icons and a local Geist font. The cloud adapter uses a Cloudflare Worker and D1. The offline adapter runs IndexedDB transactions in the browser. Matching uses indexed lookups against the current scan and saved records. The database enforces uniqueness and rejects stale writes.

| Path | Purpose |
| --- | --- |
| [core/engine.ts](core/engine.ts) | Normalization, duplicate detection, review policy and revision checks |
| [core/csv.ts](core/csv.ts) | CSV reader, exporter and sample rows |
| [core/cloud.ts](core/cloud.ts) | Server validation, parameterized SQL and atomic writes |
| [core/storage.ts](core/storage.ts) | Browser and cloud storage adapters |
| [cloud/worker.ts](cloud/worker.ts) | Single-owner HTTP handler for an independent cloud deployment |
| [drizzle/0001_records.sql](drizzle/0001_records.sql) | Database schema and unique indexes |
| [app/Workspace.tsx](app/Workspace.tsx) | Main interface and workflow |
| [tests](tests) | Regression tests for matching, persistence, concurrency and exports |
| [build.mjs](build.mjs) | Bundles the browser app, font and icon for offline and hosted use |

## Rebuild and test

Run these commands in the extracted project folder with Node.js 24 and npm. Dependencies are only needed for development. The first install requires internet access.

```sh
npm ci
npm run build
npm run typecheck
npm test
```

The build creates the offline HTML file and the cloud frontend in `web/index.html`. Tests run with Node's SQLite library, a browser storage simulator and a local Worker simulator. They do not use your live database.

## Guides

- [Quick start in Telugu, written in English letters](docs/START_TELUGU.md)
- [One-minute demo and viva answers](docs/DEMO.md)
- [Cloud setup for an independent deployment](docs/CLOUD.md)
- [GitHub and submission checklist](docs/SUBMISSION.md)
- [Third-party notices](THIRD_PARTY_NOTICES.txt)
