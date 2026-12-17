# Executive Dashboard

**Route:** `/executive`  
**Access:** Protected; executive permissions are backend-authoritative.

## Contract

Purpose is executive queue and approval drill-down. Sections include KPI/attention cards, approval queues, record summaries and detail navigation. Actions are open, approve/reject where authorized and refresh; validation is server authorization and workflow state. Dependency is `ExecutiveDashboard` with dashboard/procurement APIs and shared `ExecDrilldownSheet`.

**Navigation:** open record preserves dashboard filters, tab and scroll; Back returns to the exact queue. **Responsive:** drilldown sheet and cards adapt to mobile. **States:** loading, empty, error, permission denied and finite detail loading. **Acceptance:** displayed counts match filtered records.
