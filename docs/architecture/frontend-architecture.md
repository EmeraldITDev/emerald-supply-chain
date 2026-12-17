# SCM Frontend Architecture

**Status:** Implementation verified from the frontend repository. Backend business rules remain owned by `supply-chain-backend/docs/`.

## Application shell

`src/App.tsx` provides the React shell: `BrowserRouter`, protected/procurement route guards, `AuthProvider`, notification context, TanStack Query client, theme/toast providers, lazy page loading and the global error boundary.

`src/routes/lazyPages.ts` is the page-level lazy-loading registry. `src/pages/` contains route screens; `src/components/` contains reusable domain and UI components; `src/services/` contains API clients; `src/types/` contains frontend contracts.

```mermaid
flowchart TD
    App[src/App.tsx] --> Guards[ProtectedRoute / ProcurementRoute]
    Guards --> Pages[src/pages and lazyPages]
    Pages --> Domain[src/components domain modules]
    Domain --> Services[src/services API clients]
    Services --> Backend[Laravel API]
    Pages --> Query[TanStack Query client]
    App --> Contexts[Auth and notification contexts]
    App --> UI[src/components/ui]
```

## Route groups

| Route family | Primary screens/components |
|---|---|
| `/auth`, `/dashboard`, `/department` | Authentication and role-specific dashboards |
| `/executive`, `/chairman`, `/supply-chain` | Executive, Chairman and SCD command centres |
| `/procurement`, `/new-mrf`, `/new-srf`, `/mrfs/:id`, `/srfs/:id`, `/pos/:id` | Core procurement workflows and detail views |
| `/rfq-requests*`, `/rfqs/:id` | Multi-line RFQ and legacy RFQ views |
| `/vendors*` | Vendor directory, detail and registration review |
| `/logistics`, `/trips*`, `/trip-requests*`, `/fleet*`, `/drivers*`, `/maintenance*` | Logistics and fleet workflows |
| `/warehouse`, `/reports*`, `/accounts-payable`, `/accounts-receivable`, `/budget`, `/projects` | Operational, reporting and finance-facing modules |
| `/vendor-portal*` | Vendor-facing portal screens |

## Shared frontend dependencies

- `AuthContext`, `getScmRole`, `procurementAccess` and route guards affect access throughout the SPA.
- `src/services/api.ts` and domain API modules define request/auth/error behavior.
- Shared UI components under `src/components/ui/` affect every page’s interaction and visual behavior.
- Shared procurement types in `src/types/index.ts`, `procurement.ts`, workflow and document types are consumed by MRF/SRF/RFQ/PO/reporting screens.
- Navigation/context helpers, Back buttons and record-destination utilities affect cross-module drill-down behavior.

## Known frontend limitations

- ESLint baseline is documented as 698 errors and 94 warnings; no mass cleanup is included here.
- `tsc --noEmit -p tsconfig.app.json` has a missing `vitest` module in a test file and a role-parity fixture missing `User.role`.
- Production build passed after restoring dependencies with the existing lockfile. The earlier `@swc/core` native-binding failure was an environment/dependency installation issue; it is not evidence of an application build failure.
- No frontend Playwright CI workflow is present in the repository.
