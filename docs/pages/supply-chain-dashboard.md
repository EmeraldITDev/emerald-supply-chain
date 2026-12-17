# Supply Chain Director Dashboard

**Route:** `/supply-chain`  
**Access:** Protected; SCD permissions are backend-authoritative.

## Contract

Purpose is the SCD command centre and PO signature/action queue. Sections include procurement queues, PO cards and attach-signature action panels. Actions are open, sign or otherwise act only where permitted; validation is server workflow and signature validation. Dependency is `SupplyChainDashboard`, `SupplyChainCommandCentre`, procurement APIs and `recordDestination`.

**Navigation:** `?sign=` deep links to the actionable signature card and clears after handling; Back preserves the originating queue. **Responsive:** PO cards and signature panels scroll safely. **States:** loading, empty, missing record, API error, denied action and pending signature. **Acceptance:** signing remains distinct from generation, approval and payment.
