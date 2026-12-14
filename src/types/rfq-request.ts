/**
 * Multi-line RFQ module (/rfq-requests). Mirrors App\Services\Rfq\RfqPresenter.
 */

export type RfqLineType = "material" | "service";

export type RfqState =
  | "draft"
  | "pending_review"
  | "rejected"
  | "approved"
  | "issued"
  | "award_pending_approval"
  | "awarded"
  | "po_created"
  | "cancelled";

export type RfqListTab = "mine" | "pending_review" | "issued" | "awarding" | "completed" | "all";

export interface RfqMeta {
  categories: string[];
  currencies: string[];
  defaultCurrency: string;
  contractTypes: { value: string; label: string }[];
  lineTypes: { value: RfqLineType; label: string }[];
  incoterms: { value: string; label: string }[];
  defaultTermsAndConditions: string;
  limits: { customFields: number; lineCustomColumns: number };
  access: {
    canCreate: boolean;
    isReviewer: boolean;
    isScd: boolean;
    canViewAll: boolean;
  };
}

export interface RfqVendorRef {
  id?: number;
  vendorId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  isUnregistered?: boolean;
}

export interface RfqLineVendor extends RfqVendorRef {
  addedAfterIssue: boolean;
}

export interface RfqLine {
  id: number;
  lineNo: number | null;
  lineType: RfqLineType;
  category: string;
  itemName: string;
  description: string | null;
  quantity: number;
  unit: string;
  specifications: string | null;
  currency: string;
  partNumber?: string | null;
  customValues?: Record<string, string>;
  awardStatus?: "open" | "awarded" | "no_award";
  noAwardReason?: string | null;
  vendors?: RfqLineVendor[];
}

export interface RfqDispatch extends RfqVendorRef {
  lineIds: number[];
  emailStatus: "pending" | "sent" | "failed" | null;
  emailError: string | null;
  sendCount: number;
  sentAt: string | null;
  lastSentAt: string | null;
  viewedAt: string | null;
  quoted: boolean;
  respondedAt: string | null;
  declinedAt: string | null;
  declineReason: string | null;
}

export interface RfqAttachment {
  id?: string | null;
  filename?: string;
  file_name?: string;
  file_url?: string;
  name?: string;
  original_name?: string;
  url?: string;
  download_url?: string;
  size?: number;
  [key: string]: unknown;
}

export interface RfqQuotationItem {
  id: number;
  rfqItemId: number;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  vatRate: number;
  vatAmount: number;
  total: number;
  currency: string | null;
  leadTimeDays: number | null;
  remarks: string | null;
  isCheapest: boolean;
}

export interface RfqQuotation {
  id: string;
  vendor: RfqVendorRef | { name: string };
  source: "portal" | "offline";
  isLate: boolean;
  lateReason: string | null;
  validUntil: string | null;
  notes: string | null;
  document: RfqAttachment | null;
  submittedAt: string | null;
  recordedBy: { id: number; name: string } | null;
  items: RfqQuotationItem[];
}

export interface RfqAward {
  id: number;
  rfqItemId: number;
  quotationItemId: number | null;
  vendor: { vendorId: string; name: string } | null;
  unitPrice: number;
  vatRate: number;
  total: number;
  currency: string | null;
  isCheapest: boolean;
  reason: string | null;
  status: "pending_approval" | "approved" | "rejected";
  awardedAt: string | null;
  approvedAt: string | null;
  purchaseOrder: { id: string; formattedId: string; poNumber: string | null } | null;
}

export interface RfqPurchaseOrder {
  id: string;
  formattedId: string;
  poNumber: string | null;
  title: string;
  state: string | null;
  currency: string | null;
  poType: string | null;
  vendor: { vendorId: string; name: string } | null;
}

export interface RfqRevisionSnapshot {
  title?: string;
  description?: string | null;
  contractType?: string;
  quotationDeadline?: string | null;
  paymentTerms?: string | null;
  deliveryTerms?: string | null;
  termsAndConditions?: string | null;
  notes?: string | null;
  lines?: Partial<RfqLine>[];
  [key: string]: unknown;
}

export interface RfqRevision {
  id: number;
  version: number;
  action: "submitted" | "rejected" | "approved";
  reason: string | null;
  snapshot: RfqRevisionSnapshot | null;
  actor: { id: number; name: string } | null;
  createdAt: string | null;
}

export interface RfqCustomField {
  label: string;
  value: string;
}

/** Fields from the Emerald RFQ template (shared by workspace and vendor views). */
export interface RfqDocumentFields {
  incoterm: string | null;
  quoteValidityDays: number | null;
  requester: { name: string | null; email: string | null; phone: string | null };
  requesterPhone: string | null;
  customFields: RfqCustomField[];
  lineCustomColumns: string[];
}

export interface RfqPermissions {
  canEdit: boolean;
  canSubmit: boolean;
  canCancel: boolean;
  canReview: boolean;
  /** Reviewer may change per-line vendors (pending review, or approved before emailing). */
  canAssignVendors: boolean;
  /** Creator is a PM/SCD/admin: submitting approves the RFQ directly. */
  submitApproves: boolean;
  canIssue: boolean;
  canManageDispatch: boolean;
  canRecordOffline: boolean;
  canAward: boolean;
  canApproveAward: boolean;
  isReviewer: boolean;
  isScd: boolean;
  isCreator: boolean;
}

export interface RfqSummary {
  id: string;
  formattedId: string;
  title: string;
  department: string | null;
  contractType: string | null;
  state: RfqState;
  version: number;
  quotationDeadline: string | null;
  deadlinePassed: boolean;
  lineCount: number;
  currencies: string[];
  vendorCount: number;
  quotationCount: number;
  createdBy: { id: number; name: string } | null;
  createdAt: string | null;
  submittedAt: string | null;
  approvedAt: string | null;
  issuedAt: string | null;
  updatedAt: string | null;
}

export interface RfqDetail extends RfqSummary, RfqDocumentFields {
  description: string | null;
  paymentTerms: string | null;
  deliveryTerms: string | null;
  termsAndConditions: string | null;
  notes: string | null;
  attachments: RfqAttachment[];
  rejectionReason: string | null;
  awardRejectionReason: string | null;
  cancellationReason: string | null;
  cancelledAt: string | null;
  awardSubmittedAt: string | null;
  awardApprovedAt: string | null;
  lines: RfqLine[];
  dispatches: RfqDispatch[];
  quotations: RfqQuotation[];
  awards: RfqAward[];
  purchaseOrders: RfqPurchaseOrder[];
  revisions: RfqRevision[];
  permissions: RfqPermissions;
}

/** Create / update body (camelCase, matches RfqRequestController::validateRfq). */
export interface RfqLineInput {
  id?: number;
  lineType: RfqLineType;
  category: string;
  itemName: string;
  description?: string;
  quantity: number;
  unit: string;
  specifications?: string;
  currency: string;
  partNumber?: string;
  customValues?: Record<string, string>;
}

export interface RfqInput {
  title: string;
  description?: string;
  contractType: string;
  quotationDeadline: string;
  paymentTerms?: string;
  deliveryTerms?: string;
  termsAndConditions?: string;
  notes?: string;
  incoterm?: string;
  quoteValidityDays?: number;
  requesterPhone?: string;
  customFields?: RfqCustomField[];
  lineCustomColumns?: string[];
  lines: RfqLineInput[];
  submit?: boolean;
}

export interface RfqRecommendationReason {
  type: string;
  text: string;
}

export type RfqRecommendationLevel = "strong" | "good" | "possible";

export interface RfqRecommendation {
  vendor: RfqVendorRef & { id: number; category?: string | null };
  level: RfqRecommendationLevel;
  score: number;
  coverage: number;
  lineCount: number;
  matchedLineIds: number[];
  lines: {
    rfqItemId: number;
    itemName: string;
    score: number;
    level: RfqRecommendationLevel;
    reasons: RfqRecommendationReason[];
  }[];
  reasons: RfqRecommendationReason[];
}

export interface RfqQuoteLineInput {
  rfqItemId: number;
  notQuoting?: boolean;
  unitPrice?: number | null;
  vatRate?: number | null;
  leadTimeDays?: number | null;
  remarks?: string | null;
}

export interface RfqQuoteInput {
  lines: RfqQuoteLineInput[];
  validUntil?: string;
  notes?: string;
  lateReason?: string;
  document?: File | null;
}

export interface RfqAwardLineInput {
  rfqItemId: number;
  quotationItemId?: number | null;
  noAward?: boolean;
  reason?: string;
}

export interface RfqExternalVendorResult {
  vendor: RfqVendorRef & { id: number };
  status: "created" | "matched";
  matchedOn: string | null;
}

/** Vendor-portal view (only the vendor's own lines). */
export interface VendorRfqRequest extends RfqDocumentFields {
  id: string;
  rfqType: "multi_line";
  formattedId: string;
  title: string;
  description: string | null;
  department: string | null;
  state: RfqState;
  quotationDeadline: string | null;
  deadline: string | null;
  deadlinePassed: boolean;
  canQuote: boolean;
  canDecline: boolean;
  issuedAt?: string | null;
  paymentTerms: string | null;
  deliveryTerms: string | null;
  termsAndConditions: string | null;
  notes: string | null;
  attachments: RfqAttachment[];
  lines: RfqLine[];
  sentAt: string | null;
  viewedAt: string | null;
  declinedAt: string | null;
  declineReason: string | null;
  hasSubmittedQuote: boolean;
  /** Vendor-facing copy: no recordedBy, no per-item isCheapest. */
  myQuotation:
    | (Omit<RfqQuotation, "recordedBy" | "items"> & { items: Omit<RfqQuotationItem, "isCheapest">[] })
    | null;
  createdAt: string | null;
}
