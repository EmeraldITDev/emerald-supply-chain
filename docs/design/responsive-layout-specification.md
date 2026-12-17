# Responsive Layout Specification

**Classification:** Existing responsive behavior documented from layout classes and shared components. Exact page breakpoints are not inferred where a page uses custom CSS.

## Measured shell behavior

- `DashboardLayout` main padding: `p-3` on small screens, `sm:p-4`, `lg:p-6`, `xl:p-8`; bottom padding is increased for mobile navigation/viewport use.
- Header height: `h-14` on small screens and `sm:h-16` above the small breakpoint.
- Breadcrumbs are hidden in the desktop header below `md` and rendered in a horizontally scrollable mobile row.
- Trip request label is shown from `sm` upward; mobile uses the icon-only variant.
- Tailwind container is centered with 2rem padding and a 1400px `2xl` screen.

## Responsive patterns

- Tables should provide horizontal overflow or a deliberate compact/mobile representation; do not silently hide procurement columns.
- Dialogs use full width with a 32rem default maximum and internal scrolling; long MRF/SRF/PO details need finite-height content.
- Cards and forms should stack on narrow screens and retain readable labels and action order.
- Sidebar, breadcrumbs and Back buttons must remain reachable at touch-sized controls.
- Charts and report exports should preserve the selected filters and provide an understandable empty/error state at narrow widths.

## Verification matrix

| Viewport | Verify |
|---|---|
| Mobile | Header overflow, breadcrumb scroll, dialog height, form stacking, Back button, table access |
| Tablet | Sidebar/header transition, two-column forms, tabs, filter wrapping |
| Desktop | Navigation shell, dense tables, dashboards, charts, detail panels |

Mobile and desktop screenshots require authenticated local fixtures; none are claimed as captured by this pass.
