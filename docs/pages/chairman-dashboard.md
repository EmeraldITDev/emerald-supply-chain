# Chairman Dashboard

**Route:** `/chairman`  
**Access:** Protected; chairman access and action permissions are backend-authoritative.

## Contract

Purpose is chairman attention queues and record drill-down. Sections include alerts, vendor attention, procurement records and detail sheets. Actions are open authorized records and permitted approvals; validation is backend state/permission response. Dependency is `ChairmanDashboard`, dashboard services, record-destination utilities and detail components.

**Navigation:** record opening must retain dashboard filters, tab and scroll; Back returns to the chairman context. **Responsive:** attention cards and drill-down sheets remain usable on mobile. **States:** loading, no attention items, API error, denied action and record-not-found. **Acceptance:** only records contributing to the alert count are shown.
