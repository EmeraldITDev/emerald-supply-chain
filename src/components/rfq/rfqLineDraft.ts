import type { RfqLineInput, RfqLineType } from "@/types/rfq-request";

export type RfqLineDraft = Omit<RfqLineInput, "quantity"> & { key: string; quantity: string };

let keySeq = 0;
export const newLineKey = () => `line-${Date.now()}-${keySeq++}`;

export function emptyLine(currency = "NGN", lineType: RfqLineType = "material"): RfqLineDraft {
  return {
    key: newLineKey(),
    lineType,
    category: "",
    itemName: "",
    description: "",
    quantity: "1",
    unit: lineType === "service" ? "job" : "pcs",
    specifications: "",
    currency,
    partNumber: "",
    customValues: {},
  };
}

/** A creator-defined header field (label + value) in the form. */
export interface CustomFieldDraft {
  key: string;
  label: string;
  value: string;
}

export const newCustomField = (): CustomFieldDraft => ({ key: newLineKey(), label: "", value: "" });

/** Field-level errors keyed by `${index}.${field}`. */
export type LineErrors = Record<string, string>;

export function validateLines(lines: RfqLineDraft[]): LineErrors {
  const errors: LineErrors = {};
  lines.forEach((l, i) => {
    if (!l.category) errors[`${i}.category`] = "Pick a category";
    if (l.itemName.trim().length < 2) errors[`${i}.itemName`] = "Item name is required";
    const qty = Number(l.quantity);
    if (!Number.isInteger(qty) || qty < 1) errors[`${i}.quantity`] = "Whole number ≥ 1";
    if (!l.unit.trim()) errors[`${i}.unit`] = "Unit is required";
    if (!l.currency) errors[`${i}.currency`] = "Currency is required";
  });
  return errors;
}
