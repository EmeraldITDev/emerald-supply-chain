// Keep every Procurement tab key in one place.
const TAB = {
  allMrfs: "all-mrfs",
  rfq: "rfq",
  purchaseOrders: "po",
} as const;

export function getRecordDestination(mrfId: string, state?: string | null): string {
  const id = encodeURIComponent(mrfId);

  switch (state) {
    case "po_generated":
      return `/supply-chain?sign=${id}`;
    case "procurement_review":
    case "procurement_approved":
    case "rfq_issued":
    case "quotations_received":
    case "quotations_evaluated":
    case "vendor_selected":
      return `/procurement?tab=${TAB.rfq}&open=${id}`;
    case "po_signed":
    case "delivery_confirmation_pending":
    case "delivery_confirmation_complete":
    case "finance_handoff_pending":
    case "finance_in_review":
    case "milestone_payment_in_progress":
      return `/procurement?tab=${TAB.purchaseOrders}&open=${id}`;
    default:
      return `/procurement?tab=${TAB.allMrfs}&open=${id}`;
  }
}
