import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardList, Loader2, Paperclip } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PendingButton } from "@/components/ui/PendingButton";
import { useToast } from "@/hooks/use-toast";
import { vendorRfqRequestApi } from "@/services/rfqRequestApi";
import type { VendorRfqRequest } from "@/types/rfq-request";
import { QuoteLinesEditor } from "@/components/rfq/QuoteLinesEditor";
import { initialQuoteDraft, quoteDraftToInput, type QuoteDraft } from "@/components/rfq/quoteDraft";
import { ReasonDialog } from "@/components/rfq/ReasonDialog";
import { attachmentName, attachmentUrl, formatRfqDateTime, formatRfqMoney } from "@/components/rfq/rfqFormat";

function statusOf(r: VendorRfqRequest): { label: string; className: string } {
  if (r.declinedAt) return { label: "Declined", className: "bg-muted text-muted-foreground" };
  if (r.hasSubmittedQuote) return { label: "Quoted", className: "bg-emerald-600 text-white hover:bg-emerald-600" };
  if (r.canQuote) return { label: "Open", className: "bg-blue-600 text-white hover:bg-blue-600" };
  return { label: "Closed", className: "bg-muted text-muted-foreground" };
}

/** Quote form for one multi-line RFQ (only this vendor's lines). */
export function RfqRequestQuoteForm({ rfqId, onChanged }: { rfqId: string; onChanged?: () => void }) {
  const { toast } = useToast();
  const [rfq, setRfq] = useState<VendorRfqRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<QuoteDraft>({});
  const [validUntil, setValidUntil] = useState("");
  const [notes, setNotes] = useState("");
  const [document, setDocument] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [declining, setDeclining] = useState(false);

  const hydrate = (data: VendorRfqRequest) => {
    setRfq(data);
    setDraft(initialQuoteDraft(data.lines, data.myQuotation));
    setValidUntil(data.myQuotation?.validUntil ?? "");
    setNotes(data.myQuotation?.notes ?? "");
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    vendorRfqRequestApi.get(rfqId).then((res) => {
      if (cancelled) return;
      if (res.success && res.data) hydrate(res.data);
      else setError(res.error || "Failed to load RFQ");
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [rfqId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" /> Loading…
      </div>
    );
  }
  if (error || !rfq) return <p className="py-8 text-center text-sm text-destructive">{error || "RFQ not found"}</p>;

  const readOnly = !rfq.canQuote;
  const today = new Date().toISOString().slice(0, 10);

  const submit = async () => {
    const parsed = quoteDraftToInput(rfq.lines, draft);
    if ("error" in parsed) {
      toast({ title: parsed.error, variant: "destructive" });
      return;
    }
    if (!validUntil) {
      toast({ title: "Enter how long your quote is valid for", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    const res = await vendorRfqRequestApi.submitQuotation(rfq.id, {
      lines: parsed.lines,
      validUntil,
      notes: notes.trim() || undefined,
      document,
    });
    setSubmitting(false);
    if (!res.success || !res.data) {
      toast({ title: "Could not submit quotation", description: res.error, variant: "destructive" });
      return;
    }
    hydrate(res.data);
    setDocument(null);
    toast({ title: rfq.hasSubmittedQuote ? "Quotation updated" : "Quotation submitted" });
    onChanged?.();
  };

  const mine = rfq.myQuotation;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-semibold">{rfq.title}</h3>
          <Badge className={statusOf(rfq).className}>{statusOf(rfq).label}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {rfq.formattedId} · Deadline{" "}
          <span className={rfq.deadlinePassed ? "font-medium text-destructive" : "font-medium"}>{formatRfqDateTime(rfq.quotationDeadline)}</span>
        </p>
        {rfq.description && rfq.description !== rfq.title && <p className="text-sm">{rfq.description}</p>}
        {(rfq.incoterm || rfq.quoteValidityDays || rfq.requester?.name || (rfq.customFields ?? []).length > 0) && (
          <dl className="grid gap-x-6 gap-y-1 pt-1 text-sm sm:grid-cols-2">
            {rfq.incoterm && (
              <div className="flex gap-2">
                <dt className="text-muted-foreground">Incoterm:</dt>
                <dd className="font-medium">{rfq.incoterm}</dd>
              </div>
            )}
            {rfq.quoteValidityDays ? (
              <div className="flex gap-2">
                <dt className="text-muted-foreground">Quote validity:</dt>
                <dd className="font-medium">{rfq.quoteValidityDays} days</dd>
              </div>
            ) : null}
            {rfq.requester?.name && (
              <div className="flex gap-2">
                <dt className="text-muted-foreground">Requester:</dt>
                <dd>
                  {rfq.requester.name}
                  {rfq.requester.email ? ` (${rfq.requester.email})` : ""}
                  {rfq.requester.phone ? ` · ${rfq.requester.phone}` : ""}
                </dd>
              </div>
            )}
            {(rfq.customFields ?? []).map((f, i) => (
              <div key={`${f.label}-${i}`} className="flex gap-2">
                <dt className="text-muted-foreground">{f.label}:</dt>
                <dd>{f.value || "—"}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      {rfq.declinedAt && (
        <Alert>
          <AlertTitle>You declined this RFQ</AlertTitle>
          {rfq.declineReason && <AlertDescription>{rfq.declineReason}</AlertDescription>}
        </Alert>
      )}
      {!rfq.declinedAt && readOnly && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Quotations are closed</AlertTitle>
          <AlertDescription>The deadline has passed or the RFQ is no longer open. Contact procurement if you need help.</AlertDescription>
        </Alert>
      )}
      {mine && !readOnly && (
        <Alert>
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle>Quotation submitted {formatRfqDateTime(mine.submittedAt)}</AlertTitle>
          <AlertDescription>You can update it until the deadline.</AlertDescription>
        </Alert>
      )}

      {(rfq.paymentTerms || rfq.deliveryTerms || rfq.termsAndConditions || rfq.notes) && (
        <div className="grid gap-3 rounded border p-3 text-sm md:grid-cols-2">
          {rfq.paymentTerms && (
            <div>
              <div className="text-xs text-muted-foreground">Payment terms</div>
              <div className="whitespace-pre-wrap">{rfq.paymentTerms}</div>
            </div>
          )}
          {rfq.deliveryTerms && (
            <div>
              <div className="text-xs text-muted-foreground">Delivery terms</div>
              <div className="whitespace-pre-wrap">{rfq.deliveryTerms}</div>
            </div>
          )}
          {rfq.termsAndConditions && (
            <div className="md:col-span-2">
              <div className="text-xs text-muted-foreground">Terms &amp; conditions</div>
              <div className="whitespace-pre-wrap">{rfq.termsAndConditions}</div>
            </div>
          )}
          {rfq.notes && (
            <div className="md:col-span-2">
              <div className="text-xs text-muted-foreground">Notes</div>
              <div className="whitespace-pre-wrap">{rfq.notes}</div>
            </div>
          )}
        </div>
      )}

      {rfq.attachments.length > 0 && (
        <div className="flex flex-wrap gap-3 text-sm">
          {rfq.attachments.map((a, i) => (
            <a key={String(a.id ?? i)} href={attachmentUrl(a)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline">
              <Paperclip className="h-3 w-3" /> {attachmentName(a)}
            </a>
          ))}
        </div>
      )}

      {readOnly && mine ? (
        <div className="space-y-1 text-sm">
          <div className="font-medium">Your quotation</div>
          {rfq.lines.map((l) => {
            const item = mine.items.find((i) => i.rfqItemId === l.id);
            return (
              <div key={l.id} className="flex justify-between rounded border px-3 py-2">
                <span>{l.itemName}</span>
                <span>{item ? formatRfqMoney(item.total, item.currency ?? l.currency) : "Not quoted"}</span>
              </div>
            );
          })}
        </div>
      ) : (
        !rfq.declinedAt && <QuoteLinesEditor lines={rfq.lines} draft={draft} onChange={setDraft} disabled={readOnly} />
      )}

      {!readOnly && (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1">
              <Label>Quote valid until *</Label>
              <Input type="date" min={today} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Quotation document</Label>
              <Input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg" onChange={(e) => setDocument(e.target.files?.[0] ?? null)} />
              {mine?.document && !document && (
                <p className="text-xs text-muted-foreground">Current: {attachmentName(mine.document)}</p>
              )}
            </div>
            <div className="space-y-1">
              <Label>Notes</Label>
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {rfq.canDecline && (
              <Button variant="ghost" className="text-destructive" onClick={() => setDeclineOpen(true)}>
                Decline to quote
              </Button>
            )}
            <PendingButton isPending={submitting} onClick={submit}>
              {mine ? "Update quotation" : "Submit quotation"}
            </PendingButton>
          </div>
        </>
      )}

      <ReasonDialog
        open={declineOpen}
        onOpenChange={setDeclineOpen}
        title="Decline this RFQ"
        description="Procurement will be told you are not quoting."
        confirmLabel="Decline"
        destructive
        required={false}
        pending={declining}
        onConfirm={async (reason) => {
          setDeclining(true);
          const res = await vendorRfqRequestApi.decline(rfq.id, reason);
          setDeclining(false);
          if (!res.success || !res.data) {
            toast({ title: "Could not decline", description: res.error, variant: "destructive" });
            return;
          }
          hydrate(res.data);
          setDeclineOpen(false);
          toast({ title: "RFQ declined" });
          onChanged?.();
        }}
      />
    </div>
  );
}

/** Vendor-portal list of multi-line RFQs + quote dialog. */
export function VendorRfqRequestsSection({ rfqs, onChanged }: { rfqs: VendorRfqRequest[]; onChanged?: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (rfqs.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5" /> Multi-item RFQs
        </CardTitle>
        <CardDescription>Quote each line in its stated currency. You can update your quote until the deadline.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {rfqs.map((r) => {
          const s = statusOf(r);
          return (
            <div key={r.id} className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{r.title}</span>
                  <Badge className={s.className}>{s.label}</Badge>
                  {!r.viewedAt && r.canQuote && <Badge variant="outline">New</Badge>}
                </div>
                <p className="text-sm text-muted-foreground">
                  {r.formattedId} · {r.lines.length} line{r.lines.length === 1 ? "" : "s"} ·{" "}
                  {Array.from(new Set(r.lines.map((l) => l.currency))).join(", ")} · Deadline{" "}
                  <span className={r.deadlinePassed ? "text-destructive" : "font-medium"}>{formatRfqDateTime(r.quotationDeadline)}</span>
                </p>
              </div>
              <Button size="sm" variant={r.canQuote && !r.hasSubmittedQuote && !r.declinedAt ? "default" : "outline"} onClick={() => setOpenId(r.id)}>
                {r.canQuote && !r.declinedAt ? (r.hasSubmittedQuote ? "View / update quote" : "Submit quotation") : "View"}
              </Button>
            </div>
          );
        })}
      </CardContent>

      <Dialog open={openId !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Request for Quotation</DialogTitle>
            <DialogDescription>Only the lines you were invited to quote are shown.</DialogDescription>
          </DialogHeader>
          {openId && <RfqRequestQuoteForm rfqId={openId} onChanged={onChanged} />}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
