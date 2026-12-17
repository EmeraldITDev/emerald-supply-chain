# Vendor-Facing Pages

**Routes:** `/vendor-portal`, `/vendor-registration-success`.

The vendor portal supports vendor-facing registration, RFQ/quotation and invoice-related interactions through vendor components and backend APIs. The registration-success page confirms completion without implying approval. Vendor-facing pages must not expose internal SCM roles, unrelated supplier records or internal approval controls.

Required states include validation failure, upload failure, pending review, successful submission, expired/invalid link where applicable and service error. Vendor submissions must preserve stable supplier/RFQ identity and remain subject to backend approval and reconciliation.

Acceptance covers registration, quote/document submission, invoice submission where exposed, retry behavior, privacy, responsive layout and safe return navigation.
