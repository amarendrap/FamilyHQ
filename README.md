# Family HQ 3.0

A mobile-friendly household planner for shared routines, bills, meals, appointments, travel, maintenance and family records.

## What changed in 3.0

- Print a chore chart and rotate recurring tasks among household members.
- Record payments and credits while keeping the original transaction and future bill amounts intact.
- Compare daily, trailing seven-day and month-to-date totals with matching CSV exports.
- Limit access to financial information by role. Unlock shared documents for 15 minutes at a time.
- Preview recovery, restore removed records and recover missing files from encrypted backups.

## Try the sample household

Use Node.js 24 and npm. This project has no external package dependencies. Run the following from the repository root.

```sh
npm run check
npm test
npm run dev -- --port 3000
```

Open [the local preview](http://127.0.0.1:3000/). The preview uses a simulated owner, sample data, in-memory SQLite and temporary file storage. Restarting clears changes. Keep it on your own machine and use fictitious data only. Never deploy the preview server or expose it to the network.

## Run privately

The production build targets a Cloudflare Worker on ChatGPT Sites. Run `npm run build` to generate `dist/server/index.js`. The source includes a placeholder Site ID in `.openai/hosting.json`. Set it in your own private deployment checkout.

- Keep the Site private. Its trusted authentication layer must set verified identity headers and prevent clients from supplying their own. Do not expose the Worker directly.
- Bind D1 as `DB` and R2 as `BUCKET`. Apply the migrations in `drizzle/` in journal order. Keep the same storage bindings when upgrading.
- Configure `HOUSEHOLD_OWNER_EMAIL` with the verified administrator address. Store `HQ_DATA_KEY` and `HQ_VAULT_KEY` as separate high-entropy server secrets. For a new installation, generate each independently from 32 random bytes encoded as hex. For an upgrade, preserve the existing keys. Losing them can prevent access to documents and backups.
- Sign in as the owner and complete guided setup. Under **Family documents**, set a vault passphrase and save the one-time recovery code separately. To allow another person in, configure both their household role and private Site access.

Documents and backups use server-side encryption. The first administrator visit each day creates a backup when storage is available. The Site keeps 14 daily snapshots plus manual copies in the same storage account. Restore fills gaps while preserving newer records and membership settings.

This repository contains application source, migrations and test fixtures. Keep live databases, uploaded files, private settings and recovery material out of Git.
