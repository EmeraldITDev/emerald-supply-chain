# SRF Detail

**Route:** `/srfs/:id`  
**Access:** Protected; record authorization is backend-owned.

## Contract

Purpose is complete SRF review. Sections include service identity, details, approval history, progress, documents and authorized handoff actions. Dependency is `SRFDetailPage`, SRF API and attachment components. Actions and validation follow backend SRF state.

**Navigation:** preserve originating procurement/department context; direct URLs use a safe SRF parent fallback. **Responsive:** long service text and documents remain readable. **States:** loading, empty/not found, denied, error and populated. **Acceptance:** approval and procurement handoff are shown from authoritative state.
