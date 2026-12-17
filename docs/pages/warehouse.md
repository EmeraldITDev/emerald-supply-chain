# Warehouse

**Route:** `/warehouse`  
**Access:** Protected; warehouse write permissions are backend-authoritative.

Purpose is inventory and warehouse operations. Sections include dashboard, inventory/items, locations, movements/counts, receipts, low-stock alerts, scanning and reports. Actions are record movement, receive, count and manage structure where authorized; validation is item/quantity/location and server validation. Dependency is `Warehouse`, warehouse APIs and shared tables/dialogs. Back preserves warehouse subsection/filter context; responsive tables scroll. States are loading, empty, low stock, validation error, denied and API error. Acceptance preserves inventory auditability and prevents unauthorized mutation.
