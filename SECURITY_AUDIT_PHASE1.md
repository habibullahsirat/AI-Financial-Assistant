# FinTrack Phase 1 Security and Production Readiness Audit

Audit date: 2026-12-12. This report distinguishes source inspection, automated checks, external facts, and infrastructure that could not be verified. No secrets or connection values are included.

## 1. Executive summary

**Overall readiness: Not ready for production.** Source review found sensible server-side identity checks, owner-scoped financial services, bounded requests, explicit consent, and an application-level Gemini paid-services gate. This audit patched the installed Next.js security release, added same-origin enforcement to AI mutations, and corrected the quota cleanup ordering. The production build, typecheck, lint, and focused tests pass.

Production remains blocked by unresolved high severity Prisma/Effect advisories in production dependencies, no independently verified paid Gemini billing configuration, no test/staging database to verify the migration or account isolation, and no Vercel project/CLI access. Do not deploy the AI feature until these are resolved and externally verified.

## 2. Git diff and architecture review

### Repository state

- Branch `main`, at `068a4ef`; latest commits are `068a4ef Update README.md` and `185f19a Project initiated.`
- The initial worktree contained one user change in `package-lock.json`: `@types/react-dom` changed from `dev: true` to `devOptional: true`. That was retained while npm updated the lockfile.
- AI implementation and its migration are already in the base commit, so the initial Git diff did not show them. There is no earlier Phase 1 commit available in local history for comparison.
- No staged changes or initial untracked files were present. Current changes are listed below and do not include `AGENTS.md`.

### File and area findings

| File/area | Finding | Severity | Evidence | Required action |
|---|---|---|---|---|
| `app/api/ai/chat/route.ts` | Verified Supabase identity is used; client-supplied context/IDs are rejected; history/body sizes are bounded; nonfinancial prompts avoid Gemini; paid gate, consent, DB quota precede provider; private no-store errors | Informational | Source inspection; 401 when no verified user; max body validation and 1,200-character message limits | Keep gates and limits; provider-call conditions need mocked route/integration testing |
| `app/api/ai/chat/route.ts` | Cookie-authenticated mutation had no same-origin check | Medium, fixed | Added Origin comparison when header is supplied; mismatches and malformed values return 403 | Keep same-origin enforcement; deployment proxy origin behavior merits staging verification |
| `app/api/ai/consent/route.ts` | Consent cookie is HttpOnly, Secure in production, SameSite Strict, path `/`, and one-year; withdrawal deletes it | Medium, fixed | Route source; endpoint now requires a matching Origin and refuses absent/null Origin | Keep route behavior and verify in browser/staging |
| `lib/ai/financial-context.ts` | Context uses server user ID and existing report/budget/goal/recurring services; limits categories/goals/schedules; excludes descriptions, email, user ID and raw transactions; uses decimal-formatted values | Informational | Inspected helper and underlying report/budget/goal/recurring query scopes | Exercise two-user cases on a confirmed staging DB |
| `lib/reports/service.ts`, `lib/budgets/service.ts`, `lib/goals/service.ts`, `lib/recurring/service.ts` | Queries inspected use explicit `userId` scopes; SQL joins include owner equality; money aggregates use Prisma Decimal | Informational | Source inspection | Database integration proof remains blocked |
| `lib/ai/gemini.ts`, `lib/ai/config.mjs`, `lib/ai/prompts.ts` | Official SDK, server-only module, validated model, 20-second timeout, one attempt, `store: false`, no database tools; paid flag is required in config | Informational | Source inspection and config tests | Google billing is not independently verified; keep flag false until verified |
| `lib/ai/rate-limit.ts` | Atomic `INSERT .. ON CONFLICT .. DO UPDATE` cap is shared across instances; migration key is per user/window. Cleanup originally ran before upsert and could race with a concurrent upsert; cleanup is now after a successful allow decision and best effort. Quota upsert errors still throw and route fails closed | Medium, fixed | SQL and migration inspection | Run concurrency tests against staging; schedule/monitor cleanup or retain best-effort-on-traffic behavior |
| `prisma/migrations/20261211200000_ai_rate_limit/migration.sql` | Additive table only, composite PK, hit-count check, cascading profile FK, RLS enabled and Data API grants revoked; not represented as a Prisma schema model | Informational | Migration SQL and schema inspection | Apply only via reviewed migration deploy to staging first; do not alter prior migrations |
| `components/ai/ai-assistant.tsx`, `app/dashboard/ai-assistant/page.tsx` | UI explains data sent, Google processing/tier and withdrawal; consent initial state reflects cookie; chat remains client-memory only | Low | Source inspection | Browser check pending; stale open tabs may continue displaying consent after another tab withdraws, but API rejects subsequent requests because cookie is removed |
| `README.md`, `.env.example` | README describes paid-tier requirement and personal-data minimization; template defaults paid flag false | Informational | Read source; never read `.env.local` values | Require project/billing verification before changing flag |

### Files changed by this audit

- `app/api/ai/chat/route.ts`, `app/api/ai/consent/route.ts`: Origin checks.
- `lib/ai/origin.mjs`, `lib/ai/origin.d.mts`: reusable same-origin validation.
- `lib/ai/rate-limit.ts`: quota-safe cleanup ordering.
- `tests/ai-validation.test.mjs`: origin predicate cases.
- `package.json`, `package-lock.json`: Next security patch and transitive cross-spawn patch. The pre-existing lockfile edit was preserved.
- This report: `SECURITY_AUDIT_PHASE1.md`.

## 3. Next.js and dependency security

### Next.js advisory

Installed `next@16.4.3` was affected by seven moderate advisories published Nov. 3, 2026, covering root-param/cache information disclosure, binary-argument cache isolation/poisoning, SVG image optimization validation, Edge response header cookie exposure, forwarded-response injection/disclosure, and Cache Components fallback shell poisoning. Representative identifiers include GHSA-mfr8-8qww-v76h, GHSA-rhh4-g77r-r9qj, GHSA-f3mh-rxg3-f5g2, and GHSA-pc58-hwjq-p385. Their described exploit conditions are not present in the inspected app (no `use cache` functions, no image optimizer configuration or response-forwarding helper, and no Edge API route); nevertheless, the package was vulnerable and the cookie advisory has relevance to cookie-setting handlers on Edge.

Official advisories list 16.4.5 as patched for these findings. `next` and `eslint-config-next` are now pinned together at 16.4.5. This is a patch update within Next 16. The subsequent production build succeeded.

Sources: [Next.js root-param disclosure advisory](https://github.com/vercel/next.js/security/advisories/GHSA-mfr8-8qww-v76h), [binary cache advisory](https://github.com/vercel/next.js/security/advisories/GHSA-rhh4-g77r-r9qj), [Next.js release advisory list](https://github.com/vercel/next.js/security/advisories?state=published), [Edge cookie advisory](https://github.com/advisories/GHSA-f3mh-rxg3-f5g2).

### npm findings

Before remediation: 12 total (8 moderate, 3 high, 1 critical); production-only audit reported 5. After remediation: 10 total (7 moderate, 3 high); production-only reports 3 high. npm audit exits nonzero.

| Package(s) | Path / nature | Severity | Production? | Outcome / action |
|---|---|---:|---|---|
| `next` | Direct dependency, affected 16.4.3 | Moderate | Yes | Updated to 16.4.5, patched per official advisories |
| `cross-spawn` | Transitive through `eslint` and Prisma dev tooling; Windows batch command/argument injection advisories GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f | Critical | Included in npm production tree because the dependency graph contains Prisma CLI/tooling; not imported by app runtime | Updated with compatible `npm update cross-spawn` to 7.1.2; no longer reported |
| `@prisma/config`, `effect`, `prisma` | Prisma 7.10.1 -> `@prisma/config@7.10.1` -> `effect@3.20.0`; Effect ReDoS GHSA-7589-6fvf-x4pw / CVE-2026-121707, fixed upstream in Effect 3.22.1 | High | Yes, per npm omit-dev report | Unchanged. npm proposes Prisma 6.12.0, a major downgrade incompatible with this Prisma 7 application. No compatible Prisma 7 fix was established from this audit; Prisma tooling dependency is not used as an application request parser. Upgrade Prisma when vendor publishes a compatible patched release, or obtain vendor guidance before pinning an override |
| `@typescript-eslint/*`, `typescript-eslint`, `minimatch` | Dev lint dependency family; advisories GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4 | Moderate | No | Lock has `typescript-eslint@8.72.1` and nested `minimatch@10.2.6`, beyond reported vulnerable bounds, although npm still lists the family due audit metadata/path resolution. Confirm with npm audit after registry metadata catches up |

Recommended patched versions observed: `cross-spawn` 7.1.0+ (installed 7.1.2); `effect` 3.22.1+; `minimatch` 11.0.8+ for both listed advisories. Avoid `npm audit fix --force`: its Prisma recommendation downgrades major versions.

## 4. Database and isolation verification

- **Target classification:** No test/staging DB established. Database URL environment variable names are unset in the process; values were not read or printed. `.env.example` contains empty placeholders. No migration command was run.
- **Migration status:** Unverified. The AI migration is additive and the source-level table review found expected owner FK, per-user/window key, 0–10 check, RLS and revoked public/anon/authenticated grants. The existing Prisma schema does not model this raw SQL table, consistent with direct SQL usage.
- **Isolation tests:** Blocked. No staging database or two test accounts were available. No test records were created. Source inspection found user scoping in called services, but this is not equivalent to runtime proof.
- **Concurrency:** SQL upsert is atomic and backed by a composite unique key; the cleanup race was corrected. Actual concurrent request behavior and DB-error handling need staging proof.

Exact staging procedure:

1. Provision a disposable Supabase project/database explicitly labeled staging/test. Do not reuse production credentials.
2. Put only that target's runtime and direct database URLs into a temporary local environment file ignored by Git; verify its Supabase project name in the dashboard before running commands.
3. Run `npm run db:status`. Stop if the migration history is inconsistent or the target is not clearly the disposable staging project.
4. If and only if the migration is pending, run `npm run db:deploy`, then `npm run db:status` again. Inspect the `ai_rate_limit_buckets` table, PK, check, FK, RLS and grants in the staging SQL editor.
5. Create two synthetic test accounts and minimal distinct transaction/category/budget/goal/recurring records. Exercise AI context for each through authenticated staging sessions and verify no cross-owner values. Test changed client fields, unauthenticated calls, absent/withdrawn consent, 11 parallel/rapid requests per user, and provider call count with Gemini mocked.
6. Delete synthetic accounts/data only through the disposable project after retaining test results. Never run these steps against production.

## 5. Vercel configuration verification

No Vercel CLI was found, `.vercel/project.json` is absent, and no linked deployment metadata was available. No environment values were read.

| Variable | Local process | Vercel Production / Preview / Development |
|---|---|---|
| `GEMINI_API_KEY` | Unset | Unverified |
| `GEMINI_MODEL` | Unset | Unverified |
| `GEMINI_PAID_TIER_CONFIRMED` | Unset | Unverified |
| `NEXT_PUBLIC_SUPABASE_URL` | Unset | Unverified |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Unset | Unverified |
| `DATABASE_URL` | Unset | Unverified |
| `DIRECT_URL` | Unset | Unverified |
| `APP_URL` | Unset | Unverified |

Manual check: open Vercel Dashboard → intended project → Settings → Environment Variables. For each name above, record only whether it exists and which environments are selected. Do not reveal values in screenshots, logs, or reports. Confirm the Gemini key has no `NEXT_PUBLIC_` prefix, model is configured, and paid confirmation is not enabled until billing is independently confirmed. Open Deployments and record latest intended environment, status, commit, and whether it contains the reviewed source. Do not redeploy as part of this audit.

## 6. Gemini Paid Services enforcement

Source-level behavior and existing automated tests:

| Condition | Expected/result | Evidence |
|---|---|---|
| Missing API key | Block | `getGeminiConfig()` returns null; existing config test passes |
| Missing model | Block | Existing config test passes |
| Paid flag missing or false | Block | Strict `=== "true"` check; existing config test covers missing and valid true |
| Paid flag true with valid key/model | Continue past app config gate only | Existing config test; route still requires verified identity, consent, DB quota |
| Unauthenticated | 401, no context/provider call | Source inspection; not route-mocked in this audit |
| Consent absent/withdrawn | 428, no context/provider call | Cookie checked server-side; withdrawal clears cookie; route integration test not available |
| Rate limit exceeded | 429 before context/provider | Source ordering; DB-backed test blocked |
| Gemini quota exceeded/unavailable | Safe 429/503 | Provider error mapping source inspection; no live call |
| Invalid request | 400/413/415 before provider | Source inspection and validation tests |
| Client override of paid flag/context | Rejected | Validation rejects unknown body fields; server reads only environment config |

No bypass was identified in inspected code. No mocked route/provider matrix was implemented for every item, so several rows remain source-inspected rather than end-to-end verified. The app flag is not proof of Google Cloud Billing. A project owner must confirm the exact Google Cloud project has active billing and Gemini API Paid Services before setting `GEMINI_PAID_TIER_CONFIRMED=true`. Never infer this from API key existence.

## 7. Verification results

| Check | Result | Evidence/notes |
|---|---|---|
| Typecheck | Pass | `npm run typecheck`; initial stale type issue fixed by documented `npx --no-install next typegen` |
| Lint | Pass | `npm run lint` |
| AI tests | Pass, focused | 7 relevant tests after change; configuration, validation and Origin cases |
| Finance tests | Pass, focused | Money and budget rules included; combined focused run 17/17 |
| Isolation tests | Blocked | No confirmed staging DB/accounts |
| Migration tests | Blocked | No safe DB target; no migration command issued |
| npm audit | Fail with remaining findings | 10 total: 7 moderate (lint dependency family), 3 high (Prisma/Effect); production omit-dev: 3 high |
| Production build | Pass | `npm run build` using Next 16.4.5 / webpack |
| `git diff --check` | Pass | No whitespace errors |

## 8. Remaining action items

### Required before production

- Resolve Prisma 7.10.1 / Effect 3.20.0 high-severity audit path with a Prisma 7-compatible vendor release or explicit vendor-supported mitigation; do not downgrade blindly.
- Apply and verify the AI migration on a confirmed staging DB, then run multi-user and concurrent quota tests.
- Confirm active billing on the exact Google Cloud project and API tier before setting paid confirmation true.
- Verify Vercel environment names/scopes and deployment commit/status in the dashboard without exposing values.
- Perform browser verification of consent, withdrawal, retry and private-session behavior on staging.

### Recommended improvements

- Add mocked route-level tests proving provider invocation is impossible for each failed gate and safe for all provider failure cases.
- Add migration/integration coverage for cross-user access, concurrent quota attempts and injected database errors.
- Move old bucket cleanup to a scheduled database cleanup if the table volume warrants it; current best-effort cleanup occurs on allowed requests, so inactive users' old rows can persist.

### Optional future work

- Add an admin-visible deployment readiness check that reports missing AI configuration names without exposing values, while keeping Google billing confirmation a manual assertion.

## 9. Exact manual instructions

### Staging DB and migration

Follow the six staging steps in section 4. Verify the target by project name in Supabase before using Prisma; stop if the selected target cannot be positively classified as test/staging.

### Vercel

Follow section 5 from the Vercel dashboard. Inspect variable names/scopes and deployment metadata only; never reveal values and do not change configuration or deploy during this review.

### Gemini billing

1. Open Google Cloud Console and select the exact project that owns the Gemini API key used by the intended deployment.
2. Open Billing and confirm that project is linked to an active billing account.
3. Confirm the Gemini API usage is on Paid Services for that project; an AI Studio key alone is not evidence.
4. Only after this verification, set `GEMINI_PAID_TIER_CONFIRMED=true` in the intended Vercel environment. Keep it false/absent otherwise.
5. Do not paste keys, billing account numbers, or screenshots containing secret values into the audit record.

### Remaining dependency remediation

Keep Prisma on major 7. Ask Prisma/vendor support or check a later Prisma 7 release for a patched `@prisma/config`/`effect` dependency, update `prisma`, `@prisma/client`, and `@prisma/adapter-pg` as a compatible set, then rerun typecheck, lint, focused tests, build, and npm audits. Do not use the npm-suggested Prisma 6.12.0 downgrade or a dependency override without compatibility confirmation.
