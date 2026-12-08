import type { PaginatedResult } from '@/types/pagination';
import { API_BASE_URL } from '@/config/api';
import {
  buildListQueryParams,
  extractPaginatedItems,
  fetchAllListPages,
  listSortToApi,
  normalizePagination,
} from '@/utils/paginatedListApi';
import type {
  LoginCredentials,
  AuthResponse,
  MRF,
  CreateMRFData,
  SRF,
  CreateSRFData,
  RFQ,
  CreateRFQData,
  Quotation,
  CreateQuotationData,
  Vendor,
  VendorLookupMatch,
  VendorRegistration,
  CreateVendorRegistrationData,
  ApiResponse,
  FilterOptions,
  SortOptions,
  User,
} from '@/types';
import { RFQ_STANDARD_TERMS } from '@/data/rfqPoTermsTemplate';
import type { QuickBooksCheck, QuickBooksStatus } from '@/components/quickbooks/quickbooksLogic';

/**
 * Recover from Vite "Failed to fetch dynamically imported module" errors.
 * After a redeploy, the browser may hold an index.html referencing stale chunk
 * hashes. Retry once, then force a one-time reload so the user gets the fresh
 * bundle instead of a broken feature.
 */
async function safeDynamicImport<T>(loader: () => Promise<T>): Promise<T> {
  try {
    return await loader();
  } catch (err) {
    const msg = String((err as { message?: string })?.message ?? err);
    const isChunkError =
      /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|error loading dynamically imported module/i.test(
        msg,
      );
    if (!isChunkError) throw err;
    try {
      return await loader();
    } catch (err2) {
      if (typeof window !== 'undefined') {
        const KEY = '__lov_chunk_reload__';
        if (!sessionStorage.getItem(KEY)) {
          sessionStorage.setItem(KEY, '1');
          window.location.reload();
        }
      }
      throw err2;
    }
  }
}

export { API_BASE_URL };

/**
 * Retry fetch on transient network failures.
 * TypeError from fetch = network/DNS/CORS reject. HTTP errors bubble through
 * to the caller for normal handling. GET/HEAD only — never retry mutations.
 */
/**
 * Hard ceiling for a single fetch attempt. Without this, a stalled connection
 * (DB lock, dropped keep-alive) leaves the fetch promise
 * pending forever — which is what made "Save PO as draft" spin for hours. When
 * the ceiling is hit we abort so the caller's promise rejects and the UI can
 * recover instead of hanging indefinitely.
 */
const REQUEST_TIMEOUT_MS = 45_000;

/** Error thrown when a request exceeds REQUEST_TIMEOUT_MS. */
class RequestTimeoutError extends Error {
  constructor(url: string) {
    super(`Request to ${url} timed out after ${Math.round(REQUEST_TIMEOUT_MS / 1000)}s`);
    this.name = 'RequestTimeoutError';
  }
}

/**
 * Run a single fetch with an AbortController-based timeout. Composes with any
 * caller-provided signal so external cancellation still works.
 */
async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const callerSignal = init.signal ?? undefined;
  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) controller.abort();
    else callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    // Distinguish our timeout abort from a genuine caller-initiated abort or a
    // network TypeError. Surface a timeout as a retryable network-class error.
    if (timedOut && err instanceof DOMException && err.name === 'AbortError') {
      throw new RequestTimeoutError(url);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    if (callerSignal) callerSignal.removeEventListener('abort', onCallerAbort);
  }
}

async function fetchWithColdStartRetry(
  url: string,
  init: RequestInit,
  maxAttempts = 4,
): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase();
  const isIdempotent = method === 'GET' || method === 'HEAD';
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fetchWithTimeout(url, init, REQUEST_TIMEOUT_MS);
    } catch (err) {
      lastErr = err;
      // A timeout or network failure is retryable for idempotent reads only.
      // Mutations (POST/PUT/PATCH/DELETE) must never auto-retry — but they DO
      // benefit from the timeout above so the UI stops hanging.
      const retryable = err instanceof TypeError || err instanceof RequestTimeoutError;
      if (!isIdempotent || !retryable || attempt === maxAttempts) {
        throw err;
      }
      // Backoff: 1s, 3s, 6s (~10s total) for transient network failures.
      const delay = attempt === 1 ? 1000 : attempt === 2 ? 3000 : 6000;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastErr;
}

/**
 * Kick the backend awake early so Render cold starts overlap with first paint
 * instead of blocking the auth spinner. Fire-and-forget; never awaited.
 */
export function warmupBackend(): void {
  if (typeof window === 'undefined') return;
  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId =
      ctrl && typeof window !== 'undefined'
        ? window.setTimeout(() => ctrl.abort(), 15_000)
        : null;
    void fetch(`${API_BASE_URL}/health`, {
      method: 'GET',
      mode: 'cors',
      cache: 'no-store',
      signal: ctrl?.signal,
    })
      .catch(() => undefined)
      .finally(() => {
        if (timeoutId != null) window.clearTimeout(timeoutId);
      });
  } catch {
    /* ignore */
  }
}

const LOGOUT_BACKGROUND_MS = 4_000;

/** Revoke token on server without blocking UI (used after local session is cleared). */
function postLogoutInBackground(endpoint: string, token: string): void {
  if (typeof window === "undefined" || !token) return;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), LOGOUT_BACKGROUND_MS);

  void fetch(`${API_BASE_URL}${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    signal: controller.signal,
    keepalive: true,
  })
    .catch(() => undefined)
    .finally(() => window.clearTimeout(timeoutId));
}
export type { ApiResponse } from '@/types';

// Log the API URL being used (helpful for debugging in Lovable)
if (typeof window !== 'undefined') {
}

// Classify a thrown fetch error into a user-friendly message.
// fetch() throws a TypeError for network failures, DNS errors, and CORS rejections.
// We translate that into something a vendor (and a developer) can actually act on.
function classifyFetchError(error: unknown, endpoint: string): string {
  const url = `${API_BASE_URL}${endpoint}`;
  if (error instanceof RequestTimeoutError) {
    console.error(`[API] ${error.message}`);
    return (
      'The server took too long to respond and the request timed out. ' +
      'It may still be processing in the background — refresh in a moment to check. ' +
      'If this keeps happening, please try again shortly.'
    );
  }
  if (error instanceof DOMException && error.name === 'AbortError') {
    return 'The request was cancelled.';
  }
  if (error instanceof TypeError) {
    const msg = (error.message || '').toLowerCase();
    if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('load failed')) {
      // Most common cause in this app: backend CORS rejection or backend asleep/unreachable.
      console.error(
        `[API] Network/CORS failure calling ${url}.\n` +
        `Likely causes: (1) backend is offline or cold-starting, ` +
        `(2) backend CORS does not allow origin ${typeof window !== 'undefined' ? window.location.origin : 'this client'}, ` +
        `(3) no internet connection.`,
        error,
      );
      return (
        "Could not reach the registration server. This is usually a temporary network or CORS issue. " +
        "Please check your internet connection and try again in a few seconds. If the problem persists, contact support."
      );
    }
  }
  if (error instanceof Error) {
    console.error(`[API] Request to ${url} failed:`, error);
    return error.message;
  }
  console.error(`[API] Request to ${url} failed with unknown error:`, error);
  return 'Network error - please check your connection and try again.';
}

// Helper function to check if token is expired
const isTokenExpired = (tokenExpiry: string | null): boolean => {
  if (!tokenExpiry) return false; // If no expiry info, assume valid
  try {
    const expiryDate = new Date(tokenExpiry);
    return expiryDate < new Date();
  } catch {
    return false; // If invalid date, assume valid
  }
};

// Helper function to get auth token (check localStorage first, then sessionStorage)
export const getAuthToken = (): { token: string | null; expired: boolean } => {
  let token = localStorage.getItem('authToken');
  let tokenExpiry = localStorage.getItem('tokenExpiry');
  let storage: Storage = localStorage;
  
  // If not in localStorage, check sessionStorage
  if (!token) {
    token = sessionStorage.getItem('authToken');
    tokenExpiry = sessionStorage.getItem('tokenExpiry');
    storage = sessionStorage;
  }
  
  // Check if token is expired
  const expired = token ? isTokenExpired(tokenExpiry) : false;
  
  // If expired, clear token
  if (expired && token) {
    console.warn('Token expired, clearing session');
    storage.removeItem('authToken');
    storage.removeItem('userData');
    storage.removeItem('tokenExpiry');
    storage.removeItem('isAuthenticated');
    // Don't redirect here - let the API handle 401 responses
    return { token: null, expired: true };
  }
  
  return { token, expired: false };
};

// Helper function to get vendor auth token
const getVendorAuthToken = (): { token: string | null; expired: boolean } => {
  let token = localStorage.getItem('vendorAuthToken');
  let tokenExpiry = localStorage.getItem('vendorTokenExpiry');
  let storage: Storage = localStorage;
  
  // If not in localStorage, check sessionStorage
  if (!token) {
    token = sessionStorage.getItem('vendorAuthToken');
    tokenExpiry = sessionStorage.getItem('vendorTokenExpiry');
    storage = sessionStorage;
  }
  
  // Check if token is expired
  const expired = token ? isTokenExpired(tokenExpiry) : false;
  
  // If expired, clear token
  if (expired && token) {
    console.warn('Vendor token expired, clearing session');
    storage.removeItem('vendorAuthToken');
    storage.removeItem('vendorData');
    storage.removeItem('vendorTokenExpiry');
    return { token: null, expired: true };
  }
  
  return { token, expired: false };
};

// Helper function for API requests
export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  // Try regular auth token first, then vendor token as fallback
  let { token, expired } = getAuthToken();
  let isVendorToken = false;
  
  // If no regular token, check for vendor token (for vendor portal)
  if (!token) {
    const vendorTokenResult = getVendorAuthToken();
    if (vendorTokenResult.token) {
      token = vendorTokenResult.token;
      expired = vendorTokenResult.expired;
      isVendorToken = true;
    }
  }
  
  // If token is expired, return error immediately (unless this is a login/refresh request)
  const isAuthEndpoint = endpoint.includes('/auth/login') || endpoint.includes('/auth/refresh');
  if (expired && !isAuthEndpoint) {
    return {
      success: false,
      error: 'Authentication token has expired. Please log in again.',
    };
  }
  
  const isFormData = options.body instanceof FormData;
  const headers: HeadersInit = {
    'Accept': 'application/json',
    ...options.headers,
  };

  if (!isFormData && !options.headers?.['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  // Always include Authorization header with Bearer token if available
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const response = await fetchWithColdStartRetry(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    // Check if response is HTML (API not configured or unreachable)
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('text/html')) {
      console.error('API returned HTML instead of JSON. Check src/config/api.ts.');
      return {
        success: false,
        error: 'API server unreachable. Please check your connection and ensure the backend is running.',
      };
    }

    const text = await response.text();
    
    // Handle empty responses
    if (!text) {
      if (response.ok) {
        return { success: true, data: undefined as T };
      }
      return { success: false, error: 'Empty response from server' };
    }

    // Try to parse as JSON
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      console.error('Failed to parse API response as JSON:', text.substring(0, 100));
      return {
        success: false,
        error: 'Invalid response from server. Please ensure the API is properly configured.',
      };
    }

    // Handle 401 Unauthorized - token is invalid or expired
    if (response.status === 401) {
      // Clear invalid token (both regular and vendor tokens)
      if (isVendorToken) {
        localStorage.removeItem('vendorAuthToken');
        localStorage.removeItem('vendorData');
        localStorage.removeItem('vendorTokenExpiry');
        sessionStorage.removeItem('vendorAuthToken');
        sessionStorage.removeItem('vendorData');
        sessionStorage.removeItem('vendorTokenExpiry');
      } else {
        localStorage.removeItem('authToken');
        localStorage.removeItem('userData');
        localStorage.removeItem('tokenExpiry');
        localStorage.removeItem('isAuthenticated');
        sessionStorage.removeItem('authToken');
        sessionStorage.removeItem('userData');
        sessionStorage.removeItem('tokenExpiry');
        sessionStorage.removeItem('isAuthenticated');
      }
      
      // Redirect to login if we're in a browser context (only for non-auth endpoints)
      if (typeof window !== 'undefined' && !isAuthEndpoint) {
        if (window.location.pathname.includes('/vendor-portal')) {
          // Don't redirect vendors - let them see the error
        } else if (!window.location.pathname.includes('/auth')) {
          window.location.href = '/auth';
        }
      }
      
      return {
        success: false,
        error: 'Authentication failed. Please log in again.',
      };
    }

    if (!response.ok) {
      // Handle 404 Not Found - route not found
      if (response.status === 404) {
        const errorMsg = data.message || data.error || 'Route not found';
        // Provide helpful error message for route not found
        if (errorMsg.toLowerCase().includes('route') && errorMsg.toLowerCase().includes('not found')) {
          return {
            success: false,
            error: `API route not found. Please verify:\n1. Backend is deployed and running\n2. The endpoint in src/config/api.ts is correct\n3. Routes are cached on backend (php artisan route:cache)\n\nCurrent API URL: ${API_BASE_URL}${endpoint}`,
            status: response.status,
            raw: data,
          };
        }
      return {
        success: false,
        error: errorMsg,
        code: data.code,
        status: response.status,
        raw: data,
      };
    }
      
      // Handle validation errors
      if (data.errors && typeof data.errors === 'object') {
        const firstError = Object.values(data.errors)[0];
        const errorMessage = Array.isArray(firstError) ? firstError[0] : firstError;
        return {
          success: false,
          error: errorMessage || data.message || 'An error occurred',
          code: data.code,
          status: response.status,
          raw: data,
          // Populate fieldErrors so callers can highlight individual form fields
          fieldErrors: !Array.isArray(data.errors)
            ? (data.errors as Record<string, string | string[]>)
            : undefined,
        };
      }
      
      return {
        success: false,
        error: data.message || data.error || 'An error occurred',
        code: data.code,
        status: response.status,
        raw: data,
      };
    }

    // Extract `data` when the backend wraps payloads (e.g. many MRF endpoints). Bare JSON resources
    // (e.g. SRF supply-chain-director-approve/reject returning presentSrf()) stay intact when no `data` key.
    const responseData = (data && typeof data === 'object' && 'data' in data) ? data.data : data;

    return {
      success: true,
      data: responseData,
    };
  } catch (error) {
    return {
      success: false,
      error: classifyFetchError(error, endpoint),
    };
  }
}

/** Like apiRequest but returns the full parsed JSON body for paginated envelopes. */
export async function apiRequestFull(
  endpoint: string,
  options: RequestInit = {},
): Promise<{ success: boolean; body?: unknown; error?: string; status?: number }> {
  let { token, expired } = getAuthToken();
  if (!token) {
    const vendorTokenResult = getVendorAuthToken();
    token = vendorTokenResult.token;
    expired = vendorTokenResult.expired;
  }
  const isAuthEndpoint = endpoint.includes('/auth/login') || endpoint.includes('/auth/refresh');
  if (expired && !isAuthEndpoint) {
    return { success: false, error: 'Authentication token has expired. Please log in again.' };
  }

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...options.headers,
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const response = await fetchWithColdStartRetry(`${API_BASE_URL}${endpoint}`, { ...options, headers });
    const text = await response.text();
    if (!text) {
      return response.ok ? { success: true, body: undefined, status: response.status } : { success: false, error: 'Empty response from server', status: response.status };
    }
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return { success: false, error: 'Invalid response from server', status: response.status };
    }
    if (!response.ok) {
      const errObj = body as { message?: string; error?: string };
      return { success: false, error: errObj.message || errObj.error || 'An error occurred', status: response.status };
    }
    return { success: true, body, status: response.status };
  } catch (error) {
    return { success: false, error: classifyFetchError(error, endpoint) };
  }
}

function emptyPagination(total = 0): import('@/types/pagination').PaginationMeta {
  return { page: 1, per_page: 25, total, total_pages: 1, from: total ? 1 : null, to: total || null };
}

// Authentication API
export const authApi = {
  login: async (credentials: LoginCredentials): Promise<ApiResponse<AuthResponse>> => {
    return apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
  },

  logout: async (): Promise<ApiResponse<void>> => {
    return apiRequest<void>('/auth/logout', {
      method: 'POST',
    });
  },

  /** Fire-and-forget — call after clearing local storage so logout is instant. */
  revokeTokenInBackground: (token: string): void => {
    postLogoutInBackground('/auth/logout', token);
  },

  getCurrentUser: async (): Promise<ApiResponse<User>> => {
    return apiRequest<User>('/auth/me');
  },

  refreshToken: async (): Promise<ApiResponse<{ token: string; expiresAt: string }>> => {
    return apiRequest<{ token: string; expiresAt: string }>('/auth/refresh-token', {
      method: 'POST',
    });
  },

  updateProfile: async (data: { name?: string; department?: string; phone?: string }): Promise<ApiResponse<User>> => {
    return apiRequest<User>('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  changePassword: async (currentPassword: string, newPassword: string): Promise<ApiResponse<void>> => {
    return apiRequest<void>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({
        currentPassword,
        newPassword,
        newPassword_confirmation: newPassword,
      }),
    });
  },
};

// GRN API
export const grnApi = {
  requestGRN: async (mrfId: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${mrfId}/request-grn`, {
      method: 'POST',
    });
  },

  completeGRN: async (mrfId: string, grnFile: File): Promise<ApiResponse<MRF>> => {
    const { token, expired } = getAuthToken();
    
    if (expired || !token) {
      return {
        success: false,
        error: 'Authentication token has expired. Please log in again.',
      };
    }
    
    const formData = new FormData();
    formData.append('grn', grnFile);
    
    try {
      const response = await fetch(`${API_BASE_URL}/mrfs/${mrfId}/complete-grn`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formData,
      });

      // Handle 401 Unauthorized
      if (response.status === 401) {
        localStorage.removeItem('authToken');
        localStorage.removeItem('userData');
        localStorage.removeItem('tokenExpiry');
        localStorage.removeItem('isAuthenticated');
        sessionStorage.removeItem('authToken');
        sessionStorage.removeItem('userData');
        sessionStorage.removeItem('tokenExpiry');
        sessionStorage.removeItem('isAuthenticated');
        
        if (typeof window !== 'undefined' && !window.location.pathname.includes('/auth')) {
          window.location.href = '/auth';
        }
        
        return {
          success: false,
          error: 'Authentication failed. Please log in again.',
        };
      }

      const data = await response.json();
      return {
        success: response.ok,
        data: data.data || data,
        error: data.error || data.message,
      };
    } catch (error) {
      console.error('API request failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Network error - please check your connection',
      };
    }
  },
};

// User Management API — SCM writes supply_chain_role only (never hris_role)
export const userApi = {
  getAll: async (filters?: {
    supply_chain_role?: string;
    role?: string;
    search?: string;
    page?: number;
    per_page?: number;
  }): Promise<ApiResponse<User[]>> => {
    const params = new URLSearchParams();
    if (filters?.supply_chain_role) params.append('supply_chain_role', filters.supply_chain_role);
    else if (filters?.role) params.append('role', filters.role);
    if (filters?.search) params.append('search', filters.search);
    // Always bound requests — user directories should never pull unpaginated dumps.
    params.append('page', String(filters?.page ?? 1));
    params.append('per_page', String(filters?.per_page ?? 25));

    return apiRequest<User[]>(`/users?${params.toString()}`);
  },

  create: async (userData: {
    name: string;
    email: string;
    supply_chain_role: string;
    department?: string;
    password: string;
    is_admin?: boolean;
    can_manage_users?: boolean;
  }): Promise<ApiResponse<User>> => {
    return apiRequest<User>('/users', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
  },

  update: async (userId: number, userData: Partial<{
    name: string;
    email: string;
    supply_chain_role: string;
    department?: string;
    password?: string;
    is_admin?: boolean;
    can_manage_users?: boolean;
  }>): Promise<ApiResponse<User>> => {
    return apiRequest<User>(`/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(userData),
    });
  },

  delete: async (userId: number): Promise<ApiResponse<void>> => {
    return apiRequest<void>(`/users/${userId}`, {
      method: 'DELETE',
    });
  },
};

/** Vendor-selection justification — backend may read any key; also maps to price-comparison REASON. */
function selectionJustificationBody(text?: string | null): Record<string, string> {
  const t = (text ?? "").trim();
  if (!t) return {};
  return {
    selection_reason: t,
    selectionReason: t,
    remarks: t,
  };
}

// MRF API
export const mrfApi = {
  list: async (params?: {
    page?: number;
    per_page?: number;
    status?: string;
    search?: string;
    date_from?: string;
    date_to?: string;
    workflow_state?: string;
    workflow_states?: string;
    pending_for_role?: 'executive' | 'scd' | 'chairman';
    requester_id?: string | number;
    has_po?: boolean;
    po_list?: boolean;
    /** active | historical | completed | closed — server-side lifecycle filter */
    lifecycle?: string;
    /** Filter POs by selected vendor (vendor_id string or numeric PK). */
    vendor_id?: string | number;
    sort_by?: string;
    sort_direction?: 'asc' | 'desc';
    sort?: import('@/utils/listFilters').ListSort;
    /** Backend lightweight dropdown mode: returns max 20 minimal rows and skips heavy joins. */
    dropdown?: boolean;
  }): Promise<ApiResponse<PaginatedResult<MRF>>> => {
    const sortApi = params?.sort ? listSortToApi(params.sort) : null;
    const qs = buildListQueryParams({
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 25,
      status: params?.status,
      search: params?.search,
      date_from: params?.date_from,
      date_to: params?.date_to,
      workflow_state: params?.workflow_state,
      workflow_states: params?.workflow_states,
      pending_for_role: params?.pending_for_role,
      requester_id: params?.requester_id,
      has_po: params?.has_po ? 1 : undefined,
      po_list: params?.po_list ? 1 : undefined,
      lifecycle: params?.lifecycle,
      vendor_id: params?.vendor_id,
      sort_by: params?.sort_by ?? sortApi?.sort_by,
      sort_direction: params?.sort_direction ?? sortApi?.sort_direction,
      dropdown: params?.dropdown ? 1 : undefined,
    });
    const res = await apiRequestFull(`/mrfs?${qs.toString()}`);
    if (!res.success) {
      return { success: false, error: res.error };
    }
    if (Array.isArray(res.body)) {
      return {
        success: false,
        error:
          'MRF list returned an invalid server response. Redeploy the backend and run pending migrations, then refresh.',
      };
    }
    const { items, pagination } = extractPaginatedItems<MRF>(res.body);
    return {
      success: true,
      data: { items, pagination: pagination ?? emptyPagination(items.length) },
    };
  },

  getAll: async (filters?: FilterOptions, sort?: SortOptions): Promise<ApiResponse<MRF[]>> => {
    try {
      const items = await fetchAllListPages<MRF>(async (page, per_page) => {
        const listRes = await mrfApi.list({
          page,
          per_page,
          status: filters?.status,
          search: filters?.search,
          date_from: filters?.dateFrom,
          date_to: filters?.dateTo,
          sort_by: sort?.field,
          sort_direction: sort?.direction,
        });
        if (!listRes.success || !listRes.data) return { items: [] };
        return { items: listRes.data.items, pagination: listRes.data.pagination };
      });
      return { success: true, data: items };
    } catch {
      return { success: false, error: 'Failed to load MRFs' };
    }
  },

  getById: async (
    id: string,
    options?: {
      includePnl?: boolean;
      includeDocuments?: boolean;
      forPo?: boolean;
      freshPoUrls?: boolean;
    },
  ): Promise<ApiResponse<MRF & {
    profitAndLoss?: import('@/types').ProfitAndLoss;
    procurementDocuments?: import('@/types/procurement-documents').ProcurementDocumentsResponse;
    procurement_documents?: import('@/types/procurement-documents').ProcurementDocumentsResponse;
  }>> => {
    const qs = new URLSearchParams();
    if (options?.forPo) qs.set('for_po', '1');
    if (options?.includePnl) qs.set('include_pnl', '1');
    if (options?.includeDocuments) qs.set('include_documents', '1');
    if (options?.freshPoUrls) qs.set('fresh_po_urls', '1');
    const query = qs.toString();
    return apiRequest(`/mrfs/${encodeURIComponent(id)}${query ? `?${query}` : ''}`);
  },

  // Get full MRF details with all quotations
  getFullDetails: async (id: string): Promise<ApiResponse<{
    mrf: MRF;
    rfqs: Array<{
      id: string;
      title: string;
      status: string;
      vendors: any[];
    }>;
    quotations: Array<{
      id: string;
      rfqId: string;
      rfqTitle: string;
      vendor: any;
      totalAmount: number;
      status: string;
      attachments: any[];
    }>;
    statistics: {
      totalQuotations: number;
      totalRfqs: number;
      lowestBid: number;
      highestBid: number;
      averageBid: number;
    };
  }>> => {
    return apiRequest(`/mrfs/${id}/full-details`);
  },

  // Get MRF progress tracker (Phase 8 — phases, documents, schedule, routing)
  getProgressTracker: async (
    id: string,
    options?: {
      contractType?: string | null;
      mrf?: import('@/types').MRF;
      propPaymentSchedule?: import('@/types/payment-schedule').PaymentSchedule | null;
      propActiveByType?: import('@/types/procurement-documents').ProcurementDocumentsResponse['activeByType'];
      propStageTimestamps?: import('@/types/progress-tracker').ProgressTrackerStageTimestamps;
    },
  ): Promise<ApiResponse<import('@/types/progress-tracker').ProgressTrackerViewModel>> => {
    const res = await apiRequest<Record<string, unknown>>(
      `/mrfs/${encodeURIComponent(id)}/progress-tracker`,
    );
    if (res.success) {
      const { normalizeProgressTracker } = await safeDynamicImport(
        () => import('@/utils/normalizeProgressTracker'),
      );
      return {
        ...res,
        data: normalizeProgressTracker(res.data ?? {}, {
          contractType: options?.contractType,
          mrf: options?.mrf,
          propPaymentSchedule: options?.propPaymentSchedule,
          propActiveByType: options?.propActiveByType,
          propStageTimestamps: options?.propStageTimestamps,
        }),
      };
    }
    return res as unknown as ApiResponse<import('@/types/progress-tracker').ProgressTrackerViewModel>;
  },

  // Get available actions for current user on this MRF
  getAvailableActions: async (
    id: string,
    options?: { mrf?: import('@/types').MRF; userRole?: string | null },
  ): Promise<ApiResponse<import('@/types').AvailableActions>> => {
    const res = await apiRequest<import('@/types').AvailableActions>(
      `/mrfs/${id}/available-actions`,
    );
    if (res.success && res.data) {
      const { applyReadOnlyAvailableActions } = await import('@/utils/stripReadOnlyActions');
      let actions = res.data;
      if (options?.mrf) {
        const { enrichAvailableActions } = await import('@/utils/enrichFinanceRouting');
        actions = enrichAvailableActions(actions, options.mrf, options.userRole);
      }
      res.data = applyReadOnlyAvailableActions(actions);
    }
    return res;
  },

  /**
   * POST /api/mrfs/{id}/confirm-delivery — close out delivery_confirmation_pending.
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

  create: async (data: CreateMRFData): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>('/mrfs', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  createWithPFI: async (formData: FormData): Promise<ApiResponse<MRF>> => {
    const { token, expired } = getAuthToken();
    
    if (expired || !token) {
      return {
        success: false,
        error: 'Authentication token has expired. Please log in again.',
      };
    }
    
    try {
      const response = await fetch(`${API_BASE_URL}/mrfs`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          // Don't set Content-Type - browser will set it with boundary for FormData
        },
        body: formData,
      });

      // Handle 401 Unauthorized
      if (response.status === 401) {
        localStorage.removeItem('authToken');
        localStorage.removeItem('userData');
        localStorage.removeItem('tokenExpiry');
        localStorage.removeItem('isAuthenticated');
        sessionStorage.removeItem('authToken');
        sessionStorage.removeItem('userData');
        sessionStorage.removeItem('tokenExpiry');
        sessionStorage.removeItem('isAuthenticated');
        
        if (typeof window !== 'undefined' && !window.location.pathname.includes('/auth')) {
          window.location.href = '/auth';
        }
        
        return {
          success: false,
          error: 'Authentication failed. Please log in again.',
        };
      }

      const data = await response.json();
      return {
        success: response.ok,
        data: data.data || data,
        error: data.error || data.message,
      };
    } catch (error) {
      console.error('API request failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Network error - please check your connection',
      };
    }
  },

  update: async (id: string, data: Partial<MRF>): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  updateWithAttachments: async (id: string, formData: FormData): Promise<ApiResponse<MRF>> => {
    formData.set('_method', 'PUT');
    return apiRequest<MRF>(`/mrfs/${encodeURIComponent(id)}`, {
      method: 'POST',
      body: formData,
    });
  },

  // Legacy simple approve (deprecated - use workflow endpoints)
  approve: async (id: string, remarks?: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ remarks }),
    });
  },

  // Legacy simple reject (deprecated - use workflow endpoints)
  reject: async (id: string, reason: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  delete: async (id: string): Promise<ApiResponse<void>> => {
    return apiRequest<void>(`/mrfs/${id}`, {
      method: 'DELETE',
    });
  },

  // Resubmit a rejected MRF with updated data
  resubmit: async (id: string, data: {
    title?: string;
    description?: string;
    quantity?: number;
    estimated_cost?: number;
    justification?: string;
    category?: string;
  }): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/resubmit`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // ==========================================
  // Phase 2: Updated MRF Workflow Endpoints
  // ==========================================

  // Supply Chain Director approves MRF
  supplyChainDirectorApprove: async (id: string, remarks?: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/supply-chain-director-approve`, {
      method: 'POST',
      body: JSON.stringify({ action: 'approve', remarks }),
    });
  },

  // Supply Chain Director rejects MRF
  supplyChainDirectorReject: async (id: string, reason: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/supply-chain-director-reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  // Procurement Manager issues RFQ to vendors
  issueRFQ: async (id: string, vendorIds: string[], rfqData?: any): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/issue-rfq`, {
      method: 'POST',
      body: JSON.stringify({ vendor_ids: vendorIds, rfq_data: rfqData }),
    });
  },

  // Procurement Manager reviews vendor quotes and selects vendor
  selectVendor: async (
    id: string,
    vendorId: string,
    quotationId: string,
    selectionReason?: string,
  ): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/select-vendor`, {
      method: 'POST',
      body: JSON.stringify({
        vendor_id: vendorId,
        quotation_id: quotationId,
        ...selectionJustificationBody(selectionReason),
      }),
    });
  },

  // Procurement Manager deletes/clears PO
  deletePO: async (id: string): Promise<ApiResponse<MRF & {
    mrfId?: string;
    removedFromPoList?: boolean;
    invalidate?: string[];
  }>> => {
    return apiRequest(`/mrfs/${id}/po`, {
      method: 'DELETE',
    });
  },

  /** Bulk approve — same stage rules as individual approve (SCD / Executive / Chairman). */
  bulkApprove: async (
    ids: Array<string | number>,
    remarks?: string,
  ): Promise<ApiResponse<{
    succeeded: Array<{ id: string; workflowState?: string; message?: string }>;
    failed: Array<{ id: string; error: string; code?: string }>;
  }>> => {
    return apiRequest('/mrfs/bulk-approve', {
      method: 'POST',
      body: JSON.stringify({ ids, remarks }),
    });
  },

  /** Bulk reject — reason required. */
  bulkReject: async (
    ids: Array<string | number>,
    reason: string,
  ): Promise<ApiResponse<{
    succeeded: Array<{ id: string; workflowState?: string; message?: string }>;
    failed: Array<{ id: string; error: string; code?: string }>;
  }>> => {
    return apiRequest('/mrfs/bulk-reject', {
      method: 'POST',
      body: JSON.stringify({ ids, reason, remarks: reason }),
    });
  },

  /** Bulk delete — same permission/stage rules as individual DELETE /mrfs/{id}. */
  bulkDelete: async (
    ids: Array<string | number>,
  ): Promise<ApiResponse<{
    succeeded: Array<{ id: string; message?: string }>;
    failed: Array<{ id: string; error: string; code?: string }>;
  }>> => {
    return apiRequest('/mrfs/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
  },

  /** Export selected MRFs as JSON rows or trigger CSV download via format=csv. */
  bulkExport: async (
    ids: Array<string | number>,
    format: 'json' | 'csv' = 'json',
  ): Promise<ApiResponse<Array<Record<string, unknown>>>> => {
    return apiRequest('/mrfs/bulk-export', {
      method: 'POST',
      body: JSON.stringify({ ids, format }),
    });
  },

  // Procurement Manager discards an in-progress PO draft.
  // Backend ask: DELETE /api/mrfs/{id}/po-draft clears po_draft_saved_at,
  // is_po_draft, and any persisted draft payload without affecting the MRF
  // status or workflow_state. Returns the updated MRF row.
  discardPODraft: async (id: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/po-draft`, {
      method: 'DELETE',
    });
  },

  // Procurement Manager generates PO
  generatePO: async (id: string, poNumber: string, poFile?: File, items?: any[]): Promise<ApiResponse<MRF>> => {
    const { token, expired } = getAuthToken();
    
    if (expired || !token) {
      return {
        success: false,
        error: 'Authentication token has expired. Please log in again.',
      };
    }
    
    if (poFile) {
      // Validate file size (max 10MB)
      const maxSize = 10 * 1024 * 1024; // 10MB
      if (poFile.size > maxSize) {
        return { 
          success: false, 
          error: `File size (${(poFile.size / (1024 * 1024)).toFixed(2)}MB) exceeds maximum allowed size of 10MB` 
        };
      }

      // Validate file type
      const allowedTypes = ['.pdf', '.doc', '.docx'];
      const fileExtension = '.' + poFile.name.split('.').pop()?.toLowerCase();
      if (!allowedTypes.includes(fileExtension)) {
        return { 
          success: false, 
          error: `Invalid file type. Allowed types: ${allowedTypes.join(', ')}` 
        };
      }

      // If file is provided, use FormData
      const formData = new FormData();
      formData.append('po_number', poNumber);
      formData.append('unsigned_po', poFile);

      const headers: HeadersInit = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }


      try {
        const response = await fetch(`${API_BASE_URL}/mrfs/${id}/generate-po`, {
      method: 'POST',
          headers,
          body: formData,
        });

        // Handle 401 Unauthorized
        if (response.status === 401) {
          localStorage.removeItem('authToken');
          localStorage.removeItem('userData');
          localStorage.removeItem('tokenExpiry');
          localStorage.removeItem('isAuthenticated');
          sessionStorage.removeItem('authToken');
          sessionStorage.removeItem('userData');
          sessionStorage.removeItem('tokenExpiry');
          sessionStorage.removeItem('isAuthenticated');
          
          if (typeof window !== 'undefined' && !window.location.pathname.includes('/auth')) {
            window.location.href = '/auth';
          }
          
          return {
            success: false,
            error: 'Authentication failed. Please log in again.',
          };
        }

        let data;
        try {
          data = await response.json();
        } catch (parseError) {
          console.error('Failed to parse response:', parseError);
          return { 
            success: false, 
            error: `Server returned invalid response (Status: ${response.status})` 
          };
        }

        if (!response.ok) {
          console.error('PO generation failed:', {
            status: response.status,
            statusText: response.statusText,
            data,
          });

          // Handle validation errors
          if (data.errors) {
            const errorMessages = Object.entries(data.errors)
              .map(([field, messages]) => `${field}: ${Array.isArray(messages) ? messages.join(', ') : messages}`)
              .join('; ');
            return { success: false, error: errorMessages };
          }

          return { 
            success: false, 
            error: data.message || data.error || `Failed to generate PO (Status: ${response.status})` 
          };
        }

        return { success: true, data: data.data || data };
      } catch (error) {
        console.error('PO generation network error:', error);
        return { 
          success: false, 
          error: error instanceof Error ? error.message : 'Network error - unable to reach server' 
        };
      }
    } else {
      // If no file, send JSON - backend will create PO record without document generation
      
      // Use fetch directly to have better control over error handling
      // Try JSON first, but backend might expect FormData even without file
      const headers: HeadersInit = {
        'Accept': 'application/json',
      };
      
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      try {
        // First try: Send as JSON (preferred)
        headers['Content-Type'] = 'application/json';
        const requestBody: any = { po_number: poNumber };
        
        // Include items if provided
        if (items && items.length > 0) {
          requestBody.items = items.map(item => ({
            item_name: item.item_name || item.name,
            description: item.description || '',
            quantity: item.quantity || 0,
            unit: item.unit || 'pcs',
            unit_price: item.unit_price || item.unitPrice || 0,
            total_price: item.total_price || item.totalPrice || (item.quantity || 0) * (item.unit_price || item.unitPrice || 0),
            ...(item.rfq_item_id && { rfq_item_id: item.rfq_item_id }),
            ...(item.specifications && { specifications: item.specifications }),
          }));
        }
        
        let response = await fetch(`${API_BASE_URL}/mrfs/${id}/generate-po`, {
          method: 'POST',
          headers,
          body: JSON.stringify(requestBody),
        });
        
        // If 400 error, try sending as FormData (some backends require FormData even without file)
        if (response.status === 400) {
          const formData = new FormData();
          formData.append('po_number', poNumber);
          
          // Include items if provided
          if (items && items.length > 0) {
            items.forEach((item, index) => {
              formData.append(`items[${index}][item_name]`, item.item_name || item.name || '');
              formData.append(`items[${index}][description]`, item.description || '');
              formData.append(`items[${index}][quantity]`, String(item.quantity || 0));
              formData.append(`items[${index}][unit]`, item.unit || 'pcs');
              formData.append(`items[${index}][unit_price]`, String(item.unit_price || item.unitPrice || 0));
              formData.append(`items[${index}][total_price]`, String(item.total_price || item.totalPrice || (item.quantity || 0) * (item.unit_price || item.unitPrice || 0)));
              if (item.rfq_item_id) {
                formData.append(`items[${index}][rfq_item_id]`, item.rfq_item_id);
              }
            });
          }
          
          // Remove Content-Type header to let browser set it with boundary for FormData
          delete headers['Content-Type'];
          
          response = await fetch(`${API_BASE_URL}/mrfs/${id}/generate-po`, {
            method: 'POST',
            headers,
            body: formData,
          });
        }

        // Handle 401 Unauthorized
        if (response.status === 401) {
          localStorage.removeItem('authToken');
          localStorage.removeItem('userData');
          localStorage.removeItem('tokenExpiry');
          localStorage.removeItem('isAuthenticated');
          sessionStorage.removeItem('authToken');
          sessionStorage.removeItem('userData');
          sessionStorage.removeItem('tokenExpiry');
          sessionStorage.removeItem('isAuthenticated');
          
          if (typeof window !== 'undefined' && !window.location.pathname.includes('/auth')) {
            window.location.href = '/auth';
          }
          
          return {
            success: false,
            error: 'Authentication failed. Please log in again.',
          };
        }

        let data;
        try {
          data = await response.json();
        } catch (parseError) {
          console.error('Failed to parse response:', parseError);
          return { 
            success: false, 
            error: `Server returned invalid response (Status: ${response.status})` 
          };
        }

        if (!response.ok) {
          console.error('PO creation failed:', {
            status: response.status,
            statusText: response.statusText,
            data,
            requestBody: { po_number: poNumber },
            mrfId: id,
          });

          // Handle validation errors
          if (data.errors) {
            const errorMessages = Object.entries(data.errors)
              .map(([field, messages]) => `${field}: ${Array.isArray(messages) ? messages.join(', ') : messages}`)
              .join('; ');
            return { success: false, error: errorMessages };
          }

          // Return detailed error message - include full response for debugging
          const errorMessage = data.message || data.error || `Failed to create PO (Status: ${response.status})`;
          console.error('Backend error details:', {
            errorMessage,
            fullResponse: data,
            status: response.status,
          });
          
          return { 
            success: false, 
            error: errorMessage
          };
        }

        return { success: true, data: data.data || data };
      } catch (error) {
        console.error('PO creation network error:', error);
        return { 
          success: false, 
          error: error instanceof Error ? error.message : 'Network error - unable to reach server' 
        };
      }
    }
  },

  // Procurement sends selected vendor to Supply Chain Director for approval
  sendVendorForApproval: async (
    id: string,
    vendorId: string,
    quotationId?: string,
    selectionReason?: string,
  ): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/send-vendor-for-approval`, {
      method: 'POST',
      body: JSON.stringify({
        vendor_id: vendorId,
        ...(quotationId != null && quotationId !== ''
          ? { quotation_id: quotationId }
          : {}),
        ...selectionJustificationBody(selectionReason),
      }),
    });
  },

  // Supply Chain Director approves vendor selection
  approveVendorSelection: async (
    id: string,
    remarks?: string,
  ): Promise<ApiResponse<MRF & { vendorInvoiceGateOpen?: boolean }>> => {
    return apiRequest<MRF & { vendorInvoiceGateOpen?: boolean }>(`/mrfs/${id}/approve-vendor-selection`, {
      method: 'POST',
      body: JSON.stringify({ remarks }),
    });
  },

  // Supply Chain Director rejects vendor selection
  rejectVendorSelection: async (id: string, reason: string, comments?: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/reject-vendor-selection`, {
      method: 'POST',
      body: JSON.stringify({ reason, comments }),
    });
  },

  // Supply Chain Director uploads signed PO
  uploadSignedPO: async (id: string, signedPOFile: File): Promise<ApiResponse<MRF>> => {
    const { token, expired } = getAuthToken();
    
    if (expired || !token) {
      return {
        success: false,
        error: 'Authentication token has expired. Please log in again.',
      };
    }
    
    const formData = new FormData();
    formData.append('signed_po', signedPOFile);

    const headers: HeadersInit = {
      'Authorization': `Bearer ${token}`,
    };

    try {
      const response = await fetch(`${API_BASE_URL}/mrfs/${id}/upload-signed-po`, {
        method: 'POST',
        headers,
        body: formData,
      });

      // Handle 401 Unauthorized
      if (response.status === 401) {
        localStorage.removeItem('authToken');
        localStorage.removeItem('userData');
        localStorage.removeItem('tokenExpiry');
        localStorage.removeItem('isAuthenticated');
        sessionStorage.removeItem('authToken');
        sessionStorage.removeItem('userData');
        sessionStorage.removeItem('tokenExpiry');
        sessionStorage.removeItem('isAuthenticated');
        
        if (typeof window !== 'undefined' && !window.location.pathname.includes('/auth')) {
          window.location.href = '/auth';
        }
        
        return {
          success: false,
          error: 'Authentication failed. Please log in again.',
        };
      }

      const data = await response.json();
      if (!response.ok) {
        return { success: false, error: data.message || 'Failed to upload signed PO' };
      }
      return { success: true, data: data.data || data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Network error' };
    }
  },

  // Supply Chain Director rejects PO (returns to procurement)
  rejectPO: async (id: string, reason: string, comments?: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/reject-po`, {
      method: 'POST',
      body: JSON.stringify({ reason, comments }),
    });
  },

  // Finance processes payment
  processPayment: async (id: string): Promise<ApiResponse<MRF>> => {
    const res = await apiRequest<MRF>(`/mrfs/${id}/process-payment`, {
      method: 'POST',
    });
    if (!res.success && res.code === 'FINANCE_AP_ROUTED') {
      return { ...res, error: 'This MRF is routed to Finance AP — process the payment from the Finance AP system.' };
    }
    return res;
  },

  // Chairman approves final payment
  approvePayment: async (id: string): Promise<ApiResponse<MRF>> => {
    const res = await apiRequest<MRF>(`/mrfs/${id}/approve-payment`, {
      method: 'POST',
    });
    if (!res.success && res.code === 'FINANCE_AP_ROUTED') {
      return { ...res, error: 'This MRF is routed to Finance AP — chairman approval happens in the Finance AP system.' };
    }
    return res;
  },

  // Reject MRF at any workflow stage
  workflowReject: async (id: string, reason: string, comments?: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/workflow-reject`, {
      method: 'POST',
      body: JSON.stringify({ reason, comments }),
    });
  },

  // Download PO document
  downloadPO: async (id: string, poType: 'unsigned' | 'signed' = 'unsigned'): Promise<{ success: boolean; error?: string }> => {
    const { token, expired } = getAuthToken();
    
    if (expired || !token) {
      return {
        success: false,
        error: 'Authentication token has expired. Please log in again.',
      };
    }

    try {
      const endpoint = poType === 'signed' 
        ? `/mrfs/${id}/download-signed-po`
        : `/mrfs/${id}/download-po`;
      
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      // Handle 401 Unauthorized
      if (response.status === 401) {
        localStorage.removeItem('authToken');
        localStorage.removeItem('userData');
        localStorage.removeItem('tokenExpiry');
        localStorage.removeItem('isAuthenticated');
        sessionStorage.removeItem('authToken');
        sessionStorage.removeItem('userData');
        sessionStorage.removeItem('tokenExpiry');
        sessionStorage.removeItem('isAuthenticated');
        
        if (typeof window !== 'undefined' && !window.location.pathname.includes('/auth')) {
          window.location.href = '/auth';
        }
        
        return {
          success: false,
          error: 'Authentication failed. Please log in again.',
        };
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        return {
          success: false,
          error: errorData.message || errorData.error || `Failed to download PO (Status: ${response.status})`,
        };
      }

      // Get the filename from Content-Disposition header or use default
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `PO-${id}.pdf`;
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
        if (filenameMatch && filenameMatch[1]) {
          filename = filenameMatch[1].replace(/['"]/g, '');
        }
      }

      // Get the blob and create download link
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      return { success: true };
    } catch (error) {
      console.error('PO download error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Network error - unable to download PO',
      };
    }
  },

  // Executive approves MRF
  executiveApprove: async (id: string, remarks?: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/executive-approve`, {
      method: 'POST',
      body: JSON.stringify({ remarks }),
    });
  },

  // Executive rejects MRF
  executiveReject: async (id: string, reason: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/executive-reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  // Chairman approves MRF
  chairmanApprove: async (id: string, remarks?: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/chairman-approve`, {
      method: 'POST',
      body: JSON.stringify({ remarks }),
    });
  },

  // Chairman rejects MRF
  chairmanReject: async (id: string, remarks: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/chairman-reject`, {
      method: 'POST',
      body: JSON.stringify({ remarks, reason: remarks }),
    });
  },

  // Supply Chain Director final approval (quote/vendor selection approval before PO)
  supplyChainFinalApprove: async (id: string, remarks?: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/supply-chain-final-approve`, {
      method: 'POST',
      body: JSON.stringify({ remarks }),
    });
  },

  // Supply Chain Director final rejection (quote/vendor selection rejection)
  supplyChainFinalReject: async (id: string, reason: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/mrfs/${id}/supply-chain-final-reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  // Get contract types for MRF creation
  getContractTypes: async (): Promise<ApiResponse<import('@/types').ContractTypeResponse>> => {
    return apiRequest(`/mrfs/contract-types`);
  },

  // Get line item P&L for MRF
  getLineItemPnL: async (id: string): Promise<ApiResponse<import('@/types').ProfitAndLoss>> => {
    const res = await apiRequest<any>(`/mrfs/${id}/line-item-pnl`);
    if (res.success) {
      const { normalizeProfitAndLoss } = await import('@/utils/normalizeProfitAndLoss');
      const normalized = normalizeProfitAndLoss(res.data ?? res.raw);
      if (import.meta.env?.DEV && normalized.items.length === 0) {
        // eslint-disable-next-line no-console
        console.warn('[BugB/mrf.getLineItemPnL] empty after normalize', {
          id,
          rawKeys: res.data ? Object.keys(res.data) : [],
          raw: res.data,
        });
      }
      return { ...res, data: normalized };
    }
    return res as ApiResponse<import('@/types').ProfitAndLoss>;
  },
};

// SRF API
export const srfApi = {
  list: async (params?: {
    page?: number;
    per_page?: number;
    status?: string;
    search?: string;
    date_from?: string;
    date_to?: string;
    sort?: import('@/utils/listFilters').ListSort;
    include_line_items?: boolean;
  }): Promise<ApiResponse<PaginatedResult<SRF>>> => {
    const sortApi = params?.sort ? listSortToApi(params.sort) : null;
    const qs = buildListQueryParams({
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 25,
      status: params?.status,
      search: params?.search,
      date_from: params?.date_from,
      date_to: params?.date_to,
      sort_by: sortApi?.sort_by,
      sort_direction: sortApi?.sort_direction,
    });
    if (params?.include_line_items === false) {
      qs.set('include_line_items', 'false');
    }
    const res = await apiRequestFull(`/srfs?${qs.toString()}`);
    if (!res.success) {
      return { success: false, error: res.error };
    }
    const { items, pagination } = extractPaginatedItems<SRF>(res.body);
    return {
      success: true,
      data: { items, pagination: pagination ?? emptyPagination(items.length) },
    };
  },

  getAll: async (
    filters?: FilterOptions & import('@/types/srf-line-item').SrfListQuery,
  ): Promise<ApiResponse<SRF[]>> => {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.limit != null) params.append('limit', String(filters.limit));
    if (filters?.per_page != null) params.append('per_page', String(filters.per_page));
    if (filters?.page != null) params.append('page', String(filters.page));
    const includeItems = filters?.include_line_items ?? filters?.includeLineItems;
    // Default to false — line-item payloads are heavy and only needed on detail views.
    if (includeItems === true) params.append('include_line_items', 'true');
    else params.append('include_line_items', 'false');

    const res = await apiRequest<unknown>(`/srfs?${params.toString()}`);
    if (res.success) {
      const { normalizeSrfListPayload } = await import('@/utils/normalizeSrfApi');
      const list = normalizeSrfListPayload(res.data ?? res.raw);
      return { ...res, data: list as SRF[] };
    }
    return res as ApiResponse<SRF[]>;
  },

  fetchUi: async <T>(path: string, method: 'GET' | 'DELETE' = 'GET'): Promise<ApiResponse<T>> => {
    const { apiFetchUiPath } = await import('@/utils/apiUiPath');
    return apiFetchUiPath<T>(path, method);
  },

  getLineItem: async (
    srfId: string,
    itemId: string,
    options?: { path?: string },
  ): Promise<ApiResponse<import('@/types/srf-line-item').SrfLineItemDetailResponse>> => {
    const { normalizeLineItemDetail } = await import('@/utils/normalizeSrfApi');
    const res = options?.path
      ? await srfApi.fetchUi<unknown>(options.path, 'GET')
      : await apiRequest<unknown>(
          `/srfs/${encodeURIComponent(srfId)}/line-items/${encodeURIComponent(itemId)}`,
        );
    if (res.success) {
      return { ...res, data: normalizeLineItemDetail(res.data ?? res.raw) };
    }
    return res as ApiResponse<import('@/types/srf-line-item').SrfLineItemDetailResponse>;
  },

  getProgressTracker: async (
    srfId: string,
  ): Promise<ApiResponse<{ progress?: import('@/types/srf-line-item').SrfProgressStep[]; steps?: import('@/types/srf-line-item').SrfProgressStep[] }>> => {
    const res = await apiRequest<Record<string, unknown>>(
      `/srfs/${encodeURIComponent(srfId)}/progress-tracker`,
    );
    if (res.success && res.data) {
      const progress = (res.data.progress as unknown[]) ?? res.data.steps;
      const steps = (res.data.steps as unknown[]) ?? progress;
      return {
        ...res,
        data: {
          progress: progress as import('@/types/srf-line-item').SrfProgressStep[],
          steps: steps as import('@/types/srf-line-item').SrfProgressStep[],
        },
      };
    }
    return res as ApiResponse<{
      progress?: import('@/types/srf-line-item').SrfProgressStep[];
      steps?: import('@/types/srf-line-item').SrfProgressStep[];
    }>;
  },

  getById: async (
    id: string,
    options?: { path?: string },
  ): Promise<ApiResponse<import('@/types/srf-ui').SrfDetailPayload>> => {
    const { normalizeSrfDetail } = await import('@/utils/normalizeSrfApi');
    const res = options?.path
      ? await srfApi.fetchUi<unknown>(options.path, 'GET')
      : await apiRequest<unknown>(`/srfs/${encodeURIComponent(id)}`);
    if (res.success) {
      return { ...res, data: normalizeSrfDetail(res.data ?? res.raw) };
    }
    return res as ApiResponse<import('@/types/srf-ui').SrfDetailPayload>;
  },

  create: async (data: CreateSRFData): Promise<ApiResponse<SRF>> => {
    return apiRequest<SRF>('/srfs', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  createWithInvoice: async (formData: FormData): Promise<ApiResponse<SRF>> => {
    const { token, expired } = getAuthToken();
    
    if (expired || !token) {
      return {
        success: false,
        error: 'Authentication token has expired. Please log in again.',
      };
    }
    
    try {
      const response = await fetch(`${API_BASE_URL}/srfs`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          // Don't set Content-Type - browser will set it with boundary for FormData
        },
        body: formData,
      });

      // Handle 401 Unauthorized
      if (response.status === 401) {
        localStorage.removeItem('authToken');
        localStorage.removeItem('userData');
        localStorage.removeItem('tokenExpiry');
        localStorage.removeItem('isAuthenticated');
        sessionStorage.removeItem('authToken');
        sessionStorage.removeItem('userData');
        sessionStorage.removeItem('tokenExpiry');
        sessionStorage.removeItem('isAuthenticated');
        
        if (typeof window !== 'undefined' && !window.location.pathname.includes('/auth')) {
          window.location.href = '/auth';
        }
        
        return {
          success: false,
          error: 'Authentication failed. Please log in again.',
        };
      }

      const data = await response.json();
      return {
        success: response.ok,
        data: data.data || data,
        error: data.error || data.message,
      };
    } catch (error) {
      console.error('API request failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Network error - please check your connection',
      };
    }
  },

  update: async (id: string, data: Partial<SRF>): Promise<ApiResponse<SRF>> => {
    return apiRequest<SRF>(`/srfs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  updateWithAttachments: async (id: string, formData: FormData): Promise<ApiResponse<SRF>> => {
    formData.set('_method', 'PUT');
    return apiRequest<SRF>(`/srfs/${encodeURIComponent(id)}`, {
      method: 'POST',
      body: formData,
    });
  },

  delete: async (id: string): Promise<ApiResponse<void>> => {
    return apiRequest<void>(`/srfs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  /**
   * POST `/srfs/{id}/supply-chain-director-approve` (full URL: `{API_BASE}/srfs/...`, base usually ends with `/api`).
   * Body: optional `remarks` only; Laravel ignores `action` if present.
   * Success: HTTP 200 with bare `presentSrf()` JSON (no `{ success, data }` wrapper) — `apiRequest` treats that as `data` when the object has no `data` key.
   */
  // Manual resend of the requester "SRF Approved" email (SCD/admin). Removable
  // together with ResendSrfApprovalEmailButton.
  resendApprovalEmail: async (id: string): Promise<ApiResponse<{ recipient: string }>> => {
    return apiRequest<{ recipient: string }>(
      `/srfs/${encodeURIComponent(id)}/resend-approval-email`,
      { method: 'POST' },
    );
  },

  supplyChainDirectorApprove: async (id: string, remarks?: string): Promise<ApiResponse<SRF>> => {
    const trimmed = remarks?.trim();
    const body: { remarks?: string } = {};
    if (trimmed) body.remarks = trimmed;
    return apiRequest<SRF>(
      `/srfs/${encodeURIComponent(id)}/supply-chain-director-approve`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  /**
   * POST `/srfs/{id}/supply-chain-director-reject`. Body: `{ reason }` (required, min 5, max 2000 on server).
   * Success response shape same as approve (bare SRF JSON).
   */
  supplyChainDirectorReject: async (id: string, reason: string): Promise<ApiResponse<SRF>> => {
    return apiRequest<SRF>(`/srfs/${encodeURIComponent(id)}/supply-chain-director-reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  /** Procurement: selected quotation sent for Supply Chain Director approval (parallel to MRF). */
  sendVendorForApproval: async (
    id: string,
    vendorId: string,
    quotationId?: string,
    selectionReason?: string,
  ): Promise<ApiResponse<SRF>> => {
    return apiRequest<SRF>(`/srfs/${encodeURIComponent(id)}/send-vendor-for-approval`, {
      method: 'POST',
      body: JSON.stringify({
        vendor_id: vendorId,
        ...(quotationId != null && quotationId !== ''
          ? { quotation_id: quotationId }
          : {}),
        ...selectionJustificationBody(selectionReason),
      }),
    });
  },

  // Get line item P&L for SRF
  getLineItemPnL: async (id: string): Promise<ApiResponse<import('@/types').ProfitAndLoss>> => {
    const res = await apiRequest<any>(`/srfs/${id}/line-item-pnl`);
    if (res.success) {
      const { normalizeProfitAndLoss } = await import('@/utils/normalizeProfitAndLoss');
      return { ...res, data: normalizeProfitAndLoss(res.data ?? res.raw) };
    }
    return res as ApiResponse<import('@/types').ProfitAndLoss>;
  },
};

// RFQ API
export const rfqApi = {
  list: async (params?: {
    page?: number;
    per_page?: number;
    status?: string;
    search?: string;
    date_from?: string;
    date_to?: string;
    sort?: import('@/utils/listFilters').ListSort;
  }): Promise<ApiResponse<PaginatedResult<RFQ>>> => {
    const sortApi = params?.sort ? listSortToApi(params.sort) : null;
    const qs = buildListQueryParams({
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 25,
      status: params?.status,
      search: params?.search,
      date_from: params?.date_from,
      date_to: params?.date_to,
      sort_by: sortApi?.sort_by,
      sort_direction: sortApi?.sort_direction,
    });
    const res = await apiRequestFull(`/rfqs?${qs.toString()}`);
    if (!res.success) {
      return { success: false, error: res.error };
    }
    const { items, pagination } = extractPaginatedItems<RFQ>(res.body);
    return {
      success: true,
      data: { items, pagination: pagination ?? emptyPagination(items.length) },
    };
  },

  getAll: async (filters?: FilterOptions): Promise<ApiResponse<RFQ[]>> => {
    try {
      const items = await fetchAllListPages<RFQ>(async (page, per_page) => {
        const listRes = await rfqApi.list({ page, per_page, status: filters?.status });
        if (!listRes.success || !listRes.data) return { items: [] };
        return { items: listRes.data.items, pagination: listRes.data.pagination };
      });
      return { success: true, data: items };
    } catch {
      return { success: false, error: 'Failed to load RFQs' };
    }
  },

  getById: async (id: string): Promise<ApiResponse<RFQ>> => {
    return apiRequest<RFQ>(`/rfqs/${id}`);
  },

  create: async (data: CreateRFQData): Promise<ApiResponse<RFQ>> => {
    const payload: Record<string, unknown> = {
      description: data.description,
      quantity: data.quantity,
      estimatedCost: data.estimatedCost,
      estimated_cost: data.estimatedCost,
      deadline: data.deadline,
      vendorIds: data.vendorIds,
      vendor_ids: data.vendorIds,
      title: data.title,
      category: data.category,
      paymentTerms: data.paymentTerms,
      payment_terms: data.paymentTerms,
      notes: data.notes,
      additional_notes: data.notes,
      terms_and_conditions: (data as any).termsAndConditions,
      termsAndConditions: (data as any).termsAndConditions,
      delivery_terms: (data as any).deliveryTerms,
      deliveryTerms: (data as any).deliveryTerms,
      technical_requirements: (data as any).technicalRequirements,
      technicalRequirements: (data as any).technicalRequirements,
    };
    if (data.mrfId) {
      payload.mrfId = data.mrfId;
      payload.mrf_id = data.mrfId;
    }
    if (data.srfId) {
      payload.srfId = data.srfId;
      payload.srf_id = data.srfId;
    }
    if (data.customPaymentTerms) {
      payload.customPaymentTerms = data.customPaymentTerms;
      payload.custom_payment_terms = data.customPaymentTerms;
    }
    if (data.paymentTermMode) {
      payload.paymentTermMode = data.paymentTermMode;
      payload.payment_term_mode = data.paymentTermMode;
    }
    return apiRequest<RFQ>('/rfqs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  update: async (id: string, data: Partial<RFQ>): Promise<ApiResponse<RFQ>> => {
    return apiRequest<RFQ>(`/rfqs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Upload supporting documents for an RFQ (multipart).
  // Backend contract: POST /api/rfqs/:id/attachments, field name `attachments[]`.
  // Called after a successful rfqApi.create when the user attached files in
  // the RFQ create dialog (Bug C — Supporting Documents).
  uploadAttachments: async (
    rfqId: string,
    files: File[],
  ): Promise<ApiResponse<{ attachments?: unknown[] }>> => {
    if (!files || files.length === 0) {
      return { success: true, data: { attachments: [] } };
    }
    const formData = new FormData();
    for (const file of files) {
      formData.append('attachments[]', file, file.name);
    }
    return apiRequest(`/rfqs/${rfqId}/attachments`, {
      method: 'POST',
      body: formData,
    });
  },

  // ==========================================
  // Phase 2: RFQ Workflow Endpoints
  // ==========================================

  // Get all quotations for comparison (Procurement Manager)
  getQuotations: async (rfqId: string): Promise<ApiResponse<{
    rfq: RFQ;
    quotations: Array<{
      quotation: Quotation;
      vendor: Vendor;
      items: Array<{
        item_name: string;
        quantity: number;
        unit_price: number;
        total_price: number;
      }>;
    }>;
    statistics: {
      total_quotations: number;
      lowest_bid: number;
      highest_bid: number;
      average_bid: number;
    };
  }>> => {
    let res = await apiRequest<any>(`/rfqs/${rfqId}/quotations`);
    // Bug E — RFQ vendor response invisible on PM, 500 regression.
    // Always log full error context so we can attach to the backend ticket.
    if (!res?.success) {
      try {
        const stored = localStorage.getItem('user');
        const role = stored ? (JSON.parse(stored)?.role ?? 'unknown') : 'unknown';
        // eslint-disable-next-line no-console
        console.error('[BugE/getQuotations] failed', {
          rfqId,
          role,
          error: res?.error,
          status: (res as any)?.status,
          raw: (res as any)?.raw,
        });
      } catch {
        /* diagnostic only */
      }
      // Bug E — fallback: when the wrapped endpoint 5xx's, rebuild the same
      // shape from the flat `/quotations/rfq/{rfqId}` listing so the PM can
      // still see vendor responses. Remove once the wrapped endpoint is fixed.
      const status = (res as any)?.status;
      if (status === 0 || status === undefined || status >= 500) {
        try {
          const [flatRes, rfqRes] = await Promise.all([
            apiRequest<any>(`/quotations/rfq/${rfqId}`),
            apiRequest<any>(`/rfqs/${rfqId}`),
          ]);
          const flat: any[] = Array.isArray(flatRes?.data)
            ? flatRes.data
            : Array.isArray((flatRes?.data as any)?.data)
              ? (flatRes.data as any).data
              : [];
          if (flatRes?.success && flat.length >= 0) {
            const wrapped = flat.map((q: any) => ({
              quotation: q,
              vendor:
                q?.vendor ||
                (q?.vendor_id || q?.vendorId
                  ? {
                      id: q.vendor_id ?? q.vendorId,
                      name: q.vendor_name ?? q.vendorName ?? 'Vendor',
                    }
                  : null),
              items: Array.isArray(q?.items)
                ? q.items
                : Array.isArray(q?.line_items)
                  ? q.line_items
                  : [],
            }));
            const prices = wrapped
              .map((w) => Number(w.quotation?.total_amount ?? w.quotation?.totalAmount ?? w.quotation?.price ?? 0))
              .filter((n) => Number.isFinite(n) && n > 0);
            const statistics = {
              total_quotations: wrapped.length,
              lowest_bid: prices.length ? Math.min(...prices) : 0,
              highest_bid: prices.length ? Math.max(...prices) : 0,
              average_bid: prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : 0,
            };
            res = {
              success: true,
              data: {
                rfq: rfqRes?.data ?? null,
                quotations: wrapped,
                statistics,
                _fallback: true,
              } as any,
            } as any;
            // eslint-disable-next-line no-console
            console.warn('[BugE/getQuotations] using flat fallback', {
              rfqId,
              fallbackCount: wrapped.length,
            });
          }
        } catch (fallbackErr) {
          // eslint-disable-next-line no-console
          console.error('[BugE/getQuotations] fallback failed', fallbackErr);
        }
      }
    }
    // Bug E — backend may return quotations under several keys depending on serializer.
    // Normalize so downstream code can always read res.data.quotations.
    if (res?.success && res.data && !Array.isArray((res.data as any).quotations)) {
      const d: any = res.data;
      const list =
        d.data?.quotations ??
        d.results ??
        d.items ??
        (Array.isArray(d) ? d : null);
      if (Array.isArray(list)) {
        (res.data as any).quotations = list;
      }
    }
    // Item 2 — diagnostic: capture raw payload + caller role for PM vs SCD comparison.
    try {
      const stored = localStorage.getItem('user');
      const role = stored ? (JSON.parse(stored)?.role ?? 'unknown') : 'unknown';
      const sample = res?.data?.quotations?.[0];
      // eslint-disable-next-line no-console
      console.debug('[Item2/getQuotations]', {
        rfqId,
        role,
        success: res?.success,
        quotationCount: res?.data?.quotations?.length ?? 0,
        sampleKeys: sample ? Object.keys(sample) : [],
        sampleQuotationKeys: sample?.quotation ? Object.keys(sample.quotation) : [],
        sampleItemsLength: Array.isArray(sample?.items) ? sample.items.length : null,
      });
    } catch {
      /* diagnostic only */
    }
    return res;
  },

  // Select winning vendor (Procurement Manager)
  selectVendor: async (
    rfqId: string,
    quotationId: string,
    selectionReason?: string,
  ): Promise<ApiResponse<{
    rfq_id: string;
    status: string;
    selected_vendor: { id: string; name: string };
    selected_quotation: { id: string; total_amount: number };
  }>> => {
    return apiRequest(`/rfqs/${rfqId}/select-vendor`, {
      method: 'POST',
      body: JSON.stringify({
        quotation_id: quotationId,
        ...selectionJustificationBody(selectionReason),
      }),
    });
  },

  // Close RFQ without selection (Procurement Manager)
  close: async (rfqId: string, reason: string): Promise<ApiResponse<{ rfq_id: string; status: string }>> => {
    return apiRequest(`/rfqs/${rfqId}/close`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  // Mark RFQ as viewed by vendor (Vendor Portal)
  markViewed: async (rfqId: string): Promise<ApiResponse<{ success: boolean }>> => {
    return apiRequest(`/rfqs/${rfqId}/mark-viewed`, {
      method: 'POST',
    });
  },

  // Invite vendors to RFQ
  inviteVendors: async (rfqId: string, vendorIds: string[]): Promise<ApiResponse<RFQ>> => {
    return apiRequest<RFQ>(`/rfqs/${rfqId}/invite-vendors`, {
      method: 'POST',
      body: JSON.stringify({ vendor_ids: vendorIds }),
    });
  },
};

// Quotation API
export const quotationApi = {
  getAll: async (): Promise<ApiResponse<Quotation[]>> => {
    return apiRequest<Quotation[]>('/quotations');
  },

  getByVendor: async (vendorId: string): Promise<ApiResponse<Quotation[]>> => {
    return apiRequest<Quotation[]>(`/quotations/vendor/${vendorId}`);
  },

  getByRFQ: async (rfqId: string): Promise<ApiResponse<Quotation[]>> => {
    return apiRequest<Quotation[]>(`/quotations/rfq/${rfqId}`);
  },

  create: async (data: CreateQuotationData): Promise<ApiResponse<Quotation>> => {
    return apiRequest<Quotation>('/quotations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Submit quotation with line items (Vendor Portal)
  submit: async (rfqId: string, data: {
    quote_number?: string;
    total_amount: number;
    currency?: string;
    delivery_days?: number;
    delivery_date?: string;
    payment_terms?: string;
    validity_days?: number;
    warranty_period?: string;
    notes?: string;
    items: Array<{
      rfq_item_id?: string;
      item_name: string;
      quantity: number;
      unit: string;
      unit_price: number;
      specifications?: string;
    }>;
  }): Promise<ApiResponse<Quotation>> => {
    return apiRequest<Quotation>(`/rfqs/${rfqId}/submit-quotation`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  approve: async (id: string): Promise<ApiResponse<Quotation>> => {
    return apiRequest<Quotation>(`/quotations/${id}/approve`, {
      method: 'POST',
    });
  },

  reject: async (id: string, reason?: string, comments?: string): Promise<ApiResponse<Quotation>> => {
    return apiRequest<Quotation>(`/quotations/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason, comments }),
    });
  },

  // Close quotation (Procurement Manager)
  closeQuotation: async (id: string): Promise<ApiResponse<Quotation>> => {
    return apiRequest<Quotation>(`/quotations/${id}/close`, {
      method: 'POST',
    });
  },

  // Reopen quotation (Procurement Manager)
  reopenQuotation: async (id: string): Promise<ApiResponse<Quotation>> => {
    return apiRequest<Quotation>(`/quotations/${id}/reopen`, {
      method: 'POST',
    });
  },
};

/**
 * Item 7 — Per-submission evaluation surface.
 * Stores evaluator notes + numeric score against a vendor quotation so the
 * procurement comparison view shows the buyer's reasoning alongside metrics.
 * Backend ask: `PUT /api/quotations/{id}/evaluation` accepting
 * `{ evaluation_notes?: string, evaluation_score?: number }`, returning the
 * updated quotation row with `evaluation_notes`, `evaluation_score`, and
 * `evaluation_updated_at`.
 */
export const quotationEvaluationApi = {
  save: async (
    quotationId: string,
    body: { evaluation_notes?: string; evaluation_score?: number | null },
  ): Promise<ApiResponse<any>> => {
    return apiRequest(`/quotations/${quotationId}/evaluation`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },
};

// Helper function for vendor API requests (uses vendorAuthToken)
async function vendorApiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const { token, expired } = getVendorAuthToken();
  
  // If token is expired, return error immediately (unless this is a login request)
  const isAuthEndpoint = endpoint.includes('/auth/login') || endpoint.includes('/auth/refresh');
  if (expired && !isAuthEndpoint) {
    return {
      success: false,
      error: 'Authentication token has expired. Please log in again.',
    };
  }
  
  // Check if body is FormData - if so, don't set Content-Type (browser will set it with boundary)
  const isFormData = options.body instanceof FormData;
  
  const headers: HeadersInit = {
    'Accept': 'application/json',
    ...options.headers,
  };
  
  // Only set Content-Type for non-FormData requests
  if (!isFormData && !options.headers?.['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  // Always include Authorization header with Bearer token if available
  // Override any existing Authorization header to ensure we use the correct token
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  } else {
    // If no token and not an auth endpoint, log a warning
    if (!isAuthEndpoint) {
      console.warn('No vendor authentication token available for request:', endpoint);
    }
  }

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    // Check if response is HTML (API not configured or unreachable)
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('text/html')) {
      console.error('API returned HTML instead of JSON. Check src/config/api.ts.');
      return {
        success: false,
        error: 'API server unreachable. Please check your connection and ensure the backend is running.',
      };
    }

    const text = await response.text();
    
    // Handle empty responses
    if (!text) {
      if (response.ok) {
        return { success: true, data: undefined as T };
      }
      return { success: false, error: 'Empty response from server' };
    }

    // Try to parse as JSON
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      console.error('Failed to parse API response as JSON:', text.substring(0, 100));
      return {
        success: false,
        error: 'Invalid response from server. Please ensure the API is properly configured.',
      };
    }

    // Handle 401 Unauthorized - token is invalid or expired
    if (response.status === 401) {
      // Clear invalid vendor token
      localStorage.removeItem('vendorAuthToken');
      localStorage.removeItem('vendorData');
      localStorage.removeItem('vendorTokenExpiry');
      sessionStorage.removeItem('vendorAuthToken');
      sessionStorage.removeItem('vendorData');
      sessionStorage.removeItem('vendorTokenExpiry');
      
      // Don't reload the page - let the user see the error and handle it
      const errorMessage = data.error || data.message || 'Authentication failed. Please log in again.';
      
      return {
        success: false,
        error: errorMessage,
        status: 422,
        raw: data,
        fieldErrors:
          data.errors && typeof data.errors === 'object' && !Array.isArray(data.errors)
            ? (data.errors as Record<string, string | string[]>)
            : undefined,
      };
    }

    // Handle 422 Unprocessable Entity - validation errors
    if (response.status === 422) {
      // Extract validation errors from response
      let errorMessage = 'Validation failed. Please check your input.';
      
      // Log the full error response for debugging
      console.error('422 Validation Error Response:', {
        status: response.status,
        statusText: response.statusText,
        data: data,
        errors: data.errors,
        message: data.message,
        error: data.error,
      });
      
      if (data.errors && typeof data.errors === 'object') {
        // Laravel-style validation errors
        const errorMessages: string[] = [];
        Object.entries(data.errors).forEach(([field, messages]) => {
          if (Array.isArray(messages)) {
            errorMessages.push(...messages.map((msg: string) => `${field}: ${msg}`));
          } else if (typeof messages === 'string') {
            errorMessages.push(`${field}: ${messages}`);
          }
        });
        if (errorMessages.length > 0) {
          errorMessage = errorMessages.join(', ');
        }
      } else if (data.message) {
        errorMessage = data.message;
      } else if (data.error) {
        errorMessage = data.error;
      }
      
      return {
        success: false,
        error: errorMessage,
      };
    }

    if (!response.ok) {
      return {
        success: false,
        error: data.error || data.message || `HTTP ${response.status}: ${response.statusText}`,
      };
    }

    return {
      success: true,
      data: data.data !== undefined ? data.data : data,
    };
  } catch (error) {
    console.error('API request failed:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Network error. Please check your connection.',
    };
  }
}

// Vendor Portal API (for vendors to access their RFQs)
export const vendorPortalApi = {
  // Get all RFQs assigned to the logged-in vendor
  getAssignedRFQs: async (): Promise<ApiResponse<Array<{
    id: string;
    title: string;
    description: string;
    deadline: string;
    status: string;
    estimated_cost?: string | number;
    estimatedCost?: string | number;
    budget?: string | number;
    payment_terms?: string;
    paymentTerms?: string;
    category?: string;
    items: Array<{
      id: string;
      item_name: string;
      quantity: number;
      unit: string;
      specifications: string;
    }>;
    sent_at: string;
    viewed_at: string | null;
    responded: boolean;
    has_submitted_quote: boolean;
  }>>> => {
    return vendorApiRequest('/vendors/rfqs');
  },

  // Get vendor's submitted quotations
  getMyQuotations: async (): Promise<ApiResponse<Quotation[]>> => {
    return vendorApiRequest<Quotation[]>('/vendors/quotations');
  },

  // Delete a quotation
  deleteQuotation: async (quotationId: string): Promise<ApiResponse<void>> => {
    return vendorApiRequest<void>(`/vendors/quotations/${quotationId}`, {
      method: 'DELETE',
    });
  },

  // ===== Phase 4: Finance AP vendor invoice portal =====
  // List MRFs where the authenticated vendor is the selected vendor.
  listFinanceApMrfs: async (params?: {
    page?: number;
    per_page?: number;
  }): Promise<ApiResponse<{
    mrfs: Array<{
      mrfId: string;
      title: string;
      workflowState: string;
      vendorInvoiceGate: { canSubmit: boolean; gateType?: string | null; reason?: string | null };
      invoiceSubmitted: boolean;
    }>;
    pagination?: import('@/types/pagination').PaginationMeta;
  }>> => {
    const qs = buildListQueryParams({
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 25,
    });
    const res = await vendorApiRequest<{
      mrfs: Array<{
        mrfId: string;
        title: string;
        workflowState: string;
        vendorInvoiceGate: { canSubmit: boolean; gateType?: string | null; reason?: string | null };
        invoiceSubmitted: boolean;
      }>;
      pagination?: import('@/types/pagination').PaginationMeta;
    }>(`/vendor-portal/mrfs?${qs.toString()}`);
    if (!res.success || !res.data) {
      return { success: false, error: res.error };
    }
    return {
      success: true,
      data: {
        mrfs: Array.isArray(res.data.mrfs) ? res.data.mrfs : [],
        pagination: res.data.pagination,
      },
    };
  },

  // Per-MRF invoice submission status.
  getInvoiceStatus: async (mrfId: string): Promise<ApiResponse<{
    canSubmit: boolean;
    submitted: boolean;
    gateType?: string | null;
    reason?: string | null;
    document?: {
      id: string | number;
      fileName: string;
      fileUrl: string;
      uploadedAt: string;
      version?: number;
    } | null;
  }>> => {
    return vendorApiRequest(`/vendor-portal/mrfs/${mrfId}/invoice`);
  },

  // Upload the final vendor invoice for the given MRF (multipart, field name `invoice`).
  uploadInvoice: async (mrfId: string, file: File): Promise<ApiResponse<{
    document: {
      id: string | number;
      fileName: string;
      fileUrl: string;
      uploadedAt: string;
      version?: number;
    };
  }>> => {
    const formData = new FormData();
    formData.append('invoice', file);
    return vendorApiRequest(`/vendor-portal/mrfs/${mrfId}/invoice`, {
      method: 'POST',
      body: formData,
    });
  },

  // Submit quotation as a vendor (with proper vendor authentication)
  // Backend endpoint: POST /api/rfqs/:id/submit-quotation
  // Backend expects: rfq_id, items (with rfq_item_id, item_name, quantity, unit_price), 
  //                  delivery_days, payment_terms, validity_days, warranty_period, notes
  submitQuotation: async (
    rfqId: string,
    quotationData: {
      total_amount: number;
      delivery_date?: string;
      delivery_days?: number;
      payment_terms: string;
      validity_days: number;
      warranty_period?: string;
      notes?: string;
      items: Array<{
        item_name: string;
        quantity: number;
        unit: string;
        unit_price: number;
        specifications?: string;
        rfq_item_id?: string; // Add rfq_item_id if available
      }>;
      // Bug D — vendor-proposed custom payment schedule (sum-to-100 enforced client-side).
      payment_milestones?: Array<{
        label: string;
        percentage: number;
        trigger_condition: string;
      }>;
    },
    attachments?: File[]
  ): Promise<ApiResponse<Quotation>> => {
    // Calculate delivery_days from delivery_date if provided
    let deliveryDays = quotationData.delivery_days;
    if (quotationData.delivery_date && !deliveryDays) {
      const deliveryDate = new Date(quotationData.delivery_date);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      deliveryDate.setHours(0, 0, 0, 0);
      const diffTime = deliveryDate.getTime() - today.getTime();
      deliveryDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      if (deliveryDays < 0) deliveryDays = 0;
    }

    // Validate required fields
    if (!quotationData.total_amount || quotationData.total_amount <= 0) {
      return {
        success: false,
        error: 'Total amount is required and must be greater than zero.',
      };
    }
    
    if (!quotationData.delivery_date) {
      return {
        success: false,
        error: 'Delivery date is required.',
      };
    }
    
    if (!deliveryDays && deliveryDays !== 0) {
      return {
        success: false,
        error: 'Delivery days is required. Please provide a delivery date.',
      };
    }

    if (!quotationData.items || quotationData.items.length === 0) {
      return {
        success: false,
        error: 'At least one item is required.',
      };
    }

    // Prepare items array - backend expects rfq_item_id, item_name, quantity, unit_price
    // CRITICAL: Always normalize to an array — backend rejects with 422 if `items` is an object.
    let rawItems: any = quotationData.items;
    if (!Array.isArray(rawItems)) rawItems = rawItems ? [rawItems] : [];
    const items = rawItems.map((item: any) => ({
      item_name: item.item_name,
      quantity: item.quantity,
      unit_price: item.unit_price,
      ...(item.rfq_item_id && { rfq_item_id: item.rfq_item_id }),
    }));

    // Normalize attachments to always be an array
    let normalizedAttachments: File[] = [];
    if (attachments) {
      normalizedAttachments = Array.isArray(attachments) ? attachments : [attachments as any];
    }

    // Prepare the payload according to backend spec
    // Backend expects: price (required), deliveryDate (required), delivery_days, payment_terms, validity_days (required), etc.
    // Ensure validity_days is always provided (default to 30 if not specified, null, undefined, 0, or NaN)
    let validityDays = quotationData.validity_days;
    if (validityDays === null || validityDays === undefined || validityDays === 0 || isNaN(Number(validityDays))) {
      validityDays = 30; // Default to 30 days
    } else {
      validityDays = Number(validityDays); // Ensure it's a number
    }
    
    const payload: any = {
      rfq_id: rfqId,
      price: quotationData.total_amount, // Backend requires 'price' field
      deliveryDate: quotationData.delivery_date, // Backend requires 'deliveryDate' field (camelCase)
      items: Array.isArray(items) ? items : [items],
      attachments: [] as string[], // Always send as array; populated below if URLs exist
      delivery_days: deliveryDays || 0,
      payment_terms: quotationData.payment_terms,
      validity_days: validityDays, // Required by database - always include with default of 30
      ...(quotationData.warranty_period && { warranty_period: quotationData.warranty_period }),
      ...(quotationData.notes && { notes: quotationData.notes }),
      ...(quotationData.payment_milestones && quotationData.payment_milestones.length > 0
        ? { payment_milestones: quotationData.payment_milestones }
        : {}),
    };

    // Log full payload before sending so the shape can be verified during testing

    // If there are attachments, use FormData
    if (normalizedAttachments.length > 0) {
      const formData = new FormData();
      
      // Append each field individually - backend expects specific field names
      formData.append('rfq_id', rfqId);
      formData.append('price', payload.price.toString()); // Required: 'price' field
      formData.append('deliveryDate', payload.deliveryDate); // Required: 'deliveryDate' field (camelCase)
      formData.append('delivery_days', payload.delivery_days.toString());
      formData.append('payment_terms', payload.payment_terms);
      formData.append('validity_days', payload.validity_days.toString()); // Required: always include (default 30)
      if (payload.warranty_period) {
        formData.append('warranty_period', payload.warranty_period);
      }
      if (payload.notes) {
        formData.append('notes', payload.notes);
      }
      if (payload.payment_milestones) {
        formData.append('payment_milestones', JSON.stringify(payload.payment_milestones));
      }
      // Items must be sent as a single JSON-stringified array (not items[] loop)
      const itemsArray = Array.isArray(payload.items) ? payload.items : [payload.items];
      formData.append('items', JSON.stringify(itemsArray));

      // Attachments: append each File as a raw binary FormData entry under `attachments[]`.
      // NEVER JSON.stringify File objects — that produces "[{}]" on the backend.
      const flatAttachments = (Array.isArray(normalizedAttachments)
        ? normalizedAttachments
        : [normalizedAttachments] as any[])
        .flat(Infinity)
        .filter(Boolean);

      flatAttachments.forEach((file: any) => {
        if (file instanceof File || file instanceof Blob) {
          formData.append('attachments[]', file);
        } else if (typeof file === 'string' && file) {
          // Pre-uploaded URL string — send under a separate field so backend can persist it
          formData.append('attachment_urls[]', file);
        }
      });

      // Log every FormData entry so the shape can be verified during testing
      for (const [key, value] of formData.entries()) {
      }

      // Use vendorApiRequest with FormData
      return vendorApiRequest<Quotation>(`/rfqs/${rfqId}/submit-quotation`, {
        method: 'POST',
        body: formData,
        // Don't set Content-Type - browser will set it with boundary for FormData
        headers: {},
      });
    } else {
      // No attachments, use JSON
      
      return vendorApiRequest<Quotation>(`/rfqs/${rfqId}/submit-quotation`, {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: {
          'Content-Type': 'application/json',
        },
      });
    }
  },
};

// Vendor API
export const vendorApi = {
  /** Public vendor registration config: categories + complianceDocumentSlots (required flags). */
  getCategories: async (): Promise<ApiResponse<unknown>> => {
    return apiRequest<unknown>('/vendors/categories');
  },

  /**
   * List procurement vendors. By default the backend **excludes Inactive** rows
   * (merged duplicates). Pass `{ includeInactive: true }` (`?include_inactive=1`) to
   * audit rows not yet purged by `vendors:merge-duplicates --purge-merged`.
   */
  /**
   * Paginated vendor directory. Prefer this over getAll() for list views.
   */
  list: async (params?: {
    page?: number;
    per_page?: number;
    status?: string;
    category?: string;
    search?: string;
    sort_by?: string;
    sort_direction?: 'asc' | 'desc';
    includeInactive?: boolean;
    /** Backend lightweight dropdown mode: returns max 20 {id,name} rows. */
    dropdown?: boolean;
    /** Allow empty search to return Active vendors (RFQ Manual Select). */
    allowEmpty?: boolean;
    purpose?: 'rfq' | 'po' | 'manual_select';
    activeOnly?: boolean;
  }): Promise<ApiResponse<PaginatedResult<Vendor>>> => {
    const qs = buildListQueryParams({
      page: params?.page ?? 1,
      per_page: params?.per_page ?? 25,
      status: params?.status,
      category: params?.category,
      search: params?.search,
      sort_by: params?.sort_by ?? 'name',
      sort_direction: params?.sort_direction ?? 'asc',
      include_inactive: params?.includeInactive ? 1 : undefined,
      dropdown: params?.dropdown ? 1 : undefined,
      allow_empty: params?.allowEmpty ? 1 : undefined,
      purpose: params?.purpose,
      active_only: params?.activeOnly ? 1 : undefined,
    });
    const res = await apiRequestFull(`/vendors?${qs.toString()}`);
    if (!res.success) {
      return { success: false, error: res.error };
    }
    const { items, pagination } = extractPaginatedItems<Vendor>(res.body);
    return {
      success: true,
      data: { items, pagination: pagination ?? emptyPagination(items.length) },
    };
  },

  getAll: async (filters?: FilterOptions): Promise<ApiResponse<Vendor[]>> => {
    try {
      const items = await fetchAllListPages<Vendor>(async (page, per_page) => {
        const listRes = await vendorApi.list({
          page,
          per_page,
          status: filters?.status,
          category: filters?.category,
          search: filters?.search,
          includeInactive: filters?.includeInactive,
        });
        if (!listRes.success || !listRes.data) return { items: [] };
        return { items: listRes.data.items, pagination: listRes.data.pagination };
      });
      return { success: true, data: items };
    } catch {
      return { success: false, error: 'Failed to load vendors' };
    }
  },

  getById: async (id: string): Promise<ApiResponse<Vendor>> => {
    return apiRequest<Vendor>(`/vendors/${id}`);
  },

  exportDirectory: async (
    format: 'pdf' | 'xlsx',
    params: {
      columns: string[];
      search?: string;
      status?: string;
      category?: string;
      limit?: string | number;
    },
  ): Promise<ApiResponse<Blob>> => {
    const { token, expired } = getAuthToken();
    if (expired || !token) {
      return { success: false, error: 'Authentication token has expired. Please log in again.' };
    }

    const qs = buildListQueryParams({
      format,
      columns: params.columns.join(','),
      search: params.search,
      status: params.status,
      category: params.category,
      limit: params.limit,
    });

    try {
      const response = await fetch(`${API_BASE_URL}/vendors/export?${qs.toString()}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.status === 403) {
        return { success: false, error: 'You do not have permission to export the vendor directory.' };
      }
      if (!response.ok) {
        const text = await response.text();
        try {
          const body = JSON.parse(text) as { error?: string; message?: string };
          return { success: false, error: body.error || body.message || `Export failed (${response.status})` };
        } catch {
          return { success: false, error: `Export failed (${response.status})` };
        }
      }
      return { success: true, data: await response.blob() };
    } catch (e: unknown) {
      return { success: false, error: e instanceof Error ? e.message : 'Export failed' };
    }
  },

  exportDirectoryRows: async (params: {
    columns: string[];
    search?: string;
    status?: string;
    category?: string;
    limit?: string | number;
  }): Promise<
    ApiResponse<{
      headers: string[];
      rows: string[][];
      filterNote?: string | null;
    }>
  > => {
    const qs = buildListQueryParams({
      columns: params.columns.join(','),
      search: params.search,
      status: params.status,
      category: params.category,
      limit: params.limit,
    });
    const res = await apiRequest<{
      headers: string[];
      rows: string[][];
      filterNote?: string | null;
    }>(`/vendors/export/rows?${qs.toString()}`);
    if (res.success && res.data) {
      return { success: true, data: res.data };
    }
    return { success: false, error: res.error || 'Failed to load export rows' };
  },

  /**
   * Authoritative vendor duplicate lookup (email wins over name, case-insensitive).
   * Used by manual PO price comparison on blur of supplier name/email.
   */
  lookup: async (params: {
    email?: string;
    name?: string;
  }): Promise<ApiResponse<{ match: VendorLookupMatch | null }>> => {
    const search = new URLSearchParams();
    if (params.email?.trim()) search.set('email', params.email.trim());
    if (params.name?.trim()) search.set('name', params.name.trim());
    if (!search.toString()) {
      return { success: true, data: { match: null } };
    }
    return apiRequest<{ match: VendorLookupMatch | null }>(
      `/vendors/lookup?${search.toString()}`,
    );
  },

  delete: async (id: string): Promise<ApiResponse<void>> => {
    return apiRequest<void>(`/vendors/${id}`, {
      method: 'DELETE',
    });
  },

  bulkDelete: async (ids: string[]): Promise<ApiResponse<{
    deleted: Array<{ vendorId: string; vendorName: string }>;
    failed: Array<{ vendorId: string; vendorName?: string; error: string; code?: string }>;
  }>> => {
    return apiRequest(`/vendors/bulk-delete`, {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
  },

  // Enhanced vendor registration with documents (with auto-retry for cold-start 5xx)
  register: async (data: {
    companyName: string;
    categories: string[];
    isOEMRepresentative: boolean;
    email: string;
    phone: string;
    alternatePhone?: string;
    address: string;
    city: string;
    state: string;
    country: string;
    postalCode?: string;
    taxId: string;
    contactPerson: string;
    contactPersonTitle?: string;
    contactPersonEmail?: string;
    contactPersonPhone?: string;
    website?: string;
    yearEstablished?: number;
    numberOfEmployees?: string;
    annualRevenue?: string;
    documents: Array<{
      type: string;
      fileName: string;
      fileData: string;
      fileSize: number;
      expiryDate?: string;
    }>;
  }): Promise<ApiResponse<VendorRegistration>> => {
    const attempt = () => apiRequest<VendorRegistration>('/vendors/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    const result = await attempt();
    if (!result.success && (result.error?.includes('Server') || result.error?.includes('Network') || result.error?.includes('fetch'))) {
      // Auto-retry once after a short delay (handles cold-start 5xx)
      await new Promise(r => setTimeout(r, 1500));
      return attempt();
    }
    return result;
  },

  // Legacy register method for simple registrations
  registerSimple: async (data: CreateVendorRegistrationData & { documents?: Array<{ file: File; type: string; name: string }> | File[] }): Promise<ApiResponse<VendorRegistration>> => {
    const formData = new FormData();
    
    // Required fields - always append
    formData.append('companyName', data.companyName || '');
    formData.append('category', data.category || '');
    formData.append('email', data.email || '');
    
    // Optional fields - only append if they have a value
    if (data.phone && data.phone.trim()) {
      formData.append('phone', data.phone);
    }
    if (data.address && data.address.trim()) {
      formData.append('address', data.address);
    }
    if (data.taxId && data.taxId.trim()) {
      formData.append('taxId', data.taxId);
    }
    if (data.contactPerson && data.contactPerson.trim()) {
      formData.append('contactPerson', data.contactPerson);
    }
    if (data.website && String(data.website).trim()) {
      formData.append('website', String(data.website).trim());
    }
    if (data.annualRevenue != null && String(data.annualRevenue).trim()) {
      formData.append('annual_revenue', String(data.annualRevenue).trim());
    }
    if (data.numberOfEmployees != null && String(data.numberOfEmployees).trim()) {
      formData.append('number_of_employees', String(data.numberOfEmployees).trim());
    }
    if (data.yearEstablished != null && String(data.yearEstablished).trim()) {
      formData.append('year_established', String(data.yearEstablished).trim());
    }
    const co = data.categoryOther?.trim();
    if (co) {
      formData.append('category_other', co);
      formData.append('categoryOther', co);
    }

    // Optional financial information
    if (data.financialInfo && typeof data.financialInfo === 'object') {
      const fi = data.financialInfo;
      if (fi.bankName != null && String(fi.bankName).trim()) formData.append('bank_name', String(fi.bankName).trim());
      if (fi.accountNumber != null && String(fi.accountNumber).trim()) formData.append('account_number', String(fi.accountNumber).trim());
      if (fi.accountName != null && String(fi.accountName).trim()) formData.append('account_name', String(fi.accountName).trim());
      if (fi.currency != null && String(fi.currency).trim()) formData.append('currency', String(fi.currency).trim());
      if (fi.countryCode != null && String(fi.countryCode).trim()) formData.append('financial_country_code', String(fi.countryCode).trim());
    }
    
    // Documents - append each file with its document type
    if (data.documents && data.documents.length > 0) {
      data.documents.forEach((doc, index) => {
        // Handle both { file, type, name } objects and plain File objects
        if (doc instanceof File) {
          formData.append('documents[]', doc);
          // Try to infer type from filename if possible
          formData.append(`document_types[]`, 'OTHER');
          formData.append(`document_names[]`, doc.name);
        } else {
          formData.append('documents[]', doc.file);
          formData.append(`document_types[]`, doc.type || 'OTHER');
          formData.append(`document_names[]`, doc.name || doc.file.name);
        }
      });
    }
    
    // Debug: Log FormData contents
    for (const [key, value] of formData.entries()) {
      if (value instanceof File) {
      } else {
      }
    }

    // Vendor registration doesn't require authentication (public endpoint)
    // But if admin is registering, include token
    const { token } = getAuthToken();
    const headers: HeadersInit = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    // Don't set Content-Type for FormData - browser will set it automatically with boundary
    // Setting it manually will break the multipart/form-data encoding

    try {
      const response = await fetch(`${API_BASE_URL}/vendors/register`, {
        method: 'POST',
        headers,
        body: formData,
      });

      // Check Content-Type BEFORE attempting to parse as JSON
      const contentType = response.headers.get('content-type');
      
      if (!contentType?.includes('application/json')) {
        const textResponse = await response.text();
        console.error('Expected JSON but got:', contentType);
        console.error('Response preview:', textResponse.substring(0, 300));
        
        // Check for common HTML patterns (server error pages, auth redirects)
        if (textResponse.trim().startsWith('<!') || textResponse.includes('<html')) {
          // Backend might be sleeping/cold starting - provide helpful message
          if (response.status === 503 || response.status === 502) {
            return {
              success: false,
              error: 'Server is starting up. Please try again in a few seconds.',
            };
          }
          return {
            success: false,
            error: `Server returned an error page (Status: ${response.status}). The backend may be unavailable.`,
          };
        }
        
        return {
          success: false,
          error: `Unexpected response format from server. Status: ${response.status}`,
        };
      }

      const responseData = await response.json();

      if (!response.ok) {
        // Log full response for debugging 500 errors
        console.error('Registration failed with status:', response.status);
        console.error('Full response data:', JSON.stringify(responseData, null, 2));
        
        // Handle 500 Internal Server Error - likely S3 or backend config issue
        if (response.status === 500) {
          const serverMessage = responseData.message || responseData.error || '';
          const errorDetails = responseData.exception || responseData.trace?.[0]?.function || '';
          console.error('Server 500 Error:', serverMessage, errorDetails);
          
          // Check for common S3-related errors
          if (serverMessage.toLowerCase().includes('s3') || 
              serverMessage.toLowerCase().includes('aws') ||
              serverMessage.toLowerCase().includes('storage') ||
              serverMessage.toLowerCase().includes('disk')) {
            return {
              success: false,
              error: `S3 Storage Error: ${serverMessage}. Please check your AWS S3 configuration on the backend.`,
            };
          }
          
          return {
            success: false,
            error: `Server Error (500): ${serverMessage || 'Internal server error. Check backend logs for details.'}`,
          };
        }
        
        // Log validation errors for debugging
        if (responseData.errors) {
          console.error('Validation errors:', responseData.errors);
          const errorMessages = Object.entries(responseData.errors)
            .map(([field, messages]) => `${field}: ${Array.isArray(messages) ? messages.join(', ') : messages}`)
            .join('; ');
          return {
            success: false,
            error: errorMessages || responseData.error || responseData.message || 'Registration failed',
          };
        }
        return {
          success: false,
          error: responseData.error || responseData.message || 'Registration failed',
        };
      }

      return {
        success: true,
        data: responseData.registration || responseData,
      };
    } catch (error) {
      const firstAttemptMessage = classifyFetchError(error, '/vendors/register');
      console.warn('[Vendor Registration] First attempt failed, retrying once...');
      // Auto-retry once for network/cold-start errors
      try {
        await new Promise(r => setTimeout(r, 1500));
        const retryResponse = await fetch(`${API_BASE_URL}/vendors/register`, {
          method: 'POST',
          headers,
          body: formData,
        });
        const retryContentType = retryResponse.headers.get('content-type') || '';
        const retryData = retryContentType.includes('application/json')
          ? await retryResponse.json()
          : { message: `Server returned non-JSON response (status ${retryResponse.status}).` };
        if (retryResponse.ok) {
          return { success: true, data: retryData.registration || retryData };
        }
        return {
          success: false,
          error: retryData.error || retryData.message || `Registration failed after retry (status ${retryResponse.status}).`,
          status: retryResponse.status,
          raw: retryData,
        };
      } catch (retryError) {
        return {
          success: false,
          error: classifyFetchError(retryError, '/vendors/register') || firstAttemptMessage,
        };
      }
    }
  },

  getRegistrations: async (): Promise<ApiResponse<VendorRegistration[]>> => {
    // Pending queue: request status filter + high page size (API defaults to 25).
    const response = await apiRequest<any[]>('/vendors/registrations?status=Pending&per_page=100');
    if (response.success && response.data) {
      // Map snake_case backend fields to camelCase frontend interface
      response.data = response.data.map((reg: any) => ({
        id: reg.id,
        companyName: reg.companyName || reg.company_name || '',
        category: reg.category || '',
        email: reg.email || '',
        phone: reg.phone || '',
        address: reg.address || '',
        taxId: reg.taxId || reg.tax_id || '',
        contactPerson: reg.contactPerson || reg.contact_person || '',
        status: reg.status || 'Pending',
        submittedDate: reg.submittedDate || reg.submitted_date || reg.createdAt || reg.created_at || '',
        createdAt: reg.createdAt || reg.created_at || '',
        documents: reg.documents || [],
      })) as VendorRegistration[];
    }
    return response as ApiResponse<VendorRegistration[]>;
  },

  getRegistration: async (id: string): Promise<ApiResponse<VendorRegistration>> => {
    const response = await apiRequest<any>(`/vendors/registrations/${id}`);
    if (response.success && response.data) {
      const reg = response.data;
      // Normalize snake_case to camelCase
      response.data = {
        ...reg,
        companyName: reg.companyName || reg.company_name || '',
        category: reg.category || '',
        email: reg.email || '',
        phone: reg.phone || '',
        address: reg.address || '',
        taxId: reg.taxId || reg.tax_id || '',
        contactPerson: reg.contactPerson || reg.contact_person || '',
        contactPersonTitle: reg.contactPersonTitle || reg.contact_person_title || '',
        status: reg.status || 'Pending',
        submittedDate: reg.submittedDate || reg.submitted_date || reg.createdAt || reg.created_at || '',
        createdAt: reg.createdAt || reg.created_at || '',
        documents: (reg.documents || []).map((doc: any) => ({
          ...doc,
          id: doc.id || doc.document_id,
          type: doc.type || doc.document_type || 'OTHER',
          fileName: doc.fileName || doc.file_name || doc.original_name || doc.name || 'document',
          name: doc.name || doc.original_name || doc.fileName || doc.file_name || 'document',
          fileSize: doc.fileSize || doc.file_size || doc.size || 0,
          fileUrl: doc.fileUrl || doc.file_url || doc.url || '',
          expiryDate: doc.expiryDate || doc.expiry_date || null,
        })),
      } as VendorRegistration;
    }
    return response as ApiResponse<VendorRegistration>;
  },

  approveRegistration: async (id: string): Promise<ApiResponse<{ vendor: Vendor; temporaryPassword: string }>> => {
    return apiRequest<{ vendor: Vendor; temporaryPassword: string }>(`/vendors/registrations/${id}/approve`, {
      method: 'POST',
    });
  },

  rejectRegistration: async (id: string, rejectionReason: string): Promise<ApiResponse<VendorRegistration>> => {
    return apiRequest<VendorRegistration>(`/vendors/registrations/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ rejectionReason }),
    });
  },

  // Update vendor credentials (for Procurement Manager/Supply Chain Director)
  updateCredentials: async (vendorId: string, data: { email?: string; resetPassword?: boolean }): Promise<ApiResponse<{ temporaryPassword?: string }>> => {
    return apiRequest<{ temporaryPassword?: string }>(`/vendors/${vendorId}/credentials`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Admin update for the full vendor profile (Procurement Manager / SCD).
  // Sends snake_case (canonical) plus camelCase aliases for backend tolerance.
  updateAdmin: async (
    id: string | number,
    data: {
      companyName?: string;
      contactPerson?: string;
      contactPersonTitle?: string;
      email?: string;
      phone?: string;
      alternatePhone?: string;
      address?: string;
      city?: string;
      state?: string;
      country?: string;
      postalCode?: string;
      taxId?: string;
      categories?: string[];
      categoryOther?: string;
      status?: string;
      annualRevenue?: string;
      numberOfEmployees?: string;
      yearEstablished?: number;
      website?: string;
      bankName?: string;
      accountName?: string;
      accountNumber?: string;
    }
  ): Promise<ApiResponse<Vendor>> => {
    const map: Array<[string, string, unknown]> = [
      ['name', 'name', data.companyName],
      ['company_name', 'companyName', data.companyName],
      ['contact_person', 'contactPerson', data.contactPerson],
      ['contact_person_title', 'contactPersonTitle', data.contactPersonTitle],
      ['email', 'email', data.email],
      ['phone', 'phone', data.phone],
      ['alternate_phone', 'alternatePhone', data.alternatePhone],
      ['address', 'address', data.address],
      ['city', 'city', data.city],
      ['state', 'state', data.state],
      ['country', 'country', data.country],
      ['postal_code', 'postalCode', data.postalCode],
      ['tax_id', 'taxId', data.taxId],
      ['category_other', 'categoryOther', data.categoryOther],
      ['status', 'status', data.status],
      ['annual_revenue', 'annualRevenue', data.annualRevenue],
      ['number_of_employees', 'numberOfEmployees', data.numberOfEmployees],
      ['year_established', 'yearEstablished', data.yearEstablished],
      ['website', 'website', data.website],
      ['bank_name', 'bankName', data.bankName],
      ['account_name', 'accountName', data.accountName],
      ['account_number', 'accountNumber', data.accountNumber],
    ];
    const body: Record<string, unknown> = {};
    for (const [snake, camel, value] of map) {
      if (value === undefined) continue;
      body[snake] = value;
      if (camel !== snake) body[camel] = value;
    }
    // Categories: the backend persists a single comma-separated `category` string.
    // Always send it (plus the array form) whenever categories were provided.
    if (Array.isArray(data.categories)) {
      const joined = data.categories.join(', ');
      body.category = joined;
      body.categories = data.categories;
    }
    return apiRequest<Vendor>(`/vendors/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },

  // Get vendor profile (for logged-in vendor)
  getProfile: async (): Promise<ApiResponse<Vendor>> => {
    return apiRequest<Vendor>('/vendors/profile');
  },

  // Update vendor profile
  updateProfile: async (data: Partial<Vendor>): Promise<ApiResponse<Vendor>> => {
    return apiRequest<Vendor>('/vendors/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Update vendor rating (manual moderation)
  updateRating: async (vendorId: string, data: { rating: number; comment: string }): Promise<ApiResponse<{ rating: number; comments: Array<{ id: string; comment: string; rating: number; createdAt: string; createdBy: string }> }>> => {
    return apiRequest<{ rating: number; comments: Array<{ id: string; comment: string; rating: number; createdAt: string; createdBy: string }> }>(`/vendors/${vendorId}/rating`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Get vendor comments/reviews
  getComments: async (vendorId: string): Promise<ApiResponse<Array<{ id: string; comment: string; rating: number; createdAt: string; createdBy: string }>>> => {
    return apiRequest<Array<{ id: string; comment: string; rating: number; createdAt: string; createdBy: string }>>(`/vendors/${vendorId}/comments`);
  },

  // Invite a potential vendor to register via email
  inviteVendor: async (data: {
    companyName: string;
    email: string;
    category: string;
    categoryOther?: string;
    category_other?: string;
  }): Promise<ApiResponse<{ success: boolean }>> => {
    const body: Record<string, string> = {
      companyName: data.companyName,
      email: data.email,
      category: data.category,
    };
    const other = (data.categoryOther ?? data.category_other)?.trim();
    if (other) {
      body.category_other = other;
      body.categoryOther = other;
    }
    return apiRequest<{ success: boolean }>('/vendors/invite', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  // Download vendor registration document
  downloadDocument: async (registrationId: string, documentId: string): Promise<{ success: boolean; error?: string }> => {
    const { token, expired } = getAuthToken();
    
    if (expired || !token) {
      return {
        success: false,
        error: 'Authentication token has expired. Please log in again.',
      };
    }

    try {
      const response = await fetch(
        `${API_BASE_URL}/vendors/registrations/${registrationId}/documents/${documentId}/download`,
        {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        }
      );

      // Handle 401 Unauthorized
      if (response.status === 401) {
        localStorage.removeItem('authToken');
        localStorage.removeItem('userData');
        localStorage.removeItem('tokenExpiry');
        localStorage.removeItem('isAuthenticated');
        sessionStorage.removeItem('authToken');
        sessionStorage.removeItem('userData');
        sessionStorage.removeItem('tokenExpiry');
        sessionStorage.removeItem('isAuthenticated');
        
        if (typeof window !== 'undefined' && !window.location.pathname.includes('/auth')) {
          window.location.href = '/auth';
        }
        
        return {
          success: false,
          error: 'Authentication failed. Please log in again.',
        };
      }

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = `Failed to download document (Status: ${response.status})`;
        
        try {
          const errorData = JSON.parse(errorText);
          errorMessage = errorData.message || errorData.error || errorMessage;
        } catch {
          // Use default error message if JSON parsing fails
        }
        
        console.warn('Document download error:', { status: response.status, errorMessage });
        return {
          success: false,
          error: errorMessage,
        };
      }

      // Get the filename from Content-Disposition header or use default
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `document-${documentId}`;
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
        if (filenameMatch && filenameMatch[1]) {
          filename = filenameMatch[1].replace(/['"]/g, '');
        }
      }

      // Get the blob and create download link
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      return { success: true };
    } catch (error) {
      console.error('Document download error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Network error - unable to download document',
      };
    }
  },
};

// Vendor Authentication API (separate from internal user auth)
export const vendorAuthApi = {
  login: async (email: string, password: string): Promise<ApiResponse<{ vendor: Vendor; token: string; requiresPasswordChange: boolean }>> => {
    return apiRequest<{ vendor: Vendor; token: string; requiresPasswordChange: boolean }>('/vendors/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  changePassword: async (
    currentPassword: string,
    newPassword: string,
    newPasswordConfirmation?: string
  ): Promise<ApiResponse<void>> => {
    return apiRequest<void>('/vendors/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({
        currentPassword,
        newPassword,
        ...(newPasswordConfirmation != null && newPasswordConfirmation !== ''
          ? { newPassword_confirmation: newPasswordConfirmation }
          : {}),
      }),
    });
  },

  logout: async (): Promise<ApiResponse<void>> => {
    return apiRequest<void>('/vendors/auth/logout', {
      method: 'POST',
    });
  },

  revokeTokenInBackground: (token: string): void => {
    postLogoutInBackground('/vendors/auth/logout', token);
  },

  getProfile: async (): Promise<ApiResponse<Vendor>> => {
    return apiRequest<Vendor>('/vendors/auth/me');
  },

  updateProfile: async (data: {
    contact_person?: string;
    phone?: string;
    address?: string;
    // Profile-completion fields — used by vendors onboarded via manual PO to
    // finish their profile after first logging into the portal. Backend must
    // accept and persist these on PUT /vendors/auth/profile.
    category?: string;
    category_other?: string;
    website?: string;
    tax_id?: string;
    year_established?: number | string;
    number_of_employees?: string;
    annual_revenue?: string;
    bank_name?: string;
    account_name?: string;
    account_number?: string;
  }): Promise<ApiResponse<Vendor>> => {
    return apiRequest<Vendor>('/vendors/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  requestPasswordReset: async (): Promise<ApiResponse<{ success: boolean; message: string }>> => {
    return apiRequest<{ success: boolean; message: string }>('/vendors/auth/request-password-reset', {
      method: 'POST',
    });
  },
};

// Dashboard API
export interface ProcurementPeriodStats {
  [key: string]: number | string | null | undefined;
}

export interface ProcurementPipelineStage {
  name: string;
  avg_days: number | null;
  volume: number;
  is_slow?: boolean;
}

export interface GroupedActivityBucket {
  group: string;
  label?: string;
  count?: number;
  activities: Array<Record<string, unknown>>;
}

export const dashboardApi = {
  /** Period KPI snapshot with current vs previous comparisons. */
  getProcurementStats: async (
    periodDays = 30,
  ): Promise<ApiResponse<{ period_days: number; stats: ProcurementPeriodStats }>> => {
    const res = await apiRequestFull(`/dashboard/procurement?period_days=${periodDays}`);
    const body = (res.body ?? {}) as Record<string, any>;
    if (!res.success) {
      return { success: false, error: body?.message ?? 'Failed to load procurement stats' } as any;
    }
    const stats = (body.stats ?? body.data?.stats ?? body.data ?? {}) as ProcurementPeriodStats;
    return {
      success: true,
      data: { period_days: Number(body.period_days ?? periodDays), stats },
    };
  },

  /** Average days and volume per workflow stage. */
  getProcurementPipelineStats: async (
    periodDays = 30,
  ): Promise<ApiResponse<ProcurementPipelineStage[]>> => {
    const res = await apiRequestFull(`/procurement/pipeline-stats?period_days=${periodDays}`);
    const body = (res.body ?? {}) as Record<string, any>;
    if (!res.success) {
      return { success: false, error: body?.message ?? 'Failed to load pipeline stats' } as any;
    }
    const stages = body.data?.stages ?? body.stages ?? body.data ?? [];
    return { success: true, data: Array.isArray(stages) ? stages : [] };
  },

  getProcurementManagerDashboard: async (
    periodDays?: number,
  ): Promise<
    ApiResponse<import('@/utils/normalizeProcurementDashboard').ProcurementManagerDashboardPayload>
  > => {
    const query = periodDays ? `?period_days=${periodDays}` : '';
    const res = await apiRequest<Record<string, unknown>>(`/dashboard/procurement-manager${query}`);

    if (res.success && res.data) {
      const { normalizeProcurementManagerDashboard } = await import(
        '@/utils/normalizeProcurementDashboard'
      );
      return { ...res, data: normalizeProcurementManagerDashboard(res.data) };
    }
    return res as unknown as ApiResponse<
      import('@/utils/normalizeProcurementDashboard').ProcurementManagerDashboardPayload
    >;
  },

  getSupplyChainDirectorDashboard: async (): Promise<ApiResponse<any>> => {
    return apiRequest<any>('/dashboard/supply-chain-director');
  },

  getExecutiveDashboard: async (): Promise<ApiResponse<any>> => {
    return apiRequest<any>('/dashboard/executive');
  },

  getVendorDashboard: async (): Promise<ApiResponse<any>> => {
    return apiRequest<any>('/dashboard/vendor');
  },

  getFinanceDashboard: async (): Promise<
    ApiResponse<import('@/types/finance-dashboard').FinanceDashboardData>
  > => {
    const res = await apiRequest<Record<string, unknown>>('/dashboard/finance');
    if (res.success && res.data) {
      const { normalizeFinanceDashboard } = await import('@/utils/enrichFinanceRouting');
      return { ...res, data: normalizeFinanceDashboard(res.data) };
    }
    if (res.success) {
      const { normalizeFinanceDashboard } = await import('@/utils/enrichFinanceRouting');
      return { ...res, data: normalizeFinanceDashboard(null) };
    }
    return res as unknown as ApiResponse<import('@/types/finance-dashboard').FinanceDashboardData>;
  },

  getRecentActivities: async (limit: number = 20): Promise<ApiResponse<Array<{
    id: string;
    type: string;
    title: string;
    description: string;
    timestamp: string;
    user?: string;
    entityId?: string;
    entityType?: string;
    status?: string;
  }>>> => {
    // The endpoint automatically determines activities based on authenticated user's role
    // No role parameter needed - backend handles filtering automatically
    return apiRequest(`/dashboard/recent-activities?limit=${limit}`);
  },

  /** Grouped / filtered activity feed (backend groups by day, type, vendor, project). */
  getGroupedActivities: async (params: {
    group_by?: 'day' | 'type' | 'vendor' | 'project';
    event_types?: string[];
    vendor_id?: string | number;
    project?: string;
    from?: string;
    to?: string;
    limit?: number;
  } = {}): Promise<ApiResponse<{ grouped: GroupedActivityBucket[]; total: number; filtered: number }>> => {
    const q = new URLSearchParams();
    if (params.group_by) q.append('group_by', params.group_by);
    if (params.event_types?.length) q.append('event_types', params.event_types.join(','));
    if (params.vendor_id != null) q.append('vendor_id', String(params.vendor_id));
    if (params.project) q.append('project', params.project);
    if (params.from) q.append('from', params.from);
    if (params.to) q.append('to', params.to);
    q.append('limit', String(params.limit ?? 50));
    const res = await apiRequestFull(`/dashboard/recent-activities?${q.toString()}`);
    const body = (res.body ?? {}) as Record<string, any>;
    if (!res.success) {
      return { success: false, error: body?.message ?? 'Failed to load activities' } as any;
    }
    const grouped = body.data?.grouped ?? body.grouped ?? [];
    return {
      success: true,
      data: {
        grouped: Array.isArray(grouped) ? grouped : [],
        total: Number(body.data?.total ?? body.total ?? 0) || 0,
        filtered: Number(body.data?.filtered ?? body.filtered ?? 0) || 0,
      },
    };
  },

};

// Notification API
export const notificationApi = {
  getAll: async (params?: { unread_only?: boolean; limit?: number }): Promise<ApiResponse<{
    notifications: Array<{
      id: string;
      title: string;
      message: string;
      type: 'info' | 'success' | 'warning' | 'error';
      entity_type?: string;
      entity_id?: string;
      action_url?: string;
      read: boolean;
      read_at?: string;
      created_at: string;
    }>;
    unread_count: number;
  }>> => {
    const queryParams = new URLSearchParams();
    if (params?.unread_only) queryParams.append('unread_only', 'true');
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    const query = queryParams.toString();
    // Use apiRequestFull so we can read the raw envelope. The backend returns
    // { success, data: [...], notifications: [...], unread_count, pagination }.
    // apiRequest would unwrap `data` and drop unread_count/notifications siblings.
    const response = await apiRequestFull(`/notifications${query ? `?${query}` : ''}`);
    if (response.success && response.body && typeof response.body === 'object') {
      const body = response.body as Record<string, any>;
      const list = Array.isArray(body.notifications)
        ? body.notifications
        : Array.isArray(body.data)
          ? body.data
          : Array.isArray(body.data?.notifications)
            ? body.data.notifications
            : [];
      const unread = Number(body.unread_count ?? body.data?.unread_count ?? 0) || 0;
      return {
        success: true,
        data: {
          notifications: list,
          unread_count: unread,
        },
      };
    }
    return { success: false, error: response.error || 'Failed to load notifications' };
  },

  markAsRead: async (id: string): Promise<ApiResponse<void>> => {
    return apiRequest<void>(`/notifications/${id}/read`, {
      method: 'POST',
    });
  },

  markAllAsRead: async (): Promise<ApiResponse<void>> => {
    return apiRequest<void>('/notifications/read-all', {
      method: 'PUT',
    });
  },

  delete: async (id: string): Promise<ApiResponse<void>> => {
    return apiRequest<void>(`/notifications/${id}`, {
      method: 'DELETE',
    });
  },

  deleteAll: async (): Promise<ApiResponse<void>> => {
    return apiRequest<void>('/notifications', {
      method: 'DELETE',
    });
  },
};

// ============= GLOBAL SEARCH API =============
export interface GlobalSearchResult {
  id: string;
  formatted_id?: string;
  formattedId?: string;
  legacy_id?: string;
  title: string;
  type: 'mrf' | 'srf' | 'rfq' | 'po' | 'vendor' | 'item' | 'shipment' | string;
}

export const searchApi = {
  global: async (q: string): Promise<ApiResponse<GlobalSearchResult[]>> => {
    return apiRequest<GlobalSearchResult[]>(`/search?q=${encodeURIComponent(q)}`);
  },
};

// ============================================================
// PO Terms & Conditions templates
// ============================================================
export interface POTermsTemplate {
  type: string;
  /** Some backends return the body as `content`. */
  content?: string;
  standard_terms?: string;
  standardTerms?: string;
  updated_at?: string;
}

function pickStandardTermsBody(data?: POTermsTemplate): string {
  if (!data) return '';
  const raw = data.content ?? data.standard_terms ?? data.standardTerms ?? '';
  return typeof raw === 'string' ? raw.trim() : '';
}

export const poTermsApi = {
  /**
   * Fetch the standard T&C template for a given document type.
   * Backend route: GET /api/po-terms-templates/{type}
   *
   * For `rfq`, if the backend returns 404 or an empty template, the client
   * supplies `RFQ_STANDARD_TERMS` so procurement can proceed until the API is seeded.
   */
  getTemplate: async (
    type: 'rfq' | 'po' | string
  ): Promise<ApiResponse<POTermsTemplate>> => {
    const res = await apiRequest<POTermsTemplate>(
      `/po-terms-templates/${encodeURIComponent(type)}`
    );

    if (type !== 'rfq') {
      return res;
    }

    const mergedBody = pickStandardTermsBody(res.data);
    if (mergedBody) {
      return {
        ...res,
        success: true,
        data: {
          type: 'rfq',
          ...res.data,
          standard_terms: mergedBody,
        },
      };
    }

    if (res.success) {
      return {
        success: true,
        data: {
          type: 'rfq',
          standard_terms: RFQ_STANDARD_TERMS,
        },
      };
    }

    if (res.status === 404) {
      return {
        success: true,
        data: {
          type: 'rfq',
          standard_terms: RFQ_STANDARD_TERMS,
        },
      };
    }

    return res;
  },
};

// ============================================================
// Digital signature upload (multipart with base64 fallback)
// ============================================================
const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export const signatureApi = {
  /**
   * Upload a user's digital signature image.
   * Tries multipart first; falls back to base64 JSON if the backend
   * rejects the content type (415 / 400). Returns the signature URL.
   */
  upload: async (
    userId: string,
    file: File
  ): Promise<ApiResponse<{ signature_url?: string; signatureUrl?: string }>> => {
    const { token, expired } = getAuthToken();
    if (expired || !token) {
      return { success: false, error: 'Authentication token has expired. Please log in again.' };
    }

    // Attempt 1: multipart
    try {
      const fd = new FormData();
      fd.append('signature', file);
      const res = await fetch(`${API_BASE_URL}/users/${encodeURIComponent(userId)}/signature`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      if (res.status !== 415 && res.status !== 400) {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { success: false, error: data.message || data.error || `Upload failed (${res.status})` };
        }
        if (typeof window !== 'undefined' && import.meta.env?.DEV) {
          // eslint-disable-next-line no-console
          console.info('[signatureApi] multipart upload succeeded');
        }
        return { success: true, data: data.data || data };
      }
      // fall through to base64
    } catch {
      // network error — try base64 anyway
    }

    // Attempt 2: base64 JSON fallback
    try {
      const base64 = await fileToBase64(file);
      const res = await fetch(`${API_BASE_URL}/users/${encodeURIComponent(userId)}/signature`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ signature: base64 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, error: data.message || data.error || `Upload failed (${res.status})` };
      }
      if (typeof window !== 'undefined' && import.meta.env?.DEV) {
        // eslint-disable-next-line no-console
        console.info('[signatureApi] base64 fallback upload succeeded');
      }
      return { success: true, data: data.data || data };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : 'Network error' };
    }
  },

  /** Remove the user's saved digital signature. Backend: DELETE /api/users/{id}/signature */
  remove: async (userId: string): Promise<ApiResponse<void>> => {
    const { token, expired } = getAuthToken();
    if (expired || !token) {
      return { success: false, error: 'Authentication token has expired. Please log in again.' };
    }
    try {
      const res = await fetch(`${API_BASE_URL}/users/${encodeURIComponent(userId)}/signature`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          error: data.message || data.error || `Remove failed (${res.status})`,
        };
      }
      return { success: true, data: undefined };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : 'Network error' };
    }
  },

  /**
   * Download the user's saved signature image via the stable API route.
   * Prefer this over presigned signature_url values that expire.
   * Backend: GET /api/users/{id}/signature-file (alias: /signature)
   */
  downloadImage: async (userId: string): Promise<string | null> => {
    const { token, expired } = getAuthToken();
    if (expired || !token) return null;
    const headers = { Authorization: `Bearer ${token}` };
    const paths = [
      `/users/${encodeURIComponent(userId)}/signature-file`,
      `/users/${encodeURIComponent(userId)}/signature`,
    ];
    for (const path of paths) {
      try {
        const res = await fetch(`${API_BASE_URL}${path}`, {
          method: 'GET',
          headers,
        });
        if (!res.ok) continue;
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('application/json')) continue;
        const blob = await res.blob();
        if (!blob.size) continue;
        const dataUrl = await new Promise<string | null>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            const out = String(reader.result || '');
            resolve(out.startsWith('data:image/') ? out : null);
          };
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        });
        if (dataUrl) return dataUrl;
      } catch {
        /* try next path */
      }
    }
    return null;
  },
};

// ============================================================
// PO sign / resubmit / initiate-SRF / designated creator endpoints
// ============================================================
export const poApi = {
  /** SCD signs the PO. Backend: POST /api/purchase-orders/{id}/sign */
  sign: async (poId: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/purchase-orders/${encodeURIComponent(poId)}/sign`, {
      method: 'POST',
    });
  },

  /** SCD forwards the signed PO to the vendor. POST /api/purchase-orders/{id}/forward-to-vendor */
  forwardToVendor: async (poId: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/purchase-orders/${encodeURIComponent(poId)}/forward-to-vendor`, {
      method: 'POST',
    });
  },

  /** Procurement Manager resubmits a returned PO for SCD approval. */
  resubmit: async (poId: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/purchase-orders/${encodeURIComponent(poId)}/resubmit`, {
      method: 'POST',
    });
  },

  /** Unlock a signed PO for revision. POST /api/pos/{id}/unlock-for-edit */
  unlockForEdit: async (
    poId: string,
    reason: string,
  ): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/pos/${encodeURIComponent(poId)}/unlock-for-edit`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  /** Update draft or pending_revision PO fields. PUT /api/pos/{id} */
  update: async (
    poId: string,
    payload: Record<string, unknown>,
  ): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/pos/${encodeURIComponent(poId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  /**
   * Edit MRF/PO title with draft vs controlled-revision protection.
   * PATCH /api/pos/{id}/title
   */
  updateTitle: async (
    poId: string,
    title: string,
  ): Promise<ApiResponse<MRF> & {
    previous_title?: string;
    new_title?: string;
    revision_required?: boolean;
    revision_number?: number;
  }> => {
    const full = await apiRequestFull(`/pos/${encodeURIComponent(poId)}/title`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    });
    if (!full.success) {
      const body = (full.body ?? {}) as Record<string, unknown>;
      return {
        success: false,
        error: full.error || (typeof body.error === 'string' ? body.error : 'Could not update title'),
        status: full.status,
        raw: full.body,
      };
    }
    const body = (full.body ?? {}) as Record<string, unknown>;
    return {
      success: true,
      data: (body.data as MRF | undefined) ?? (body as unknown as MRF),
      previous_title: typeof body.previous_title === 'string' ? body.previous_title : undefined,
      new_title: typeof body.new_title === 'string' ? body.new_title : undefined,
      revision_required: body.revision_required === true,
      revision_number: typeof body.revision_number === 'number' ? body.revision_number : undefined,
      message: typeof body.message === 'string' ? body.message : undefined,
    };
  },

  /** Regenerate the unsigned PDF and notify SCD. POST /api/pos/{id}/submit-for-resign */
  submitForResign: async (poId: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/pos/${encodeURIComponent(poId)}/submit-for-resign`, {
      method: 'POST',
    });
  },

  /** Normal closure when ClosureReadiness.canClose is true. */
  close: async (poId: string): Promise<ApiResponse<MRF>> => {
    return apiRequest<MRF>(`/pos/${encodeURIComponent(poId)}/close`, {
      method: 'POST',
    });
  },

  /**
   * Exception path when Finance AP did not update status.
   * Roles: admin, procurement_manager. Reason required.
   * Optional waybill file via multipart (field: waybill).
   */
  forceClose: async (
    poId: string,
    reason: string,
    waybill?: File | null,
  ): Promise<ApiResponse<{
    mrfId?: string;
    poNumber?: string;
    workflowState?: string;
    status?: string;
    forceCloseReason?: string;
    waybillDocumentId?: number;
    waybillError?: string | null;
    invalidate?: string[];
  }>> => {
    if (waybill) {
      const form = new FormData();
      form.append('reason', reason);
      form.append('waybill', waybill);
      return apiRequest(`/pos/${encodeURIComponent(poId)}/force-close`, {
        method: 'POST',
        body: form,
      });
    }
    return apiRequest(`/pos/${encodeURIComponent(poId)}/force-close`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
};

export const fleetApi = {
  /** Logistics officer initiates an SRF for a vehicle. */
  initiateSRF: async (vehicleId: string): Promise<ApiResponse<{ srf_id?: string; srfId?: string }>> => {
    return apiRequest(`/fleet/vehicles/${encodeURIComponent(vehicleId)}/initiate-srf`, {
      method: 'POST',
    });
  },
};

export const departmentApi = {
  /**
   * Set the designated requisition creator for a department.
   * Backend: PUT /api/departments/{id}/requisition-creator { user_id }
   */
  setRequisitionCreator: async (
    departmentId: string,
    userId: string
  ): Promise<ApiResponse<{ designated_creator?: { id: string; name: string } }>> => {
    return apiRequest(`/departments/${encodeURIComponent(departmentId)}/requisition-creator`, {
      method: 'PUT',
      body: JSON.stringify({ user_id: userId }),
    });
  },
};

// ==========================================
// PROCUREMENT REPORTING API
// ==========================================

export const procurementReportsApi = {
  // Get procurement report with date range
  getReport: async (from?: string, to?: string): Promise<ApiResponse<import('@/types').ProcurementReportData>> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    return apiRequest(`/reports/procurement?${params.toString()}`);
  },

  // Export procurement report as CSV
  exportCSV: async (from?: string, to?: string): Promise<ApiResponse<Blob>> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const { token, expired } = getAuthToken();
    
    if (expired || !token) {
      return {
        success: false,
        error: 'Authentication token has expired. Please log in again.',
      };
    }

    try {
      const response = await fetch(`${API_BASE_URL}/reports/procurement/export?${params.toString()}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        return {
          success: false,
          error: `Failed to export CSV (status: ${response.status})`,
        };
      }

      const blob = await response.blob();
      return {
        success: true,
        data: blob,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to export CSV',
      };
    }
  },
};

// ==========================================
// DASHBOARD KPI API
// ==========================================

export const dashboardKpiApi = {
  // Get dashboard KPIs
  getKpis: async (): Promise<ApiResponse<{ kpis: import('@/types').DashboardKPIs }>> => {
    return apiRequest(`/dashboard/kpis`);
  },
};

// ==========================================
// ANALYTICS BASELINE + KPI API
// ==========================================

export interface ScmKpiSlaConstants {
  approval_sla_days: number;
  delivery_sla_days: number;
  stall_days: number;
  high_value_ngn: number;
  exec_approval_days: number;
}

export interface ScmKpiPeriod {
  from: string;
  to: string;
}

export interface ScmKpiBaseline {
  established: boolean;
  effective_at: string | null;
  timezone: string | null;
  version_ref: string | null;
  established_by: string | null;
  established_at: string | null;
}

export interface ScmDeliveryPerformance {
  on_time_pct: number | null;
  on_time: number;
  late: number;
  in_progress: number;
  overdue: number;
  insufficient_data: boolean;
}

export interface ScmOpenWorkload {
  count: number;
  legacy_count: number;
  status: "healthy" | "attention" | "critical";
}

export interface ScmKpiPayload {
  baseline: ScmKpiBaseline;
  period: ScmKpiPeriod;
  sla_constants: ScmKpiSlaConstants;
  requests_raised: { count: number; insufficient_data: boolean };
  mrfs_awaiting_approval_org: { count: number; insufficient_data: boolean };
  approval_performance: { avg_days: number | null; status: string; insufficient_data: boolean };
  delivery_performance: ScmDeliveryPerformance;
  open_workload: ScmOpenWorkload;
}

export interface LegacyMrf {
  id: number;
  mrf_id: string;
  formatted_id: string | null;
  title: string;
  workflow_state: string;
  analytics_class: string | null;
  reconciliation_status: string | null;
  created_at: string;
  original_business_date: string | null;
  handled_offline: boolean | null;
  reconciled_at: string | null;
  reconciliation_notes: string | null;
}

export const analyticsApi = {
  getBaseline: async (): Promise<ApiResponse<{ baseline: ScmKpiBaseline }>> => {
    return apiRequest("/analytics/baseline");
  },

  getKpis: async (params?: { from?: string; to?: string }): Promise<ApiResponse<{ data: ScmKpiPayload }>> => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set("from", params.from);
    if (params?.to) qs.set("to", params.to);
    const q = qs.toString();
    return apiRequest(`/analytics/kpis${q ? `?${q}` : ""}`);
  },

  getLegacyList: async (params?: { page?: number; per_page?: number }): Promise<ApiResponse<{ data: LegacyMrf[]; pagination: unknown }>> => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.per_page) qs.set("per_page", String(params.per_page));
    const q = qs.toString();
    return apiRequest(`/analytics/legacy${q ? `?${q}` : ""}`);
  },

  classifyMrf: async (mrfId: string, payload: {
    analytics_class: "new_period" | "verified_historical" | "unreconciled_legacy";
    original_business_date?: string;
    handled_offline?: boolean;
    reconciliation_notes?: string;
  }): Promise<ApiResponse<{ data: { mrf_id: string; analytics_class: string; reconciled_at: string } }>> => {
    return apiRequest(`/analytics/legacy/${mrfId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
};

// ==========================================
// TRIP REQUEST API (Feature 5)
// ==========================================

export const tripRequestApi = {
  getBookingRules: async (): Promise<
    ApiResponse<import('@/types/trip-request').TripBookingRulesPayload>
  > => {
    const res = await apiRequest<Record<string, unknown>>('/trip-requests/booking-rules');
    if (res.success && res.data) {
      const raw = res.data as Record<string, unknown>;
      const rules =
        (raw.bookingRules as Record<string, unknown>) ??
        (raw.booking_rules as Record<string, unknown>) ??
        raw;
      const scopes = (rules.scopes as import('@/types/trip-request').TripBookingScopeRule[]) ?? [];
      const referenceDate = String(
        rules.referenceDate ?? rules.reference_date ?? new Date().toISOString().slice(0, 10),
      );
      return { ...res, data: { scopes, referenceDate } };
    }
    return res as unknown as ApiResponse<import('@/types/trip-request').TripBookingRulesPayload>;
  },

  list: async (params?: {
    status?: string;
    limit?: number;
    per_page?: number;
  }): Promise<ApiResponse<import('@/types/trip-request').TripRequestsListResponse>> => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    const limit = params?.limit ?? params?.per_page ?? 50;
    qs.set('limit', String(Math.min(100, Math.max(1, limit))));
    const res = await apiRequest<Record<string, unknown>>(`/trip-requests?${qs.toString()}`);
    if (res.success) {
      const data = (res.data ?? {}) as Record<string, unknown>;
      const nested = (data.data ?? {}) as Record<string, unknown>;
      const candidates = [
        Array.isArray(res.data) ? res.data : null,
        data.trips,
        data.trip_requests,
        data.tripRequests,
        data.items,
        data.results,
        data.data,
        nested.trips,
        nested.trip_requests,
      ];
      const trips = ((candidates.find((c) => Array.isArray(c)) ??
        []) as unknown) as import('@/types/trip-request').StaffTripRequest[];
      return {
        ...res,
        data: {
          trips,
          pagination: (data.pagination ?? nested.pagination) as import('@/types/trip-request').TripRequestsListResponse['pagination'],
        },
      };
    }
    return res as unknown as ApiResponse<import('@/types/trip-request').TripRequestsListResponse>;
  },

  /**
   * Every trip the signed-in employee submitted, at any workflow stage.
   * No status filter is sent. If the personal endpoint returns nothing we fall
   * back to the org-wide list and match on requester identity client-side.
   */
  listMine: async (identity?: {
    id?: string | number;
    name?: string;
    email?: string;
  }): Promise<ApiResponse<import('@/types/trip-request').TripRequestsListResponse>> => {
    // TEMP DIAGNOSTIC — remove once the My Trips issue is confirmed fixed.
    console.log('[MyTrips] identity from AuthContext:', identity);
    console.log('[MyTrips] GET /api/trip-requests?limit=100 (no status filter)');
    const res = await tripRequestApi.list({ limit: 100 });
    console.log('[MyTrips] /trip-requests response:', {
      success: res.success,
      error: res.error,
      count: res.data?.trips?.length ?? 0,
      pagination: res.data?.pagination,
      trips: res.data?.trips,
    });
    if (res.success && (res.data?.trips?.length ?? 0) > 0) return res;

    const all = await tripRequestApi.listAll({ limit: 100 });
    console.log('[MyTrips] fallback /trip-requests/all response:', {
      success: all.success,
      count: all.data?.trips?.length ?? 0,
      trips: all.data?.trips,
    });
    if (!all.success) return res;

    const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();
    const wantedId = identity?.id != null ? String(identity.id) : null;
    const wantedName = norm(identity?.name);
    const wantedEmail = norm(identity?.email);

    const mine = (all.data?.trips ?? []).filter((t) => {
      const raw = t as unknown as Record<string, unknown>;
      const ids = [raw.requester_id, raw.requesterId, raw.created_by, raw.createdBy, raw.user_id, raw.userId]
        .filter((v) => v != null)
        .map((v) => String(v));
      if (wantedId && ids.includes(wantedId)) return true;
      const names = [raw.requester_name, raw.requesterName, raw.created_by_name].map(norm);
      if (wantedName && names.includes(wantedName)) return true;
      const emails = [raw.requester_email, raw.requesterEmail, raw.created_by_email].map(norm);
      if (wantedEmail && emails.includes(wantedEmail)) return true;
      return false;
    });

    console.log('[MyTrips] matched by identity:', mine.length, mine);
    return { ...all, data: { trips: mine, pagination: all.data?.pagination } };
  },

  delete: async (
    idOrPath: string,
  ): Promise<ApiResponse<{ message?: string; deletedId?: number | string }>> => {
    const { uiPathToEndpoint } = await import('@/utils/apiUiPath');
    const endpoint = idOrPath.includes('/trip-requests')
      ? uiPathToEndpoint(idOrPath)
      : `/trip-requests/${encodeURIComponent(idOrPath)}`;
    const res = await apiRequest<{ message?: string; deletedId?: number | string }>(endpoint, {
      method: 'DELETE',
    });
    if (!res.success && res.code === 'INVALID_STATE') {
      return {
        ...res,
        error: res.error || 'This trip request can no longer be deleted.',
      };
    }
    return res;
  },

  getById: async (
    id: string,
  ): Promise<
    ApiResponse<{
      trip: import('@/types/trip-request').StaffTripRequest;
      viewer?: import('@/types/trip-request').TripViewerContext;
      readOnly?: boolean;
      canManage?: boolean;
      canComment?: boolean;
    }>
  > => {
    const res = await apiRequest<Record<string, unknown>>(
      `/trip-requests/${encodeURIComponent(id)}?include_progress=true`,
    );
    if (res.success && res.data) {
      const raw = res.data as Record<string, unknown>;
      const trip =
        (raw.trip as import('@/types/trip-request').StaffTripRequest) ??
        (raw as unknown as import('@/types/trip-request').StaffTripRequest);
      const viewer = raw.viewer as import('@/types/trip-request').TripViewerContext | undefined;
      const availableActions = (
        (raw.availableActions as string[] | undefined) ??
        (raw.available_actions as string[] | undefined) ??
        trip.availableActions ??
        (trip as { available_actions?: string[] }).available_actions
      ) as string[] | undefined;
      const auditTrail = (
        (raw.auditTrail as import('@/types/trip-request').TripAuditTrailEntry[] | undefined) ??
        (raw.audit_trail as import('@/types/trip-request').TripAuditTrailEntry[] | undefined) ??
        trip.auditTrail ??
        trip.audit_trail
      );
      const bookingRules = (
        (raw.bookingRules as import('@/types/trip-request').TripBookingRulesPayload | undefined) ??
        (raw.booking_rules as import('@/types/trip-request').TripBookingRulesPayload | undefined) ??
        undefined
      );
      const comments = (
        (raw.comments as import('@/types/trip-request').TripComment[] | undefined) ??
        trip.comments
      );
      return {
        ...res,
        data: {
          trip: {
            ...trip,
            availableActions,
            auditTrail,
            comments,
            bookingRules,
            viewer: viewer ?? trip.viewer,
            readOnly: Boolean(raw.readOnly ?? viewer?.readOnly ?? trip.readOnly),
            canManage: Boolean(raw.canManage ?? viewer?.canManage ?? trip.canManage),
            canComment:
              raw.canComment !== undefined
                ? Boolean(raw.canComment)
                : trip.canComment,
          },
          viewer,
          readOnly: Boolean(raw.readOnly ?? viewer?.readOnly),
          canManage: Boolean(raw.canManage ?? viewer?.canManage),
          canComment: raw.canComment !== undefined ? Boolean(raw.canComment) : undefined,
        },
      };
    }
    return res as unknown as ApiResponse<{
      trip: import('@/types/trip-request').StaffTripRequest;
      viewer?: import('@/types/trip-request').TripViewerContext;
      readOnly?: boolean;
      canManage?: boolean;
      canComment?: boolean;
    }>;
  },

  getProgressTracker: async (
    id: string,
  ): Promise<ApiResponse<import('@/types/trip-request').TripProgressPayload>> => {
    const res = await apiRequest<Record<string, unknown>>(
      `/trip-requests/${encodeURIComponent(id)}/progress-tracker`,
    );
    if (res.success && res.data) {
      const progress =
        (res.data.progress as import('@/types/trip-request').TripProgressPayload) ?? res.data;
      return { ...res, data: progress as import('@/types/trip-request').TripProgressPayload };
    }
    return res as unknown as ApiResponse<import('@/types/trip-request').TripProgressPayload>;
  },

  create: async (
    data: import('@/types/logistics').CreateTripRequestData,
  ): Promise<ApiResponse<{ trip: import('@/types/logistics').TripRequest }>> => {
    const res = await apiRequest<Record<string, unknown>>(`/trip-requests`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (res.success && res.data) {
      const trip =
        (res.data.trip as import('@/types/logistics').TripRequest) ??
        (res.data as unknown as import('@/types/logistics').TripRequest);
      return { ...res, data: { trip } };
    }
    if (!res.success && res.code === 'BOOKING_LEAD_TIME_VIOLATION') {
      const raw = (res.raw ?? {}) as { errors?: Record<string, unknown> };
      const errors = (raw.errors ?? {}) as Record<string, unknown>;
      const minDates = errors.minimum_trip_date ?? errors.minimumTripDate;
      const msg =
        (Array.isArray(errors.bookingScope) ? errors.bookingScope[0] : null) ??
        (Array.isArray(errors.scheduled_departure_at) ? errors.scheduled_departure_at[0] : null) ??
        res.error;
      return { ...res, error: msg || 'Trip date does not meet the minimum advance booking period.' } as unknown as ApiResponse<{ trip: import('@/types/logistics').TripRequest }>;
    }
    return res as unknown as ApiResponse<{ trip: import('@/types/logistics').TripRequest }>;
  },

  /** Requester edit within 48h — PUT /api/trip-requests/{id} */
  update: async (
    id: string,
    data: import('@/types/trip-request').UpdateStaffTripRequestData,
  ): Promise<
    ApiResponse<{
      trip: import('@/types/trip-request').StaffTripRequest;
    }>
  > => {
    const res = await apiRequest<Record<string, unknown>>(
      `/trip-requests/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(data),
      },
    );
    if (res.success && res.data) {
      const trip =
        (res.data.trip as import('@/types/trip-request').StaffTripRequest) ??
        (res.data as unknown as import('@/types/trip-request').StaffTripRequest);
      return { ...res, data: { trip } };
    }
    if (!res.success && res.code === 'REQUESTER_EDIT_WINDOW_EXPIRED') {
      return ({
        ...res,
        error: res.error || 'The 48-hour edit window has closed for this trip request.',
      } as unknown) as ApiResponse<{
        trip: import('@/types/trip-request').StaffTripRequest;
      }>;
    }
    return res as unknown as ApiResponse<{
      trip: import('@/types/trip-request').StaffTripRequest;
    }>;
  },

  // Convert trip request to logistics request
  convertToLogisticsRequest: async (
    tripId: string,
    data: import('@/types/logistics').TripConversionData
  ): Promise<ApiResponse<any>> => {
    return apiRequest(`/trips/${tripId}/convert-to-logistics-request`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Procurement approve quote
  procurementApproveQuote: async (tripId: string): Promise<ApiResponse<any>> => {
    return apiRequest(`/trips/${tripId}/procurement-approve-quote`, {
      method: 'POST',
    });
  },

  /**
   * Supply Chain Director approve / reject for a trip request.
   * Canonical endpoint: POST /api/trip-requests/{id}/scd-approve
   */
  scdApprove: async (
    tripId: string,
    payload?: {
      action?: 'approve' | 'reject';
      remarks?: string | null;
      approved_vendor_ids?: number[];
    },
  ): Promise<ApiResponse<any>> => {
    return apiRequest(`/trip-requests/${encodeURIComponent(tripId)}/scd-approve`, {
      method: 'POST',
      body: JSON.stringify({ action: 'approve', ...(payload ?? {}) }),
    });
  },

  /** Promote a draft to submitted — POST /api/trip-requests/{id}/submit */
  submit: async (id: string | number): Promise<ApiResponse<any>> => {
    return apiRequest(`/trip-requests/${encodeURIComponent(String(id))}/submit`, {
      method: 'POST',
    });
  },

  /** Vendor quotations for a trip — GET /api/trip-requests/{id}/rfqs */
  getRfqs: async (
    tripId: string | number,
  ): Promise<ApiResponse<import('@/types/trip-request').TripRfq[]>> => {
    const res = await apiRequest<Record<string, unknown>>(
      `/trip-requests/${encodeURIComponent(String(tripId))}/rfqs`,
    );
    if (res.success) {
      const raw = (res.data ?? {}) as Record<string, unknown>;
      const rfqs = (Array.isArray(res.data)
        ? res.data
        : (raw.rfqs as unknown[]) ?? (raw.data as unknown[]) ?? []) as
        import('@/types/trip-request').TripRfq[];
      return { ...res, data: rfqs };
    }
    return res as unknown as ApiResponse<import('@/types/trip-request').TripRfq[]>;
  },

  /** Pre-populated PO payload — GET /api/logistics-trips/{id}/po-payload */
  getPoPayload: async (
    tripId: string | number,
  ): Promise<ApiResponse<import('@/types/trip-request').TripPoPayload>> => {
    const res = await apiRequest<Record<string, unknown>>(
      `/logistics-trips/${encodeURIComponent(String(tripId))}/po-payload`,
    );
    if (res.success && res.data) {
      const raw = res.data as Record<string, unknown>;
      const payload = (raw.data ?? raw) as import('@/types/trip-request').TripPoPayload;
      return { ...res, data: payload };
    }
    return res as unknown as ApiResponse<import('@/types/trip-request').TripPoPayload>;
  },

  // Generate trip PO
  generatePO: async (tripId: string, data: import('@/types/logistics').TripPOData): Promise<ApiResponse<any>> => {
    return apiRequest(`/trips/${tripId}/generate-trip-po`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Upload signed trip PO
  uploadSignedPO: async (tripId: string, data: import('@/types/logistics').TripSignedPOData): Promise<ApiResponse<any>> => {
    return apiRequest(`/trips/${tripId}/upload-signed-trip-po`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  /** Organization-wide trip browse list (all authenticated staff, read-only) */
  listAll: async (params?: {
    status?: string;
    q?: string;
    limit?: number;
    per_page?: number;
  }): Promise<ApiResponse<import('@/types/trip-request').TripRequestsListResponse>> => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.q) qs.set('q', params.q);
    const limit = params?.limit ?? params?.per_page ?? 50;
    qs.set('limit', String(Math.min(100, Math.max(1, limit))));
    const pick = (res: ApiResponse<Record<string, unknown>>) => {
      const data = (res.data ?? {}) as Record<string, unknown>;
      const nested = (data.data ?? {}) as Record<string, unknown>;
      const candidates = [
        Array.isArray(res.data) ? res.data : null,
        data.trips,
        data.trip_requests,
        data.tripRequests,
        data.items,
        data.results,
        data.data,
        nested.trips,
        nested.trip_requests,
      ];
      const found = candidates.find((c) => Array.isArray(c)) as
        | import('@/types/trip-request').StaffTripRequest[]
        | undefined;
      return {
        trips: found ?? [],
        pagination: (data.pagination ?? nested.pagination) as
          import('@/types/trip-request').TripRequestsListResponse['pagination'],
      };
    };

    let res = await apiRequest<Record<string, unknown>>(`/trip-requests/all?${qs.toString()}`);
    let parsed = res.success ? pick(res) : { trips: [], pagination: undefined };
    // Some deployments don't expose /trip-requests/all — fall back to the
    // standard list endpoint so the SCD queue is never silently empty.
    if (!res.success || parsed.trips.length === 0) {
      const fallback = await apiRequest<Record<string, unknown>>(`/trip-requests?${qs.toString()}`);
      if (fallback.success) {
        const fbParsed = pick(fallback);
        if (fbParsed.trips.length > 0 || !res.success) {
          res = fallback;
          parsed = fbParsed;
        }
      }
    }
    if (res.success) {
      return {
        ...res,
        data: parsed,
      };
    }
    return res as unknown as ApiResponse<import('@/types/trip-request').TripRequestsListResponse>;
  },

  /** List trip requests awaiting Logistics Manager action */
  listPendingForLogistics: async (): Promise<
    ApiResponse<import('@/types/trip-request').TripRequestsListResponse>
  > => {
    const fetchList = async (status?: string) => {
      const qs = new URLSearchParams();
      if (status) qs.set('status', status);
      qs.set('limit', '100');
      const res = await apiRequest<Record<string, unknown>>(`/trip-requests?${qs.toString()}`);
      if (res.success) {
        const data = (res.data ?? {}) as Record<string, unknown>;
        const trips = (
          (data.trips as import('@/types/trip-request').StaffTripRequest[]) ??
          (Array.isArray(res.data) ? res.data : []) ??
          []
        ) as import('@/types/trip-request').StaffTripRequest[];
        return { ...res, data: { trips, pagination: data.pagination as import('@/types/trip-request').TripRequestsListResponse['pagination'] } };
      }
      return res as unknown as ApiResponse<import('@/types/trip-request').TripRequestsListResponse>;
    };

    const res = await fetchList('submitted');
    if (res.success && res.data?.trips?.length) return res;

    const fallback = await fetchList();
    if (fallback.success && fallback.data?.trips) {
      const pending = fallback.data.trips.filter((t) => {
        const stage = t.workflowStage ?? t.workflow_stage ?? '';
        const status = (t.status ?? '').toLowerCase();
        return (
          ['trip_request', 'changes_requested', 'submitted', 'pending'].includes(stage) ||
          ['submitted', 'pending', 'pending_logistics_review'].includes(status)
        );
      });
      return { ...fallback, data: { ...fallback.data, trips: pending } };
    }
    return res.success ? res : fallback;
  },

  /** List trip requests awaiting Supervising Director approval */
  listPendingForDirector: async (): Promise<
    ApiResponse<import('@/types/trip-request').TripRequestsListResponse>
  > => {
    const fetchList = async (status?: string) => {
      const qs = new URLSearchParams();
      if (status) qs.set('status', status);
      qs.set('limit', '100');
      const res = await apiRequest<Record<string, unknown>>(`/trip-requests?${qs.toString()}`);
      if (res.success) {
        const data = (res.data ?? {}) as Record<string, unknown>;
        const trips = (
          (data.trips as import('@/types/trip-request').StaffTripRequest[]) ??
          (Array.isArray(res.data) ? res.data : []) ??
          []
        ) as import('@/types/trip-request').StaffTripRequest[];
        return { ...res, data: { trips, pagination: data.pagination as import('@/types/trip-request').TripRequestsListResponse['pagination'] } };
      }
      return res as unknown as ApiResponse<import('@/types/trip-request').TripRequestsListResponse>;
    };

    const res = await fetchList('pending_director_approval');
    if (res.success && res.data?.trips?.length) return res;

    const fallback = await fetchList();
    if (fallback.success && fallback.data?.trips) {
      const pending = fallback.data.trips.filter((t) => {
        const stage = t.workflowStage ?? t.workflow_stage ?? '';
        const status = (t.status ?? '').toLowerCase();
        return (
          ['director_approval', 'pending_director_approval'].includes(stage) ||
          ['pending_director_approval'].includes(status)
        );
      });
      return { ...fallback, data: { ...fallback.data, trips: pending } };
    }
    return res.success ? res : fallback;
  },

  /** Logistics Manager approves and assigns vehicle + driver */
  confirm: async (
    id: string,
    data: import('@/types/trip-request').TripConfirmAssignmentData,
  ): Promise<ApiResponse<{ trip: import('@/types/trip-request').StaffTripRequest; logistics_trip_id?: string | number }>> => {
    const res = await apiRequest<Record<string, unknown>>(
      `/trip-requests/${encodeURIComponent(id)}/confirm`,
      { method: 'POST', body: JSON.stringify(data) },
    );
    if (res.success && res.data) {
      const trip =
        (res.data.trip as import('@/types/trip-request').StaffTripRequest) ??
        (res.data as unknown as import('@/types/trip-request').StaffTripRequest);
      const logisticsTripId = res.data.logistics_trip_id ?? res.data.logisticsTripId ?? res.data.trip_id ?? res.data.tripId;
      return { ...res, data: { trip, logistics_trip_id: logisticsTripId as string | number | undefined } };
    }
    return res as unknown as ApiResponse<{ trip: import('@/types/trip-request').StaffTripRequest; logistics_trip_id?: string | number }>;
  },

  reject: async (id: string, reason?: string): Promise<ApiResponse<{ message?: string }>> => {
    return tripRequestApi.logisticsReview(id, { action: 'reject', reason: reason ?? '' });
  },

  forward: async (id: string, notes?: string) => {
    return tripRequestApi.logisticsReview(id, {
      action: 'forward',
      comments: notes || undefined,
    });
  },

  requestChanges: async (id: string, reason: string) => {
    return tripRequestApi.logisticsReview(id, { action: 'request_changes', reason });
  },

  remindScd: async (
    id: string,
  ): Promise<
    ApiResponse<{
      trip?: import('@/types/trip-request').StaffTripRequest;
      message?: string;
    }>
  > => {
    const res = await apiRequest<Record<string, unknown>>(
      `/trip-requests/${encodeURIComponent(id)}/remind-scd`,
      { method: 'POST' },
    );
    if (res.success && res.data) {
      const raw = res.data as Record<string, unknown>;
      const trip = (raw.trip as import('@/types/trip-request').StaffTripRequest) ?? undefined;
      return { ...res, data: { trip, message: raw.message as string | undefined } };
    }
    return res as unknown as ApiResponse<{
      trip?: import('@/types/trip-request').StaffTripRequest;
      message?: string;
    }>;
  },

  /** Unified logistics review action — POST /api/trip-requests/{id}/logistics-review */
  logisticsReview: async (
    id: string,
    payload: import('@/types/trip-request').LogisticsReviewPayload,
  ): Promise<
    ApiResponse<{
      trip?: import('@/types/trip-request').StaffTripRequest;
      auditTrail?: import('@/types/trip-request').TripAuditTrailEntry[];
      message?: string;
    }>
  > => {
    const res = await apiRequest<Record<string, unknown>>(
      `/trip-requests/${encodeURIComponent(id)}/logistics-review`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
    if (res.success && res.data) {
      const raw = res.data as Record<string, unknown>;
      const trip =
        (raw.trip as import('@/types/trip-request').StaffTripRequest) ?? undefined;
      const auditTrail = (raw.auditTrail ??
        raw.audit_trail) as import('@/types/trip-request').TripAuditTrailEntry[] | undefined;
      return { ...res, data: { trip, auditTrail, message: raw.message as string | undefined } };
    }
    return res as unknown as ApiResponse<{
      trip?: import('@/types/trip-request').StaffTripRequest;
      auditTrail?: import('@/types/trip-request').TripAuditTrailEntry[];
      message?: string;
    }>;
  },

  /**
   * SCD approval — POST /api/trip-requests/{id}/scd-approve
   * Falls back to the legacy `/director-approve` route for older backends.
   */
  directorApprove: async (id: string, remarks?: string) => {
    const body = JSON.stringify({ action: 'approve', remarks: remarks ?? '' });
    const res = await apiRequest(`/trip-requests/${encodeURIComponent(id)}/scd-approve`, {
      method: 'POST',
      body,
    });
    if (res.success) return res;
    const msg = String(res.error ?? '').toLowerCase();
    if (msg.includes('404') || msg.includes('not found') || msg.includes('405')) {
      return apiRequest(`/trip-requests/${encodeURIComponent(id)}/director-approve`, {
        method: 'POST',
        body,
      });
    }
    return res;
  },

  directorReject: async (id: string, reason?: string) => {
    return apiRequest(`/trip-requests/${encodeURIComponent(id)}/director-reject`, {
      method: 'POST',
      body: JSON.stringify({ reason: reason ?? '' }),
    });
  },

  directorReturn: async (id: string, reason: string) => {
    return apiRequest(`/trip-requests/${encodeURIComponent(id)}/director-return`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  convert: async (
    id: string,
    data: import('@/types/trip-request').TripConversionPayload,
  ) => {
    return apiRequest(`/trip-requests/${encodeURIComponent(id)}/convert`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getComments: async (
    id: string,
  ): Promise<
    ApiResponse<{
      comments: import('@/types/trip-request').TripComment[];
      canComment?: boolean;
    }>
  > => {
    const res = await apiRequest<Record<string, unknown>>(
      `/trip-requests/${encodeURIComponent(id)}/comments`,
    );
    if (res.success && res.data) {
      const raw = res.data as Record<string, unknown>;
      const comments = (
        (raw.comments as import('@/types/trip-request').TripComment[]) ??
        (Array.isArray(res.data) ? res.data : [])
      ) as import('@/types/trip-request').TripComment[];
      return {
        ...res,
        data: {
          comments,
          canComment: raw.canComment !== undefined ? Boolean(raw.canComment) : undefined,
        },
      };
    }
    return res as unknown as ApiResponse<{
      comments: import('@/types/trip-request').TripComment[];
      canComment?: boolean;
    }>;
  },

  addComment: async (
    id: string,
    body: string,
  ): Promise<ApiResponse<{ comment: import('@/types/trip-request').TripComment }>> => {
    const res = await apiRequest<Record<string, unknown>>(
      `/trip-requests/${encodeURIComponent(id)}/comments`,
      { method: 'POST', body: JSON.stringify({ body }) },
    );
    if (res.success && res.data) {
      const comment =
        (res.data.comment as import('@/types/trip-request').TripComment) ??
        (res.data as unknown as import('@/types/trip-request').TripComment);
      return { ...res, data: { comment } };
    }
    return res as unknown as ApiResponse<{ comment: import('@/types/trip-request').TripComment }>;
  },
};

// ==========================================
// PASSENGER & DRIVER APIs
// ==========================================

export const passengerApi = {
  // Get eligible passengers for trip selection
  getEligible: async (q?: string, page?: number): Promise<ApiResponse<import('@/types/logistics').EligiblePassengersResponse>> => {
    const params = new URLSearchParams();
    if (q) params.append('q', q);
    if (page) params.append('page', String(page));
    return apiRequest(`/users/eligible-passengers?${params.toString()}`);
  },
};

export const driverApi = {
  // Delete driver
  delete: async (driverId: string): Promise<ApiResponse<void>> => {
    return apiRequest(`/fleet/drivers/${driverId}`, {
      method: 'DELETE',
    });
  },

  // Assign driver to vehicle
  assign: async (driverId: string, data: import('@/types/logistics').DriverAssignmentData): Promise<ApiResponse<any>> => {
    return apiRequest(`/fleet/drivers/${driverId}/assign`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};

export interface QuickBooksSyncResult {
  dry_run: boolean;
  passed: boolean;
  results: QuickBooksCheck[];
  assumptions?: string[];
  blocked_reason: string | null;
  quickbooks_po_id: string | null;
  quickbooks_sync_status: string | null;
}

export interface QuickBooksAccountItem {
  Id: string | null;
  Name: string | null;
  AccountType?: string | null;
  Type?: string | null;
}

export interface QuickBooksVendorMatch {
  scm_vendor_id: number;
  scm_vendor_name?: string | null;
  quickbooks_vendor_id: string;
  quickbooks_name?: string | null;
  match_method?: 'email' | 'name';
  conflict: boolean;
}

export interface QuickBooksVendorPull {
  matched: QuickBooksVendorMatch[];
  unmatched: Array<{
    id: string;
    display_name?: string | null;
    company_name?: string | null;
    email?: string | null;
  }>;
}

export interface QuickBooksSupplierRow {
  id?: string;
  display_name?: string | null;
  company_name?: string | null;
  email?: string | null;
  currency?: string | null;
  scm_vendor_id?: number | null;
  scm_vendor_name?: string | null;
  quickbooks_vendor_id?: string;
  quickbooks_name?: string | null;
  quickbooks_company_name?: string | null;
  quickbooks_email?: string | null;
  match_method?: string | null;
  match_status?: "matched" | "review_required" | null;
  candidate_scm_vendor_ids?: number[];
  conflict?: boolean;
  realm_id?: string;
  mapping_status?: "approved" | "pending" | "rejected" | "deferred" | null;
  mapping_id?: number | null;
}

export interface QuickBooksSupplierReconciliation {
  realm_id: string;
  supported_currencies: string[];
  matched: QuickBooksSupplierRow[];
  unmatched: QuickBooksSupplierRow[];
}

export interface QuickBooksBulkSupplierRow extends QuickBooksSupplierRow {
  classification: string;
  classification_label: string;
  classification_explanation: string;
  eligible_import: boolean;
  exclusion_id?: number | null;
  exclusion_status?: string | null;
  exclusion_reason?: string | null;
}

export interface QuickBooksBulkSupplierPreview {
  realm_id: string;
  page: number;
  per_page: number;
  total: number;
  last_page: number;
  items: QuickBooksBulkSupplierRow[];
  classifications: string[];
}

export interface QuickBooksBulkSupplierResult {
  quickbooks_vendor_id?: string;
  currency?: string;
  exclusion_id?: number;
  vendor_id?: number;
  mapping_id?: number;
  result: "imported" | "already_linked" | "excluded" | "restored" | "conflict" | "skipped" | "failed";
  reason?: string;
}

export interface QuickBooksBulkSupplierResponse {
  results: QuickBooksBulkSupplierResult[];
  processed: number;
}

export type QuickBooksWorkbookAction = "MATCH" | "IMPORT_NEW" | "EXCLUDE";

export interface QuickBooksWorkbookRow {
  row_number: number;
  quickbooks_vendor_id: string;
  currency: string;
  quickbooks_name: string | null;
  action: QuickBooksWorkbookAction | string;
  scm_vendor_code: string;
  vendor_id: number | null;
  vendor_name: string | null;
  notes: string;
  status: "ready" | "no_change" | "error";
  errors: string[];
  warnings: string[];
  result: "matched" | "imported" | "excluded" | "already_linked" | "skipped" | "conflict" | "failed" | null;
  result_message: string | null;
}

export interface QuickBooksWorkbookImport {
  id: number;
  file_name: string;
  status: "previewed" | "applying" | "applied";
  created_at: string | null;
  applied_at: string | null;
  summary: {
    rows_read: number;
    skipped: number;
    actionable: number;
    ready: number;
    no_change: number;
    errors: number;
    ready_by_action: Record<QuickBooksWorkbookAction, number>;
  };
  progress: {
    total: number;
    applied: number;
    remaining: number;
    results: Record<string, number>;
  };
  rows: QuickBooksWorkbookRow[];
}

export interface QuickBooksSupplierMapping {
  id: number;
  vendor_id: number;
  realm_id: string;
  currency: string;
  quickbooks_vendor_id: string;
  status: "approved" | "pending" | "rejected" | "deferred";
  match_method?: string | null;
  approved_by?: number | null;
  approved_at?: string | null;
}

export interface QuickBooksSupplierCreationRequest {
  id: number;
  vendor_id: number;
  realm_id: string;
  currency: string;
  status: "pending" | "approved" | "rejected";
  requested_by?: number | null;
  approved_by?: number | null;
  approved_at?: string | null;
  decision_notes?: string | null;
}

export interface QuickBooksSupplierMappings {
  realm_id: string;
  mappings: QuickBooksSupplierMapping[];
  creation_requests: QuickBooksSupplierCreationRequest[];
}

export interface QuickBooksPoPull {
  updated: Array<{
    mrf_id: number;
    quickbooks_po_id: string | null;
    quickbooks_sync_status?: string | null;
    updated: boolean;
  }>;
  unlinked: Array<{
    id: string;
    doc_number?: string | null;
    po_status?: string | null;
  }>;
}

function withSyncBody(response: ApiResponse<QuickBooksSyncResult>): ApiResponse<QuickBooksSyncResult> {
  if (response.data?.results) return response;
  const raw = response.raw;
  if (raw && typeof raw === 'object' && 'data' in raw) {
    const data = (raw as { data?: QuickBooksSyncResult }).data;
    if (data && Array.isArray(data.results)) {
      return { ...response, data };
    }
  }
  return response;
}

/**
 * QuickBooks calls. apiRequest unwraps the `data` object.
 * Connect's payload is `{ authorization_url }` after that unwrap.
 */
export const quickbooksApi = {
  status: (): Promise<ApiResponse<QuickBooksStatus>> => apiRequest('/quickbooks/status'),

  connect: async (): Promise<ApiResponse<{ authorization_url: string }>> => {
    const response = await apiRequest<{ authorization_url?: string; auth_url?: string }>('/quickbooks/connect', {
      method: 'POST',
    });
    const authorizationUrl = response.data?.authorization_url || response.data?.auth_url;
    return {
      ...response,
      data: authorizationUrl ? { authorization_url: authorizationUrl } : undefined,
    };
  },

  disconnect: (): Promise<ApiResponse<{ connected: boolean }>> =>
    apiRequest('/quickbooks/disconnect', { method: 'POST' }),

  syncPo: async (mrfId: string): Promise<ApiResponse<QuickBooksSyncResult>> => {
    const response = await apiRequest<QuickBooksSyncResult>(`/quickbooks/sync-po/${encodeURIComponent(mrfId)}`, {
      method: 'POST',
    });
    return withSyncBody(response);
  },

  inspectVendors: (): Promise<ApiResponse<Array<Record<string, unknown>>>> =>
    apiRequest('/quickbooks/inspect/vendors'),

  inspectPurchaseOrders: (): Promise<ApiResponse<Array<Record<string, unknown>>>> =>
    apiRequest('/quickbooks/inspect/purchase-orders'),

  inspectAccountsItems: (): Promise<ApiResponse<{ accounts: QuickBooksAccountItem[]; items: QuickBooksAccountItem[] }>> =>
    apiRequest('/quickbooks/inspect/accounts-items'),

  pullVendors: (): Promise<ApiResponse<QuickBooksVendorPull>> =>
    apiRequest('/quickbooks/pull/vendors', { method: 'POST' }),

  supplierReconciliation: (): Promise<ApiResponse<QuickBooksSupplierReconciliation>> =>
    apiRequest('/quickbooks/suppliers/reconciliation'),

  supplierBulkPreview: (params: { page?: number; per_page?: number; search?: string; filter?: string } = {}): Promise<ApiResponse<QuickBooksBulkSupplierPreview>> => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== "") query.set(key, String(value));
    });
    return apiRequest(`/quickbooks/suppliers/reconciliation/bulk-preview?${query.toString()}`);
  },

  bulkImportSuppliers: (records: Array<{ quickbooks_vendor_id: string; currency: string; manual_override?: boolean; justification?: string }>): Promise<ApiResponse<QuickBooksBulkSupplierResponse>> =>
    apiRequest('/quickbooks/suppliers/bulk-import', { method: 'POST', body: JSON.stringify({ records }) }),

  bulkExcludeSuppliers: (records: Array<{ quickbooks_vendor_id: string; currency: string; reason: string }>): Promise<ApiResponse<QuickBooksBulkSupplierResponse>> =>
    apiRequest('/quickbooks/suppliers/bulk-exclude', { method: 'POST', body: JSON.stringify({ records }) }),

  bulkRestoreSupplierExclusions: (exclusion_ids: number[]): Promise<ApiResponse<QuickBooksBulkSupplierResponse>> =>
    apiRequest('/quickbooks/suppliers/bulk-restore-exclusions', { method: 'POST', body: JSON.stringify({ exclusion_ids }) }),

  /** Download the supplier matching workbook (.xlsx) or a CSV of its match worksheet. */
  downloadSupplierWorkbook: async (params: { format: 'xlsx' | 'csv'; filter?: string; search?: string }): Promise<ApiResponse<void>> => {
    const { token } = getAuthToken();
    if (!token) return { success: false, error: 'Authentication required. Please log in again.' };
    const query = new URLSearchParams({ format: params.format });
    if (params.filter) query.set('filter', params.filter);
    if (params.search) query.set('search', params.search);
    try {
      // No client timeout: the export pulls every supplier from QuickBooks first.
      const response = await fetch(`${API_BASE_URL}/quickbooks/suppliers/reconciliation/workbook?${query.toString()}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const firstFieldError = errorData.errors ? Object.values(errorData.errors as Record<string, string[]>)[0]?.[0] : undefined;
        return { success: false, error: firstFieldError || errorData.message || errorData.error || `Could not download the workbook (status ${response.status}).`, status: response.status };
      }
      const disposition = response.headers.get('Content-Disposition') ?? '';
      const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
      const filename = match?.[1]?.replace(/['"]/g, '') || `quickbooks-supplier-matching.${params.format}`;
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Network error - could not download the workbook.' };
    }
  },

  /** Upload a filled workbook. The server checks every row and saves nothing until it is applied. */
  uploadSupplierWorkbook: (file: File): Promise<ApiResponse<QuickBooksWorkbookImport>> => {
    const body = new FormData();
    body.append('file', file);
    return apiRequest('/quickbooks/suppliers/reconciliation/workbook/imports', { method: 'POST', body });
  },

  supplierWorkbookImport: (id: number): Promise<ApiResponse<QuickBooksWorkbookImport>> =>
    apiRequest(`/quickbooks/suppliers/reconciliation/workbook/imports/${id}`),

  /** Apply the next chunk of ready rows; call again until progress.remaining is 0. */
  applySupplierWorkbookImport: (id: number): Promise<ApiResponse<QuickBooksWorkbookImport>> =>
    apiRequest(`/quickbooks/suppliers/reconciliation/workbook/imports/${id}/apply`, { method: 'POST', body: JSON.stringify({}) }),

  approveSupplierMapping: (input: {
    vendor_id: number;
    quickbooks_vendor_id: string;
    currency: string;
    match_method: string;
  }): Promise<ApiResponse<QuickBooksSupplierMapping>> =>
    apiRequest('/quickbooks/suppliers/mappings', { method: 'POST', body: JSON.stringify(input) }),

  decideSupplierMapping: (mappingId: number, status: 'rejected' | 'deferred'): Promise<ApiResponse<QuickBooksSupplierMapping>> =>
    apiRequest(`/quickbooks/suppliers/mappings/${mappingId}/decision`, { method: 'POST', body: JSON.stringify({ status }) }),

  importSupplier: (quickbooksVendorId: string, currency: string): Promise<ApiResponse<{ vendor: Record<string, unknown>; mapping: QuickBooksSupplierMapping }>> =>
    apiRequest('/quickbooks/suppliers/import', {
      method: 'POST',
      body: JSON.stringify({ quickbooks_vendor_id: quickbooksVendorId, currency }),
    }),

  prepareSupplierCreation: (vendorId: number, currency: string): Promise<ApiResponse<QuickBooksSupplierCreationRequest>> =>
    apiRequest(`/quickbooks/suppliers/${vendorId}/vendor-creation-requests`, {
      method: 'POST',
      body: JSON.stringify({ currency }),
    }),

  approveSupplierCreation: (requestId: number, decisionNotes?: string): Promise<ApiResponse<QuickBooksSupplierCreationRequest>> =>
    apiRequest(`/quickbooks/suppliers/vendor-creation-requests/${requestId}/approve`, {
      method: 'POST',
      body: JSON.stringify({ decision_notes: decisionNotes }),
    }),

  supplierMappings: (vendorId: number): Promise<ApiResponse<QuickBooksSupplierMappings>> =>
    apiRequest(`/quickbooks/suppliers/${vendorId}/mappings`),

  pullPurchaseOrders: (): Promise<ApiResponse<QuickBooksPoPull>> =>
    apiRequest('/quickbooks/pull/purchase-orders', { method: 'POST' }),
};
