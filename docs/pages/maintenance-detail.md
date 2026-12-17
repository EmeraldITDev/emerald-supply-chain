# Maintenance Detail

**Route:** `/maintenance/:id`  
**Access:** Protected; maintenance permissions apply.

Purpose is maintenance record review. Sections include asset, maintenance status, dates, cost/details, documents and history. Actions are authorized update/document actions. Dependency is `MaintenanceDetailPage` and logistics APIs. Back preserves fleet/maintenance list filters; responsive form/detail sections stack. States are loading, due/overdue, empty, denied and API error. Acceptance keeps maintenance status authoritative on refresh.
