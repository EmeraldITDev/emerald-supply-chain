# Reports

**Route:** `/reports`  
**Access:** Protected; report permissions apply.

Purpose is cross-module reporting. Sections include report selectors, filters, charts/tables, detail sheets and exports. Actions are filter, open detail and export; validation is filter/API/export response. Dependency is `Reports`, reporting APIs, charts, table/export helpers. Back preserves report selection and filters; responsive charts/tables require controlled overflow. States are loading, empty, error and export failure. Acceptance keeps reports observational and linked to authoritative identifiers.
