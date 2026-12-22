# Backend security review and launch handoff

**Status: ready for staging validation; production launch is not signed off.**

Reviewed source: `mahrshiparmar024-dev/APEX_AHMEDABAD`, starting commit `7c4f0be85949ce2a3736f8b5162a3c766519e6b0`. The fixes are supplied as source and a patch, and are also applied to the active local checkout used by Chrome. They have not been pushed to GitHub or deployed to hosting. The owner confirmed that no staging deployment exists yet.

## Verified locally

| Check | Result |
| --- | --- |
| Automated suite | **208 passed, 0 failed, 0 skipped** |
| Existing tests before changes | 16 passed |
| Added tests | 192, including parameterized authorization and input cases |
| Database integration cases | 35, using PostgreSQL in PGlite |
| Direct route-handler cases | 54 |
| Other validation, workflow, and engine cases | 111, including the 16 existing cases |
| Countdown SSR/hydration regression cases | 8 |
| Chrome rendering follow-up | Desktop and mobile home/registration inspected; mobile menu works; no horizontal overflow in the mobile checks; no error/warning logs after reload |
| Production HTTP smoke checks | 9 of 9 passed; security headers also checked |
| TypeScript | Passed |
| ESLint | Passed with no warnings |
| Optimized Next.js production build | Passed |
| Dependency audit at handoff | 0 known vulnerabilities reported |
| Diff whitespace check | Passed |

Checks ran with Node **24.24.0** on Windows. CI is included for Node 24 on Ubuntu; the hosted workflow has not been run here. `TEST_CASES.csv` lists every automated case with a stable handoff ID, file, case name, and result. Vitest results and production smoke evidence accompany the delivery.

PGlite executes the migration chain, row policies, grants, triggers, transactions, and application RPCs against PostgreSQL. Tests provide small stand-ins for Supabase Auth and Storage schemas. The harness omits `pgcrypto` extension installation and publication changes, which are platform-specific. Calls submitted together in these tests share one embedded database connection; this is **not** a substitute for concurrency tests over several hosted database connections.

## Findings corrected

| ID | Priority | Problem found | Change |
| --- | --- | --- | --- |
| F01 | Critical | Privileged `SECURITY DEFINER` functions retained default client execution permissions | Browser/public execution revoked; mutation RPCs restricted to `service_role`; explicit search paths set |
| F02 | High | Direct browser database writes could bypass whole-roster and application checks | Sensitive table writes revoked from browser roles; server handlers enforce authorization and validation |
| F03 | High | Team status pages allowed unrelated staff to read private rosters | Owner, super-admin, and assigned college checks now apply |
| F04 | High | Public snapshots and raw Realtime rows could expose internal fields or draft content | Public projection strips private values, hides drafts and match-only notices; UI uses the projected endpoint |
| F05 | High | Registration saved team and players in separate writes | One transactional save validates ownership, deadline, active game, roster, consent, real uploaded documents, and duplicate players in the same game |
| F06 | High | Invalid or non-editable team IDs could silently create replacement teams | Explicit ownership and editable-state checks; no silent replacement |
| F07 | High | Captain actions could reopen finished matches or confirm nonexistent results | Check-in window and result-state checks; participant/approved-team checks; serialized database updates |
| F08 | High | Concurrent captain updates could overwrite each other's check-ins or confirmations | Match row locking and one transactional action RPC |
| F09 | High | Results accepted invalid scores, inconsistent winners, and stale confirmations | Bounded integers, participant/winner validation, locked result states, and confirmation reset on resubmission |
| F10 | High | Administrative actions could partially update dependent records | Transactional results, disputes, bracket replacement, seed swap, registration decisions, schedule changes, and team actions |
| F11 | High | Bracket regeneration could erase matches after play began | Server and database guards; corrections blocked once downstream play has started |
| F12 | High | Credential eligibility could survive a player replacement | Replacement clears the old document and verification flag |
| F13 | High | Production could use local demo state or in-memory rate-limit fallback | Demo persistence disabled in production; database-dependent APIs fail closed; distributed limiter errors deny requests |
| F14 | Medium | A string prefix alone was accepted as document ownership | Exact path validation, uploaded-object verification, and document-specific coordinator access |
| F15 | Medium | Forced password changes were enforced in dashboard navigation but not all APIs | API profile checks deny temporary-password accounts until password change completes |
| F16 | Medium | Captain OTP setup could overwrite an existing staff role | Profile creation ignores existing rows |
| F17 | Medium | Malformed JSON types reached unchecked type assertions | Runtime schemas, field bounds, action enums, bounded JSON reads, and correct boolean handling |
| F18 | Medium | Cross-origin cookie-authenticated mutations lacked a consistent guard | Origin/fetch-metadata checks, including uploads and logout; cron GET requires bearer authentication |
| F19 | Medium | CSV and calendar output accepted control syntax from user fields | Spreadsheet formula neutralization and ICS escaping |
| F20 | Medium | Private responses and files lacked consistent caching/security headers | No-store API responses, scoped attachment downloads, nosniff, framing restrictions, and production HSTS |
| F21 | Medium | An existing storage policy migration failed on an ambiguous `name` reference | Column references qualified; fresh migration chain exercised in tests |
| F22 | Medium | Database responses could silently truncate at the PostgREST row limit | Paginated state/snapshot reads with deterministic ordering and failure handling |
| F23 | Medium | One successful room email could mark a partially failed dispatch complete | Completion requires successful delivery to every currently eligible recipient |
| F24 | Medium | Authentication throttling depended only on caller-selected email keys | Additional address-level throttling |
| F25 | Correctness | Same-game tournaments reused the same match-code namespace | Generated codes include a tournament identifier |
| F27 | Frontend | Webpack had no Tailwind processor, leaving layout utilities absent | Shared PostCSS configuration restores the intended design |
| F28 | Frontend | Countdown read different times during SSR and initial hydration | Shared server clock snapshot, stable fallback, and eight regression tests |
| F26 | Tooling | Dependency peer mismatches and no standard test/release commands | Compatible development versions, explicit validation dependency, test/check commands, and CI |

The intended frontend layout, visual design, and form structure were preserved. The follow-up Chrome review identified missing Tailwind utilities under Webpack and a countdown hydration mismatch. Tailwind now uses PostCSS so Webpack and Turbopack can compile the styles, and live timers use a shared initial server timestamp. Changes visible to users concern permissions, validation, published data, and valid workflow transitions. Public live updates now refresh every eight seconds instead of subscribing to raw database row payloads.

## Apply the delivery

1. Review `backend-hardening.patch` against the starting commit, or use the supplied source ZIP. Merge through the repository owner's normal review process.
2. Use Node 24 and run `npm ci`, then `npm run check`.
3. Create a **separate staging Supabase project** and apply migrations in filename order. The historical `202612110002` correction is needed for fresh installs; the new `202612220001` through `202612220004` migrations contain the forward changes for existing projects. Back up an existing database before migrating it.
4. Review existing data for invalid results, stale public/private data, duplicate registrations, and any manually changed grants. Fix data conflicts explicitly before release.
5. Populate staging configuration from `.env.example`. Keep the service role key server-side. Use separate staging and production secrets. Load environment values using the deployment platform, or Node's `--env-file` support for local commands.
6. Run `npm run launch:check` in the configured deployment environment. This checks configuration shape; it does not contact services or validate migrations.
7. Complete every staging release gate below, then deploy the same reviewed code and migrations to production.

For an existing clone, use `git apply --check backend-hardening.patch` before applying the patch. The source archive excludes Git internals, dependencies, build products, local demo data, and environment files other than `.env.example`.

## Staging release gates — not executed

| Gate | Required verification |
| --- | --- |
| L01: Database migration | Apply the actual migration chain on hosted Supabase, including Storage policies, grants, and publication removal; inspect migration errors and the Supabase security advisor |
| L02: Accounts and roles | Provision one captain, super-admin, coordinator for each of two colleges, and assigned/unassigned referees; require the staff temporary-password change |
| L03: Database boundary | Using real anon and captain tokens, verify privileged RPC execution and direct protected writes are denied; verify safe public reads work |
| L04: OTP delivery | Configure the Supabase email template and SMTP provider for a six-digit email OTP; verify send, expiry, failed attempts, resend limits, and session creation in a real browser |
| L05: Registration | Complete draft, document upload, final submit, review, rejection/change request, resubmission, and approval from a clean browser; verify deadline behavior using staging settings |
| L06: Private files | Verify owner and permitted coordinator can retrieve the actual referenced ID; another college, anonymous user, and unrelated staff cannot; inspect the hosted bucket privacy and MIME limits |
| L07: Real concurrency | Use multiple database connections to submit competing registrations, both captain check-ins/confirmations, official result edits, and overlapping schedule edits; verify exactly one valid final state and no partial writes |
| L08: Brackets | Exercise single elimination, round robin, double elimination with odd/non-power-of-two counts, byes, GF reset/no reset, reseeding, and downstream correction locks |
| L09: Disputes | Exercise both opposing captains, counterclaims, upheld/overridden/replay decisions, duplicate requests, and downstream matches already in progress |
| L10: Disqualification | Exercise current opponents and future TBD slots in each bracket format; confirm disqualified captains cannot check in or read credentials; define an operator procedure for double forfeits |
| L11: Credentials | Verify early/late release, unapproved/unverified rosters, assigned/unassigned officials, credential rotation, no browser/CDN caching, and real notification delivery |
| L12: Cron | Configure `CRON_SECRET`, verify the hosting plan supports the five-minute schedule, confirm execution logs, and test unauthorized calls plus delayed/retried runs |
| L13: Proxy and rate limits | Set `TRUST_PROXY=true` only where the host overwrites forwarded IP headers; confirm two clients do not share one limiter identity and forged headers cannot choose identities |
| L14: Email reliability | Test Resend sender/domain verification, delivery failures, retries, and logs. Current notifications are best-effort, without a durable per-recipient outbox; retries can produce duplicate mail |
| L15: Capacity | Load-test realistic participant counts, public polling, document uploads, exports, database connections, and rate-limit storage growth; choose hosting limits accordingly |
| L16: Operations | Enable backups, perform a restore test, configure error/cron/delivery monitoring, inspect logs for PII, and define incident/rollback ownership |
| L17: Browser and devices | Test the complete flow in supported desktop/mobile browsers over HTTPS and after logout/session expiry; verify the preserved UI remains usable with validation errors |
| L18: Production cutover | Set the real site URL, Auth redirect allowlist and registration dates; remove demo data/accounts; repeat smoke checks using controlled test accounts before opening registration |

## Product and assurance limits

- The current schema registers squads by **game within one event**, rather than attaching every registration to an independently selected tournament. Confirm that this matches the intended product. A recurring multi-event platform needs a separate registration-to-tournament model and migration.
- Automatic bracket progression, double forfeits, and permanent disqualification require agreed tournament rules. A finite test suite cannot decide unspecified competition policy. Byes that have already advanced lock the seed-swap operation; regenerate a reviewed bracket before play when necessary.
- Public player rosters intentionally show names/IGNs for approved teams; public match proofs are intentionally public. Confirm this data-publication policy and document retention with the event owner.
- Notifications remain best-effort. The dashboard is the source of truth for schedules and released credentials. Add a durable outbox before promising guaranteed or exactly-once email delivery.
- This is source review, remediation, local automated verification, and a launch handoff. It is not a claim that every possible edge case or vulnerability has been eliminated, nor a penetration test against a deployed site.

Reference guidance used: [Supabase database functions and execution permissions](https://supabase.com/docs/guides/database/functions), [Next.js data security](https://nextjs.org/docs/app/guides/data-security), and the installed Next.js 16.5.1 documentation required by `AGENTS.md`.
