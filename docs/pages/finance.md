# Finance Pages

**Routes:** `/accounts-payable`, `/accounts-receivable`  
**Access:** Protected; Finance/role permissions apply.

Purpose is Finance AP/AR visibility, invoices, payment schedules, reconciliation and reports exposed by authorized APIs. Sections include finance queues, invoices, contractual milestones, sync status and detail panels. Actions are review/reconcile/export where authorized; validation is backend financial state. Dependencies are `AccountsPayable`, `AccountsReceivable`, finance APIs and payment-schedule components. Back preserves filters/tabs. States are loading, empty, unavailable integration, partial data, denied and error. Acceptance distinguishes transport acceptance from settlement and does not make delivery confirmation universal for advance/milestone contracts.
