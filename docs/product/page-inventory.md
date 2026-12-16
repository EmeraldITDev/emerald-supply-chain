# SCM Frontend Page Inventory

**Evidence source:** `src/App.tsx`, `src/routes/lazyPages.tsx`, page components and shared components. Backend rules are cross-referenced from `../../supply-chain-backend/docs/product/product-requirements.md` and are not duplicated here.

## Route inventory

| Route | Implementation | Access boundary | Dedicated specification |
|---|---|---|---|
| `/` | `Index` | Public | `pages/auth-and-dashboards.md` |
| `/auth` | `Auth` | Public | `pages/auth-and-dashboards.md` |
| `/privacy`, `/terms` | Legal pages | Public | `pages/auth-and-dashboards.md` |
| `/dashboard` | `Dashboard` | Protected | `pages/auth-and-dashboards.md` |
| `/department` | `DepartmentDashboard` | Protected | `pages/auth-and-dashboards.md` |
| `/department/mrn/new`, `/department/mrn/:id` | `NewMRN`, `MRNDetail` | Protected | `pages/requisitions-procurement.md` |
| `/department/annual-plan/new` | `NewAnnualPlan` | Protected | `pages/requisitions-procurement.md` |
| `/executive` | `ExecutiveDashboard` | Protected | `pages/auth-and-dashboards.md` |
| `/chairman` | `ChairmanDashboard` | Protected | `pages/auth-and-dashboards.md` |
| `/supply-chain` | `SupplyChainDashboard` | Protected | `pages/auth-and-dashboards.md` |
| `/procurement` | `Procurement` | `ProcurementRoute` | `pages/requisitions-procurement.md` |
| `/new-mrf`, `/procurement/mrf/new` | `NewMRF` | Protected | `pages/requisitions-procurement.md` |
| `/new-srf`, `/procurement/srf/new` | `NewSRF` | Protected | `pages/requisitions-procurement.md` |
| `/mrfs/:id`, `/srfs/:id`, `/pos/:id` | MRF/SRF/PO detail pages | Protected | `pages/requisitions-procurement.md` |
| `/rfqs/:id` | `RFQDetailPage` | Protected | `pages/rfq-vendors.md` |
| `/rfq-requests` | `RfqRequests` | Protected | `pages/rfq-vendors.md` |
| `/rfq-requests/new`, `/rfq-requests/:id/edit`, `/rfq-requests/:id` | RFQ form/workspace | Protected | `pages/rfq-vendors.md` |
| `/trip-request` | `TripRequest` | Protected | `pages/logistics-warehouse.md` |
| `/trips` | `AllTrips` | Protected | `pages/logistics-warehouse.md` |
| `/trip-requests/:id`, `/trips/:id` | Trip detail pages | Protected | `pages/logistics-warehouse.md` |
| `/journeys/:id/feedback` | `JourneyFeedbackPage` | Protected | `pages/logistics-warehouse.md` |
| `/fleet/:id`, `/drivers/:id`, `/maintenance/:id` | Fleet detail pages | Protected | `pages/logistics-warehouse.md` |
| `/logistics` | `Logistics` | Protected | `pages/logistics-warehouse.md` |
| `/warehouse` | `Warehouse` | Protected | `pages/logistics-warehouse.md` |
| `/vendors` | `Vendors` | Protected | `pages/rfq-vendors.md` |
| `/vendors/registration/:id`, `/vendors/registrations/:id` | `VendorRegistrationReview` | Protected | `pages/rfq-vendors.md` |
| `/vendors/:id` | `VendorDetailPage` | Protected | `pages/rfq-vendors.md` |
| `/reports`, `/reports/procurement` | `Reports`, `ProcurementReports` | Protected | `pages/finance-projects-reports.md` |
| `/settings` | `Settings` / user-management surfaces | Protected | `pages/auth-and-dashboards.md` |
| `/accounts-payable`, `/accounts-receivable` | Finance pages | Protected | `pages/finance-projects-reports.md` |
| `/budget`, `/projects` | Budget and project pages | Protected | `pages/finance-projects-reports.md` |
| `/vendor-portal` | `VendorPortal` | Vendor-facing | `pages/vendor-facing.md` |
| `/vendor-registration-success` | `VendorRegistrationSuccess` | Registration flow | `pages/vendor-facing.md` |
| `*` | `NotFound` | Public fallback | `pages/auth-and-dashboards.md` |

## Page state contract

Every dedicated page specification records loading, empty, error, permission-denied and successful states. Where the implementation does not expose a distinct state, that is recorded as incomplete rather than invented. Responsive behavior is limited to observable responsive components; detailed visual measurements remain Phase 8.
