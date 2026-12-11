# AI Assisted Personal Finance Management

FinTrack is a personal finance web application for organizing income, expenses, spending limits, expected recurring activity, reports, and savings goals. It is designed for individuals who want a clear record of their finances without connecting a bank account or confusing planned activity with transactions that actually happened.

This repository contains the FinTrack application; the documentation does not imply that it is deployed as a commercial service. Its data model uses one currency (BDT) and the Asia/Dhaka financial calendar.

## Table of contents

- [What FinTrack does](#what-fintrack-does)
- [Features](#features)
- [Financial rules and calculations](#financial-rules-and-calculations)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Environment variables](#environment-variables)
- [Run FinTrack locally](#run-fintrack-locally)
- [Commands](#commands)
- [Routes](#routes)
- [Database overview](#database-overview)
- [Security and privacy](#security-and-privacy)
- [Testing and quality checks](#testing-and-quality-checks)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [Deployment notes](#deployment-notes)
- [Roadmap and limitations](#roadmap-and-limitations)
- [License and contact](#license-and-contact)

## What FinTrack does

FinTrack brings manually recorded financial activity and planning into one workspace. Users can categorize income and expenses, compare eligible expenses with budgets, describe future recurring activity, review trends across selected dates, and track savings allocations in an activity ledger.

The distinction between recorded and planned amounts is intentional:

- A recurring schedule is an expectation. It changes financial transaction totals only after the user records a due occurrence.
- A savings goal is an application-tracked allocation, not a bank account or a verified balance.
- Budget limits and goal targets are plans, not income or expenses.

FinTrack does not connect to banks, import transactions, move money, convert currencies, or provide financial advice.

## Features

### Accounts and profile

- Email and password registration and sign-in through Supabase Auth.
- Email confirmation, sign-out, password change, and password recovery.
- A profile display name synchronized to the authenticated account.
- Protected dashboard routes and owner-scoped financial data.

### Transactions and categories

- Create, edit, inspect, and delete income and expense transactions.
- Assign each transaction to an owned category of the matching type.
- Create and edit custom categories; default categories are provisioned for an account.
- Search and filter transactions by type, category, dates, amount, and text; sort and paginate the results.
- Exact decimal money handling and date-only transaction dates.

### Budgets

- Overall spending limits or expense-category limits.
- Monthly or custom inclusive date periods.
- Progress, remaining amount, over-limit amount, period status, filters, and pagination.
- Budgets are separate monitoring views; overlapping limits are not added to transaction totals.

### Recurring schedules

- Daily, weekly, monthly, and yearly expectations with intervals, optional end dates, and optional occurrence limits.
- Due occurrence preparation, skip/pause/resume/cancel actions, and explicit recording of paid or received activity.
- Monthly day clamping and end-of-month schedules; leap-day yearly schedules clamp in common years.
- An optional authenticated-by-secret POST endpoint for an external scheduler. No scheduler is configured in this repository.

### Reports and exports

- Income, expense, net cash-flow, average daily expense, category, and period-comparison summaries.
- Month, year, rolling-month, last-ten-year, and custom inclusive date ranges, with transaction filters.
- Responsive SVG trend charts and links from summaries to their underlying transactions.
- Filtered report CSV export and personal data exports as a versioned JSON archive or individual CSV datasets.

### Savings goals

- Create and edit goals with a target amount and optional target date.
- Record an initial allocation, later contributions, and withdrawals with an activity history.
- Pause, resume, complete, reopen, and cancel goals under defined lifecycle rules.
- Current progress, milestones, required contribution estimates for a target date, and a historical pace estimate when enough activity exists.

### FinTrack AI

- A consent-first conversational assistant for recorded income, expenses, category totals, current budgets, savings-goal allocations, and upcoming recurring expectations.
- Financial context is retrieved for the verified user through existing server services; Gemini does not access the database.
- Chat stays in the browser session and is not stored in the FinTrack database. Each account is limited to 10 requests per 15-minute window.
- The assistant uses the Google Gemini API only through Paid Services. Google's current terms prohibit sending sensitive, confidential, or personal information to unpaid services; personal financial context must not be sent on free-tier quota.

### Settings and interface

- Settings for profile, account security, and personal data export.
- A responsive dashboard navigation, active-route state, mobile menu, visible keyboard focus, and reduced-motion support.
- Inter and Manrope fonts are self-hosted through Next.js font optimization. The interface uses CSS stylesheets and native HTML controls rather than a third-party component library.

The interface has responsive CSS for mobile, tablet, and desktop. The repository does not include screenshots or automated browser tests, so visual appearance and interactive workflows should be checked in a browser before release.

## Financial rules and calculations

### Transactions and money

- The supported transaction types are `INCOME` and `EXPENSE`; there is no transfer type.
- Transaction amount input must be positive, contain no more than two fractional digits, and fit `DECIMAL(12,2)` storage (up to ten whole digits and two fractional digits).
- Amounts are stored as PostgreSQL `DECIMAL(12,2)` and monetary calculations use decimal or integer minor-unit arithmetic rather than binary floating-point sums.
- Income and expense amounts are both stored as positive values. Type and display sign determine how they are presented or included in totals.
- Transaction dates are PostgreSQL `DATE` values. Current-day and current-month boundaries use the `Asia/Dhaka` calendar; a date is not shifted based on a browser time zone.
- Each transaction category must belong to the same user and have the same type as the transaction.

### Dashboard totals

The dashboard shows activity for the current Asia/Dhaka calendar month:

```text
Net cash flow = recorded income − recorded expenses
```

It does not display a verified account balance. Recurring rules and unrecorded occurrences are not included. Savings-goal activity is shown separately and does not change income or expense totals.

### Budgets

For a budget period, eligible spend is the sum of the signed-in owner's `EXPENSE` transactions whose transaction date is inside the budget's inclusive dates. For current or future-active budgets, the upper bound is today or the budget end date, whichever comes first. A category budget additionally requires the matching category. Income is excluded.

```text
Remaining = budget limit − eligible expenses
Utilization = eligible expenses ÷ budget limit × 100
Over amount = max(eligible expenses − budget limit, 0)
```

The displayed utilization is rounded to one decimal place; the progress bar is capped visually at 100%, while the numeric percentage and over amount can reflect overspending. During an active period, spending from 80% through exactly 100% is labeled “Approaching limit”; above 100% is “Exceeded.” Period state (`NOT_STARTED`, active, or `COMPLETED`) is separate from spending state. Overall and category budgets can overlap and remain separate views.

A monthly budget expands to the full calendar month, including leap days. A custom budget requires valid start and end dates, with the end date on or after the start date. The database prevents duplicate overall budgets for the same exact period and duplicate category budgets for the same category and period.

### Recurring schedules

A schedule stores an expected transaction type, positive amount, matching category, frequency, interval, start date, and optional end date or maximum occurrence count. Intervals are from 1 to 365; a maximum occurrence count, when supplied, is from 1 to 10,000.

- Daily and weekly occurrences advance by the configured number of days or weeks.
- Weekly schedules use one selected weekday, beginning on or after the start date.
- Monthly schedules use a selected day or end-of-month. A selected day clamps to the last valid day in a shorter month without losing its anchor (for example, day 31 can fall on February 28 and return to March 31).
- Yearly February 29 schedules use February 28 in common years and return to February 29 in leap years.

Preparing due occurrences creates schedule-history rows only. Recording a due occurrence creates one linked transaction and marks the occurrence processed in one database transaction. A skipped occurrence counts toward the configured maximum. Pausing prevents recording until resumed; cancelling preserves history and cancels pending occurrences. Changes to the recurrence pattern cancel pending occurrences and recalculate the next date. Transactions are never created before their scheduled date.

### Reports

Reports include only the signed-in user's recorded transaction rows. Date filters are inclusive calendar dates. Custom report and comparison ranges are limited to 3,660 days. Supported periods include the current or previous month, a selected month, 3/6/12 rolling calendar months, current or previous year, a selected year, the last ten years, and custom dates. The current year is year-to-date. Default comparisons use the previous calendar month/year or a prior equal-length range; a custom comparison range can also be supplied.

Transaction type, owned category, minimum/maximum amount, and description/category text filters apply to report aggregations and drill-down. Net cash flow is income minus expenses. Average daily expenses divide expenses by every calendar day in the selected range. Trend data groups by day for ranges up to 62 days, by week up to 120 days, and by month for longer ranges. A zero comparison baseline is presented as new activity or no activity rather than a fabricated percentage. Budget context is separate from report totals, and goal activity is reported separately from transactions.

### Savings goals and financial integrity

A goal's current allocation is derived from its activity ledger:

```text
Goal allocation = sum(contributions) − sum(withdrawals)
Remaining target = max(target amount − goal allocation, 0)
Progress = goal allocation ÷ target amount × 100
```

The progress bar caps at 100%; the displayed percentage can exceed 100%. Contributions and withdrawals are not income or expenses. A withdrawal cannot exceed the current ledger-derived allocation. Activity is retained as history and database rules prevent editing or deleting activity rows. Database transactions and row locks protect balance checks and goal state updates from concurrent operations; request keys make repeated submissions idempotent.

An active goal completes when its allocation reaches its target. Reducing its target below the current allocation can complete it; increasing it above the allocation can return an open goal to active. Paused and cancelled goals cannot accept activity. Withdrawals from a completed goal are allowed and can reopen it if its allocation falls below target. A goal's target date is optional and estimates are descriptive, not guarantees.

When a target date remains and the target is not met, the required daily contribution is the remaining amount divided by remaining calendar days, rounded up to the next cent. Weekly is seven daily amounts; monthly uses an average Gregorian month of `365.2425 ÷ 12` days. Historical pace is available only with at least three activities spanning at least 30 days and a positive net allocation. The app does not verify bank balances, and an allocation may be assigned to more than one goal.

## Technology stack

Versions below are the versions currently resolved by the committed npm lockfile / installed project at the time this README was updated. The manifest may use compatible version ranges for dependencies marked with `*`.

| Technology                         | Resolved version | Purpose                                                                              |
| ---------------------------------- | ---------------: | ------------------------------------------------------------------------------------ |
| Next.js                            |           16.4.3 | App Router, server rendering, route handlers, Server Actions, and production server. |
| React / React DOM                  |           19.3.0 | UI rendering and interactive form components.                                        |
| TypeScript                         |          5.9.3\* | Static type checking.                                                                |
| Tailwind CSS / PostCSS plugin      |          4.3.3\* | CSS processing and theme integration; most UI styling is authored in CSS.            |
| Prisma CLI                         |         7.10.1\* | Schema validation, client generation, and PostgreSQL migrations.                     |
| Prisma Client / PostgreSQL adapter |         7.10.0\* | Typed database access through the `pg` driver adapter.                               |
| PostgreSQL driver (`pg`)           |         8.23.1\* | PostgreSQL connections used by Prisma's adapter.                                     |
| Supabase JS                        |        2.118.0\* | Supabase Auth client.                                                                |
| Supabase SSR                       |         0.12.7\* | Server/client authentication cookies and session integration.                        |
| `@google/genai`                    |          3.9.0\* | Official Google GenAI JavaScript SDK, used through the Interactions API.             |
| Node.js test runner                |    Node built-in | Unit tests in `tests/*.test.mjs`.                                                    |
| ESLint                             |         9.39.5\* | Linting via the Next.js ESLint configuration.                                        |

`*` The exact version is the currently locked/resolved version; `package.json` declares a compatible range for this package.

There is no charting, icon, animation, or component-library dependency. Charts are rendered as SVG; motion and icons use CSS/native markup.

## Architecture

FinTrack uses the Next.js App Router. Pages and database services are primarily server-rendered. Small Client Components handle interactions that need browser state, such as pending form feedback, password visibility, export downloads, and the mobile navigation menu.

A typical transaction write follows this path:

1. A user submits a Server Action-backed form.
2. The action reads the current Supabase user and validates form data.
3. The service receives the authenticated user's ID from server code, checks the owned category and applies owner-scoped database operations.
4. Prisma writes to PostgreSQL; a database uniqueness key makes transaction creation idempotent for repeated form submissions.
5. The action revalidates relevant pages or redirects to the resulting page.

Supabase Auth provides identity and session verification. The application's financial data is stored in PostgreSQL and accessed by Prisma through `@prisma/adapter-pg`; the app does not use Supabase Data API mutations for financial records. `proxy.ts` refreshes Supabase cookies and adds a per-request Content Security Policy nonce. `lib/auth/session.ts` verifies identity server-side, and protected page/action/service code scopes records to that identity.

Reports, recurring scheduler work, and data exports use Route Handlers. Reusable business rules live in plain JavaScript modules with `.d.mts` declarations where appropriate, allowing the Node test runner to exercise exact calculations without rendering the app.

## Project structure

```text
fintrack/
├── app/
│   ├── actions/                 # Server Actions for auth, budgets, goals, recurring, transactions
│   ├── api/
│   │   ├── cron/recurring/      # Optional secret-protected due-occurrence endpoint
│   │   └── dashboard/           # Authenticated report and personal-data export endpoints
│   ├── auth/callback/           # Supabase PKCE and email-token callback
│   ├── dashboard/               # Protected dashboard and finance pages
│   │   ├── budgets/             # Budget list, detail, create, edit, delete
│   │   ├── categories/          # Category manager
│   │   ├── goals/               # Savings goal list, detail, create, edit
│   │   ├── recurring/           # Recurring rules, occurrences, create, edit
│   │   ├── reports/             # Reports and SVG charts
│   │   ├── settings/            # Settings and data export pages
│   │   └── transactions/        # Transaction list, detail, create, edit, delete
│   ├── login/                    # Public sign-in page
├── register/                 # Public registration page
│   ├── forgot-password/          # Password recovery request
│   ├── reset-password/           # Verified recovery flow
│   ├── *.css                    # Global and feature stylesheets
│   ├── layout.tsx               # Root layout, metadata, self-hosted fonts
│   └── page.tsx                 # Public landing page
├── components/                  # Shared auth, dashboard, finance, and settings UI
├── lib/
│   ├── auth/                    # Session checks and safe redirects
│   ├── budgets/                 # Budget validation, queries, calculations, services
│   ├── exports/                 # Personal data export rules, queries, rate limits
│   ├── finance/                 # Exact money, date, and finance-user helpers
│   ├── goals/                   # Savings-goal validation, rules, and service
│   ├── profile/                 # Profile synchronization and update service
│   ├── recurring/               # Schedule rules and occurrence services
│   ├── reports/                 # Report periods, aggregations, CSV generation
│   ├── security/                # CSP construction
│   ├── supabase/                # Supabase browser/server clients and proxy helper
│   ├── transactions/            # Transaction/category rules, queries, services
│   └── validation/              # Auth and profile validation
├── prisma/
│   ├── migrations/              # Committed PostgreSQL migration history
│   ├── schema.prisma            # Prisma data model
│   └── migration_lock.toml
├── tests/                       # Node test-runner suites
├── generated/prisma/            # Generated Prisma Client (not committed)
├── public/                      # Static assets
├── proxy.ts                     # Next.js request/session proxy entry point
├── prisma.config.ts             # Prisma schema, migration, and DB URL config
├── next.config.ts               # Next.js and security-header configuration
├── postcss.config.mjs           # Tailwind/PostCSS setup
├── package.json / package-lock.json
├── .env.example                 # Safe environment-variable template
├── .gitignore
└── README.md
```

## Prerequisites

- Git.
- Node.js **20.19+**, **22.12+**, or **24+**. These supported release lines satisfy the Prisma 7 and Next.js runtime constraints represented by the current lockfile. The repository does not pin Node with `.nvmrc` or a `package.json` `engines` field.
- npm and the committed `package-lock.json`.
- A Supabase project for authentication and PostgreSQL-backed financial features.
- A development database role permitted to apply the committed migrations.

A local PostgreSQL installation is not required when using the Supabase database. No database connection is needed to install dependencies or generate Prisma Client.

## Environment variables

Copy `.env.example` to `.env.local` and fill in the values appropriate for your own Supabase project. Do not share or commit `.env.local`.

| Variable                               | Required                                 | Exposure                        | Purpose                                                                                                                                                                     |
| -------------------------------------- | ---------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Yes for Auth                             | Public                          | Supabase project URL used by browser and server clients and CSP `connect-src`. HTTPS is required outside localhost.                                                         |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes for Auth                             | Public                          | Supabase publishable key or legacy anon key. Never use a service-role or secret key here.                                                                                   |
| `DATABASE_URL`                         | Yes for financial database access        | Server-only secret              | PostgreSQL runtime connection used by Prisma's `pg` adapter.                                                                                                                |
| `DIRECT_URL`                           | Yes for Prisma migration/status commands | Server-only secret              | Direct PostgreSQL connection used by Prisma CLI.                                                                                                                            |
| `SHADOW_DATABASE_URL`                  | Optional                                 | Server-only secret              | Separate shadow database for `prisma migrate dev` if the configured role cannot create a temporary database. Never use the main database as the shadow database.            |
| `APP_URL`                              | Required in production; optional locally | Public origin, not a credential | Origin used to build email confirmation and password recovery callbacks. Local development defaults to `http://localhost:3000`. Production must use the app's HTTPS origin. |
| `RECURRING_JOB_SECRET`                 | Only for an external scheduler           | Server-only secret              | Bearer credential for `POST /api/cron/recurring`; must be at least 32 characters. No scheduler is configured by this repository.                                            |
| `GEMINI_API_KEY`                       | Yes to use FinTrack AI                   | Server-only secret              | API key created in Google AI Studio. Never add a `NEXT_PUBLIC_` prefix.                                                                                                     |
| `GEMINI_MODEL`                         | Yes to use FinTrack AI                   | Server-only configuration       | Gemini text model ID enabled for your project (for example, `gemini-2.5-flash-lite`). Model availability and quotas can change.                                             |
| `GEMINI_PAID_TIER_CONFIRMED`           | Yes to use FinTrack AI                   | Server-only deployment flag     | Set to `true` only when the Gemini API project has an active Cloud Billing account and uses Paid Services. Unpaid quota is blocked for financial data.                      |

`DATABASE_URL`, `DIRECT_URL`, and `SHADOW_DATABASE_URL` must be PostgreSQL connection URLs. Use the Supabase-provided runtime/pooler URL where suitable for the host and a direct connection for Prisma CLI migrations. Keep passwords URL-encoded as required by the connection URL format. `prisma.config.ts` loads `.env.local` and `.env`; Next.js loads `.env.local` during local development.

The `NEXT_PUBLIC_` prefix exposes the Supabase URL and publishable key to the browser. These are intended public configuration values; database URLs, passwords, job secrets, Gemini keys, and privileged Supabase keys must remain server-side. `.gitignore` excludes `.env*` and explicitly allows `.env.example`.

### Configure Gemini for local development

1. Open [Google AI Studio API keys](https://aistudio.google.com/apikey), select or create a Google Cloud project, and create an API key. Keep it private.
2. Because FinTrack sends personal financial information, use a Gemini API project with an active Cloud Billing account (Paid Services). Google's current terms say not to submit sensitive, confidential, or personal information to unpaid Gemini API services. Free-tier quota is therefore not supported for this feature.
3. In `.env.local`, set `GEMINI_API_KEY` to the key, `GEMINI_MODEL` to a text-generation model enabled for the Interactions API (currently `gemini-2.5-flash-lite` is listed as supported), and `GEMINI_PAID_TIER_CONFIRMED=true` only after verifying that active billing is attached. Restart `npm run dev`, sign in, open **AI Assistant**, review the privacy notice, and explicitly accept before sending a question.

Google's [Gemini API terms](https://ai.google.dev/gemini-api/terms) say unpaid-service prompts and responses may be used to improve Google products and may be read or processed by human reviewers, and explicitly say not to submit sensitive, confidential, or personal information. FinTrack's personal financial context is not sent through unpaid quota. For Paid Services, Google says prompts and responses are not used to improve products, though they may be retained for a limited time for safety, security, and legal requirements. Confirm the current terms, eligible regions, model access, and project tier before deployment. Google imposes model/project-specific quotas; inspect the current values in [AI Studio rate limits](https://aistudio.google.com/rate-limit). FinTrack also applies its own per-account limit of 10 requests per 15 minutes.

## Run FinTrack locally

### 1. Clone and install

The configured Git remote for this project is `https://github.com/habibullahsirat/Finance-Tracker.git`:

```bash
git clone https://github.com/habibullahsirat/Finance-Tracker.git
cd Finance-Tracker
npm ci
```

`npm ci` installs the versions recorded in `package-lock.json`. Its `postinstall` script generates Prisma Client into `generated/prisma/`.

### 2. Configure Supabase and local environment

Create a Supabase project, then copy the safe template:

```bash
cp .env.example .env.local
```

From Supabase project settings, obtain the project URL and publishable key for the two `NEXT_PUBLIC_SUPABASE_*` variables. Copy PostgreSQL connection strings for `DATABASE_URL` and `DIRECT_URL` from the Supabase database connection settings. Keep these private. `APP_URL` can remain `http://localhost:3000` for local development. Set `SHADOW_DATABASE_URL` only if required for development migrations and point it to a separate disposable database. Leave `RECURRING_JOB_SECRET` unset unless you are configuring an external scheduler.

In Supabase Authentication URL Configuration, allow the local callback `http://localhost:3000/auth/callback`; add the corresponding HTTPS callback for a deployment. Keep the Site URL consistent with `APP_URL`. Email confirmation and recovery must be configured to redirect to the app callback. Confirm the email templates and allowed redirect URLs if provider links fail.

### 3. Validate and apply the database migrations

First validate the schema and generate the local client:

```bash
npm run db:validate
npm run db:generate
```

After setting `DIRECT_URL` and `DATABASE_URL`, inspect migration status and apply the committed migration history to the intended development database:

```bash
npm run db:status
npm run db:deploy
npm run db:status
```

`db:deploy` applies committed migrations and does not require a shadow database. These migrations create or update database tables. Confirm the target project and take an appropriate backup before applying migrations to important data. Do not run reset commands against a shared or production database.

### 4. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Stop the server with `Ctrl+C` in its terminal. If that port is occupied, use `npm run dev -- --port 3001` and open the printed local URL.

Register an account, confirm it through the configured email callback if confirmation is enabled, then sign in. Create a category if needed and record a transaction to populate the dashboard. Check both browser and terminal output if a page or database request fails.

### 5. Make a production build locally

```bash
npm run build
npm run start
```

`npm run start` serves the build created by `npm run build`. Set production environment variables and `APP_URL` before starting a deployed instance.

## Commands

| Command                                         | Purpose and effects                                                                                                                                                                                      |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                                        | Reproducibly installs locked dependencies and runs the Prisma generation `postinstall` hook.                                                                                                             |
| `npm run dev`                                   | Starts Next.js development mode with Webpack. Use `-- --port <port>` to choose another port.                                                                                                             |
| `npm run build`                                 | Creates an optimized Next.js production build.                                                                                                                                                           |
| `npm run start`                                 | Serves a previously built application.                                                                                                                                                                   |
| `npm run lint`                                  | Runs ESLint.                                                                                                                                                                                             |
| `npm run typecheck`                             | Runs `tsc --noEmit`; does not emit JavaScript.                                                                                                                                                           |
| `npm test`                                      | Runs all `tests/*.test.mjs` files with Node's built-in test runner.                                                                                                                                      |
| `npm run test:finance`                          | Runs finance/money and budget-rule tests.                                                                                                                                                                |
| `npm run test:budgets`                          | Runs budget service/rule tests.                                                                                                                                                                          |
| `npm run test:recurring`                        | Runs recurring schedule rule tests.                                                                                                                                                                      |
| `npm run test:reports`                          | Runs report period, calculation, and CSV tests.                                                                                                                                                          |
| `npm run db:validate`                           | Validates `prisma/schema.prisma`; does not apply migrations.                                                                                                                                             |
| `npm run db:generate`                           | Generates Prisma Client into `generated/prisma/`; does not apply migrations.                                                                                                                             |
| `npm run db:status`                             | Checks migration state against the configured database. Requires Prisma connection configuration.                                                                                                        |
| `npm run db:deploy`                             | Applies pending committed migrations to the configured database. This changes database schema. Review target and migration files first.                                                                  |
| `npm run db:migrate -- --name <migration_name>` | Development workflow that creates a migration from schema changes and applies it. Requires a development database and may require a separate shadow database. Do not use this for production deployment. |

There is no configured seed command, formatter command, database reset command, or dedicated goal/export test script. Savings-goal, export, security-header, and settings rule tests run through `npm test`.

## Routes

### Pages

| Route                                                                                                                                   | Purpose                                                                                           | Access                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `/`                                                                                                                                     | Public product landing page.                                                                      | Public                                                        |
| `/login`, `/register`                                                                                                                   | Sign-in and registration.                                                                         | Public; authenticated users are redirected.                   |
| `/forgot-password`, `/reset-password`                                                                                                   | Request and complete a password reset.                                                            | Public request page; reset requires a verified recovery flow. |
| `/auth/callback`                                                                                                                        | Completes Supabase PKCE or supported email-token verification and returns to an allowed app path. | Public callback with provider verification material           |
| `/dashboard`                                                                                                                            | Current-month summary, budgets, recurring expectations, goals, and recent activity.               | Authenticated                                                 |
| `/dashboard/transactions`                                                                                                               | Searchable/filterable transaction list.                                                           | Authenticated                                                 |
| `/dashboard/transactions/new`                                                                                                           | Create a transaction.                                                                             | Authenticated                                                 |
| `/dashboard/transactions/[transactionId]`                                                                                               | Inspect an owned transaction.                                                                     | Authenticated; ownership checked                              |
| `/dashboard/transactions/[transactionId]/edit`, `/delete`                                                                               | Edit or confirm deletion of an owned transaction.                                                 | Authenticated; ownership checked                              |
| `/dashboard/categories`                                                                                                                 | Manage owned transaction categories.                                                              | Authenticated                                                 |
| `/dashboard/budgets`                                                                                                                    | Filtered budget list and spending status.                                                         | Authenticated                                                 |
| `/dashboard/budgets/new`, `/dashboard/budgets/[budgetId]`, `/dashboard/budgets/[budgetId]/edit`, `/dashboard/budgets/[budgetId]/delete` | Create, inspect, edit, or confirm deletion of a budget.                                           | Authenticated; ownership checked                              |
| `/dashboard/recurring`                                                                                                                  | Schedules and due occurrences.                                                                    | Authenticated                                                 |
| `/dashboard/recurring/new`, `/dashboard/recurring/[ruleId]`, `/dashboard/recurring/[ruleId]/edit`                                       | Create, inspect, and edit recurring rules.                                                        | Authenticated; ownership checked                              |
| `/dashboard/reports`                                                                                                                    | Financial reports, comparisons, charts, and report CSV link.                                      | Authenticated                                                 |
| `/dashboard/goals`                                                                                                                      | Filter and view savings goals.                                                                    | Authenticated                                                 |
| `/dashboard/goals/new`, `/dashboard/goals/[goalId]`, `/dashboard/goals/[goalId]/edit`                                                   | Create, inspect, update, and record goal activity.                                                | Authenticated; ownership checked                              |
| `/dashboard/profile`, `/dashboard/security`, `/dashboard/settings`, `/dashboard/settings/data`                                          | Profile, password security, preferences information, and exports.                                 | Authenticated                                                 |

### Route Handlers

| Endpoint                         | Method | Purpose and access                                                                                                                   |
| -------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `/api/dashboard/reports/export`  | `GET`  | Downloads filtered report CSV; requires a verified signed-in user.                                                                   |
| `/api/dashboard/settings/export` | `GET`  | Downloads personal JSON or allowlisted CSV data; requires a verified signed-in user.                                                 |
| `/api/cron/recurring`            | `POST` | Prepares due occurrence rows; requires `Authorization: Bearer <RECURRING_JOB_SECRET>`. Returns 503 if no valid secret is configured. |

Server Actions are form mutation handlers, not public URL endpoints. Internal `lib/` services are not public routes.

## Database overview

The app uses PostgreSQL through Prisma. The Prisma schema is `prisma/schema.prisma`; committed SQL migrations live in `prisma/migrations/`. Prisma Client is generated locally to `generated/prisma/` and is not committed.

Major models and relationships:

- `Profile` is keyed by the Supabase Auth user UUID and owns a user's finance data.
- `Category` belongs to a profile and is referenced by transactions, category budgets, and recurring rules.
- `Transaction` belongs to a profile and category; a recorded recurring occurrence can be linked to one transaction.
- `Budget` belongs to a profile and can optionally refer to a category.
- `RecurringRule` belongs to a profile and category and has many `RecurringOccurrence` history rows.
- `SavingsGoal` belongs to a profile and has `SavingsGoalActivity` ledger rows.
- `ExportRateLimitBucket` stores per-account counters for shared export throttling.

```mermaid
erDiagram
    PROFILE ||--o{ CATEGORY : owns
    PROFILE ||--o{ TRANSACTION : records
    PROFILE ||--o{ BUDGET : plans
    PROFILE ||--o{ RECURRING_RULE : schedules
    PROFILE ||--o{ RECURRING_OCCURRENCE : tracks
    PROFILE ||--o{ SAVINGS_GOAL : plans
    PROFILE ||--o{ SAVINGS_GOAL_ACTIVITY : records
    PROFILE ||--o{ EXPORT_RATE_LIMIT_BUCKET : limits
    CATEGORY ||--o{ TRANSACTION : classifies
    CATEGORY |o--o{ BUDGET : scopes
    CATEGORY ||--o{ RECURRING_RULE : classifies
    RECURRING_RULE ||--o{ RECURRING_OCCURRENCE : generates
    RECURRING_OCCURRENCE |o--o| TRANSACTION : records_as
    SAVINGS_GOAL ||--o{ SAVINGS_GOAL_ACTIVITY : records
```

The diagram shows the primary product relationships, not every index, enum, constraint, or database policy. PostgreSQL constraints enforce amount/date/category relationships, idempotency keys, and owner-consistent foreign keys. Migration history is append-only; do not edit an already-applied migration to change a deployed schema.

The migration sequence currently includes project initialization, profiles/RLS, transactions/categories, budgets, recurring schedules, savings goals, goal idempotency, immutable goal activities, and production-readiness/export throttling. Run `npm run db:status` to check the target database; do not assume a different developer's database has these migrations applied.

Useful implementation references: [Prisma schema](prisma/schema.prisma), [migration history](prisma/migrations/), [Server Actions](app/actions/), [authentication/session helpers](lib/auth/), [environment template](.env.example), and [unit tests](tests/).

## Security and privacy

- Supabase Auth sessions use PKCE cookies managed by `@supabase/ssr`; server identity checks use Supabase's verified user API.
- Protected pages and mutations require an authenticated user. Services receive the user ID from server-side auth and use owner-scoped queries; user IDs supplied in forms are not treated as authorization.
- Validation is applied in server actions and service rules. Database foreign keys, unique constraints, and row locks protect key ownership, duplicate submission, and concurrent financial activity rules.
- Database URLs and scheduler credentials are server-only. Public Supabase configuration uses a publishable or anon key, never a privileged key.
- Migrations configure row-level security and grants for Supabase Data API access: profiles have owner-scoped policies, while financial tables grant authenticated clients read access only. Financial writes go through the server. The application uses Prisma over a separate PostgreSQL connection; its queries explicitly scope by owner and do not assume RLS is a second authorization layer for a privileged database role. Use a least-privileged runtime database role when deploying.
- A per-request nonce-based CSP and standard headers are configured. Production adds HSTS. The CSP currently permits inline styles because category colors are rendered with style attributes; dev allows `unsafe-eval` for framework tooling.
- Personal exports are authenticated, owner-scoped, sent with private no-store headers, and rate-limited to 10 requests per account per 15-minute window across report and personal-data exports. JSON archives are limited to 50,000 total rows; a CSV dataset is limited to 100,000 rows. CSV values are escaped and formula-like values neutralized.
- FinTrack AI uses the official `@google/genai` SDK on the server. The API verifies Supabase identity, requires a paid-tier deployment confirmation and an explicit consent cookie, rate-limits accounts using PostgreSQL, bounds request/history sizes, and sends only question-relevant calculated aggregates/category labels and limited upcoming schedule amounts to Gemini. It does not send email, user IDs, descriptions, credentials, or raw transaction history. Chat is not persisted by FinTrack; Google processes prompts under the selected API tier's data terms.
- Email address changes and account deletion are not implemented. Supabase remains the source of truth for login email; deletion needs a deliberate Auth Admin and data-retention workflow.

This documentation does not claim a security audit, regulatory compliance, or a deployed production environment. Never commit `.env.local`, credentials, tokens, database URLs, or real financial data. Do not paste secrets into issues or logs.

## Testing and quality checks

Tests use Node's built-in `node:test` runner. They cover exact-money and date rules, transaction/category policies, budget behavior, recurrence dates, report periods and comparisons, CSV safety, savings-goal ledger rules, export request handling, CSP helpers, and profile validation. They do not constitute end-to-end browser or authenticated database integration tests.

Run the standard checks:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

The tests are self-contained and do not require a database or authenticated Supabase session. Live authentication, multi-user isolation, email delivery, exports against real rows, and database mutation workflows require a configured Supabase project and should be verified separately before release.

## Troubleshooting

### Missing Supabase configuration

Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Use the publishable or legacy anon key, not a service-role/secret key. To use AI, also add `GEMINI_API_KEY` and `GEMINI_MODEL` using the local setup steps above. Restart the dev server after changing environment variables.

### Database connection or migration error

Check that `DATABASE_URL` is the runtime PostgreSQL URL and `DIRECT_URL` is a direct PostgreSQL URL reachable by Prisma CLI. Verify the host, port, username, password URL encoding, network access, and database availability without sharing the URL. `npm run db:status` checks the configured database; `npm run db:deploy` applies committed migrations. If `prisma migrate dev` cannot create a shadow database, configure `SHADOW_DATABASE_URL` to a separate disposable database, never the primary database.

### Prisma Client cannot be imported

Run `npm run db:generate`. `npm ci` also runs client generation via `postinstall`. Generated code is under the ignored `generated/prisma/` directory.

### Auth confirmation or password recovery link fails

Check Supabase Authentication URL Configuration. The app origin in `APP_URL` must match the origin where the browser opens the link, and the matching `/auth/callback` URL must be on the allowed redirect list. Email templates must preserve the Supabase redirect/token parameters. Recovery can require opening the link in the same browser that requested it because the flow uses a PKCE verifier cookie.

### Port is already in use

Start with another port: `npm run dev -- --port 3001`. Use the URL printed by Next.js.

### Production build or type errors

Run `npm run typecheck`, `npm run lint`, and `npm run build` separately and inspect the first error in the terminal output. Do not disable checks or reset the database to work around an application error.

## Contributing

Contributions should preserve financial integrity, authenticated ownership checks, and existing data semantics.

1. Fork or clone the repository and create a focused branch.
2. Install dependencies and configure a separate development Supabase project/database.
3. Make a narrowly scoped change; add or update rule tests for financial behavior.
4. Run type-checking, lint, tests, and a production build.
5. Review the diff for secrets, generated output, and unrelated changes.
6. Update this README when behavior, setup, environment variables, or commands change.
7. Open a pull request describing the change and the checks actually run.

Example branch and review commands:

```bash
git checkout -b feature/your-change
git status
git diff
```

No separate formatter or formal contribution policy is configured in the repository.

## Deployment notes

The repository contains a Next.js production build/start workflow, but no Dockerfile, hosting-provider configuration, or CI/CD workflow. A Node.js host that supports the Next.js server is required; a specific vendor is not prescribed.

Before deployment:

1. Create a production Supabase project and configure HTTPS callback/redirect URLs.
2. Set the environment variables in the host's secret/configuration manager. Use a least-privileged PostgreSQL runtime role for `DATABASE_URL`; do not expose `DATABASE_URL`, `DIRECT_URL`, or `RECURRING_JOB_SECRET` to the browser.
3. Back up the database and apply committed migrations using `npm run db:status`, review the migration set, `npm run db:deploy`, then `npm run db:status` again.
4. Build and start with `npm run build` and `npm run start` (or the host's equivalent Next.js server workflow).
5. Verify authentication callbacks, protected routes, owner isolation, transaction and goal workflows, email delivery, exports, and response headers in the deployed environment.
6. Configure external monitoring and backups/PITR with the chosen provider. This repository does not configure or verify either service.

### Vercel Gemini configuration

In the Vercel project, open **Settings → Environment Variables**. Add `GEMINI_API_KEY` as a sensitive server-side value, `GEMINI_MODEL` as a server-side value (for example, `gemini-2.5-flash-lite`), and `GEMINI_PAID_TIER_CONFIRMED=true` only after verifying the API project has an active Cloud Billing account. Select intended Production, Preview, and/or Development environments, save, then create a new deployment. Do not prefix these names with `NEXT_PUBLIC_`; never put the key in source control. Create the key in [Google AI Studio](https://aistudio.google.com/apikey). Unpaid Gemini quota is blocked for financial context. Apply the additive rate-limit migration using the normal reviewed database deployment process before enabling the assistant. No deployment is performed by this change.

The per-request nonce CSP means route HTML and script tags must remain compatible with the response nonce. Review any future third-party scripts, styles, or integrations against that policy. An optional scheduler can POST to `/api/cron/recurring` with a server-held `RECURRING_JOB_SECRET` of at least 32 characters; the repository does not configure a scheduler or guarantee when it runs.

## Roadmap and limitations

No verified product roadmap is configured. Potential future work, not current capabilities, could include additional currencies, import workflows, account deletion with retention handling, or browser-level end-to-end tests. FinTrack currently has no bank integration, transaction import, transfer type, PDF export, recurring budget, external alert service, or user-selectable time zone/currency.

## License and contact

No `LICENSE` file is present in the repository, so the project does not currently specify a license. Do not assume that public visibility grants reuse rights. The configured repository remote is [Finance-Tracker](https://github.com/habibullahsirat/Finance-Tracker). No maintainer email or separate support channel is configured here; use the repository's issue or discussion features if they are enabled.
