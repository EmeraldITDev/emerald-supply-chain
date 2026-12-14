import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { RfqLine, RfqRevision, RfqRevisionSnapshot } from "@/types/rfq-request";
import { formatRfqDateTime } from "./rfqFormat";

const HEADER_FIELDS: { key: keyof RfqRevisionSnapshot; label: string }[] = [
  { key: "title", label: "Title" },
  { key: "description", label: "Description" },
  { key: "contractType", label: "Contract type" },
  { key: "quotationDeadline", label: "Deadline" },
  { key: "paymentTerms", label: "Payment terms" },
  { key: "deliveryTerms", label: "Delivery terms" },
  { key: "termsAndConditions", label: "Terms & conditions" },
  { key: "notes", label: "Notes" },
  { key: "incoterm", label: "Incoterm" },
  { key: "quoteValidityDays", label: "Quote validity (days)" },
  { key: "requesterPhone", label: "Requester phone" },
];

/** Stable text for custom fields / columns / line values so changes show as one entry. */
const customText = (v: unknown): string => {
  if (Array.isArray(v)) {
    return v.length
      ? v.map((x) => (typeof x === "object" && x ? `${(x as { label?: string }).label}=${(x as { value?: string }).value ?? ""}` : String(x))).join("; ")
      : "—";
  }
  if (v && typeof v === "object") {
    const entries = Object.entries(v as Record<string, unknown>);
    return entries.length ? entries.map(([k, x]) => `${k}=${String(x)}`).join("; ") : "—";
  }
  return show(v);
};

const LINE_FIELDS: { key: keyof RfqLine; label: string }[] = [
  { key: "lineType", label: "type" },
  { key: "category", label: "category" },
  { key: "itemName", label: "name" },
  { key: "description", label: "description" },
  { key: "quantity", label: "qty" },
  { key: "unit", label: "unit" },
  { key: "specifications", label: "specs" },
  { key: "currency", label: "currency" },
  { key: "partNumber", label: "part no." },
];

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));

/** Field-level differences between two submitted snapshots. */
function diff(prev: RfqRevisionSnapshot, next: RfqRevisionSnapshot): string[] {
  const out: string[] = [];
  HEADER_FIELDS.forEach(({ key, label }) => {
    const a = key === "quotationDeadline" ? formatRfqDateTime(prev[key] as string) : show(prev[key]);
    const b = key === "quotationDeadline" ? formatRfqDateTime(next[key] as string) : show(next[key]);
    if (a !== b) out.push(`${label}: "${a}" → "${b}"`);
  });
  (
    [
      ["customFields", "Custom fields"],
      ["lineCustomColumns", "Extra item columns"],
    ] as const
  ).forEach(([key, label]) => {
    const a = customText(prev[key]);
    const b = customText(next[key]);
    if (a !== b) out.push(`${label}: "${a}" → "${b}"`);
  });

  const prevLines = prev.lines ?? [];
  const nextLines = next.lines ?? [];
  const prevById = new Map(prevLines.map((l) => [l.id, l]));
  const nextIds = new Set(nextLines.map((l) => l.id));

  nextLines.forEach((l) => {
    const old = l.id != null ? prevById.get(l.id) : undefined;
    if (!old) {
      out.push(`Added line "${show(l.itemName)}"`);
      return;
    }
    const changes = LINE_FIELDS.filter(({ key }) => show(old[key]) !== show(l[key])).map(
      ({ key, label }) => `${label} "${show(old[key])}" → "${show(l[key])}"`,
    );
    if (customText(old.customValues) !== customText(l.customValues)) {
      changes.push(`extra columns "${customText(old.customValues)}" → "${customText(l.customValues)}"`);
    }
    if (changes.length) out.push(`Line "${show(l.itemName)}": ${changes.join(", ")}`);
  });
  prevLines.forEach((l) => {
    if (l.id != null && !nextIds.has(l.id)) out.push(`Removed line "${show(l.itemName)}"`);
  });
  return out;
}

const ACTION_LABEL: Record<RfqRevision["action"], string> = {
  submitted: "Submitted",
  rejected: "Rejected",
  approved: "Approved",
};

export function RevisionHistory({ revisions }: { revisions: RfqRevision[] }) {
  if (!revisions.length) return null;
  const ordered = [...revisions].sort((a, b) => a.id - b.id);
  let lastSubmitted: RfqRevisionSnapshot | null = null;

  const rows = ordered.map((r) => {
    let changes: string[] | null = null;
    if (r.action === "submitted" && r.snapshot) {
      changes = lastSubmitted ? diff(lastSubmitted, r.snapshot) : null;
      lastSubmitted = r.snapshot;
    }
    return { r, changes };
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">History</CardTitle>
        <CardDescription>Each submission is versioned; resubmissions show what changed.</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="space-y-3">
          {rows
            .slice()
            .reverse()
            .map(({ r, changes }) => (
              <li key={r.id} className="rounded border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={r.action === "rejected" ? "destructive" : "outline"}>{ACTION_LABEL[r.action] ?? r.action}</Badge>
                  <span className="font-medium">v{r.version}</span>
                  <span className="text-xs text-muted-foreground">
                    {r.actor?.name ?? "—"} · {formatRfqDateTime(r.createdAt)}
                  </span>
                </div>
                {r.reason && <p className="mt-1 text-sm">{r.reason}</p>}
                {changes && changes.length > 0 && (
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                    {changes.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                )}
                {changes && changes.length === 0 && <p className="mt-1 text-xs text-muted-foreground">No changes from the previous version.</p>}
              </li>
            ))}
        </ol>
      </CardContent>
    </Card>
  );
}
