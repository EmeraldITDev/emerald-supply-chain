import type { RfqRecommendationLevel, RfqState } from "@/types/rfq-request";
import { formatLagosDateTime } from "@/utils/dateUtils";

/** RFQ currencies (no FX conversion — vendors quote in the line's currency). */
export const RFQ_CURRENCIES = ["NGN", "USD", "GBP", "EUR"] as const;

const CURRENCY_LOCALE: Record<string, string> = {
  NGN: "en-NG",
  USD: "en-US",
  GBP: "en-GB",
  EUR: "en-IE",
};

export function formatRfqMoney(value: number | string | null | undefined, currency?: string | null): string {
  if (value == null || value === "") return "—";
  const num = typeof value === "string" ? parseFloat(value) : value;
  if (Number.isNaN(num)) return "—";
  const code = (currency || "NGN").toUpperCase();
  try {
    return new Intl.NumberFormat(CURRENCY_LOCALE[code] ?? "en-NG", {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${code} ${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}

export const formatRfqDateTime = (iso?: string | null) => formatLagosDateTime(iso ?? null);

export const RFQ_STATE_LABELS: Record<RfqState, string> = {
  draft: "Draft",
  pending_review: "Pending review",
  rejected: "Rejected",
  approved: "Approved — not sent",
  issued: "Sent to vendors",
  award_pending_approval: "Award awaiting SCD",
  awarded: "Awarded",
  po_created: "PO drafts created",
  cancelled: "Cancelled",
};

export const RFQ_STATE_CLASSES: Record<RfqState, string> = {
  draft: "bg-muted text-muted-foreground border-transparent",
  pending_review: "bg-amber-100 text-amber-900 border-transparent dark:bg-amber-900/40 dark:text-amber-100",
  rejected: "bg-red-100 text-red-900 border-transparent dark:bg-red-900/40 dark:text-red-100",
  approved: "bg-sky-100 text-sky-900 border-transparent dark:bg-sky-900/40 dark:text-sky-100",
  issued: "bg-blue-100 text-blue-900 border-transparent dark:bg-blue-900/40 dark:text-blue-100",
  award_pending_approval: "bg-violet-100 text-violet-900 border-transparent dark:bg-violet-900/40 dark:text-violet-100",
  awarded: "bg-emerald-100 text-emerald-900 border-transparent dark:bg-emerald-900/40 dark:text-emerald-100",
  po_created: "bg-emerald-100 text-emerald-900 border-transparent dark:bg-emerald-900/40 dark:text-emerald-100",
  cancelled: "bg-muted text-muted-foreground border-transparent line-through",
};

export const RECOMMENDATION_LEVEL_LABEL: Record<RfqRecommendationLevel, string> = {
  strong: "Strong match",
  good: "Good match",
  possible: "Possible match",
};

export const RECOMMENDATION_LEVEL_CLASS: Record<RfqRecommendationLevel, string> = {
  strong: "bg-emerald-100 text-emerald-900 border-transparent dark:bg-emerald-900/40 dark:text-emerald-100",
  good: "bg-sky-100 text-sky-900 border-transparent dark:bg-sky-900/40 dark:text-sky-100",
  possible: "bg-muted text-muted-foreground border-transparent",
};

/** `<input type="datetime-local">` value ↔ ISO string (browser local time). */
export function isoToLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function localInputToIso(value: string): string {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

export function attachmentName(a: { filename?: string; file_name?: string; original_name?: string; name?: string } | null | undefined): string {
  return a?.filename || a?.file_name || a?.original_name || a?.name || "Document";
}

export function attachmentUrl(a: { url?: string; file_url?: string; download_url?: string } | null | undefined): string | undefined {
  return a?.url || a?.file_url || a?.download_url || undefined;
}

export function lineTypeLabel(type?: string | null): string {
  return type === "service" ? "Service" : "Material";
}
