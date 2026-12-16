# RFQ, Quotations and Vendor Pages

**Routes:** `/rfqs/:id`, `/rfq-requests`, `/rfq-requests/new`, `/rfq-requests/:id/edit`, `/rfq-requests/:id`, `/vendors`, `/vendors/registration/:id`, `/vendors/registrations/:id`, `/vendors/:id`.

## RFQ pages

- RFQ detail: request metadata, line items, vendor assignments, quotation matrix, offline quotation entry, award/recommendation, revision history and documents.
- RFQ requests list: search/filter/pagination and status groups for pending review, issued, awarding and completed records.
- RFQ form/workspace: create/edit validation, line/vendor management, invitations, review actions and award controls.

Legacy RFQ and dedicated multi-line RFQ are separate backend contracts. The UI must not imply that a committee recommendation creates purchasing authority. Sourcing-only completion and purchase-required continuation must be distinguishable.

## Vendor pages

- Directory: supplier search, filters, registration status, detail navigation and authorized onboarding actions.
- Registration review: identity, compliance documents, approval/rejection, comments and registration state.
- Vendor detail: profile, contacts, documents, bank/compliance sections, mappings and activity where authorized.

Ambiguous/duplicate supplier matches must be presented as review states, not silently auto-selected. QuickBooks reconciliation actions must remain explicit and never auto-import, approve or write.

## Acceptance

Test RFQ create/edit/review/award, line-level quotation behavior, committee-scoped access, vendor registration review, unmatched/ambiguous supplier display, permission denial, retry/error states and back-navigation. Backend requirements: `RFQ-001`–`RFQ-006`, `QUOTE-001`, `VEND-001`–`VEND-004`.
