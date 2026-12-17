# SCM Frontend Documentation

## Ownership

The frontend is the source of truth for page-level application flows, page/content requirements, branding, visual fidelity, responsive behavior, component specifications, frontend architecture and API dependency usage.

Backend product rules, workflow states, permissions, database behavior and integration contracts are owned by `supply-chain-backend/docs/`. Reference backend contracts rather than copying them.

## Navigation

- `operations/environment-matrix.md` — verified frontend environments and deployment boundaries.
- `operations/deployment-runbook.md` — GitHub Actions, FTPS, cache and frontend rollback procedure.
- `operations/release-verification-checklist.md` — pre- and post-deployment frontend checks.
- `../.lovable/plan/` — historical implementation plans; these are not current requirements without owner confirmation.
- `src/App.tsx` — implemented route registry.
- `architecture/frontend-architecture.md` — frontend shell, route groups and verified boundaries.
- `architecture/shared-component-map.md` — shared component and hook impact map.
- `architecture/api-dependencies.md` — frontend service-to-backend dependency map.
- `architecture/technical-requirements.md` — frontend stack and environment requirements.
- `product/page-inventory.md` — route-to-component inventory and page specification coverage.
- `product/page-content-matrix.md` — page sections, actions, dependencies and UI states.
- `product/navigation-map.md` — primary and record navigation behavior.
- `pages/README.md` — dedicated route-level specification index for every implemented route.
- `pages/` — dedicated page specifications; grouped legacy documents remain cross-reference summaries.
- `design/branding-design-brief.md` — existing brand expression and evidence boundaries.
- `design/design-system.md` — measured tokens and shared UI primitives.
- `design/visual-fidelity-specification.md` — visual review baseline and capture requirements.
- `design/component-state-specification.md` — loading, empty, error, permission and action states.
- `design/responsive-layout-specification.md` — verified shell breakpoints and responsive patterns.
- `../../supply-chain-backend/docs/governance/roles-permissions.md` — backend-owned roles and action authorization; do not duplicate it in frontend docs.
- `../../supply-chain-backend/docs/governance/workflow-states.md` — backend-owned workflow state contract and legacy mappings.
- `../../supply-chain-backend/docs/governance/notifications.md` — backend-owned notification triggers and recipient policy.
- `../../supply-chain-backend/docs/architecture/data-lifecycle.md` — backend-owned lifecycle and integration boundaries.
- `playwright.config.ts` and `tests/` — E2E configuration and coverage.

## Status conventions

Use **Implementation verified**, **Owner approved**, **Pending confirmation**, **Planned**, **Deprecated** and **Conflict identified** where applicable.
