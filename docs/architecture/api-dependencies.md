# SCM Frontend API Dependencies

**Status:** Implementation verified from frontend service imports and backend route/controller evidence. Endpoint completeness and external availability remain separate concerns.

## Service-to-backend map

| Frontend service | Primary backend area | Main consumers |
|---|---|---|
| `src/services/api.ts` | `/api/auth/*`, general authenticated API | Auth context and most pages |
| `procurementApi.ts` | MRF/SRF/PO/procurement endpoints | Procurement, dashboards, detail screens |
| `rfqRequestApi.ts` | `/api/rfq-requests*` and RFQ workflows | RFQ request list/form/workspace |
| `paymentScheduleApi.ts` | Payment schedules/milestones | PO and Finance AP screens |
| `financeApReportsApi.ts`, `finance-ap-reports.ts` | Finance AP report/controllers | Accounts payable/reporting |
| `warehouseApi.ts`, `warehouseInventoryApi.ts` | `routes/api-warehouse.php` | Warehouse/inventory pages |
| `logisticsApi.ts` | `/api/trips`, fleet, journeys, JCC and logistics routes | Logistics pages/components |
| `reportsApi.ts` | Reporting/dashboard/report controllers | Reports and dashboards |
| `notifications.ts`, `notificationService.ts` | Notification controllers and auth | Notification panels/toasts |
| `pendingVendorRegistrations.ts` | Vendor registration endpoints | Dashboard/vendor review |
| `financeRoutingConfig.ts` | Finance routing/config endpoints | Finance-aware procurement views |
| `websocket.ts` | Runtime-configured realtime channel, if enabled | Live updates where consumed |

## Page and endpoint consumers

| Page/component group | Services/hooks | Backend contract references |
|---|---|---|
| Auth and protected shell | `AuthContext`, `api.ts`, `App.tsx` | `/api/auth/*`, `/api/health`, Sanctum-protected routes; backend API Auth section |
| MRF/SRF detail and forms | `api.ts`, `procurementApi.ts`, requester/action components | `/api/mrfs/*`, `/api/srfs/*`, workflow, documents, payment schedule and GRN routes; `MRF-*`, `SRF-*`, `PO-*` requirements |
| Procurement and PO | `procurementApi.ts`, `paymentScheduleApi.ts`, procurement components | MRF PO-generation, PO resources, signature, delivery, Finance AP and QuickBooks status routes; `PO-*`, `FIN-*`, `QB-*` |
| RFQ requests/workspace | `rfqRequestApi.ts`, RFQ components | `/api/rfq-requests*`, legacy RFQ/quotation routes; `RFQ-*`, `QUOTE-*` |
| Vendors/reconciliation | `api.ts`, `pendingVendorRegistrations.ts`, QuickBooks components | Vendor registration/profile routes and guarded QuickBooks reconciliation/mapping/import routes; `VEND-*`, `QB-*` |
| Dashboards/reports | `reportsApi.ts`, `api.ts`, `useScmKpis.ts`, dashboard components | Dashboard aggregation, MRF/PO/report/export routes; counts and list filters must remain aligned |
| Logistics/fleet | `logisticsApi.ts` | Trips, journeys, JCC, fleet, drivers, maintenance, documents, reports and material routes; backend logistics OpenAPI subset |
| Warehouse | `warehouseApi.ts`, `warehouseInventoryApi.ts` | `/api/warehouse/*`; warehouse role and mutation contracts |
| Finance | `financeApReportsApi.ts`, `financeRoutingConfig.ts`, finance components | Finance AP reports/routing, payment schedules, sync and invoice routes; SCM/Finance ownership boundary |
| Notifications | `notifications.ts`, `notificationService.ts`, `NotificationContext` | Notification list/read/email endpoints and deep-link payloads; notification policy document |

## Contract assumptions and risks

- `api.ts` contains a large legacy-compatible surface and multiple aliases; changing response names can affect dashboards, detail pages and action dialogs simultaneously.
- Services normalize some status/identifier values for display. Backend canonical workflow states remain authoritative.
- Query-cache invalidation and realtime refresh can make a successful mutation appear stale if the affected query key is not invalidated. Review `queryClient`, service mutation code and page hooks together.
- Notification deep links may carry an MRF/SRF/PO/RFQ identifier plus tab/action intent. Detail pages must validate access and provide a safe fallback when intent is absent.
- Finance AP and QuickBooks previews must not call write endpoints automatically. Configuration flags and backend authorization are authoritative.

## Backend contract authority

The backend route/controller contract is documented in `../../supply-chain-backend/docs/api/README.md` and `../../supply-chain-backend/docs/api/integration-contracts.md`. This frontend file maps consumers and assumptions only; it does not define payloads or business rules.

## Backend contract anchors

- Route registry: `supply-chain-backend/routes/api.php` and `routes/api-warehouse.php`.
- Controllers: `supply-chain-backend/app/Http/Controllers/Api/` and `Api/V1/Logistics/`.
- Shared backend contracts: `supply-chain-backend/docs/openapi/logistics-v1.yaml`, relevant tests and service response transformers.
- Auth/roles: backend `AuthController`, Sanctum middleware, role middleware, `UserRoleNormalizer` and operational-role helpers.

## Dependency cautions

1. A frontend field rename must be checked against snake_case/camelCase response aliases and backend request validation.
2. Dashboard counts and detail lists must use the same backend filters; do not infer a new status from a display label.
3. Finance AP and QuickBooks requests are external side effects. Frontend previews must not call write endpoints automatically.
4. Direct URL access needs a safe fallback when route state or originating list context is absent.
5. API service changes should be validated with isolated mocks or backend feature tests; production credentials are never part of frontend development.
