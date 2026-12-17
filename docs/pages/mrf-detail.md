# MRF Detail

**Route:** `/mrfs/:id`  
**Access:** Protected; record authorization is backend-owned.

## Contract

Purpose is complete MRF review. Sections include identity, line items, approval history, progress, documents, vendor/quotation context and authorized actions. Actions include edit, approve/reject/revise and document actions where permitted; validation is workflow state and backend authorization. Dependency is `MRFDetailPage` and procurement/document APIs.

**Navigation:** Back restores the originating list/tab/filter; direct URLs use procurement fallback. **Responsive:** detail sections collapse/scroll. **States:** loading, not found, denied, API error and populated record. **Acceptance:** unavailable payment data does not prevent core MRF details from rendering.
