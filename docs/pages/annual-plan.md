# Annual Plan

**Route:** `/department/annual-plan/new`  
**Access:** Protected; departmental authorization applies.

## Contract

Purpose is annual-plan entry. Sections include plan metadata, department, planned items/values and supporting submission controls. Actions are enter, save or submit where exposed; validation is form and backend validation. Dependency is `NewAnnualPlan` and the relevant procurement/plan API client.

**Navigation:** Back returns to the department context. **Responsive:** multi-field forms stack. **States:** loading, draft, validation error, submit success/failure and denied access. **Acceptance:** documentation does not imply advanced budget enforcement; that remains a backend discovery item.
