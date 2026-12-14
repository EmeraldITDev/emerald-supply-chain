import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Award, CheckCircle2, ExternalLink, XCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { PendingButton } from "@/components/ui/PendingButton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { rfqRequestApi } from "@/services/rfqRequestApi";
import type { RfqAwardLineInput, RfqDetail, RfqQuotation, RfqQuotationItem } from "@/types/rfq-request";
import { UnregisteredBadge } from "./RfqBadges";
import { ReasonDialog } from "./ReasonDialog";
import { formatRfqMoney, lineTypeLabel } from "./rfqFormat";
import type { useRfqAction } from "./useRfq";

const NO_AWARD = "none";

type Choice = { value: string; reason: string };

interface Props {
  rfq: RfqDetail;
  action: ReturnType<typeof useRfqAction>;
}

/** Per-line award (one vendor per line, or No award), SCD approval, and the generated PO drafts. */
export function AwardPanel({ rfq, action }: Props) {
  const { toast } = useToast();
  const [rejectOpen, setRejectOpen] = useState(false);

  const optionsByLine = useMemo(() => {
    const map: Record<number, { quote: RfqQuotation; item: RfqQuotationItem }[]> = {};
    rfq.lines.forEach((l) => {
      map[l.id] = rfq.quotations
        .flatMap((q) => q.items.filter((i) => i.rfqItemId === l.id).map((item) => ({ quote: q, item })))
        .sort((a, b) => a.item.total - b.item.total);
    });
    return map;
  }, [rfq.lines, rfq.quotations]);

  const [choices, setChoices] = useState<Record<number, Choice>>({});
  useEffect(() => {
    const init: Record<number, Choice> = {};
    rfq.lines.forEach((l) => {
      const cheapest = optionsByLine[l.id]?.find((o) => o.item.isCheapest) ?? optionsByLine[l.id]?.[0];
      init[l.id] = { value: cheapest ? String(cheapest.item.id) : NO_AWARD, reason: "" };
    });
    setChoices(init);
  }, [rfq.lines, optionsByLine]);

  const needsReason = (lineId: number): boolean => {
    const c = choices[lineId];
    if (!c) return false;
    if (c.value === NO_AWARD) return true;
    const opt = optionsByLine[lineId]?.find((o) => String(o.item.id) === c.value);
    return Boolean(opt && !opt.item.isCheapest);
  };

  const submit = async () => {
    const missing = rfq.lines.find((l) => needsReason(l.id) && (choices[l.id]?.reason.trim().length ?? 0) < 3);
    if (missing) {
      toast({
        title: `Give a reason for line "${missing.itemName}"`,
        description: "Required for No award or when the selected quote is not the lowest.",
        variant: "destructive",
      });
      return;
    }
    const lines: RfqAwardLineInput[] = rfq.lines.map((l) => {
      const c = choices[l.id];
      return c.value === NO_AWARD
        ? { rfqItemId: l.id, noAward: true, reason: c.reason.trim() }
        : { rfqItemId: l.id, quotationItemId: Number(c.value), reason: c.reason.trim() || undefined };
    });
    await action.run("award", () => rfqRequestApi.submitAward(rfq.id, lines), (d) =>
      d.state === "award_pending_approval"
        ? "Award sent to the Supply Chain Director for approval"
        : `Award approved — ${d.purchaseOrders.length} PO draft(s) created`,
    );
  };

  const lineById = (id: number) => rfq.lines.find((l) => l.id === id);

  // ── Award decided (pending approval / approved) ──────────────────────────
  if (rfq.state !== "issued") {
    if (rfq.awards.length === 0 && rfq.purchaseOrders.length === 0 && !rfq.lines.some((l) => l.awardStatus === "no_award")) {
      return null;
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Award className="h-4 w-4" /> Award
            {rfq.state === "award_pending_approval" && <Badge variant="outline">Awaiting SCD approval</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Line</TableHead>
                  <TableHead>Vendor</TableHead>
                  <TableHead className="text-right">Total (incl. VAT)</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>PO</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rfq.lines.map((l, idx) => {
                  const a = rfq.awards.find((x) => x.rfqItemId === l.id);
                  return (
                    <TableRow key={l.id}>
                      <TableCell>
                        <div className="font-medium">
                          {l.lineNo ?? idx + 1}. {l.itemName}
                        </div>
                        <div className="text-xs text-muted-foreground">{lineTypeLabel(l.lineType)}</div>
                      </TableCell>
                      <TableCell>
                        {a?.vendor ? (
                          <span className="flex items-center gap-1">
                            {a.vendor.name}
                            {!a.isCheapest && <Badge variant="outline" className="text-[10px]">Not lowest</Badge>}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">No award</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">{a ? formatRfqMoney(a.total, a.currency) : "—"}</TableCell>
                      <TableCell className="max-w-[260px] text-xs text-muted-foreground">
                        {a?.reason || (!a ? l.noAwardReason : null) || "—"}
                      </TableCell>
                      <TableCell>
                        {a?.purchaseOrder ? (
                          <Link to={`/procurement?mrf=${encodeURIComponent(a.purchaseOrder.id)}`} className="text-primary underline">
                            {a.purchaseOrder.poNumber || a.purchaseOrder.formattedId}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {rfq.permissions.canApproveAward && (
            <div className="flex flex-wrap gap-2 border-t pt-3">
              <PendingButton
                isPending={action.pending === "approve-award"}
                disabled={action.pending !== null}
                onClick={() =>
                  action.run("approve-award", () => rfqRequestApi.approveAward(rfq.id), (d) => `Award approved — ${d.purchaseOrders.length} PO draft(s) created`)
                }
              >
                <CheckCircle2 className="mr-2 h-4 w-4" /> Approve award &amp; create POs
              </PendingButton>
              <Button variant="outline" disabled={action.pending !== null} onClick={() => setRejectOpen(true)}>
                <XCircle className="mr-2 h-4 w-4" /> Send back
              </Button>
            </div>
          )}

          {rfq.purchaseOrders.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <h4 className="text-sm font-semibold">Purchase order drafts</h4>
              <p className="text-xs text-muted-foreground">
                One draft per vendor, currency and type. Continue on the Procurement PO screen (generate, sign, GRN, payment).
              </p>
              <div className="grid gap-2 md:grid-cols-2">
                {rfq.purchaseOrders.map((po) => (
                  <Link
                    key={po.id}
                    to={`/procurement?mrf=${encodeURIComponent(po.id)}`}
                    className="flex items-center justify-between rounded border p-3 text-sm hover:bg-muted/50"
                  >
                    <span>
                      <span className="font-medium">{po.poNumber || po.formattedId}</span>
                      <span className="block text-xs text-muted-foreground">
                        {po.vendor?.name} · {po.poType === "services" ? "Services" : "Goods"} · {po.currency}
                      </span>
                    </span>
                    <ExternalLink className="h-4 w-4 text-muted-foreground" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </CardContent>
        <ReasonDialog
          open={rejectOpen}
          onOpenChange={setRejectOpen}
          title="Send award back"
          description="The award returns to the Procurement Manager to revise."
          confirmLabel="Send back"
          destructive
          pending={action.pending === "reject-award"}
          onConfirm={async (reason) => {
            const ok = await action.run("reject-award", () => rfqRequestApi.rejectAward(rfq.id, reason), "Award sent back");
            if (ok) setRejectOpen(false);
          }}
        />
      </Card>
    );
  }

  // ── Awarding (issued) ────────────────────────────────────────────────────
  if (!rfq.permissions.canAward) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Award className="h-4 w-4" /> Award
        </CardTitle>
        <CardDescription>
          Pick one vendor per line, or No award. A reason is needed when you skip the lowest quote.
          {!rfq.permissions.isScd && " Your award goes to the Supply Chain Director for approval."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {rfq.awardRejectionReason && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Previous award sent back</AlertTitle>
            <AlertDescription>{rfq.awardRejectionReason}</AlertDescription>
          </Alert>
        )}
        {!rfq.deadlinePassed && (
          <p className="text-xs text-muted-foreground">The quotation deadline has not passed yet — more quotes may still arrive.</p>
        )}

        {rfq.lines.map((l, idx) => {
          const opts = optionsByLine[l.id] ?? [];
          const c = choices[l.id] ?? { value: NO_AWARD, reason: "" };
          return (
            <div key={l.id} className="rounded-lg border p-3 space-y-2">
              <div className="font-medium">
                {l.lineNo ?? idx + 1}. {l.itemName}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  · {l.quantity} {l.unit} · {l.currency}
                </span>
              </div>
              <RadioGroup
                value={c.value}
                onValueChange={(v) => setChoices((cur) => ({ ...cur, [l.id]: { ...cur[l.id], value: v } }))}
                className="gap-1"
              >
                {opts.map(({ quote, item }) => (
                  <label key={item.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted/50">
                    <RadioGroupItem value={String(item.id)} />
                    <span className="flex flex-1 flex-wrap items-center gap-2">
                      <span className="font-medium">{quote.vendor.name}</span>
                      {"isUnregistered" in quote.vendor && quote.vendor.isUnregistered && <UnregisteredBadge />}
                      {item.isCheapest && <Badge className="bg-emerald-600 text-[10px] hover:bg-emerald-600">Lowest</Badge>}
                      {quote.isLate && <Badge variant="destructive" className="text-[10px]">Late</Badge>}
                      <span className="text-muted-foreground">
                        {formatRfqMoney(item.total, item.currency ?? l.currency)}
                        {item.leadTimeDays != null ? ` · ${item.leadTimeDays}d` : ""}
                      </span>
                    </span>
                  </label>
                ))}
                <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted/50">
                  <RadioGroupItem value={NO_AWARD} />
                  <span>No award{opts.length === 0 ? " (no quotes received)" : ""}</span>
                </label>
              </RadioGroup>
              {needsReason(l.id) && (
                <div className="space-y-1">
                  <Label className="text-xs">
                    {c.value === NO_AWARD ? "Reason for no award *" : "Reason for not choosing the lowest quote *"}
                  </Label>
                  <Textarea
                    rows={2}
                    value={c.reason}
                    onChange={(e) => setChoices((cur) => ({ ...cur, [l.id]: { ...cur[l.id], reason: e.target.value } }))}
                  />
                </div>
              )}
            </div>
          );
        })}

        <div className="flex justify-end">
          <PendingButton isPending={action.pending === "award"} disabled={action.pending !== null} onClick={submit}>
            <Award className="mr-2 h-4 w-4" /> {rfq.permissions.isScd ? "Award & create PO drafts" : "Submit award for approval"}
          </PendingButton>
        </div>
      </CardContent>
    </Card>
  );
}
