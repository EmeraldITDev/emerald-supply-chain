import { hasAdminAccess } from "@/utils/scmRole";
/** Roles with full procurement dashboard access (create, approve, PO, RFQ). */
export const PROCUREMENT_FULL_ACCESS_ROLES = [
  "procurement",
  "procurement_manager",
  "executive",
  "chairman",
  "supply_chain_director",
  "supply_chain",
] as const;

/**
 * Roles that may perform Procurement Manager operational actions
 * (RFQ, quotations, PO draft/generate, GRN, unlock/force-close, etc.).
 * Includes Supply Chain Director; director-only approval steps stay separate.
 */
export const PROCUREMENT_OPERATOR_ROLES = [
  "procurement",
  "procurement_manager",
  "supply_chain_director",
  "supply_chain",
] as const;

export function isProcurementOperator(
  role?: string | null,
  user?: { is_admin?: boolean } | null,
): boolean {
  if (hasAdminAccess(user)) return true;
  return (
    role != null &&
    (PROCUREMENT_OPERATOR_ROLES as readonly string[]).includes(role)
  );
}

/** Logistics Manager — read-only Procurement Overview at /procurement */
export const PROCUREMENT_OVERVIEW_ROLES = ["logistics_manager", "logistics"] as const;

export function canAccessProcurementPage(role?: string | null, user?: { is_admin?: boolean } | null): boolean {
  if (hasAdminAccess(user)) return true;
  if (!role) return false;
  return (
    (PROCUREMENT_FULL_ACCESS_ROLES as readonly string[]).includes(role) ||
    (PROCUREMENT_OVERVIEW_ROLES as readonly string[]).includes(role)
  );
}

/** Client-side fallback when dashboard flags are not yet loaded. */
export function isProcurementOverviewOnly(role?: string | null): boolean {
  return role === "logistics_manager" || role === "logistics";
}

/** Prefer API flags from GET /dashboard/procurement-manager when present. */
export function resolveProcurementOverviewMode(
  role: string | undefined | null,
  api?: {
    isProcurementOverviewOnly?: boolean;
    readOnly?: boolean;
    canManageProcurement?: boolean;
  } | null,
): {
  isOverviewOnly: boolean;
  readOnly: boolean;
  canManageProcurement: boolean;
} {
  if (api?.isProcurementOverviewOnly !== undefined || api?.readOnly !== undefined) {
    const isOverviewOnly = Boolean(
      api.isProcurementOverviewOnly ?? api.readOnly ?? isProcurementOverviewOnly(role),
    );
    return {
      isOverviewOnly,
      readOnly: Boolean(api.readOnly ?? isOverviewOnly),
      canManageProcurement: Boolean(
        api.canManageProcurement ?? !isOverviewOnly,
      ),
    };
  }
  const isOverviewOnly = isProcurementOverviewOnly(role);
  return {
    isOverviewOnly,
    readOnly: isOverviewOnly,
    canManageProcurement: !isOverviewOnly,
  };
}

// ── Multi-line RFQ module (/rfq-requests) ─────────────────────────────────

type RfqAccessUser = {
  is_admin?: boolean;
  designatedRequisitionCreator?: boolean;
} | null | undefined;

/**
 * Designated requisition creators, plus procurement (PM / SCD) and admins.
 * A reviewer's own RFQ is approved on submit (server rule: RfqRoles::canCreate).
 */
export function canCreateRfq(role: string | null | undefined, user: RfqAccessUser): boolean {
  return Boolean(user?.designatedRequisitionCreator) || isRfqReviewer(role, user);
}

/** PM / SCD (or admin) review, assign vendors, issue and award RFQs. */
export function isRfqReviewer(role?: string | null, user?: RfqAccessUser): boolean {
  if (hasAdminAccess(user)) return true;
  return role != null && (PROCUREMENT_OPERATOR_ROLES as readonly string[]).includes(role);
}

/** Supply Chain Director (or admin) — approves PM awards. */
export function isRfqScd(role?: string | null, user?: RfqAccessUser): boolean {
  if (hasAdminAccess(user)) return true;
  return role === "supply_chain_director" || role === "supply_chain";
}

/** Who sees the RFQs module: creators, reviewers, and read-only executive / chairman. */
export function canAccessRfqRequests(role?: string | null, user?: RfqAccessUser): boolean {
  return (
    canCreateRfq(role, user) ||
    role === "executive" ||
    role === "chairman"
  );
}
