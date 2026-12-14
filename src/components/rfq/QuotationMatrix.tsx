import { useState } from "react";
import { FilePlus2, Paperclip } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { RfqDetail, RfqQuotation } from "@/types/rfq-request";
import { UnregisteredBadge } from "./RfqBadges";
import { OfflineQuotationDialog } from "./OfflineQuotationDialog";
import { attachmentName, attachmentUrl, formatRfqDateTime, formatRfqMoney } from "./rfqFormat";
import type { useRfqAction } from "./useRfq";

const vendorIdOf = (q: RfqQuotation) => ("vendorId" in q.vendor ? q.vendor.vendorId : q.vendor.name);

/** Per-line comparison of every quote (VAT-inclusive totals; cheapest highlighted). */
export function QuotationMatrix({ rfq, action }: { rfq: RfqDetail; action: ReturnType<typeof useRfqAction> }) {
  const [offlineOpen, setOfflineOpen] = useState(false);
  const quotes = rfq.quotations;
  const declined = rfq.dispatches.filter((d) => d.declinedAt);
  const awaiting = rfq.dispatches.filter((d) => !d.declinedAt && !d.quoted);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-base">Quotations</CardTitle>
          <CardDescription>
            {quotes.length} received · {awaiting.length} awaiting · {declined.length} declined. Totals include VAT.
          </CardDescription>
        </div>
        {rfq.permissions.canRecordOffline && (
          <Button size="sm" variant="outline" onClick={() => setOfflineOpen(true)}>
            <FilePlus2 className="mr-1 h-4 w-4" /> Record offline quote
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {quotes.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No quotations yet.</p>
        ) : (
          <div className="overflow-x-auto rounded border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="sticky left-0 z-10 min-w-[220px] bg-muted/50 p-2 text-left font-medium">Line</th>
                  {quotes.map((q) => (
                    <th key={q.id} className="min-w-[190px] border-l p-2 text-left align-top font-medium">
                      <div className="flex flex-wrap items-center gap-1">
                        {q.vendor.name}
                        {"isUnregistered" in q.vendor && q.vendor.isUnregistered && <UnregisteredBadge />}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <Badge variant="outline" className="text-[10px]">
                          {q.source === "offline" ? "Offline" : "Portal"}
                        </Badge>
                        {q.isLate && (
                          <Badge variant="destructive" className="text-[10px]" title={q.lateReason ?? undefined}>
                            Late
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] font-normal text-muted-foreground">
                        {formatRfqDateTime(q.submittedAt)}
                        {q.validUntil ? ` · valid to ${q.validUntil}` : ""}
                        {q.recordedBy ? ` · by ${q.recordedBy.name}` : ""}
                      </div>
                      {q.document && attachmentUrl(q.document) && (
                        <a
                          href={attachmentUrl(q.document)}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-normal text-primary underline"
                        >
                          <Paperclip className="h-3 w-3" /> {attachmentName(q.document)}
                        </a>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rfq.lines.map((line, idx) => (
                  <tr key={line.id} className="border-t">
                    <td className="sticky left-0 z-10 bg-background p-2 align-top">
                      <div className="font-medium">
                        {line.lineNo ?? idx + 1}. {line.itemName}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {line.quantity} {line.unit} · {line.currency}
                      </div>
                    </td>
                    {quotes.map((q) => {
                      const item = q.items.find((i) => i.rfqItemId === line.id);
                      const invited = rfq.dispatches.find((d) => d.vendorId === vendorIdOf(q))?.lineIds.includes(line.id);
                      if (!item) {
                        return (
                          <td key={q.id} className="border-l p-2 align-top text-xs text-muted-foreground">
                            {invited ? "Not quoted" : "—"}
                          </td>
                        );
                      }
                      return (
                        <td
                          key={q.id}
                          className={cn(
                            "border-l p-2 align-top",
                            item.isCheapest && "bg-emerald-50 dark:bg-emerald-950/30",
                          )}
                        >
                          <div className="font-semibold">{formatRfqMoney(item.total, item.currency ?? line.currency)}</div>
                          <div className="text-xs text-muted-foreground">
                            {formatRfqMoney(item.unitPrice, item.currency ?? line.currency)} / {line.unit} · VAT {item.vatRate}%
                          </div>
                          {item.leadTimeDays != null && (
                            <div className="text-xs text-muted-foreground">Lead time {item.leadTimeDays} day(s)</div>
                          )}
                          {item.remarks && <div className="text-xs italic text-muted-foreground">{item.remarks}</div>}
                          {item.isCheapest && (
                            <Badge className="mt-1 bg-emerald-600 text-[10px] hover:bg-emerald-600">Lowest</Badge>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {declined.length > 0 && (
          <div className="text-xs text-muted-foreground">
            <span className="font-medium">Declined:</span>{" "}
            {declined.map((d) => `${d.name}${d.declineReason ? ` (${d.declineReason})` : ""}`).join("; ")}
          </div>
        )}
      </CardContent>

      {rfq.permissions.canRecordOffline && (
        <OfflineQuotationDialog open={offlineOpen} onOpenChange={setOfflineOpen} rfq={rfq} action={action} />
      )}
    </Card>
  );
}
