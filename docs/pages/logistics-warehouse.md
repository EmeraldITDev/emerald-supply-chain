# Logistics, Fleet and Warehouse Pages

**Routes:** `/trip-request`, `/trips`, `/trip-requests/:id`, `/trips/:id`, `/journeys/:id/feedback`, `/fleet/:id`, `/drivers/:id`, `/maintenance/:id`, `/logistics`, `/warehouse`.

## Logistics and fleet

Pages expose trip-request forms, pending approvals, trip details, quotations/vendor participation, journey feedback, passenger and scheduling information, fleet vehicles, drivers, maintenance and compliance documents. Shared dialogs provide create/edit/approve/reject, upload and confirmation actions.

Required states include draft, pending review, approved, rejected, changes requested, overdue/compliance warning, loading, empty and API error. Record detail pages must preserve originating list filters and provide a parent fallback for direct access.

## Warehouse

The warehouse page groups dashboard panels, inventory table/detail, item catalogue, locations/structure, stock movements/counts, receipts, low-stock alerts, barcode scanning and reports. Mutation controls are visible only where the backend permits them; frontend visibility is not authorization.

## Acceptance

Verify trip and fleet record navigation, approval restrictions, document handling, warehouse read/write role boundaries, inventory validation, low-stock/empty states, pagination and failed-operation recovery. Backend requirements: `LOG-001`, `FLEET-001`, `WH-001`, `WH-002`, `GRN-001`.
