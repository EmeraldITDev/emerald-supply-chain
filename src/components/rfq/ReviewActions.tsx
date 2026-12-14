import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PendingButton } from "@/components/ui/PendingButton";
import { rfqRequestApi } from "@/services/rfqRequestApi";
import type { RfqDetail } from "@/types/rfq-request";
import { ReasonDialog } from "./ReasonDialog";
import type { useRfqAction } from "./useRfq";

interface Props {
  rfq: RfqDetail;
  action: ReturnType<typeof useRfqAction>;
  hasUnsavedVendors: boolean;
}

/** PM / SCD approve (every line needs a vendor) or reject with a reason. */
export function ReviewActions({ rfq, action, hasUnsavedVendors }: Props) {
  const [rejectOpen, setRejectOpen] = useState(false);
  if (!rfq.permissions.canReview) return null;

  const missing = rfq.lines.filter((l) => (l.vendors ?? []).length === 0).length;
  const blocked = hasUnsavedVendors || missing > 0;

  return (
    <Alert className="border-amber-300 bg-amber-50/60 dark:bg-amber-950/20">
      <AlertTitle>Review this RFQ</AlertTitle>
      <AlertDescription className="space-y-3">
        <p className="text-sm">
          Assign vendors to each line, then approve. After approval you can email the vendors. Rejecting returns it to the
          creator with your reason.
        </p>
        {blocked && (
          <p className="text-xs text-muted-foreground">
            {hasUnsavedVendors ? "Save your vendor changes first. " : ""}
            {missing > 0 ? `${missing} line(s) have no vendor yet.` : ""}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <PendingButton
            isPending={action.pending === "approve"}
            disabled={blocked || action.pending !== null}
            onClick={() => action.run("approve", () => rfqRequestApi.approve(rfq.id), "RFQ approved — you can now email the vendors")}
          >
            <CheckCircle2 className="mr-2 h-4 w-4" /> Approve
          </PendingButton>
          <Button variant="outline" disabled={action.pending !== null} onClick={() => setRejectOpen(true)}>
            <XCircle className="mr-2 h-4 w-4" /> Reject
          </Button>
        </div>
      </AlertDescription>
      <ReasonDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title="Reject RFQ"
        description="The creator will see this reason and can edit and resubmit."
        confirmLabel="Reject RFQ"
        destructive
        pending={action.pending === "reject"}
        onConfirm={async (reason) => {
          const ok = await action.run("reject", () => rfqRequestApi.reject(rfq.id, reason), "RFQ returned to the creator");
          if (ok) setRejectOpen(false);
        }}
      />
    </Alert>
  );
}
