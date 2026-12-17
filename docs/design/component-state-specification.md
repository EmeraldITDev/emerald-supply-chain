# Component State Specification

**Classification:** Cross-page state contract derived from existing components and page documentation.

| State | Required presentation | Interaction rule |
|---|---|---|
| Loading | `PageLoader`, skeleton or pending control appropriate to the surface | Do not expose duplicate submits; preserve surrounding context when partial data is available. |
| Empty | Explain what is empty and provide only an authorized next action | Do not present an empty state as an error. |
| Error | Actionable message, retry where safe, record/context identifier where useful | Keep core record details visible if a dependent Finance AP/QuickBooks request fails independently. |
| Permission denied | Explicit authorization message without mutation controls | Do not redirect to an unrelated page merely because an action is forbidden. |
| Not found | Distinguish missing record from denied access where the API permits | Provide the documented parent fallback. |
| Pending action | Disabled `PendingButton` or equivalent with progress feedback | Refresh authoritative state after completion. |
| Success | Confirmation tied to persisted result | Do not infer financial settlement or email delivery from UI success alone. |
| Unsaved changes | Confirmation before destructive navigation where implemented | Preserve form context where possible. |

## Shared evidence

`src/components/ui/PageLoader.tsx`, `PendingButton.tsx`, `error-boundary.tsx`, `alert.tsx`, `skeleton.tsx`, dialog primitives, notification/toast helpers and `useBackNavigation` are the reusable implementation anchors. Page specifications record where a page does not yet expose a distinct state.

## Permission and integration states

Backend authorization is authoritative. Finance AP and QuickBooks preview/read failures must not automatically block unrelated MRF/SRF/PO details. Write actions remain explicit and require the existing role and backend safeguards.
