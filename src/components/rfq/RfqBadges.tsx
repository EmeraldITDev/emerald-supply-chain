import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { RfqState } from "@/types/rfq-request";
import { RFQ_STATE_CLASSES, RFQ_STATE_LABELS } from "./rfqFormat";

/** Vendor added from an RFQ as an external supplier — no portal account, never onboarded. */
export function UnregisteredBadge({ className }: { className?: string }) {
  return (
    <Badge
      variant="outline"
      title="External vendor added from an RFQ — no portal account. Quotes are recorded offline and invoices uploaded by procurement."
      className={cn(
        "border-amber-400 text-amber-800 dark:border-amber-500 dark:text-amber-200 text-[10px] uppercase tracking-wide",
        className,
      )}
    >
      Unregistered
    </Badge>
  );
}

export function RfqStateBadge({ state, className }: { state: RfqState; className?: string }) {
  return (
    <Badge variant="outline" className={cn(RFQ_STATE_CLASSES[state] ?? "", className)}>
      {RFQ_STATE_LABELS[state] ?? state}
    </Badge>
  );
}
