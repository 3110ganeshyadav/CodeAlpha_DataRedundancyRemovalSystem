# Run a separate Cloudflare copy

The private hosted app is already configured. Use this guide only to run your own separate Worker and D1 database from the repository. This independent edition has a single owner account. Authentication for the hosted classroom app is handled by its platform. No account credentials or hosted database IDs are included here.

## Local cloud simulation

1. Use Node.js 24. In the project folder run `npm ci` and `npm run build`.
2. Create an untracked file named `.dev.vars` in this folder. Set `APP_PASSWORD` to a new random 16–128 character password made of printable ASCII without spaces. Use a password unique to the demo. Do not reuse an account password or commit this file.
3. Run `npm run migrate` once for a new local database, then `npm run dev`.
4. Open the loopback URL printed by Wrangler. Sign in with username `owner` and the local password. The simulator uses a local copy of D1.
5. Stop the simulator with Ctrl+C. The local database is separate from both the offline HTML file and any remote database.

## Optional deployment under your account

Check your own account's usage limits and billing settings before provisioning or deploying. Choose unused resource names so you do not replace an existing Worker.

1. Run `npx wrangler login` and complete sign-in. Run `npx wrangler whoami` to check the selected account.
2. Use `npx wrangler d1 create clearsift-records` to create an empty database. Update the existing `DB` binding in `wrangler.jsonc` with your database ID. Use only one DB binding. If you chose another name, update the file too.
3. Set a unique Worker name in the same file. Keep `run_worker_first` enabled so authentication runs before the assets are served.
4. Apply the provided schema once to your new database. Run `npx wrangler d1 execute DB --remote --file drizzle/0001_records.sql`.
5. Run `npm run build`, `npm run typecheck` and `npm test`. Preview packaging with `npx wrangler deploy --dry-run`.
6. Run `npx wrangler deploy`. The independent Worker declines requests until you configure its password. Run `npx wrangler secret put APP_PASSWORD` and enter the new private password at the interactive prompt.
7. Open the HTTPS address that Wrangler prints. Use `owner` and your new password. Save the sample records, reload, inspect Database, and undo the sample import in History.

Keep this demonstration workspace private. The single-owner edition gives anyone with the password access to the whole workspace. Use only synthetic records. Never put the password into client code, a video or GitHub.

## Data flow

1. The browser reads CSV input, validates its structure and compares rows against a snapshot of the database.
2. The user resolves uncertain matches and requests a save.
3. The server loads its own snapshot and checks the revision and record content. Only accepted records are included in the write.
4. A single D1 batch inserts the history event and the eligible records. Unique constraints and a per-owner revision guard against repeated submissions.
5. The saved data is returned and the UI recalculates the scan. Database exports contain the saved records. The scan report also includes excluded rows and reasons.
