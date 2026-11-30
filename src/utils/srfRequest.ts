import type { SRFRequest } from "@/contexts/AppContext";
import { getSrfRequesterDisplayName } from "@/utils/srfRequester";

/**
 * Convert an SRF from the API (snake_case or camelCase keys) into the
 * AppContext `SRFRequest` shape that SRF lists and `SRFDetailPanel` use.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toSrfRequest(srf: any): SRFRequest {
  return {
    id: String(srf.id ?? ""),
    formatted_id: srf.formatted_id,
    formattedId: srf.formattedId,
    legacy_id: srf.legacy_id,
    legacyId: srf.legacyId,
    title: srf.title,
    serviceType: srf.service_type || srf.serviceType || "",
    description: srf.description,
    duration: srf.duration || "",
    estimatedCost: String(srf.estimated_cost || srf.estimatedCost || 0),
    urgency: String(srf.urgency).toLowerCase(),
    justification: srf.justification,
    status: srf.status,
    date: srf.createdAt || srf.created_at || srf.date || "",
    requester: getSrfRequesterDisplayName(srf),
    department: srf.department,
    currentStage: srf.current_stage || srf.currentStage,
    workflowState: srf.workflow_state || srf.workflowState,
    createdAt: srf.createdAt || srf.created_at,
    updatedAt: srf.updatedAt || srf.updated_at,
  };
}
