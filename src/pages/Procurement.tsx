import { Button } from "@/components/ui/button";
import {
  getDisplayId,
  getMrfApiId,
  collectMrfIdAliases,
  collectSrfIdAliases,
  resolveMrfInList,
  findMrfByAnyLinkId,
  matchesSrfQueryParam,
} from "@/utils/displayId";
import { getSrfRequesterDisplayName } from "@/utils/srfRequester";
import { getWorkflowStageLabel } from "@/utils/workflowStageLabels";
import {
  getSrfWorkflowState,
  isSrfPastSupplyChainDirectorForRfq,
} from "@/utils/srfWorkflow";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Plus,
  FileText,
  Package,
  ShoppingCart,
  Clock,
  CheckCircle2,
  XCircle,
  Download,
  Calendar,
  AlertCircle,
  Upload,
  Send,
  Loader2,
  RefreshCw,
  Trash2,
  Star,
  Pencil,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { useApp } from "@/contexts/AppContext";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { usePaginatedListQuery } from "@/hooks/usePaginatedListQuery";
import { useScmAppRefreshListener } from "@/hooks/useScmAppRefreshListener";
import { queryKeys } from "@/lib/queryKeys";
import { LIST_QUERY_OPTIONS } from "@/lib/queryOptions";
import { invalidateMrfLists, invalidatePoLists, optimisticallyRemoveMrfFromCache, afterPoDeleted } from "@/lib/invalidateScmCache";
import { QuickBooksSyncControl } from "@/components/quickbooks/QuickBooksSyncControl";
import { ListControls } from "@/components/dashboard/ListControls";
import { ServerPaginationBar } from "@/components/ui/ServerPaginationBar";
import { TableSkeleton } from "@/components/LoadingSkeleton";
import {
  applyListControls,
  defaultListControls,
  type ListControlsState,
} from "@/utils/listFilters";
import { StatCard } from "@/components/dashboard/StatCard";
import { Badge } from "@/components/ui/badge";
import { POGenerationDialog } from "@/components/POGenerationDialog";
import { CreatePOForm, ManualPOQuickStartDialog, UnlockSignedPoDialog } from "@/components/procurement";
import { LogisticsPoQueue } from "@/components/procurement/LogisticsPoQueue";
import type { TripPoPayload } from "@/types/trip-request";
import {
  Dialog as CreatePODialog,
  DialogContent as CreatePODialogContent,
  DialogHeader as CreatePODialogHeader,
  DialogTitle as CreatePODialogTitle,
} from "@/components/ui/dialog";
import { PullToRefresh } from "@/components/PullToRefresh";
import { DashboardAlerts } from "@/components/DashboardAlerts";
import { RFQManagement } from "@/components/RFQManagement";
import { useTableExport } from "@/hooks/useTableExport";
import { TableExportMenu } from "@/components/export/TableExportMenu";
import {
  MRF_EXPORT_COLUMNS,
  PO_EXPORT_COLUMNS,
  SRF_EXPORT_COLUMNS,
} from "@/config/tableExportPresets";
import { MRFProgressTracker } from "@/components/MRFProgressTracker";
import { SRFDetailPanel } from "@/components/SRFDetailPanel";
import { LineItemPnLSection } from "@/components/LineItemPnLSection";
import { AttachmentList } from "@/components/attachments/AttachmentList";
import VendorRegistrationsList from "@/components/VendorRegistrationsList";
import GRNCompletionDialog from "@/components/GRNCompletionDialog";
import ProcurementDocumentsPanel from "@/components/procurement/ProcurementDocumentsPanel";
import { VendorInvoiceOnBehalfCard } from "@/components/procurement/VendorInvoiceOnBehalfCard";
import WorkflowGatesPanel from "@/components/procurement/WorkflowGatesPanel";
import { MrfBulkActionsBar, MrfSelectCheckbox } from "@/components/procurement/MrfBulkActionsBar";
import DeliveryConfirmationPanel from "@/components/procurement/DeliveryConfirmationPanel";
import MrfFinanceSyncSection from "@/components/procurement/MrfFinanceSyncSection";
import { getPendingVendorRegistrations } from "@/services/pendingVendorRegistrations";
import { API_ORIGIN } from "@/config/api";

import type { MRFRequest, SRFRequest } from "@/contexts/AppContext";
import {
  dashboardApi,
  dashboardKpiApi,
  mrfApi,
  grnApi,
  rfqApi,
  quotationApi,
  vendorApi,
  poApi,
  srfApi,
  tripRequestApi,
} from "@/services/api";
import { procurementApi } from "@/services/procurementApi";
import {
  normalizeQuotation,
  displayNumeric,
  displayString,
  formatDays,
  formatAmount,
} from "@/utils/normalizeQuotation";
import type { VendorRegistration, MRF, RFQ } from "@/types";
import { OneDriveLink } from "@/components/OneDriveLink";
import { formatMRFDate, formatDateLagos } from "@/utils/dateUtils";
import { normalizeAttachments } from "@/utils/attachments";
import {
  isPORevisionRequired,
  getRejectionReason,
  getEffectivePoNumber,
  hasEffectivePoIdentity,
  isPoSignedLocked,
  isPoPendingRevision,
  canUnlockSignedPo,
} from "@/utils/poHelpers";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { getScmRole, formatScmRoleLabel } from "@/utils/scmRole";
import { isProcurementOperator, resolveProcurementOverviewMode } from "@/utils/procurementAccess";
import { formatMrfAmount, formatPoAmount, mrfCurrency } from "@/utils/currency";
import {
  canViewProcurementDocuments,
  isProcurementDocumentsReadOnly,
} from "@/utils/procurementDocumentsAccess";
import type { ProcurementManagerDashboardPayload } from "@/utils/normalizeProcurementDashboard";

function convertSrfToPseudoMrfRequest(srf: SRFRequest): MRFRequest {
  return {
    id: getDisplayId(srf) || String(srf.id),
    title: srf.title,
    category: srf.serviceType || "Services",
    description: srf.description,
    quantity: "1",
    estimatedCost: srf.estimatedCost,
    urgency: srf.urgency,
    justification: srf.justification,
    status: srf.status,
    date: srf.date,
    requester: getSrfRequesterDisplayName(srf),
    department: srf.department,
    currentStage: srf.currentStage as MRFRequest["currentStage"],
  };
}

const Procurement = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    srfRequests,
    purchaseOrders,
    mrns,
    updateMRN,
    convertMRNToMRF,
    addPO,
    refreshSRFs,
    rfqs,
    quotations,
    refreshRFQs,
    refreshQuotations,
  } = useApp();
  const { user } = useAuth();
  const { toast } = useToast();
  const scmRole = getScmRole(user);
  const [procurementDashboard, setProcurementDashboard] =
    useState<ProcurementManagerDashboardPayload | null>(null);
  const [procurementDashboardLoading, setProcurementDashboardLoading] =
    useState(true);
  const procurementAccess = useMemo(
    () => resolveProcurementOverviewMode(scmRole, procurementDashboard),
    [scmRole, procurementDashboard],
  );
  const {
    isOverviewOnly: isLogisticsOverviewOnly,
    readOnly: isProcurementReadOnly,
  } = procurementAccess;

  const queryClient = useQueryClient();

  // MRF requests — cached paginated list (instant revisit within stale window)
  const [poGenerating, setPoGenerating] = useState(false);
  /**
   * Tracks which MRFs have an in-flight "Download PO" request so we can
   * disable the individual button, swap its label for "Downloading…" and
   * show a spinner. Keyed by MRF id / formatted id (whichever the row
   * exposes).
   */
  const [downloadingPOIds, setDownloadingPOIds] = useState<Set<string>>(
    () => new Set(),
  );

  const [poDialogOpen, setPODialogOpen] = useState(false);
  const [selectedMRFForPO, setSelectedMRFForPO] = useState<MRFRequest | null>(
    null,
  );
  const [grnCompletionDialogOpen, setGrnCompletionDialogOpen] = useState(false);
  const [selectedMRFForGRN, setSelectedMRFForGRN] = useState<MRF | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [mrfToDelete, setMrfToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletePODialogOpen, setDeletePODialogOpen] = useState(false);
  const [selectedMRFForPODelete, setSelectedMRFForPODelete] =
    useState<MRF | null>(null);
  const [isDeletingPO, setIsDeletingPO] = useState(false);
  const [discardDraftDialogOpen, setDiscardDraftDialogOpen] = useState(false);
  const [selectedMRFForDraftDiscard, setSelectedMRFForDraftDiscard] =
    useState<MRF | null>(null);
  const [isDiscardingDraft, setIsDiscardingDraft] = useState(false);
  const [platformKpis, setPlatformKpis] = useState<import("@/types").DashboardKPIs | null>(null);
  const [mrfDetailsDialogOpen, setMrfDetailsDialogOpen] = useState(false);
  const [selectedMRFForDetails, setSelectedMRFForDetails] =
    useState<MRF | null>(null);
  const [mrfFullDetails, setMrfFullDetails] = useState<any | null>(null);
  const [loadingFullDetails, setLoadingFullDetails] = useState(false);
  const [loadingQuotations, setLoadingQuotations] = useState(false);
  const [mrfDetailDocs, setMrfDetailDocs] = useState<import("@/types/procurement-documents").ProcurementDocumentsResponse | null>(null);

  // SRF Details Dialog
  const [srfDetailsDialogOpen, setSRFDetailsDialogOpen] = useState(false);
  const [selectedSRFForDetails, setSelectedSRFForDetails] =
    useState<any | null>(null);

  // New PO Generator (two-section form with price comparison)
  const [createPOOpen, setCreatePOOpen] = useState(false);
  const [createPOMrfId, setCreatePOMrfId] = useState<string | null>(null);
  /** True when Create PO was opened from Purchase Orders tab → manual MRF (sends fast_track on generate-po). */
  const [createPOFastTrack, setCreatePOFastTrack] = useState(false);
  /** True when opening PO generator without an RFQ (manual PO or MRF overview no-RFQ path). */
  const [createPOAllowMissingRfq, setCreatePOAllowMissingRfq] = useState(false);
  const [createPOEditMode, setCreatePOEditMode] = useState(false);
  const [createPORevisionMode, setCreatePORevisionMode] = useState(false);
  const [unlockSignedPo, setUnlockSignedPo] = useState<MRF | null>(null);
  const [unlockingSignedPo, setUnlockingSignedPo] = useState(false);
  const [manualPOOpen, setManualPOOpen] = useState(false);
  /** RFQ dialog opened from MRF row vs SRF row (affects `rfqApi.create` payload). */
  const [rfqCreateSource, setRfqCreateSource] = useState<"mrf" | "srf">("mrf");

  /** "Select & Send for Approval" — collect justification before RFQ + MRF/SRF calls */
  const [vendorSelectionDialogOpen, setVendorSelectionDialogOpen] =
    useState(false);
  const [vendorSelectionTarget, setVendorSelectionTarget] = useState<
    | {
      kind: "mrf";
      request: MRFRequest;
      rfq: RFQ;
      quotation: Record<string, unknown>;
    }
    | {
      kind: "srf";
      request: SRFRequest;
      rfq: RFQ;
      quotation: Record<string, unknown>;
    }
    | null
  >(null);
  const [vendorSelectionReason, setVendorSelectionReason] = useState("");
  const [vendorSelectionSubmitting, setVendorSelectionSubmitting] =
    useState(false);

  // Vendor registrations from dashboard API
  const [vendorRegistrations, setVendorRegistrations] = useState<
    VendorRegistration[]
  >([]);
  const [vendorRegistrationsLoading, setVendorRegistrationsLoading] =
    useState(true);

  // List controls for MRF / SRF / PO tabs (search / status / date-range / sort).
  // Plain useState => persists while on the page, resets on navigate away.
  const [mrfControls, setMrfControls] = useState<ListControlsState>(
    defaultListControls,
  );
  const [selectedMrfIds, setSelectedMrfIds] = useState<string[]>([]);
  const [srfControls, setSrfControls] = useState<ListControlsState>(
    defaultListControls,
  );
  const [poControls, setPoControls] = useState<ListControlsState>(
    defaultListControls,
  );
  const [mrfPage, setMrfPage] = useState(1);
  const [poPage, setPoPage] = useState(1);

  const vendorFromState = (location.state as any)?.vendor as string | undefined;
  const vendorIdFromState = (location.state as any)?.vendorId as string | number | undefined;
  const poLifecycleFromState = (location.state as any)?.poLifecycle as string | undefined;
  const vendorFromQuery = searchParams.get("vendor") || undefined;
  const vendorIdFromQuery = searchParams.get("vendor_id") || searchParams.get("vendorId") || undefined;
  const vendorFilter = vendorFromState || vendorFromQuery || undefined;
  const vendorIdFilter = vendorIdFromState ?? vendorIdFromQuery ?? undefined;

  const [tab, setTab] = useState<string>(vendorFilter ? "po" : "mrf");

  /** Logistics trip → PO handoff: payload is fetched, then a backing MRF is created. */
  const [preparingTripPoId, setPreparingTripPoId] = useState<string | null>(null);
  const [logisticsPoPayload, setLogisticsPoPayload] = useState<TripPoPayload | null>(null);

  const startLogisticsPo = async (tripId: string) => {
    setPreparingTripPoId(tripId);
    try {
      const res = await tripRequestApi.getPoPayload(tripId);
      if (!res.success || !res.data) {
        toast({
          title: "Could not load trip PO details",
          description: res.error || "The trip has no approved quotations yet.",
          variant: "destructive",
        });
        return;
      }
      setLogisticsPoPayload(res.data);
      setManualPOOpen(true);
    } finally {
      setPreparingTripPoId(null);
    }
  };

  const [mrfSearchDebounced, setMrfSearchDebounced] = useState("");
  const [poSearchDebounced, setPoSearchDebounced] = useState("");
  const prevMrfSearchDebounced = useRef(mrfSearchDebounced);

  const mrfListParams = useMemo(
    () => {
      const status = mrfControls.status;
      const isActiveDefault = !status || status === "all";
      return {
        page: mrfPage,
        per_page: 25,
        search: mrfSearchDebounced || undefined,
        status:
          !isActiveDefault && status !== "completed"
            ? status
            : status === "completed"
              ? "completed"
              : undefined,
        lifecycle: isActiveDefault
          ? "active"
          : status === "completed"
            ? "historical"
            : undefined,
        date_from: mrfControls.dateFrom || undefined,
        date_to: mrfControls.dateTo || undefined,
        sort: mrfControls.sort,
      };
    },
    [
      mrfPage,
      mrfSearchDebounced,
      mrfControls.status,
      mrfControls.dateFrom,
      mrfControls.dateTo,
      mrfControls.sort,
    ],
  );

  const {
    items: mrfRequests,
    pagination: mrfPagination,
    isLoading: mrfLoading,
    isError: mrfListError,
    error: mrfListErrorDetails,
    refetch: refetchMrfList,
  } = usePaginatedListQuery<MRF>({
    queryKey: queryKeys.mrfs.list(mrfListParams),
    queryFn: () => mrfApi.list(mrfListParams),
    ...LIST_QUERY_OPTIONS,
    enabled: tab === "mrf" || tab === "all-mrfs",
  });

  const fetchMRFs = useCallback(async () => {
    await refetchMrfList();
  }, [refetchMrfList]);

  useEffect(() => {
    const handle = window.setTimeout(
      () => setMrfSearchDebounced(mrfControls.search),
      300,
    );
    return () => window.clearTimeout(handle);
  }, [mrfControls.search]);

  useEffect(() => {
    const handle = window.setTimeout(
      () => setPoSearchDebounced(poControls.search),
      300,
    );
    return () => window.clearTimeout(handle);
  }, [poControls.search]);

  const [srfSearchDebounced, setSrfSearchDebounced] = useState("");
  const [srfPage, setSrfPage] = useState(1);

  useEffect(() => {
    const handle = window.setTimeout(
      () => setSrfSearchDebounced(srfControls.search),
      300,
    );
    return () => window.clearTimeout(handle);
  }, [srfControls.search]);

  const handleMrfControlsChange = useCallback(
    (next: ListControlsState) => {
      const filtersChanged =
        next.status !== mrfControls.status ||
        next.dateFrom !== mrfControls.dateFrom ||
        next.dateTo !== mrfControls.dateTo ||
        next.sort !== mrfControls.sort;
      setMrfControls(next);
      if (filtersChanged) setMrfPage(1);
    },
    [mrfControls],
  );

  const handlePoControlsChange = useCallback(
    (next: ListControlsState) => {
      const filtersChanged =
        next.status !== poControls.status ||
        next.dateFrom !== poControls.dateFrom ||
        next.dateTo !== poControls.dateTo ||
        next.sort !== poControls.sort;
      setPoControls(next);
      if (filtersChanged) setPoPage(1);
    },
    [poControls],
  );

  const handleSrfControlsChange = useCallback(
    (next: ListControlsState) => {
      const filtersChanged =
        next.status !== srfControls.status ||
        next.dateFrom !== srfControls.dateFrom ||
        next.dateTo !== srfControls.dateTo ||
        next.sort !== srfControls.sort;
      setSrfControls(next);
      if (filtersChanged) setSrfPage(1);
    },
    [srfControls],
  );

  const srfListParams = useMemo(
    () => ({
      page: srfPage,
      per_page: 25,
      search: srfSearchDebounced || undefined,
      date_from: srfControls.dateFrom || undefined,
      date_to: srfControls.dateTo || undefined,
      sort: srfControls.sort,
      include_line_items: false as const,
    }),
    [
      srfPage,
      srfSearchDebounced,
      srfControls.dateFrom,
      srfControls.dateTo,
      srfControls.sort,
    ],
  );

  const {
    items: srfListItems,
    pagination: srfPagination,
    isLoading: srfListLoading,
    refetch: refetchSrfList,
  } = usePaginatedListQuery<import("@/types").SRF>({
    queryKey: queryKeys.srfs.list(srfListParams),
    queryFn: () => srfApi.list(srfListParams),
    ...LIST_QUERY_OPTIONS,
    enabled: tab === "srf",
  });

  const mrfHasActiveFilters =
    mrfControls.status !== "all" ||
    Boolean(mrfSearchDebounced) ||
    Boolean(mrfControls.dateFrom) ||
    Boolean(mrfControls.dateTo);

  const fetchMrfExportPage = useCallback(
    async (page: number, perPage: number) => {
      const response = await mrfApi.list({
        page,
        per_page: perPage,
        search: mrfSearchDebounced || undefined,
        status: mrfControls.status !== "all" ? mrfControls.status : undefined,
        date_from: mrfControls.dateFrom || undefined,
        date_to: mrfControls.dateTo || undefined,
        sort: mrfControls.sort,
      });
      if (!response.success || !response.data) return { items: [] as MRF[] };
      return { items: response.data.items, pagination: response.data.pagination };
    },
    [mrfSearchDebounced, mrfControls],
  );

  const mrfTableExport = useTableExport({
    filenamePrefix: "MRF_List",
    columns: MRF_EXPORT_COLUMNS,
    fetchPage: fetchMrfExportPage,
    hasActiveFilters: mrfHasActiveFilters,
  });

  const poHasActiveFilters =
    poControls.status !== "all" ||
    Boolean(poSearchDebounced) ||
    Boolean(poControls.dateFrom) ||
    Boolean(poControls.dateTo);

  const fetchPoExportPage = useCallback(
    async (page: number, perPage: number) => {
      const response = await mrfApi.list({
        page,
        per_page: perPage,
        po_list: true,
        search: poSearchDebounced || undefined,
        status: poControls.status !== "all" ? poControls.status : undefined,
        date_from: poControls.dateFrom || undefined,
        date_to: poControls.dateTo || undefined,
        sort: poControls.sort,
      });
      if (!response.success || !response.data) return { items: [] as MRF[] };
      return { items: response.data.items, pagination: response.data.pagination };
    },
    [poSearchDebounced, poControls],
  );

  const poTableExport = useTableExport({
    filenamePrefix: "Purchase_Orders",
    columns: PO_EXPORT_COLUMNS,
    fetchPage: fetchPoExportPage,
    hasActiveFilters: poHasActiveFilters,
  });

  const srfHasActiveFilters =
    srfControls.status !== "all" ||
    Boolean(srfControls.search) ||
    Boolean(srfControls.dateFrom) ||
    Boolean(srfControls.dateTo);

  const fetchSrfExportPage = useCallback(
    async (page: number, perPage: number) => {
      const response = await srfApi.list({
        page,
        per_page: perPage,
        search: srfSearchDebounced || undefined,
        status: srfControls.status !== "all" ? srfControls.status : undefined,
        date_from: srfControls.dateFrom || undefined,
        date_to: srfControls.dateTo || undefined,
        sort: srfControls.sort,
      });
      if (!response.success || !response.data) {
        return { items: [] as import("@/types").SRF[] };
      }
      return {
        items: response.data.items,
        pagination: response.data.pagination,
      };
    },
    [srfSearchDebounced, srfControls],
  );

  const srfTableExport = useTableExport({
    filenamePrefix: "Service_Requests",
    columns: SRF_EXPORT_COLUMNS,
    fetchPage: fetchSrfExportPage,
    hasActiveFilters: srfHasActiveFilters,
  });

  const refreshProcurementRfqs = useCallback(async () => {
    const list =
      tab === "rfq"
        ? ((await refreshRFQs()) ?? rfqs)
        : rfqs;
    await refreshQuotations((list ?? []).slice(0, 10));
  }, [refreshQuotations, refreshRFQs, rfqs, tab]);

  /** RFQ linked to this MRF — match any alias so RFQ rows keyed by formatted_id still resolve. */
  const getRFQForMRF = (mrf: MRF | MRFRequest | null | undefined) => {
    if (!mrf) return null;
    const ids = new Set(collectMrfIdAliases(mrf));
    if (ids.size === 0) return null;
    return (
      rfqs.find((rfq) => {
        const link = rfq.mrfId ?? (rfq as { mrf_id?: string }).mrf_id;
        return link != null && ids.has(String(link));
      }) ?? null
    );
  };

  const getQuotationsForMRF = (mrf: MRF | MRFRequest | null | undefined) => {
    if (!mrf) return [];
    const ids = new Set(collectMrfIdAliases(mrf));
    const mrfRfqs = rfqs.filter((rfq) => {
      const link = rfq.mrfId ?? (rfq as { mrf_id?: string }).mrf_id;
      return link != null && ids.has(String(link));
    });
    if (mrfRfqs.length === 0) return [];

    const mrfQuotations: any[] = [];
    mrfRfqs.forEach((rfq) => {
      const rfqQuotations = quotations.filter(
        (q) =>
          q.rfqId === rfq.id ||
          (q as any).rfq_id === rfq.id ||
          String((q as any).rfq_id) === String(rfq.id) ||
          q.rfqId === rfq.id,
      );
      mrfQuotations.push(...rfqQuotations);
    });
    return mrfQuotations;
  };

  const getRFQForSRF = (srf: SRFRequest | null | undefined) => {
    if (!srf) return null;
    const ids = new Set(collectSrfIdAliases(srf));
    if (ids.size === 0) return null;
    return (
      rfqs.find((rfq) => {
        const link = (rfq as { srf_id?: string }).srf_id ?? (rfq as { srfId?: string }).srfId;
        return link != null && ids.has(String(link));
      }) ?? null
    );
  };

  const getQuotationsForSRF = (srf: SRFRequest | null | undefined) => {
    if (!srf) return [];
    const ids = new Set(collectSrfIdAliases(srf));
    const srfRfqs = rfqs.filter((rfq) => {
      const link = (rfq as { srf_id?: string }).srf_id ?? (rfq as { srfId?: string }).srfId;
      return link != null && ids.has(String(link));
    });
    if (srfRfqs.length === 0) return [];
    const out: any[] = [];
    srfRfqs.forEach((rfq) => {
      const qs = quotations.filter(
        (q) =>
          q.rfqId === rfq.id ||
          (q as any).rfq_id === rfq.id ||
          String((q as any).rfq_id) === String(rfq.id),
      );
      out.push(...qs);
    });
    return out;
  };

  useEffect(() => {
    if (tab !== "rfq") return;
    void refreshProcurementRfqs();
  }, [tab, refreshProcurementRfqs]);

  useEffect(() => {
    if (prevMrfSearchDebounced.current === mrfSearchDebounced) return;
    prevMrfSearchDebounced.current = mrfSearchDebounced;
    setMrfPage(1);
  }, [mrfSearchDebounced]);

  useEffect(() => {
    setPoPage(1);
  }, [poSearchDebounced]);

  useEffect(() => {
    let cancelled = false;
    const loadDashboard = async () => {
      setProcurementDashboardLoading(true);
      try {
        const res = await dashboardApi.getProcurementManagerDashboard();
        if (!cancelled && res.success && res.data) {
          setProcurementDashboard(res.data);
          if (res.data.kpis) setPlatformKpis(res.data.kpis);
        }
      } catch {
        // Non-fatal — fall back to role-based overview flags and KPI endpoint
      } finally {
        if (!cancelled) setProcurementDashboardLoading(false);
      }
    };
    void loadDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (procurementDashboard?.kpis) return;
    dashboardKpiApi.getKpis().then((res) => {
      if (res.success && res.data?.kpis) setPlatformKpis(res.data.kpis);
    });
  }, [procurementDashboard?.kpis]);

  // Helper functions for MRF field access (handles both camelCase and snake_case)
  const getMRFEstimatedCost = (mrf: MRF) =>
    String(mrf.estimated_cost || mrf.estimatedCost || "0");
  const getMRFRequester = (mrf: MRF) =>
    mrf.requester_name || mrf.requester || "Unknown";
  const getMRFDate = (mrf: MRF) => mrf.created_at || mrf.date || "";
  const getMRFStage = (mrf: MRF) =>
    (mrf.current_stage || mrf.currentStage || "").toLowerCase();

  const getMRFPOUrl = (mrf: MRF) => mrf.unsigned_po_url || mrf.unsignedPOUrl;
  const getMRFRejectionReason = (mrf: MRF) =>
    mrf.po_rejection_reason || mrf.poRejectionReason;
  const getMRFPONumber = (mrf: MRF) => getEffectivePoNumber(mrf) || "";
  const getMRFPOVersion = (mrf: MRF) => mrf.po_version || mrf.poVersion || 1;
  const getMRFPOShareUrl = (mrf: MRF) =>
    mrf.unsigned_po_share_url || mrf.unsignedPOShareUrl || getMRFPOUrl(mrf);
  const getMRFSignedPOShareUrl = (mrf: MRF) =>
    mrf.signed_po_share_url ||
    mrf.signedPOShareUrl ||
    mrf.signed_po_url ||
    mrf.signedPOUrl;
  const getMRFPFIUrl = (mrf: MRF) => {
    // Check all possible document URL fields
    return (
      (mrf as any).invoice_onedrive_url ||
      (mrf as any).invoiceOneDriveUrl ||
      mrf.pfi_share_url ||
      mrf.pfiShareUrl ||
      mrf.pfi_url ||
      mrf.pfiUrl ||
      (mrf as any).invoice_url ||
      (mrf as any).invoiceUrl
    );
  };

  // Handle PFI/Invoice download
  const handleDownloadPFI = (mrf: MRF) => {
    const pfiUrl = getMRFPFIUrl(mrf);
    if (pfiUrl) {
      if (pfiUrl.startsWith("http")) {
        window.open(pfiUrl, "_blank");
      } else {
        window.open(`${API_ORIGIN}/${pfiUrl.replace(/^\//, '')}`, "_blank");
      }
    } else {
      toast({
        title: "Invoice Not Available",
        description: "Invoice/PFI document is not available",
        variant: "destructive",
      });
    }
  };

  // Convert MRF (API type) to MRFRequest (UI component type)
  const convertToMRFRequest = (mrf: MRF): MRFRequest => ({
    id: getMrfApiId(mrf) || String(mrf.id ?? ""),
    title: mrf.title,
    category: mrf.category,
    description: mrf.description,
    quantity: String(mrf.quantity),
    estimatedCost: getMRFEstimatedCost(mrf),
    urgency: String(mrf.urgency).toLowerCase() as any,
    justification: mrf.justification,
    status: mrf.status,
    date: getMRFDate(mrf),
    requester: getMRFRequester(mrf),
    department: mrf.department,
    currentStage: getMRFStage(mrf) as any,
    approvalHistory: (mrf.approval_history || mrf.approvalHistory || []) as any,
    rejectionReason: mrf.rejection_reason || mrf.rejectionReason,
    isResubmission: mrf.is_resubmission || mrf.isResubmission,
    poNumber: getMRFPONumber(mrf),
    unsignedPOUrl: getMRFPOUrl(mrf),
    signedPOUrl: mrf.signed_po_url || mrf.signedPOUrl,
    executiveComments: mrf.executive_remarks || mrf.executiveComments,
    chairmanComments: mrf.chairman_remarks || mrf.chairmanComments,
    supplyChainComments: mrf.supplyChainComments,
    poRejectionReason: getMRFRejectionReason(mrf),
    poVersion: getMRFPOVersion(mrf),
  });

  // Get workflow state helper
  const getWorkflowState = (mrf: MRF) => {
    return (mrf.workflow_state || mrf.workflowState || "").toLowerCase();
  };

  /** Primary status line for list badges — maps fast-track / SCD-signature workflow to clear copy. */
  const getMRFStatusBadgeText = (mrf: MRF | MRFRequest): string => {
    const wf = getWorkflowState(mrf as MRF);
    const raw = String((mrf as MRF).status ?? "").trim();
    const norm = (wf || raw).toLowerCase().replace(/[\s-]+/g, "_");
    if (norm === "awaiting_scd_signature" || norm === "pending_scd_signature") return "SCD signature pending";
    if (norm === "pending_revision") return "Pending revision";
    if (raw) return raw;
    if (wf) return wf;
    return "Pending";
  };

  const getMRFContractType = useCallback((mrf: MRF): string => {
    const ct =
      (mrf as MRF & { contract_type?: string; contractType?: string }).contract_type ||
      (mrf as MRF & { contractType?: string }).contractType ||
      "";
    return typeof ct === "string" ? ct : String(ct || "");
  }, []);

  const isEmeraldContract = useCallback(
    (mrf: MRF): boolean => getMRFContractType(mrf).toLowerCase().includes("emerald"),
    [getMRFContractType],
  );

  const confirmVendorSelectionSend = useCallback(async () => {
    const reason = vendorSelectionReason.trim();
    if (reason.length < 10) {
      toast({
        title: "Reason for selection required",
        description:
          "Enter at least 10 characters explaining why this vendor was chosen (stored with the price comparison).",
        variant: "destructive",
      });
      return;
    }
    const t = vendorSelectionTarget;
    if (!t) return;
    const { kind, request, rfq, quotation } = t;
    const qid = String(quotation.id ?? "");
    const vid =
      String(quotation.vendorId ?? "") ||
      String((quotation as { vendor_id?: string }).vendor_id ?? "");
    if (!qid || !vid) {
      toast({
        title: "Error",
        description: "Missing quotation or vendor id.",
        variant: "destructive",
      });
      return;
    }
    setVendorSelectionSubmitting(true);
    try {
      const selectResponse = await rfqApi.selectVendor(rfq.id, qid, reason);
      if (!selectResponse.success) {
        toast({
          title: "Error",
          description: selectResponse.error || "Failed to select quotation",
          variant: "destructive",
        });
        return;
      }
      const apiId =
        kind === "mrf"
          ? getMrfApiId(request as unknown as MRF)
          : getDisplayId(request as SRFRequest) ||
          String((request as SRFRequest).id);
      const sendResponse =
        kind === "mrf"
          ? await mrfApi.sendVendorForApproval(apiId, vid, qid, reason)
          : await srfApi.sendVendorForApproval(String(apiId), vid, qid, reason);
      if (sendResponse.success) {
        toast({
          title: "Quotation Selected",
          description:
            "Vendor quotation has been selected and sent to Supply Chain Director for approval.",
        });
        setVendorSelectionDialogOpen(false);
        setVendorSelectionTarget(null);
        setVendorSelectionReason("");
        await fetchMRFs();
        await refreshProcurementRfqs();
        if (kind === "srf") await refreshSRFs();
        return;
      }
      let errorMessage =
        sendResponse.error || "Failed to send quotation for approval";
      if (kind === "mrf") {
        const isEmerald = isEmeraldContract(request as unknown as MRF);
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
      } else {
        if (
          errorMessage.includes("workflow state") ||
          errorMessage.includes("not in")
        ) {
          errorMessage =
            "The SRF workflow state is not valid for sending vendor for approval. Please ensure the SRF is in the correct stage.";
        }
      }
      toast({
        title: "Approval Request Failed",
        description: errorMessage,
        variant: "destructive",
      });
    } catch {
      toast({
        title: "Error",
        description: "Failed to process quotation selection",
        variant: "destructive",
      });
    } finally {
      setVendorSelectionSubmitting(false);
    }
  }, [
    vendorSelectionReason,
    vendorSelectionTarget,
    toast,
    fetchMRFs,
    refreshProcurementRfqs,
    refreshSRFs,
    isEmeraldContract,
  ]);

  // Helper to check if Supply Chain Director has approved (either initial MRF approval or vendor selection approval)
  const isSupplyChainApproved = (mrf: MRF): boolean => {
    const workflowState = getWorkflowState(mrf);
    const status = (mrf.status || "").toLowerCase();

    // CRITICAL FIX: Check for initial SCD approval first (this was missing!)
    // Backend sets workflow_state = "supply_chain_director_approved" after initial MRF approval
    if (workflowState === "supply_chain_director_approved") {
      return true;
    }

    // Check if direct SCD approval fields are populated (backend returns these after approval)
    const scdApprovedBy =
      (mrf as any).scd_approved_by || (mrf as any).scdApprovedBy;
    if (scdApprovedBy) {
      return true;
    }

    // Check if workflow state indicates vendor selection approval by SCD
    if (
      workflowState === "pending_po_upload" ||
      workflowState === "vendor_approved" ||
      workflowState === "invoice_approved"
    ) {
      return true;
    }

    // Check status for SCD approval indicators
    const statusLower = status.replace(/_/g, " "); // Convert underscores to spaces for comparison
    if (
      statusLower.includes("vendor approved") ||
      statusLower.includes("supply chain approved") ||
      statusLower.includes("pending po upload") ||
      status === "pending_po_upload"
    ) {
      // Also check exact match with underscores
      return true;
    }

    // Check approval history for Supply Chain Director approval
    const approvalHistory = mrf.approval_history || mrf.approvalHistory || [];
    const hasSCDApproval = approvalHistory.some(
      (entry: any) =>
        entry.action === "approved" &&
        (entry.role === "supply_chain" ||
          entry.approved_by_role === "supply_chain" ||
          entry.stage === "supply_chain" ||
          entry.role === "supply chain director" ||
          entry.approved_by_role === "supply chain director"),
    );

    return hasSCDApproval;
  };

  // Helper to check if MRF is Executive-approved
  const isExecutiveApproved = (mrf: MRF): boolean => {
    // Check explicit approval flag (set by backend after executive approval)
    if (mrf.executive_approved === true) {
      return true;
    }

    // Check status string
    const status = (mrf.status || "").toLowerCase();
    if (
      status.includes("approved by executive") ||
      status.includes("executive approved")
    ) {
      return true;
    }

    // Check approval history for executive approval
    const approvalHistory = mrf.approval_history || mrf.approvalHistory || [];
    const hasExecutiveApproval = approvalHistory.some(
      (entry: any) =>
        entry.action === "approved" &&
        (entry.role === "executive" ||
          entry.approved_by_role === "executive" ||
          entry.stage === "executive_review"),
    );

    if (hasExecutiveApproval) {
      return true;
    }

    // After executive approval (for items <= 1M), backend sets:
    // - status = 'procurement'
    // - current_stage = 'procurement'
    // - executive_approved = true
    // So if stage is "procurement" and status is "procurement" (not "pending"), it's executive-approved
    const stage = getMRFStage(mrf);
    const statusLower = (mrf.status || "").toLowerCase();

    if (
      (stage === "procurement" || stage === "procurement_review") &&
      statusLower === "procurement"
    ) {
      return true;
    }

    if (
      statusLower === "procurement" &&
      (stage === "procurement" || stage === "procurement_review")
    ) {
      return true;
    }

    return false;
  };

  // Non-Emerald contracts: Supply Chain Director gives the FIRST approval,
  // after which the request is routed to Procurement for RFQ/quote sourcing.
  const isSupplyChainDirectorInitialApproved = (mrf: MRF): boolean => {
    const stage = getMRFStage(mrf);
    const workflowState = getWorkflowState(mrf);

    // Check for explicit SCD initial approval field from backend
    const scdApprovedBy =
      (mrf as any).scd_approved_by || (mrf as any).scdApprovedBy;
    if (scdApprovedBy) {
      return true;
    }

    // Check if workflow state indicates SCD initial approval
    if (workflowState === "supply_chain_director_approved") {
      return true;
    }

    // At procurement/procurement_review stage, check approval history for SCD initial approval
    if (stage === "procurement" || stage === "procurement_review") {
      // Check if there's ANY SCD approval in history (initial approval)
      const approvalHistory = mrf.approval_history || mrf.approvalHistory || [];
      const hasSCDApproval = approvalHistory.some(
        (entry: any) =>
          entry.action === "approved" &&
          (entry.role === "supply_chain" ||
            entry.approved_by_role === "supply_chain" ||
            entry.stage === "supply_chain" ||
            entry.role === "supply chain director" ||
            entry.approved_by_role === "supply chain director"),
      );
      return hasSCDApproval;
    }

    return false;
  };

  const isInitialApprovalApproved = (mrf: MRF): boolean => {
    return isEmeraldContract(mrf)
      ? isExecutiveApproved(mrf)
      : isSupplyChainDirectorInitialApproved(mrf);
  };

  const getInitialApprovalApproverName = (mrf: MRF): string => {
    return isEmeraldContract(mrf) ? "Executive" : "Supply Chain Director";
  };

  // POs rejected by Supply Chain Director
  const rejectedPOs = useMemo(() => {
    return mrfRequests.filter((mrf) => {
      const stage = getMRFStage(mrf);
      const status = (mrf.status || "").toLowerCase();
      const rejectionReason = getMRFRejectionReason(mrf);
      const needsRevision = isPORevisionRequired(mrf);

      return (
        stage === "procurement" &&
        ((status.includes("rejected") && rejectionReason) || needsRevision)
      );
    });
  }, [mrfRequests]);

  // Filter MRFs that need GRN completion
  const grnRequestedMRFs = useMemo(() => {
    return mrfRequests.filter((mrf) => {
      const workflowState = getWorkflowState(mrf);
      const grnRequested = mrf.grn_requested || mrf.grnRequested;
      const grnCompleted = mrf.grn_completed || mrf.grnCompleted;
      return workflowState === "grn_requested" && grnRequested && !grnCompleted;
    });
  }, [mrfRequests]);

  const srfDeepLinkHandled = useRef<string>("");
  const mrfDeepLinkHandled = useRef<string>("");
  const poDeepLinkHandled = useRef<string>("");
  const vendorDeepLinkHandled = useRef<string>("");

  const poListParams = useMemo(
    () => {
      const status = poControls.status;
      // Default "all" = active/ongoing only (completed POs live under Completed / historical).
      const isActiveDefault = !status || status === "all";
      return {
        page: poPage,
        per_page: 25,
        po_list: true as const,
        search: poSearchDebounced || undefined,
        vendor_id: vendorIdFilter != null && String(vendorIdFilter) !== ""
          ? String(vendorIdFilter)
          : undefined,
        status:
          !isActiveDefault && status !== "include_all"
            ? status
            : undefined,
        lifecycle: isActiveDefault
          ? "active"
          : status === "include_all"
            ? "all"
            : undefined,
        date_from: poControls.dateFrom || undefined,
        date_to: poControls.dateTo || undefined,
        sort: poControls.sort,
      };
    },
    [
      poPage,
      poSearchDebounced,
      vendorIdFilter,
      poControls.status,
      poControls.dateFrom,
      poControls.dateTo,
      poControls.sort,
    ],
  );

  const {
    items: poListItems,
    pagination: poPagination,
    isLoading: poListLoading,
    isError: poListError,
    error: poListErrorDetails,
    refetch: refetchPoList,
  } = usePaginatedListQuery<MRF>({
    queryKey: queryKeys.pos.list(poListParams),
    queryFn: () => mrfApi.list(poListParams),
    ...LIST_QUERY_OPTIONS,
    enabled: tab === "po",
  });

  const fetchPOList = useCallback(async () => {
    await refetchPoList();
  }, [refetchPoList]);

  const refreshProcurementPageData = useCallback(async () => {
    const tasks: Promise<unknown>[] = [
      dashboardApi.getProcurementManagerDashboard().then((res) => {
        if (res.success && res.data) {
          setProcurementDashboard(res.data);
          if (res.data.kpis) setPlatformKpis(res.data.kpis);
        }
      }),
      dashboardKpiApi.getKpis().then((res) => {
        if (res.success && res.data?.kpis) setPlatformKpis(res.data.kpis);
      }),
      refreshProcurementRfqs(),
      refreshSRFs(),
    ];
    if (tab === "mrf" || tab === "all-mrfs") {
      tasks.push(refetchMrfList());
    }
    if (tab === "po") {
      tasks.push(refetchPoList());
    }
    if (tab === "srf") {
      tasks.push(refetchSrfList());
    }
    await Promise.all(tasks);
  }, [
    tab,
    refetchMrfList,
    refetchPoList,
    refetchSrfList,
    refreshProcurementRfqs,
    refreshSRFs,
  ]);

  useScmAppRefreshListener(refreshProcurementPageData);

  const refreshPoListAfterSave = useCallback(async () => {
    await Promise.all([refetchPoList(), invalidatePoLists(queryClient)]);
  }, [refetchPoList, queryClient]);

  const tabFromQuery = searchParams.get("tab");
  useEffect(() => {
    const allowed = new Set([
      "mrn",
      "mrf",
      "all-mrfs",
      "rfq",
      "srf",
      "po",
    ]);
    if (tabFromQuery && allowed.has(tabFromQuery)) {
      setTab(tabFromQuery);
    }
  }, [tabFromQuery]);

  const handleTabChange = useCallback(
    (nextTab: string) => {
      setTab(nextTab);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("tab", nextTab);
          next.delete("open");
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );
  const [poDetailsDialogOpen, setPODetailsDialogOpen] = useState(false);

  const [selectedMRFForPODetails, setSelectedMRFForPODetails] =
    useState<MRFRequest | null>(null);

  useEffect(() => {
    if (vendorFromState && !vendorFromQuery) {
      const next: Record<string, string> = { vendor: vendorFromState };
      if (vendorIdFromState != null && String(vendorIdFromState) !== "") {
        next.vendor_id = String(vendorIdFromState);
      }
      setSearchParams(next as any, { replace: true } as any);
    }
  }, [vendorFromState, vendorFromQuery, vendorIdFromState, setSearchParams]);

  useEffect(() => {
    if (!vendorFilter && vendorIdFilter == null) {
      vendorDeepLinkHandled.current = "";
      return;
    }
    const key = `${vendorFilter ?? ""}|${String(vendorIdFilter ?? "")}|${poLifecycleFromState ?? ""}`;
    if (vendorDeepLinkHandled.current === key) return;
    vendorDeepLinkHandled.current = key;
    setTab("po");
    // Seed PO search with vendor name and include completed so View Orders is not empty
    // when the only PO for that vendor is historical.
    setPoControls((prev) => ({
      ...prev,
      search: vendorFilter || prev.search,
      status:
        poLifecycleFromState === "all" || searchParams.get("lifecycle") === "all"
          ? "include_all"
          : prev.status,
    }));
  }, [vendorFilter, vendorIdFilter, poLifecycleFromState, searchParams]);

  // Deep links: /procurement?srf=SRF-... or ?mrf=MRF-...
  useEffect(() => {
    const srfQ = searchParams.get("srf");
    if (!srfQ || !srfRequests.length) {
      if (!srfQ) srfDeepLinkHandled.current = "";
      return;
    }
    if (srfDeepLinkHandled.current === srfQ) return;
    const found = srfRequests.find((r) => matchesSrfQueryParam(r, srfQ));
    if (!found) return;
    srfDeepLinkHandled.current = srfQ;
    setTab("srf");
    setSelectedSRFForDetails(found);
    setSRFDetailsDialogOpen(true);
  }, [searchParams, srfRequests]);

  useEffect(() => {
    const mrfQ = searchParams.get("mrf") ||
      (tab !== "po" ? searchParams.get("open") : null);
    if (!mrfQ) {
      mrfDeepLinkHandled.current = "";
      return;
    }
    if (mrfDeepLinkHandled.current === mrfQ) return;

    let cancelled = false;
    mrfDeepLinkHandled.current = mrfQ;
    setMrfDetailsDialogOpen(true);
    setLoadingFullDetails(false);
    setLoadingQuotations(true);
    setMrfFullDetails(null);
    setMrfDetailDocs(null);

    const openFromRow = findMrfByAnyLinkId(mrfQ, mrfRequests) as MRF | null;
    if (openFromRow) {
      setSelectedMRFForDetails(openFromRow);
    }

    (async () => {
      let mrf: MRF | null = openFromRow;

      try {
        const response = await mrfApi.getById(mrfQ);
        if (response.success && response.data) {
          mrf = response.data as MRF;
          if (!cancelled) {
            setSelectedMRFForDetails(mrf);
            setLoadingQuotations(false);
          }
        } else if (!mrf) {
          throw new Error(response.error || "MRF not found");
        }
      } catch (error) {
        if (!mrf) {
          if (cancelled) return;
          mrfDeepLinkHandled.current = "";
          setMrfDetailsDialogOpen(false);
          setSelectedMRFForDetails(null);
          setSearchParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              next.delete("mrf");
              next.delete("open");
              return next;
            },
            { replace: true },
          );
          toast({
            title: "Unable to open MRF",
            description:
              error instanceof Error ? error.message : "MRF details could not be loaded",
            variant: "destructive",
          });
          return;
        }
      }

      if (cancelled || !mrf) return;

      try {
        const hydrate = await procurementApi.getMRFDetailsHydrate(mrfQ);
        if (!cancelled && hydrate.success && hydrate.data) {
          setSelectedMRFForDetails(hydrate.data as MRF);
          const docs =
            (hydrate.data as any).procurementDocuments ||
            (hydrate.data as any).procurement_documents ||
            null;
          if (docs) setMrfDetailDocs(docs);
        }
      } catch (error) {
        console.warn("Optional MRF hydrate failed:", error);
      }

      try {
        const full = await mrfApi.getFullDetails(getMrfApiId(mrf) || mrfQ);
        if (!cancelled && full.success && full.data) {
          setMrfFullDetails(full.data);
        }
      } catch (error) {
        console.warn("Optional MRF full details failed:", error);
      } finally {
        if (!cancelled) setLoadingQuotations(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mrfRequests, searchParams, setSearchParams, tab, toast]);

  useEffect(() => {
    const openQ = searchParams.get("open");
    if (!openQ || tab !== "po") {
      if (!openQ) poDeepLinkHandled.current = "";
      return;
    }
    if (poDeepLinkHandled.current === openQ) return;
    if (poListLoading) return;

    let cancelled = false;
    poDeepLinkHandled.current = openQ;
    const found = poListItems.find((row) => {
      const record = row as MRF & {
        mrf_id?: string | number;
        po_number?: string;
        poNumber?: string;
      };
      return [
        record.id,
        record.mrf_id,
        record.formatted_id,
        record.po_number,
        record.poNumber,
      ]
        .filter((value) => value !== undefined && value !== null)
        .map(String)
        .includes(openQ);
    });

    const openPurchaseOrder = (record: MRF) => {
      setSelectedMRFForPODetails(record as unknown as MRFRequest);
      setPODetailsDialogOpen(true);
    };

    if (found) {
      openPurchaseOrder(found);
      return;
    }

    void (async () => {
      const response = await mrfApi.getById(openQ);
      if (cancelled) return;
      if (response.success && response.data) {
        openPurchaseOrder(response.data as MRF);
        return;
      }
      toast({
        title: "Record not found",
        description: "Record not found or you no longer have access",
        variant: "destructive",
      });
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("open");
          return next;
        },
        { replace: true },
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [poListItems, poListLoading, searchParams, setSearchParams, tab, toast]);

  // Fetch vendor registrations (procurement roles only — LM overview is read-only)
  useEffect(() => {
    if (isProcurementReadOnly) {
      setVendorRegistrations([]);
      setVendorRegistrationsLoading(false);
      return;
    }
    const fetchVendorRegistrations = async () => {
      setVendorRegistrationsLoading(true);
      try {
        const response = await getPendingVendorRegistrations();
        if (response.success && response.data)
          setVendorRegistrations(response.data);
      } catch (error) {
        toast({
          title: "Error",
          description: "Failed to load vendor registrations",
          variant: "destructive",
        });
      } finally {
        setVendorRegistrationsLoading(false);
      }
    };

    fetchVendorRegistrations();
  }, [toast, isProcurementReadOnly]);

  // Stats
  const pendingMRNs = mrns.filter(
    (mrn) => mrn.status === "Pending" || mrn.status === "Under Review",
  );
  const rejectedPOCount = rejectedPOs.length;
  const inSupplyChain = mrfRequests.filter(
    (mrf) => mrf.currentStage === "supply_chain_director_review",
  ).length;
  const totalPOs = purchaseOrders.length;

  // Filtered data
  const mrfStatusMatches = (mrf: MRF, status: string): boolean => {
    const stage = getMRFStage(mrf);
    if (status === "pending") return stage === "procurement";
    if (status === "approved") return stage === "completed";
    if (status === "rejected") return stage === "rejected";
    if (status === "finance") return stage === "finance";
    if (status === "chairman")
      return stage === "chairman" || stage === "chairman_review";
    return true;
  };

  const filteredMRFs = mrfRequests;

  // ── SRF list controls (search / status / date-range / sort) ──────────────
  const srfStatusBucket = (srf: SRFRequest): string => {
    const raw = `${getSrfWorkflowState(srf)} ${String(
      (srf as { status?: string }).status ?? "",
    )}`.toLowerCase();
    if (raw.includes("reject")) return "rejected";
    if (raw.includes("complete")) return "completed";
    if (
      raw.includes("approved") ||
      raw.includes("po_generated") ||
      raw.includes("vendor_selected") ||
      raw.includes("invoice")
    )
      return "approved";
    return "pending";
  };

  const filteredSRFs = useMemo(() => {
    const rows = srfListItems as unknown as SRFRequest[];
    if (srfControls.status === "all") return rows;
    return applyListControls(
      rows,
      { ...srfControls, search: "", dateFrom: "", dateTo: "", sort: "newest" },
      {
        searchText: () => "",
        date: () => "",
        value: () => 0,
        matchesStatus: (srf, status) => srfStatusBucket(srf) === status,
      },
    );
  }, [srfListItems, srfControls]);

  // ── PO list controls (search / status / date-range / sort) ───────────────
  const poBaseItems = useMemo(
    () =>
      mrfRequests.filter(
        (mrf) =>
          getMRFPONumber(mrf as MRF) ||
          Boolean((mrf as MRF & { is_po_draft?: boolean }).is_po_draft),
      ),
    [mrfRequests],
  );

  const poAwardedQuotation = (mrf: MRF | MRFRequest) =>
    getQuotationsForMRF(mrf).find(
      (q: any) =>
        q.status === "Approved" ||
        q.status === "approved" ||
        q.status === "awarded",
    );

  const poVendorName = (mrf: MRF): string => {
    const q = poAwardedQuotation(mrf);
    return (
      q?.vendorName ||
      (mrf as any).vendorName ||
      (mrf as any).vendor_name ||
      (mrf as any).selected_vendor?.name ||
      ""
    );
  };

  const poValueOf = (mrf: MRF): number => {
    const q = poAwardedQuotation(mrf);
    const amt = q
      ? q.total_amount || q.totalAmount || q.price || 0
      : getMRFEstimatedCost(mrf);
    return parseFloat(String(amt)) || 0;
  };

  const poStatusBucket = (mrf: MRF): string => {
    if ((mrf as MRF & { is_po_draft?: boolean }).is_po_draft) {
      return "draft";
    }
    const raw = `${getWorkflowState(mrf)} ${String(mrf.status ?? "")} ${String(
      (mrf as { po_status?: string }).po_status ?? "",
    )}`.toLowerCase();
    if (
      raw.includes("reject") ||
      raw.includes("revision") ||
      raw.includes("returned")
    )
      return "rejected";
    if (raw.includes("complete") || raw.includes("grn")) return "completed";
    if (raw.includes("awaiting_scd_signature") || raw.includes("awaiting-scd"))
      return "pending";
    if (raw.includes("signed") || raw.includes("approved")) return "signed";
    return "pending";
  };

  const filteredPOItems = poListItems;

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Approved":
        return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200";
      case "Completed":
        return "bg-accent text-accent-foreground";
      case "Pending":
      case "Submitted":
        return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200";
      case "Procurement Approved":
        return "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200";
      case "Finance Approved":
        return "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200";
      case "Rejected":
        return "bg-destructive/10 text-destructive";
      default:
        return "bg-secondary text-secondary-foreground";
    }
  };

  // Determine the correct stage-start timestamp for the elapsed-time indicator.
  // Uses only fields present on the MRF type; falls back gracefully.
  const getStageStartTime = (mrf: MRF): string | null => {
    const stage = getMRFStage(mrf);
    const wf = getWorkflowState(mrf);

    if (
      wf === "supply_chain_director_approved" ||
      stage === "procurement" ||
      stage === "procurement_review"
    ) {
      return (
        mrf.procurement_review_started_at ||
        mrf.director_approved_at ||
        mrf.executive_approved_at ||
        mrf.created_at ||
        null
      );
    }

    if (stage === "supply_chain" || stage === "supply_chain_director_review") {
      return mrf.executive_approved_at || mrf.created_at || null;
    }

    // executive_review, submitted, and all others → time since creation
    return mrf.created_at || mrf.date || null;
  };

  const getApprovalTimerColor = (mrf: MRFRequest | MRF) => {
    const stage = getMRFStage(mrf as MRF);
    if (stage === "completed" || stage === "rejected") {
      return null;
    }

    const startTimeStr = getStageStartTime(mrf as MRF);
    if (!startTimeStr) return null;

    const startTime = new Date(startTimeStr);
    const now = new Date();
    const hoursElapsed =
      (now.getTime() - startTime.getTime()) / (1000 * 60 * 60);

    if (hoursElapsed <= 48) return "text-emerald-600 dark:text-emerald-400";
    if (hoursElapsed <= 72) return "text-amber-600 dark:text-amber-400";
    return "text-destructive";
  };

  const getElapsedTimeText = (mrf: MRFRequest | MRF): string | null => {
    const stage = getMRFStage(mrf as MRF);
    if (stage === "completed" || stage === "rejected") return null;

    const startTimeStr = getStageStartTime(mrf as MRF);
    if (!startTimeStr) return null;

    const startTime = new Date(startTimeStr);
    const now = new Date();
    const totalMinutes = Math.floor(
      (now.getTime() - startTime.getTime()) / (1000 * 60),
    );

    if (totalMinutes < 60) return `${totalMinutes}m`;
    const hours = Math.floor(totalMinutes / 60);
    if (hours < 24) {
      const mins = totalMinutes % 60;
      return `${hours}h ${mins}m`;
    }
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return `${days}d ${remHours}h`;
  };

  const handleMRFClick = (mrfInput: MRFRequest | MRF) => {
    const row = mrfInput as MRF;
    const apiId = getMrfApiId(row);
    setSelectedMRFForDetails(row);
    setMrfFullDetails(null);
    setMrfDetailDocs(null);
    setMrfDetailsDialogOpen(true);
    setLoadingFullDetails(false);
    setLoadingQuotations(true);
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        p.delete("srf");
        p.set("mrf", getDisplayId(row));
        return p;
      },
      { replace: true },
    );

    // Fast hydrate (PnL + docs), then quotations timeline.
    void (async () => {
      try {
        const hydrate = await procurementApi.getMRFDetailsHydrate(apiId);
        if (hydrate.success && hydrate.data) {
          setSelectedMRFForDetails(hydrate.data as MRF);
          const docs =
            (hydrate.data as any).procurementDocuments ||
            (hydrate.data as any).procurement_documents ||
            null;
          if (docs) setMrfDetailDocs(docs);
        }
      } catch (error) {
        console.error("Failed to hydrate MRF details:", error);
      }

      try {
        const response = await mrfApi.getFullDetails(apiId);
        if (response.success && response.data) {
          setMrfFullDetails(response.data);
        }
      } catch (error) {
        console.error("Failed to fetch full details:", error);
      } finally {
        setLoadingQuotations(false);
      }
    })();
  };

  const [resubmittingPOId, setResubmittingPOId] = useState<string | null>(null);

  const handleResubmitPO = async (mrf: MRFRequest | MRF) => {
    const poId = (mrf as any).poId || (mrf as any).po_id || mrf.id;
    setResubmittingPOId(String(mrf.id));
    try {
      const res = await poApi.resubmit(String(poId));
      if (res.success) {
        toast({
          title: "Resubmitted for Approval",
          description: "PO has been sent back to the Supply Chain Director.",
        });
        window.dispatchEvent(new CustomEvent("app:refresh"));
      } else {
        toast({
          title: "Resubmission Failed",
          description: res.error || "Unable to resubmit PO. Please try again.",
          variant: "destructive",
        });
      }
    } catch (err) {
      toast({
        title: "Error",
        description: "Failed to resubmit PO.",
        variant: "destructive",
      });
    } finally {
      setResubmittingPOId(null);
    }
  };

  const handleGeneratePO = async (mrf: MRFRequest | MRF) => {
    setRfqCreateSource("mrf");
    // Check if MRF is Executive approved first (this is the main requirement)
    const mrfData = resolveMrfInList(mrf, mrfRequests);
    const mrfToCheck = (mrfData || (mrf as MRF)) as MRF;
    const isApproved = isInitialApprovalApproved(mrfToCheck);
    const approverName = getInitialApprovalApproverName(mrfToCheck);

    if (!isApproved) {
      toast({
        title: "Request Not Ready",
        description: `This MRF must be approved by ${approverName} before sending request to vendors.`,
        variant: "destructive",
      });
      return;
    }

    // Check available actions from backend (for additional validation)
    try {
      const response = await mrfApi.getAvailableActions(
        getMrfApiId(mrfToCheck),
      );
      if (response.success && response.data) {
        // If backend says canGeneratePO is false but MRF is Executive approved, still allow
        // (backend permission might be checking for later stages, but we allow after Executive approval)
        if (!response.data.canGeneratePO && !isApproved) {
          toast({
            title: "Request Not Ready",
            description: `This MRF must be approved by ${approverName} before sending request to vendors.`,
            variant: "destructive",
          });
          return;
        }
        // Proceed with opening PO generation dialog
        setSelectedMRFForPO(convertToMRFRequest(mrf as MRF));
        setPODialogOpen(true);
      } else {
        // Fallback: If Executive approved, allow proceeding
        if (isApproved) {
          setSelectedMRFForPO(convertToMRFRequest(mrf as MRF));
          setPODialogOpen(true);
        } else {
          toast({
            title: "Error",
            description: "Could not verify permissions. Please try again.",
            variant: "destructive",
          });
        }
      }
    } catch (error) {
      // Fallback: If Executive approved, allow proceeding
      if (isApproved) {
        setSelectedMRFForPO(convertToMRFRequest(mrf as MRF));
        setPODialogOpen(true);
      } else {
        toast({
          title: "Error",
          description: "Failed to check permissions. Please try again.",
          variant: "destructive",
        });
      }
    }
  };

  const handleGeneratePOForSrf = (srf: SRFRequest) => {
    const live =
      srfRequests.find((s) =>
        collectSrfIdAliases(s).some((a) => collectSrfIdAliases(srf).includes(a)),
      ) ?? srf;
    if (!isSrfPastSupplyChainDirectorForRfq(live)) {
      toast({
        title: "Request Not Ready",
        description:
          "Supply Chain Director must approve this service request before sending it to vendors.",
        variant: "destructive",
      });
      return;
    }
    setRfqCreateSource("srf");
    setSelectedMRFForPO(convertSrfToPseudoMrfRequest(live));
    setPODialogOpen(true);
  };

  // Procurement cannot approve/reject - only view
  const handleApprove = (remarks: string) => {
    toast({
      title: "Access Denied",
      description:
        "Only Executive can approve MRFs. You can view and generate POs.",
      variant: "destructive",
    });
  };

  const handleReject = (remarks: string) => {
    toast({
      title: "Access Denied",
      description:
        "Only Executive can reject MRFs. You can view and generate POs.",
      variant: "destructive",
    });
  };

  const handlePOGeneration = async (poData: {
    vendors: string[];
    items: string;
    amount: string;
    deliveryDate: string;
    paymentTerms: string;
    notes: string;
    poFile: File | null;
  }) => {
    if (!selectedMRFForPO) return;

    if (rfqCreateSource === "srf") {
      const linkId = selectedMRFForPO.id;
      const liveSrf =
        srfRequests.find((s) => collectSrfIdAliases(s).includes(String(linkId))) ??
        srfRequests.find(
          (s) => getDisplayId(s) === linkId || String(s.id) === linkId,
        );
      if (!liveSrf || !isSrfPastSupplyChainDirectorForRfq(liveSrf)) {
        toast({
          title: "Request Not Ready",
          description:
            "Supply Chain Director must approve this service request before sending it to vendors.",
          variant: "destructive",
        });
        setPODialogOpen(false);
        return;
      }
    } else {
      const mrfData =
        (findMrfByAnyLinkId(selectedMRFForPO.id, mrfRequests) as MRF | null) ??
        mrfRequests.find((m) => m.id === selectedMRFForPO.id);
      const mrfToCheck = (mrfData || (selectedMRFForPO as any)) as MRF;
      if (!mrfData || !isInitialApprovalApproved(mrfToCheck)) {
        toast({
          title: "Request Not Ready",
          description: `This MRF must be approved by ${getInitialApprovalApproverName(mrfToCheck)} before sending request to vendors.`,
          variant: "destructive",
        });
        setPODialogOpen(false);
        return;
      }
    }

    // Validate vendors selected
    if (poData.vendors.length === 0) {
      toast({
        title: "Validation Error",
        description:
          "Please select at least one vendor to send the request to.",
        variant: "destructive",
      });
      return;
    }

    // Validate delivery date for RFQ deadline
    if (!poData.deliveryDate) {
      toast({
        title: "Validation Error",
        description:
          "Please select an expected delivery date (this will be used as RFQ deadline).",
        variant: "destructive",
      });
      return;
    }

    setPoGenerating(true);

    try {
      const deliveryDateObj = new Date(poData.deliveryDate);
      const today = new Date();
      const daysUntilDelivery = Math.ceil(
        (deliveryDateObj.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
      );
      const deadlineDays = Math.max(7, Math.floor(daysUntilDelivery * 0.7));
      const deadlineDate = new Date(today);
      deadlineDate.setDate(deadlineDate.getDate() + deadlineDays);
      const deadline = deadlineDate.toISOString().split("T")[0];

      const resolvedSrfForRfq =
        rfqCreateSource === "srf"
          ? srfRequests.find((s) =>
            collectSrfIdAliases(s).includes(String(selectedMRFForPO.id)),
          ) ??
          srfRequests.find(
            (s) =>
              getDisplayId(s) === selectedMRFForPO.id ||
              String(s.id) === selectedMRFForPO.id,
          )
          : undefined;
      const srfIdForRfq =
        rfqCreateSource === "srf"
          ? String(
            (resolvedSrfForRfq &&
              (getDisplayId(resolvedSrfForRfq) || resolvedSrfForRfq.id)) ||
            selectedMRFForPO.id,
          )
          : "";

      const rfqResponse = await rfqApi.create(
        rfqCreateSource === "srf"
          ? {
            srfId: srfIdForRfq,
            title: selectedMRFForPO.title || "RFQ Request",
            category: selectedMRFForPO.category || "",
            description: poData.items || selectedMRFForPO.description || "",
            quantity: selectedMRFForPO.quantity || "1",
            estimatedCost:
              poData.amount || selectedMRFForPO.estimatedCost || "0",
            deadline,
            vendorIds: poData.vendors,
            paymentTerms: poData.paymentTerms || "",
            notes: poData.notes || "",
          }
          : {
            mrfId: selectedMRFForPO.id,
            title: selectedMRFForPO.title || "RFQ Request",
            category: selectedMRFForPO.category || "",
            description: poData.items || selectedMRFForPO.description || "",
            quantity: selectedMRFForPO.quantity || "1",
            estimatedCost:
              poData.amount || selectedMRFForPO.estimatedCost || "0",
            deadline,
            vendorIds: poData.vendors,
            paymentTerms: poData.paymentTerms || "",
            notes: poData.notes || "",
          },
      );

      if (rfqResponse.success) {
        toast({
          title: "Request Sent to Vendors",
          description: `RFQ sent to ${poData.vendors.length} vendor(s). They will see it in their portal and can submit quotations.`,
        });

        const wasSrf = rfqCreateSource === "srf";
        setPODialogOpen(false);
        setSelectedMRFForPO(null);
        setRfqCreateSource("mrf");

        await fetchMRFs();
        await refreshProcurementRfqs();
        if (wasSrf) await refreshSRFs();
      } else {
        console.error("RFQ Creation Error:", rfqResponse.error);
        toast({
          title: "Failed to Send Request",
          description:
            rfqResponse.error ||
            "Failed to send request to vendors. Please try again.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("RFQ Creation Exception:", error);
      toast({
        title: "Network Error",
        description:
          error instanceof Error
            ? error.message
            : "Failed to connect to server. Please check your connection.",
        variant: "destructive",
      });
    } finally {
      setPoGenerating(false);
    }
  };

  const handleSavePO = async (poData: {
    vendors: string[];
    items: string;
    amount: string;
    deliveryDate: string;
    paymentTerms: string;
    notes: string;
    poFile: File | null;
  }) => {
    // Save RFQ draft without sending to vendors
    // This could save to localStorage or a backend draft endpoint
    toast({
      title: "RFQ Draft Saved",
      description:
        "Your RFQ draft has been saved. You can continue editing and send it to vendors later.",
    });
    setPODialogOpen(false);
    setSelectedMRFForPO(null);
    setRfqCreateSource("mrf");
  };

  const handlePOGenerationSuccess = () => {
    fetchMRFs();
  };

  const handleCompleteGRN = (mrf: MRF) => {
    setSelectedMRFForGRN(mrf);
    setGrnCompletionDialogOpen(true);
  };

  const handleGRNCompletionSuccess = () => {
    fetchMRFs();
  };

  /**
   * Stable key we use to track "is this row's PO downloading?" — matches
   * whatever the row was rendered from (formatted id or numeric id).
   */
  const poDownloadKey = (mrf: MRF): string =>
    String(
      (mrf as MRF & { formatted_id?: string }).formatted_id ||
      mrf.id ||
      getMrfApiId(mrf) ||
      '',
    );

  const handleDownloadPO = async (mrf: MRF) => {
    const key = poDownloadKey(mrf);
    // Prevent duplicate clicks while a download is in flight for this row.
    if (key && downloadingPOIds.has(key)) return;
    if (key) {
      setDownloadingPOIds((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
    }
    try {
      const hasGeneratedPo = Boolean(
        hasEffectivePoIdentity(mrf) ||
        getMRFPOUrl(mrf) ||
        mrf.signed_po_url ||
        mrf.signedPOUrl,
      );
      if (!hasGeneratedPo) {
        toast({
          title: "PO Not Available",
          description: "PO document is not available for download",
          variant: "destructive",
        });
        return;
      }

      // Always use the authenticated Emerald server stream — never jsPDF or
      // cached/expired S3 pre-signed URLs from list payloads.
      const { downloadMrfPurchaseOrderPdf } = await import(
        "@/utils/downloadMrfPurchaseOrderPdf"
      );
      const response = await downloadMrfPurchaseOrderPdf(mrf);
      if (response.success) {
        toast({
          title: "Download Started",
          description: "Purchase Order download has started (Emerald layout)",
        });
      } else {
        toast({
          title: "Download Failed",
          description: response.error || "Unable to download PO document",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error downloading PO:", error);
      toast({
        title: "Download Failed",
        description:
          "Unable to download PO document. Please try again later.",
        variant: "destructive",
      });
    } finally {
      if (key) {
        setDownloadingPOIds((prev) => {
          if (!prev.has(key)) return prev;
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }
    }
  };

  const handleDeletePO = (mrf: MRF) => {
    setSelectedMRFForPODelete(mrf);
    setDeletePODialogOpen(true);
  };

  const confirmDeletePO = async () => {
    if (!selectedMRFForPODelete) return;

    const deletedId = getMrfApiId(selectedMRFForPODelete as MRF);
    setIsDeletingPO(true);
    // Optimistic: drop from PO list immediately (no full page refresh).
    if (deletedId) {
      optimisticallyRemoveMrfFromCache(queryClient, deletedId);
    }
    try {
      const response = await mrfApi.deletePO(deletedId);
      if (response.success) {
        toast({
          title: "PO Deleted",
          description: "PO has been cleared. You can now regenerate it.",
        });
        setDeletePODialogOpen(false);
        setSelectedMRFForPODelete(null);
        setSelectedMRFForPODetails(null);
        await afterPoDeleted(queryClient, deletedId);
        await refetchPoList();
        await fetchMRFs();
      } else {
        await invalidatePoLists(queryClient);
        await refetchPoList();
        toast({
          title: "Error",
          description: response.error || "Failed to delete PO",
          variant: "destructive",
        });
      }
    } catch (error) {
      await invalidatePoLists(queryClient);
      await refetchPoList();
      toast({
        title: "Error",
        description: "Failed to connect to server",
        variant: "destructive",
      });
    } finally {
      setIsDeletingPO(false);
      setDeletePODialogOpen(false);
      setSelectedMRFForPODelete(null);
    }
  };

  const handleDiscardDraft = (mrf: MRF) => {
    setSelectedMRFForDraftDiscard(mrf);
    setDiscardDraftDialogOpen(true);
  };

  const confirmDiscardDraft = async () => {
    if (!selectedMRFForDraftDiscard) return;
    const apiId = getMrfApiId(selectedMRFForDraftDiscard as MRF);
    if (!apiId) {
      toast({
        title: "Missing MRF identifier",
        description: "Could not resolve this draft's id.",
        variant: "destructive",
      });
      return;
    }
    setIsDiscardingDraft(true);
    try {
      const response = await mrfApi.discardPODraft(apiId);
      if (response.success) {
        toast({
          title: "Draft discarded",
          description: "The saved PO draft has been removed.",
        });
        await refreshPoListAfterSave();
      } else {
        toast({
          title: "Error",
          description: response.error || "Failed to discard draft",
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
      setIsDiscardingDraft(false);
      setDiscardDraftDialogOpen(false);
      setSelectedMRFForDraftDiscard(null);
    }
  };

  const handleDeleteMRF = (mrfId: string) => {
    setMrfToDelete(mrfId);
    setDeleteDialogOpen(true);
  };

  const confirmDeleteMRF = async () => {
    if (!mrfToDelete) return;

    const deletedId = mrfToDelete;
    setIsDeleting(true);
    optimisticallyRemoveMrfFromCache(queryClient, deletedId);
    setDeleteDialogOpen(false);
    setMrfToDelete(null);

    try {
      const response = await mrfApi.delete(deletedId);
      if (response.success) {
        toast({
          title: "MRF Deleted",
          description:
            "The Material Request Form has been deleted successfully",
        });
        await invalidateMrfLists(queryClient);
        await invalidatePoLists(queryClient);
      } else {
        await invalidateMrfLists(queryClient);
        await invalidatePoLists(queryClient);
        toast({
          title: "Error",
          description: response.error || "Failed to delete MRF",
          variant: "destructive",
        });
      }
    } catch (error) {
      await invalidateMrfLists(queryClient);
      await invalidatePoLists(queryClient);
      toast({
        title: "Error",
        description: "Failed to connect to server",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConvertMRNToMRF = (mrnId: string) => {
    const mrn = mrns.find((m) => m.id === mrnId);
    if (!mrn) return;

    convertMRNToMRF(mrnId, user?.name || "Procurement Manager");

    toast({
      title: "MRN Converted to MRF",
      description: `${mrn.controlNumber} has been converted to an official MRF`,
    });
  };

  const handleRejectMRN = (mrnId: string, reason: string) => {
    updateMRN(mrnId, {
      status: "Rejected",
      reviewedBy: user?.name || "Procurement Manager",
      reviewDate: new Date().toISOString(),
      reviewNotes: reason,
    });

    toast({
      title: "MRN Rejected",
      description: "The requester has been notified",
      variant: "destructive",
    });
  };

  const poStatusOptions = [
    { label: "Active (ongoing)", value: "all" },
    { label: "Draft", value: "draft" },
    { label: "Awaiting signature", value: "pending" },
    { label: "Signed / Approved", value: "signed" },
    { label: "Rejected", value: "rejected" },
    { label: "Completed / historical", value: "completed" },
    { label: "All including completed", value: "include_all" },
  ];

  const statusOptions = [
    { label: "Active requests", value: "all" },
    { label: "Pending My Review", value: "pending" },
    { label: "With Finance", value: "finance" },
    { label: "With Chairman", value: "chairman" },
    { label: "Approved", value: "approved" },
    { label: "Rejected", value: "rejected" },
    { label: "Completed / historical", value: "completed" },
  ];

  const srfStatusOptions = [
    { label: "All statuses", value: "all" },
    { label: "Pending", value: "pending" },
    { label: "Approved", value: "approved" },
    { label: "Rejected", value: "rejected" },
    { label: "Completed", value: "completed" },
  ];

  return (
    <DashboardLayout>
      <PullToRefresh
        onRefresh={async () => {
          toast({
            title: "Refreshing data…",
            description: "Please wait",
          });
          await refreshProcurementPageData();
          toast({
            title: "Data refreshed",
            description: "All data is up to date",
          });
        }}
      >
        <div className="space-y-6">
          <div className="flex flex-col gap-2 sm:gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight">
                {isLogisticsOverviewOnly ? "Procurement Overview" : "Procurement Operations"}
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                {isLogisticsOverviewOnly
                  ? "Read-only view of procurement activity, MRFs, and service requests"
                  : "Manage material and service requests"}
              </p>
            </div>
          </div>

          {isLogisticsOverviewOnly && (
            <div className="rounded-lg border border-info/30 bg-info/5 px-4 py-3 text-sm text-muted-foreground">
              You have view-only access to procurement data. Create, edit, and approval actions are not available for your role.
            </div>
          )}

          {procurementDashboardLoading && isLogisticsOverviewOnly && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading procurement overview…
            </div>
          )}

          {/* Stats */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Rejected POs"
              value={rejectedPOCount}
              description="Need revision & resubmission"
              icon={XCircle}
              iconColor="text-destructive"
              onClick={() => setTab("mrf")}
            />
            <StatCard
              title="Pending MRNs"
              value={pendingMRNs.length}
              description="Awaiting review"
              icon={FileText}
              iconColor="text-info"
              onClick={() => setTab("mrn")}
            />
            <StatCard
              title="In Supply Chain"
              value={inSupplyChain}
              description="With Supply Chain Director"
              icon={Package}
              iconColor="text-success"
            />
          </div>

          {platformKpis && (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <StatCard
                title="POs Generated"
                value={platformKpis.totalPosGenerated}
                description="Platform total"
                icon={CheckCircle2}
                iconColor="text-primary"
              />
              <StatCard
                title="MRFs Approved"
                value={platformKpis.totalMrfsApproved}
                description="Platform total"
                icon={FileText}
                iconColor="text-success"
              />
              <StatCard
                title="SRFs Approved"
                value={platformKpis.totalSrfsApproved}
                description="Platform total"
                icon={ShoppingCart}
                iconColor="text-info"
              />
              <StatCard
                title="Price Comparisons"
                value={platformKpis.priceComparisonCount}
                description="MRFs compared"
                icon={Star}
                iconColor="text-warning"
              />
            </div>
          )}

          {/* Dashboard Alerts */}
          <DashboardAlerts
            userRole={getScmRole(user) || "procurement"}
            maxAlerts={5}
          />

          {/* Vendor Registrations Section */}
          {!isProcurementReadOnly && (
            <VendorRegistrationsList
              maxItems={3}
              showTabs={false}
              title="Pending Vendor Registrations"
              externalRegistrations={vendorRegistrations}
              externalLoading={vendorRegistrationsLoading}
            />
          )}

          <Tabs value={tab} onValueChange={handleTabChange} className="space-y-4">
            <TabsList className="flex w-full max-w-full flex-nowrap sm:flex-wrap overflow-x-auto h-auto gap-1 justify-start">
              <TabsTrigger
                value="mrn"
                className="text-[10px] sm:text-xs md:text-sm px-1 sm:px-3 flex-col sm:flex-row gap-1"
              >
                <span className="hidden sm:inline">
                  Material Requests (MRN)
                </span>
                <span className="sm:hidden">MRN</span>
                {pendingMRNs.length > 0 && (
                  <Badge
                    variant="destructive"
                    className="ml-0 sm:ml-2 text-[8px] sm:text-xs h-4 sm:h-5 px-1"
                  >
                    {pendingMRNs.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="mrf"
                className="text-[10px] sm:text-xs md:text-sm px-1 sm:px-3"
              >
                <span className="hidden sm:inline">MRF (Official)</span>
                <span className="sm:hidden">MRF</span>
              </TabsTrigger>
              <TabsTrigger
                value="all-mrfs"
                className="text-[10px] sm:text-xs md:text-sm px-1 sm:px-3"
              >
                <span className="hidden sm:inline">All MRFs</span>
                <span className="sm:hidden">All</span>
              </TabsTrigger>
              <TabsTrigger
                value="rfq"
                className="text-[10px] sm:text-xs md:text-sm px-1 sm:px-3"
              >
                <span className="hidden sm:inline">RFQ Management</span>
                <span className="sm:hidden">RFQ</span>
                <Send className="h-3 w-3 ml-1 hidden sm:inline" />
              </TabsTrigger>
              <TabsTrigger
                value="srf"
                className="text-[10px] sm:text-xs md:text-sm px-1 sm:px-3"
              >
                <span className="hidden sm:inline">Service Requests</span>
                <span className="sm:hidden">SRF</span>
              </TabsTrigger>
              <TabsTrigger
                value="po"
                className="text-[10px] sm:text-xs md:text-sm px-1 sm:px-3"
              >
                <span className="hidden sm:inline">Purchase Orders</span>
                <span className="sm:hidden">PO</span>
              </TabsTrigger>
              <TabsTrigger
                value="logistics-po"
                className="text-[10px] sm:text-xs md:text-sm px-1 sm:px-3"
              >
                <span className="hidden sm:inline">Logistics POs</span>
                <span className="sm:hidden">Trips</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="logistics-po" className="space-y-4">
              <LogisticsPoQueue
                enabled={tab === "logistics-po"}
                preparingTripId={preparingTripPoId}
                onCreatePo={(tripId) => void startLogisticsPo(tripId)}
              />
            </TabsContent>

            {/* RFQ Management Tab */}
            <TabsContent value="rfq" className="space-y-4">
              <RFQManagement
                enabled={tab === "rfq"}
                onVendorSelected={(vendorId, rfqId) => {
                  // Vendor selection is now handled in RFQManagement component
                  // It automatically sends vendor to Supply Chain Director for approval
                  // Refresh MRF list to see updated workflow state
                  fetchMRFs();
                  setTab("mrf");
                }}
              />
            </TabsContent>

            <TabsContent value="mrn" className="space-y-4">
              <Card>
                <CardHeader>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <CardTitle>Material Request Notes (MRN)</CardTitle>
                      <CardDescription>
                        Review department requests and convert to official MRFs
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {mrns.length === 0 ? (
                      <div className="text-center py-12 text-muted-foreground">
                        <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                        <p>No material request notes submitted yet</p>
                      </div>
                    ) : (
                      mrns.map((mrn) => (
                        <Card key={mrn.id} className="overflow-hidden">
                          <CardContent className="p-6">
                            <div className="flex justify-between items-start mb-4">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-2">
                                  <span className="font-mono text-sm font-semibold">
                                    {mrn.controlNumber}
                                  </span>
                                  <Badge
                                    className={
                                      mrn.status === "Pending"
                                        ? "bg-yellow-500"
                                        : mrn.status === "Under Review"
                                          ? "bg-blue-500"
                                          : mrn.status === "Converted to MRF"
                                            ? "bg-green-500"
                                            : "bg-red-500"
                                    }
                                  >
                                    {mrn.status}
                                  </Badge>
                                  <Badge
                                    variant={
                                      mrn.urgency === "High"
                                        ? "destructive"
                                        : "secondary"
                                    }
                                  >
                                    {mrn.urgency}
                                  </Badge>
                                </div>
                                <h3 className="text-lg font-semibold">
                                  {mrn.title}
                                </h3>
                                <p className="text-sm text-muted-foreground mt-1">
                                  Requested by {mrn.requesterName} •{" "}
                                  {mrn.department} •{" "}
                                  {new Date(
                                    mrn.submittedDate,
                                  ).toLocaleDateString()}
                                </p>
                              </div>
                            </div>

                            <div className="space-y-3 mb-4">
                              <div>
                                <strong className="text-sm">
                                  Justification:
                                </strong>
                                <p className="text-sm text-muted-foreground">
                                  {mrn.justification}
                                </p>
                              </div>

                              <div>
                                <strong className="text-sm">
                                  Items Requested ({mrn.items.length}):
                                </strong>
                                <div className="mt-2 space-y-2">
                                  {mrn.items.map((item, idx) => (
                                    <div
                                      key={idx}
                                      className="bg-muted p-3 rounded-md"
                                    >
                                      <div className="flex justify-between items-start">
                                        <div className="flex-1">
                                          <p className="font-medium">
                                            {item.name}
                                          </p>
                                          {item.description && (
                                            <p className="text-sm text-muted-foreground">
                                              {item.description}
                                            </p>
                                          )}
                                        </div>
                                        <div className="text-right ml-4">
                                          <p className="text-sm">
                                            Qty: {item.quantity}
                                          </p>
                                          <p className="text-sm font-semibold">
                                            ₦
                                            {parseFloat(
                                              item.estimatedUnitCost,
                                            ).toLocaleString()}
                                            /unit
                                          </p>
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>

                              <div className="bg-primary/5 p-3 rounded-md">
                                <strong className="text-sm">
                                  Total Estimated Cost:
                                </strong>
                                <p className="text-lg font-bold">
                                  ₦
                                  {mrn.items
                                    .reduce(
                                      (sum, item) =>
                                        sum +
                                        (parseFloat(item.quantity) || 0) *
                                        (parseFloat(item.estimatedUnitCost) ||
                                          0),
                                      0,
                                    )
                                    .toLocaleString()}
                                </p>
                              </div>

                              {mrn.reviewNotes && (
                                <div className="bg-muted p-3 rounded-md">
                                  <strong className="text-sm">
                                    Review Notes:
                                  </strong>
                                  <p className="text-sm text-muted-foreground mt-1">
                                    {mrn.reviewNotes}
                                  </p>
                                  <p className="text-xs text-muted-foreground mt-1">
                                    Reviewed by {mrn.reviewedBy} on{" "}
                                    {mrn.reviewDate &&
                                      new Date(
                                        mrn.reviewDate,
                                      ).toLocaleDateString()}
                                  </p>
                                </div>
                              )}

                              {mrn.convertedMRFId && (
                                <div className="bg-green-500/10 p-3 rounded-md">
                                  <p className="text-sm text-green-700 dark:text-green-400">
                                    ✓ Converted to MRF:{" "}
                                    <span className="font-mono font-semibold">
                                      {mrn.convertedMRFId}
                                    </span>
                                  </p>
                                </div>
                              )}
                            </div>

                            {(mrn.status === "Pending" ||
                              mrn.status === "Under Review") &&
                              !isProcurementReadOnly ? (
                              <div className="flex gap-2">
                                <Button
                                  onClick={() => handleConvertMRNToMRF(mrn.id)}
                                  className="flex-1"
                                >
                                  <CheckCircle2 className="mr-2 h-4 w-4" />
                                  Convert to MRF
                                </Button>
                                <Button
                                  variant="destructive"
                                  onClick={() => {
                                    const reason = prompt(
                                      "Enter rejection reason:",
                                    );
                                    if (reason) handleRejectMRN(mrn.id, reason);
                                  }}
                                >
                                  <XCircle className="mr-2 h-4 w-4" />
                                  Reject
                                </Button>
                              </div>
                            ) : null}
                          </CardContent>
                        </Card>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="mrf" className="space-y-4">
              <Card>
                <CardHeader>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <CardTitle>Material Request Forms</CardTitle>
                      <CardDescription>
                        Review and approve material requisitions
                      </CardDescription>
                    </div>
                    {/* Only employees can create MRF */}
                    {(getScmRole(user) === "employee" ||
                      getScmRole(user) === "general_employee") && (
                        <Button
                          onClick={() => navigate("/procurement/mrf/new")}
                          size="sm"
                        >
                          <Plus className="mr-2 h-4 w-4" />
                          New MRF
                        </Button>
                      )}
                  </div>
                </CardHeader>
                <CardContent>
                  {/* Rejected POs - Need Resubmission - Only visible to Procurement Managers */}
                  {rejectedPOs.length > 0 &&
                    isProcurementOperator(getScmRole(user), user) && (
                      <div className="mb-6 p-4 bg-destructive/5 border border-destructive/20 rounded-lg">
                        <div className="flex items-center gap-2 mb-4">
                          <XCircle className="h-5 w-5 text-destructive" />
                          <h3 className="font-semibold text-lg">
                            POs Rejected by Supply Chain
                          </h3>
                        </div>
                        <p className="text-sm text-muted-foreground mb-4">
                          {rejectedPOs.length} PO(s) rejected and need revision
                        </p>
                        <div className="space-y-3">
                          {rejectedPOs.map((mrf) => (
                            <Card
                              key={mrf.id}
                              className="bg-card border-destructive/50"
                            >
                              <CardContent className="p-4">
                                <div className="flex flex-col gap-3">
                                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-2 mb-2">
                                        <h4 className="font-semibold">
                                          {mrf.title}
                                        </h4>
                                        {isPORevisionRequired(mrf) ? (
                                          <Badge className="bg-warning/15 text-warning border border-warning/30 hover:bg-warning/20">
                                            Returned for Revision
                                          </Badge>
                                        ) : (
                                          <Badge variant="destructive">
                                            Rejected
                                          </Badge>
                                        )}
                                        <Badge variant="outline">
                                          {mrf.poNumber}
                                        </Badge>
                                        {mrf.poVersion && (
                                          <Badge
                                            variant="secondary"
                                            className="text-xs"
                                          >
                                            v{mrf.poVersion}
                                          </Badge>
                                        )}
                                      </div>
                                      <div className="text-sm text-muted-foreground space-y-1">
                                        <p>
                                          MRF ID:{" "}
                                          <span className="font-medium">
                                            {getDisplayId(mrf)}
                                          </span>
                                        </p>
                                        <p>Requester: {mrf.requester}</p>
                                        <p>
                                          Amount:{" "}
                                          <span className="font-semibold">
                                            {formatMrfAmount(
                                              parseInt(mrf.estimatedCost),
                                              mrfCurrency(mrf),
                                            )}
                                          </span>
                                        </p>
                                      </div>
                                    </div>
                                    {/* Regenerate PO button - Only for Procurement Managers */}
                                    {isProcurementOperator(getScmRole(user), user) && (
                                        <div className="flex flex-col sm:flex-row gap-2">
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => handleGeneratePO(mrf)}
                                          >
                                            <FileText className="h-4 w-4 mr-2" />
                                            Edit / Regenerate PO
                                          </Button>
                                          <Button
                                            size="sm"
                                            onClick={() => handleResubmitPO(mrf)}
                                            disabled={resubmittingPOId === String(mrf.id)}
                                          >
                                            {resubmittingPOId === String(mrf.id) ? (
                                              <>
                                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                                Resubmitting...
                                              </>
                                            ) : (
                                              <>
                                                <RefreshCw className="h-4 w-4 mr-2" />
                                                Resubmit for Approval
                                              </>
                                            )}
                                          </Button>
                                        </div>
                                      )}
                                  </div>

                                  {/* Rejection Details */}
                                  <div className="p-3 bg-destructive/10 rounded-md">
                                    <p className="text-xs font-semibold text-destructive mb-1">
                                      Rejection Reason:
                                    </p>
                                    <p className="text-sm text-foreground">
                                      {mrf.poRejectionReason}
                                    </p>
                                    {mrf.supplyChainComments && (
                                      <>
                                        <p className="text-xs font-semibold text-muted-foreground mt-2 mb-1">
                                          Additional Comments:
                                        </p>
                                        <p className="text-sm text-foreground">
                                          {mrf.supplyChainComments}
                                        </p>
                                      </>
                                    )}
                                  </div>

                                  {/* Invoice/PFI Access */}
                                  {getMRFPFIUrl(mrf as MRF) && (
                                    <div className="flex flex-col gap-2 p-3 bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 rounded-lg mt-3">
                                      <div className="flex items-center gap-2">
                                        <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                        <span className="text-sm font-medium text-blue-900 dark:text-blue-100">
                                          Supporting Document Submitted by Staff
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={() =>
                                            handleDownloadPFI(mrf as MRF)
                                          }
                                          className="border-blue-300 text-blue-700 hover:bg-blue-100 dark:border-blue-700 dark:text-blue-300 dark:hover:bg-blue-900"
                                        >
                                          <Download className="h-4 w-4 mr-2" />
                                          View Invoice
                                        </Button>
                                        {(() => {
                                          const docUrl = getMRFPFIUrl(
                                            mrf as MRF,
                                          );
                                          const shareUrl =
                                            (mrf as any).invoice_onedrive_url ||
                                            (mrf as any).invoiceOneDriveUrl ||
                                            mrf.pfi_share_url ||
                                            mrf.pfiShareUrl;
                                          return (
                                            shareUrl && (
                                              <OneDriveLink
                                                webUrl={shareUrl}
                                                fileName="Supporting Document"
                                                variant="badge"
                                              />
                                            )
                                          );
                                        })()}
                                      </div>
                                    </div>
                                  )}
                                  {((mrf as MRF).attachmentUrl || (mrf as MRF).attachment_url || (mrf as MRF).attachmentShareUrl || (mrf as MRF).attachment_share_url) && (
                                    <div className="mt-3">
                                      <p className="text-xs font-medium text-muted-foreground mb-1">Supporting Document</p>
                                      <a
                                        href={(mrf as MRF).attachmentShareUrl || (mrf as MRF).attachment_share_url || (mrf as MRF).attachmentUrl || (mrf as MRF).attachment_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        download
                                        onClick={(e) => e.stopPropagation()}
                                        className="flex items-center gap-2 text-sm text-blue-600 hover:underline"
                                      >
                                        <FileText className="h-4 w-4" />
                                        {(mrf as MRF).attachmentName || (mrf as MRF).attachment_name || 'Download Attachment'}
                                      </a>
                                    </div>
                                  )}
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      </div>
                    )}

                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <ListControls
                          state={mrfControls}
                          onChange={handleMrfControlsChange}
                          statusOptions={statusOptions}
                          searchPlaceholder="Search by MRF ID, formatted ID, PO number, or requester..."
                        />
                      </div>
                      <TableExportMenu export={mrfTableExport} title="Export MRFs" />
                    </div>

                    {/* Results */}
                    <div className="space-y-4 mt-4">
                      <MrfBulkActionsBar
                        variant="manage"
                        selectedIds={selectedMrfIds}
                        onClear={() => setSelectedMrfIds([])}
                        onDone={() => {
                          void refetchMrfList();
                          void invalidateMrfLists(queryClient);
                        }}
                      />
                      {mrfListError && (
                        <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-medium text-destructive">Failed to load material request forms.</p>
                              <p className="text-muted-foreground">
                                {mrfListErrorDetails?.message || "The server returned an error while loading this list."}
                              </p>
                            </div>
                            <Button variant="outline" size="sm" onClick={() => void refetchMrfList()}>
                              Retry
                            </Button>
                          </div>
                        </div>
                      )}
                      {mrfLoading && mrfRequests.length === 0 ? (
                        <TableSkeleton rows={6} />
                      ) : !mrfLoading && !mrfListError && mrfRequests.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground">
                          <FileText className="mx-auto h-12 w-12 mb-4 opacity-50" />
                          <p>No material request forms found</p>
                        </div>
                      ) : (
                        <>
                          {filteredMRFs.map((request) => {
                            const timerColor = getApprovalTimerColor(request);
                            const rowId = getMrfApiId(request as MRF) || String(request.id);
                            const isSelected = selectedMrfIds.includes(rowId);
                            return (
                              <div
                                key={rowId}
                                className="group flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 p-5 sm:p-6 border rounded-xl hover:shadow-lg hover:border-primary/30 transition-all duration-200 bg-card hover:bg-accent/30 cursor-pointer"
                                onClick={() => handleMRFClick(request)}
                              >
                                <div className="flex items-start gap-4 min-w-0 flex-1">
                                  <MrfSelectCheckbox
                                    checked={isSelected}
                                    onCheckedChange={(next) => {
                                      setSelectedMrfIds((prev) =>
                                        next
                                          ? Array.from(new Set([...prev, rowId]))
                                          : prev.filter((id) => id !== rowId),
                                      );
                                    }}
                                  />
                                  <div className="w-12 h-12 bg-gradient-to-br from-primary/15 to-primary/5 rounded-xl flex items-center justify-center flex-shrink-0 ring-1 ring-primary/10 group-hover:ring-primary/30 transition-all">
                                    <Package className="h-6 w-6 text-primary" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-2.5">
                                      <h3 className="font-semibold text-base sm:text-lg leading-tight mr-1">
                                        {request.title}
                                      </h3>
                                      {request.isResubmission && (
                                        <Badge
                                          variant="outline"
                                          className="text-xs"
                                        >
                                          Resubmission
                                        </Badge>
                                      )}
                                      {/* Executive Approval Indicator */}
                                      {(() => {
                                        const executiveApproved =
                                          (request as any).executiveApproved ||
                                          (request as any).executive_approved ||
                                          isExecutiveApproved(request as MRF);
                                        if (executiveApproved) {
                                          return (
                                            <Badge className="bg-green-500 text-white hover:bg-green-600">
                                              <CheckCircle2 className="h-3 w-3 mr-1" />
                                              Executive Approved
                                            </Badge>
                                          );
                                        }
                                        return null;
                                      })()}
                                      {/* SCD Approval Badge */}
                                      {(() => {
                                        const m = request as any;
                                        // Show SCD badge for:
                                        // 1. Explicit SCD approval fields from backend
                                        // 2. Last action was by supply_chain_director
                                        // 3. At procurement_review stage with any SCD approval (initial approval)
                                        // 4. At later stages that indicate SCD approval (final approval like invoice_approved)
                                        const stage = getMRFStage(request as MRF);
                                        const workflowState = getWorkflowState(
                                          request as MRF,
                                        );

                                        const scdApproved =
                                          m.scd_approved ||
                                          m.scdApproved ||
                                          m.director_approved ||
                                          m.directorApproved ||
                                          m.supply_chain_approved ||
                                          m.supplyChainApproved ||
                                          m.last_action_by_role ===
                                          "supply_chain_director" ||
                                          ((stage === "procurement" ||
                                            stage === "procurement_review") &&
                                            isSupplyChainDirectorInitialApproved(
                                              request as MRF,
                                            )) ||
                                          isSupplyChainApproved(request as MRF);

                                        if (scdApproved) {
                                          return (
                                            <Badge className="bg-purple-500 text-white hover:bg-purple-600">
                                              <CheckCircle2 className="h-3 w-3 mr-1" />
                                              SCD Approved
                                            </Badge>
                                          );
                                        }
                                        return null;
                                      })()}
                                      {/* Overall workflow performance badge — Procurement view only */}
                                      {(() => {
                                        const m = request as MRF;
                                        const stage = getMRFStage(m);
                                        if (stage === "rejected") return null;
                                        const createdRaw = m.created_at || m.date;
                                        if (!createdRaw) return null;
                                        const createdMs = new Date(
                                          createdRaw,
                                        ).getTime();
                                        if (Number.isNaN(createdMs)) return null;
                                        const isCompleted = stage === "completed";
                                        const completionProxy =
                                          m.grn_completed_at ||
                                          m.payment_approved_at ||
                                          m.procurement_review_started_at;
                                        const endMs =
                                          isCompleted && completionProxy
                                            ? new Date(completionProxy).getTime()
                                            : Date.now();
                                        const totalElapsed = endMs - createdMs;
                                        const isDelayed =
                                          totalElapsed > 5 * 24 * 60 * 60 * 1000;
                                        return isDelayed ? (
                                          <Badge className="bg-amber-500 text-white hover:bg-amber-600">
                                            <Clock className="h-3 w-3 mr-1" />
                                            Delayed
                                          </Badge>
                                        ) : (
                                          <Badge className="bg-emerald-500 text-white hover:bg-emerald-600">
                                            <CheckCircle2 className="h-3 w-3 mr-1" />
                                            Efficient
                                          </Badge>
                                        );
                                      })()}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground mb-2.5">
                                      <span className="font-medium">
                                        {getDisplayId(request)}
                                      </span>
                                      <span>•</span>
                                      <span>{request.requester}</span>
                                      <span>•</span>
                                      <span>
                                        {formatDateLagos(getMRFDate(request), {
                                          includeTime: false,
                                          format: "medium",
                                        })}
                                      </span>
                                      <span>•</span>
                                      <span className="font-semibold text-foreground ml-1">
                                        {parseFloat(request.estimatedCost || "0") >
                                          0
                                          ? formatMrfAmount(parseInt(request.estimatedCost), mrfCurrency(request))
                                          : "-"}
                                      </span>
                                    </div>
                                    {request.currentStage && (
                                      <p className="text-xs text-muted-foreground mt-2">
                                        Stage:{" "}
                                        <span className="font-medium">
                                          {getWorkflowStageLabel(
                                            request.currentStage,
                                          )}
                                        </span>
                                      </p>
                                    )}
                                    {/* Invoice/PFI Access */}
                                    {getMRFPFIUrl(request as MRF) && (
                                      <div className="mt-2 flex items-center gap-2 flex-wrap">
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          className="text-xs"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleDownloadPFI(request as MRF);
                                          }}
                                        >
                                          <FileText className="h-3 w-3 mr-1" />
                                          View Invoice
                                        </Button>
                                        {(() => {
                                          const shareUrl =
                                            (request as any).invoice_onedrive_url ||
                                            (request as any).invoiceOneDriveUrl ||
                                            (request as MRF).pfi_share_url ||
                                            (request as MRF).pfiShareUrl;
                                          return (
                                            shareUrl && (
                                              <OneDriveLink
                                                webUrl={shareUrl}
                                                fileName="Supporting Document"
                                                variant="badge"
                                                size="sm"
                                              />
                                            )
                                          );
                                        })()}
                                      </div>
                                    )}
                                    {((request as MRF).attachmentUrl || (request as MRF).attachment_url || (request as MRF).attachmentShareUrl || (request as MRF).attachment_share_url) && (
                                      <div className="mt-3">
                                        <p className="text-xs font-medium text-muted-foreground mb-1">Supporting Document</p>
                                        <a
                                          href={(request as MRF).attachmentShareUrl || (request as MRF).attachment_share_url || (request as MRF).attachmentUrl || (request as MRF).attachment_url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          download
                                          onClick={(e) => e.stopPropagation()}
                                          className="flex items-center gap-2 text-sm text-blue-600 hover:underline"
                                        >
                                          <FileText className="h-4 w-4" />
                                          {(request as MRF).attachmentName || (request as MRF).attachment_name || 'Download Attachment'}
                                        </a>
                                      </div>
                                    )}
                                    {/* Quotations Section - Show if RFQ exists and has quotations */}
                                    {(() => {
                                      const mrfQuotations =
                                        getQuotationsForMRF(request);
                                      const rfq = getRFQForMRF(request);
                                      if (!rfq || mrfQuotations.length === 0)
                                        return null;

                                      return (
                                        <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 rounded-lg">
                                          <div className="flex items-center justify-between mb-3">
                                            <div className="flex items-center gap-2">
                                              <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                              <span className="text-sm font-medium text-blue-900 dark:text-blue-100">
                                                Vendor Quotations (
                                                {mrfQuotations.length})
                                              </span>
                                            </div>
                                          </div>
                                          <div className="space-y-2.5">
                                            {mrfQuotations.map((quotation: any) => (
                                              <div
                                                key={quotation.id}
                                                className="flex flex-col gap-3 p-4 bg-white dark:bg-gray-900 rounded-lg border border-blue-200 dark:border-blue-700 shadow-sm hover:shadow-md hover:border-blue-300 dark:hover:border-blue-600 transition-all"
                                                onClick={(e) => e.stopPropagation()}
                                              >
                                                <div className="min-w-0 space-y-2 pb-3 border-b border-blue-100 dark:border-blue-800/60">
                                                  <p className="text-sm font-medium leading-snug break-words">
                                                    {quotation.vendorName ||
                                                      quotation.vendor_name ||
                                                      "Vendor"}
                                                  </p>
                                                  {(() => {
                                                    const quoteAmount = Number(
                                                      quotation.totalAmount ??
                                                      quotation.total_amount ??
                                                      quotation.total ??
                                                      quotation.price ??
                                                      0,
                                                    );
                                                    const budgetRaw =
                                                      (rfq as any)?.estimatedBudget ??
                                                      (rfq as any)?.estimated_budget ??
                                                      (rfq as any)?.estimatedCost ??
                                                      (rfq as any)?.estimated_cost ??
                                                      (request as MRF).estimatedCost ??
                                                      (request as MRF).estimated_cost ??
                                                      null;
                                                    const budget = Number(budgetRaw) || 0;
                                                    const currency =
                                                      quotation.currency ?? "NGN";

                                                    let amountColor =
                                                      "text-muted-foreground";
                                                    let badge: React.ReactNode = null;
                                                    let bar: React.ReactNode = null;

                                                    if (budget > 0) {
                                                      const diff = quoteAmount - budget;
                                                      const pct = Math.round(
                                                        (diff / budget) * 100,
                                                      );
                                                      const abs = Math.abs(pct);
                                                      let label = "";
                                                      let badgeCls = "";
                                                      if (abs <= 2) {
                                                        label = "At budget";
                                                        badgeCls =
                                                          "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-800";
                                                        amountColor =
                                                          "text-amber-700 dark:text-amber-300";
                                                      } else if (pct < 0) {
                                                        label = `Under budget by ${abs}%`;
                                                        badgeCls =
                                                          "bg-green-100 text-green-800 border-green-300 dark:bg-green-950 dark:text-green-200 dark:border-green-800";
                                                        amountColor =
                                                          "text-green-700 dark:text-green-400";
                                                      } else {
                                                        label = `Over budget by ${pct}%`;
                                                        badgeCls =
                                                          "bg-red-100 text-red-800 border-red-300 dark:bg-red-950 dark:text-red-200 dark:border-red-800";
                                                        amountColor =
                                                          "text-red-700 dark:text-red-400";
                                                      }
                                                      badge = (
                                                        <Badge
                                                          variant="outline"
                                                          className={`text-[10px] ${badgeCls}`}
                                                        >
                                                          {label}
                                                        </Badge>
                                                      );
                                                      const fillPct = Math.min(
                                                        100,
                                                        (quoteAmount / budget) * 100,
                                                      );
                                                      const overPct =
                                                        quoteAmount > budget
                                                          ? Math.min(
                                                            100,
                                                            ((quoteAmount - budget) /
                                                              budget) *
                                                            100,
                                                          )
                                                          : 0;
                                                      bar = (
                                                        <div className="mt-2 h-1.5 w-full max-w-xs rounded bg-muted overflow-hidden flex">
                                                          <div
                                                            className="h-full bg-green-500"
                                                            style={{
                                                              width: `${fillPct}%`,
                                                            }}
                                                          />
                                                          {overPct > 0 && (
                                                            <div
                                                              className="h-full bg-red-500"
                                                              style={{
                                                                width: `${overPct}%`,
                                                              }}
                                                            />
                                                          )}
                                                        </div>
                                                      );
                                                    }

                                                    return (
                                                      <>
                                                        <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1">
                                                          <span>
                                                            Price:{" "}
                                                            <span
                                                              className={`font-semibold ${amountColor}`}
                                                            >
                                                              {formatAmount(
                                                                quoteAmount,
                                                                currency,
                                                              )}
                                                            </span>
                                                          </span>
                                                          {badge}
                                                          {(quotation.deliveryDate ||
                                                            quotation.delivery_date) && (
                                                              <span>
                                                                • Delivery:{" "}
                                                                {new Date(
                                                                  quotation.deliveryDate ||
                                                                  quotation.delivery_date,
                                                                ).toLocaleDateString()}
                                                              </span>
                                                            )}
                                                        </p>
                                                        {bar}
                                                      </>
                                                    );
                                                  })()}
                                                </div>
                                                {(() => {
                                                  // Gate "Generate PO" strictly on workflow state.
                                                  // Initial SCD approval moves MRF to procurement_review (quotation selection).
                                                  // Final SCD sign-off / vendor approval moves it to PO generation states.
                                                  const wfState = getWorkflowState(
                                                    request as MRF,
                                                  );
                                                  const showGeneratePO =
                                                    wfState ===
                                                    "invoice_approved" ||
                                                    wfState ===
                                                    "pending_po_upload" ||
                                                    wfState === "vendor_approved";

                                                  if (showGeneratePO) {
                                                    // Show "Generate PO" button after SCD approval
                                                    // Open the new two-section Create PO form
                                                    const isDraft = Boolean(
                                                      (request as MRF & { is_po_draft?: boolean }).is_po_draft,
                                                    );
                                                    return (
                                                      <Button
                                                        size="sm"
                                                        variant="default"
                                                        className="text-xs w-full"
                                                        onClick={(e) => {
                                                          e.stopPropagation();
                                                          const row = request as MRF;
                                                          const apiId = getMrfApiId(row);
                                                          if (!apiId) {
                                                            toast({
                                                              title: "Missing MRF identifier",
                                                              description:
                                                                "Could not resolve this row's id for PO generation (expected formatted id or mrf id). Try refreshing the list.",
                                                              variant: "destructive",
                                                            });
                                                            return;
                                                          }
                                                          setCreatePOFastTrack(false);
                                                          setCreatePOAllowMissingRfq(
                                                            false,
                                                          );
                                                          setCreatePOMrfId(apiId);
                                                          setCreatePOOpen(true);
                                                        }}
                                                      >
                                                        {isDraft ? "Continue PO Draft" : "Generate PO"}
                                                      </Button>
                                                    );
                                                  } else {
                                                    // Show "Select & Send for Approval" button before SCD approval
                                                    return wfState ===
                                                      "vendor_selected" ? (
                                                      <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="text-xs w-full text-green-600 border-green-600 cursor-not-allowed opacity-75"
                                                        disabled
                                                      >
                                                        ✓ Sent for Approval
                                                      </Button>
                                                    ) : (
                                                      <Button
                                                        size="sm"
                                                        variant="default"
                                                        className="text-xs w-full"
                                                        onClick={(e) => {
                                                          e.stopPropagation();
                                                          setVendorSelectionTarget({
                                                            kind: "mrf",
                                                            request: request as unknown as MRFRequest,
                                                            rfq: rfq as any,
                                                            quotation,
                                                          });
                                                          setVendorSelectionReason("");
                                                          setVendorSelectionDialogOpen(
                                                            true,
                                                          );
                                                        }}
                                                      >
                                                        Select & Send for Approval
                                                      </Button>
                                                    );
                                                  }
                                                })()}
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      );
                                    })()}
                                    {(() => {
                                      const mrfQuotations =
                                        getQuotationsForMRF(request);
                                      const rfq = getRFQForMRF(request);
                                      const wfState = getWorkflowState(
                                        request as MRF,
                                      );
                                      const showGeneratePO =
                                        wfState === "invoice_approved" ||
                                        wfState === "pending_po_upload" ||
                                        wfState === "vendor_approved";
                                      if (!showGeneratePO) return null;
                                      if (rfq && mrfQuotations.length > 0)
                                        return null;

                                      const row = request as MRF;
                                      const apiId = getMrfApiId(row);
                                      if (!apiId) return null;

                                      const isProcurement =
                                        isProcurementOperator(getScmRole(user), user);
                                      if (!isProcurement) return null;

                                      const isDraft = Boolean(
                                        (row as MRF & { is_po_draft?: boolean })
                                          .is_po_draft,
                                      );
                                      return (
                                        <div className="mt-4 rounded-lg border border-dashed border-primary/35 bg-muted/20 p-4">
                                          <p className="text-xs text-muted-foreground mb-2 leading-snug">
                                            No RFQ or quotations on file for this MRF. You can still create a PO using the
                                            fast-track form: enter suppliers and pricing in the price comparison sheet, then
                                            generate the PO for Supply Chain Director approval.
                                          </p>
                                          <Button
                                            size="sm"
                                            variant="default"
                                            className="text-xs"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setCreatePOFastTrack(true);
                                              setCreatePOAllowMissingRfq(true);
                                              setCreatePOMrfId(apiId);
                                              setCreatePOOpen(true);
                                            }}
                                          >
                                            {isDraft
                                              ? "Continue PO (no RFQ)"
                                              : "Generate PO (no RFQ)"}
                                          </Button>
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-3 self-stretch lg:self-center lg:justify-end pt-3 lg:pt-0 lg:pl-3 lg:max-w-[55%] xl:max-w-[50%] border-t lg:border-t-0 lg:border-l border-border/40">
                                  <div className="flex items-center gap-2 flex-shrink-0 pr-1">
                                    {timerColor && (
                                      <span className="flex items-center gap-1.5">
                                        <Clock
                                          className={`h-4 w-4 ${timerColor}`}
                                        />
                                        {getElapsedTimeText(request) && (
                                          <span
                                            className={`text-xs font-medium ${timerColor}`}
                                          >
                                            {getElapsedTimeText(request)}
                                          </span>
                                        )}
                                      </span>
                                    )}
                                    {getMRFStage(request as MRF) ===
                                      "completed" && (
                                        <CheckCircle2 className="h-5 w-5 text-success" />
                                      )}
                                    {getMRFStage(request as MRF) === "rejected" && (
                                      <XCircle className="h-5 w-5 text-destructive" />
                                    )}
                                    <Badge
                                      className={getStatusColor(request.status)}
                                    >
                                      {getMRFStatusBadgeText(request as unknown as MRF)}
                                    </Badge>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2.5">
                                    {/* View Details button - Shown for procurement after the FIRST required approval */}
                                    {(() => {
                                      const isProcurement =
                                        isProcurementOperator(getScmRole(user), user);
                                      const isOversight =
                                        getScmRole(user) === "supply_chain_director" ||
                                        getScmRole(user) === "supply_chain" ||
                                        getScmRole(user) === "executive" ||
                                        getScmRole(user) === "chairman";
                                      const canViewDetails = isProcurement || isOversight;

                                      if (canViewDetails) {
                                        return (
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            className="text-xs"
                                            onClick={(e) => {
                                              e.stopPropagation(); // Prevents clicking the button from firing the outer row click twice
                                              handleMRFClick(request);
                                            }}
                                          >
                                            <FileText className="h-3 w-3 mr-1" />
                                            View Details
                                          </Button>
                                        );
                                      }
                                      return null;
                                    })()}

                                    {/* Upload PO button - Shown when status is pending_po_upload */}
                                    {(() => {
                                      const workflowState = getWorkflowState(
                                        request as MRF,
                                      );
                                      const isProcurement =
                                        isProcurementOperator(getScmRole(user), user);
                                      const isPendingPOUpload =
                                        workflowState === "pending_po_upload";

                                      if (isProcurement && isPendingPOUpload) {
                                        return (
                                          <Button
                                            size="sm"
                                            variant="default"
                                            className="text-xs bg-primary hover:bg-primary/90"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setSelectedMRFForPO(
                                                convertToMRFRequest(request as MRF),
                                              );
                                              setPODialogOpen(true);
                                            }}
                                          >
                                            <Upload className="h-3 w-3 mr-1" />
                                            Upload PO
                                          </Button>
                                        );
                                      }
                                      return null;
                                    })()}
                                    {/* Send Request to Vendors button - Shown after the FIRST required approval */}
                                    {/* The handleGeneratePO function checks canGeneratePO before proceeding */}
                                    {(() => {
                                      const workflowState = getWorkflowState(
                                        request as MRF,
                                      );
                                      const isProcurement =
                                        isProcurementOperator(getScmRole(user), user);
                                      const isPendingPOUpload =
                                        workflowState === "pending_po_upload";
                                      const hasInitialApproval =
                                        isInitialApprovalApproved(request as MRF) ||
                                        isSupplyChainApproved(request as MRF);
                                      const canShowPOButton =
                                        isProcurement &&
                                        !isPendingPOUpload &&
                                        hasInitialApproval &&
                                        (workflowState === "procurement_review" ||
                                          workflowState ===
                                          "supply_chain_director_approved" ||
                                          workflowState === "vendor_selected" ||
                                          workflowState === "invoice_received" ||
                                          workflowState === "invoice_approved" ||
                                          (getMRFStage(request as MRF) ===
                                            "procurement" &&
                                            hasInitialApproval));

                                      if (!canShowPOButton) return null;

                                      // Check if RFQ already exists for this MRF
                                      const existingRFQ = getRFQForMRF(request);
                                      const buttonText = existingRFQ
                                        ? "Send RFQ to Vendors Again"
                                        : "Send RFQ to Vendors";

                                      return (
                                        <Button
                                          size="sm"
                                          variant="default"
                                          className="text-xs"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleGeneratePO(request);
                                          }}
                                        >
                                          <ShoppingCart className="h-3 w-3 mr-1" />
                                          {buttonText}
                                        </Button>
                                      );
                                    })()}
                                    {/* Download PO if available */}
                                    {getMRFPOUrl(request as MRF) && (
                                      <>
                                        {(() => {
                                          const dlKey = poDownloadKey(request as MRF);
                                          const isDl = downloadingPOIds.has(dlKey);
                                          return (
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              className="text-xs"
                                              disabled={isDl}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleDownloadPO(request as MRF);
                                              }}
                                            >
                                              {isDl ? (
                                                <>
                                                  <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                                                  Downloading…
                                                </>
                                              ) : (
                                                <>
                                                  <Download className="h-3 w-3 mr-1" />
                                                  Download PO
                                                </>
                                              )}
                                            </Button>
                                          );
                                        })()}
                                        {/* Delete PO button - only for procurement managers */}
                                        {isProcurementOperator(getScmRole(user), user) && (
                                            <Button
                                              size="sm"
                                              variant="ghost"
                                              className="text-xs text-destructive hover:text-destructive"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleDeletePO(request as MRF);
                                              }}
                                            >
                                              <Trash2 className="h-3 w-3 mr-1" />
                                              Delete PO
                                            </Button>
                                          )}
                                      </>
                                    )}
                                    {/* PM can delete MRFs at any stage (Batch 2 Item 3) */}
                                    {isProcurementOperator(getScmRole(user), user) && (
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          className="text-xs text-destructive hover:text-destructive"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleDeleteMRF(
                                              getMrfApiId(request as MRF),
                                            );
                                          }}
                                        >
                                          <Trash2 className="h-3 w-3" />
                                          Delete
                                        </Button>
                                      )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                          <ServerPaginationBar
                            pagination={mrfPagination}
                            page={mrfPage}
                            onPageChange={setMrfPage}
                          />
                        </>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* All MRFs Tab - Read-only view of every MRF */}
            <TabsContent value="all-mrfs" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>All Material Request Forms</CardTitle>
                  <CardDescription>
                    Complete list of all MRFs across all stages
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {mrfListError ? (
                    <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-4 text-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-medium text-destructive">Failed to load MRFs.</p>
                          <p className="text-muted-foreground">
                            {mrfListErrorDetails?.message || "The server returned an error while loading this list."}
                          </p>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => void refetchMrfList()}>
                          Retry
                        </Button>
                      </div>
                    </div>
                  ) : mrfLoading ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                    </div>
                  ) : mrfRequests.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <FileText className="mx-auto h-12 w-12 mb-4 opacity-50" />
                      <p>No MRFs found</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {mrfRequests.map((mrf) => {
                        const cost = parseFloat(getMRFEstimatedCost(mrf));
                        return (
                          <Card
                            key={mrf.id}
                            className="hover:shadow-md transition-shadow"
                          >
                            <CardContent className="p-4">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-1">
                                    <h3 className="font-semibold truncate">
                                      {mrf.title}
                                    </h3>
                                    {((mrf as any).executive_approved ||
                                      (mrf as any).executiveApproved) && (
                                        <Badge className="bg-green-500 text-white hover:bg-green-600">
                                          <CheckCircle2 className="h-3 w-3 mr-1" />
                                          Executive Approved
                                        </Badge>
                                      )}
                                    {(() => {
                                      const m = mrf as any;
                                      const scdApproved =
                                        m.scd_approved ||
                                        m.scdApproved ||
                                        m.director_approved ||
                                        m.directorApproved ||
                                        m.supply_chain_approved ||
                                        m.supplyChainApproved ||
                                        m.last_action_by_role ===
                                        "supply_chain_director" ||
                                        isSupplyChainApproved(mrf as MRF);
                                      if (scdApproved) {
                                        return (
                                          <Badge className="bg-purple-500 text-white hover:bg-purple-600">
                                            <CheckCircle2 className="h-3 w-3 mr-1" />
                                            SCD Approved
                                          </Badge>
                                        );
                                      }
                                      return null;
                                    })()}
                                  </div>
                                  <p className="text-sm text-muted-foreground">
                                    {getDisplayId(mrf)} • {getMRFRequester(mrf)} •{" "}
                                    {mrf.department || "N/A"}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-2 mt-1">
                                    <span className="text-xs text-muted-foreground">
                                      {formatDateLagos(getMRFDate(mrf), {
                                        includeTime: false,
                                        format: "medium",
                                      })}
                                    </span>
                                    <span className="text-xs font-medium">
                                      {cost > 0
                                        ? formatMrfAmount(cost, mrfCurrency(mrf))
                                        : "-"}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                      Contract:{" "}
                                      {getMRFContractType(mrf) || "N/A"}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Badge className={getStatusColor(mrf.status)}>
                                    {getMRFStatusBadgeText(mrf)}
                                  </Badge>
                                  {isProcurementOperator(getScmRole(user), user) && (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="text-xs text-destructive hover:text-destructive"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleDeleteMRF(getMrfApiId(mrf));
                                        }}
                                      >
                                        <Trash2 className="h-3 w-3 mr-1" />
                                        Delete
                                      </Button>
                                    )}
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  )}
                  <ServerPaginationBar
                    pagination={mrfPagination}
                    page={mrfPage}
                    onPageChange={setMrfPage}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="srf" className="space-y-4">
              <Card>
                <CardHeader>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <CardTitle>Service Request Forms</CardTitle>
                      <CardDescription>
                        List of all service requisition requests
                      </CardDescription>
                    </div>
                    {/* Only employees can create SRF */}
                    {(getScmRole(user) === "employee" ||
                      getScmRole(user) === "general_employee") && (
                        <Button
                          onClick={() => navigate("/procurement/srf/new")}
                          size="sm"
                        >
                          <Plus className="mr-2 h-4 w-4" />
                          New SRF
                        </Button>
                      )}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="mb-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <ListControls
                        state={srfControls}
                        onChange={handleSrfControlsChange}
                        statusOptions={srfStatusOptions}
                        searchPlaceholder="Search by SRF ID, formatted ID, or requester..."
                      />
                    </div>
                    <TableExportMenu export={srfTableExport} title="Export service requests" />
                  </div>
                  <div className="space-y-3">
                    {srfListLoading && filteredSRFs.length === 0 ? (
                      <TableSkeleton rows={4} />
                    ) : filteredSRFs.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                        <p>No service request forms match your filters</p>
                      </div>
                    ) : null}
                    {filteredSRFs.map((request) => {
                      const wf = getSrfWorkflowState(request);
                      const isProcurement =
                        isProcurementOperator(getScmRole(user), user);
                      const isPendingPOUpload = wf === "pending_po_upload";
                      const hasScd = isSrfPastSupplyChainDirectorForRfq(request);
                      const canShowRfqButton =
                        isProcurement &&
                        !isPendingPOUpload &&
                        hasScd &&
                        (wf === "procurement_review" ||
                          wf === "supply_chain_director_approved" ||
                          wf === "vendor_selected" ||
                          wf === "invoice_received" ||
                          wf === "invoice_approved" ||
                          wf === "procurement");
                      const existingRFQ = getRFQForSRF(request);
                      const rfqButtonLabel = existingRFQ
                        ? "Send RFQ to Vendors Again"
                        : "Send RFQ to Vendors";
                      const srfQuotations = getQuotationsForSRF(request);
                      const rfq = existingRFQ;

                      return (
                        <div
                          key={collectSrfIdAliases(request).join("-") || request.id}
                          className="rounded-xl border bg-card p-5 hover:shadow-md transition-shadow"
                        >
                          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                            <div className="flex min-w-0 flex-1 gap-4">
                              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                                <FileText className="h-6 w-6 text-primary" />
                              </div>
                              <div className="min-w-0 flex-1 space-y-1">
                                <p className="text-lg font-semibold leading-tight">
                                  {request.title}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                  {getDisplayId(request)} •{" "}
                                  {getSrfRequesterDisplayName(request)} •{" "}
                                  {formatMRFDate(
                                    (request as { createdAt?: string }).createdAt ||
                                    (request as { created_at?: string }).created_at ||
                                    request.date,
                                  )}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Stage:{" "}
                                  <span className="font-medium text-foreground">
                                    {getWorkflowStageLabel(
                                      request.currentStage || wf || "",
                                    )}
                                  </span>
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <Badge className={getStatusColor(request.status)}>
                                {request.status}
                              </Badge>
                              {canShowRfqButton && (
                                <Button
                                  size="sm"
                                  variant="default"
                                  className="text-xs"
                                  onClick={() => handleGeneratePOForSrf(request)}
                                >
                                  <ShoppingCart className="h-3 w-3 mr-1" />
                                  {rfqButtonLabel}
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setSelectedSRFForDetails(request);
                                  setSRFDetailsDialogOpen(true);
                                  setSearchParams(
                                    (prev) => {
                                      const p = new URLSearchParams(prev);
                                      p.delete("mrf");
                                      p.set("srf", getDisplayId(request));
                                      return p;
                                    },
                                    { replace: true },
                                  );
                                }}
                              >
                                <FileText className="h-4 w-4 mr-2" />
                                View Details
                              </Button>
                            </div>
                          </div>

                          {rfq && srfQuotations.length > 0 && (
                            <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-950">
                              <div className="mb-3 flex items-center gap-2">
                                <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                <span className="text-sm font-medium text-blue-900 dark:text-blue-100">
                                  Vendor quotations ({srfQuotations.length})
                                </span>
                              </div>
                              <div className="space-y-2.5">
                                {srfQuotations.map((quotation: any) => (
                                  <div
                                    key={String(quotation.id ?? quotation.quotation_id)}
                                    className="flex flex-wrap items-center justify-between gap-3 rounded border border-blue-200 bg-white p-3 dark:border-blue-700 dark:bg-gray-900"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm font-medium">
                                        {quotation.vendorName ||
                                          quotation.vendor_name ||
                                          "Vendor"}
                                      </p>
                                      <p className="text-xs text-muted-foreground">
                                        {formatAmount(
                                          Number(
                                            quotation.totalAmount ??
                                            quotation.total_amount ??
                                            quotation.price ??
                                            0,
                                          ),
                                          quotation.currency ?? "NGN",
                                        )}
                                      </p>
                                    </div>
                                    <div className="flex shrink-0 gap-2">
                                      {(() => {
                                        if (wf === "vendor_selected") {
                                          return (
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              className="cursor-not-allowed text-xs text-green-600 opacity-75"
                                              disabled
                                            >
                                              Sent for approval
                                            </Button>
                                          );
                                        }
                                        const showSelect =
                                          wf !== "invoice_approved" &&
                                          wf !== "pending_po_upload" &&
                                          wf !== "vendor_approved" &&
                                          wf !== "po_generated";
                                        if (!showSelect) return null;
                                        return (
                                          <Button
                                            size="sm"
                                            variant="default"
                                            className="text-xs"
                                            onClick={() => {
                                              setVendorSelectionTarget({
                                                kind: "srf",
                                                request,
                                                rfq: rfq as any,
                                                quotation,
                                              });
                                              setVendorSelectionReason("");
                                              setVendorSelectionDialogOpen(true);
                                            }}
                                          >
                                            Select & Send for approval
                                          </Button>
                                        );
                                      })()}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <ServerPaginationBar
                    pagination={srfPagination}
                    page={srfPage}
                    onPageChange={setSrfPage}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="po" className="space-y-4">
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                    <CardTitle>Purchase Orders</CardTitle>
                    <CardDescription>
                      Active procurement POs by default — switch filter to Completed / historical for closed work
                    </CardDescription>
                  </div>
                  {!isLogisticsOverviewOnly && (
                    <Button size="sm" onClick={() => setManualPOOpen(true)}>
                      <Plus className="h-4 w-4 mr-2" />
                      Create PO
                    </Button>
                  )}
                </CardHeader>
                <CardContent>
                  <div className="mb-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <ListControls
                        state={poControls}
                        onChange={handlePoControlsChange}
                        statusOptions={poStatusOptions}
                        searchPlaceholder="Search by PO number, MRF ID, or requester..."
                      />
                    </div>
                    <TableExportMenu export={poTableExport} title="Export purchase orders" />
                  </div>
                  <div className="space-y-3">
                    {filteredPOItems
                      .map((mrf) => {
                        const poNumber = getMRFPONumber(mrf as MRF);
                        const isDraft = Boolean(
                          (mrf as MRF & { is_po_draft?: boolean }).is_po_draft,
                        );
                        const draftSavedAt =
                          (mrf as MRF & { po_draft_saved_at?: string })
                            .po_draft_saved_at || null;
                        const quotation = getQuotationsForMRF(mrf).find(
                          (q: any) =>
                            q.status === "Approved" ||
                            q.status === "approved" ||
                            q.status === "awarded",
                        );
                        const vendorName =
                          quotation?.vendorName ||
                          (mrf as any).vendorName ||
                          (mrf as any).vendor_name ||
                          (mrf as any).selected_vendor?.name ||
                          "N/A";
                        const amount = quotation
                          ? quotation.total_amount ||
                          quotation.totalAmount ||
                          quotation.price ||
                          "0"
                          : getMRFEstimatedCost(mrf as MRF);
                        // The PO's own currency is authoritative (the backend uses it for
                        // the generated PO too). Quotation currency is only a fallback because
                        // normalised quotations default a missing currency to NGN.
                        const amountCurrency =
                          (mrf as MRF).currency ||
                          (quotation && quotation.currency) ||
                          "NGN";
                        const unsignedPOUrl =
                          getMRFPOUrl(mrf as MRF) ||
                          getMRFPOShareUrl(mrf as MRF) ||
                          (mrf as any).unsigned_po_url ||
                          (mrf as any).unsignedPOShareUrl ||
                          null;
                        const workflowState =
                          (mrf as any).workflow_state ||
                          mrf.status ||
                          "Pending";

                        return (
                          <div
                            key={mrf.id}
                            className="rounded-xl border bg-card p-4 sm:p-5 hover:shadow-md transition-smooth space-y-4"
                          >
                            {/* Header: icon + title + status */}
                            <div className="flex items-start gap-3 sm:gap-4">
                              <div className="mt-0.5 w-10 h-10 shrink-0 bg-primary/10 rounded-lg flex items-center justify-center">
                                <ShoppingCart className="h-5 w-5 text-primary" />
                              </div>
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <p
                                    className="font-semibold text-base leading-snug line-clamp-2"
                                    title={mrf.title}
                                  >
                                    {mrf.title}
                                  </p>
                                  {isDraft ? (
                                    <Badge
                                      variant="outline"
                                      className="shrink-0 border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                    >
                                      Draft
                                    </Badge>
                                  ) : (
                                    <Badge
                                      className={`shrink-0 ${getStatusColor(mrf.status)}`}
                                    >
                                      {getWorkflowStageLabel(workflowState)}
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-sm font-medium text-foreground">
                                  {formatPoAmount(amount, amountCurrency)}
                                  <span className="mx-1.5 text-muted-foreground font-normal">·</span>
                                  <span className="text-muted-foreground font-normal">
                                    {formatMRFDate(getMRFDate(mrf as MRF))}
                                  </span>
                                  {isDraft && draftSavedAt && (
                                    <span className="text-muted-foreground font-normal">
                                      {" "}
                                      · Last saved {formatMRFDate(draftSavedAt)}
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>

                            {/* Meta grid — avoids one cramped bullet line */}
                            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2 rounded-lg bg-muted/40 px-3 py-2.5 text-sm">
                              <div className="min-w-0">
                                <dt className="text-xs text-muted-foreground">PO number</dt>
                                <dd
                                  className="truncate font-medium"
                                  title={poNumber || undefined}
                                >
                                  {poNumber || (isDraft ? "Draft — not generated" : "—")}
                                </dd>
                              </div>
                              <div className="min-w-0">
                                <dt className="text-xs text-muted-foreground">MRF</dt>
                                <dd className="truncate font-medium" title={String(getDisplayId(mrf) || "")}>
                                  {getDisplayId(mrf) || "—"}
                                </dd>
                              </div>
                              <div className="min-w-0">
                                <dt className="text-xs text-muted-foreground">Vendor</dt>
                                <dd className="truncate font-medium" title={vendorName}>
                                  {vendorName}
                                </dd>
                              </div>
                            </dl>

                            {/* Actions + QuickBooks on their own row */}
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t pt-3">
                              <QuickBooksSyncControl mrf={mrf as MRF} compact />
                              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                              {isDraft && (
                                <Button
                                  variant="default"
                                  size="sm"
                                  onClick={() => {
                                    const apiId = getMrfApiId(mrf as MRF);
                                    if (!apiId) {
                                      toast({
                                        title: "Missing MRF identifier",
                                        description:
                                          "Could not resolve this draft's id. Try refreshing the list.",
                                        variant: "destructive",
                                      });
                                      return;
                                    }
                                    // Re-open the same CreatePOForm pre-filled
                                    // from backend draft fields (po_draft_saved_at, etc).
                                    const wf = String(
                                      (mrf as MRF & { workflow_state?: string })
                                        .workflow_state || mrf.status || "",
                                    ).toLowerCase();
                                    const noRfq =
                                      getQuotationsForMRF(mrf).length === 0;
                                    setCreatePOFastTrack(noRfq);
                                    setCreatePOAllowMissingRfq(noRfq);
                                    setCreatePOMrfId(apiId);
                                    setCreatePOOpen(true);
                                    void wf;
                                  }}
                                >
                                  Continue Draft
                                </Button>
                              )}
                              {isDraft && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleDiscardDraft(mrf as MRF)}
                                  className="text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/40"
                                >
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  Discard Draft
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setSelectedMRFForPODetails(
                                    mrf as unknown as MRFRequest,
                                  );
                                  setPODetailsDialogOpen(true);
                                }}
                              >
                                <FileText className="h-4 w-4 mr-2" />
                                View Details
                              </Button>
                              {unsignedPOUrl && (
                                (() => {
                                  const dlKey = poDownloadKey(mrf as MRF);
                                  const isDl = downloadingPOIds.has(dlKey);
                                  return (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      disabled={isDl}
                                      onClick={() => {
                                        handleDownloadPO(mrf as MRF);
                                      }}
                                    >
                                      {isDl ? (
                                        <>
                                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                          Downloading…
                                        </>
                                      ) : (
                                        <>
                                          <Download className="h-4 w-4 mr-2" />
                                          Download PO
                                        </>
                                      )}
                                    </Button>
                                  );
                                })()
                              )}
                              {hasEffectivePoIdentity(mrf as MRF) && !isDraft && (
                                (!isPoSignedLocked(mrf) || canUnlockSignedPo(getScmRole(user), user)) && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    const apiId = getMrfApiId(mrf as MRF);
                                    if (!apiId) {
                                      toast({
                                        title: "Missing MRF identifier",
                                        description:
                                          "Could not resolve this PO's MRF id. Try refreshing the list.",
                                        variant: "destructive",
                                      });
                                      return;
                                    }
                                    if (isPoSignedLocked(mrf)) {
                                      setUnlockSignedPo(mrf as MRF);
                                      return;
                                    }
                                    const noRfq =
                                      getQuotationsForMRF(mrf).length === 0;
                                    setCreatePOFastTrack(noRfq);
                                    setCreatePOAllowMissingRfq(noRfq);
                                    setCreatePOMrfId(apiId);
                                    setCreatePOEditMode(true);
                                    setCreatePORevisionMode(isPoPendingRevision(mrf));
                                    setCreatePOOpen(true);
                                  }}
                                  title="Edit this PO and regenerate. The previous version is archived; the SCD's approval queue is replaced with the new revision."
                                >
                                  <Pencil className="h-4 w-4 mr-2" />
                                  Edit PO
                                </Button>
                                )
                              )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    {filteredPOItems.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground">
                        <ShoppingCart className="h-12 w-12 mx-auto mb-4 opacity-50" />
                        {poListError ? (
                          <div className="space-y-3">
                            <p className="text-destructive">Failed to load purchase orders.</p>
                            <p className="text-sm text-muted-foreground">
                              {poListErrorDetails?.message || "The server returned an error while loading this list."}
                            </p>
                            <Button variant="outline" size="sm" onClick={() => void refetchPoList()}>
                              Retry
                            </Button>
                          </div>
                        ) : (
                          <p>
                            {poListLoading
                              ? "Loading purchase orders…"
                              : poPagination?.total === 0
                                ? "No purchase orders or drafts yet"
                                : "No purchase orders match your filters"}
                          </p>
                        )}
                      </div>
                    )}
                    <ServerPaginationBar
                      pagination={poPagination}
                      page={poPage}
                      onPageChange={setPoPage}
                    />
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </PullToRefresh>

      <POGenerationDialog
        open={poDialogOpen}
        onOpenChange={(open) => {
          setPODialogOpen(open);
          if (!open) {
            setRfqCreateSource("mrf");
            setSelectedMRFForPO(null);
          }
        }}
        mrf={selectedMRFForPO}
        onGenerate={handlePOGeneration}
        onSave={handleSavePO}
        isGenerating={poGenerating}
      />

      {/* New PO Generator (two-section form with price comparison sheet) */}
      <CreatePODialog
        open={createPOOpen}
        onOpenChange={(o) => {
          setCreatePOOpen(o);
          if (!o) {
            setCreatePOMrfId(null);
            setCreatePOFastTrack(false);
            setCreatePOAllowMissingRfq(false);
            setCreatePOEditMode(false);
            setCreatePORevisionMode(false);
          }
        }}
      >
        <CreatePODialogContent className="flex w-[95vw] max-w-5xl max-h-[85vh] flex-col gap-4 overflow-hidden p-6">
          <CreatePODialogHeader className="flex-shrink-0 pr-8">
            <CreatePODialogTitle>
              {createPORevisionMode
                ? 'Edit signed purchase order'
                : createPOFastTrack || createPOAllowMissingRfq
                ? 'Create Purchase Order (fast-track)'
                : 'Create Purchase Order'}
            </CreatePODialogTitle>
          </CreatePODialogHeader>
          {createPOMrfId && (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <CreatePOForm
                key={createPOMrfId}
                mrfId={createPOMrfId}
                fastTrack={createPOFastTrack}
                allowMissingRfq={createPOAllowMissingRfq}
                initialEditMode={createPOEditMode}
                revisionMode={createPORevisionMode}
                preloaded={logisticsPoPayload}
                onFinalised={async () => {
                  await refreshPoListAfterSave();
                  void fetchMRFs();
                }}
                onDraftSaved={async () => {
                  await refreshPoListAfterSave();
                  setTab("po");
                }}
                onRequestClose={() => {
                  setCreatePOOpen(false);
                  setCreatePOMrfId(null);
                  setCreatePOFastTrack(false);
                  setCreatePOAllowMissingRfq(false);
                  setCreatePOEditMode(false);
                  setCreatePORevisionMode(false);
                  setLogisticsPoPayload(null);
                }}
              />
            </div>
          )}
        </CreatePODialogContent>
      </CreatePODialog>

      <UnlockSignedPoDialog
        open={Boolean(unlockSignedPo)}
        onOpenChange={(open) => {
          if (!open) setUnlockSignedPo(null);
        }}
        poNumber={unlockSignedPo ? getEffectivePoNumber(unlockSignedPo) : undefined}
        submitting={unlockingSignedPo}
        onConfirm={async (reason) => {
          if (!unlockSignedPo) return;
          const apiId = getMrfApiId(unlockSignedPo);
          if (!apiId) {
            toast({
              title: "Missing MRF identifier",
              variant: "destructive",
            });
            return;
          }
          setUnlockingSignedPo(true);
          try {
            const res = await poApi.unlockForEdit(apiId, reason);
            if (!res.success) {
              toast({
                title: "Could not unlock PO",
                description: res.error || "Please try again.",
                variant: "destructive",
              });
              return;
            }
            const noRfq = getQuotationsForMRF(unlockSignedPo).length === 0;
            setCreatePOFastTrack(noRfq);
            setCreatePOAllowMissingRfq(noRfq);
            setCreatePOMrfId(apiId);
            setCreatePOEditMode(true);
            setCreatePORevisionMode(true);
            setUnlockSignedPo(null);
            setCreatePOOpen(true);
          } finally {
            setUnlockingSignedPo(false);
          }
        }}
      />

      <Dialog
        open={vendorSelectionDialogOpen}
        onOpenChange={(open) => {
          setVendorSelectionDialogOpen(open);
          if (!open && !vendorSelectionSubmitting) {
            setVendorSelectionTarget(null);
            setVendorSelectionReason("");
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Reason for vendor selection</DialogTitle>
            <DialogDescription>
              This justification is sent with your selection and recorded on the
              price comparison (selection reason). Minimum 10 characters.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="vendor-selection-reason">
              Why this vendor / quotation?
            </Label>
            <Textarea
              id="vendor-selection-reason"
              rows={5}
              value={vendorSelectionReason}
              onChange={(e) => setVendorSelectionReason(e.target.value)}
              placeholder="e.g. Best total cost, shortest lead time, meets spec, prior performance…"
              disabled={vendorSelectionSubmitting}
              className="resize-y min-h-[120px]"
            />
            {vendorSelectionTarget && (
              <p className="text-xs text-muted-foreground">
                MRF:{" "}
                {getDisplayId(vendorSelectionTarget.request as unknown as MRF)}{" "}
                · RFQ: {getDisplayId(vendorSelectionTarget.rfq)}
              </p>
            )}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (!vendorSelectionSubmitting) {
                  setVendorSelectionDialogOpen(false);
                  setVendorSelectionTarget(null);
                  setVendorSelectionReason("");
                }
              }}
              disabled={vendorSelectionSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void confirmVendorSelectionSend()}
              disabled={vendorSelectionSubmitting}
            >
              {vendorSelectionSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Sending…
                </>
              ) : (
                "Select & send for approval"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual PO quick-start: creates a backing MRF, then opens CreatePOForm */}
      <ManualPOQuickStartDialog
        open={manualPOOpen}
        onOpenChange={setManualPOOpen}
        onMRFCreated={(newId) => {
          void fetchMRFs();
          setCreatePOFastTrack(true);
          setCreatePOAllowMissingRfq(true);
          setCreatePOMrfId(newId);
          setCreatePOOpen(true);
        }}
      />

      {/* GRN Completion Dialog */}
      {selectedMRFForGRN && (
        <GRNCompletionDialog
          open={grnCompletionDialogOpen}
          onOpenChange={setGrnCompletionDialogOpen}
          mrf={selectedMRFForGRN}
          onSuccess={handleGRNCompletionSuccess}
        />
      )}

      {/* PO Details Dialog */}
      {selectedMRFForPODetails && (
        <Dialog
          open={poDetailsDialogOpen}
          onOpenChange={(open) => {
            setPODetailsDialogOpen(open);
            if (!open) {
              setSearchParams(
                (prev) => {
                  const next = new URLSearchParams(prev);
                  next.delete("open");
                  return next;
                },
                { replace: true },
              );
            }
          }}
        >
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Purchase Order Details</DialogTitle>
              <DialogDescription>
                PO Number:{" "}
                {getMRFPONumber(selectedMRFForPODetails as unknown as MRF)}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-6 mt-4">
              {/* PO Basic Information */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">PO Number</Label>
                  <p className="font-medium">
                    {getMRFPONumber(selectedMRFForPODetails as unknown as MRF)}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground">MRF ID</Label>
                  <p className="font-medium">{getDisplayId(selectedMRFForPODetails)}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Title</Label>
                  <p className="font-medium">{selectedMRFForPODetails.title}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Status</Label>
                  <Badge
                    className={getStatusColor(selectedMRFForPODetails.status)}
                  >
                    {getMRFStatusBadgeText(selectedMRFForPODetails as unknown as MRF)}
                  </Badge>
                </div>
                <div>
                  <Label className="text-muted-foreground">Created Date</Label>
                  <p className="font-medium">
                    {formatMRFDate(
                      getMRFDate(selectedMRFForPODetails as unknown as MRF),
                    )}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Requester</Label>
                  <p className="font-medium">
                    {getMRFRequester(selectedMRFForPODetails as unknown as MRF)}
                  </p>
                </div>
              </div>

              {/* Vendor Information */}
              {(() => {
                const quotation = getQuotationsForMRF(
                  selectedMRFForPODetails as unknown as MRF,
                ).find(
                  (q: any) =>
                    q.status === "Approved" ||
                    q.status === "approved" ||
                    q.status === "awarded",
                );
                if (!quotation) return null;

                return (
                  <div className="border-t pt-4">
                    <h3 className="font-semibold mb-3">Vendor Information</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label className="text-muted-foreground">
                          Vendor Name
                        </Label>
                        <p className="font-medium">
                          {quotation.vendorName || "N/A"}
                        </p>
                      </div>
                      <div>
                        <Label className="text-muted-foreground">
                          Total Amount
                        </Label>
                        <p className="font-medium">
                          {formatAmount(quotation.total, quotation.currency)}
                        </p>
                      </div>
                      <div>
                        <Label className="text-muted-foreground">
                          Delivery Days
                        </Label>
                        <p className="font-medium">
                          {formatDays(quotation.deliveryDays)}
                        </p>
                      </div>
                      <div>
                        <Label className="text-muted-foreground">
                          Payment Terms
                        </Label>
                        <p className="font-medium">
                          {displayString(
                            quotation.paymentTerms ?? quotation.payment_terms,
                          )}
                        </p>
                      </div>
                      {quotation.currency && (
                        <div>
                          <Label className="text-muted-foreground">
                            Currency
                          </Label>
                          <p className="font-medium">{quotation.currency}</p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* PO Items */}
              {(() => {
                const quotation = getQuotationsForMRF(
                  selectedMRFForPODetails as unknown as MRF,
                ).find(
                  (q: any) =>
                    q.status === "Approved" ||
                    q.status === "approved" ||
                    q.status === "awarded",
                );
                const items = quotation?.items || [];

                if (items.length === 0) {
                  // Fallback: show MRF description if no items
                  return (
                    <div className="border-t pt-4">
                      <h3 className="font-semibold mb-3">Description</h3>
                      <p className="text-muted-foreground">
                        {selectedMRFForPODetails.description ||
                          "No items specified"}
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="border-t pt-4">
                    <h3 className="font-semibold mb-3">Items</h3>
                    <div className="space-y-2">
                      {items.map((item: any, idx: number) => (
                        <div key={idx} className="p-3 border rounded-md">
                          <div className="flex justify-between items-start">
                            <div className="flex-1">
                              {item.item_name || item.name ? (
                                <p className="font-medium">
                                  {item.item_name || item.name}
                                </p>
                              ) : (
                                <p className="font-medium text-muted-foreground italic">
                                  Unnamed item
                                </p>
                              )}
                              {item.description && (
                                <p className="text-sm text-muted-foreground mt-1">
                                  {item.description}
                                </p>
                              )}
                              <div className="grid grid-cols-3 gap-4 mt-2 text-sm text-muted-foreground">
                                <span>Quantity: {item.quantity || "N/A"}</span>
                                <span>
                                  Unit Price: ₦
                                  {parseFloat(
                                    item.unit_price || item.unitPrice || "0",
                                  ).toLocaleString()}
                                </span>
                                <span>
                                  Total: ₦
                                  {parseFloat(
                                    item.total_price ||
                                    item.quantity *
                                    (item.unit_price ||
                                      item.unitPrice ||
                                      0) ||
                                    "0",
                                  ).toLocaleString()}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* PO Document */}
              {(() => {
                const unsignedPOUrl =
                  getMRFPOUrl(selectedMRFForPODetails as unknown as MRF) ||
                  getMRFPOShareUrl(selectedMRFForPODetails as unknown as MRF);

                if (!unsignedPOUrl) return null;

                return (
                  <div className="border-t pt-4">
                    <h3 className="font-semibold mb-3">PO Document</h3>
                    <div className="flex gap-2">
                      {(() => {
                        const target = selectedMRFForPODetails as unknown as MRF;
                        const dlKey = poDownloadKey(target);
                        const isDl = downloadingPOIds.has(dlKey);
                        return (
                          <Button
                            disabled={isDl}
                            onClick={() => {
                              handleDownloadPO(target);
                            }}
                          >
                            {isDl ? (
                              <>
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                Downloading…
                              </>
                            ) : (
                              <>
                                <Download className="h-4 w-4 mr-2" />
                                Download Purchase Order
                              </>
                            )}
                          </Button>
                        );
                      })()}
                      <Button
                        variant="destructive"
                        onClick={() => {
                          handleDeletePO(
                            selectedMRFForPODetails as unknown as MRF,
                          );
                        }}
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Delete PO
                      </Button>
                    </div>
                  </div>
                );
              })()}
              {/* Phase 2 — procurement document registry */}
              {canViewProcurementDocuments(user) && (
                <ProcurementDocumentsPanel
                  mrfId={
                    getMrfApiId(selectedMRFForPODetails as unknown as MRF) ||
                    String((selectedMRFForPODetails as any).id ?? "")
                  }
                  restrictToLmTypes={isProcurementReadOnly}
                  readOnly={isProcurementDocumentsReadOnly(user)}
                />
              )}
              {/* Unregistered (RFQ-external) vendor — PM / SCD uploads the invoice on their behalf */}
              {isProcurementOperator(getScmRole(user), user) && (
                <VendorInvoiceOnBehalfCard
                  mrfId={
                    getMrfApiId(selectedMRFForPODetails as unknown as MRF) ||
                    String((selectedMRFForPODetails as any).id ?? "")
                  }
                />
              )}
              {/* Phase 3 — Finance AP workflow gates */}
              <WorkflowGatesPanel
                mrfId={
                  getMrfApiId(selectedMRFForPODetails as unknown as MRF) ||
                  String((selectedMRFForPODetails as any).id ?? "")
                }
                onClosed={() => {
                  void refetchPoList();
                  void invalidatePoLists(queryClient);
                  setSelectedMRFForPODetails(null);
                }}
              />
              {/* Phase 5 — Delivery confirmation checklist (PM) */}
              <DeliveryConfirmationPanel
                mrfId={
                  getMrfApiId(selectedMRFForPODetails as unknown as MRF) ||
                  String((selectedMRFForPODetails as any).id ?? "")
                }
              />
              {/* Phase 6/7 — Finance AP sync (visible per available-actions / routing) */}
              <MrfFinanceSyncSection
                mrfId={
                  getMrfApiId(selectedMRFForPODetails as unknown as MRF) ||
                  String((selectedMRFForPODetails as any).id ?? "")
                }
                mrf={selectedMRFForPODetails as unknown as MRF}
              />
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* GRN Requested Section */}
      {grnRequestedMRFs.length > 0 && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>GRN Requests</CardTitle>
            <CardDescription>
              Complete Goods Received Notes for processed payments
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {grnRequestedMRFs.map((mrf) => (
                <div
                  key={mrf.id}
                  className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-5 border rounded-xl bg-card hover:shadow-md transition-smooth"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="font-semibold text-lg">{mrf.title}</h3>
                      <Badge variant="outline">{getDisplayId(mrf)}</Badge>
                      {getMRFPONumber(mrf) && (
                        <Badge variant="outline">
                          PO: {getMRFPONumber(mrf)}
                        </Badge>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                      <div>
                        <p className="text-muted-foreground text-xs">
                          Requester
                        </p>
                        <p className="font-medium">{getMRFRequester(mrf)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Amount</p>
                        <p className="font-bold text-lg">
                          {formatMrfAmount(
                            getMRFEstimatedCost(mrf),
                            mrfCurrency(mrf),
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">
                          Requested At
                        </p>
                        <p className="font-medium">
                          {mrf.grn_requested_at || mrf.grnRequestedAt
                            ? new Date(
                              mrf.grn_requested_at || mrf.grnRequestedAt,
                            ).toLocaleDateString()
                            : "N/A"}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2 self-start lg:self-center">
                    <Button
                      size="sm"
                      onClick={() => handleCompleteGRN(mrf)}
                      disabled={poGenerating}
                    >
                      {poGenerating ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        <>
                          <FileText className="h-4 w-4 mr-1" />
                          Complete GRN
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this MRF?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the Material Request Form along with
              any linked RFQs, vendor quotations, draft or generated Purchase
              Orders, approvals, and audit history. Vendors who already received
              an RFQ may still hold a copy in their inbox. This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteMRF}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete PO Confirmation Dialog */}
      <AlertDialog
        open={deletePODialogOpen}
        onOpenChange={setDeletePODialogOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Purchase Order?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete the PO for MRF{" "}
              {selectedMRFForPODelete?.id}? This will clear the PO number and
              files, allowing you to regenerate a new PO. The MRF will be reset
              to the procurement stage.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingPO}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeletePO}
              disabled={isDeletingPO}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingPO ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete PO"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Discard PO Draft Confirmation Dialog */}
      <AlertDialog
        open={discardDraftDialogOpen}
        onOpenChange={setDiscardDraftDialogOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard saved PO draft?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the in-progress PO draft for MRF{" "}
              {selectedMRFForDraftDiscard
                ? getDisplayId(selectedMRFForDraftDiscard as MRF)
                : ""}
              . The MRF will return to the procurement stage with no draft to
              resume. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDiscardingDraft}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDiscardDraft}
              disabled={isDiscardingDraft}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDiscardingDraft ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Discarding...
                </>
              ) : (
                "Discard Draft"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* MRF Details Dialog */}
      <Dialog
        open={mrfDetailsDialogOpen}
        onOpenChange={(open) => {
          setMrfDetailsDialogOpen(open);
          if (!open) {
            setMrfFullDetails(null);
            setMrfDetailDocs(null);
            setLoadingQuotations(false);
            setSelectedMRFForDetails(null);
            setSearchParams(
              (prev) => {
                const p = new URLSearchParams(prev);
                p.delete("mrf");
                p.delete("open");
                return p;
              },
              { replace: true },
            );
          }
        }}
      >
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>MRF Full Details</DialogTitle>
            <DialogDescription>
              Complete information about this Material Request Form with all
              quotations and progress
            </DialogDescription>
          </DialogHeader>
          {!selectedMRFForDetails ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            (
              <div className="space-y-6 mt-4">
                {/* Progress Tracker */}
                <MRFProgressTracker
                  mrfId={getMrfApiId(selectedMRFForDetails)}
                  showTitle={true}
                  contractType={
                    (selectedMRFForDetails as any).contract_type ||
                    (selectedMRFForDetails as any).contractType
                  }
                  stageTimestamps={
                    (mrfFullDetails as any)?.stageTimestamps ??
                    (selectedMRFForDetails as any)
                  }
                  paymentSchedule={
                    (mrfFullDetails as any)?.paymentSchedule ??
                    (mrfFullDetails as any)?.payment_schedule ??
                    (selectedMRFForDetails as any).paymentSchedule ??
                    (selectedMRFForDetails as any).payment_schedule ??
                    null
                  }
                  documentsByType={
                    mrfDetailDocs?.documentsByType ??
                    (mrfFullDetails as any)?.documentsByType ??
                    (mrfFullDetails as any)?.procurementDocuments?.documentsByType ??
                    (selectedMRFForDetails as any).documentsByType ??
                    (selectedMRFForDetails as any)?.procurementDocuments?.documentsByType
                  }
                  activeByType={
                    mrfDetailDocs?.activeByType ??
                    (mrfFullDetails as any)?.activeByType ??
                    (mrfFullDetails as any)?.procurementDocuments?.activeByType ??
                    (selectedMRFForDetails as any).activeByType ??
                    (selectedMRFForDetails as any)?.procurementDocuments?.activeByType
                  }
                />

                {/* Basic Information */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">MRF ID</Label>
                    <p className="font-medium font-mono">
                      {getDisplayId(selectedMRFForDetails)}
                    </p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Status</Label>
                    <Badge
                      className={getStatusColor(selectedMRFForDetails.status)}
                    >
                      {selectedMRFForDetails.status}
                    </Badge>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Title</Label>
                    <p className="font-medium">{selectedMRFForDetails.title}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Category</Label>
                    <p className="font-medium">
                      {selectedMRFForDetails.category || "N/A"}
                    </p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Requester</Label>
                    <p className="font-medium">
                      {selectedMRFForDetails.requester || "N/A"}
                    </p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Department</Label>
                    <p className="font-medium">
                      {selectedMRFForDetails.department || "N/A"}
                    </p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">
                      Date Created
                    </Label>
                    <p className="font-medium">
                      {formatDateLagos(getMRFDate(selectedMRFForDetails), {
                        includeTime: false,
                        format: "medium",
                      })}
                    </p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">
                      Estimated Cost
                    </Label>
                    <p className="font-medium text-lg">
                      {formatMrfAmount(
                        parseInt(selectedMRFForDetails.estimatedCost || "0"),
                        mrfCurrency(selectedMRFForDetails),
                      )}
                    </p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Quantity</Label>
                    <p className="font-medium">
                      {selectedMRFForDetails.quantity || "N/A"}
                    </p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">
                      Current Stage
                    </Label>
                    <p className="font-medium capitalize">
                      {getMRFStage(selectedMRFForDetails) || "N/A"}
                    </p>
                  </div>
                </div>

                {/* Description */}
                {selectedMRFForDetails.description && (
                  <div>
                    <Label className="text-muted-foreground">Description</Label>
                    <p className="text-sm mt-1 p-3 bg-muted rounded-md">
                      {selectedMRFForDetails.description}
                    </p>
                  </div>
                )}

                <LineItemPnLSection
                  type="mrf"
                  id={getMrfApiId(selectedMRFForDetails)}
                  initialPnL={
                    (selectedMRFForDetails as { profitAndLoss?: import("@/types").ProfitAndLoss })
                      ?.profitAndLoss ||
                    (mrfFullDetails as { profitAndLoss?: import("@/types").ProfitAndLoss })
                      ?.profitAndLoss ||
                    (mrfFullDetails as { mrf?: { profitAndLoss?: import("@/types").ProfitAndLoss } })
                      ?.mrf?.profitAndLoss
                  }
                />

                {canViewProcurementDocuments(user) && (
                  <ProcurementDocumentsPanel
                    mrfId={getMrfApiId(selectedMRFForDetails)}
                    readOnly={isProcurementDocumentsReadOnly(user)}
                    initialData={
                      mrfDetailDocs ||
                      (selectedMRFForDetails as any)?.procurementDocuments ||
                      (selectedMRFForDetails as any)?.procurement_documents ||
                      undefined
                    }
                  />
                )}

                {/* Supporting Document */}
                {getMRFPFIUrl(selectedMRFForDetails) && (
                  <div>
                    <Label className="text-muted-foreground">
                      Supporting Document
                    </Label>
                    <div className="mt-2 flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDownloadPFI(selectedMRFForDetails)}
                      >
                        <Download className="h-4 w-4 mr-2" />
                        Download Document
                      </Button>
                      {(() => {
                        const shareUrl =
                          (selectedMRFForDetails as any).invoice_onedrive_url ||
                          (selectedMRFForDetails as any).invoiceOneDriveUrl ||
                          selectedMRFForDetails.pfi_share_url ||
                          selectedMRFForDetails.pfiShareUrl;
                        return (
                          shareUrl && (
                            <OneDriveLink
                              webUrl={shareUrl}
                              fileName="Supporting Document"
                              variant="button"
                              size="sm"
                            />
                          )
                        );
                      })()}
                    </div>
                  </div>
                )}

                <AttachmentList
                  attachments={
                    (mrfFullDetails?.mrf as any)?.attachments ??
                    (mrfFullDetails?.mrf as any)?.documents ??
                    selectedMRFForDetails.attachments ??
                    selectedMRFForDetails.documents ??
                    [
                      {
                        downloadUrl:
                          selectedMRFForDetails.attachmentShareUrl ||
                          selectedMRFForDetails.attachment_share_url ||
                          selectedMRFForDetails.attachmentUrl ||
                          selectedMRFForDetails.attachment_url,
                        fileName:
                          selectedMRFForDetails.attachmentName ||
                          selectedMRFForDetails.attachment_name ||
                          "Supporting Document",
                      },
                    ]
                  }
                  empty="No documents attached."
                />

                {/* Executive Approval Section - Highlighted in Green */}
                {(() => {
                  const executiveApproved =
                    (selectedMRFForDetails as any).executiveApproved ||
                    (selectedMRFForDetails as any).executive_approved;
                  const executiveApprovedAt =
                    (selectedMRFForDetails as any).executiveApprovedAt ||
                    (selectedMRFForDetails as any).executive_approved_at;
                  const executiveApprovedBy =
                    (selectedMRFForDetails as any).executiveApprovedBy ||
                    (selectedMRFForDetails as any).executive_approved_by;
                  const executiveRemarks =
                    (selectedMRFForDetails as any).executiveRemarks ||
                    (selectedMRFForDetails as any).executive_remarks;

                  if (executiveApproved) {
                    return (
                      <div className="p-4 bg-green-50 dark:bg-green-950 border-2 border-green-500 rounded-lg">
                        <div className="flex items-center gap-2 mb-2">
                          <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400" />
                          <Label className="text-green-900 dark:text-green-100 font-semibold">
                            Executive Approval
                          </Label>
                          <Badge className="bg-green-500 text-white">
                            Approved
                          </Badge>
                        </div>
                        {executiveApprovedAt && (
                          <p className="text-sm text-green-800 dark:text-green-200">
                            Approved on: {formatMRFDate(executiveApprovedAt)}
                          </p>
                        )}
                        {executiveApprovedBy && (
                          <p className="text-sm text-green-800 dark:text-green-200">
                            Approved by:{" "}
                            {typeof executiveApprovedBy === "object" &&
                              executiveApprovedBy !== null
                              ? executiveApprovedBy.name ||
                              executiveApprovedBy.email ||
                              "Unknown"
                              : executiveApprovedBy}
                            {typeof executiveApprovedBy === "object" &&
                              executiveApprovedBy !== null &&
                              executiveApprovedBy.email &&
                              ` (${executiveApprovedBy.email})`}
                          </p>
                        )}
                        {executiveRemarks && (
                          <p className="text-sm text-green-800 dark:text-green-200 mt-2">
                            <span className="font-semibold">Remarks:</span>{" "}
                            {executiveRemarks}
                          </p>
                        )}
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* SCD Approval Section - Highlighted in Purple */}
                {(() => {
                  const scdApprovedBy =
                    (selectedMRFForDetails as any).scd_approved_by ||
                    (selectedMRFForDetails as any).director_approved_by ||
                    (selectedMRFForDetails as any).supply_chain_approved_by;
                  const scdApprovedAt =
                    (selectedMRFForDetails as any).scd_approved_at ||
                    (selectedMRFForDetails as any).director_approved_at ||
                    (selectedMRFForDetails as any).supply_chain_approved_at;
                  const scdRemarks =
                    (selectedMRFForDetails as any).scd_remarks ||
                    (selectedMRFForDetails as any).director_remarks ||
                    (selectedMRFForDetails as any).supply_chain_remarks;

                  if (scdApprovedBy) {
                    return (
                      <div className="p-4 bg-purple-50 dark:bg-purple-950 border-2 border-purple-500 rounded-lg">
                        <div className="flex items-center gap-2 mb-2">
                          <CheckCircle2 className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                          <Label className="text-purple-900 dark:text-purple-100 font-semibold">
                            Supply Chain Director Approval
                          </Label>
                          <Badge className="bg-purple-500 text-white">
                            Approved
                          </Badge>
                        </div>
                        {scdApprovedAt && (
                          <p className="text-sm text-purple-800 dark:text-purple-200">
                            Approved on: {formatMRFDate(scdApprovedAt)}
                          </p>
                        )}
                        <p className="text-sm text-purple-800 dark:text-purple-200">
                          Approved by:{" "}
                          {typeof scdApprovedBy === "object" &&
                            scdApprovedBy !== null
                            ? scdApprovedBy.name ||
                            scdApprovedBy.email ||
                            "Unknown"
                            : scdApprovedBy}
                        </p>
                        {scdRemarks && (
                          <p className="text-sm text-purple-800 dark:text-purple-200 mt-2">
                            <span className="font-semibold">Remarks:</span>{" "}
                            {scdRemarks}
                          </p>
                        )}
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* Full Approval History */}
                {(() => {
                  const approvalHistory =
                    (selectedMRFForDetails as any).approval_history ||
                    (selectedMRFForDetails as any).approvalHistory ||
                    [];
                  if (approvalHistory.length > 0) {
                    return (
                      <div>
                        <Label className="text-muted-foreground">
                          Approval History
                        </Label>
                        <div className="mt-2 space-y-2">
                          {approvalHistory.map((entry: any, index: number) => (
                            <div key={index} className="p-2 border rounded-md">
                              <p className="text-sm font-medium capitalize">
                                {entry.stage || entry.action || "Unknown"}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {entry.timestamp
                                  ? formatMRFDate(entry.timestamp)
                                  : "N/A"}
                                {entry.remarks && ` • ${entry.remarks}`}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}

                {loadingQuotations && !mrfFullDetails && (
                  <div className="flex items-center text-sm text-muted-foreground py-2">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading quotations…
                  </div>
                )}
                {/* RFQs and Quotations from Full Details API */}
                {mrfFullDetails ? (
                  <>
                    {/* RFQs Section */}
                    {mrfFullDetails.rfqs && mrfFullDetails.rfqs.length > 0 && (
                      <div>
                        <Label className="text-muted-foreground mb-2 block">
                          Related RFQs ({mrfFullDetails.rfqs.length})
                        </Label>
                        <div className="space-y-3">
                          {mrfFullDetails.rfqs.map((rfq: any) => (
                            <div
                              key={rfq.id}
                              className="p-4 bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 rounded-md"
                            >
                              <div className="flex items-center justify-between mb-2">
                                <p className="font-medium">RFQ ID: {getDisplayId(rfq)}</p>
                                <Badge className={getStatusColor(rfq.status)}>
                                  {rfq.status}
                                </Badge>
                              </div>
                              <p className="text-sm font-medium mb-1">
                                {rfq.title}
                              </p>
                              {rfq.deadline && (
                                <p className="text-xs text-muted-foreground">
                                  Deadline:{" "}
                                  {new Date(rfq.deadline).toLocaleDateString()}
                                </p>
                              )}
                              {rfq.vendors && rfq.vendors.length > 0 && (
                                <p className="text-xs text-muted-foreground mt-1">
                                  Sent to {rfq.vendors.length} vendor(s)
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Statistics */}
                    {mrfFullDetails.statistics && (
                      <div>
                        <Label className="text-muted-foreground mb-2 block">
                          Quotation Statistics
                        </Label>
                        <div className="grid grid-cols-4 gap-4">
                          <Card>
                            <CardContent className="pt-4">
                              <p className="text-sm text-muted-foreground">
                                Total Quotations
                              </p>
                              <p className="text-xl font-bold">
                                {mrfFullDetails.statistics.totalQuotations || 0}
                              </p>
                            </CardContent>
                          </Card>
                          <Card>
                            <CardContent className="pt-4">
                              <p className="text-sm text-muted-foreground">
                                Lowest Bid
                              </p>
                              <p className="text-xl font-bold text-success">
                                ₦
                                {mrfFullDetails.statistics.lowestBid?.toLocaleString() ||
                                  "N/A"}
                              </p>
                            </CardContent>
                          </Card>
                          <Card>
                            <CardContent className="pt-4">
                              <p className="text-sm text-muted-foreground">
                                Highest Bid
                              </p>
                              <p className="text-xl font-bold">
                                ₦
                                {mrfFullDetails.statistics.highestBid?.toLocaleString() ||
                                  "N/A"}
                              </p>
                            </CardContent>
                          </Card>
                          <Card>
                            <CardContent className="pt-4">
                              <p className="text-sm text-muted-foreground">
                                Average Bid
                              </p>
                              <p className="text-xl font-bold text-primary">
                                ₦
                                {Math.round(
                                  mrfFullDetails.statistics.averageBid || 0,
                                ).toLocaleString()}
                              </p>
                            </CardContent>
                          </Card>
                        </div>
                      </div>
                    )}

                    {/* All Quotations */}
                    {mrfFullDetails.quotations &&
                      mrfFullDetails.quotations.length > 0 && (
                        <div>
                          <Label className="text-muted-foreground mb-2 block">
                            All Vendor Quotations (
                            {mrfFullDetails.quotations.length})
                          </Label>
                          <div className="space-y-3">
                            {mrfFullDetails.quotations.map((item: any) => {
                              const n = normalizeQuotation(item);
                              const quotation = item.quotation || item;
                              const vendor = item.vendor || {};
                              return (
                                <div
                                  key={quotation.id || item.id}
                                  className="p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                                >
                                  <div className="flex justify-between items-start mb-3">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-2 mb-2">
                                        <p className="font-semibold">
                                          {n.vendorName ||
                                            vendor.name ||
                                            vendor.company_name ||
                                            "Unknown Vendor"}
                                        </p>
                                        {vendor.rating && (
                                          <div className="flex items-center gap-1">
                                            <Star className="h-3 w-3 text-amber-500 fill-amber-500" />
                                            <span className="text-xs">
                                              {vendor.rating}
                                            </span>
                                          </div>
                                        )}
                                      </div>
                                      <p className="text-xs text-muted-foreground mb-2">
                                        Quotation ID: {quotation.id || item.id}{" "}
                                        • RFQ: {quotation.rfqId || item.rfqId}
                                      </p>
                                      {quotation.rfqTitle && (
                                        <p className="text-sm font-medium text-primary mb-2">
                                          {quotation.rfqTitle}
                                        </p>
                                      )}
                                    </div>
                                    <Badge
                                      className={getStatusColor(
                                        quotation.status || "Pending",
                                      )}
                                    >
                                      {quotation.status || "Pending"}
                                    </Badge>
                                  </div>
                                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                                    <div>
                                      <p className="text-muted-foreground">
                                        Total Amount
                                      </p>
                                      <p className="font-semibold text-lg">
                                        {formatAmount(n.total, n.currency)}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-muted-foreground">
                                        Delivery Days
                                      </p>
                                      <p className="font-medium">
                                        {formatDays(n.deliveryDays)}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-muted-foreground">
                                        Payment Terms
                                      </p>
                                      <p className="font-medium">
                                        {displayString(n.paymentTerms)}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-muted-foreground">
                                        Validity
                                      </p>
                                      <p className="font-medium">
                                        {formatDays(n.validityDays)}
                                      </p>
                                    </div>
                                  </div>
                                  {quotation.notes && (
                                    <div className="mt-3 p-2 bg-muted rounded text-sm">
                                      <p className="font-medium mb-1">Notes:</p>
                                      <p className="text-muted-foreground">
                                        {quotation.notes}
                                      </p>
                                    </div>
                                  )}
                                  {(() => {
                                    const docs = normalizeAttachments(
                                      quotation.attachments,
                                    );
                                    if (docs.length === 0) return null;
                                    return (
                                      <div className="mt-3">
                                        <p className="text-xs font-medium mb-2">
                                          Supporting Documents ({docs.length})
                                        </p>
                                        <div className="space-y-2">
                                          {docs.map((doc, idx) => (
                                            <div
                                              key={idx}
                                              className="flex items-center justify-between gap-2 p-2 border rounded-md bg-background"
                                            >
                                              <div className="flex items-center gap-2 min-w-0">
                                                <FileText className="h-3.5 w-3.5 shrink-0" />
                                                <span className="text-xs truncate">
                                                  {doc.name}
                                                </span>
                                              </div>
                                              <a
                                                href={doc.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-xs text-primary hover:underline shrink-0"
                                              >
                                                View Document
                                              </a>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    );
                                  })()}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                  </>
                ) : (
                  <>
                    {/* Fallback to local data if full details not loaded */}
                    {/* RFQ Information */}
                    {(() => {
                      const rfq = getRFQForMRF(selectedMRFForDetails);
                      if (rfq) {
                        return (
                          <div>
                            <Label className="text-muted-foreground">
                              Related RFQ
                            </Label>
                            <div className="mt-2 p-3 bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 rounded-md">
                              <p className="font-medium">RFQ ID: {getDisplayId(rfq)}</p>
                              <p className="text-sm text-muted-foreground">
                                Status: {rfq.status}
                              </p>
                              {rfq.deadline && (
                                <p className="text-sm text-muted-foreground">
                                  Deadline:{" "}
                                  {new Date(rfq.deadline).toLocaleDateString()}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      }
                      return null;
                    })()}

                    {/* Quotations */}
                    {(() => {
                      const mrfQuotations = getQuotationsForMRF(
                        selectedMRFForDetails,
                      );
                      if (mrfQuotations.length > 0) {
                        return (
                          <div>
                            <Label className="text-muted-foreground">
                              Vendor Quotations ({mrfQuotations.length})
                            </Label>
                            <div className="mt-2 space-y-2">
                              {mrfQuotations.map((quotation: any) => (
                                <div
                                  key={quotation.id}
                                  className="p-3 border rounded-md"
                                >
                                  <div className="flex justify-between items-start">
                                    <div>
                                      <p className="font-medium">
                                        {quotation.vendorName ||
                                          quotation.vendor_name ||
                                          "Vendor"}
                                      </p>
                                      <p className="text-sm text-muted-foreground">
                                        Price: ₦
                                        {parseFloat(
                                          quotation.price ||
                                          quotation.total_amount ||
                                          "0",
                                        ).toLocaleString()}
                                        {quotation.deliveryDate &&
                                          ` • Delivery: ${new Date(quotation.deliveryDate).toLocaleDateString()}`}
                                      </p>
                                      {quotation.notes && (
                                        <p className="text-xs text-muted-foreground mt-1">
                                          {quotation.notes}
                                        </p>
                                      )}
                                    </div>
                                    <Badge
                                      className={getStatusColor(
                                        quotation.status || "Pending",
                                      )}
                                    >
                                      {quotation.status || "Pending"}
                                    </Badge>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </>
                )}
              </div>
            )
          )}
        </DialogContent>
      </Dialog>

      {/* SRF Details Dialog */}
      {selectedSRFForDetails && (
        <Dialog
          open={srfDetailsDialogOpen}
          onOpenChange={(open) => {
            setSRFDetailsDialogOpen(open);
            if (!open) {
              setSelectedSRFForDetails(null);
              setSearchParams(
                (prev) => {
                  const p = new URLSearchParams(prev);
                  p.delete("srf");
                  return p;
                },
                { replace: true },
              );
            }
          }}
        >
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Service Request Form Details</DialogTitle>
              <DialogDescription>
                {selectedSRFForDetails.title}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-6 mt-4">
              <SRFDetailPanel
                detail={selectedSRFForDetails as SRFRequest}
                trackerShowTitle
              />
              <LineItemPnLSection
                type="srf"
                id={String(selectedSRFForDetails.id)}
                initialPnL={
                  (selectedSRFForDetails as { profitAndLoss?: import("@/types").ProfitAndLoss })
                    .profitAndLoss
                }
              />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </DashboardLayout>
  );
};

export default Procurement;
