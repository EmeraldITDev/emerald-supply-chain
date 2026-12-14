import { useQuery } from "@tanstack/react-query";
import { Lightbulb, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { queryKeys } from "@/lib/queryKeys";
import { rfqRequestApi } from "@/services/rfqRequestApi";
import type { RfqRecommendation } from "@/types/rfq-request";
import { UnregisteredBadge } from "./RfqBadges";
import { RECOMMENDATION_LEVEL_CLASS, RECOMMENDATION_LEVEL_LABEL } from "./rfqFormat";

interface Props {
  rfqId: string;
  /** Re-fetch key part so assignments made locally don't keep showing a vendor. */
  assignedVendorIds: Set<string>;
  onAdd: (rec: RfqRecommendation) => void;
}

/** Explainable, database-driven vendor suggestions (past POs, past quotes, category, track record). */
export function VendorRecommendationsPanel({ rfqId, assignedVendorIds, onAdd }: Props) {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: queryKeys.rfqRequests.recommendations(rfqId),
    queryFn: async () => {
      const res = await rfqRequestApi.recommendations(rfqId);
      if (!res.success || !res.data) throw new Error(res.error || "Failed to load recommendations");
      return res.data;
    },
    staleTime: 60_000,
  });

  const recs = data ?? [];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Lightbulb className="h-4 w-4 text-amber-500" /> Suggested vendors
        </CardTitle>
        <CardDescription>Based on past purchase orders, past quotes, vendor categories and track record.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading && <p className="text-sm text-muted-foreground">Finding matches…</p>}
        {isError && <p className="text-sm text-destructive">{(error as Error)?.message}</p>}
        {!isLoading && !isError && recs.length === 0 && (
          <p className="text-sm text-muted-foreground">No suggestions — search the vendor list or add an external vendor.</p>
        )}
        {recs.map((rec) => {
          const fullyAssigned = assignedVendorIds.has(rec.vendor.vendorId);
          return (
            <div key={rec.vendor.vendorId} className="rounded-lg border p-3 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/vendors/${encodeURIComponent(rec.vendor.vendorId)}`}
                      target="_blank"
                      className="font-medium hover:underline"
                    >
                      {rec.vendor.name}
                    </Link>
                    {rec.vendor.isUnregistered && <UnregisteredBadge />}
                    <Badge variant="outline" className={RECOMMENDATION_LEVEL_CLASS[rec.level]}>
                      {RECOMMENDATION_LEVEL_LABEL[rec.level]}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Strong/good fit for {rec.coverage} of {rec.lineCount} line{rec.lineCount === 1 ? "" : "s"} · matches{" "}
                    {rec.lines.map((l) => l.itemName).join(", ")}
                  </p>
                </div>
                <Button size="sm" variant={fullyAssigned ? "ghost" : "outline"} onClick={() => onAdd(rec)}>
                  <Plus className="mr-1 h-3 w-3" /> Add
                </Button>
              </div>
              <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                {rec.reasons.map((r, i) => (
                  <li key={`${r.type}-${i}`}>{r.text}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
