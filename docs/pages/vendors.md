# Vendors Directory

**Route:** `/vendors`  
**Access:** Protected; vendor permissions apply.

Purpose is supplier discovery and onboarding entry. Sections include search/filter, directory records, registration status, QuickBooks reconciliation and navigation. Actions are open, review and controlled onboarding/reconciliation actions; ambiguity and duplicate status must remain visible. Dependency is `Vendors`, vendor APIs and QuickBooks components. Back preserves search/filter/page; responsive directory tables scroll. States are loading, empty, ambiguous/duplicate, denied and error. Acceptance never auto-imports, approves or writes to QuickBooks.
