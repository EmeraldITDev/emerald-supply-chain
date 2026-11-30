import { useState } from "react";
import { Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/contexts/AuthContext";
import type { SRFRequest } from "@/contexts/AppContext";
import { srfApi } from "@/services/api";
import { getDisplayId } from "@/utils/displayId";
import { getScmRole } from "@/utils/scmRole";
import { getSrfRequesterDisplayName } from "@/utils/srfRequester";

const ALLOWED_ROLES = ["supply_chain_director", "supply_chain", "procurement_manager", "admin"];
const NOT_APPROVED_STAGES = ["", "supply_chain_director_review", "rejected"];

/**
 * Lets the Supply Chain Director, a Procurement Manager or an admin resend the requester's
 * "SRF Approved" email for an SRF that was approved before that email existed.
 * Self-contained so it can be removed by deleting this file, its one use in
 * SRFDetailPanel and srfApi.resendApprovalEmail.
 */
export function ResendSrfApprovalEmailButton({ srf }: { srf: SRFRequest }) {
  const { user } = useAuth();
  const [sending, setSending] = useState(false);

  const stage = String(srf.currentStage || "").trim().toLowerCase();
  const rejected = String(srf.status || "").trim().toLowerCase() === "rejected";
  const visible =
    ALLOWED_ROLES.includes(getScmRole(user) || "") &&
    !rejected &&
    !NOT_APPROVED_STAGES.includes(stage);

  if (!visible) return null;

  // `requester` is typed as a string, but SRFs taken straight from the API
  // (e.g. the Procurement page) carry it as an object { id, name, email }.
  const requesterName = getSrfRequesterDisplayName(srf);

  const send = async () => {
    setSending(true);
    try {
      const res = await srfApi.resendApprovalEmail(getDisplayId(srf) || srf.id);
      if (res.success) {
        toast.success(
          res.data?.recipient
            ? `Approval email sent to ${res.data.recipient}.`
            : "Approval email sent.",
        );
      } else {
        toast.error(res.error || "Could not send the approval email.");
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={sending}>
          {sending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Mail className="mr-2 h-4 w-4" />
          )}
          Resend approval email
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Resend approval email?</AlertDialogTitle>
          <AlertDialogDescription>
            {requesterName !== "—" ? requesterName : "The requester"} will get
            the &quot;SRF Approved&quot; email for {getDisplayId(srf)} again. Use this only if
            they never received it.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={send}>Send email</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
