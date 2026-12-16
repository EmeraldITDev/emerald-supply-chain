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
