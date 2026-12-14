import { useEffect, useMemo, useState } from "react";
import { UserPlus, X, Building2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PendingButton } from "@/components/ui/PendingButton";
import { rfqRequestApi } from "@/services/rfqRequestApi";
import type { RfqDetail, RfqLine, RfqRecommendation, RfqVendorRef } from "@/types/rfq-request";
import { UnregisteredBadge } from "./RfqBadges";
import { ExternalVendorDialog } from "./ExternalVendorDialog";
import { VendorLinePickerDialog } from "./VendorLinePickerDialog";
import { VendorRecommendationsPanel } from "./VendorRecommendationsPanel";
import { lineTypeLabel } from "./rfqFormat";
import type { useRfqAction } from "./useRfq";

type Assignments = Record<number, RfqVendorRef[]>;

function fromLines(lines: RfqLine[]): Assignments {
  const out: Assignments = {};
  lines.forEach((l) => {
    out[l.id] = (l.vendors ?? []).map((v) => ({
      vendorId: v.vendorId,
      name: v.name,
      email: v.email,
      isUnregistered: v.isUnregistered,
    }));
  });
  return out;
}

const signature = (a: Assignments) =>
  JSON.stringify(
    Object.keys(a)
      .sort()
      .map((k) => [k, a[Number(k)].map((v) => v.vendorId).sort()]),
  );

interface Props {
  rfq: RfqDetail;
  action: ReturnType<typeof useRfqAction>;
  /** Reports unsaved changes so approve can be blocked until saved. */
  onDirtyChange?: (dirty: boolean) => void;
}

/** Per-line vendor assignment by PM / SCD: during review, or after approval until emailed. */
export function VendorAssignmentPanel({ rfq, action, onDirtyChange }: Props) {
  const editable = rfq.permissions.canAssignVendors ?? rfq.permissions.canReview;
  const [assignments, setAssignments] = useState<Assignments>(() => fromLines(rfq.lines));
  const saved = useMemo(() => fromLines(rfq.lines), [rfq.lines]);
  const dirty = signature(assignments) !== signature(saved);

  useEffect(() => {
    setAssignments(fromLines(rfq.lines));
  }, [rfq.lines]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  // Tab content unmounts when hidden and its unsaved edits are discarded, so clear the
  // flag; otherwise Approve / Email vendor(s) would stay blocked until a reload.
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const [picker, setPicker] = useState<{ open: boolean; vendor?: RfqVendorRef | null; lineIds?: number[] }>({ open: false });
  const [externalOpen, setExternalOpen] = useState(false);

  // Lines carry the local assignment so the picker shows "already assigned".
  const linesWithLocal: RfqLine[] = rfq.lines.map((l) => ({
    ...l,
    vendors: (assignments[l.id] ?? []).map((v) => ({ ...v, addedAfterIssue: false })),
  }));

  const assignedEverywhere = useMemo(() => {
    const ids = new Set<string>();
    const all = rfq.lines.map((l) => new Set((assignments[l.id] ?? []).map((v) => v.vendorId)));
    all[0]?.forEach((id) => {
      if (all.every((s) => s.has(id))) ids.add(id);
    });
    return ids;
  }, [assignments, rfq.lines]);

  const addVendor = (vendor: RfqVendorRef, lineIds: number[]) => {
    setAssignments((cur) => {
      const next = { ...cur };
      lineIds.forEach((id) => {
        const list = next[id] ?? [];
        if (!list.some((v) => v.vendorId === vendor.vendorId)) next[id] = [...list, vendor];
      });
      return next;
    });
    setPicker({ open: false });
  };

  const removeVendor = (lineId: number, vendorId: string) =>
    setAssignments((cur) => ({ ...cur, [lineId]: (cur[lineId] ?? []).filter((v) => v.vendorId !== vendorId) }));

  const save = () =>
    action.run(
      "assign",
      () =>
        rfqRequestApi.assignVendors(
          rfq.id,
          rfq.lines.map((l) => ({ rfq_item_id: l.id, vendor_ids: (assignments[l.id] ?? []).map((v) => v.vendorId) })),
        ),
      "Vendor assignments saved",
    );

  const onRecommendation = (rec: RfqRecommendation) =>
    setPicker({
      open: true,
      vendor: {
        vendorId: rec.vendor.vendorId,
        name: rec.vendor.name,
        email: rec.vendor.email,
        isUnregistered: rec.vendor.isUnregistered,
      },
      lineIds: rec.matchedLineIds,
    });

  const linesWithoutVendors = rfq.lines.filter((l) => (assignments[l.id] ?? []).length === 0).length;

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <Card className="xl:col-span-2">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between space-y-0">
          <div>
            <CardTitle className="text-base">Line items &amp; vendors</CardTitle>
            <CardDescription>
              {!editable
                ? "Vendors invited per line."
                : rfq.state === "approved"
                  ? "Assign at least one vendor to every line and save, then email vendors."
                  : "Assign at least one vendor to every line before approving."}
            </CardDescription>
          </div>
          {editable && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setPicker({ open: true })}>
                <UserPlus className="mr-1 h-4 w-4" /> Add vendor
              </Button>
              <Button size="sm" variant="outline" onClick={() => setExternalOpen(true)}>
                <Building2 className="mr-1 h-4 w-4" /> External vendor
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {rfq.lines.map((line, idx) => {
            const vendors = editable ? assignments[line.id] ?? [] : line.vendors ?? [];
            return (
              <div key={line.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium">
                      {line.lineNo ?? idx + 1}. {line.itemName}
                      {line.partNumber && <span className="ml-2 text-xs font-normal text-muted-foreground">Part no. {line.partNumber}</span>}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {lineTypeLabel(line.lineType)} · {line.category} · {line.quantity} {line.unit} · {line.currency}
                    </div>
                    {rfq.lineCustomColumns?.some((c) => line.customValues?.[c]) && (
                      <div className="mt-1 text-xs text-muted-foreground">
                        {rfq.lineCustomColumns
                          .filter((c) => line.customValues?.[c])
                          .map((c) => `${c}: ${line.customValues?.[c]}`)
                          .join(" · ")}
                      </div>
                    )}
                    {line.description && <p className="mt-1 text-sm text-muted-foreground">{line.description}</p>}
                    {line.specifications && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        <span className="font-medium">Specs:</span> {line.specifications}
                      </p>
                    )}
                  </div>
                  {line.awardStatus && line.awardStatus !== "open" && (
                    <Badge variant="outline">{line.awardStatus === "awarded" ? "Awarded" : "No award"}</Badge>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {vendors.length === 0 && (
                    <span className="text-xs text-destructive">{editable ? "No vendor yet" : "No vendors"}</span>
                  )}
                  {vendors.map((v) => (
                    <span
                      key={v.vendorId}
                      className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2 py-0.5 text-xs"
                    >
                      {v.name}
                      {v.isUnregistered && <UnregisteredBadge className="ml-1 px-1 py-0" />}
                      {"addedAfterIssue" in v && (v as { addedAfterIssue?: boolean }).addedAfterIssue && (
                        <span className="text-[10px] text-muted-foreground">(added later)</span>
                      )}
                      {editable && (
                        <button
                          type="button"
                          onClick={() => removeVendor(line.id, v.vendorId)}
                          aria-label={`Remove ${v.name}`}
                          className="ml-1 rounded-full hover:bg-muted"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}

          {editable && (
            <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                {dirty ? "You have unsaved vendor changes." : "All changes saved."}
                {linesWithoutVendors > 0 && ` ${linesWithoutVendors} line(s) still need a vendor.`}
              </p>
              <div className="flex gap-2">
                {dirty && (
                  <Button variant="ghost" size="sm" onClick={() => setAssignments(saved)}>
                    Discard
                  </Button>
                )}
                <PendingButton size="sm" isPending={action.pending === "assign"} disabled={!dirty} onClick={save}>
                  Save vendors
                </PendingButton>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {editable && (
        <VendorRecommendationsPanel rfqId={rfq.id} assignedVendorIds={assignedEverywhere} onAdd={onRecommendation} />
      )}

      <VendorLinePickerDialog
        open={picker.open}
        onOpenChange={(open) => setPicker((p) => ({ ...p, open }))}
        lines={linesWithLocal}
        vendor={picker.vendor}
        preselectedLineIds={picker.lineIds}
        onConfirm={addVendor}
        onAddExternal={() => {
          setPicker({ open: false });
          setExternalOpen(true);
        }}
      />
      <ExternalVendorDialog
        open={externalOpen}
        onOpenChange={setExternalOpen}
        onResolved={(vendor) => setPicker({ open: true, vendor, lineIds: rfq.lines.map((l) => l.id) })}
      />
    </div>
  );
}
