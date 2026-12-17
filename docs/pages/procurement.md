# Procurement Workspace

**Route:** `/procurement`  
**Access:** `ProcurementRoute` plus backend authorization.

## Contract

Purpose is the central MRF/RFQ/PO workspace. Sections are tabs, search/filter/pagination, price comparison, vendor selection, PO generation/revision, documents and integration status. Actions are tab-specific and backend-gated; validation includes unsaved changes, vendor/currency mapping and workflow eligibility. Dependencies are `Procurement`, `procurementApi`, RFQ/PO components, payment schedule and document clients.

**Navigation:** preserve `tab`, `open`, filters, pagination and detail context; direct URLs use safe defaults. **Responsive:** tabs/filter controls wrap and tables scroll. **States:** loading, empty, mapping-required, unauthorized, validation error and downstream integration failure. **Acceptance:** core MRF/PO detail remains available when dependent Finance AP data is unavailable.
