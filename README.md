# Emerald Supply Chain — Frontend

Web app for Emerald's Supply Chain Management (SCM) platform: procurement, vendors, logistics, warehouse and reporting.

Backend API: [`supply-chain-backend`](../supply-chain-backend) (Laravel).

## Tech stack

React 18 · TypeScript · Vite · Tailwind CSS + shadcn/ui · TanStack React Query · Playwright

## Getting started

Requires Node.js 18+ and a running backend.

```bash
npm install
cp .env.example .env    # configure optional local settings and test credentials
npm run dev             # http://localhost:8080
```

### Backend API URL

The backend URL is set in one place: [`src/config/api.ts`](src/config/api.ts). Edit `API_BASE_URL` there to point the app (and the Playwright API tests) at a different backend. It is not read from `.env`.

### Environment

| Variable | Description |
|---|---|
| `VITE_ENV` | `development` or `production` |
| `VITE_FINANCE_AP_CUTOVER_DATE` | Optional; must match the backend's `FINANCE_AP_CUTOVER_DATE` |
| `TEST_*_EMAIL` / `TEST_*_PASSWORD` | Test-account credentials for Playwright |

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint |
| `npx playwright test` | Run end-to-end tests in `tests/` |

## Modules

- **Procurement:** MRFs, SRFs, RFQs, quotations, purchase orders, GRNs
- **Vendors:** registration, onboarding, vendor portal and invoices
- **Logistics:** trip requests, fleet, drivers, journeys, material movements
- **Warehouse:** inventory and stock movements
- **Finance and reports:** Finance AP sync, payment schedules, procurement and executive dashboards

## Project structure

```
src/
  pages/        Route-level screens
  components/   UI components, grouped by module
  services/     API clients (api.ts, procurementApi.ts, logisticsApi.ts, …)
  hooks/        Shared React hooks
  lib/          React Query setup, cache keys, helpers
  types/        Shared TypeScript types
  utils/        Formatting, PDF and workflow helpers
tests/          Playwright specs
```

## Deployment

Hosted on **cPanel**. The deployment workflow builds the Vite output and uploads it over FTPS to the SCM cPanel site. `vercel.json` is retained as a legacy configuration artifact and is not the active SCM production deployment path. The backend endpoint is defined in [`src/config/api.ts`](src/config/api.ts); changing it requires rebuilding and deploying the frontend.

Playwright tests are configured in `playwright.config.ts` and live under `tests/`. The repository currently contains a cPanel deployment workflow but no dedicated Playwright GitHub Actions workflow; CI enforcement remains a governance gap.

Changes made in Lovable are committed to this repository automatically.
