import { useEffect, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PendingButton } from "@/components/ui/PendingButton";
import { useToast } from "@/hooks/use-toast";
import { rfqRequestApi } from "@/services/rfqRequestApi";
import type { RfqDetail } from "@/types/rfq-request";
import { QuoteLinesEditor } from "./QuoteLinesEditor";
import { initialQuoteDraft, quoteDraftToInput, type QuoteDraft } from "./quoteDraft";
import type { useRfqAction } from "./useRfq";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rfq: RfqDetail;
  action: ReturnType<typeof useRfqAction>;
  /** Pre-select a vendor (e.g. from the matrix). */
  vendorId?: string | null;
}

/**
 * PM / SCD records a quotation received by email / paper — required for
 * unregistered vendors, allowed for any invited vendor. After the deadline
 * it is marked Late and needs a reason.
 */
export function OfflineQuotationDialog({ open, onOpenChange, rfq, action, vendorId: presetVendorId }: Props) {
  const { toast } = useToast();
  const invited = rfq.dispatches;
  const [vendorId, setVendorId] = useState<string>("");
  const [draft, setDraft] = useState<QuoteDraft>({});
  const [validUntil, setValidUntil] = useState("");
  const [notes, setNotes] = useState("");
  const [lateReason, setLateReason] = useState("");
  const [document, setDocument] = useState<File | null>(null);

  const vendorLines = useMemo(() => {
    const d = invited.find((x) => x.vendorId === vendorId);
    return d ? rfq.lines.filter((l) => d.lineIds.includes(l.id)) : [];
  }, [invited, vendorId, rfq.lines]);

  const existing = useMemo(
    () => rfq.quotations.find((q) => "vendorId" in q.vendor && q.vendor.vendorId === vendorId) ?? null,
    [rfq.quotations, vendorId],
  );

  useEffect(() => {
    if (open) {
      setVendorId(presetVendorId ?? "");
      setNotes("");
      setLateReason("");
      setDocument(null);
    }
  }, [open, presetVendorId]);

  useEffect(() => {
    setDraft(initialQuoteDraft(vendorLines, existing));
    setValidUntil(existing?.validUntil ?? "");
  }, [vendorLines, existing]);

  const submit = async () => {
    if (!vendorId) {
      toast({ title: "Select the vendor this quote is from", variant: "destructive" });
      return;
    }
    const parsed = quoteDraftToInput(vendorLines, draft);
    if ("error" in parsed) {
      toast({ title: parsed.error, variant: "destructive" });
      return;
    }
    if (rfq.deadlinePassed && lateReason.trim().length < 3) {
      toast({ title: "Give a reason for recording a late quote", variant: "destructive" });
      return;
    }
    const ok = await action.run(
      "offline",
      () =>
        rfqRequestApi.recordOfflineQuotation(rfq.id, vendorId, {
          lines: parsed.lines,
          validUntil: validUntil || undefined,
          notes: notes.trim() || undefined,
          lateReason: rfq.deadlinePassed ? lateReason.trim() : undefined,
          document,
        }),
      "Offline quotation recorded",
    );
    if (ok) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Record offline quotation</DialogTitle>
          <DialogDescription>Enter the quote exactly as received. Prices are in each line&apos;s currency.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {rfq.deadlinePassed && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>The deadline has passed — this quote will be marked Late.</AlertDescription>
            </Alert>
          )}

          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1 md:col-span-2">
              <Label>Vendor *</Label>
              <Select value={vendorId || undefined} onValueChange={setVendorId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select an invited vendor" />
                </SelectTrigger>
                <SelectContent>
                  {invited
                    .filter((d) => !d.declinedAt)
                    .map((d) => (
                      <SelectItem key={d.vendorId} value={d.vendorId}>
                        {d.name}
                        {d.isUnregistered ? " (unregistered)" : ""}
                        {d.quoted ? " — has a quote (will be replaced)" : ""}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Valid until</Label>
              <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
            </div>
          </div>

          {vendorId && vendorLines.length > 0 && <QuoteLinesEditor lines={vendorLines} draft={draft} onChange={setDraft} />}

          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label>Quotation document</Label>
              <Input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg" onChange={(e) => setDocument(e.target.files?.[0] ?? null)} />
            </div>
            <div className="space-y-1">
              <Label>Notes</Label>
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            {rfq.deadlinePassed && (
              <div className="space-y-1 md:col-span-2">
                <Label>Late reason *</Label>
                <Textarea rows={2} value={lateReason} onChange={(e) => setLateReason(e.target.value)} />
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <PendingButton isPending={action.pending === "offline"} disabled={!vendorId} onClick={submit}>
            Save quotation
          </PendingButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
