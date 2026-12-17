# Authentication, Dashboards and Administration Pages

**Routes:** `/`, `/auth`, `/privacy`, `/terms`, `/dashboard`, `/department`, `/executive`, `/chairman`, `/supply-chain`, `/settings`, `*`.

## Shared page requirements

The pages use the application shell, `AuthContext`, `DashboardLayout`, notification context, shared cards/alerts and route guards. Role-specific dashboards show only the operational views available to the current user, but backend denial remains authoritative.

## Route sections

- `/`: public entry/brand page; navigation to authentication or public legal content. Empty/error behavior is limited by the landing implementation.
- `/auth`: sign-in and account access flow; loading, validation and authentication error states; preserves `returnTo` deep-link query.
- `/privacy`, `/terms`: public legal content with shared legal shell.
- `/dashboard`: general dashboard with summary cards, recent activity, alerts and navigation; requires loading, empty and API-error handling.
- `/department`: department dashboard and requisition entry points; department scope is backend-controlled.
- `/executive`: executive queue and approval drill-downs.
- `/chairman`: chairman queue, vendor attention and record drill-downs.
- `/supply-chain`: SCD command centre, PO signature/action queue and procurement drill-downs.
- `/settings`: user/settings administration surfaces; controls must be role-gated by backend APIs.
- `*`: not-found fallback; must not expose protected record data.

## Acceptance and regression criteria

`DASH-001`, `AUTH-001`, `NAV-001`, `NAV-003` and the dashboard-specific permission tests apply. Chairman/SCD/executive record-opening regressions must verify count/filter parity and finite loading/error states.
