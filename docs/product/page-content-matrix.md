# SCM Page Content Matrix

Backend business rules are owned by `../../supply-chain-backend/docs/product/product-requirements.md`. This matrix records frontend content and behavior evidence only.

| Page group | Primary content | Actions/forms | Data and shared dependencies | Required states |
|---|---|---|---|---|
| Auth/legal | Brand, login/recovery, privacy and terms content | Sign in, password/recovery actions | `AuthContext`, `ProtectedRoute` | Loading, invalid credentials, locked/restricted account |
| Role dashboards | KPI cards, queues, alerts, recent activity and drill-downs | Open record, approve/reject where authorized, filters | `DashboardLayout`, dashboard services, notification context | Loading, empty queue, API error, denied action |
| MRF/SRF | Request details, line items, approval history, documents, progress | Create/edit/submit, approve/reject, revise, document actions | MRF/SRF detail components, action dialogs, attachment components | Draft, submitted, pending, rejected, loading, error |
| Procurement/PO | Tabs, RFQ/quotation context, price comparison, PO terms, documents, finance state | Select vendor, generate/revise/sign, delivery/GRN, sync actions | Procurement API, PO dialogs, finance panels | Missing mapping, unauthorized, unsaved changes, loading |
| RFQ | Request metadata, lines, vendors, quote matrix, award/revision history | Assign, invite, enter offline quote, evaluate, award/recommend | RFQ components and services | Pending review, issued, awarding, completed, sourcing-only |
| Vendors | Directory, registration status, compliance, mappings and detail | Search, review, approve/reject, controlled import/reconciliation | Vendor services, registration components, QuickBooks UI | Empty, ambiguous, duplicate, denied, error |
| Logistics/fleet | Requests, trips, journeys, passengers, vehicles, drivers, maintenance | Create/edit/approve/schedule, documents, feedback | Logistics API and dialogs | Draft, pending, approved, rejected, overdue, loading |
| Warehouse | Inventory, locations, movements, receipts, counts, reports | Record movements, receive, count, manage structure | Warehouse components and API | Low stock, empty, validation error, denied |
| Finance/reports | Finance sync, payment schedules, invoices, reports and exports | Review, reconcile, export, view details | Finance APIs, reporting engine, filters | Unavailable integration, empty result, export error |
| Projects/budget | Projects, plans, allocations, budgets and dashboard summaries | Create/edit/view, monitor and report | Project/budget APIs and shared tables | Current implementation incomplete; future enforcement not assumed |
| Vendor-facing | Vendor registration, RFQ/quote/invoice submission and success | Register, quote, upload documents, submit invoice | Vendor components and API | Validation, pending review, success, error |

## Page-level content map

| Page | Primary sections | Labels/actions evidenced | Content source |
|---|---|---|---|
| `/procurement` | MRF/RFQ/PO tabs, filters, price comparison, vendor, PO and integration panels | Generate, revise, sign, delete, sync, open record | `Procurement`, `procurementApi`, related components |
| `/mrfs/:id`, `/srfs/:id` | Identity, lines/service details, progress, approvals, documents | Edit, submit, approve/reject/revise, document actions | Detail pages and procurement APIs |
| `/pos/:id` | PO identity, terms/payment plan, supplier, lines, signatures, delivery, Finance AP | Edit, sign, delete, sync, delivery/GRN actions | `PODetailPage`, procurement/payment/document APIs |
| `/rfq-requests/:id` | RFQ metadata, lines/vendors, quotations, evaluation, recommendations, documents | Assign, import/edit, quote upload, evaluate, confirm | `RfqRequestWorkspace`, RFQ APIs |
| `/vendors`, `/vendors/:id` | Directory, identity, compliance, mappings, activity | Search, review, reconcile, controlled import | Vendors pages and vendor/QuickBooks APIs |
| `/vendors/registration/:id` | Registration evidence, documents, comments, state | Approve, reject, clarify, document review | `VendorRegistrationReview` and registration APIs |
| `/chairman`, `/supply-chain`, `/executive` | Attention queues, counts, dashboards, drill-down sheets | Open record, permitted workflow action | Dashboard pages and dashboard services |
| `/accounts-payable` | Invoices, payment schedules, sync/reconciliation status | Review, reconcile, export/detail where exposed | Finance pages and finance APIs |

This matrix records labels and content sources visible in the implemented page architecture; exact database columns and API payloads remain backend-owned and are not invented here.

## Cross-cutting UI requirements

- Preserve notification deep links and the originating tab/filter where implemented by `useBackNavigation` and route state.
- Display permission-denied separately from not-found and server-error states.
- Do not infer backend approval, payment or synchronization success from a button response alone; refresh authoritative record state.
- Keep loading and error boundaries finite; an unavailable Finance AP/QuickBooks dependency must not prevent core record details from rendering where the API allows partial data.
