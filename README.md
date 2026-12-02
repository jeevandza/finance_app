# Vendor Ledger

Multi-vendor project, material and payment tracking. SvelteKit + Supabase Postgres. Mobile-first, installable PWA.

## Roles
- **Super Admin** (you): adds and deactivates vendors, manages their users, can open a vendor's data read-only (audited).
- **Vendor Admin**: one per vendor, permanent. Sees all company projects; manages users and roles.
- **Other users**: custom roles (view/create/edit/delete per module, optional cost/selling price visibility); see only assigned projects.

## Setup
Needs Node 22+ and a Supabase project.

```bash
npm ci
cp .env.example .env
```

Fill `.env`:

| Variable | Value |
|---|---|
| `DATABASE_ADMIN_URL` | Supabase > Connect > **Session pooler** (port 5432), user `postgres` |
| `APP_DB_PASSWORD` | A new random password (16+ chars, letters and digits) for the app's database user |
| `DATABASE_URL` | **Transaction pooler** (port 6543), user `app_backend.<project-ref>`, password = `APP_DB_PASSWORD` |
| `JWT_SECRET` | `openssl rand -base64 48` |
| `APP_URL` | Public URL of the app |
| `SMTP_URL`, `MAIL_FROM` | Optional, e.g. `smtps://user:pass@host:465` |

```bash
npm run db:migrate           # creates tables, security rules, enables app_backend
npm run create-super-admin
npm run dev                  # http://localhost:5173
```

The Supabase anon and service-role keys are not used. All data lives in the `app` schema; do not add it to the Data API's exposed schemas.
Without SMTP, invite links are shown to the person inviting; password-reset emails are not delivered.

## Deploy: AWS Lambda + Function URL
Needs the AWS CLI and SAM CLI.

```bash
npm ci
npm run package:lambda
sam deploy --guided --template-file deploy/template.yaml \
  --parameter-overrides DatabaseUrl='...' JwtSecret='...'
```

Copy the output URL, then deploy again with `PublicUrl=https://....on.aws` (no trailing slash) so invite and reset links point to it.
Using CloudFront or a custom domain: set `PublicUrl` to that address.

Any Node host also works: `npm run build`, then `node --env-file=.env build`, with `ORIGIN` set to the public URL.

## Money rules
- NUMERIC in the database; totals are generated columns.
- Selling price >= purchase price; quantity and payments > 0.
- Cash position = payments received − material cost (assumes purchases are paid). Expected profit is shown separately.
- Entries are never deleted, only reversed with a reason.
- INR, Asia/Kolkata.

## Tests
```bash
npm run check
npm test
npm run test:db     # local PostgreSQL 16, run as a database superuser; uses a scratch database
```
`tests/e2e/flow.mjs` walks the app in a phone-sized browser (needs Playwright, a **fresh local** database, and the Super Admin credentials written in the script).

## Not included
- Public vendor sign-up
- Live push updates (screens refresh every 30 s and on focus)
- Offline data entry (offline page only; financial data is never cached)
