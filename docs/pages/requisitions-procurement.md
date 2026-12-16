# Requisitions and Procurement Pages

**Routes:** `/department/mrn/new`, `/department/mrn/:id`, `/department/annual-plan/new`, `/procurement`, `/new-mrf`, `/procurement/mrf/new`, `/new-srf`, `/procurement/srf/new`, `/mrfs/:id`, `/srfs/:id`, `/pos/:id`.

## Shared implementation

MRF/SRF detail pages use progress, action, approval-history and attachment components. Procurement uses tabs, RFQ/quotation views, PO forms, delivery/GRN panels, finance sync panels and shared back-navigation. The backend requirements are `MRF-001`–`MRF-004`, `SRF-001`–`SRF-002` and `PO-001`–`PO-006`.

## Page sections and actions

- New MRF/SRF/MRN pages: requester and department fields, line items, terms, attachments, validation, draft/submit actions and finite submit errors.
- Requisition detail: header/status, line items, approval history, documents, progress tracker and authorized approve/reject/revise actions.
- `/procurement`: tabs for MRFs/RFQs/POs, search/filter/pagination, price comparison, vendor selection, PO generation/revision and integration status.
- PO detail: PO identity, terms, supplier, line items, signatures, documents, delivery/GRN, Finance AP and synchronization status; unavailable downstream data must not block core details.
- Annual plan/MRN: department planning and material request entry; exact budget enforcement is not assumed.

## States and navigation

Loading, empty, validation, permission-denied and server-error states must be distinct. Back returns to the exact originating list/detail/tab context using `useBackNavigation`; direct URLs use a safe parent fallback. Save/submit actions refresh authoritative state.

## Acceptance

Cover creation, draft editing, submission, approval/rejection, revision, PO generation/signature, deletion restrictions, document preservation, Finance AP partial availability and RFQ-linked/non-RFQ-linked records. See backend `REG-001` and `PO-005`.
