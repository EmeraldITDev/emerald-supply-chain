# RFQ Requests List

**Route:** `/rfq-requests`  
**Access:** Protected.

## Contract

Purpose is RFQ request discovery and workflow queue management. Sections include search, filters, pagination and status groups for pending review, issued, awarding and completed records. Actions are open/create/edit where authorized. Dependency is `RfqRequests`, `rfqRequestApi` and shared pagination/filter components.

**Navigation:** preserve search, filters, sort and page when opening a record. **Responsive:** filters wrap and records remain scannable. **States:** loading, empty, error, denied and populated. **Acceptance:** status group and count criteria match the backend response.
