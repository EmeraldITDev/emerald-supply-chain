import type { MRFRequest } from "@/contexts/AppContext";
import type { MRF } from "@/types";
import { mrfCurrency } from "@/utils/currency";

/**
 * Convert an MRF from the API into the AppContext `MRFRequest` shape.
 */
export function toMrfRequest(mrf: MRF): MRFRequest {
  return {
    id: mrf.id,
    title: mrf.title,
    category: mrf.category,
    description: mrf.description,
    quantity: String(mrf.quantity),
    estimatedCost: String(mrf.estimated_cost || mrf.estimatedCost || 0),
    currency: mrfCurrency(mrf),
    urgency: String(mrf.urgency).toLowerCase(),
    justification: mrf.justification,
    status: mrf.status,
    date: mrf.created_at || mrf.date || "",
    requester: mrf.requester_name || mrf.requester || "Unknown",
    department: mrf.department,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    currentStage: (mrf.current_stage || mrf.currentStage || "submitted") as any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    approvalHistory: (mrf.approval_history || mrf.approvalHistory || []) as any,
    rejectionReason: mrf.rejection_reason || mrf.rejectionReason,
    isResubmission: mrf.is_resubmission || mrf.isResubmission,
    poNumber: mrf.po_number || mrf.poNumber,
    unsignedPOUrl: mrf.unsigned_po_url || mrf.unsignedPOUrl,
    signedPOUrl: mrf.signed_po_url || mrf.signedPOUrl,
    poVersion: mrf.po_version || mrf.poVersion || 1,
  };
}

/**
 * Status every MRF approval path ends on (SCD, executive or parallel first approval)
 * before procurement raises an RFQ. PO drafts use status "procurement", so they never match.
 */
export const MRF_READY_FOR_RFQ_STATUS = "procurement_review";

export function isMrfReadyForRfq(mrf: Pick<MRFRequest, "status">): boolean {
  const status = String(mrf.status ?? "").toLowerCase();
  return status === MRF_READY_FOR_RFQ_STATUS || status === "approved";
}
