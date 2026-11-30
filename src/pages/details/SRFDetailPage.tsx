import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { srfApi } from "@/services/api";
import type { SRFRequest } from "@/contexts/AppContext";
import { SRFDetailPanel } from "@/components/SRFDetailPanel";
import { toSrfRequest } from "@/utils/srfRequest";
import { getDisplayId } from "@/utils/displayId";
import { EntityDetailShell } from "./EntityDetailShell";

type SrfDetail = SRFRequest & { attachments?: unknown };

/**
 * Stand-alone SRF page at /srfs/:id. In-app notifications and SRF emails link
 * here, so it must work for the requester as well as Procurement and approvers.
 */
export default function SRFDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const [srf, setSrf] = useState<SrfDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    srfApi
      .getById(id)
      .then((res) => {
        if (cancelled) return;
        if (res.success && res.data && res.data.id) {
          const raw = res.data as typeof res.data & { attachments?: unknown };
          setSrf({ ...toSrfRequest(raw), attachments: raw.attachments });
        } else if (res.success) {
          setSrf(null);
        } else {
          setError(res.error || "Failed to load SRF");
        }
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <EntityDetailShell
      title={srf?.title || "Service Requisition"}
      subtitle={srf ? getDisplayId(srf) : id}
      status={srf?.status}
      backTo="/dashboard"
      backLabel="Back to Dashboard"
      loading={loading}
      error={error}
      notFound={!loading && !error && !srf}
      notFoundLabel="SRF not found"
    >
      {srf && <SRFDetailPanel detail={srf} />}
    </EntityDetailShell>
  );
}
