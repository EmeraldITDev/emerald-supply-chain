import { useCallback, useEffect, useState } from "react";
import { FileUp, Receipt } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PendingButton } from "@/components/ui/PendingButton";
import { useToast } from "@/hooks/use-toast";
import { vendorInvoiceOnBehalfApi, type OnBehalfInvoiceStatus } from "@/services/rfqRequestApi";
import { UnregisteredBadge } from "@/components/rfq/RfqBadges";

/**
 * Unregistered (RFQ-external) vendors have no portal account, so the PM / SCD
 * uploads their invoice for them. Renders nothing for registered vendors or
 * users without access; the same invoice gate as the vendor portal applies.
 */
export function VendorInvoiceOnBehalfCard({ mrfId }: { mrfId: string }) {
  const { toast } = useToast();
  const [status, setStatus] = useState<OnBehalfInvoiceStatus | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    if (!mrfId) return;
    const res = await vendorInvoiceOnBehalfApi.status(mrfId);
    setStatus(res.success && res.data ? res.data : null);
  }, [mrfId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!status?.eligible || !status.vendor) return null;

  const upload = async () => {
    if (!file) return;
    setUploading(true);
    const res = await vendorInvoiceOnBehalfApi.upload(mrfId, file);
    setUploading(false);
    if (!res.success) {
      toast({ title: "Upload failed", description: res.error, variant: "destructive" });
      return;
    }
    toast({ title: `Invoice uploaded on behalf of ${status.vendor?.name}` });
    setFile(null);
    void load();
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Receipt className="h-4 w-4" /> Vendor invoice — {status.vendor.name} <UnregisteredBadge />
        </CardTitle>
        <CardDescription>This vendor has no portal account. Upload the invoice they sent you.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {status.submitted ? (
          <p className="text-sm">
            Invoice submitted
            {status.document?.fileUrl ? (
              <>
                {" — "}
                <a
                  href={status.document.fileUrl ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary underline"
                >
                  {status.document.fileName || "view"}
                </a>
              </>
            ) : null}
          </p>
        ) : status.canSubmit ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <PendingButton size="sm" isPending={uploading} disabled={!file} onClick={upload}>
              <FileUp className="mr-1 h-4 w-4" /> Upload on behalf of vendor
            </PendingButton>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{status.reason || "Invoice upload is not open yet for this PO."}</p>
        )}
      </CardContent>
    </Card>
  );
}
