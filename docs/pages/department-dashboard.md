# Department Dashboard

**Route:** `/department`  
**Access:** Protected; department scope is backend-controlled.

## Contract

Purpose is departmental requisition visibility and entry. Sections include department queue, requisition summaries, MRN/annual-plan links and recent records. Actions open or create authorized requests; validation follows backend department and requester rules. Dependencies are `DepartmentDashboard`, dashboard services, requisition APIs and shared navigation.

**Navigation:** preserve department filters and return context from details/forms. **Responsive:** queue cards and request tables stack or scroll. **States:** loading, empty department queue, server error, denied scope and populated queue. **Acceptance:** users cannot infer access from frontend visibility and unauthorized department records remain inaccessible.
