# Vendor Portal

**Route:** `/vendor-portal`  
**Access:** Vendor-facing flow; not an internal staff route.

Purpose is vendor registration, RFQ/quotation and invoice-related submission where exposed. Sections include registration identity, quote/invoice forms, uploads and submission status. Actions are register, quote, upload and submit; validation is vendor API and required evidence. Dependency is `VendorPortal`, vendor-facing services and upload components. Navigation must not expose internal records or roles. States are validation/upload failure, pending review, success, expired/invalid link and service error. Acceptance preserves stable supplier/RFQ identity.
