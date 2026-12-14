import type { RfqLine, RfqQuotationItem, RfqQuoteLineInput } from "@/types/rfq-request";

export interface QuoteLineDraft {
  notQuoting: boolean;
  unitPrice: string;
  vatRate: string;
  leadTimeDays: string;
  remarks: string;
}

export type QuoteDraft = Record<number, QuoteLineDraft>;

type ExistingQuote = { items: Pick<RfqQuotationItem, "rfqItemId" | "unitPrice" | "vatRate" | "leadTimeDays" | "remarks">[] };

export function initialQuoteDraft(lines: RfqLine[], existing?: ExistingQuote | null): QuoteDraft {
  const out: QuoteDraft = {};
  lines.forEach((l) => {
    const item = existing?.items.find((i) => i.rfqItemId === l.id);
    out[l.id] = item
      ? {
          notQuoting: false,
          unitPrice: String(item.unitPrice),
          vatRate: String(item.vatRate ?? 0),
          leadTimeDays: item.leadTimeDays != null ? String(item.leadTimeDays) : "",
          remarks: item.remarks ?? "",
        }
      : { notQuoting: Boolean(existing), unitPrice: "", vatRate: "", leadTimeDays: "", remarks: "" };
  });
  return out;
}

/** Returns an error message, or the API payload. */
export function quoteDraftToInput(lines: RfqLine[], draft: QuoteDraft): { error: string } | { lines: RfqQuoteLineInput[] } {
  const out: RfqQuoteLineInput[] = [];
  for (const l of lines) {
    const d = draft[l.id];
    if (!d || d.notQuoting) {
      out.push({ rfqItemId: l.id, notQuoting: true });
      continue;
    }
    const price = Number(d.unitPrice);
    if (d.unitPrice === "" || Number.isNaN(price) || price < 0) return { error: `Enter a unit price for "${l.itemName}" or mark it Not quoting.` };
    const vat = d.vatRate === "" ? 0 : Number(d.vatRate);
    if (Number.isNaN(vat) || vat < 0 || vat > 100) return { error: `VAT for "${l.itemName}" must be between 0 and 100.` };
    const lead = d.leadTimeDays === "" ? null : Number(d.leadTimeDays);
    if (lead !== null && (!Number.isInteger(lead) || lead < 0)) return { error: `Lead time for "${l.itemName}" must be whole days.` };
    out.push({ rfqItemId: l.id, unitPrice: price, vatRate: vat, leadTimeDays: lead, remarks: d.remarks.trim() || null });
  }
  if (!out.some((x) => !x.notQuoting)) return { error: "Price at least one line." };
  return { lines: out };
}
