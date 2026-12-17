# Material Request Note

**Routes:** `/department/mrn/new`, `/department/mrn/:id`  
**Access:** Protected; requester/department permissions are backend-owned.

## Contract

Purpose is MRN creation and review. Sections include request identity, material lines, department context, attachments and status/history where present. Actions are create, edit, save and submit; validation is field, line and server validation. Dependencies are `NewMRN`, `MRNDetail`, procurement APIs and attachment/shared form components.

**Navigation:** Back returns to the originating department context; direct URLs use department fallback. **Responsive:** line forms stack and attachments remain accessible. **States:** draft, validation error, submitted, loading, not found and permission denied. **Acceptance:** stable identifiers and submitted content are preserved.
