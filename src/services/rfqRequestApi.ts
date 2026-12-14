/**
 * Multi-line RFQ module API (/api/rfq-requests, /api/vendors/rfq-requests).
 * The legacy MRF-linked RFQ flow stays in `rfqApi` (src/services/api.ts).
 */
import { API_BASE_URL } from '@/config/api';
import { apiRequest, apiRequestFull, getAuthToken, vendorApiRequest } from '@/services/api';
import type { ApiResponse } from '@/types';
import type { PaginatedResult } from '@/types/pagination';
import type {
  RfqAwardLineInput,
  RfqDetail,
  RfqExternalVendorResult,
  RfqInput,
  RfqListTab,
  RfqMeta,
  RfqQuoteInput,
  RfqRecommendation,
  RfqSummary,
  VendorRfqRequest,
} from '@/types/rfq-request';

const BASE = '/rfq-requests';
const enc = encodeURIComponent;

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** Quotation payload as multipart so an optional document can ride along. */
function quoteFormData(input: RfqQuoteInput, extra: Record<string, string> = {}): FormData {
  const fd = new FormData();
  fd.append('lines', JSON.stringify(input.lines));
  if (input.validUntil) fd.append('validUntil', input.validUntil);
  if (input.notes) fd.append('notes', input.notes);
  if (input.lateReason) fd.append('lateReason', input.lateReason);
  if (input.document) fd.append('document', input.document);
  Object.entries(extra).forEach(([k, v]) => fd.append(k, v));
  return fd;
}

export interface RfqListParams {
  tab?: RfqListTab;
  q?: string;
  page?: number;
  perPage?: number;
}

export const rfqRequestApi = {
  meta: () => apiRequest<RfqMeta>(`${BASE}/meta`),

  list: async (params: RfqListParams = {}): Promise<ApiResponse<PaginatedResult<RfqSummary>>> => {
    const qs = new URLSearchParams();
    if (params.tab) qs.set('tab', params.tab);
    if (params.q) qs.set('q', params.q);
    qs.set('page', String(params.page ?? 1));
    qs.set('per_page', String(params.perPage ?? 20));
    const res = await apiRequestFull(`${BASE}?${qs.toString()}`);
    if (!res.success) return { success: false, error: res.error, status: res.status };
    const body = res.body as {
      data?: RfqSummary[];
      meta?: { current_page: number; last_page: number; per_page: number; total: number };
    };
    const items = body.data ?? [];
    const meta = body.meta ?? { current_page: 1, last_page: 1, per_page: items.length, total: items.length };
    const from = meta.total === 0 ? null : (meta.current_page - 1) * meta.per_page + 1;
    return {
      success: true,
      data: {
        items,
        pagination: {
          page: meta.current_page,
          per_page: meta.per_page,
          total: meta.total,
          total_pages: meta.last_page,
          from,
          to: from === null ? null : from + items.length - 1,
        },
      },
    };
  },

  get: (id: string) => apiRequest<RfqDetail>(`${BASE}/${enc(id)}`),
  create: (input: RfqInput) => apiRequest<RfqDetail>(BASE, json('POST', input)),
  update: (id: string, input: RfqInput) => apiRequest<RfqDetail>(`${BASE}/${enc(id)}`, json('PUT', input)),
  submit: (id: string) => apiRequest<RfqDetail>(`${BASE}/${enc(id)}/submit`, json('POST', {})),
  cancel: (id: string, reason?: string) =>
    apiRequest<RfqDetail>(`${BASE}/${enc(id)}/cancel`, json('POST', { reason })),

  uploadAttachments: (id: string, files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('attachments[]', f));
    return apiRequest<RfqDetail>(`${BASE}/${enc(id)}/attachments`, { method: 'POST', body: fd });
  },
  deleteAttachment: (id: string, attachmentId: string) =>
    apiRequest<RfqDetail>(`${BASE}/${enc(id)}/attachments/${enc(attachmentId)}`, { method: 'DELETE' }),

  // ── Review ──────────────────────────────────────────────────────────────
  assignVendors: (id: string, lines: { rfq_item_id: number; vendor_ids: (string | number)[] }[]) =>
    apiRequest<RfqDetail>(`${BASE}/${enc(id)}/vendor-assignments`, json('PUT', { lines })),
  addExternalVendor: (input: { name: string; email: string; phone?: string }) =>
    apiRequest<RfqExternalVendorResult>(`${BASE}/external-vendors`, json('POST', input)),
  recommendations: (id: string) => apiRequest<RfqRecommendation[]>(`${BASE}/${enc(id)}/vendor-recommendations`),
  approve: (id: string) => apiRequest<RfqDetail>(`${BASE}/${enc(id)}/approve`, json('POST', {})),
  reject: (id: string, reason: string) =>
    apiRequest<RfqDetail>(`${BASE}/${enc(id)}/reject`, json('POST', { reason })),

  // ── Dispatch ────────────────────────────────────────────────────────────
  issue: (id: string, deadline?: string) =>
    apiRequest<RfqDetail>(`${BASE}/${enc(id)}/issue`, json('POST', deadline ? { deadline } : {})),
  resend: (id: string, vendorId: string) =>
    apiRequest<RfqDetail>(`${BASE}/${enc(id)}/vendors/${enc(vendorId)}/resend`, json('POST', {})),
  addVendors: (id: string, vendorIds: (string | number)[], rfqItemIds: number[]) =>
    apiRequest<RfqDetail>(
      `${BASE}/${enc(id)}/add-vendors`,
      json('POST', { vendor_ids: vendorIds, rfq_item_ids: rfqItemIds }),
    ),
  extendDeadline: (id: string, deadline: string, reason: string) =>
    apiRequest<RfqDetail>(`${BASE}/${enc(id)}/extend-deadline`, json('POST', { deadline, reason })),

  /** Opens the PDF a vendor receives in a new tab (authenticated fetch → blob URL). */
  openVendorPdf: async (id: string, vendorId: string): Promise<{ success: boolean; error?: string }> => {
    const { token } = getAuthToken();
    try {
      const res = await fetch(`${API_BASE_URL}${BASE}/${enc(id)}/vendors/${enc(vendorId)}/pdf`, {
        headers: { Accept: 'application/pdf', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        return { success: false, error: body?.error || body?.message || `Could not load PDF (${res.status})` };
      }
      const url = URL.createObjectURL(await res.blob());
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : 'Could not load PDF' };
    }
  },

  // ── Quotations / award ──────────────────────────────────────────────────
  recordOfflineQuotation: (id: string, vendorId: string, input: RfqQuoteInput) =>
    apiRequest<RfqDetail>(`${BASE}/${enc(id)}/offline-quotations`, {
      method: 'POST',
      body: quoteFormData(input, { vendorId }),
    }),
  submitAward: (id: string, lines: RfqAwardLineInput[]) =>
    apiRequest<RfqDetail>(`${BASE}/${enc(id)}/awards`, json('POST', { lines })),
  approveAward: (id: string) => apiRequest<RfqDetail>(`${BASE}/${enc(id)}/awards/approve`, json('POST', {})),
  rejectAward: (id: string, reason: string) =>
    apiRequest<RfqDetail>(`${BASE}/${enc(id)}/awards/reject`, json('POST', { reason })),
};

/** Vendor portal side of the multi-line RFQ. */
export const vendorRfqRequestApi = {
  get: (id: string) => vendorApiRequest<VendorRfqRequest>(`/vendors/rfq-requests/${enc(id)}`),
  submitQuotation: (id: string, input: RfqQuoteInput) =>
    vendorApiRequest<VendorRfqRequest>(`/vendors/rfq-requests/${enc(id)}/quotation`, {
      method: 'POST',
      body: quoteFormData(input),
    }),
  decline: (id: string, reason: string) =>
    vendorApiRequest<VendorRfqRequest>(`/vendors/rfq-requests/${enc(id)}/decline`, json('POST', { reason })),
};

export interface OnBehalfInvoiceStatus {
  eligible: boolean;
  vendor: { vendorId: string; name: string; isUnregistered: boolean } | null;
  canSubmit: boolean;
  reason: string | null;
  submitted: boolean;
  gateType?: string | null;
  document: { id?: string | number; fileName?: string; fileUrl?: string | null; uploadedAt?: string | null } | null;
}

/** Upload a vendor invoice on behalf of an unregistered (RFQ-external) vendor. */
export const vendorInvoiceOnBehalfApi = {
  status: (mrfId: string) =>
    apiRequest<OnBehalfInvoiceStatus>(`/mrfs/${enc(mrfId)}/vendor-invoice/on-behalf`),
  upload: (mrfId: string, file: File) => {
    const fd = new FormData();
    fd.append('invoice', file);
    return apiRequest<Record<string, unknown>>(`/mrfs/${enc(mrfId)}/vendor-invoice/on-behalf`, {
      method: 'POST',
      body: fd,
    });
  },
};
