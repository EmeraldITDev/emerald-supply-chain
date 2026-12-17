# Vendor Detail

**Route:** `/vendors/:id`  
**Access:** Protected; vendor record authorization applies.

Purpose is supplier profile review. Sections include profile, contacts, documents, bank/compliance information, QuickBooks mappings and activity where authorized. Actions are permitted edit/document/reconciliation actions; validation is backend identity and approval state. Dependency is `VendorDetailPage`, vendor APIs and mapping components. Back restores directory/review context; responsive sections stack. States are loading, missing, duplicate/ambiguous, denied and error. Acceptance protects bank details and existing PO references.
