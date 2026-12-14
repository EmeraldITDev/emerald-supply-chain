import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { usePaginatedListQuery } from "@/hooks/usePaginatedListQuery";
import { queryKeys } from "@/lib/queryKeys";
import { LIST_QUERY_OPTIONS } from "@/lib/queryOptions";
import { ListControls } from "@/components/dashboard/ListControls";
import { ServerPaginationBar } from "@/components/ui/ServerPaginationBar";
import {
  defaultListControls,
  type ListControlsState,
} from "@/utils/listFilters";
import { getDisplayId, getMrfApiId, findMrfByAnyLinkId } from "@/utils/displayId";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useApp } from "@/contexts/AppContext";
import { useToast } from "@/hooks/use-toast";
import { TableSkeleton } from "@/components/LoadingSkeleton";
import { Plus, Send, Star, TrendingUp, Clock, CheckCircle, AlertCircle, Users, FileText, Award, X, Filter, Loader2 } from "lucide-react";
import { vendorApi, rfqApi, quotationApi, quotationEvaluationApi, mrfApi } from "@/services/api";
import { useQuery } from "@tanstack/react-query";
import { toMrfRequest, isMrfReadyForRfq, MRF_READY_FOR_RFQ_STATUS } from "@/utils/mrfRequest";
import { paymentScheduleApi } from "@/services/paymentScheduleApi";
import type { PaymentTermTemplate } from "@/types/payment-schedule";
import { normalizeQuotation, displayNumeric, displayString, displayCurrency, formatDays, formatAmount } from "@/utils/normalizeQuotation";
import type { NormalizedQuotation } from "@/utils/normalizeQuotation";
import { normalizeAttachments } from "@/utils/attachments";
import type { MRFRequest, RFQ, Quotation } from "@/contexts/AppContext";
import { formatVendorCategoryDisplay, pickCategoryOtherFromUnknown, parseVendorCategoriesApiPayload, parseVendorCategoryLabels, vendorMatchesCategory } from "@/utils/vendorCategoriesApi";
import { VENDOR_CATEGORIES } from "@/types/vendor-registration";
import { useTableExport } from "@/hooks/useTableExport";
import { TableExportMenu } from "@/components/export/TableExportMenu";
import { RFQ_EXPORT_COLUMNS } from "@/config/tableExportPresets";

interface Vendor {
  id: string;
  name: string;
  category: string;
  categories: string[];
  categoryOther?: string | null;
  rating: number;
  orders: number;
  status: string;
  kyc: string;
  email?: string;
}

interface RFQManagementProps {
  onVendorSelected?: (vendorId: string, rfqId: string) => void;
  /** When false, skip paginated list fetch (e.g. RFQ tab not active). */
  enabled?: boolean;
}

export const RFQManagement = ({ onVendorSelected, enabled = true }: RFQManagementProps) => {
  const { toast } = useToast();
  const { mrfRequests, rfqs: contextRfqs, quotations, refreshRFQs, refreshQuotations, loading: appLoading } = useApp();

  const [rfqControls, setRfqControls] = useState<ListControlsState>(defaultListControls);
  const [rfqSearchDebounced, setRfqSearchDebounced] = useState("");
  const [rfqPage, setRfqPage] = useState(1);

  useEffect(() => {
    const handle = window.setTimeout(() => setRfqSearchDebounced(rfqControls.search), 300);
    return () => window.clearTimeout(handle);
  }, [rfqControls.search]);

  const rfqListParams = useMemo(
    () => ({
      page: rfqPage,
      per_page: 25,
      search: rfqSearchDebounced || undefined,
      status: rfqControls.status !== "all" ? rfqControls.status : undefined,
      date_from: rfqControls.dateFrom || undefined,
      date_to: rfqControls.dateTo || undefined,
      sort: rfqControls.sort,
    }),
    [
      rfqPage,
      rfqSearchDebounced,
      rfqControls.status,
      rfqControls.dateFrom,
      rfqControls.dateTo,
      rfqControls.sort,
    ],
  );

  const {
    items: rfqListItems,
    pagination: rfqPagination,
    isLoading: rfqListLoading,
    refetch: refetchRfqList,
  } = usePaginatedListQuery({
    queryKey: queryKeys.rfqs.list(rfqListParams),
    queryFn: () => rfqApi.list(rfqListParams),
    ...LIST_QUERY_OPTIONS,
    enabled,
  });

  const rfqs = useMemo(
    () =>
      rfqListItems.map((rfq: any) => ({
        id: rfq.id,
        mrfId: rfq.mrf_id || rfq.mrfId || "",
        mrfTitle: rfq.title || rfq.mrfTitle || "",
        description: rfq.description,
        quantity: String(rfq.quantity || ""),
        estimatedCost: String(rfq.estimated_cost || rfq.estimatedCost || 0),
        deadline: rfq.deadline,
        status: rfq.status as "Open" | "Closed" | "Awarded",
        createdDate: rfq.created_at || rfq.createdAt || "",
        vendorIds: rfq.vendor_ids || rfq.vendorIds || [],
        quotationsCount: rfq.quotations_count ?? rfq.quotationsCount ?? 0,
        vendorsCount: rfq.vendors_count ?? rfq.vendorsCount ?? rfq.vendorIds?.length ?? 0,
        isStandalone: Boolean(rfq.isStandalone ?? rfq.is_standalone ?? !(rfq.mrf_id || rfq.mrfId)),
        selectionReason: rfq.selectionReason ?? rfq.selection_reason ?? null,
      })) as (RFQ & {
        quotationsCount?: number;
        vendorsCount?: number;
        isStandalone?: boolean;
        selectionReason?: string | null;
      })[],
    [rfqListItems],
  );

  const handleRfqControlsChange = useCallback((next: ListControlsState) => {
    const filtersChanged =
      next.status !== rfqControls.status ||
      next.dateFrom !== rfqControls.dateFrom ||
      next.dateTo !== rfqControls.dateTo ||
      next.sort !== rfqControls.sort;
    setRfqControls(next);
    if (filtersChanged) setRfqPage(1);
  }, [rfqControls]);

  const refreshRfqModuleData = useCallback(async () => {
    await refetchRfqList();
    const list = await refreshRFQs();
    await refreshQuotations(list ?? []);
  }, [refetchRfqList, refreshRFQs, refreshQuotations]);
  
  // Fetch vendors from API instead of context
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [vendorSearch, setVendorSearch] = useState("");
  const [loadingVendors, setLoadingVendors] = useState(false);
  const [isCreatingRFQ, setIsCreatingRFQ] = useState(false);
  const [isAwardingVendor, setIsAwardingVendor] = useState(false);

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [compareDialogOpen, setCompareDialogOpen] = useState(false);
  const [rfqDetailsDialogOpen, setRfqDetailsDialogOpen] = useState(false);
  const [quotationDetailsDialogOpen, setQuotationDetailsDialogOpen] = useState(false);
  const [selectedQuotation, setSelectedQuotation] = useState<any | null>(null);
  const [selectedRFQ, setSelectedRFQ] = useState<RFQ | null>(null);
  const [selectedMRF, setSelectedMRF] = useState<MRFRequest | null>(null);
  const [enhancedQuotationData, setEnhancedQuotationData] = useState<any | null>(null);
  const [loadingQuotationDetails, setLoadingQuotationDetails] = useState(false);
  const [rfqDetailsQuotations, setRfqDetailsQuotations] = useState<any[]>([]);
  const [loadingRfqDetails, setLoadingRfqDetails] = useState(false);
  const [rfqDetailsData, setRfqDetailsData] = useState<any | null>(null);

  const [awardReasonOpen, setAwardReasonOpen] = useState(false);
  const [awardReasonText, setAwardReasonText] = useState("");
  const [pendingAward, setPendingAward] = useState<{
    quotationId: string;
    vendorId: string;
  } | null>(null);

  // Item 7 — comparison view mode + per-submission evaluation state.
  const [compareView, setCompareView] = useState<'cards' | 'table'>('cards');
  const [evalDrafts, setEvalDrafts] = useState<Record<string, { notes: string; score: string }>>({});
  const [savingEvalId, setSavingEvalId] = useState<string | null>(null);

  // RFQ Creation form state
  const [selectionMethod, setSelectionMethod] = useState<'all_category' | 'manual' | 'preferred'>('manual');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [categoryOptions, setCategoryOptions] = useState<string[]>([...VENDOR_CATEGORIES]);
  const [selectedVendorIds, setSelectedVendorIds] = useState<string[]>([]);
  const [deadline, setDeadline] = useState('');
  const [deliveryTerms, setDeliveryTerms] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [paymentTermMode, setPaymentTermMode] = useState<'predefined' | 'custom'>('predefined');
  const [customPaymentTerms, setCustomPaymentTerms] = useState('');
  const [rfqLinkMode, setRfqLinkMode] = useState<'mrf' | 'standalone'>('mrf');
  const [standaloneTitle, setStandaloneTitle] = useState('');
  const [standaloneDescription, setStandaloneDescription] = useState('');
  const [standaloneQuantity, setStandaloneQuantity] = useState('1');
  const [standaloneEstimatedCost, setStandaloneEstimatedCost] = useState('');
  const [standaloneCategory, setStandaloneCategory] = useState('General');
  const [technicalReqs, setTechnicalReqs] = useState('');
  const [minRating, setMinRating] = useState(0);
  // Bug C — additional RFQ fields that must reach the vendor portal.
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [termsAndConditions, setTermsAndConditions] = useState('');
  const [supportingDocuments, setSupportingDocuments] = useState<File[]>([]);

  // Payment schedule (Finance AP Phase 1) — chosen at RFQ create time and
  // persisted via POST /mrfs/{id}/payment-schedule after the RFQ is created.
  const [paymentScheduleTemplates, setPaymentScheduleTemplates] = useState<PaymentTermTemplate[]>([]);
  const [selectedScheduleTemplateKey, setSelectedScheduleTemplateKey] = useState<string>('');
  const [scheduleLocked, setScheduleLocked] = useState(false);

  useEffect(() => {
    if (!createDialogOpen) return;
    let cancelled = false;
    (async () => {
      const res = await vendorApi.getCategories();
      if (cancelled || !res.success || res.data == null) return;
      const { categoryLabels } = parseVendorCategoriesApiPayload(res.data);
      if (categoryLabels.length > 0) {
        setCategoryOptions(categoryLabels);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [createDialogOpen]);

  useEffect(() => {
    if (!createDialogOpen) return;
    const handle = window.setTimeout(async () => {
      setLoadingVendors(true);
      try {
        // Never pass By Category's selectedCategory here — Manual Select and Preferred
        // must always load the full eligible vendor set. Category filtering is client-side.
        const response = await vendorApi.list({
          search:
            selectionMethod === 'manual' && vendorSearch.trim()
              ? vendorSearch.trim()
              : undefined,
          per_page: 100,
          page: 1,
          dropdown: true,
          allowEmpty: true,
          purpose: 'rfq',
          activeOnly: true,
        });
        if (response.success && response.data) {
          const transformedVendors = response.data.items.map((vendor: any) => {
            const labels = parseVendorCategoryLabels(vendor);
            return {
              id: vendor.id || vendor.vendor_id,
              name: vendor.name || vendor.company_name,
              category: labels.join(', ') || '',
              categories: labels,
              categoryOther: pickCategoryOtherFromUnknown(vendor) ?? null,
              status: vendor.status || "Active",
              kyc: vendor.kyc_status || vendor.kyc || "Verified",
              rating: Number(vendor.rating || 0),
              orders: Number(vendor.total_orders || vendor.totalOrders || vendor.orders || 0),
              email: vendor.email || "",
            };
          });
          setVendors(transformedVendors);
        } else {
          setVendors([]);
        }
      } catch (error) {
        console.error("Failed to fetch vendors:", error);
        setVendors([]);
      } finally {
        setLoadingVendors(false);
      }
    }, 300);
    return () => window.clearTimeout(handle);
  }, [createDialogOpen, vendorSearch, selectionMethod]);

  useEffect(() => {
    let cancelled = false;
    paymentScheduleApi.listTemplates().then((res) => {
      if (cancelled) return;
      if (res.success && Array.isArray(res.data)) {
        setPaymentScheduleTemplates(res.data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // When the selected MRF changes, reload its existing schedule (if any) so we
  // can pre-select the matching template and surface the lock state.
  useEffect(() => {
    if (!selectedMRF?.id) {
      setSelectedScheduleTemplateKey('');
      setScheduleLocked(false);
      return;
    }
    let cancelled = false;
    paymentScheduleApi.getSchedule(String(selectedMRF.id)).then((res) => {
      if (cancelled) return;
      if (res.success && res.data) {
        setSelectedScheduleTemplateKey(res.data.templateKey || '');
        setScheduleLocked(!!res.data.isLocked);
      } else {
        setSelectedScheduleTemplateKey('');
        setScheduleLocked(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedMRF?.id]);

  /**
   * Safely extracts delivery days from a quotation object
   * Prioritizes explicit delivery_days value, only calculates from date if needed
   */
  const getDeliveryDays = (q: any): number | null => {
    // First, try to get explicit delivery_days value
    if (q.delivery_days !== null && q.delivery_days !== undefined && q.delivery_days !== '') {
      const days = Number(q.delivery_days);
      if (!isNaN(days)) return Math.round(days);
    }
    
    // Try camelCase variant
    if (q.deliveryDays !== null && q.deliveryDays !== undefined && q.deliveryDays !== '') {
      const days = Number(q.deliveryDays);
      if (!isNaN(days)) return Math.round(days);
    }
    
    // Only calculate from delivery_date if delivery_days is truly missing
    if (q.delivery_date || q.deliveryDate) {
      try {
        const deliveryDate = new Date(q.delivery_date || q.deliveryDate);
        const now = new Date();
        const diffMs = deliveryDate.getTime() - now.getTime();
        const calculatedDays = diffMs / (1000 * 60 * 60 * 24);
        return Math.ceil(calculatedDays);
      } catch (e) {
        console.error('Error calculating delivery days:', e);
        return null;
      }
    }
    
    return null;
  };

  // Approved MRFs come from the server (the app context only holds the newest 25 MRFs).
  const approvedMrfsQuery = useQuery({
    queryKey: queryKeys.mrfs.list({ purpose: "rfq-eligible", status: MRF_READY_FOR_RFQ_STATUS }),
    enabled: createDialogOpen,
    staleTime: 30_000,
    queryFn: async () => {
      const res = await mrfApi.list({
        page: 1,
        per_page: 100,
        status: MRF_READY_FOR_RFQ_STATUS,
        sort_by: "created_at",
        sort_direction: "desc",
      });
      if (!res.success || !res.data) throw new Error(res.error || "Failed to load approved MRFs");
      return res.data.items.map(toMrfRequest);
    },
  });

  // Get approved MRFs that don't have an active RFQ
  const eligibleMRFs = useMemo(() => {
    const rfqMrfIds = new Set(
      [...contextRfqs, ...rfqs].map((r) => r.mrfId).filter(Boolean),
    );
    const source = approvedMrfsQuery.data ?? mrfRequests.filter(isMrfReadyForRfq);
    return source.filter((m) => !rfqMrfIds.has(m.id));
  }, [approvedMrfsQuery.data, mrfRequests, rfqs, contextRfqs]);

  // Get active vendors sorted by performance (KYC optional — dropdown rows often omit it)
  const activeVendors = useMemo(() => {
    return vendors
      .filter((v) => {
        const status = String(v.status || "").toLowerCase();
        return status === "active" || status === "";
      })
      .sort((a, b) => {
        const scoreA = a.rating * 0.4 + (a.orders / 100) * 0.3 + 0.3;
        const scoreB = b.rating * 0.4 + (b.orders / 100) * 0.3 + 0.3;
        return scoreB - scoreA;
      });
  }, [vendors]);

  // Filter vendors by category or other criteria
  // Manual Select list: search + optional min rating only — never By Category's selection.
  const filteredVendors = useMemo(() => {
    let filtered = activeVendors;
    if (minRating > 0) {
      filtered = filtered.filter((v) => v.rating >= minRating);
    }
    return filtered;
  }, [activeVendors, minRating]);

  // Fetch enhanced quotation data from API
  const fetchEnhancedQuotations = async (rfqId: string) => {
    try {
      const response = await rfqApi.getQuotations(rfqId);
      if (response.success && response.data) {
        return response.data;
      }
      // Bug E — surface real backend error instead of silently returning null
      // so the PM understands why the comparison view is empty.
      toast({
        title: 'Could not load vendor quotations',
        description:
          response.error ||
          'The quotations endpoint returned an error. The backend team has been notified.',
        variant: 'destructive',
      });
      return null;
    } catch (error) {
      console.error('Failed to fetch enhanced quotations:', error);
      toast({
        title: 'Could not load vendor quotations',
        description:
          error instanceof Error ? error.message : 'Unexpected error fetching quotations.',
        variant: 'destructive',
      });
      return null;
    }
  };

  // Get quotations for comparison - use enhanced data if available
  const rfqQuotations = useMemo(() => {
    if (!selectedRFQ) return [];
    
    // If we have enhanced data, use it
    if (enhancedQuotationData && enhancedQuotationData.quotations) {
      return enhancedQuotationData.quotations.map((item: any) => {
        const n = normalizeQuotation(item, selectedRFQ.id);
        return {
          ...n,
          fullData: item,
          // Keep duplicate keys for backward compat with display code
          delivery_days: n.deliveryDays,
          payment_terms: n.paymentTerms,
          quotation_terms: n.quotationTerms,
          quotationTerms: n.quotationTerms,
        };
      }).sort((a: any, b: any) => parseFloat(a.price || '0') - parseFloat(b.price || '0'));
    }
    
    // Fallback to context quotations
    return quotations
      .filter(q => q.rfqId === selectedRFQ.id)
      .map(q => {
        const vendor = vendors.find(v => v.id === q.vendorId);
        const deliveryDays = getDeliveryDays(q);
        
        return {
          ...q,
          vendorRating: vendor?.rating || 0,
          vendorOrders: vendor?.orders || 0,
          deliveryDays,
          delivery_days: deliveryDays,
          payment_terms: (q as any).payment_terms || (q as any).paymentTerms || (q as any).payment_terms_text || '',
          paymentTerms: (q as any).payment_terms || (q as any).paymentTerms || (q as any).payment_terms_text || '',
          quotation_terms: (q as any).quotation_terms || (q as any).terms || '',
          quotationTerms: (q as any).quotation_terms || (q as any).terms || '',
        };
      })
      .sort((a, b) => parseFloat(a.price) - parseFloat(b.price));
  }, [selectedRFQ, quotations, vendors, enhancedQuotationData]);

  // Calculate comparison metrics
  const comparisonMetrics = useMemo(() => {
    if (rfqQuotations.length === 0) return null;

    const prices = rfqQuotations.map(q => parseFloat(q.price));
    const lowestPrice = Math.min(...prices);
    const highestPrice = Math.max(...prices);
    const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;

    const deliveryDays = rfqQuotations.map(q => q.deliveryDays);
    const fastestDelivery = Math.min(...deliveryDays);

    const ratings = rfqQuotations.map(q => q.vendorRating);
    const highestRating = Math.max(...ratings);

    // Calculate scores for each quotation
    const scoredQuotations = rfqQuotations.map(q => {
      const priceScore = highestPrice > lowestPrice 
        ? ((highestPrice - parseFloat(q.price)) / (highestPrice - lowestPrice)) * 40 
        : 40;
      const deliveryScore = q.deliveryDays <= fastestDelivery 
        ? 30 
        : Math.max(0, 30 - ((q.deliveryDays - fastestDelivery) * 3));
      const vendorScore = (q.vendorRating / 5) * 30;
      const overallScore = priceScore + deliveryScore + vendorScore;

      return {
        ...q,
        priceScore: Math.round(priceScore),
        deliveryScore: Math.round(deliveryScore),
        vendorScore: Math.round(vendorScore),
        overallScore: Math.round(overallScore),
      };
    }).sort((a, b) => b.overallScore - a.overallScore);

    return {
      lowestPrice,
      highestPrice,
      avgPrice,
      fastestDelivery,
      highestRating,
      scoredQuotations,
      recommendedId: scoredQuotations[0]?.id,
    };
  }, [rfqQuotations]);

  // Item 7 — seed evaluation drafts from the latest fetched quotations so the
  // textarea + score input start populated with whatever the backend has.
  useEffect(() => {
    if (!rfqQuotations.length) return;
    setEvalDrafts((prev) => {
      const next = { ...prev };
      rfqQuotations.forEach((q: any) => {
        const id = String(q.id ?? '');
        if (!id || next[id]) return;
        const src = q.fullData?.quotation || q.fullData || q;
        const notes = src.evaluation_notes ?? src.evaluationNotes ?? '';
        const score =
          src.evaluation_score ?? src.evaluationScore ?? '';
        next[id] = { notes: String(notes ?? ''), score: score === null || score === undefined ? '' : String(score) };
      });
      return next;
    });
  }, [rfqQuotations]);

  const handleSaveEvaluation = async (quotationId: string) => {
    const draft = evalDrafts[quotationId];
    if (!draft) return;
    const parsedScore = draft.score === '' ? null : Number(draft.score);
    if (parsedScore !== null && (Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 10)) {
      toast({ title: 'Score must be 0–10', variant: 'destructive' });
      return;
    }
    setSavingEvalId(quotationId);
    try {
      const res = await quotationEvaluationApi.save(quotationId, {
        evaluation_notes: draft.notes || undefined,
        evaluation_score: parsedScore,
      });
      if (res.success) {
        toast({ title: 'Evaluation saved' });
      } else {
        toast({ title: 'Save failed', description: res.error || 'Try again.', variant: 'destructive' });
      }
    } finally {
      setSavingEvalId(null);
    }
  };

  const handleCreateRFQ = async () => {
    const isStandalone = rfqLinkMode === 'standalone';
    if (!deadline) {
      toast({
        title: "Validation Error",
        description: "Please set a deadline",
        variant: "destructive",
      });
      return;
    }
    if (!isStandalone && !selectedMRF) {
      toast({
        title: "Validation Error",
        description: "Select an approved MRF, or switch to Standalone RFQ",
        variant: "destructive",
      });
      return;
    }
    if (isStandalone && !standaloneTitle.trim()) {
      toast({
        title: "Validation Error",
        description: "Enter a title for the standalone RFQ",
        variant: "destructive",
      });
      return;
    }
    if (isStandalone && !standaloneDescription.trim()) {
      toast({
        title: "Validation Error",
        description: "Enter a description for the standalone RFQ",
        variant: "destructive",
      });
      return;
    }
    if (paymentTermMode === 'custom' && customPaymentTerms.trim().length < 5) {
      toast({
        title: "Validation Error",
        description: "Describe the custom payment arrangement (e.g. 75% upfront / 25% upon delivery)",
        variant: "destructive",
      });
      return;
    }

    let vendorIds: string[] = [];

    if (selectionMethod === 'all_category' && selectedCategory) {
      // Use the user's checklist (pre-selected for the category, with optional deselections).
      const allowed = new Set(categoryVendors.map((v) => v.id));
      vendorIds = selectedVendorIds.filter((id) => allowed.has(id));
    } else if (selectionMethod === 'preferred') {
      vendorIds = preferredVendors
        .filter((v) => selectedVendorIds.includes(v.id))
        .map((v) => v.id);
      if (vendorIds.length === 0) {
        vendorIds = preferredVendors.map((v) => v.id);
      }
    } else {
      vendorIds = selectedVendorIds;
    }

    if (vendorIds.length === 0) {
      toast({
        title: "No Vendors Selected",
        description: "Please select at least one vendor to receive the RFQ",
        variant: "destructive",
      });
      return;
    }

    setIsCreatingRFQ(true);
    
    try {
      const resolvedPaymentTerms =
        paymentTermMode === 'custom'
          ? customPaymentTerms.trim()
          : (paymentTerms || undefined);

      const response = await rfqApi.create({
        ...(isStandalone ? {} : { mrfId: selectedMRF!.id }),
        title: isStandalone ? standaloneTitle.trim() : selectedMRF!.title,
        description: isStandalone
          ? standaloneDescription.trim()
          : (selectedMRF!.description || ''),
        category: isStandalone
          ? (standaloneCategory || 'General')
          : (selectedMRF!.category || 'General'),
        deadline,
        quantity: isStandalone
          ? (standaloneQuantity || '1')
          : (selectedMRF!.quantity || '1'),
        estimatedCost: isStandalone
          ? (standaloneEstimatedCost || '0')
          : (selectedMRF!.estimatedCost || '0'),
        vendorIds,
        paymentTerms: resolvedPaymentTerms,
        customPaymentTerms:
          paymentTermMode === 'custom' ? customPaymentTerms.trim() : undefined,
        paymentTermMode: paymentTermMode === 'custom' ? 'custom' : 'predefined',
        notes: additionalNotes || undefined,
        termsAndConditions: termsAndConditions || undefined,
        deliveryTerms: deliveryTerms || undefined,
        technicalRequirements: technicalReqs || undefined,
      });

      if (response.success) {
        const newRfqId =
          (response.data as any)?.id ??
          (response.data as any)?.rfq?.id ??
          (response.data as any)?.rfqId;
        if (supportingDocuments.length > 0 && newRfqId) {
          const uploadRes = await rfqApi.uploadAttachments(
            String(newRfqId),
            supportingDocuments,
          );
          if (!uploadRes.success) {
            toast({
              title: "Supporting documents not attached",
              description:
                uploadRes.error ||
                "RFQ was sent, but the supporting files failed to upload. Re-attach from the RFQ detail view.",
              variant: "destructive",
            });
          }
        } else if (supportingDocuments.length > 0 && !newRfqId) {
          console.warn(
            "[RFQ] create succeeded but no id returned in response; skipping attachments upload",
            response.data,
          );
        }

        // Persist milestone template on linked MRF only (schedule is MRF-owned).
        if (
          !isStandalone &&
          selectedMRF &&
          selectedScheduleTemplateKey &&
          !scheduleLocked &&
          paymentTermMode !== 'custom'
        ) {
          const scheduleRes = await paymentScheduleApi.createSchedule(
            String(selectedMRF.id),
            { templateKey: selectedScheduleTemplateKey },
          );
          if (!scheduleRes.success) {
            toast({
              title: "Payment schedule not saved",
              description: scheduleRes.error || "Couldn't attach the chosen payment schedule to this MRF.",
              variant: "destructive",
            });
          }
        }
    toast({
      title: "RFQ Created & Dispatched",
      description: isStandalone
        ? `Standalone RFQ sent to ${vendorIds.length} vendor(s).`
        : `RFQ sent to ${vendorIds.length} vendor(s). They will see it in their portal.`,
    });

    // Reset form
    setCreateDialogOpen(false);
    setSelectedMRF(null);
    setSelectedVendorIds([]);
    setSelectedCategory('');
    setSelectionMethod('manual');
    setVendorSearch('');
    setMinRating(0);
    setDeadline('');
    setRfqLinkMode('mrf');
    setStandaloneTitle('');
    setStandaloneDescription('');
    setStandaloneQuantity('1');
    setStandaloneEstimatedCost('');
    setPaymentTermMode('predefined');
    setCustomPaymentTerms('');
    setPaymentTerms('');
    setSelectedScheduleTemplateKey('');
    setSupportingDocuments([]);
    setAdditionalNotes('');
    setTermsAndConditions('');
    setDeliveryTerms('');
    setTechnicalReqs('');
    await refreshRfqModuleData();
    window.dispatchEvent(new CustomEvent("app:refresh"));
      } else {
        toast({
          title: "Failed to create RFQ",
          description: response.error || "Please try again",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to connect to server",
        variant: "destructive",
      });
    } finally {
      setIsCreatingRFQ(false);
    }
  };

  // Handle viewing quotation details
  const handleViewQuotationDetails = async (quotation: any) => {
    setSelectedQuotation(quotation);
    setQuotationDetailsDialogOpen(true);
  };

  // Load enhanced quotation data when dialog opens
  useEffect(() => {
    if (compareDialogOpen && selectedRFQ) {
      fetchEnhancedQuotations(selectedRFQ.id).then(data => {
        if (data) {
          setEnhancedQuotationData(data);
        }
      });
    }
  }, [compareDialogOpen, selectedRFQ]);

  const handleAwardVendor = async (
    quotationId: string,
    vendorId: string,
    selectionReason: string,
  ) => {
    if (!selectedRFQ) return;

    const reason = selectionReason.trim();
    if (reason.length < 10) {
      toast({
        title: "Reason for selection required",
        description:
          "Enter at least 10 characters explaining why this vendor was chosen (stored on the price comparison).",
        variant: "destructive",
      });
      return;
    }

    setIsAwardingVendor(true);

    try {
      const contractType =
        (enhancedQuotationData?.mrf?.contractType || "").toString();
      const isEmerald = contractType.toLowerCase().includes("emerald");
      const approverName = isEmerald ? "Executive" : "Supply Chain Director";

      const selectResponse = await rfqApi.selectVendor(
        selectedRFQ.id,
        quotationId,
        reason,
      );

      if (!selectResponse.success) {
        let errorMessage = selectResponse.error || "Failed to award vendor";

        if (
          errorMessage.includes("not in procurement review") ||
          errorMessage.includes("workflow state")
        ) {
          errorMessage = `This MRF is not in the correct workflow state for vendor selection. Please ensure the MRF has been approved by the ${approverName} and is ready for procurement review.`;
        } else if (
          errorMessage.includes("executive approval") ||
          errorMessage.includes("not approved")
        ) {
          errorMessage = `${approverName} approval is required before selecting a vendor. Please wait for ${approverName} approval.`;
        } else if (
          errorMessage.includes("already selected") ||
          errorMessage.includes("vendor already")
        ) {
          errorMessage = "A vendor has already been selected for this RFQ.";
        }

        toast({
          title: "Vendor Selection Failed",
          description: errorMessage,
          variant: "destructive",
        });
        return;
      }

      const mrfRow =
        enhancedQuotationData?.mrf ??
        selectedMRF ??
        findMrfByAnyLinkId(
          (selectedRFQ as { mrf_id?: string; mrfId?: string }).mrf_id ??
            selectedRFQ.mrfId,
          mrfRequests,
        );
      const mrfPathId = getMrfApiId(mrfRow);

      if (!mrfPathId) {
        toast({
          title: "Vendor Awarded",
          description:
            "Vendor was selected in RFQ, but no MRF id could be resolved for approval. Open Procurement and use Send for Approval on the correct MRF, or contact support.",
          variant: "destructive",
        });
        return;
      }

      const { mrfApi } = await import("@/services/api");
      const sendResponse = await mrfApi.sendVendorForApproval(
        mrfPathId,
        vendorId,
        quotationId,
        reason,
      );

      if (sendResponse.success) {
        toast({
          title: "Vendor Selection Sent for Approval",
          description:
            "Vendor has been selected and sent to Supply Chain Director for approval. You'll be able to generate PO after approval.",
        });
        setAwardReasonOpen(false);
        setPendingAward(null);
        setAwardReasonText("");
      } else {
        let errorMessage = sendResponse.error || "Unknown error";

        if (
          errorMessage.includes("workflow state") ||
          errorMessage.includes("not in")
        ) {
          errorMessage =
            "The MRF workflow state is not valid for sending vendor for approval. Please ensure the MRF is in the correct stage.";
        } else if (errorMessage.includes("executive approval")) {
          errorMessage = isEmerald
            ? "Executive approval is required before sending vendor for Supply Chain Director approval."
            : "Supply Chain Director first approval is required before sending vendor for final approval.";
        }

        toast({
          title: "Partial Success",
          description: `Vendor was selected in RFQ, but failed to send for Supply Chain Director approval: ${errorMessage}`,
          variant: "destructive",
        });
      }

      onVendorSelected?.(vendorId, selectedRFQ.id);
      setCompareDialogOpen(false);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to connect to server",
        variant: "destructive",
      });
    } finally {
      setIsAwardingVendor(false);
    }
  };

  const preferredVendors = useMemo(() => {
    // Prefer highly rated vendors; do not require order history (many rated vendors are new).
    const rated = activeVendors
      .filter((v) => Number(v.rating) >= 4.0)
      .sort((a, b) => {
        if (b.rating !== a.rating) return b.rating - a.rating;
        return b.orders - a.orders;
      });
    if (rated.length > 0) return rated.slice(0, 5);
    // Fallback: top-rated active vendors even below 4.0 so the tab is never empty when vendors exist.
    return [...activeVendors]
      .sort((a, b) => {
        if (b.rating !== a.rating) return b.rating - a.rating;
        return b.orders - a.orders;
      })
      .slice(0, 5);
  }, [activeVendors]);

  // Preferred Only: pre-select listed vendors when switching into the tab;
  // preserve manual deselections when the preferred list merely refreshes.
  useEffect(() => {
    if (selectionMethod !== 'preferred') return;
    setSelectedVendorIds((prev) => {
      const allIds = preferredVendors.map((v) => v.id);
      if (allIds.length === 0) return [];
      if (prev.length === 0) return allIds;
      const allowed = new Set(allIds);
      const kept = prev.filter((id) => allowed.has(id));
      return kept.length > 0 ? kept : allIds;
    });
  }, [selectionMethod, preferredVendors]);

  const categories = categoryOptions.length > 0
    ? categoryOptions
    : [...new Set(vendors.flatMap((v) => v.categories).filter(Boolean))];

  const categoryVendors = useMemo(() => {
    if (!selectedCategory) return [];
    return vendors.filter(
      (v) =>
        vendorMatchesCategory(v, selectedCategory) &&
        String(v.status).toLowerCase() === 'active',
    );
  }, [vendors, selectedCategory]);

  const categoryVendorCount = categoryVendors.length;
  const categorySyncKeyRef = useRef('');

  // By Category: select all matching vendors when category/mode changes;
  // preserve user deselections when the vendor list merely refreshes.
  useEffect(() => {
    if (selectionMethod !== 'all_category' || !selectedCategory) {
      categorySyncKeyRef.current = '';
      return;
    }
    const syncKey = `${selectionMethod}:${selectedCategory}`;
    const categoryChanged = categorySyncKeyRef.current !== syncKey;
    categorySyncKeyRef.current = syncKey;
    const allIds = categoryVendors.map((v) => v.id);

    setSelectedVendorIds((prev) => {
      if (categoryChanged || prev.length === 0) return allIds;
      const allowed = new Set(allIds);
      return prev.filter((id) => allowed.has(id));
    });
  }, [selectionMethod, selectedCategory, categoryVendors]);

  const toggleCategoryVendor = (vendorId: string) => {
    setSelectedVendorIds((prev) =>
      prev.includes(vendorId)
        ? prev.filter((id) => id !== vendorId)
        : [...prev, vendorId],
    );
  };

  const fetchRfqExportPage = useCallback(async (page: number, perPage: number) => {
    const response = await rfqApi.list({
      page,
      per_page: perPage,
      search: rfqSearchDebounced || undefined,
      status: rfqControls.status !== "all" ? rfqControls.status : undefined,
      date_from: rfqControls.dateFrom || undefined,
      date_to: rfqControls.dateTo || undefined,
      sort: rfqControls.sort,
    });
    if (!response.success || !response.data) {
      return { items: [] as RFQ[], pagination: { page: 1, total_pages: 1 } };
    }
    const items = response.data.items.map((rfq: any) => ({
      id: rfq.id,
      mrfId: rfq.mrf_id || rfq.mrfId || "",
      mrfTitle: rfq.title || rfq.mrfTitle || "",
      description: rfq.description,
      quantity: String(rfq.quantity || ""),
      estimatedCost: String(rfq.estimated_cost || rfq.estimatedCost || 0),
      deadline: rfq.deadline,
      status: rfq.status as "Open" | "Closed" | "Awarded",
      createdDate: rfq.created_at || rfq.createdAt || "",
      vendorIds: rfq.vendor_ids || rfq.vendorIds || [],
    })) as RFQ[];
    return { items, pagination: response.data.pagination };
  }, [rfqSearchDebounced, rfqControls]);

  const rfqHasActiveFilters =
    rfqControls.status !== "all" ||
    Boolean(rfqSearchDebounced) ||
    Boolean(rfqControls.dateFrom) ||
    Boolean(rfqControls.dateTo);

  const rfqStatusOptions = [
    { label: "All statuses", value: "all" },
    { label: "Open", value: "Open" },
    { label: "Closed", value: "Closed" },
    { label: "Awarded", value: "Awarded" },
  ];

  const rfqTableExport = useTableExport({
    filenamePrefix: "RFQ_List",
    columns: RFQ_EXPORT_COLUMNS,
    fetchPage: fetchRfqExportPage,
    hasActiveFilters: rfqHasActiveFilters,
  });

  const getVendorBadge = (vendor: Vendor) => {
    if (vendor.rating >= 4.5 && vendor.orders >= 20) {
      return <Badge className="bg-amber-500 text-white ml-2">Preferred</Badge>;
    }
    if (vendor.rating >= 4.0) {
      return <Badge variant="secondary" className="ml-2">Top Rated</Badge>;
    }
    return null;
  };

  return (
    <div className="space-y-6">
      {/* RFQ Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Open RFQs</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {rfqs.filter(r => {
                const status = (r as any).status || r.status;
                return status === 'Open' || status === 'open' || status === 'pending';
              }).length}
            </div>
            <p className="text-xs text-muted-foreground">Awaiting vendor quotes</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Quotes Received</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {quotations.length}
            </div>
            <p className="text-xs text-muted-foreground">Total quotes received</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Active Vendors</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {vendors.filter(v => {
                const status = v.status || (v as any).status;
                return status === 'Active' || status === 'active' || status === 'verified' || status === 'Verified';
              }).length}
            </div>
            <p className="text-xs text-muted-foreground">Verified & ready</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Awarded</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {(() => {
                const now = new Date();
                const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
                return rfqs.filter(r => {
                  const status = (r as any).status || r.status;
                  const isAwarded = status === 'Awarded' || status === 'awarded' || status === 'vendor_selected';
                  if (!isAwarded) return false;
                  // Check if awarded this month
                  const awardedDate = (r as any).awarded_at || (r as any).awardedAt || (r as any).updated_at || (r as any).updatedAt;
                  if (!awardedDate) return false;
                  try {
                    const awardDate = new Date(awardedDate);
                    return awardDate >= startOfMonth;
                  } catch {
                    return false;
                  }
                }).length;
              })()}
            </div>
            <p className="text-xs text-muted-foreground">This month</p>
          </CardContent>
        </Card>
      </div>

      {/* Create RFQ Button */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h3 className="text-lg font-semibold">RFQ Management</h3>
          <p className="text-sm text-muted-foreground">Create, dispatch, and manage quotation requests</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TableExportMenu export={rfqTableExport} title="Export RFQs" />
          <Button onClick={() => setCreateDialogOpen(true)} className="gap-2">
            <Plus className="h-4 w-4" />
            Create RFQ
          </Button>
        </div>
      </div>

      <div className="mb-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="flex-1 min-w-0">
          <ListControls
            state={rfqControls}
            onChange={handleRfqControlsChange}
            statusOptions={rfqStatusOptions}
            searchPlaceholder="Search by RFQ ID, MRF ID, or formatted ID..."
          />
        </div>
      </div>

      {/* Active RFQs */}
      {rfqListLoading && rfqs.length === 0 ? (
        <TableSkeleton rows={4} />
      ) : (
      <>
      <div className="grid gap-4 md:grid-cols-2">
        {rfqs.map((rfq) => {
          const rfqQuotesCount =
            (rfq as { quotationsCount?: number }).quotationsCount ??
            quotations.filter((q) => q.rfqId === rfq.id).length;
          const vendorCount =
            (rfq as { vendorsCount?: number }).vendorsCount ?? rfq.vendorIds.length;
          
          return (
            <Card key={rfq.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-base">{rfq.mrfTitle}</CardTitle>
                    <CardDescription className="mt-1">{getDisplayId(rfq)}</CardDescription>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {(rfq as { isStandalone?: boolean }).isStandalone ? (
                        <Badge variant="outline" className="text-[10px]">Standalone RFQ</Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[10px]">Linked to MRF</Badge>
                      )}
                    </div>
                  </div>
                  <Badge 
                    className={
                      rfq.status === 'Open' ? 'bg-info/10 text-info' :
                      rfq.status === 'Awarded' ? 'bg-success/10 text-success' :
                      'bg-muted text-muted-foreground'
                    }
                  >
                    {rfq.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">Budget</p>
                    <p className="font-semibold">₦{parseInt(rfq.estimatedCost).toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Deadline</p>
                    <p className="font-semibold">{new Date(rfq.deadline).toLocaleDateString()}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Vendors Invited</p>
                    <p className="font-semibold">{vendorCount}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Quotes Received</p>
                    <p className="font-semibold">{rfqQuotesCount}</p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button 
                    variant="outline"
                    className="flex-1" 
                    onClick={async () => {
                      setSelectedRFQ(rfq);
                      setRfqDetailsDialogOpen(true);
                      // Fetch fresh quotation data and RFQ details from API
                      setLoadingRfqDetails(true);
                      try {
                        // Fetch RFQ details to get vendor count
                        const rfqDetailsResponse = await rfqApi.getById(rfq.id);
                        if (rfqDetailsResponse.success && rfqDetailsResponse.data) {
                          setRfqDetailsData(rfqDetailsResponse.data);
                        }
                        
                        // Fetch quotations
                        const response = await rfqApi.getQuotations(rfq.id);
                        if (response.success && response.data?.quotations) {
                        const formattedQuotations = response.data.quotations.map((item: any) => {
                            const n = normalizeQuotation(item, rfq.id);
                            return {
                              ...n,
                              delivery_days: n.deliveryDays,
                              delivery_date: n.deliveryDate,
                              payment_terms: n.paymentTerms,
                              payment_terms_text: n.paymentTerms,
                              total_amount: n.price,
                              totalAmount: n.price,
                              submitted_date: n.submittedAt,
                              submittedDate: n.submittedAt,
                              created_at: n.submittedAt,
                              createdAt: n.submittedAt,
                              validity_days: n.validityDays,
                              warranty_period: n.warrantyPeriod,
                            };
                          });
                          setRfqDetailsQuotations(formattedQuotations);
                        } else {
                          setRfqDetailsQuotations([]);
                        }
                      } catch (error) {
                        console.error('Failed to fetch RFQ details:', error);
                        setRfqDetailsQuotations([]);
                        setRfqDetailsData(null);
                      } finally {
                        setLoadingRfqDetails(false);
                      }
                    }}
                  >
                    <FileText className="h-4 w-4 mr-2" />
                    View Details
                  </Button>
                {rfqQuotesCount > 0 && rfq.status === 'Open' && (
                  <Button 
                      className="flex-1" 
                    onClick={() => {
                      setSelectedRFQ(rfq);
                      setCompareDialogOpen(true);
                    }}
                  >
                    <TrendingUp className="h-4 w-4 mr-2" />
                      Compare {rfqQuotesCount}
                  </Button>
                )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <ServerPaginationBar
        pagination={rfqPagination}
        page={rfqPage}
        onPageChange={setRfqPage}
      />
      </>
      )}

      {/* Create RFQ Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Request for Quotation</DialogTitle>
            <DialogDescription>
              Link an approved MRF or create a standalone RFQ, then select vendors
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            {/* Linked MRF vs Standalone */}
            <div className="space-y-2">
              <Label>RFQ type</Label>
              <Tabs
                value={rfqLinkMode}
                onValueChange={(v) => {
                  setRfqLinkMode(v as 'mrf' | 'standalone');
                  if (v === 'standalone') setSelectedMRF(null);
                }}
              >
                <TabsList className="grid grid-cols-2 w-full">
                  <TabsTrigger value="mrf">From approved MRF</TabsTrigger>
                  <TabsTrigger value="standalone">Standalone RFQ</TabsTrigger>
                </TabsList>
              </Tabs>
              <p className="text-xs text-muted-foreground">
                {rfqLinkMode === 'mrf'
                  ? 'MRF details will flow into the RFQ. MRF approval controls are unchanged.'
                  : 'Create an RFQ without an MRF. You can still run the full quote → select → PO flow.'}
              </p>
            </div>

            {rfqLinkMode === 'mrf' ? (
            <div className="space-y-2">
              <Label>Select MRF (optional path — preferred when an approved request exists)</Label>
              <Select 
                value={selectedMRF?.id || ''} 
                onValueChange={(val) => setSelectedMRF(eligibleMRFs.find((m) => m.id === val) || null)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select an approved MRF" />
                </SelectTrigger>
                <SelectContent>
                  {eligibleMRFs.map((mrf) => (
                    <SelectItem key={mrf.id} value={mrf.id}>
                      {mrf.title} - ₦{parseInt(mrf.estimatedCost).toLocaleString()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {approvedMrfsQuery.isLoading ? (
                <p className="text-sm text-muted-foreground">Loading approved MRFs…</p>
              ) : approvedMrfsQuery.isError ? (
                <p className="text-sm text-destructive">
                  Could not load approved MRFs.{" "}
                  <button type="button" className="underline" onClick={() => void approvedMrfsQuery.refetch()}>
                    Retry
                  </button>
                </p>
              ) : eligibleMRFs.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No approved MRFs available — switch to Standalone RFQ, or wait for MRF approval.
                </p>
              ) : null}
            </div>
            ) : (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2 col-span-2">
                <Label>Title</Label>
                <Input
                  value={standaloneTitle}
                  onChange={(e) => setStandaloneTitle(e.target.value)}
                  placeholder="e.g. Office furniture supply"
                />
              </div>
              <div className="space-y-2 col-span-2">
                <Label>Description</Label>
                <Textarea
                  value={standaloneDescription}
                  onChange={(e) => setStandaloneDescription(e.target.value)}
                  rows={3}
                  placeholder="Describe what you need quoted"
                />
              </div>
              <div className="space-y-2">
                <Label>Quantity</Label>
                <Input
                  value={standaloneQuantity}
                  onChange={(e) => setStandaloneQuantity(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Estimated cost</Label>
                <Input
                  type="number"
                  min={0}
                  value={standaloneEstimatedCost}
                  onChange={(e) => setStandaloneEstimatedCost(e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="space-y-2 col-span-2">
                <Label>Category</Label>
                <Input
                  value={standaloneCategory}
                  onChange={(e) => setStandaloneCategory(e.target.value)}
                  placeholder="General"
                />
              </div>
            </div>
            )}

            {selectedMRF && rfqLinkMode === 'mrf' && (
              <Card className="bg-accent/30">
                <CardContent className="pt-4">
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground">Title</p>
                      <p className="font-medium">{selectedMRF.title}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Estimated Cost</p>
                      <p className="font-medium">₦{parseInt(selectedMRF.estimatedCost).toLocaleString()}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-muted-foreground">Description</p>
                      <p className="font-medium">{selectedMRF.description}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* RFQ Details */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Deadline</Label>
                <Input 
                  type="date" 
                  value={deadline} 
                  onChange={(e) => setDeadline(e.target.value)}
                  min={new Date().toISOString().split('T')[0]}
                />
              </div>
              <div className="space-y-2">
                <Label>Payment Terms</Label>
                <Select
                  value={paymentTermMode === 'custom' ? 'custom' : (paymentTerms || undefined)}
                  onValueChange={(v) => {
                    if (v === 'custom') {
                      setPaymentTermMode('custom');
                      setPaymentTerms('');
                      setSelectedScheduleTemplateKey('');
                    } else {
                      setPaymentTermMode('predefined');
                      setPaymentTerms(v);
                      setCustomPaymentTerms('');
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select terms" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="net30">Net 30</SelectItem>
                    <SelectItem value="net60">Net 60</SelectItem>
                    <SelectItem value="advance">100% Advance</SelectItem>
                    <SelectItem value="50-50">50% Advance, 50% on Delivery</SelectItem>
                    <SelectItem value="custom">Custom Payment Terms…</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {paymentTermMode === 'custom' && (
              <div className="space-y-2">
                <Label htmlFor="custom-payment-terms">Custom payment arrangement</Label>
                <Textarea
                  id="custom-payment-terms"
                  value={customPaymentTerms}
                  onChange={(e) => setCustomPaymentTerms(e.target.value)}
                  placeholder="e.g. 75% upfront / 25% upon delivery — or 30% / 40% / 30% after installation"
                  rows={3}
                />
                <p className="text-xs text-muted-foreground">
                  Free-form. Saved on the RFQ and visible to selected vendors throughout quotation and comparison.
                </p>
              </div>
            )}

            {/* Payment Schedule (Finance AP Phase 1) — MRF-linked only */}
            {rfqLinkMode === 'mrf' && paymentTermMode !== 'custom' && (
            <div className="space-y-2">
              <Label>Payment Schedule (Milestones)</Label>
              <Select
                value={selectedScheduleTemplateKey || undefined}
                onValueChange={(v) => setSelectedScheduleTemplateKey(v)}
                disabled={scheduleLocked || paymentScheduleTemplates.length === 0}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      paymentScheduleTemplates.length === 0
                        ? 'Loading templates…'
                        : 'Choose a milestone template (optional)'
                    }
                  />
                </SelectTrigger>
                <SelectContent className="bg-popover">
                  {paymentScheduleTemplates.map((t) => (
                    <SelectItem key={t.key} value={t.key}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {scheduleLocked ? (
                <p className="text-xs text-warning-foreground">
                  Schedule is locked — the PO for this MRF has already been generated.
                </p>
              ) : selectedScheduleTemplateKey ? (
                <p className="text-xs text-muted-foreground">
                  {paymentScheduleTemplates
                    .find((t) => t.key === selectedScheduleTemplateKey)
                    ?.milestones.map((m) => `${m.percentage}% ${m.label}`)
                    .join(' / ')}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Drives milestone-based payments on the generated PO. Leave blank to keep the free-text payment terms above.
                </p>
              )}
            </div>
            )}

            {/* Bug C — extra context for vendors */}
            <div className="space-y-2">
              <Label htmlFor="rfq-delivery-terms">Delivery Terms</Label>
              <Input
                id="rfq-delivery-terms"
                value={deliveryTerms}
                onChange={(e) => setDeliveryTerms(e.target.value)}
                placeholder="e.g. DDP Lagos, partial deliveries allowed"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rfq-technical-reqs">Technical Requirements</Label>
              <Textarea
                id="rfq-technical-reqs"
                value={technicalReqs}
                onChange={(e) => setTechnicalReqs(e.target.value)}
                placeholder="Specifications, standards, certifications…"
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rfq-additional-notes">Additional Notes</Label>
              <Textarea
                id="rfq-additional-notes"
                value={additionalNotes}
                onChange={(e) => setAdditionalNotes(e.target.value)}
                placeholder="Anything else the vendor should know before quoting…"
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rfq-terms-conditions">Terms &amp; Conditions</Label>
              <Textarea
                id="rfq-terms-conditions"
                value={termsAndConditions}
                onChange={(e) => setTermsAndConditions(e.target.value)}
                placeholder="Standard procurement T&Cs, warranty, penalties, jurisdiction…"
                rows={4}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rfq-supporting-docs">Supporting Documents</Label>
              <Input
                id="rfq-supporting-docs"
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                onChange={(e) => setSupportingDocuments(Array.from(e.target.files || []))}
              />
              {supportingDocuments.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {supportingDocuments.length} file(s) selected — these will be uploaded to the RFQ after it is created.
                </p>
              )}
            </div>

            {/* Vendor Selection Method */}
            <div className="space-y-4">
              <Label className="text-base font-semibold">Vendor Selection</Label>
              <Tabs
                value={selectionMethod}
                onValueChange={(v) => {
                  const next = v as 'all_category' | 'manual' | 'preferred';
                  setSelectionMethod(next);
                  // Keep tabs independent: category filter only applies inside By Category.
                  if (next !== 'all_category') {
                    setSelectedCategory('');
                    categorySyncKeyRef.current = '';
                  }
                  if (next !== 'manual') {
                    setVendorSearch('');
                    setMinRating(0);
                  }
                }}
              >
                <TabsList className="grid grid-cols-3 w-full">
                  <TabsTrigger value="manual">Manual Select</TabsTrigger>
                  <TabsTrigger value="all_category">By Category</TabsTrigger>
                  <TabsTrigger value="preferred">Preferred Only</TabsTrigger>
                </TabsList>

                <TabsContent value="manual" className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                    <Input
                      value={vendorSearch}
                      onChange={(e) => setVendorSearch(e.target.value)}
                      placeholder="Search vendors by name, ID, email…"
                      className="flex-1"
                    />
                    <Select value={minRating.toString()} onValueChange={(v) => setMinRating(parseFloat(v))}>
                      <SelectTrigger className="w-full sm:w-[160px]">
                        <SelectValue placeholder="Min rating" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">Any Rating</SelectItem>
                        <SelectItem value="3">3+ Stars</SelectItem>
                        <SelectItem value="4">4+ Stars</SelectItem>
                        <SelectItem value="4.5">4.5+ Stars</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <ScrollArea className="h-[300px] border rounded-lg p-4">
                    {loadingVendors ? (
                      <div className="flex items-center justify-center h-full">
                        <Loader2 className="h-6 w-6 animate-spin text-primary" />
                        <span className="ml-2 text-muted-foreground">Loading vendors...</span>
                      </div>
                    ) : filteredVendors.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full text-center">
                        <Users className="h-8 w-8 text-muted-foreground mb-2" />
                        <p className="text-muted-foreground">No vendors found</p>
                        <p className="text-xs text-muted-foreground">Try adjusting your filters or add vendors to the system</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {filteredVendors.map((vendor) => (
                          <div 
                            key={vendor.id}
                            className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-colors ${
                              selectedVendorIds.includes(vendor.id) 
                                ? 'bg-primary/10 border-primary' 
                                : 'hover:bg-accent'
                            }`}
                            onClick={() => {
                              if (selectedVendorIds.includes(vendor.id)) {
                                setSelectedVendorIds(selectedVendorIds.filter(id => id !== vendor.id));
                              } else {
                                setSelectedVendorIds([...selectedVendorIds, vendor.id]);
                              }
                            }}
                          >
                            <div className="flex items-center gap-3">
                              <Checkbox 
                                checked={selectedVendorIds.includes(vendor.id)}
                                onCheckedChange={() => {}}
                              />
                              <div>
                                <div className="flex items-center">
                                  <p className="font-medium">{vendor.name}</p>
                                  {getVendorBadge(vendor)}
                                </div>
                                <p className="text-sm text-muted-foreground">
                                  {formatVendorCategoryDisplay(vendor.category, vendor.categoryOther)}
                                </p>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="flex items-center gap-1">
                                <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                                <span className="font-medium">{vendor.rating.toFixed(1)}</span>
                              </div>
                              <p className="text-xs text-muted-foreground">{vendor.orders} orders</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                  <p className="text-sm text-muted-foreground">
                    {selectedVendorIds.length} vendor(s) selected
                  </p>
                </TabsContent>

                <TabsContent value="all_category" className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label>Select Category</Label>
                      {selectedCategory && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setSelectedCategory('');
                            setSelectedVendorIds([]);
                            categorySyncKeyRef.current = '';
                          }}
                        >
                          Clear category
                        </Button>
                      )}
                    </div>
                    <Select
                      value={selectedCategory || undefined}
                      onValueChange={(v) => {
                        setSelectedCategory(v);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map(cat => (
                          <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {!selectedCategory ? (
                    <div className="flex flex-col items-center justify-center border rounded-lg py-10 text-center">
                      <Users className="h-8 w-8 text-muted-foreground mb-2" />
                      <p className="text-muted-foreground">Select a category to see matching vendors</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        You can clear the category at any time to pick a different one.
                      </p>
                    </div>
                  ) : (
                    <>
                      <p className="text-sm text-muted-foreground">
                        {categoryVendorCount === 0
                          ? `No active vendors found in ${selectedCategory}.`
                          : `${selectedVendorIds.filter((id) => categoryVendors.some((v) => v.id === id)).length} of ${categoryVendorCount} active vendor${categoryVendorCount === 1 ? '' : 's'} in ${selectedCategory} selected. Uncheck any vendor to exclude them.`}
                      </p>
                      <ScrollArea className="h-[300px] border rounded-lg p-4">
                        {loadingVendors ? (
                          <div className="flex items-center justify-center h-full">
                            <Loader2 className="h-6 w-6 animate-spin text-primary" />
                            <span className="ml-2 text-muted-foreground">Loading vendors...</span>
                          </div>
                        ) : categoryVendors.length === 0 ? (
                          <div className="flex flex-col items-center justify-center h-full text-center py-8">
                            <Users className="h-8 w-8 text-muted-foreground mb-2" />
                            <p className="text-muted-foreground">No active vendors in this category</p>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="flex justify-end gap-2 pb-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setSelectedVendorIds(categoryVendors.map((v) => v.id))}
                              >
                                Select all
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setSelectedVendorIds([])}
                              >
                                Clear selection
                              </Button>
                            </div>
                            {categoryVendors.map((vendor) => {
                              const checked = selectedVendorIds.includes(vendor.id);
                              return (
                                <div
                                  key={vendor.id}
                                  className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-colors ${
                                    checked
                                      ? 'bg-primary/10 border-primary'
                                      : 'hover:bg-accent'
                                  }`}
                                  onClick={() => toggleCategoryVendor(vendor.id)}
                                >
                                  <div className="flex items-center gap-3">
                                    <Checkbox
                                      checked={checked}
                                      onCheckedChange={() => toggleCategoryVendor(vendor.id)}
                                    />
                                    <div>
                                      <div className="flex items-center">
                                        <p className="font-medium">{vendor.name}</p>
                                        {getVendorBadge(vendor)}
                                      </div>
                                      <p className="text-sm text-muted-foreground">
                                        {formatVendorCategoryDisplay(vendor.category, vendor.categoryOther)}
                                        {vendor.email ? ` · ${vendor.email}` : ''}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <div className="flex items-center gap-1 justify-end">
                                      <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                                      <span className="font-medium">{vendor.rating.toFixed(1)}</span>
                                    </div>
                                    <p className="text-xs text-muted-foreground">{vendor.orders} orders</p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </ScrollArea>
                    </>
                  )}
                </TabsContent>

                <TabsContent value="preferred" className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Top preferred vendors by rating (4.0+ preferred). Uncheck any vendor to exclude them from this RFQ.
                  </p>
                  {preferredVendors.length === 0 ? (
                    <div className="flex flex-col items-center justify-center border rounded-lg py-10 text-center">
                      <Users className="h-8 w-8 text-muted-foreground mb-2" />
                      <p className="text-muted-foreground">No active vendors available</p>
                    </div>
                  ) : (
                    <ScrollArea className="h-[300px] border rounded-lg p-4">
                      <div className="space-y-2">
                        {preferredVendors.map((vendor) => {
                          const checked = selectedVendorIds.includes(vendor.id);
                          return (
                            <div
                              key={vendor.id}
                              className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-primary/10 border-primary'
                                  : 'hover:bg-accent'
                              }`}
                              onClick={() => toggleCategoryVendor(vendor.id)}
                            >
                              <div className="flex items-center gap-3">
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={() => toggleCategoryVendor(vendor.id)}
                                />
                                <Award className="h-5 w-5 text-amber-500 shrink-0" />
                                <div>
                                  <div className="flex items-center">
                                    <p className="font-medium">{vendor.name}</p>
                                    {getVendorBadge(vendor)}
                                  </div>
                                  <p className="text-sm text-muted-foreground">
                                    {formatVendorCategoryDisplay(vendor.category, vendor.categoryOther)}
                                    {vendor.email ? ` · ${vendor.email}` : ''}
                                  </p>
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="flex items-center gap-1 justify-end">
                                  <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                                  <span className="font-medium">{Number(vendor.rating).toFixed(1)}</span>
                                </div>
                                <p className="text-xs text-muted-foreground">{vendor.orders} orders</p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </ScrollArea>
                  )}
                  <p className="text-sm text-muted-foreground">
                    {selectedVendorIds.filter((id) => preferredVendors.some((v) => v.id === id)).length} of {preferredVendors.length} preferred vendor(s) selected
                  </p>
                </TabsContent>
              </Tabs>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateDialogOpen(false)} disabled={isCreatingRFQ}>Cancel</Button>
            <Button
              onClick={handleCreateRFQ}
              disabled={
                !deadline ||
                isCreatingRFQ ||
                (rfqLinkMode === 'mrf' && !selectedMRF) ||
                (rfqLinkMode === 'standalone' && (!standaloneTitle.trim() || !standaloneDescription.trim()))
              }
            >
              {isCreatingRFQ ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
              <Send className="h-4 w-4 mr-2" />
              Create & Dispatch RFQ
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Compare Quotations Dialog */}
      <Dialog open={compareDialogOpen} onOpenChange={setCompareDialogOpen}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Compare Quotations</DialogTitle>
            <DialogDescription>
              {selectedRFQ?.mrfTitle} — {rfqQuotations.length} quote(s) received
              {selectedRFQ?.deadline && (
                <span className="ml-2 inline-flex items-center gap-1 text-xs">
                  <Clock className="h-3 w-3" />
                  Submission deadline:{' '}
                  <span className="font-medium">
                    {new Date(selectedRFQ.deadline).toLocaleDateString()}
                  </span>
                </span>
              )}
            </DialogDescription>
            {(selectedRFQ as { selectionReason?: string | null } | null)?.selectionReason && (
              <Alert className="mt-2">
                <AlertTitle className="text-sm">Selection reason (auditable)</AlertTitle>
                <AlertDescription className="text-sm">
                  {(selectedRFQ as { selectionReason?: string }).selectionReason}
                </AlertDescription>
              </Alert>
            )}
            {rfqQuotations.length > 0 && (
              <div className="flex justify-end pt-2">
                <div className="inline-flex rounded-md border p-0.5 text-xs">
                  <button
                    type="button"
                    className={`px-2 py-1 rounded ${compareView === 'cards' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}
                    onClick={() => setCompareView('cards')}
                  >
                    Cards
                  </button>
                  <button
                    type="button"
                    className={`px-2 py-1 rounded ${compareView === 'table' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}
                    onClick={() => setCompareView('table')}
                  >
                    Side-by-side
                  </button>
                </div>
              </div>
            )}
          </DialogHeader>

          {comparisonMetrics && (
            <div className="space-y-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-4 gap-4">
                <Card className="bg-success/10">
                  <CardContent className="pt-4">
                    <p className="text-sm text-muted-foreground">Lowest Price</p>
                    <p className="text-xl font-bold text-success">₦{comparisonMetrics.lowestPrice.toLocaleString()}</p>
                  </CardContent>
                </Card>
                <Card className="bg-info/10">
                  <CardContent className="pt-4">
                    <p className="text-sm text-muted-foreground">Average Price</p>
                    <p className="text-xl font-bold text-info">₦{Math.round(comparisonMetrics.avgPrice).toLocaleString()}</p>
                  </CardContent>
                </Card>
                <Card className="bg-primary/10">
                  <CardContent className="pt-4">
                    <p className="text-sm text-muted-foreground">Fastest Delivery</p>
                    <p className="text-xl font-bold text-primary">{comparisonMetrics.fastestDelivery} days</p>
                  </CardContent>
                </Card>
                <Card className="bg-amber-500/10">
                  <CardContent className="pt-4">
                    <p className="text-sm text-muted-foreground">Top Rating</p>
                    <p className="text-xl font-bold text-amber-500">{comparisonMetrics.highestRating} ⭐</p>
                  </CardContent>
                </Card>
              </div>

              {/* Quotation Comparison */}
              {compareView === 'cards' ? (
              <ScrollArea className="h-[400px]">
                <div className="space-y-4">
                  {comparisonMetrics.scoredQuotations.map((quote, idx) => (
                    <Card 
                      key={quote.id} 
                      className={`transition-all ${
                        idx === 0 ? 'border-2 border-success ring-2 ring-success/20' : ''
                      }`}
                    >
                      <CardContent className="pt-4">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-3">
                              {idx === 0 && (
                                <Badge className="bg-success text-success-foreground">
                                  <CheckCircle className="h-3 w-3 mr-1" />
                                  Recommended
                                </Badge>
                              )}
                              <h4 className="font-semibold text-lg">{quote.vendorName}</h4>
                              <div className="flex items-center gap-1">
                                <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                                <span>{quote.vendorRating}</span>
                              </div>
                              <Badge variant="outline">{quote.vendorOrders} orders</Badge>
                            </div>

                            <div className="grid grid-cols-4 gap-4 mb-4">
                              <div>
                                <p className="text-sm text-muted-foreground">Quote Price</p>
                                <p className="text-xl font-bold">{formatAmount(quote.total ?? quote.price, quote.currency)}</p>
                              </div>
                              <div>
                                <p className="text-sm text-muted-foreground">Delivery</p>
                                <p className="text-xl font-bold">
                                  {formatDays(quote.deliveryDays)}
                                </p>
                              </div>
                              <div>
                                <p className="text-sm text-muted-foreground">Valid Until</p>
                                <p className="text-lg font-medium">
                                  {new Date(quote.deliveryDate).toLocaleDateString()}
                                </p>
                              </div>
                              <div>
                                <p className="text-sm text-muted-foreground">Overall Score</p>
                                <p className="text-xl font-bold text-primary">{quote.overallScore}/100</p>
                              </div>
                            </div>

                            {/* Item 7 — per-submission terms inline */}
                            <div className="grid grid-cols-3 gap-4 mb-4 rounded-md border bg-muted/40 p-3 text-sm">
                              <div>
                                <p className="text-xs text-muted-foreground">Payment Terms</p>
                                <p className="font-medium truncate" title={displayString(quote.paymentTerms)}>
                                  {displayString(quote.paymentTerms)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">Validity</p>
                                <p className="font-medium">{formatDays(quote.validityDays)}</p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">Warranty</p>
                                <p className="font-medium truncate" title={displayString(quote.warrantyPeriod)}>
                                  {displayString(quote.warrantyPeriod)}
                                </p>
                              </div>
                            </div>

                            {/* Score Breakdown */}
                            <div className="space-y-2">
                              <div className="flex items-center gap-2">
                                <span className="text-sm w-24">Price</span>
                                <Progress value={quote.priceScore * 2.5} className="flex-1 h-2" />
                                <span className="text-sm w-12">{quote.priceScore}/40</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm w-24">Delivery</span>
                                <Progress value={quote.deliveryScore * 3.33} className="flex-1 h-2" />
                                <span className="text-sm w-12">{quote.deliveryScore}/30</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm w-24">Vendor</span>
                                <Progress value={quote.vendorScore * 3.33} className="flex-1 h-2" />
                                <span className="text-sm w-12">{quote.vendorScore}/30</span>
                              </div>
                            </div>

                            {quote.notes && (
                              <p className="text-sm text-muted-foreground mt-3 italic">"{quote.notes}"</p>
                            )}

                            {/* Item 7 — evaluator notes + manual score */}
                            <div className="mt-4 rounded-md border p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                                  Evaluation
                                </Label>
                                <div className="flex items-center gap-2">
                                  <Label htmlFor={`eval-score-${quote.id}`} className="text-xs text-muted-foreground">
                                    Score (0–10)
                                  </Label>
                                  <Input
                                    id={`eval-score-${quote.id}`}
                                    type="number"
                                    min={0}
                                    max={10}
                                    step={0.5}
                                    className="h-8 w-20"
                                    value={evalDrafts[quote.id]?.score ?? ''}
                                    onChange={(e) =>
                                      setEvalDrafts((prev) => ({
                                        ...prev,
                                        [quote.id]: {
                                          notes: prev[quote.id]?.notes ?? '',
                                          score: e.target.value,
                                        },
                                      }))
                                    }
                                  />
                                </div>
                              </div>
                              <Textarea
                                rows={2}
                                placeholder="Internal evaluation notes (technical fit, compliance, risk, follow-ups)…"
                                value={evalDrafts[quote.id]?.notes ?? ''}
                                onChange={(e) =>
                                  setEvalDrafts((prev) => ({
                                    ...prev,
                                    [quote.id]: {
                                      score: prev[quote.id]?.score ?? '',
                                      notes: e.target.value,
                                    },
                                  }))
                                }
                              />
                              <div className="flex justify-end">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleSaveEvaluation(String(quote.id))}
                                  disabled={savingEvalId === String(quote.id)}
                                >
                                  {savingEvalId === String(quote.id) ? (
                                    <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                                  ) : null}
                                  Save evaluation
                                </Button>
                              </div>
                            </div>
                          </div>

                          <div className="ml-4 flex flex-col gap-2">
                            <Button
                              variant="outline"
                              onClick={() => handleViewQuotationDetails(quote)}
                              className="w-full"
                            >
                              <FileText className="h-4 w-4 mr-2" />
                              View Details
                            </Button>
                            <Button
                              onClick={() => {
                                setPendingAward({
                                  quotationId: quote.id,
                                  vendorId: quote.vendorId,
                                });
                                setAwardReasonText("");
                                setAwardReasonOpen(true);
                              }}
                              className={idx === 0 ? 'bg-success hover:bg-success/90' : ''}
                              disabled={isAwardingVendor}
                            >
                              {isAwardingVendor ? (
                                <>
                                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                  Awarding...
                                </>
                              ) : (
                                <>
                              <Award className="h-4 w-4 mr-2" />
                              Award Vendor
                                </>
                              )}
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
              ) : (
                /* Item 7 — Side-by-side table view */
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-left">Vendor</th>
                        <th className="px-3 py-2 text-right">Price</th>
                        <th className="px-3 py-2 text-right">Delivery</th>
                        <th className="px-3 py-2 text-left">Valid Until</th>
                        <th className="px-3 py-2 text-left">Payment Terms</th>
                        <th className="px-3 py-2 text-left">Validity</th>
                        <th className="px-3 py-2 text-left">Warranty</th>
                        <th className="px-3 py-2 text-right">Score</th>
                        <th className="px-3 py-2 text-left">Evaluation</th>
                        <th className="px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonMetrics.scoredQuotations.map((quote, idx) => (
                        <tr key={quote.id} className={idx === 0 ? 'bg-success/5' : ''}>
                          <td className="px-3 py-2 font-medium">
                            <div className="flex items-center gap-2">
                              {idx === 0 && <CheckCircle className="h-3 w-3 text-success" />}
                              {quote.vendorName}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-semibold">
                            {formatAmount(quote.total ?? quote.price, quote.currency)}
                          </td>
                          <td className="px-3 py-2 text-right">{formatDays(quote.deliveryDays)}</td>
                          <td className="px-3 py-2">
                            {quote.deliveryDate ? new Date(quote.deliveryDate).toLocaleDateString() : '—'}
                          </td>
                          <td className="px-3 py-2 max-w-[160px] truncate" title={displayString(quote.paymentTerms)}>
                            {displayString(quote.paymentTerms)}
                          </td>
                          <td className="px-3 py-2">{formatDays(quote.validityDays)}</td>
                          <td className="px-3 py-2 max-w-[140px] truncate" title={displayString(quote.warrantyPeriod)}>
                            {displayString(quote.warrantyPeriod)}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-primary">
                            {quote.overallScore}/100
                          </td>
                          <td className="px-3 py-2 max-w-[180px]">
                            {evalDrafts[quote.id]?.notes ? (
                              <span className="text-xs text-muted-foreground line-clamp-2" title={evalDrafts[quote.id]?.notes}>
                                {evalDrafts[quote.id]?.notes}
                                {evalDrafts[quote.id]?.score ? ` · ${evalDrafts[quote.id]?.score}/10` : ''}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground italic">No notes</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleViewQuotationDetails(quote)}
                                title="View details"
                              >
                                <FileText className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => {
                                  setPendingAward({
                                    quotationId: quote.id,
                                    vendorId: quote.vendorId,
                                  });
                                  setAwardReasonText('');
                                  setAwardReasonOpen(true);
                                }}
                                disabled={isAwardingVendor}
                              >
                                <Award className="h-4 w-4 mr-1" />
                                Award
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {rfqQuotations.length === 0 && (
            <div className="text-center py-12">
              <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-muted-foreground">No quotations received yet</p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={awardReasonOpen}
        onOpenChange={(open) => {
          setAwardReasonOpen(open);
          if (!open && !isAwardingVendor) {
            setPendingAward(null);
            setAwardReasonText("");
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Reason for vendor selection</DialogTitle>
            <DialogDescription>
              This text is sent with your selection and stored on the price comparison.
              Minimum 10 characters.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="rfq-award-reason">Justification</Label>
            <Textarea
              id="rfq-award-reason"
              rows={5}
              value={awardReasonText}
              onChange={(e) => setAwardReasonText(e.target.value)}
              placeholder="e.g. Lowest compliant bid, best delivery, meets technical requirements…"
              disabled={isAwardingVendor}
              className="resize-y min-h-[120px]"
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (!isAwardingVendor) {
                  setAwardReasonOpen(false);
                  setPendingAward(null);
                  setAwardReasonText("");
                }
              }}
              disabled={isAwardingVendor}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isAwardingVendor || !pendingAward}
              onClick={() => {
                if (!pendingAward) return;
                void handleAwardVendor(
                  pendingAward.quotationId,
                  pendingAward.vendorId,
                  awardReasonText,
                );
              }}
            >
              {isAwardingVendor ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Sending…
                </>
              ) : (
                "Award & send for approval"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Quotation Details Dialog */}
      <Dialog open={quotationDetailsDialogOpen} onOpenChange={setQuotationDetailsDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Quotation Details</DialogTitle>
            <DialogDescription>Complete quotation information</DialogDescription>
          </DialogHeader>
          {selectedQuotation && (
            <div className="space-y-6 mt-4">
              {/* Vendor Information */}
              <div className="p-4 bg-muted rounded-lg">
                <h3 className="font-semibold mb-3">Vendor Information</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">Vendor Name</Label>
                    <p className="font-medium">{selectedQuotation.vendorName || selectedQuotation.vendor?.name || 'N/A'}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Rating</Label>
                    <div className="flex items-center gap-1">
                      <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                      <p className="font-medium">{selectedQuotation.vendorRating || selectedQuotation.vendor?.rating || 'N/A'}</p>
                    </div>
                  </div>
                  {selectedQuotation.vendorEmail && (
                    <div>
                      <Label className="text-muted-foreground">Email</Label>
                      <p className="font-medium">{selectedQuotation.vendorEmail}</p>
                    </div>
                  )}
                  <div>
                    <Label className="text-muted-foreground">Total Orders</Label>
                    <p className="font-medium">{selectedQuotation.vendorOrders || selectedQuotation.vendor?.total_orders || 'N/A'}</p>
                  </div>
                </div>
              </div>

              {/* Pricing Information */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">Total Amount</Label>
                  <p className="font-semibold text-lg">{formatAmount(selectedQuotation.total, selectedQuotation.currency)}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Currency</Label>
                  <p className="font-medium">{selectedQuotation.currency || 'NGN'}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Delivery Days</Label>
                  <p className="font-medium">
                    {formatDays(selectedQuotation.deliveryDays)}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Delivery Date</Label>
                  <p className="font-medium">
                    {selectedQuotation.deliveryDate || selectedQuotation.delivery_date 
                      ? new Date(selectedQuotation.deliveryDate || selectedQuotation.delivery_date).toLocaleDateString()
                      : 'N/A'}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Payment Terms</Label>
                  <p className="font-medium">
                    {displayString(selectedQuotation.paymentTerms)}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Validity Period</Label>
                  <p className="font-medium">{formatDays(selectedQuotation.validityDays)}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Warranty Period</Label>
                  <p className="font-medium">{displayString(selectedQuotation.warrantyPeriod)}</p>
                </div>
              </div>

              {/* Items */}
              {(selectedQuotation.items && selectedQuotation.items.length > 0) && (
                <div>
                  <Label className="text-muted-foreground mb-2 block">Quotation Items</Label>
                  <div className="space-y-2">
                    {selectedQuotation.items.map((item: any, idx: number) => (
                      <div key={idx} className="p-3 border rounded-md">
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            {item.item_name || item.name ? (
                              <p className="font-medium">{item.item_name || item.name}</p>
                            ) : (
                              <p className="font-medium text-muted-foreground italic">Unnamed item</p>
                            )}
                            <div className="grid grid-cols-3 gap-4 mt-2 text-sm text-muted-foreground">
                              <span>Quantity: {item.quantity || 'N/A'}</span>
                              <span>Unit Price: ₦{parseFloat(item.unit_price || item.unitPrice || '0').toLocaleString()}</span>
                              <span>Total: ₦{parseFloat(item.total_price || (item.quantity * item.unit_price) || '0').toLocaleString()}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Notes */}
              <div>
                <Label className="text-muted-foreground">Notes</Label>
                <p className="text-sm mt-1 p-3 bg-muted rounded-md">{displayString(selectedQuotation.notes)}</p>
              </div>

              {/* Supporting Documents */}
              {(() => {
                const docs = normalizeAttachments(selectedQuotation.attachments);
                if (docs.length === 0) return null;
                return (
                  <div>
                    <Label className="text-muted-foreground mb-2 block">Supporting Documents</Label>
                    <div className="space-y-2">
                      {docs.map((doc, idx) => (
                        <div key={idx} className="p-2 border rounded-md flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="h-4 w-4 shrink-0" />
                            <span className="text-sm truncate">{doc.name}</span>
                          </div>
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-primary hover:underline shrink-0"
                          >
                            View Document
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* MRF Information (if available from enhanced data) */}
              {enhancedQuotationData?.mrf && (
                <div className="p-4 bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 rounded-lg">
                  <h3 className="font-semibold mb-2">Related MRF</h3>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <Label className="text-muted-foreground">MRF ID</Label>
                      <p className="font-medium">{enhancedQuotationData.mrf.id}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Contract Type</Label>
                      <p className="font-medium">{enhancedQuotationData.mrf.contractType || 'N/A'}</p>
                    </div>
                    {enhancedQuotationData.mrf.executiveApproved && (
                      <div className="col-span-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-600" />
                          <Label className="text-muted-foreground">Executive Approved</Label>
                          {enhancedQuotationData.mrf.executiveApprovedAt && (
                            <p className="text-sm text-muted-foreground">
                              on {new Date(enhancedQuotationData.mrf.executiveApprovedAt).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Statistics (if available) */}
              {enhancedQuotationData?.statistics && (
                <div className="grid grid-cols-4 gap-4">
                  <Card>
                    <CardContent className="pt-4">
                      <p className="text-sm text-muted-foreground">Total Quotations</p>
                      <p className="text-xl font-bold">{enhancedQuotationData.statistics.total_quotations}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <p className="text-sm text-muted-foreground">Lowest Bid</p>
                      <p className="text-xl font-bold">₦{enhancedQuotationData.statistics.lowest_bid?.toLocaleString()}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <p className="text-sm text-muted-foreground">Highest Bid</p>
                      <p className="text-xl font-bold">₦{enhancedQuotationData.statistics.highest_bid?.toLocaleString()}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <p className="text-sm text-muted-foreground">Average Bid</p>
                      <p className="text-xl font-bold">₦{Math.round(enhancedQuotationData.statistics.average_bid || 0).toLocaleString()}</p>
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* RFQ Details Dialog */}
      <Dialog open={rfqDetailsDialogOpen} onOpenChange={setRfqDetailsDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>RFQ Details - {selectedRFQ?.id}</DialogTitle>
            <DialogDescription>{selectedRFQ?.mrfTitle}</DialogDescription>
          </DialogHeader>
          {loadingRfqDetails ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <span className="ml-2 text-muted-foreground">Loading RFQ details...</span>
            </div>
          ) : selectedRFQ && (() => {
            // Use fetched quotations from API, fallback to context if empty
            const rfqQuotations = rfqDetailsQuotations.length > 0 
              ? rfqDetailsQuotations 
              : quotations.filter(q => q.rfqId === selectedRFQ.id);
            
            // Get delivery days and payment terms from quotations (not RFQ)
            // Use the first quotation or the selected/awarded quotation if available
            const selectedQuotation = rfqQuotations.find((q: any) => q.status === 'approved' || q.status === 'awarded') || rfqQuotations[0] || null;
            const deliveryDays = selectedQuotation?.deliveryDays ?? selectedQuotation?.delivery_days ?? null;
            const paymentTerms = selectedQuotation?.paymentTerms ?? selectedQuotation?.payment_terms ?? null;
            
            // Get vendor count from RFQ details or fallback to vendorIds array
            const vendorCount = rfqDetailsData?.vendorIds?.length || 
                               rfqDetailsData?.vendors_count || 
                               rfqDetailsData?.vendor_count ||
                               selectedRFQ.vendorIds?.length || 
                               0;
            
            // Get RFQ sent/dispatched timestamp - use createdDate
            const sentAt = selectedRFQ.createdDate || null;
            
            return (
              <div className="space-y-6 mt-4">
                {/* RFQ Basic Information */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">RFQ ID</Label>
                    <p className="font-medium">{selectedRFQ.id}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Status</Label>
                    <Badge 
                      className={
                        selectedRFQ.status === 'Open' ? 'bg-info/10 text-info' :
                        selectedRFQ.status === 'Awarded' ? 'bg-success/10 text-success' :
                        'bg-muted text-muted-foreground'
                      }
                    >
                      {selectedRFQ.status}
                    </Badge>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">MRF Title</Label>
                    <p className="font-medium">{selectedRFQ.mrfTitle}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Budget</Label>
                    <p className="font-medium">₦{parseInt(selectedRFQ.estimatedCost || '0').toLocaleString()}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Deadline</Label>
                    <p className="font-medium">
                      {selectedRFQ.deadline ? new Date(selectedRFQ.deadline).toLocaleDateString() : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Sent At</Label>
                    <p className="font-medium">
                      {sentAt 
                        ? new Date(sentAt).toLocaleString('en-US', { 
                            year: 'numeric', 
                            month: 'short', 
                            day: 'numeric', 
                            hour: '2-digit', 
                            minute: '2-digit' 
                          })
                        : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Vendors Invited</Label>
                    <p className="font-medium">{vendorCount}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Quotations Received</Label>
                    <p className="font-medium">{rfqQuotations.length}</p>
                  </div>
                </div>

                {/* Quotation Data (from vendor quotations) */}
                <div className="border-t pt-4">
                  <h3 className="font-semibold mb-3">Quotation Information</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-muted-foreground">Delivery Days</Label>
                      <p className="font-medium">
                        {deliveryDays !== null && deliveryDays !== undefined 
                          ? `${Math.round(deliveryDays)} days` 
                          : loadingRfqDetails
                            ? 'Loading...'
                            : rfqQuotations.length > 0 
                              ? 'N/A' 
                              : 'No quotations received yet'}
                      </p>
                      {rfqQuotations.length > 1 && deliveryDays !== null && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {rfqQuotations.length} quotations received with varying delivery timelines
                        </p>
                      )}
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Payment Terms</Label>
                      <p className="font-medium">
                        {paymentTerms && paymentTerms.trim() !== '' 
                          ? paymentTerms 
                          : loadingRfqDetails
                            ? 'Loading...'
                            : rfqQuotations.length > 0 
                              ? 'N/A' 
                              : 'No quotations received yet'}
                      </p>
                      {rfqQuotations.length > 1 && paymentTerms && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Terms vary by quotation
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quotations List */}
                {rfqQuotations.length > 0 && (
                  <div className="border-t pt-4">
                    <h3 className="font-semibold mb-3">Received Quotations</h3>
                    <div className="space-y-3">
                      {rfqQuotations.map((quotation: any) => (
                        <Card key={quotation.id}>
                          <CardContent className="pt-4">
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-2">
                                  <p className="font-medium">{quotation.vendorName || quotation.vendor?.name || 'Vendor'}</p>
                                  <Badge variant={quotation.status === 'approved' ? 'default' : quotation.status === 'closed' ? 'secondary' : 'outline'}>
                                    {quotation.status || 'submitted'}
                                  </Badge>
                                </div>
                                <div className="grid grid-cols-3 gap-4 text-sm">
                                  <div>
                                    <p className="text-muted-foreground">Amount</p>
                                    <p className="font-medium">{formatAmount(quotation.total ?? quotation.price, quotation.currency)}</p>
                                  </div>
                                  <div>
                                    <p className="text-muted-foreground">Delivery Days</p>
                                    <p className="font-medium">
                                      {formatDays(quotation.deliveryDays)}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-muted-foreground">Payment Terms</p>
                                    <p className="font-medium">
                                      {displayString(quotation.paymentTerms)}
                                    </p>
                                  </div>
                                </div>
                              </div>
                              <div className="flex flex-col gap-2 ml-4">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedQuotation(quotation);
                                    handleViewQuotationDetails(quotation);
                                  }}
                                >
                                  <FileText className="h-4 w-4 mr-2" />
                                  View
                                </Button>
                                {quotation.status === 'submitted' && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={async () => {
                                      try {
                                        const response = await quotationApi.closeQuotation(quotation.id);
                                        if (response.success) {
                                          toast({
                                            title: "Quotation Closed",
                                            description: "The quotation has been closed.",
                                          });
                                          // Refresh quotations from context
                                          await refreshQuotations();
                                          // Re-fetch RFQ details to update quotations list
                                          const rfqDetailsResponse = await rfqApi.getById(selectedRFQ.id);
                                          if (rfqDetailsResponse.success && rfqDetailsResponse.data) {
                                            setRfqDetailsData(rfqDetailsResponse.data);
                                          }
                                          const quotationsResponse = await rfqApi.getQuotations(selectedRFQ.id);
                                          if (quotationsResponse.success && quotationsResponse.data?.quotations) {
                                            const formattedQuotations = quotationsResponse.data.quotations.map((item: any) => {
                                              const n = normalizeQuotation(item, selectedRFQ.id);
                                              return { ...n, delivery_days: n.deliveryDays, delivery_date: n.deliveryDate, payment_terms: n.paymentTerms, payment_terms_text: n.paymentTerms, total_amount: n.price, totalAmount: n.price, submitted_date: n.submittedAt, submittedDate: n.submittedAt, created_at: n.submittedAt, createdAt: n.submittedAt, validity_days: n.validityDays, warranty_period: n.warrantyPeriod };
                                            });
                                            setRfqDetailsQuotations(formattedQuotations);
                                          }
                                        } else {
                                          toast({
                                            title: "Error",
                                            description: response.error || "Failed to close quotation",
                                            variant: "destructive",
                                          });
                                        }
                                      } catch (error) {
                                        toast({
                                          title: "Error",
                                          description: "Failed to close quotation",
                                          variant: "destructive",
                                        });
                                      }
                                    }}
                                  >
                                    Close
                                  </Button>
                                )}
                                {quotation.status === 'closed' && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={async () => {
                                      try {
                                        const response = await quotationApi.reopenQuotation(quotation.id);
                                        if (response.success) {
                                          toast({
                                            title: "Quotation Reopened",
                                            description: "The quotation has been reopened.",
                                          });
                                          // Refresh quotations from context
                                          await refreshQuotations();
                                          // Re-fetch RFQ details to update quotations list
                                          const rfqDetailsResponse = await rfqApi.getById(selectedRFQ.id);
                                          if (rfqDetailsResponse.success && rfqDetailsResponse.data) {
                                            setRfqDetailsData(rfqDetailsResponse.data);
                                          }
                                          const quotationsResponse = await rfqApi.getQuotations(selectedRFQ.id);
                                          if (quotationsResponse.success && quotationsResponse.data?.quotations) {
                                            const formattedQuotations = quotationsResponse.data.quotations.map((item: any) => {
                                              const n = normalizeQuotation(item, selectedRFQ.id);
                                              return { ...n, delivery_days: n.deliveryDays, delivery_date: n.deliveryDate, payment_terms: n.paymentTerms, payment_terms_text: n.paymentTerms, total_amount: n.price, totalAmount: n.price, submitted_date: n.submittedAt, submittedDate: n.submittedAt, created_at: n.submittedAt, createdAt: n.submittedAt, validity_days: n.validityDays, warranty_period: n.warrantyPeriod };
                                            });
                                            setRfqDetailsQuotations(formattedQuotations);
                                          }
                                        } else {
                                          toast({
                                            title: "Error",
                                            description: response.error || "Failed to reopen quotation",
                                            variant: "destructive",
                                          });
                                        }
                                      } catch (error) {
                                        toast({
                                          title: "Error",
                                          description: "Failed to reopen quotation",
                                          variant: "destructive",
                                        });
                                      }
                                    }}
                                  >
                                    Reopen
                                  </Button>
                                )}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
};
