# CareerPro by Sharma — Full Platform Rebuild

## Product direction
Create a guided career platform inspired by the broad workflow of modern resume-builder products, while retaining CareerPro's navy, champagne-gold and ivory brand, existing customer accounts, existing resume data, current features and confirmed commercial rules. Do not copy another company's proprietary design, templates, text or assets.

## Confirmed commercial rules
- Resume Builder: Basic ₹79/month, Standard ₹299/month, Premium ₹499/month.
- Resume Builder access: one month per purchase; renewal is manual only.
- Resume creation and preview remain free.
- ATS Checker is a separate product.
- One free ATS score check per registered customer, once only.
- Paid ATS plan: ₹299 per quarter for up to 10 checks in that quarter.
- No automatic or recurring billing.
- Do not enable checkout or claim paid access until server-side payment verification and entitlement activation are tested.

## Delivery phases
1. **Platform foundation and discovery:** premium homepage, career-tools hub, template library entry page, resume examples and interview-preparation resources. Clearly label features that are planned but not yet functional.
2. **Resume Studio:** guided multi-step editing, template gallery linked to real builder templates, section management, progress indicators, responsive live preview, import and save-flow checks. Preserve existing resume IDs and data format.
3. **Customer workspace:** improve dashboard with document library, account and order history, separate Resume Builder and ATS entitlement panels, support links, and mobile layout.
4. **Career tools:** implement cover-letter creation, interview practice and job application tracking. Do not imply AI, account sync, persistent storage or integrations until actually implemented and tested.
5. **Payments and entitlements:** separate Resume Builder and ATS payment/usage systems; remove recurring billing safely; one-time order payments and manual renewal; free resume create/preview; one-time free ATS claim and 10-per-quarter server-side cap. Preserve existing customer/payment records.
6. **Export and QA:** implement verified PDF and Word exports, accessibility/mobile checks, auth/RLS checks, regression tests, pricing copy checks and end-to-end test payments in test mode.
7. **Release:** review all changes, publish only after checks pass; retain a rollback path.

## Phase 1 status
- Created isolated branch: `careerpro-full-platform`.
- Updated homepage navigation and messaging to introduce the wider CareerPro career platform.
- Added homepage feature hub, template showcase and career-resource sections.
- Added `templates.html`, `examples.html`, `interview-prep.html`, `cover-letter.html` and `job-tracker.html`.
- Cover Letter page currently routes to the existing custom-service enquiry; it is not yet a self-service generator.
- Job Tracker page is informational only; account-based tracking is not yet implemented.
- Existing Resume Studio, auth, dashboard, pricing, ATS pages and Supabase backend were not modified in this phase.
- No payment, subscription or customer data changed.
- No production release has been made.

## Verification required before release
- Check all internal links and asset references.
- Confirm existing resume template IDs, builder JavaScript, Supabase auth, saved-resume loading and deletion still work.
- Confirm prices and renewal rules match across all pages.
- Test on mobile and desktop browsers.
- Test payment and entitlement changes only in Razorpay test mode / a non-production environment.

## Phase 4 — Payment and entitlement audit (read-only, 1 December 2026)

Status: **Audit complete; implementation blocked pending safe test environment and one product decision.** No production database, payment records, Razorpay settings, or deployed Edge Functions were changed.

### Confirmed target rules
- Resume Builder plans remain ₹79 / ₹299 / ₹499 per month, with manual customer-initiated renewal only. Do not create Razorpay recurring subscriptions or automatic charges.
- Resume creation and preview are free.
- ATS Checker is a separate entitlement: one free check per registered customer, then ₹299 for up to 10 checks per quarter.
- ATS entitlements must not consume Resume Builder monthly feature quotas.
- Existing accounts and historical payment records must be preserved.

### Findings in deployed Supabase project
- The deployed `create-subscription` function creates Razorpay subscriptions with `total_count: 120`; this is incompatible with manual renewal.
- The deployed legacy CareerPro one-time payment function has hard-coded ₹199 / ₹499 amounts and records payments in `careerpro_payments`, while the current monthly plan table contains ₹79 / ₹299 / ₹499.
- The deployed ATS checker calls `careerpro_consume_feature('ats_check')`, coupling ATS checks to monthly Resume Builder subscriptions.
- ATS quarterly checkout supports ₹299 / ₹599 / ₹1,099 plans. The half-yearly and annual allocations currently allow 13 checks in some three-month periods, above the agreed cap of 10.
- The ATS payment verifier confirms captured Razorpay payment and activates an ATS subscription, but its configured allocations reproduce the 13-check quarterly cap violation.
- The resume-save database trigger currently requires an active Resume Builder subscription before a customer can save a resume. Product decision required: should free users be allowed to save drafts to their account, or only create/preview locally?
- Security advisor findings include exposed execution grants on selected SECURITY DEFINER functions, an RLS-enabled webhook-events table with no policies, and disabled leaked-password protection. These require a least-privilege review and safe remediation plan before release.
- Several deployed function sources were retrieved directly from Supabase because they are not tracked in the repository. They must be brought under source control before any function replacement.

### Required implementation sequence
1. Establish a separate staging Supabase project and Razorpay test credentials; do not test payments against production.
2. Inventory and preserve existing customer, payment, subscription, and webhook history; reconcile legacy plan records without deleting records.
3. Implement one-time Razorpay Orders for Resume Builder monthly access; server-side signature and captured-payment verification; idempotent payment records; manual renewal.
4. Implement independent ATS free-claim and quarterly usage enforcement, with a hard maximum of 10 checks per quarter.
5. Resolve free draft-saving behaviour and update the resume trigger only after the product decision.
6. Review RLS, function grants, webhook idempotency/retry handling, password protection, and owner-scoped reads/writes.
7. Run test-mode checkout, duplicate callback, wrong-user, wrong-amount, failed/cancelled payment, renewal, expiry, quota-boundary, and account-isolation tests.
8. Publish only after all checks pass and the release diff is reviewed.

No checkout or paid entitlement should be represented as production-ready until the above sequence is completed.
