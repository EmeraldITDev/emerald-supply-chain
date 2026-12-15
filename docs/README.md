# SCM Frontend Documentation

## Ownership

The frontend is the source of truth for page-level application flows, page/content requirements, branding, visual fidelity, responsive behavior, component specifications, frontend architecture and API dependency usage.

Backend product rules, workflow states, permissions, database behavior and integration contracts are owned by `supply-chain-backend/docs/`. Reference backend contracts rather than copying them.

## Navigation

- `operations/environment-matrix.md` — verified frontend environments and deployment boundaries.
- `../.lovable/plan/` — historical implementation plans; these are not current requirements without owner confirmation.
- `src/App.tsx` — implemented route registry.
- `playwright.config.ts` and `tests/` — E2E configuration and coverage.

## Status conventions

Use **Implementation verified**, **Owner approved**, **Pending confirmation**, **Planned**, **Deprecated** and **Conflict identified** where applicable.
