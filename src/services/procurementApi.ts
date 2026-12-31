import { apiRequest, API_BASE_URL, getAuthToken } from '@/services/api';
import { parseTaxRate } from '@/utils/poTax';
import type { ApiResponse, MRF } from '@/types';
import type {
  POFormPayload,
  POTermsTemplate,
  PriceComparisonEntry,
  PriceComparisonRow,
} from '@/types/procurement';
import type {
  GetProcurementDocumentsParams,
  GRNGeneratePayload,
  GRNGenerateResponse,
  GRNPreviewParams,
  ProcurementDocumentsResponse,
  ProcurementDocument,
  UploadProcurementDocumentPayload,
  UploadProcurementDocumentsPayload,
  UploadProcurementDocumentsResponse,
  UploadProcurementDocumentsFailure,
} from '@/types/procurement-documents';
import type { WorkflowGatesResponse } from '@/types/workflow-gates';
import type { DeliveryConfirmationResponse } from '@/types/delivery-confirmation';
import type { FinanceSyncResponse } from '@/types/finance-sync';

/** Per-supplier resolution metadata from POST /mrfs/{id}/generate-po. */
export type ResolvedVendorEntry = {
  input?: { name?: string; email?: string };
  vendorId?: string;
  vendor_id?: string;
  action?: 'created' | 'linked_existing';
  onboardingEmailSent?: boolean;
  onboarding_email_sent?: boolean;
  status?: string;
};

/** Successful POST /mrfs/{id}/generate-po body (after `apiRequest` unwraps `data`). */
export type GeneratePOResponse = {
  mrf: MRF;
  po_url?: string;
  fast_tracked?: boolean;
  fastTracked?: boolean;
  resolvedVendors?: ResolvedVendorEntry[];
  resolved_vendors?: ResolvedVendorEntry[];
};

/**
 * Procurement API — PO generator + price comparison endpoints.
 * Every successful mutation dispatches the global `app:refresh` event so
 * other panels re-fetch.
 */

const dispatchRefresh = () => {
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new Event('app:refresh'));
    } catch {
      // no-op
    }
  }
};

/** Strip the local-only `_key` and coerce numerics before sending. */
function serializeRow(row: PriceComparisonRow) {
  const unit_price =
    typeof row.unit_price === 'string' && row.unit_price !== ''
      ? Number(row.unit_price)
      : row.unit_price;
  const quantity =
    typeof row.quantity === 'string' && row.quantity !== ''
      ? Number(row.quantity)
      : row.quantity;
  
  const serialized: any = {
    item_description: row.item_description,
    unit_price: typeof unit_price === 'number' ? unit_price : 0,
    quantity: typeof quantity === 'number' ? quantity : 0,
    // Per-line VAT %: null = default (7.5%), 0 = not taxed.
    tax_rate: parseTaxRate(row.tax_rate),
    is_selected: Boolean(row.is_selected),
    selection_reason: row.selection_reason || null,
  };
  
  // Include either vendor_id or manual_vendor (not both)
  if (row.vendor_id) {
    serialized.vendor_id = row.vendor_id;
  } else if (row.manual_vendor) {
    serialized.manual_vendor = row.manual_vendor;
  }
  
  return serialized;
}

export const procurementApi = {
  /** GET /api/po-terms-templates/{type} */
  getPOTermsTemplate: async (
    type: 'goods' | 'services' | 'logistics' | string
  ): Promise<ApiResponse<POTermsTemplate>> => {
    return apiRequest<POTermsTemplate>(
      `/po-terms-templates/${encodeURIComponent(type)}`
    );
  },

  /**
   * GET /api/mrfs/{id}/procurement-documents — Finance AP Phase 0.
   *
   * Lists procurement artefacts (POs, GRNs, invoices, etc.) associated with
   * the MRF and (when present) its SCM transaction. Filter by `type` or pass
   * `includeInactive: true` to surface superseded versions.
   */
  getProcurementDocuments: async (
    mrfId: string,
    params: GetProcurementDocumentsParams = {},
  ): Promise<ApiResponse<ProcurementDocumentsResponse>> => {
    const search = new URLSearchParams();
    if (params.type) search.set('type', params.type);
    if (params.includeInactive) search.set('include_inactive', 'true');
    const qs = search.toString();
    return apiRequest<ProcurementDocumentsResponse>(
      `/mrfs/${encodeURIComponent(mrfId)}/procurement-documents${qs ? `?${qs}` : ''}`,
    );
  },

  /** GET /api/mrfs/{id}?for_po=1 — lightweight hydrate for Create/Edit PO. */
  getMRFForPO: async (mrfId: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(
      `/mrfs/${encodeURIComponent(mrfId)}?for_po=1`,
    );
  },

  /**
   * GET /api/mrfs/{id}?include_pnl=1&include_documents=1 — MRF details hydrate
   * that seeds Budget vs Actuals + Procurement Documents without extra round-trips.
   */
  getMRFDetailsHydrate: async (mrfId: string): Promise<ApiResponse<MRF & {
    profitAndLoss?: import('@/types').ProfitAndLoss;
    procurementDocuments?: import('@/types/procurement-documents').ProcurementDocumentsResponse;
    procurement_documents?: import('@/types/procurement-documents').ProcurementDocumentsResponse;
  }>> => {
    return apiRequest(
      `/mrfs/${encodeURIComponent(mrfId)}?include_pnl=1&include_documents=1`,
    );
  },

  /**
   * GET /api/mrfs/{id}/workflow-gates — Finance AP Phase 3.
   *
   * Returns vendor invoice gate, delivery confirmation requirements, and
   * closure readiness. Legacy MRFs return `usesFinanceAp: false`.
   */
  getWorkflowGates: async (
    mrfId: string,
  ): Promise<ApiResponse<WorkflowGatesResponse>> => {
    return apiRequest<WorkflowGatesResponse>(
      `/mrfs/${encodeURIComponent(mrfId)}/workflow-gates`,
    );
  },

  /**
   * GET /api/mrfs/{id}/delivery-confirmation — Finance AP Phase 5.
   * Combined gate status + checklist + permissions for the
   * Delivery Confirmation panel.
   */
  getDeliveryConfirmation: async (
    mrfId: string,
  ): Promise<ApiResponse<DeliveryConfirmationResponse>> => {
    return apiRequest<DeliveryConfirmationResponse>(
      `/mrfs/${encodeURIComponent(mrfId)}/delivery-confirmation`,
    );
  },

  /**
   * POST /api/mrfs/{id}/confirm-delivery — manual close-out for stuck
   * delivery_confirmation_pending records (PM / SCD / admin).
   */
  confirmDelivery: async (
    mrfId: string,
    payload?: { delivery_notes?: string; delivery_confirmed_at?: string },
  ): Promise<ApiResponse<{
    mrf_id?: string;
    mrfId?: string;
    workflow_state?: string;
    workflowState?: string;
    status?: string;
  }>> => {
    return apiRequest(`/mrfs/${encodeURIComponent(mrfId)}/confirm-delivery`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    });
  },

  /**
   * GET /api/mrfs/{id}/finance-sync — Finance AP Phase 6.
   * Returns Finance AP routing status, last sync events, and case linkage.
   */
  getFinanceSync: async (
    mrfId: string,
  ): Promise<ApiResponse<FinanceSyncResponse>> => {
    return apiRequest<FinanceSyncResponse>(
      `/mrfs/${encodeURIComponent(mrfId)}/finance-sync`,
    );
  },

  /** GET /api/mrfs/{id}/price-comparisons */
  getPriceComparison: async (
    mrfId: string
  ): Promise<ApiResponse<PriceComparisonEntry[]>> => {
    return apiRequest<PriceComparisonEntry[]>(
      `/mrfs/${encodeURIComponent(mrfId)}/price-comparisons`
    );
  },

  /** PUT /api/mrfs/{id}/price-comparisons — bulk replace. */
  savePriceComparison: async (
    mrfId: string,
    rows: PriceComparisonRow[]
  ): Promise<ApiResponse<PriceComparisonEntry[]>> => {
    const body = { rows: rows.map(serializeRow) };
    const res = await apiRequest<PriceComparisonEntry[]>(
      `/mrfs/${encodeURIComponent(mrfId)}/price-comparisons`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      }
    );
    if (res.success) dispatchRefresh();
    return res;
  },

  /** POST /api/mrfs/{id}/generate-po with `save_as_draft: true`. */
  savePODraft: async (
    mrfId: string,
    payload: POFormPayload
  ): Promise<ApiResponse<GeneratePOResponse>> => {
    const res = await apiRequest<GeneratePOResponse>(
      `/mrfs/${encodeURIComponent(mrfId)}/generate-po`,
      {
        method: 'POST',
        body: JSON.stringify({ ...payload, save_as_draft: true }),
      }
    );
    if (res.success) dispatchRefresh();
    return res;
  },

  /** POST /api/mrfs/{id}/generate-po (finalise). */
  finalisePO: async (
    mrfId: string,
    payload: POFormPayload
  ): Promise<ApiResponse<GeneratePOResponse>> => {
    const { save_as_draft: _ignored, ...rest } = payload;
    void _ignored;
    const res = await apiRequest<GeneratePOResponse>(
      `/mrfs/${encodeURIComponent(mrfId)}/generate-po`,
      {
        method: 'POST',
        body: JSON.stringify(rest),
      }
    );
    if (res.success) dispatchRefresh();
    return res;
  },

  /**
   * DELETE /api/mrfs/{mrfId}/procurement-documents/{documentId} — remove an
   * uploaded procurement document (e.g. an accidentally attached file).
   */
  deleteProcurementDocument: async (
    mrfId: string,
    documentId: string | number,
  ): Promise<ApiResponse<{ id: string | number }>> => {
    const res = await apiRequest<{ id: string | number }>(
      `/mrfs/${encodeURIComponent(mrfId)}/procurement-documents/${encodeURIComponent(String(documentId))}`,
      { method: 'DELETE' },
    );
    if (res.success) dispatchRefresh();
    return res;
  },

  /**
   * POST /api/mrfs/{id}/procurement-documents — Phase 2.
   * Multipart upload of a supporting document (waybill, JCC, PFI, etc.).
   */
  uploadProcurementDocument: async (
    mrfId: string,
    { type, file }: UploadProcurementDocumentPayload,
  ): Promise<ApiResponse<ProcurementDocument>> => {
    const { token, expired } = getAuthToken();
    if (expired || !token) {
      return { success: false, error: 'Authentication token has expired. Please log in again.' };
    }
    const formData = new FormData();
    formData.append('type', type);
    formData.append('file', file);
    try {
      const response = await fetch(
        `${API_BASE_URL}/mrfs/${encodeURIComponent(mrfId)}/procurement-documents`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        },
      );
      const data = await response.json().catch(() => ({}));
      if (response.ok) dispatchRefresh();
      return {
        success: response.ok,
        data: (data?.data ?? data) as ProcurementDocument,
        error: data?.error || data?.message,
        status: response.status,
      };
    } catch (error) {
      console.error('uploadProcurementDocument failed:', error);
      return { success: false, error: 'Network error while uploading document.' };
    }
  },

  /**
   * POST /api/mrfs/{id}/procurement-documents — Phase 3 multi-file variant.
   * Sends `documents[i][file|type|remarks]` as multipart form data. Backend
   * responds with `{ uploaded: [...], failed: [...] }` so callers can surface
   * partial-success warnings.
   */
  uploadProcurementDocuments: async (
    mrfId: string,
    { documents }: UploadProcurementDocumentsPayload,
  ): Promise<ApiResponse<UploadProcurementDocumentsResponse>> => {
    const { token, expired } = getAuthToken();
    if (expired || !token) {
      return { success: false, error: 'Authentication token has expired. Please log in again.' };
    }
    if (!documents.length) {
      return { success: true, data: { uploaded: [], failed: [] } };
    }
    const formData = new FormData();
    // Laravel accepts flat file/type fields for a single PFI. Keep batch indices for all other uploads.
    if (documents.length === 1 && documents[0].type === 'pfi') {
      const doc = documents[0];
      formData.append('file', doc.file);
      formData.append('type', doc.type);
      if (doc.remarks) formData.append('remarks', doc.remarks);
    } else {
      documents.forEach((doc, i) => {
        formData.append(`documents[${i}][file]`, doc.file);
        formData.append(`documents[${i}][type]`, doc.type);
        if (doc.remarks) formData.append(`documents[${i}][remarks]`, doc.remarks);
      });
    }
    try {
      const response = await fetch(
        `${API_BASE_URL}/mrfs/${encodeURIComponent(mrfId)}/procurement-documents`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        },
      );
      const raw = await response.json().catch(() => ({}));

      const payload = (raw?.data ?? raw) as Partial<UploadProcurementDocumentsResponse> & {
        // Backend returns successful uploads under `documents`.
        documents?: ProcurementDocument[];
        // Legacy single-doc shape fallback.
        id?: number | string;
      };
      const uploaded: ProcurementDocument[] = Array.isArray(payload?.uploaded)
        ? (payload.uploaded as ProcurementDocument[])
        : Array.isArray(payload?.documents)
          ? payload.documents
          : payload && (payload as ProcurementDocument).id
            ? [payload as ProcurementDocument]
            : [];
      const failed: UploadProcurementDocumentsFailure[] = Array.isArray(payload?.failed)
        ? (payload.failed as UploadProcurementDocumentsFailure[])
        : [];
      const confirmed = response.ok && raw?.success !== false && uploaded.length > 0;
      if (confirmed) dispatchRefresh();
      const status = response.status;
      const validation = status === 422 && raw?.errors
        ? Object.values(raw.errors).flat().find((v): v is string => typeof v === 'string')
        : undefined;
      const hint = status === 401 || status === 419 ? 'Sign in again before retrying.'
        : status === 403 ? 'Upload blocked. Check your access or contact support.'
        : status === 413 ? 'The server rejected the upload size.'
        : status === 404 ? 'The request or upload route could not be found.'
        : status === 406 ? 'The cPanel web server rejected the multipart request before Laravel processed it. Retry once; if it persists, inspect ModSecurity/Apache logs.'
        : status === 422 ? validation || 'Check the file and document type.'
        : 'Upload could not be confirmed. Refresh the document list before retrying.';
      return {
        success: confirmed,
        data: { uploaded, failed },
        error: confirmed ? undefined : `HTTP ${status} — ${hint}`,
        status: response.status,
      };
    } catch (error) {
      console.error('uploadProcurementDocuments failed:', error);
      return { success: false, error: 'Network error while uploading documents.' };
    }
  },

  /**
   * GRN preview — Phase 2.
   * Uses GET when no line-item overrides are present, POST when they are
   * (the backend accepts the same body shape as `generate`).
   * Returns the PDF as a blob + object URL the caller can open in a tab.
   */
  previewGRN: async (
    mrfId: string,
    params: GRNPreviewParams = {},
  ): Promise<ApiResponse<{ blob: Blob; objectUrl: string }>> => {
    const { token, expired } = getAuthToken();
    if (expired || !token) {
      return { success: false, error: 'Authentication token has expired. Please log in again.' };
    }
    const needsPost =
      Array.isArray(params.lineItems) && params.lineItems.length > 0;
    const url = `${API_BASE_URL}/mrfs/${encodeURIComponent(mrfId)}/grn/preview`;
    try {
      let response: Response;
      if (needsPost) {
        response = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/pdf',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(buildGrnBody(params)),
        });
      } else {
        const qs = buildGrnQuery(params);
        response = await fetch(`${url}${qs ? `?${qs}` : ''}`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/pdf' },
        });
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        return {
          success: false,
          error: data?.error || data?.message || `Failed to preview GRN (${response.status})`,
          status: response.status,
        };
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      return { success: true, data: { blob, objectUrl } };
    } catch (error) {
      console.error('previewGRN failed:', error);
      return { success: false, error: 'Network error while previewing GRN.' };
    }
  },

  /** POST /api/mrfs/{id}/grn/generate — Phase 2. */
  generateGRN: async (
    mrfId: string,
    payload: GRNGeneratePayload,
  ): Promise<ApiResponse<GRNGenerateResponse>> => {
    const body = { confirm: payload.confirm ?? true, ...buildGrnBody(payload) };
    const res = await apiRequest<GRNGenerateResponse>(
      `/mrfs/${encodeURIComponent(mrfId)}/grn/generate`,
      { method: 'POST', body: JSON.stringify(body) },
    );
    if (res.success) dispatchRefresh();
    return res;
  },
};

/** Shared body builder so preview (POST) and generate share field shape. */
function buildGrnBody(p: GRNPreviewParams) {
  const out: Record<string, unknown> = {};
  // Prefer explicit dateOfReceipt; fall back to legacy receivedAt.
  const dateOfReceipt = p.dateOfReceipt ?? p.receivedAt;
  if (dateOfReceipt) out.dateOfReceipt = dateOfReceipt;
  if (p.deliveryNoteNumber) out.deliveryNoteNumber = p.deliveryNoteNumber;
  if (p.deliveryDate) out.deliveryDate = p.deliveryDate;
  if (p.carrierName) out.carrierName = p.carrierName;
  if (p.driverNumber) out.driverNumber = p.driverNumber;
  if (p.vehiclePlateNumber) out.vehiclePlateNumber = p.vehiclePlateNumber;
  if (p.comments) out.comments = p.comments;
  // Legacy aliases retained for backwards compat with earlier wiring.
  if (p.remarks && !p.comments) out.comments = p.remarks;
  if (p.grnNumber) out.grnNumber = p.grnNumber;
  if (Array.isArray(p.lineItems) && p.lineItems.length > 0) {
    out.lineItems = p.lineItems.map((li) => ({
      index: li.index,
      quantityReceived: li.quantityReceived,
    }));
  }
  return out;
}

function buildGrnQuery(p: GRNPreviewParams): string {
  const search = new URLSearchParams();
  const dateOfReceipt = p.dateOfReceipt ?? p.receivedAt;
  if (dateOfReceipt) search.set('dateOfReceipt', dateOfReceipt);
  if (p.deliveryNoteNumber) search.set('deliveryNoteNumber', p.deliveryNoteNumber);
  if (p.deliveryDate) search.set('deliveryDate', p.deliveryDate);
  if (p.carrierName) search.set('carrierName', p.carrierName);
  if (p.driverNumber) search.set('driverNumber', p.driverNumber);
  if (p.vehiclePlateNumber) search.set('vehiclePlateNumber', p.vehiclePlateNumber);
  if (p.comments) search.set('comments', p.comments);
  if (p.grnNumber) search.set('grnNumber', p.grnNumber);
  return search.toString();
}

/** True when the MRF is in a state that allows entering the PO generator. */
export function isMRFEligibleForPO(mrf: Partial<MRF> | null | undefined): boolean {
  if (!mrf) return false;
  const status = String(mrf.status ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '_');
  return (
    status === 'pending_po_upload' ||
    status === 'procurement' ||
    status === 'po_rejected'
  );
}

/** Convenience getter for the unsigned PDF link in either casing. */
export function getUnsignedPOUrl(mrf: Partial<MRF> | null | undefined): string | undefined {
  if (!mrf) return undefined;
  return mrf.unsigned_po_url ?? mrf.unsignedPOUrl ?? undefined;
}
export function getSignedPOUrl(mrf: Partial<MRF> | null | undefined): string | undefined {
  if (!mrf) return undefined;
  return mrf.signed_po_url ?? mrf.signedPOUrl ?? undefined;
}
