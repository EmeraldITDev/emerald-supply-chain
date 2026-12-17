# RFQ Request Workspace

**Route:** `/rfq-requests/:id`  
**Access:** Protected; scoped RFQ access is backend-authoritative.

## Contract

Purpose is the multi-line RFQ working surface. Sections include request header, line/vendor matrix, quotation entry/upload, technical/commercial evaluation, recommendations, award/revision history and documents. Actions are review, assign, enter/upload quotations, evaluate and confirm where authorized; validation follows RFQ state and roles. Dependency is `RfqRequestWorkspace`, RFQ services and document APIs.

**Navigation:** preserve originating RFQ queue and selected subsection. **Responsive:** matrix and evaluation panes scroll or stack. **States:** loading, pending review, issued, quotation collection, evaluation, sourcing-only, purchase-required continuation, error and denied. **Acceptance:** online, offline and hybrid evidence remain distinguishable.
