# Driver Detail

**Route:** `/drivers/:id`  
**Access:** Protected; logistics/fleet permissions apply.

Purpose is driver profile and compliance review. Sections include identity, contact/status, assignments, qualifications and documents. Actions are authorized edit/document actions only. Dependency is `DriverDetailPage` and logistics APIs. Back restores the fleet/logistics context; mobile layout stacks profile sections. States are loading, empty documents, compliance warning, denied and error. Acceptance does not expose unrelated personnel records.
