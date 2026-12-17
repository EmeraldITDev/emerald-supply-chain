# SCM Branding and Design Brief

**Classification:** Implementation-derived visual baseline. This is documentation, not a redesign proposal.

## Brand expression

The existing portal uses a restrained operational interface: emerald primary actions, cool blue-gray surfaces, high-contrast text, rounded cards and dense data views. The visual language prioritizes clear workflow status and actionable queues over decorative treatment.

## Verified foundations

- Primary accent: HSL `160 84% 39%` with hover `160 84% 35%`; dark mode uses `160 84% 42%` and hover `160 84% 48%`.
- Background: light `210 25% 98%`; dark `215 35% 7%`.
- Card: light white; dark `215 32% 11%`.
- Typography: `Inter`, then `system-ui`, `-apple-system`, sans-serif.
- Default radius: `0.875rem`; Tailwind `lg` uses the default radius, `md` subtracts 2px and `sm` subtracts 4px.
- Primary shadow tokens are `--shadow-sm`, `--shadow-md`, `--shadow-lg`, `--shadow-xl`, `--shadow-glow` and `--shadow-float`.
- Source evidence: `src/index.css`, `tailwind.config.ts`, `src/components/ui/*`, `src/components/layout/DashboardLayout.tsx`.

## Experience principles

1. Make the next permitted workflow action obvious.
2. Keep status, ownership and record identity visible in dense screens.
3. Distinguish loading, empty, error and permission-denied states.
4. Preserve navigation context and avoid making downstream integration availability hide core record data.
5. Treat backend authorization and workflow state as authoritative.

## Brand gaps

The repository contains legacy `App.css` starter styles alongside the tokenized Tailwind system. This is an observed inconsistency, not a reason to change application code in Phase 8.
