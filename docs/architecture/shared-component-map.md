# SCM Frontend Shared Component Map

**Status:** Repository-derived dependency map; behavior claims are limited to visible imports and route usage.

| Shared area | Representative paths | Consumers | Change impact |
|---|---|---|---|
| Auth and role access | `src/contexts/AuthContext.tsx`, `src/utils/scmRole.ts`, `src/utils/procurementAccess.ts` | All protected pages and role-specific dashboards | Can expose or hide modules; review every route guard and action gate |
| API foundation | `src/services/api.ts`, `src/lib/queryClient.ts` | All service modules and pages | Auth headers, error handling and cache behavior are cross-cutting |
| Procurement contracts | `src/types/index.ts`, `src/types/procurement.ts`, `src/types/workflow-gates.ts` | MRF, SRF, RFQ, PO, dashboards and reports | Field changes can break hydration, forms and drill-downs |
| Documents | `src/types/procurement-documents.ts`, document panels and upload dialogs | PO, GRN, invoices, vendor and logistics screens | Must preserve storage URLs, permissions and document lifecycle assumptions |
| Workflow navigation | `src/utils/recordDestination.ts`, Back/navigation helpers, progress trackers | Dashboard drill-downs, MRF/SRF/RFQ/PO details | Can send users to incorrect action context or lose filters/tabs |
| UI primitives | `src/components/ui/button.tsx`, dialogs, sheets, tabs, tables, pagination, alerts | Nearly all screens | Visual/API changes have broad presentation impact |
| Reporting | `src/components/reports/*`, report API services and presentation helpers | Reports, dashboards and export/detail views | Query field/status changes can desynchronize summaries and detail views |
| Logistics shared panels | `src/components/logistics/*`, logistics API/types | Trips, fleet, journeys, JCC and warehouse-adjacent flows | Shared vendor/user/document assumptions and role gates |

## Impact rule

Before changing a shared component, search its importers and run the focused tests for every affected domain. Do not duplicate backend workflow rules in frontend types or labels; link to the backend contract instead.
