# SCM Design System

**Classification:** Existing implementation reference. Values are measured from the repository and should be treated as tokens only where the source defines them.

## Tokens

| Area | Existing baseline |
|---|---|
| Font | `Inter`, `system-ui`, `-apple-system`, sans-serif |
| Body | `bg-background text-foreground font-sans antialiased` |
| Primary | Emerald HSL `160 84% 39%`; white foreground |
| Semantic | Success `142 71% 45%`, warning `38 92% 50%`, info `199 89% 48%`, destructive `0 84% 60%` |
| Border/input | Border `215 25% 90%`, input `215 25% 94%` |
| Radius | Root `0.875rem`; component variants derive `lg`, `md`, `sm` |
| Container | Centered with `2rem` padding; `2xl` breakpoint at `1400px` |
| Motion | 200ms button transition; `transition-smooth` uses 300ms cubic-bezier timing |

## Components

- `Button`: default, destructive, outline, secondary, ghost and link variants; default heights are 40px, 36px small, 44px large and 40px square icon.
- `Card`: rounded border, card surface, medium shadow; header/content/footer use 24px padding with content top padding removed.
- `Badge`: compact pill with 12px text and semantic variants.
- `Dialog`: centered, max-width 32rem by default, max-height 85vh and scrollable content.
- `Table`, `Tabs`, `Alert`, `Form`, `Input`, `Select`, `Textarea`, `Skeleton`, `PageLoader` and pagination primitives are shared under `src/components/ui/`.
- `BackButton` uses `ArrowLeft` and `useBackNavigation` with a validated parent fallback.

## Page composition

`DashboardLayout` provides the sidebar, sticky 56/64px header, breadcrumbs, refresh, search, notifications, theme toggle and a responsive main area with 12/16/24/32px padding. Domain pages compose cards, tables, tabs, dialogs and status badges within that shell.

## Accessibility and state rules

Controls need visible focus rings, labels or accessible names, disabled pending states and keyboard-operable dialogs. Status colours must not be the sole meaning carrier. Loading, empty, error and permission-denied states are separate content states.

## Improvement boundary

Proposed future improvements may consolidate token naming and remove legacy starter CSS, but Phase 8 does not alter the implemented component API or styling.
