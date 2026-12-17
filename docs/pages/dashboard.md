# Dashboard

**Route:** `/dashboard`  
**Access:** Protected; backend role/record permissions apply.

## Contract

Purpose is the general operational landing view. Sections include summary/KPI cards, recent activity, alerts and navigation shortcuts. Actions are opening authorized records, filters and dashboard refresh; validation is server response and filter state. Dependencies are `Dashboard`, `DashboardLayout`, dashboard services, `AuthContext`, notification context and shared cards/alerts.

**Navigation:** drill-downs preserve filters, pagination and scroll where implemented; Back returns to the dashboard context. **Responsive:** cards stack and tables/alerts remain reachable. **States:** loading, empty queues, API error, permission-denied action and populated dashboard. **Acceptance:** counts and records use the same backend criteria and stale data can be refreshed.
