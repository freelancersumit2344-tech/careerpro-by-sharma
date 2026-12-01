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
