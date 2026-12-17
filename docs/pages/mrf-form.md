# MRF Form

**Routes:** `/new-mrf`, `/procurement/mrf/new`  
**Access:** Protected; requester and department policy is backend-owned.

## Contract

Purpose is MRF creation. Sections include requester/department, category, urgency, line items, commercial terms, payment terms, attachments and draft/submit controls. Actions are save draft and submit; validation is field, line-item, attachment and server validation. Dependencies are `NewMRF`, procurement APIs, shared form controls and upload components.

**Navigation:** Back returns to the source dashboard/workspace; unsaved state requires confirmation where implemented. **Responsive:** line items and attachment controls stack. **States:** blank, draft, validation error, submit pending, success and server error. **Acceptance:** original item names, descriptions, specifications and payment terms remain distinct.
