# Fleet Vehicle Detail

**Route:** `/fleet/:id`  
**Access:** Protected; fleet permissions apply.

Purpose is vehicle and compliance review. Sections include identity, status, assignments, documents, maintenance and history. Actions are permitted edits, document actions and maintenance navigation. Dependency is `FleetDetailPage` and logistics/fleet APIs. Back preserves fleet list context; responsive sections stack. States are loading, unavailable, compliance warning, denied and error. Acceptance keeps authorization and document retention backend-owned.
