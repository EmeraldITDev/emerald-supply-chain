# Visual Fidelity Specification

**Classification:** Observed fidelity baseline with explicit gaps; no screenshot is treated as a new design authority.

## Representative screens

The implementation baseline is represented by the application shell, dashboard cards, procurement tables, RFQ workspace, vendor review and detail dialogs. Local screenshots were not captured in this documentation-only pass because authenticated data and role-specific test accounts are required; visual measurements below come from source styles and shared primitives.

## Fidelity checklist

- Use the tokenized emerald primary and cool blue-gray surfaces from `src/index.css`.
- Preserve the sticky shell/header relationship and sidebar collapse behavior.
- Keep table headers, pagination and filter controls visually grouped with their data set.
- Keep record identity, workflow status, responsible role and actionable controls in the first viewport where practical.
- Keep dialogs within 85vh and allow internal scrolling for long procurement records.
- Use the same semantic status treatment across MRF, SRF, RFQ, PO, vendor, logistics and Finance AP views.

## Known inconsistencies

- Some pages use bespoke classes and local spacing instead of shared primitives.
- `App.css` retains starter selectors that are not part of the documented design-token system.
- Dense operational tables and mobile dialogs require page-specific review; no universal row height is asserted.

## Evidence and acceptance

Future visual review should capture `/dashboard`, `/procurement`, `/rfq-requests/:id`, `/vendors/registration/:id`, `/pos/:id`, `/accounts-payable` and one mobile viewport under an authenticated non-production account. Acceptance must compare hierarchy, state visibility, navigation context, focus behavior and overflow—not only colour similarity.
