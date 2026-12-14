import { lazy, Suspense, useState, useEffect, useMemo, useCallback } from "react";
import { UnregisteredBadge } from "@/components/rfq/RfqBadges";
import { useScmAppRefreshListener } from "@/hooks/useScmAppRefreshListener";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Users, TrendingUp, FileCheck, Plus, Star, Download, Trash2, FileText, Mail, Phone, MapPin, Building, Globe, Calendar, Loader2, Copy, Check, MessageSquare, Send, AlertTriangle, AlertCircle, RefreshCw } from "lucide-react";
import { VENDOR_DOCUMENT_REQUIREMENTS, VENDOR_CATEGORIES } from "@/types/vendor-registration";
import { parseVendorCategoriesApiPayload, isOthersVendorCategoryLabel, formatVendorCategoryDisplay, pickCategoryOtherFromUnknown } from "@/utils/vendorCategoriesApi";
import { VendorBankDetailsSection } from "@/components/vendors/VendorBankDetailsSection";
import { Textarea } from "@/components/ui/textarea";
import VendorRegistrationsList from "@/components/VendorRegistrationsList";
import { useAuth } from "@/contexts/AuthContext";
import { getScmRole } from "@/utils/scmRole";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import { useApp } from "@/contexts/AppContext";
import { API_BASE_URL } from "@/config/api";
import { vendorApi, dashboardApi } from "@/services/api";
import { usePaginatedListQuery } from "@/hooks/usePaginatedListQuery";
import { queryKeys } from "@/lib/queryKeys";
import { STABLE_QUERY_OPTIONS } from "@/lib/queryOptions";
import { invalidateVendorLists } from "@/lib/invalidateScmCache";
import { VendorRegistration, Vendor } from "@/types";
import { getPendingVendorRegistrations } from "@/services/pendingVendorRegistrations";
import { resolveTotalVendorCount } from "@/utils/normalizeProcurementDashboard";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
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
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ServerPaginationBar } from "@/components/ui/ServerPaginationBar";
import type { PaginationMeta } from "@/types/pagination";
import { VENDOR_DIRECTORY_EXPORT_ROLES } from "@/utils/vendorDirectoryExport";
import { VendorProfileEditDialog } from "@/components/VendorProfileEditDialog";

const VendorDirectoryExportDialog = lazy(() =>
  import("@/components/vendors/VendorDirectoryExportDialog").then((module) => ({
    default: module.VendorDirectoryExportDialog,
  })),
);

const Vendors = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { vendors: contextVendors } = useApp();
  const { user } = useAuth();
  const canEditProfileDetails =
    getScmRole(user) === "procurement_manager" || getScmRole(user) === "supply_chain_director";
  const canManageVendors =
    getScmRole(user) === "procurement_manager" ||
    getScmRole(user) === "supply_chain_director" ||
    getScmRole(user) === "procurement" ||
    getScmRole(user) === "admin";
  const canDeleteVendors =
    getScmRole(user) === "procurement_manager" ||
    getScmRole(user) === "supply_chain_director" ||
    getScmRole(user) === "executive" ||
    getScmRole(user) === "chairman" ||
    getScmRole(user) === "admin";
  const scmRole = getScmRole(user);
  const canExportVendorDirectory =
    scmRole != null && (VENDOR_DIRECTORY_EXPORT_ROLES as readonly string[]).includes(scmRole);
  const queryClient = useQueryClient();
  const [addVendorDialogOpen, setAddVendorDialogOpen] = useState(false);
  const [selectedVendor, setSelectedVendor] = useState<any>(null);
  const [vendorDetailsOpen, setVendorDetailsOpen] = useState(false);
  const [contactDialogOpen, setContactDialogOpen] = useState(false);
  const [kycReviewOpen, setKycReviewOpen] = useState(false);
  const [reviewingVendor, setReviewingVendor] = useState<VendorRegistration | null>(null);
  const [contactTo, setContactTo] = useState("");
  const [contactSubject, setContactSubject] = useState("");
  const [contactMessage, setContactMessage] = useState("");
  const [vendorRegistrations, setVendorRegistrations] = useState<VendorRegistration[]>([]);
  const [loadingRegistrations, setLoadingRegistrations] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [loadingVendorProfile, setLoadingVendorProfile] = useState(false);
  const [deleteVendorDialogOpen, setDeleteVendorDialogOpen] = useState(false);
  const [vendorToDelete, setVendorToDelete] = useState<any>(null);
  const [isDeletingVendor, setIsDeletingVendor] = useState(false);
  const [selectedDirectoryIds, setSelectedDirectoryIds] = useState<string[]>([]);
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [vendorPage, setVendorPage] = useState(1);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [directorySearch, setDirectorySearch] = useState("");
  const [debouncedDirectorySearch, setDebouncedDirectorySearch] = useState("");

  // Admin profile-edit dialog (backfill of legacy NULL fields)
  const [editVendor, setEditVendor] = useState<{ id: number | string; name: string } | null>(null);
  
  // Rating and comments state
  const [vendorComments, setVendorComments] = useState<Array<{ id: string; comment: string; rating: number; createdAt: string; createdBy: string | { id: number; name: string; email: string } }>>([]);
  const [newRating, setNewRating] = useState(0);
  const [newComment, setNewComment] = useState("");
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  
  // Dashboard stats from API
  const [dashboardStats, setDashboardStats] = useState({
    totalVendors: 0,
    activeVendors: 0,
    pendingRegistrations: 0,
    avgRating: 0,
    onTimeDelivery: 0,
  });
  const [loadingStats, setLoadingStats] = useState(true);
  
  // New vendor form
  const [newVendorName, setNewVendorName] = useState("");
  const [newVendorCategory, setNewVendorCategory] = useState("");
  const [newVendorCategoryOther, setNewVendorCategoryOther] = useState("");
  const [inviteCategoryOptions, setInviteCategoryOptions] = useState<string[]>(() => [...VENDOR_CATEGORIES]);
  const [newVendorEmail, setNewVendorEmail] = useState("");
  const [isInvitingVendor, setIsInvitingVendor] = useState(false);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedDirectorySearch(directorySearch), 300);
    return () => window.clearTimeout(handle);
  }, [directorySearch]);

  useEffect(() => {
    setVendorPage(1);
  }, [debouncedDirectorySearch]);

  useEffect(() => {
    if (!addVendorDialogOpen) return;
    let cancelled = false;
    (async () => {
      const res = await vendorApi.getCategories();
      if (cancelled || !res.success || res.data == null) return;
      const { categoryLabels } = parseVendorCategoriesApiPayload(res.data);
      if (categoryLabels.length > 0) {
        setInviteCategoryOptions(categoryLabels);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [addVendorDialogOpen]);


  // Copy to clipboard helper
  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({
        title: "Copied!",
        description: "Password copied to clipboard",
      });
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  // Credential reset handler
  const handleResetVendorPassword = async (vendorId: string, vendorName: string) => {
    setIsResettingPassword(true);
    try {
      const response = await vendorApi.updateCredentials(vendorId, { resetPassword: true });
      if (response.success && response.data?.temporaryPassword) {
        const tempPassword = response.data.temporaryPassword;
        toast({
          title: "Password Reset Successful",
          description: (
            <div className="space-y-2">
              <p>New temporary password for {vendorName}:</p>
              <div className="flex items-center gap-2 p-2 bg-muted rounded-md">
                <code className="text-sm font-mono font-medium flex-1">{tempPassword}</code>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => copyToClipboard(tempPassword)}
                  className="h-7 w-7 p-0 shrink-0"
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">The vendor has been notified via email.</p>
            </div>
          ),
          duration: 30000,
        });
      } else if (response.success) {
        toast({
          title: "Password Reset",
          description: `Password has been reset for ${vendorName}. The vendor has been notified via email.`,
        });
      } else {
        toast({
          title: "Error",
          description: response.error || "Failed to reset password",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to reset password",
        variant: "destructive",
      });
    } finally {
      setIsResettingPassword(false);
    }
  };

  // View vendor profile with full details
  const handleViewVendorProfile = async (vendor: any) => {
    setSelectedVendor(vendor);
    setVendorDetailsOpen(true);
    setLoadingVendorProfile(true);
    setVendorComments([]);
    setNewRating(0);
    setNewComment("");
    
    try {
      const [profileResponse, commentsResponse] = await Promise.all([
        vendorApi.getById(vendor.id),
        vendorApi.getComments(vendor.id)
      ]);
      
      if (profileResponse.success && profileResponse.data) {
        const apiData = profileResponse.data as any;
        const fullVendor = {
          ...vendor,
          ...apiData,
          id: vendor.id, // Keep original ID
          name: apiData.name || apiData.company_name || vendor.name,
          category: apiData.category ?? vendor.category,
          categoryOther:
            pickCategoryOtherFromUnknown(apiData) ??
            pickCategoryOtherFromUnknown(vendor) ??
            vendor.categoryOther ??
            null,
        };
        setSelectedVendor(fullVendor);
      }
      
      if (commentsResponse.success && commentsResponse.data) {
        setVendorComments(commentsResponse.data);
      }
    } catch (error) {
      console.error('Failed to fetch full vendor profile:', error);
    } finally {
      setLoadingVendorProfile(false);
    }
  };

  // Submit vendor rating and comment
  const handleSubmitRating = async () => {
    if (!selectedVendor || newRating === 0) {
      toast({
        title: "Rating Required",
        description: "Please select a rating before submitting",
        variant: "destructive",
      });
      return;
    }

    setIsSubmittingRating(true);
    try {
      const response = await vendorApi.updateRating(selectedVendor.id, {
        rating: newRating,
        comment: newComment,
      });

      if (response.success && response.data) {
        // Update the vendor's rating in the UI
        setSelectedVendor((prev: any) => ({
          ...prev,
          rating: response.data!.rating,
        }));
        
        // Add new comment to the list
        if (response.data.comments) {
          setVendorComments(response.data.comments);
        }
        
        await invalidateVendorLists(queryClient);

        setNewRating(0);
        setNewComment("");
        
        toast({
          title: "Rating Submitted",
          description: "Vendor rating and comment have been saved",
        });
      } else {
        toast({
          title: "Error",
          description: response.error || "Failed to submit rating",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to submit rating",
        variant: "destructive",
      });
    } finally {
      setIsSubmittingRating(false);
    }
  };

  // Refresh dashboard stats
  const refreshDashboardStats = async () => {
    try {
      const response = await dashboardApi.getProcurementManagerDashboard();
      if (response.success && response.data) {
        const stats = response.data.stats;
        const total = resolveTotalVendorCount(stats, undefined);
        setDashboardStats({
          totalVendors: total,
          activeVendors: total,
          pendingRegistrations: stats?.pendingKYC || (response.data.pendingRegistrations as unknown as unknown[] | undefined)?.length || 0,
          avgRating: stats?.avgRating || 0,
          onTimeDelivery: stats?.onTimeDelivery || 0,
        });
      }
    } catch (error) {
      console.error('Failed to refresh stats:', error);
    }
  };

  // Delete vendor handler
  const handleDeleteVendor = async () => {
    if (!vendorToDelete) return;
    
    
    setIsDeletingVendor(true);
    try {
      const response = await vendorApi.delete(vendorToDelete.id);
      if (response.success) {
        toast({
          title: "Vendor Deleted",
          description: `${vendorToDelete.name} has been removed from the system.`,
        });
        setDashboardStats(prev => ({
          ...prev,
          totalVendors: Math.max(0, prev.totalVendors - 1),
          activeVendors: Math.max(0, prev.activeVendors - 1),
        }));
        await invalidateVendorLists(queryClient);
        refreshDashboardStats();
        
        setDeleteVendorDialogOpen(false);
        setVendorDetailsOpen(false);
        setVendorToDelete(null);
        setSelectedVendor(null);
      } else {
        toast({
          title: "Error",
          description: response.error || "Failed to delete vendor",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to delete vendor",
        variant: "destructive",
      });
    } finally {
      setIsDeletingVendor(false);
    }
  };

  const toggleDirectorySelection = (vendorId: string, checked: boolean) => {
    setSelectedDirectoryIds((prev) =>
      checked ? [...new Set([...prev, vendorId])] : prev.filter((id) => id !== vendorId),
    );
  };

  const toggleSelectAllDirectory = (checked: boolean) => {
    setSelectedDirectoryIds(checked ? vendors.map((v) => v.id) : []);
  };

  const handleBulkDeleteVendors = async () => {
    if (selectedDirectoryIds.length === 0) return;

    setIsBulkDeleting(true);
    try {
      const response = await vendorApi.bulkDelete(selectedDirectoryIds);
      const deleted = response.data?.deleted ?? [];
      const failed = response.data?.failed ?? [];

      if (deleted.length > 0) {
        setDashboardStats((prev) => ({
          ...prev,
          totalVendors: Math.max(0, prev.totalVendors - deleted.length),
          activeVendors: Math.max(0, prev.activeVendors - deleted.length),
        }));
        await invalidateVendorLists(queryClient);
        refreshDashboardStats();
      }

      if (failed.length === 0 && deleted.length > 0) {
        toast({
          title: "Vendors deleted",
          description: `${deleted.length} vendor(s) removed from the directory.`,
        });
      } else if (deleted.length > 0) {
        toast({
          title: "Partial delete",
          description: `${deleted.length} deleted, ${failed.length} could not be removed.`,
          variant: "destructive",
        });
      } else {
        toast({
          title: "Delete failed",
          description: failed[0]?.error || response.error || "No vendors were deleted.",
          variant: "destructive",
        });
      }

      setSelectedDirectoryIds(failed.map((row) => row.vendorId));
      setBulkDeleteDialogOpen(false);

      if (selectedVendor && deleted.some((row) => row.vendorId === selectedVendor.id)) {
        setVendorDetailsOpen(false);
        setSelectedVendor(null);
      }
    } catch (error: unknown) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete vendors",
        variant: "destructive",
      });
    } finally {
      setIsBulkDeleting(false);
    }
  };

  // Open contact dialog with pre-filled vendor email
  const handleOpenContactDialog = () => {
    if (selectedVendor) {
      setContactTo(selectedVendor.email || '');
      setContactSubject(`Inquiry for ${selectedVendor.name}`);
      setContactMessage('');
    }
    setContactDialogOpen(true);
  };

  // Fetch vendor registrations directly so both procurement and procurement managers can access them
  const fetchVendorPageData = useCallback(async () => {
    setLoadingRegistrations(true);
    setLoadingStats(true);
    try {
      const [pendingRegsResponse, dashboardResponse] = await Promise.all([
        getPendingVendorRegistrations(),
        dashboardApi.getProcurementManagerDashboard(),
      ]);

      if (pendingRegsResponse.success && pendingRegsResponse.data) {
        setVendorRegistrations(pendingRegsResponse.data);
      }

      if (dashboardResponse.success && dashboardResponse.data) {
        const stats = dashboardResponse.data.stats;
        const total = resolveTotalVendorCount(stats, undefined);
        setDashboardStats({
          totalVendors: total,
          activeVendors: total,
          pendingRegistrations:
            stats?.pendingKYC ||
            (dashboardResponse.data.pendingRegistrations as unknown as unknown[] | undefined)?.length ||
            (pendingRegsResponse.data as unknown as unknown[] | undefined)?.length ||
            0,
          avgRating: stats?.avgRating || 0,
          onTimeDelivery: stats?.onTimeDelivery || 0,
        });
      } else {
        setDashboardStats((prev) => ({
          ...prev,
          pendingRegistrations: pendingRegsResponse.data?.length || 0,
        }));
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to load vendor registrations",
        variant: "destructive",
      });
    } finally {
      setLoadingRegistrations(false);
      setLoadingStats(false);
    }
  }, [toast]);

  useEffect(() => {
    void fetchVendorPageData();
  }, [fetchVendorPageData]);

  // Fetch vendor directory (server-side pagination)
  const hasDirectoryFilters = debouncedDirectorySearch.trim().length > 0;

  const exportFilters = {
    search: debouncedDirectorySearch.trim() || undefined,
  };

  const vendorListParams = useMemo(
    () => ({
      page: vendorPage,
      per_page: 25,
      search: debouncedDirectorySearch.trim() || undefined,
    }),
    [vendorPage, debouncedDirectorySearch],
  );

  const {
    items: vendorApiItems,
    pagination: vendorPagination,
    isLoading: loadingVendors,
    refetch: refetchVendorDirectory,
  } = usePaginatedListQuery({
    queryKey: queryKeys.vendors.list(vendorListParams),
    queryFn: () => vendorApi.list(vendorListParams),
    ...STABLE_QUERY_OPTIONS,
  });

  const vendors = useMemo(() => {
    if (vendorApiItems.length === 0 && contextVendors.length > 0 && loadingVendors) {
      return contextVendors;
    }
    return vendorApiItems.map((vendor: any) => ({
      id: vendor.id,
      displayId: vendor.vendor_id || `V${String(vendor.id).padStart(3, "0")}`,
      name: vendor.name || vendor.company_name,
      category: vendor.category || "Unknown",
      categoryOther: pickCategoryOtherFromUnknown(vendor) ?? null,
      status: vendor.status || "Active",
      kyc: vendor.kyc_status || "Verified",
      rating: vendor.rating || 0,
      orders: Math.max(
        Number(vendor.total_orders ?? vendor.totalOrders ?? 0),
        Number(vendor.performance?.total_pos ?? 0),
      ),
      email: vendor.email || "",
      phone: vendor.phone || "",
      address: vendor.address || "",
      taxId: vendor.tax_id || vendor.taxId || "",
      contactPerson: vendor.contact_person || vendor.contactPerson || "",
      documents: vendor.documents || [],
      annualRevenue: vendor.annual_revenue ?? vendor.annualRevenue ?? null,
      numberOfEmployees: vendor.number_of_employees ?? vendor.numberOfEmployees ?? null,
      yearEstablished: vendor.year_established ?? vendor.yearEstablished ?? null,
      website: vendor.website ?? null,
      isUnregistered: Boolean(vendor.isUnregistered),
    }));
  }, [vendorApiItems, contextVendors, loadingVendors]);

  const allDirectorySelected =
    vendors.length > 0 && selectedDirectoryIds.length === vendors.length;
  const someDirectorySelected =
    selectedDirectoryIds.length > 0 && selectedDirectoryIds.length < vendors.length;

  useEffect(() => {
    const total = vendorPagination?.total ?? vendors.length;
    if (total > 0) {
      setDashboardStats((prev) => ({
        ...prev,
        totalVendors: total,
        activeVendors: total,
      }));
    }
    setSelectedDirectoryIds((prev) =>
      prev.filter((id) => vendors.some((v) => v.id === id)),
    );
  }, [vendorPagination?.total, vendors]);

  useScmAppRefreshListener(async () => {
    await Promise.all([fetchVendorPageData(), refetchVendorDirectory()]);
  });

  const refreshVendorDirectory = async () => {
    await Promise.all([refetchVendorDirectory(), refreshDashboardStats(), invalidateVendorLists(queryClient)]);
    toast({
      title: "Directory refreshed",
      description: "Loaded active and pending vendors.",
    });
  };

  // Handle approval
  const handleApprove = async (registrationId: string) => {
    setIsProcessing(true);
    try {
      // Find the registration to get the email
      const registration = vendorRegistrations.find(r => r.id === registrationId);
      const vendorEmail = registration?.email || '';
      
      const response = await vendorApi.approveRegistration(registrationId);
      if (response.success && response.data) {
        const { temporaryPassword } = response.data;
        toast({
          title: "Vendor Approved Successfully",
          description: temporaryPassword ? (
            <div className="space-y-3">
              <p>Vendor account created successfully!</p>
              
              {/* Email/Login */}
              {vendorEmail && (
                <div className="space-y-1">
                  <span className="text-xs text-muted-foreground block">Login Email:</span>
              <div className="flex items-center gap-2 p-2 bg-muted rounded-md">
                    <code className="text-sm font-mono flex-1">{vendorEmail}</code>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => copyToClipboard(vendorEmail)}
                      className="h-7 w-7 p-0 shrink-0"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                </div>
                </div>
              )}
              
              {/* Password */}
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground block">Temporary Password:</span>
                <div className="flex items-center gap-2 p-2 bg-muted rounded-md">
                  <code className="text-sm font-mono font-medium flex-1">{temporaryPassword}</code>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => copyToClipboard(temporaryPassword)}
                  className="h-7 w-7 p-0 shrink-0"
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              </div>
              
              <p className="text-xs text-muted-foreground">
                An email has been sent to the vendor with these login credentials.
              </p>
            </div>
          ) : "Vendor registration has been approved. Credentials have been sent via email.",
          duration: 30000,
        });
        // Refresh registrations (Pending/Under Review list)
        const refreshResponse = await getPendingVendorRegistrations();
        if (refreshResponse.success && refreshResponse.data) {
          setVendorRegistrations(refreshResponse.data);
        }
        // Also refresh vendors list
        await refetchVendorDirectory();
        setKycReviewOpen(false);
        setReviewingVendor(null);
      } else {
        toast({
          title: "Error",
          description: response.error || "Failed to approve registration",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "An error occurred",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle rejection
  const handleReject = async (registrationId: string) => {
    if (!rejectionReason.trim()) {
      toast({
        title: "Validation Error",
        description: "Please provide a reason for rejection",
        variant: "destructive",
      });
      return;
    }

    setIsProcessing(true);
    try {
      const response = await vendorApi.rejectRegistration(registrationId, rejectionReason);
      if (response.success) {
        toast({
          title: "Rejected",
          description: "Vendor registration has been rejected.",
        });
        // Refresh registrations (Pending/Under Review list)
        const refreshResponse = await getPendingVendorRegistrations();
        if (refreshResponse.success && refreshResponse.data) {
          setVendorRegistrations(refreshResponse.data);
        }
        setKycReviewOpen(false);
        setReviewingVendor(null);
        setRejectionReason("");
      } else {
        toast({
          title: "Error",
          description: response.error || "Failed to reject registration",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "An error occurred",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Helper function to get document label from type
  const getDocumentLabel = (type: string) => {
    const req = VENDOR_DOCUMENT_REQUIREMENTS.find(r => r.type === type);
    return req?.label || type;
  };

  // Helper function to format file size
  const formatFileSize = (bytes: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  const handleDownloadDocument = (doc: any) => {
    // Priority: Check for direct S3 URL first (fileUrl, file_url, url)
    const directUrl = doc.fileUrl || doc.file_url || doc.url;
    const fileName = doc.fileName || doc.file_name || doc.name || doc.original_name || doc.originalName || 'document';
    const documentId = doc.id || doc.document_id;
    const vendorId = selectedVendor?.id;
    
    // Option 1: Use direct S3 URL if available (preferred for performance)
    if (directUrl && (directUrl.startsWith('http://') || directUrl.startsWith('https://'))) {
      window.open(directUrl, '_blank');
      toast({
        title: "Opening Document",
        description: `Opening ${fileName}...`,
      });
      return;
    }
    
    // Option 2: Use API download endpoint with vendorId and documentId
    if (vendorId && documentId) {
      const downloadEndpoint = `${API_BASE_URL}/vendors/${vendorId}/documents/${documentId}/download`;
      window.open(downloadEndpoint, '_blank');
      toast({
        title: "Opening Document",
        description: `Opening ${fileName}...`,
      });
      return;
    }
    
    // Option 3: Handle base64 data URLs (legacy)
    const dataUrl = doc.fileData;
    if (dataUrl && dataUrl.startsWith('data:')) {
      const link = window.document.createElement("a");
      link.href = dataUrl;
      link.download = fileName;
      link.click();
      toast({
        title: "Downloading",
        description: `Downloading ${fileName}...`,
      });
      return;
    }
    
    // No valid download method found
    toast({
      title: "Download Error",
      description: "Document URL not available. The document may not have been uploaded to storage yet.",
      variant: "destructive",
    });
  };

  // Keep selectedVendor in sync with vendors array
  useEffect(() => {
    if (selectedVendor) {
      const updatedVendor = vendors.find(v => v.id === selectedVendor.id);
      if (updatedVendor) {
        setSelectedVendor(updatedVendor);
      }
    }
  }, [vendors]);

  // Filter pending registrations
  const pendingKYC = vendorRegistrations
    .filter(reg => reg.status === 'Pending')
    .map(reg => ({
      id: reg.id,
      name: reg.companyName,
      category: reg.category,
      submitted: new Date(reg.submittedDate).toISOString().split('T')[0],
      documents: 0, // TODO: Get document count from API
      registration: reg,
    }));

  // Calculate top performers from real vendor data, sorted by rating
  const topPerformers = vendors
    .filter(v => v.status === 'Active' && v.rating > 0)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 3)
    .map(v => ({
      id: v.id,
      name: v.name,
      score: v.rating,
      orders: v.orders,
      category: v.category,
      categoryOther: (v as { categoryOther?: string | null }).categoryOther ?? null,
    }));

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Active":
      case "Verified":
        return "bg-success/10 text-success";
      case "Pending":
      case "Under Review":
        return "bg-warning/10 text-warning";
      case "Suspended":
      case "Inactive":
        return "bg-destructive/10 text-destructive";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight">Vendor Management</h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">Manage vendor relationships, KYC, and performance</p>
          </div>
          <Dialog open={addVendorDialogOpen} onOpenChange={setAddVendorDialogOpen}>
            {canManageVendors && (
            <DialogTrigger asChild>
              <Button className="gap-2 self-start sm:self-auto">
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Add Vendor</span>
                <span className="sm:hidden">Add</span>
              </Button>
            </DialogTrigger>
            )}
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add New Vendor</DialogTitle>
                <DialogDescription>Register a new vendor in the system</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Company Name</Label>
                  <Input 
                    placeholder="Enter company name"
                    value={newVendorName}
                    onChange={(e) => setNewVendorName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Category</Label>
                  <Select
                    value={newVendorCategory}
                    onValueChange={(v) => {
                      setNewVendorCategory(v);
                      if (!isOthersVendorCategoryLabel(v)) setNewVendorCategoryOther("");
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {inviteCategoryOptions.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {isOthersVendorCategoryLabel(newVendorCategory) && (
                  <div className="space-y-2">
                    <Label>Category details (optional)</Label>
                    <Textarea
                      placeholder="Briefly describe the vendor's services"
                      value={newVendorCategoryOther}
                      onChange={(e) => setNewVendorCategoryOther(e.target.value)}
                      rows={2}
                    />
                  </div>
                )}
                <div className="space-y-2">
                  <Label>Contact Email</Label>
                  <Input 
                    type="email" 
                    placeholder="vendor@company.com"
                    value={newVendorEmail}
                    onChange={(e) => setNewVendorEmail(e.target.value)}
                  />
                </div>
                <Button 
                  className="w-full transition-transform hover:scale-105" 
                  disabled={isInvitingVendor}
                  onClick={async () => {
                    if (!newVendorName || !newVendorCategory || !newVendorEmail) {
                      toast({ title: "Validation Error", description: "Please fill all fields", variant: "destructive" });
                      return;
                    }
                    
                    // Validate email format
                    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                    if (!emailRegex.test(newVendorEmail)) {
                      toast({ title: "Validation Error", description: "Please enter a valid email address", variant: "destructive" });
                      return;
                    }
                    
                    setIsInvitingVendor(true);
                    try {
                      const response = await vendorApi.inviteVendor({
                        companyName: newVendorName,
                        email: newVendorEmail,
                        category: newVendorCategory,
                        categoryOther: newVendorCategoryOther.trim() || undefined,
                      });
                      
                      if (response.success) {
                        toast({ 
                          title: "Invitation Sent", 
                          description: `Registration invitation email sent to ${newVendorEmail}` 
                        });
                        
                        // Reset form
                        setNewVendorName("");
                        setNewVendorCategory("");
                        setNewVendorCategoryOther("");
                        setNewVendorEmail("");
                        setAddVendorDialogOpen(false);
                      } else {
                        toast({ 
                          title: "Error", 
                          description: response.error || "Failed to send invitation", 
                          variant: "destructive" 
                        });
                      }
                    } catch (error: any) {
                      toast({ 
                        title: "Error", 
                        description: error.message || "Failed to send invitation", 
                        variant: "destructive" 
                      });
                    } finally {
                      setIsInvitingVendor(false);
                    }
                  }}
                >
                  {isInvitingVendor ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Sending Invitation...
                    </>
                  ) : (
                    <>
                      <Mail className="h-4 w-4 mr-2" />
                      Send Registration Invite
                    </>
                  )}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Vendors</CardTitle>
              <Users className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loadingStats ? "..." : dashboardStats.totalVendors}</div>
              <p className="text-xs text-muted-foreground">{loadingStats ? "Loading..." : `${dashboardStats.activeVendors} active`}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Pending KYC</CardTitle>
              <FileCheck className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loadingStats ? "..." : dashboardStats.pendingRegistrations}</div>
              <p className="text-xs text-muted-foreground">Awaiting review</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Avg Rating</CardTitle>
              <Star className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loadingStats ? "..." : dashboardStats.avgRating.toFixed(1)}</div>
              <p className="text-xs text-muted-foreground">Out of 5.0</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">On-Time Delivery</CardTitle>
              <TrendingUp className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loadingStats ? "..." : `${dashboardStats.onTimeDelivery}%`}</div>
              <p className="text-xs text-muted-foreground">Last 30 days</p>
            </CardContent>
          </Card>
        </div>

        {/* Vendor Registrations Section - Pending Only */}
        <VendorRegistrationsList 
          showTabs={false} 
          title="Vendor Registrations"
          externalRegistrations={vendorRegistrations}
          externalLoading={loadingRegistrations}
        />

        <div className="grid gap-6 lg:grid-cols-1">
          <Card>
            <CardHeader>
              <CardTitle>Top Performers</CardTitle>
              <CardDescription>Highest rated vendors</CardDescription>
            </CardHeader>
            <CardContent>
              {topPerformers.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">No top performing vendors yet. Vendors need ratings to appear here.</p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-3">
                  {topPerformers.map((vendor) => (
                    <div key={vendor.id} className="p-2 sm:p-4 border rounded-lg space-y-1 sm:space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="font-medium text-xs sm:text-sm truncate flex-1 mr-2">{vendor.name}</p>
                        <div className="flex items-center gap-1">
                          <Star className="h-3 w-3 fill-primary text-primary" />
                          <span className="text-sm font-semibold">{vendor.score.toFixed(1)}</span>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1 text-[10px] sm:text-xs text-muted-foreground min-w-0">
                        <span className="shrink-0">Orders: {vendor.orders}</span>
                        <span className="min-w-0 break-words">
                          Category: {formatVendorCategoryDisplay(vendor.category, vendor.categoryOther)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <CardTitle>Vendor Directory</CardTitle>
                <CardDescription>
                  Active and pending suppliers. Select rows to delete duplicates or obsolete
                  entries in bulk.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {canDeleteVendors && vendors.length > 0 && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setBulkDeleteDialogOpen(true)}
                    disabled={selectedDirectoryIds.length === 0 || isBulkDeleting}
                    className="gap-1.5"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete selected ({selectedDirectoryIds.length})
                  </Button>
                )}
                {canExportVendorDirectory && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setExportDialogOpen(true)}
                    className="gap-1.5"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void refreshVendorDirectory()}
                  disabled={loadingVendors}
                  className="gap-1.5"
                >
                  <RefreshCw className={cn('h-3.5 w-3.5', loadingVendors && 'animate-spin')} />
                  Refresh
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <Input
                value={directorySearch}
                onChange={(e) => setDirectorySearch(e.target.value)}
                placeholder="Search suppliers by name, email, or ID…"
                className="max-w-md"
              />
              {canDeleteVendors && vendors.length > 0 && (
                <div className="flex items-center gap-2 pb-1 border-b">
                  <Checkbox
                    id="select-all-vendors"
                    checked={allDirectorySelected ? true : someDirectorySelected ? "indeterminate" : false}
                    onCheckedChange={(checked) => toggleSelectAllDirectory(checked === true)}
                  />
                  <Label htmlFor="select-all-vendors" className="text-sm cursor-pointer">
                    Select all ({vendors.length})
                  </Label>
                </div>
              )}
              {loadingVendors && vendors.length === 0 ? (
                <div className="flex items-center justify-center py-8 text-sm text-muted-foreground gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading vendor directory…
                </div>
              ) : vendors.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No vendors found. Use Refresh to reload the directory.
                </p>
              ) : null}
              {vendors.map((vendor) => (
                <div key={vendor.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 border rounded-lg">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    {canDeleteVendors && (
                      <Checkbox
                        className="mt-1"
                        checked={selectedDirectoryIds.includes(vendor.id)}
                        onCheckedChange={(checked) =>
                          toggleDirectorySelection(vendor.id, checked === true)
                        }
                        aria-label={`Select ${vendor.name}`}
                      />
                    )}
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold whitespace-nowrap">{vendor.id}</span>
                      <span className="text-sm truncate min-w-0">{vendor.name}</span>
                      {(vendor as { isUnregistered?: boolean }).isUnregistered && <UnregisteredBadge />}
                      <Badge className={getStatusColor(vendor.status)}>{vendor.status}</Badge>
                      <Badge className={getStatusColor(vendor.kyc)}>{vendor.kyc}</Badge>
                    </div>
                    <div className="flex flex-col gap-1.5 min-w-0 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 text-xs sm:text-sm text-muted-foreground">
                      <p className="min-w-0 break-words">
                        Category:{" "}
                        {formatVendorCategoryDisplay(
                          vendor.category,
                          (vendor as { categoryOther?: string | null }).categoryOther,
                        )}
                      </p>
                      <span className="shrink-0 whitespace-nowrap">Orders: {vendor.orders}</span>
                      <span className="flex items-center gap-1 shrink-0 whitespace-nowrap">
                        <Star className="h-3 w-3 fill-primary text-primary" />
                        {vendor.rating}
                      </span>
                    </div>
                  </div>
                  </div>
                  <div className="flex flex-wrap gap-2 self-start sm:self-center shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleViewVendorProfile(vendor)}
                    >
                      View Profile
                    </Button>
                  </div>
                </div>
              ))}
              <ServerPaginationBar
                pagination={vendorPagination}
                page={vendorPage}
                onPageChange={setVendorPage}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Vendor Details Dialog */}
      <Dialog open={vendorDetailsOpen} onOpenChange={setVendorDetailsOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building className="h-5 w-5" />
              Vendor Profile - {selectedVendor?.name}
            </DialogTitle>
            <DialogDescription>Complete vendor information and performance</DialogDescription>
          </DialogHeader>
          {selectedVendor && (
            <div className="space-y-6">
              {loadingVendorProfile && (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  <span className="ml-2 text-sm text-muted-foreground">Loading full profile...</span>
                </div>
              )}
              
              {/* Basic Information */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                  <Label className="text-muted-foreground text-xs">Vendor ID</Label>
                  <p className="font-medium">{selectedVendor.id}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground text-xs">Status</Label>
                  <div className="mt-1">
                    <Badge className={getStatusColor(selectedVendor.status)}>{selectedVendor.status}</Badge>
                  </div>
                </div>
                <div>
                  <Label className="text-muted-foreground text-xs">KYC Status</Label>
                  <div className="mt-1">
                    <Badge className={getStatusColor(selectedVendor.kyc)}>{selectedVendor.kyc}</Badge>
                  </div>
                </div>
                <div>
                  <Label className="text-muted-foreground text-xs">Category</Label>
                  <p className="font-medium">
                    {formatVendorCategoryDisplay(selectedVendor.category, selectedVendor.categoryOther)}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground text-xs">Rating</Label>
                  <p className="font-medium flex items-center gap-1">
                    <Star className="h-4 w-4 fill-primary text-primary" />
                    {selectedVendor.rating}/5.0
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground text-xs">Total Orders</Label>
                  <p className="font-medium">{selectedVendor.orders || selectedVendor.totalOrders || 0}</p>
                </div>
              </div>

              {/* Contact Information */}
              <div className="pt-4 border-t">
                <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                  <Mail className="h-4 w-4" />
                  Contact Information
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex items-start gap-2">
                    <Mail className="h-4 w-4 text-muted-foreground mt-0.5" />
                    <div>
                      <Label className="text-muted-foreground text-xs">Email</Label>
                      <p className="font-medium">{selectedVendor.email || 'N/A'}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Phone className="h-4 w-4 text-muted-foreground mt-0.5" />
                    <div>
                      <Label className="text-muted-foreground text-xs">Phone</Label>
                      <p className="font-medium">{selectedVendor.phone || 'N/A'}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Users className="h-4 w-4 text-muted-foreground mt-0.5" />
                    <div>
                      <Label className="text-muted-foreground text-xs">Contact Person</Label>
                      <p className="font-medium">{selectedVendor.contactPerson || selectedVendor.contact_person || 'N/A'}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Globe className="h-4 w-4 text-muted-foreground mt-0.5" />
                    <div>
                      <Label className="text-muted-foreground text-xs">Website</Label>
                      <p className="font-medium">{selectedVendor.website || '—'}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 md:col-span-2">
                    <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                    <div>
                      <Label className="text-muted-foreground text-xs">Address</Label>
                      <p className="font-medium">{selectedVendor.address || '—'}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Business Information */}
              <div className="pt-4 border-t">
                <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                  <Building className="h-4 w-4" />
                  Business Information
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <Label className="text-muted-foreground text-xs">Tax ID</Label>
                     <p className="font-medium">{selectedVendor.taxId || selectedVendor.tax_id || '—'}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground text-xs">Year Established</Label>
                     <p className="font-medium">{selectedVendor.yearEstablished || selectedVendor.year_established || '—'}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground text-xs">Number of Employees</Label>
                     <p className="font-medium">{selectedVendor.numberOfEmployees || selectedVendor.number_of_employees || '—'}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground text-xs">Annual Revenue</Label>
                     <p className="font-medium">{selectedVendor.annualRevenue || selectedVendor.annual_revenue || '—'}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground text-xs">Registration Date</Label>
                    <p className="font-medium flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                       {selectedVendor.createdAt || selectedVendor.created_at 
                         ? new Date(selectedVendor.createdAt || selectedVendor.created_at).toLocaleDateString()
                         : '—'}
                    </p>
                  </div>
                </div>
              </div>

              <VendorBankDetailsSection vendor={selectedVendor} />

              {/* Documents Section */}
              <div className="pt-4 border-t">
                <div className="mb-3">
                  <Label className="text-base font-semibold">Documents</Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    Registration documents submitted by this vendor
                  </p>
                </div>
                
                {(!selectedVendor.documents || selectedVendor.documents.length === 0) ? (
                  <div className="text-center py-6 text-sm text-muted-foreground border rounded-md border-dashed">
                    <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p>No documents submitted</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedVendor.documents.map((doc: any, index: number) => {
                      // URL expiry logic
                      const urlExpiresAt = doc.url_expires_at || doc.urlExpiresAt;
                      let expiryStatus: 'active' | 'expiring' | 'expired' = 'active';
                      if (urlExpiresAt) {
                        const expiryDate = new Date(urlExpiresAt);
                        const now = new Date();
                        const hoursRemaining = (expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60);
                        if (hoursRemaining <= 0) expiryStatus = 'expired';
                        else if (hoursRemaining <= 48) expiryStatus = 'expiring';
                      }

                      // File type detection for preview
                      const fileName = doc.fileName || doc.name || doc.file_name || '';
                      const fileExt = fileName.split('.').pop()?.toLowerCase() || '';
                      const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(fileExt);
                      const isPdf = fileExt === 'pdf';
                      const fileUrl = doc.file_share_url || doc.url || doc.file_url || doc.path;

                      return (
                        <div key={doc.id || index} className="rounded-lg border bg-card">
                          {/* Inline preview for images and PDFs */}
                          {fileUrl && expiryStatus !== 'expired' && isImage && (
                            <div className="p-2 border-b">
                              <img src={fileUrl} alt={fileName} className="max-h-40 rounded object-contain mx-auto" />
                            </div>
                          )}
                          {fileUrl && expiryStatus !== 'expired' && isPdf && (
                            <div className="p-2 border-b">
                              <iframe src={fileUrl} title={fileName} className="w-full h-40 rounded" />
                            </div>
                          )}
                          <div className="flex items-center justify-between p-3 hover:bg-muted/50 transition-colors">
                            <div className="flex items-center gap-3 min-w-0">
                              <FileText className="h-6 w-6 text-primary flex-shrink-0" />
                              <div className="min-w-0">
                                <p className="font-medium truncate">{getDocumentLabel(doc.type) || doc.name || doc.fileName}</p>
                                <p className="text-xs text-muted-foreground truncate">
                                  {fileName} {doc.fileSize || doc.size ? `• ${formatFileSize(doc.fileSize || doc.size)}` : ''}
                                </p>
                                {/* Document-level expiry badge */}
                                {(() => {
                                  const docExpiry = doc.expiryDate || doc.expiry_date;
                                  if (docExpiry) {
                                    const expiryDate = new Date(docExpiry);
                                    const now = new Date();
                                    const daysRemaining = (expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
                                    if (daysRemaining <= 0) {
                                      return (
                                        <Badge variant="destructive" className="text-xs">
                                          <AlertTriangle className="h-3 w-3 mr-1" />
                                          Document Expired
                                        </Badge>
                                      );
                                    } else if (daysRemaining <= 30) {
                                      return (
                                        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200 text-xs">
                                          <AlertTriangle className="h-3 w-3 mr-1" />
                                          Expiring Soon
                                        </Badge>
                                      );
                                    }
                                  }
                                  return null;
                                })()}
                                {doc.expiryDate && (
                                  <p className="text-xs text-warning flex items-center gap-1">
                                    <Calendar className="h-3 w-3" />
                                    Expires: {new Date(doc.expiryDate).toLocaleDateString()}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {/* URL Expiry Badge */}
                              {urlExpiresAt && expiryStatus === 'active' && (
                                <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 text-xs">Active</Badge>
                              )}
                              {urlExpiresAt && expiryStatus === 'expiring' && (
                                <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200 text-xs">Expiring Soon</Badge>
                              )}
                              {urlExpiresAt && expiryStatus === 'expired' && (
                                <Badge variant="destructive" className="text-xs">Expired</Badge>
                              )}
                              {expiryStatus === 'expired' ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    // Re-fetch vendor to get fresh signed URLs
                                    try {
                                      const response = await vendorApi.getById(selectedVendor.id);
                                      if (response.success && response.data) {
                                       const apiData = response.data as unknown as Record<string, unknown>;
                                        setSelectedVendor((prev: any) =>
                                          prev
                                            ? {
                                                ...prev,
                                                ...apiData,
                                                documents: (apiData as { documents?: unknown }).documents ?? prev.documents,
                                                category:
                                                  (typeof apiData.category === "string" && apiData.category) ||
                                                  prev.category,
                                                categoryOther:
                                                  pickCategoryOtherFromUnknown(apiData) ?? prev.categoryOther,
                                              }
                                            : response.data,
                                        );
                                        toast({ title: "URLs regenerated", description: "Document URLs have been refreshed." });
                                      }
                                    } catch {
                                      toast({ title: "Failed to regenerate", description: "Could not refresh document URLs.", variant: "destructive" });
                                    }
                                  }}
                                >
                                  <Download className="h-4 w-4 mr-1" />
                                  Regenerate URL
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleDownloadDocument(doc)}
                                >
                                  <Download className="h-4 w-4 mr-1" />
                                  Download
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Rating & Comments Section */}
              <div className="pt-4 border-t">
                <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                  <MessageSquare className="h-4 w-4" />
                  Ratings & Comments
                </h4>
                
                {/* Add New Rating */}
                <div className="p-4 border rounded-lg bg-muted/30 mb-4">
                  <Label className="text-sm font-medium mb-2 block">Add Rating & Comment</Label>
                  <div className="flex items-center gap-1 mb-3">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setNewRating(star)}
                        className="p-1 hover:scale-110 transition-transform"
                      >
                        <Star
                          className={`h-6 w-6 ${
                            star <= newRating
                              ? "fill-primary text-primary"
                              : "text-muted-foreground"
                          }`}
                        />
                      </button>
                    ))}
                    <span className="ml-2 text-sm text-muted-foreground">
                      {newRating > 0 ? `${newRating}/5` : "Select rating"}
                    </span>
                  </div>
                  <Textarea
                    placeholder="Add a comment about this vendor's performance, quality, delivery, etc."
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    className="mb-3"
                    rows={3}
                  />
                  <Button
                    onClick={handleSubmitRating}
                    disabled={isSubmittingRating || newRating === 0}
                    className="gap-2"
                  >
                    {isSubmittingRating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Submit Rating
                  </Button>
                </div>

                {/* Previous Comments */}
                {vendorComments.length > 0 ? (
                  <div className="space-y-3 max-h-48 overflow-y-auto">
                    {vendorComments.map((comment) => (
                      <div key={comment.id} className="p-3 border rounded-md bg-background">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  className={`h-3 w-3 ${
                                    star <= comment.rating
                                      ? "fill-primary text-primary"
                                      : "text-muted-foreground"
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="text-xs font-medium">
                              {typeof comment.createdBy === 'object' && comment.createdBy !== null
                                ? (comment.createdBy as any).name || (comment.createdBy as any).email || 'Unknown'
                                : String(comment.createdBy) || 'Unknown'}
                            </span>
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {new Date(comment.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        {comment.comment && (
                          <p className="text-sm text-muted-foreground">{comment.comment}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-4 text-sm text-muted-foreground border rounded-md border-dashed">
                    <MessageSquare className="h-6 w-6 mx-auto mb-2 opacity-50" />
                    <p>No ratings or comments yet</p>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2 pt-4 border-t">
                {canEditProfileDetails && (
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() =>
                      setEditVendor({
                        id: selectedVendor.id,
                        name: selectedVendor.name || selectedVendor.company_name || "Vendor",
                      })
                    }
                  >
                    <FileText className="h-4 w-4 mr-2" />
                    Edit Profile
                  </Button>
                )}
                <Button
                  className="flex-1"
                  onClick={() => {
                    setVendorDetailsOpen(false);
                    navigate("/procurement", {
                      state: {
                        vendor: selectedVendor?.name,
                        vendorId: selectedVendor?.id,
                        poLifecycle: "all",
                      },
                    });
                  }}
                >
                  View Orders
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={handleOpenContactDialog}
                >
                  <Mail className="h-4 w-4 mr-2" />
                  Contact Vendor
                </Button>
                <Button
                  variant="secondary"
                  className="flex-1"
                  disabled={isResettingPassword}
                  onClick={() => selectedVendor && handleResetVendorPassword(selectedVendor.id, selectedVendor.name)}
                >
                  {isResettingPassword ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  {isResettingPassword ? "Resetting..." : "Reset Password"}
                </Button>
                <Button
                  variant="destructive"
                  className="flex-1"
                  onClick={() => {
                    setVendorToDelete(selectedVendor);
                    setDeleteVendorDialogOpen(true);
                  }}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete Vendor
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {/* Contact Vendor Dialog */}
      <Dialog open={contactDialogOpen} onOpenChange={setContactDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Contact {selectedVendor?.name || "Vendor"}</DialogTitle>
            <DialogDescription>Compose a message and send via your email client</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>To</Label>
              <Input value={contactTo} onChange={(e) => setContactTo(e.target.value)} placeholder="vendor@company.com" />
            </div>
            <div className="space-y-2">
              <Label>Subject</Label>
              <Input value={contactSubject} onChange={(e) => setContactSubject(e.target.value)} placeholder={`Inquiry for ${selectedVendor?.name || "Vendor"}`} />
            </div>
            <div className="space-y-2">
              <Label>Message</Label>
              <textarea
                className="w-full rounded-md border bg-background p-2 text-sm"
                rows={5}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button
                className="flex-1"
                onClick={() => {
                  const params = new URLSearchParams({
                    subject: contactSubject || `Inquiry for ${selectedVendor?.name || "Vendor"}`,
                    body: contactMessage || "",
                  });
                  const mailto = `mailto:${encodeURIComponent(contactTo || "")}?${params.toString()}`;
                  window.location.href = mailto;
                  setContactDialogOpen(false);
                }}
              >
                Open Email Client
              </Button>
              <Button variant="outline" className="flex-1" onClick={() => setContactDialogOpen(false)}>
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* KYC Review Dialog */}
      <Dialog open={kycReviewOpen} onOpenChange={(open) => {
        setKycReviewOpen(open);
        if (!open) {
          setReviewingVendor(null);
          setRejectionReason("");
        }
      }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>KYC Review - {reviewingVendor?.companyName}</DialogTitle>
            <DialogDescription>Review vendor registration and approve/reject</DialogDescription>
          </DialogHeader>
          {reviewingVendor && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 p-4 bg-muted/50 rounded-lg">
                <div>
                  <Label className="text-muted-foreground">Company Name</Label>
                  <p className="font-medium">{reviewingVendor.companyName}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Category</Label>
                  <p className="font-medium">
                    {formatVendorCategoryDisplay(reviewingVendor.category, pickCategoryOtherFromUnknown(reviewingVendor))}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Email</Label>
                  <p className="font-medium">{reviewingVendor.email}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Phone</Label>
                  <p className="font-medium">{reviewingVendor.phone || 'N/A'}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Contact Person</Label>
                  <p className="font-medium">{reviewingVendor.contactPerson || 'N/A'}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Tax ID</Label>
                  <p className="font-medium">{reviewingVendor.taxId || 'N/A'}</p>
                </div>
                <div className="col-span-2">
                  <Label className="text-muted-foreground">Address</Label>
                  <p className="font-medium">{reviewingVendor.address || 'N/A'}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Submitted Date</Label>
                  <p className="font-medium">{new Date(reviewingVendor.submittedDate).toLocaleDateString()}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Status</Label>
                  <Badge className={getStatusColor(reviewingVendor.status)}>{reviewingVendor.status}</Badge>
                </div>
              </div>
              
              <div className="space-y-2">
                <Label>Rejection Reason (if rejecting)</Label>
                <textarea
                  className="w-full rounded-md border bg-background p-2 text-sm min-h-[100px]"
                  placeholder="Enter reason for rejection..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                />
              </div>
              
              <div className="flex gap-2 pt-4">
                <Button 
                  className="flex-1 transition-transform hover:scale-105"
                  onClick={() => reviewingVendor.id && handleApprove(reviewingVendor.id)}
                  disabled={isProcessing}
                >
                  {isProcessing ? "Processing..." : "Approve Vendor"}
                </Button>
                <Button 
                  variant="destructive" 
                  className="flex-1 transition-transform hover:scale-105"
                  onClick={() => reviewingVendor.id && handleReject(reviewingVendor.id)}
                  disabled={isProcessing || !rejectionReason.trim()}
                >
                  {isProcessing ? "Processing..." : "Reject"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Vendor Confirmation Dialog */}
      <AlertDialog open={deleteVendorDialogOpen} onOpenChange={setDeleteVendorDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Vendor</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{vendorToDelete?.name}</strong>? This action cannot be undone and will remove all associated data including orders, documents, and history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingVendor}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteVendor}
              disabled={isDeletingVendor}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingVendor ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Deleting...
                </>
              ) : (
                "Delete Vendor"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={bulkDeleteDialogOpen} onOpenChange={setBulkDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete selected vendors</AlertDialogTitle>
            <AlertDialogDescription>
              Delete <strong>{selectedDirectoryIds.length}</strong> vendor
              {selectedDirectoryIds.length === 1 ? "" : "s"}? This cannot be undone and removes
              portal access for those suppliers. Vendors with active quotations will be skipped.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isBulkDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDeleteVendors}
              disabled={isBulkDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isBulkDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Deleting...
                </>
              ) : (
                `Delete ${selectedDirectoryIds.length} vendor${selectedDirectoryIds.length === 1 ? "" : "s"}`
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {canExportVendorDirectory && (
        <Suspense fallback={null}>
          <VendorDirectoryExportDialog
            open={exportDialogOpen}
            onOpenChange={setExportDialogOpen}
            filters={exportFilters}
            hasActiveFilters={hasDirectoryFilters}
          />
        </Suspense>
      )}

      {editVendor && (
        <VendorProfileEditDialog
          open={!!editVendor}
          vendorId={editVendor.id}
          vendorName={editVendor.name}
          onClose={() => setEditVendor(null)}
          onSaved={async () => {
            if (selectedVendor?.id) {
              const res = await vendorApi.getById(selectedVendor.id);
              if (res.success && res.data) {
                setSelectedVendor((prev: any) => ({ ...prev, ...res.data }));
              }
            }
            await Promise.all([
              refetchVendorDirectory(),
              invalidateVendorLists(queryClient),
            ]);
          }}
        />
      )}
    </DashboardLayout>
  );
};

export default Vendors;
