# CareerPro by Sharma — Upgrade Audit

Date: 1 December 2026  
Working branch: `careerpro-premium-makeover`

## Scope
Source-level review of the public website repository and the connected Supabase project. No production database schema, production Edge Function, payment setting, or live deployment was changed during this audit.

## Confirmed architecture
- Supabase project: `jmqkwxufvjvxwzankldy` (active/healthy).
- Active Edge Functions include `careerpro-razorpay`, `create-subscription`, `razorpay-subscription-webhook`, `ats-score-check`, `create-razorpay-order`, `verify-razorpay-payment`, `verify-subscription-payment`, and `sync-subscription-status`.
- Two separate entitlement/payment models are present:
  - CareerPro monthly plan entitlements in `careerpro_plans`, `careerpro_subscriptions`, and `careerpro_subscription_usage`.
  - ATS one-time order/quarterly entitlement model in `ats_plans`, `ats_subscriptions`, `ats_free_check_claims`, `ats_score_checks`, and `ats_subscription_periods`.

## Priority findings

### P0 — recurring billing conflicts with manual-renewal rule
The deployed `create-subscription` Edge Function creates Razorpay Subscriptions with `total_count: 120`. This is a recurring subscription flow. CareerPro's requirement is manual renewal only, with no automatic charge. Do not use this checkout for customers until replaced with a one-time Razorpay Order flow and tested.

### P0 — active ATS checker uses the wrong entitlement model
The deployed `ats-score-check` function calculates a score, then calls `careerpro_consume_feature('ats_check')`. That RPC reads monthly ATS limits from `careerpro_plans` and requires an active CareerPro subscription. It does not use the existing `ats_free_check_claims` one-time free allowance or the quarterly `ats_subscription_periods` allocation.
The database already contains an ATS plan called `quarterly` at ₹299 with 10 checks. It also contains half-yearly and annual plans with quarterly allocations above 10 in some periods. Those conflict with the rule of a maximum of 10 checks per quarter. The ATS purchase UI and verifier contain hard-coded plan allocations and must be aligned before release.

### P0 — paid one-time CareerPro checkout does not unlock plan entitlements
The deployed `careerpro-razorpay` function creates and verifies one-time orders for Career Plus (₹199) and Career Pro (₹499), and records a row in `careerpro_payments`. The builder's entitlement loader reads `careerpro_subscriptions` instead. The reviewed payment handler does not activate a matching entitlement record. A verified payment may therefore be recorded without unlocking the advertised features.

### P1 — resume saving is subscription-gated in the database
The `careerpro_enforce_resume_limit` trigger rejects saving unless the user has an active CareerPro subscription. The UI says creating and previewing are free and asks users to sign in to save online. Confirm the intended free-save allowance before changing this trigger. Local editing and preview are not affected by this database trigger.

### P1 — pricing pages conflict
- `pricing.html` describes ₹79 / ₹299 / ₹499 monthly plans and monthly ATS quotas.
- `resume-builder-razorpay.html` describes ₹199 / ₹499 one-time Career Plus / Career Pro plans.
- The one-time payment backend uses ₹199 / ₹499, while the monthly plan backend uses the separate monthly plan table.
These cannot all be presented as the same offer. Product names, prices, access duration, download rights, and ATS allowances must be made consistent.

### P1 — download feature is print-based
The builder's download handler uses `window.print()`. The current source does not implement a dedicated PDF and Word export pipeline despite plan copy referring to both formats.

### P1 — missing entitlement refresh after one-time payment
The one-time checkout handler reports payment verification success but does not refresh or activate the subscription entitlement used by the editor's download/template gates.

### P2 — security and database hygiene
Supabase project checks report:
- Two SECURITY DEFINER functions executable by `anon` (`careerpro_enforce_resume_limit` and `handle_new_user`).
- `careerpro_consume_feature` executable by `authenticated`; this may be intentional because the ATS function calls it with the user's JWT, but its authorization contract should remain explicit.
- Leaked-password protection disabled in Auth settings.
- Several RLS policy expressions can be optimized with scalar subqueries.
- Foreign-key indexes are missing on several ATS, order and resume relations.
- The webhook events table has RLS enabled with no client policies, which is normally appropriate for a server-only event log; do not add broad client access just to silence the check.

## Safe implementation sequence
1. Confirm a single public product/pricing model and exact prices/durations.
2. Replace recurring subscription checkout with one-time order checkout for manual renewal.
3. Consolidate ATS access: one free check per registered user (once only), then 10 checks per paid quarter; enforce limits server-side and atomically.
4. Ensure verified payments create/extend the correct entitlement and are idempotent.
5. Confirm free resume create/preview and the desired save allowance; then adjust database trigger and UI consistently.
6. Implement and test actual PDF/Word export before advertising both formats.
7. Fix Auth/database security warnings that are safe to change without breaking triggers or legitimate authenticated RPC calls.
8. Run staging/test-mode end-to-end tests before merging the website branch or deploying Edge Functions.

## Verification status
- Premium visual layer was re-fetched from the working branch and source checks passed.
- Supabase project status confirmed active/healthy.
- Live Edge Function list, deployed function source, public table schemas, plan rows, trigger definitions, RLS policies, and project advisor findings were inspected.
- No production payment was initiated, no customer data was modified, no production function was redeployed, and the upgrade branch has not been merged.


## Implementation update — 5 December 2026

This section supersedes the earlier audit's "no production changes" statement for the specific changes listed below. Existing customer rows, payment history, plan prices, and subscription records were not deleted or rewritten.

### Implemented in the connected production project

- Shared navigation now reads the persisted Supabase session, switches between Sign In / Sign Up and the customer account menu, and provides sign-out on non-dashboard pages. The homepage hero CTA also switches to the dashboard for signed-in users. Navigation cache versions were refreshed across pages.
- Profile Optimizer remains Gemini-only using the existing `GEMINI_API_KEY` and Gemini 2.5 Flash-Lite. No OpenAI dependency is used by this function.
- AI writing and AI resume analysis now pre-check entitlements and consume usage only after a complete, valid AI response. Both use Gemini 2.5 Flash-Lite. Failed provider requests and malformed responses do not consume the feature allowance.
- Interview preparation uses Gemini 2.5 Flash-Lite with Gemini 2.5 Flash fallback. Its existing check-before-generation and consume-after-success flow is retained.
- Aptitude Test now claims the one-time free attempt when the customer starts it (not only after submission), checks earlier free attempts created before this fix, and exposes a resume path for an unfinished attempt. Existing questions and attempt history are preserved.
- The legacy `create-subscription` Edge Function now returns `410 MANUAL_RENEWAL_ONLY` and cannot create new recurring Razorpay subscriptions. The one-time order checkout and payment verification functions remain separate.
- Resume Builder now checks the subscription access period before enabling paid downloads and offers PDF (browser print/save) or Word-compatible `.doc` export. The Word export has not yet been verified in a real desktop Word installation.
- Deployed source for the changed AI, aptitude, profile-optimizer, recurring-subscription, and one-time payment functions has been added under `supabase/functions/` for source control.

### Current verified platform facts

- Supabase project and listed Edge Functions are active.
- The live CareerPro pricing table currently has active Starter, Professional and Premium monthly/quarterly/yearly rows. No plan price or customer entitlement row was changed in this implementation.
- The public pricing page explicitly keeps Razorpay checkout in TEST mode. Do not accept real payments until test-mode payment and entitlement tests pass and live credentials are deliberately configured.
- The Aptitude question bank contains 145 active questions, including 65 marked Very Hard. The current test flow selects unseen Very Hard questions.
- The job tracker has an owner-scoped `job_applications` table and authenticated CRUD page. The cover-letter page has both a local draft and Gemini-assisted generation.
- Billing & Usage already provides subscription history, monthly usage and downloadable payment receipts. Receipts are not GST tax invoices.

### Remaining launch blockers — not safe to silently change

1. **Existing recurring payment:** one active legacy CareerPro subscription record has a Razorpay subscription ID and a future next-charge date. New recurring subscription creation is blocked, but this existing external Razorpay subscription has not been cancelled. Cancellation can affect the account's paid access and requires the account owner's explicit confirmation.
2. **Payment acceptance:** live payment processing is not enabled. Test-mode credentials and a complete end-to-end test are required before any live checkout is turned on.
3. **Email delivery:** payment receipt email code is conditional on `RESEND_API_KEY` and `CAREERPRO_FROM_EMAIL`. Their presence and sender verification have not been confirmed; do not claim automatic email delivery until a real test email succeeds.
4. **ATS product decision:** the current public pricing page includes ATS credits inside the CareerPro membership; the separate `ats_plans` table currently has all plans inactive. This differs from the earlier standalone ATS quarterly / half-yearly / annual product proposal. No plan data was changed; confirm which commercial model is final before activating separate ATS checkout.
5. **Admin workspace:** the repository has a customer dashboard and billing page, but no secure admin dashboard. A server-verified admin role and explicit admin account assignment are needed before building customer-management controls.
6. **Final browser QA:** the code changes have been deployed/committed, but authenticated end-to-end tests still need to be run in the live browser for sign-in persistence, AI generation, usage counters, Word export, mobile layout, and test-mode payment verification.

No customer data was deleted. No new paid provider was added. No live payment was initiated.
