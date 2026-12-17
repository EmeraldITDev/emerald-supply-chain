# SCM Frontend Navigation Map

## Primary navigation

```mermaid
flowchart TD
  Auth[/auth] --> Dashboard[/dashboard]
  Dashboard --> Department[/department]
  Dashboard --> Executive[/executive]
  Dashboard --> Chairman[/chairman]
  Dashboard --> SCD[/supply-chain]
  Dashboard --> Procurement[/procurement]
  Dashboard --> Logistics[/logistics]
  Dashboard --> Warehouse[/warehouse]
  Dashboard --> Vendors[/vendors]
  Dashboard --> Reports[/reports]
  Dashboard --> Finance[/accounts-payable]
  Dashboard --> Projects[/projects]
  Dashboard --> Budget[/budget]
```

## Record navigation

```mermaid
flowchart LR
  List[Dashboard/list context] --> Detail[Record detail]
  Detail --> Edit[Edit/revision form]
  Edit --> Detail
  Detail --> Approval[Approval/review section]
  Approval --> Detail
  Detail --> Related[RFQ/PO/vendor/finance related view]
  Related --> Detail
  Detail --> List
```

The reusable `BackButton` and `useBackNavigation` preserve the originating route/context where available and provide a parent fallback for direct URLs. Record deep links from notifications must open the authoritative record route and actionable section when the notification supplies that intent.

## Route access boundaries

`ProtectedRoute` requires authentication. `ProcurementRoute` additionally uses `getScmRole` and `canAccessProcurementPage`; these frontend checks are not a replacement for backend permissions. Vendor-facing routes are intentionally distinct from staff pages. Unknown routes render `NotFound`.

## Navigation acceptance criteria

| ID | Criterion |
|---|---|
| NAV-001 | Login preserves a requested protected path and query. |
| NAV-002 | Detail-to-edit Back returns to the originating detail context, not a generic dashboard. |
| NAV-003 | Dashboard drill-downs restore filters, tabs, pagination and relevant scroll/section context where implemented. |
| NAV-004 | Notification deep links land on the record and actionable section, subject to authorization. |
| NAV-005 | Direct detail URLs have a safe parent fallback and do not create redirect loops. |
| NAV-006 | Closing dialogs/modals preserves the underlying list or dashboard context. |
