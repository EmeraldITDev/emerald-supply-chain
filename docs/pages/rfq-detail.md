# RFQ Detail

**Route:** `/rfqs/:id`  
**Access:** Protected; RFQ role and record scope are backend-authoritative.

## Contract

Purpose is legacy/dedicated RFQ detail review. Sections include metadata, lines, vendor assignments, quote matrix, online/offline quotes, award/recommendation, revision history and documents. Actions are assign, review, evaluate and recommend where permitted; validation includes line/vendor completeness and workflow state. Dependency is `RFQDetailPage`, RFQ services and quotation/document APIs.

**Navigation:** Back returns to the source RFQ list/workspace. **Responsive:** quote matrix requires controlled horizontal scrolling. **States:** loading, no quotes, pending review, awarding, sourcing-only, error and denied. **Acceptance:** recommendation does not imply purchasing authority.
