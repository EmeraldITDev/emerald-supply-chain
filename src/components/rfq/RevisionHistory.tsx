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
];

const LINE_FIELDS: { key: keyof RfqLine; label: string }[] = [
  { key: "lineType", label: "type" },
  { key: "category", label: "category" },
  { key: "itemName", label: "name" },
  { key: "description", label: "description" },
  { key: "quantity", label: "qty" },
  { key: "unit", label: "unit" },
  { key: "specifications", label: "specs" },
  { key: "currency", label: "currency" },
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
