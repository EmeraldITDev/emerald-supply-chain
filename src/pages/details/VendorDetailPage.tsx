import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { vendorApi } from "@/services/api";
import { EntityDetailShell, DetailFields } from "./EntityDetailShell";
import { VendorBankDetailsSection } from "@/components/vendors/VendorBankDetailsSection";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle } from "lucide-react";

export default function VendorDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const [vendor, setVendor] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    vendorApi
      .getById(id)
      .then((res) => {
        if (cancelled) return;
        if (res.success && res.data) setVendor(res.data);
        else setError(res.error || "Failed to load vendor");
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const v = vendor as any;
  return (
    <EntityDetailShell
      title={v?.company_name || v?.companyName || v?.name || "Vendor"}
      subtitle={v?.vendor_code || v?.vendorCode || id}
      status={v?.status}
      backTo="/vendors"
      backLabel="Back to Vendors"
      loading={loading}
      error={error}
      notFound={!loading && !error && !vendor}
      notFoundLabel="Vendor not found"
    >
      {vendor && (
        <>
          {searchParams.get("attention") === "1" && (
            <Alert className="mb-6 border-amber-500/40 bg-amber-500/5">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Outstanding vendor action</AlertTitle>
              <AlertDescription>
                Review this vendor record and complete the outstanding approval or profile requirements.
              </AlertDescription>
            </Alert>
          )}
          <DetailFields
            fields={[
              { label: "Company", value: v.company_name || v.companyName },
              { label: "Contact", value: v.contact_person || v.contactPerson },
              { label: "Email", value: v.email },
              { label: "Phone", value: v.phone || v.phone_number },
              { label: "Category", value: Array.isArray(v.categories) ? v.categories.join(", ") : v.category },
              { label: "Country", value: v.country },
            ]}
          />
          <VendorBankDetailsSection vendor={v} />
        </>
      )}
    </EntityDetailShell>
  );
}
