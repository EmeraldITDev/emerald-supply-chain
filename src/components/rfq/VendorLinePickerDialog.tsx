import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { PendingButton } from "@/components/ui/PendingButton";
import { AsyncVendorSearchSelect } from "@/components/vendors/AsyncVendorSearchSelect";
import type { RfqLine, RfqVendorRef } from "@/types/rfq-request";
import { UnregisteredBadge } from "./RfqBadges";
import { lineTypeLabel } from "./rfqFormat";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lines: RfqLine[];
  /** Pre-chosen vendor (recommendation / external); otherwise the user searches. */
  vendor?: RfqVendorRef | null;
  preselectedLineIds?: number[];
  title?: string;
  description?: string;
  confirmLabel?: string;
  pending?: boolean;
  onConfirm: (vendor: RfqVendorRef, lineIds: number[]) => void | Promise<void>;
  /** Offered when searching — opens the external-vendor dialog. */
  onAddExternal?: () => void;
}

export function VendorLinePickerDialog({
  open,
  onOpenChange,
  lines,
  vendor,
  preselectedLineIds,
  title = "Add vendor to lines",
  description = "Tick the lines this vendor should quote for.",
  confirmLabel = "Add vendor",
  pending,
  onConfirm,
  onAddExternal,
}: Props) {
  const [picked, setPicked] = useState<RfqVendorRef | null>(vendor ?? null);
  const [searchValue, setSearchValue] = useState("");
  const [lineIds, setLineIds] = useState<number[]>([]);

  // Reset only when the dialog opens (parents pass fresh arrays every render).
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setPicked(vendor ?? null);
      setSearchValue("");
      setLineIds(preselectedLineIds?.length ? preselectedLineIds : lines.length === 1 ? [lines[0].id] : []);
    }
    wasOpen.current = open;
  }, [open, vendor, preselectedLineIds, lines]);

  const toggle = (id: number, on: boolean) =>
    setLineIds((cur) => (on ? Array.from(new Set([...cur, id])) : cur.filter((x) => x !== id)));

  const allOn = lineIds.length === lines.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {vendor ? (
            <div className="rounded border px-3 py-2 text-sm">
              <div className="flex items-center gap-2 font-medium">
                {vendor.name} {vendor.isUnregistered && <UnregisteredBadge />}
              </div>
              {vendor.email && <div className="text-xs text-muted-foreground">{vendor.email}</div>}
            </div>
          ) : (
            <div className="space-y-2">
              <AsyncVendorSearchSelect
                value={searchValue}
                purpose="rfq"
                label="Vendor"
                onChange={(id, v) => {
                  setSearchValue(id);
                  setPicked(
                    v
                      ? { vendorId: String(v.id), name: v.name, email: v.email ?? null, isUnregistered: Boolean(v.isUnregistered) }
                      : { vendorId: id, name: id },
                  );
                }}
              />
              {onAddExternal && (
                <button type="button" className="text-xs text-primary underline" onClick={onAddExternal}>
                  Vendor not on the portal? Add an external vendor
                </button>
              )}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Lines</Label>
              <button
                type="button"
                className="text-xs text-primary underline"
                onClick={() => setLineIds(allOn ? [] : lines.map((l) => l.id))}
              >
                {allOn ? "Clear all" : "Select all"}
              </button>
            </div>
            <div className="max-h-64 space-y-1 overflow-y-auto rounded border p-2">
              {lines.map((l, idx) => {
                const already = picked ? (l.vendors ?? []).some((v) => v.vendorId === picked.vendorId) : false;
                return (
                  <label key={l.id} className="flex items-start gap-2 rounded px-1 py-1 text-sm hover:bg-muted/50">
                    <Checkbox
                      checked={already || lineIds.includes(l.id)}
                      disabled={already}
                      onCheckedChange={(c) => toggle(l.id, c === true)}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="font-medium">
                        {l.lineNo ?? idx + 1}. {l.itemName}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {lineTypeLabel(l.lineType)} · {l.category} · {l.quantity} {l.unit} · {l.currency}
                        {already ? " · already assigned" : ""}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <PendingButton
            isPending={pending}
            disabled={!picked || lineIds.length === 0 || pending}
            onClick={() => picked && onConfirm(picked, lineIds)}
          >
            {confirmLabel}
          </PendingButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
