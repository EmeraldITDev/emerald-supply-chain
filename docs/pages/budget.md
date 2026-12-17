# Budget Control

**Route:** `/budget`  
**Access:** Protected; budget permissions apply.

Purpose is the current budget-control view. Sections include budget summaries, plans, allocations and monitoring panels exposed by the implementation. Actions are only those present in the page/API; validation is backend response. Dependency is `BudgetControl` and project/budget APIs. Back preserves filters/section. Responsive cards and tables stack/scroll. States are loading, empty, incomplete-data, denied and error. Acceptance: this page is not documented as mandatory budget blocking or a new accounting authority.
