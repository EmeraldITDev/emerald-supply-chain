# SCM Frontend Page Inventory

**Evidence source:** `src/App.tsx`, `src/routes/lazyPages.tsx`, page components and shared components. Backend rules are cross-referenced from `../../supply-chain-backend/docs/product/product-requirements.md` and are not duplicated here.

## Route inventory

| Route | Implementation | Access boundary | Dedicated specification |
|---|---|---|---|
| `/`, `/auth`, `/privacy`, `/terms` | `Index`, `Auth`, legal pages | Public | `pages/landing-auth-legal.md` |
| `/auth` | `Auth` | Public | `pages/auth-and-dashboards.md` |
| `/privacy`, `/terms` | Legal pages | Public | `pages/auth-and-dashboards.md` |
| `/dashboard` | `Dashboard` | Protected | `pages/dashboard.md` |
| `/department` | `DepartmentDashboard` | Protected | `pages/department-dashboard.md` |
| `/department/mrn/new`, `/department/mrn/:id` | `NewMRN`, `MRNDetail` | Protected | `pages/mrn.md` |
| `/department/annual-plan/new` | `NewAnnualPlan` | Protected | `pages/annual-plan.md` |
| `/executive` | `ExecutiveDashboard` | Protected | `pages/executive-dashboard.md` |
| `/chairman` | `ChairmanDashboard` | Protected | `pages/chairman-dashboard.md` |
| `/supply-chain` | `SupplyChainDashboard` | Protected | `pages/supply-chain-dashboard.md` |
| `/procurement` | `Procurement` | `ProcurementRoute` | `pages/procurement.md` |
| `/new-mrf`, `/procurement/mrf/new` | `NewMRF` | Protected | `pages/mrf-form.md` |
| `/new-srf`, `/procurement/srf/new` | `NewSRF` | Protected | `pages/srf-form.md` |
| `/mrfs/:id` | `MRFDetailPage` | Protected | `pages/mrf-detail.md` |
| `/srfs/:id` | `SRFDetailPage` | Protected | `pages/srf-detail.md` |
| `/pos/:id` | `PODetailPage` | Protected | `pages/po-detail.md` |
| `/rfqs/:id` | `RFQDetailPage` | Protected | `pages/rfq-detail.md` |
| `/rfq-requests` | `RfqRequests` | Protected | `pages/rfq-requests.md` |
| `/rfq-requests/new`, `/rfq-requests/:id/edit` | `RfqRequestForm` | Protected | `pages/rfq-request-form.md` |
| `/rfq-requests/:id` | `RfqRequestWorkspace` | Protected | `pages/rfq-request-workspace.md` |
| `/trip-request` | `TripRequest` | Protected | `pages/trip-request.md` |
| `/trips` | `AllTrips` | Protected | `pages/trips.md` |
| `/trip-requests/:id`, `/trips/:id` | Trip detail pages | Protected | `pages/trip-details.md` |
| `/journeys/:id/feedback` | `JourneyFeedbackPage` | Protected | `pages/journey-feedback.md` |
| `/fleet/:id` | `FleetDetailPage` | Protected | `pages/fleet-detail.md` |
| `/drivers/:id` | `DriverDetailPage` | Protected | `pages/driver-detail.md` |
| `/maintenance/:id` | `MaintenanceDetailPage` | Protected | `pages/maintenance-detail.md` |
| `/logistics` | `Logistics` | Protected | `pages/logistics.md` |
| `/warehouse` | `Warehouse` | Protected | `pages/warehouse.md` |
| `/vendors` | `Vendors` | Protected | `pages/vendors.md` |
| `/vendors/registration/:id`, `/vendors/registrations/:id` | `VendorRegistrationReview` | Protected | `pages/vendor-registration-review.md` |
| `/vendors/:id` | `VendorDetailPage` | Protected | `pages/vendor-detail.md` |
| `/reports` | `Reports` | Protected | `pages/reports.md` |
| `/reports/procurement` | `ProcurementReports` | Protected | `pages/procurement-reports.md` |
| `/settings` | `Settings` / user-management surfaces | Protected | `pages/settings.md` |
| `/accounts-payable`, `/accounts-receivable` | Finance pages | Protected | `pages/finance.md` |
| `/budget` | `BudgetControl` | Protected | `pages/budget.md` |
| `/projects` | `Projects` | Protected | `pages/projects.md` |
| `/vendor-portal` | `VendorPortal` | Vendor-facing | `pages/vendor-portal.md` |
| `/vendor-registration-success` | `VendorRegistrationSuccess` | Registration flow | `pages/vendor-registration-success.md` |
| `*` | `NotFound` | Public fallback | `pages/not-found.md` |

## Page state contract

Every dedicated page specification records purpose, route, access, sections, actions, validation, API/component dependencies, navigation, responsive behavior and states. Where the implementation does not expose a distinct state, that is recorded as incomplete rather than invented. Backend schema and exact payload gaps remain linked to `../../supply-chain-backend/docs/database/` and `docs/architecture/api-dependencies.md` for final consolidation.
