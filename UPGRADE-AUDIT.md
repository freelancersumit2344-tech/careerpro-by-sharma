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
