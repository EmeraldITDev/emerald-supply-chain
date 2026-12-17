# Dedicated Page Specifications

Each file below describes one implemented route or route family. Shared visual and state rules are in `../design/`; backend workflow and authorization rules remain in `../../supply-chain-backend/docs/product/product-requirements.md` and `docs/governance/`.

| Specification | Routes |
|---|---|
| `landing-auth-legal.md` | `/`, `/auth`, `/privacy`, `/terms` |
| `dashboard.md` | `/dashboard` |
| `department-dashboard.md` | `/department` |
| `mrn.md` | `/department/mrn/new`, `/department/mrn/:id` |
| `annual-plan.md` | `/department/annual-plan/new` |
| `executive-dashboard.md` | `/executive` |
| `chairman-dashboard.md` | `/chairman` |
| `supply-chain-dashboard.md` | `/supply-chain` |
| `procurement.md` | `/procurement` |
| `mrf-form.md` | `/new-mrf`, `/procurement/mrf/new` |
| `srf-form.md` | `/new-srf`, `/procurement/srf/new` |
| `mrf-detail.md` | `/mrfs/:id` |
| `srf-detail.md` | `/srfs/:id` |
| `po-detail.md` | `/pos/:id` |
| `rfq-detail.md` | `/rfqs/:id` |
| `rfq-requests.md` | `/rfq-requests` |
| `rfq-request-form.md` | `/rfq-requests/new`, `/rfq-requests/:id/edit` |
| `rfq-request-workspace.md` | `/rfq-requests/:id` |
| `trip-request.md` | `/trip-request` |
| `trips.md` | `/trips` |
| `trip-details.md` | `/trip-requests/:id`, `/trips/:id` |
| `journey-feedback.md` | `/journeys/:id/feedback` |
| `fleet-detail.md` | `/fleet/:id` |
| `driver-detail.md` | `/drivers/:id` |
| `maintenance-detail.md` | `/maintenance/:id` |
| `logistics.md` | `/logistics` |
| `warehouse.md` | `/warehouse` |
| `vendors.md` | `/vendors` |
| `vendor-registration-review.md` | `/vendors/registration/:id`, `/vendors/registrations/:id` |
| `vendor-detail.md` | `/vendors/:id` |
| `reports.md` | `/reports` |
| `procurement-reports.md` | `/reports/procurement` |
| `finance.md` | `/accounts-payable`, `/accounts-receivable` |
| `budget.md` | `/budget` |
| `projects.md` | `/projects` |
| `settings.md` | `/settings` |
| `vendor-portal.md` | `/vendor-portal` |
| `vendor-registration-success.md` | `/vendor-registration-success` |
| `not-found.md` | `*` |

All specifications use the shared state, responsive, navigation and design references below and record implementation limits rather than inventing API behavior.
