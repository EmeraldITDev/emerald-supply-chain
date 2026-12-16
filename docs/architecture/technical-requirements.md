# SCM Frontend Technical Requirements

**Status:** Repository-derived baseline; hosting/provider details not encoded in the repository are **Pending confirmation**.

## Verified stack

| Area | Version/configuration | Evidence |
|---|---|---|
| UI runtime | React `^18.3.1`, React DOM `^18.3.1` | `package.json` |
| Language/build | TypeScript `^5.8.3`, Vite `^5.4.19`, SWC React plugin | `package.json`, `vite.config.ts` |
| Routing | React Router DOM `^6.30.1` | `src/App.tsx`, `package.json` |
| Server state | TanStack Query `^5.83.0` | `src/lib/queryClient.ts`, `package.json` |
| UI system | Radix packages, Tailwind, local UI primitives | `package.json`, `src/components/ui/`, `tailwind.config.ts` |
| Validation/tooling | ESLint 9, TypeScript compiler, Playwright config | `package.json`, `eslint.config.js`, `playwright.config.ts` |
| Production build | `npm run build` script | `package.json` |

## Environments

- **Production:** cPanel frontend deployment is defined in `.github/workflows/deploy-cpanel.yml`; pushing `main` is deployment-triggering.
- **Development:** Vite dev server and developer-provided API configuration; actual credentials/URLs are not documented here.
- **Testing:** Playwright configuration and isolated test helpers exist; no repository workflow proves a production-like E2E environment.

## Quality baseline

- Production build: previously recorded as passing; current local rerun was blocked by an `@swc/core` native binding error.
- ESLint: 698 errors and 94 warnings, documented as technical debt rather than a new Phase 4 gate.
- TypeScript: two known issues are documented in the backend governance quality-gate record and should be corrected narrowly in a future approved change.

## Required confirmations

- Production frontend host and cache invalidation procedure.
- API base URL and environment separation for local/CI/production.
- Approved test-account and non-production data policy for Playwright.
- Whether a frontend typecheck/test script should be added before enforcing CI gates.
