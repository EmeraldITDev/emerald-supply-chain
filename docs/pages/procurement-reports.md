# Procurement Reports

**Route:** `/reports/procurement`  
**Access:** Protected; report permissions apply.

Purpose is procurement-specific analysis and export. Sections include filters, PO/MRF/RFQ summaries, charts, tables and detail/export controls. Dependency is `ProcurementReports`, reporting APIs and export components. Actions are filter, paginate, open detail and export; validation is API/filter/export state. Back preserves report context. Responsive tables/charts scroll or stack. States are loading, empty, error, denied and export failure. Acceptance does not become a second workflow source.
