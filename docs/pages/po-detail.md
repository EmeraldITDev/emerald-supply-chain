# Purchase Order Detail

**Route:** `/pos/:id`  
**Access:** Protected; PO permissions are backend-authoritative.

## Contract

Purpose is PO review and available operational actions. Sections include PO identity, supplier, terms/payment plan, line items, signatures, documents, delivery/GRN, invoices and Finance AP/QuickBooks status. Actions include edit/sign/delete/sync only when authorized and eligible; validation is server state and integration safeguards. Dependency is `PODetailPage`, procurement, document, payment schedule and Finance APIs.

**Navigation:** Back restores originating PO/list context. **Responsive:** line-item tables and document panels scroll. **States:** loading, partial Finance AP data, mapping-required, denied, not found and API error. **Acceptance:** downstream failures do not hide authoritative PO details and no UI success implies payment settlement.
