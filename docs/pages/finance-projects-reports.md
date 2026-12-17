# Finance, Reports, Projects and Budget Pages

**Routes:** `/accounts-payable`, `/accounts-receivable`, `/reports`, `/reports/procurement`, `/budget`, `/projects`.

## Finance and reports

Finance pages show invoices, payment schedules/milestones, Finance AP synchronization, reconciliation and reports where the APIs authorize the current user. Reports provide procurement records, PO registers, charts, filters, exports and detail sheets. A Finance AP outage must show an actionable error while preserving core SCM record details where possible.

## Projects and budget

Current pages expose the implementation present in `Projects.tsx` and `BudgetControl.tsx`. They are not documented as advanced budget enforcement. The approved future roadmap is monitoring-first: project associations, allocations/revisions, estimates/commitments, verified Finance AP expenditure reconciliation, dashboards/warnings and optional configurable enforcement.

## Acceptance

Verify filter/search/sort/pagination persistence, export errors, finance partial-data states, report/detail navigation and permission denial. Do not introduce mandatory budget blocks, new approval stages or accounting definitions without the backend Phase 6 discovery decisions.
