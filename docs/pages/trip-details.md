# Trip Details

**Routes:** `/trip-requests/:id`, `/trips/:id`  
**Access:** Protected; record-level logistics authorization applies.

Purpose is trip review and workflow. Sections include request identity, passengers, vendor/quotation, schedule, journey, documents and approval actions. Dependency is `TripRequestDetailPage`, `TripDetailPage`, logistics APIs and shared dialogs. Actions are approve/reject/edit/schedule where authorized; validation is backend state. Back returns to the exact trips/request list. States include loading, pending, approved, rejected, changes requested, overdue, denied and error. Acceptance preserves record identity and action permissions.
