# SRF Form

**Routes:** `/new-srf`, `/procurement/srf/new`  
**Access:** Protected; SRF requester policy is backend-owned.

## Contract

Purpose is service-requisition creation. Sections include requester/department, service details, commercial/terms fields, attachments and submission controls. Actions are draft/save/submit where exposed; validation is form and backend validation. Dependencies are `NewSRF`, SRF APIs, attachment components and shared form primitives.

**Navigation:** Back returns to the originating workspace. **Responsive:** service fields and attachments stack. **States:** draft, validation error, pending submit, success, denied and server error. **Acceptance:** SRF state is not interpreted as MRF approval.
