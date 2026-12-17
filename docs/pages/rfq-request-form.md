# RFQ Request Form

**Routes:** `/rfq-requests/new`, `/rfq-requests/:id/edit`  
**Access:** Protected; procurement/RFQ permissions apply.

## Contract

Purpose is RFQ creation and editing. Sections include request metadata, editable line items, vendor selection/assignment, Excel import where supported, attachments and save/submit controls. Actions are create, edit, import, inline edit and submit; validation is line/vendor completeness and backend state. Dependency is `RfqRequestForm`, `rfqRequestApi`, RFQ format helpers and shared forms.

**Navigation:** Back returns to the source list/detail and preserves form context where practical. **Responsive:** line editing and import feedback remain usable on mobile. **States:** draft, validation error, import error, pending save, success and denied. **Acceptance:** authorized external supplier selection and manual quotation workflows remain explicit and do not bypass backend review.
