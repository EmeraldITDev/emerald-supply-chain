import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { Vendor } from "@/types";
import { ArrowLeft } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vendors: Vendor[];
  onOpenVendor: (vendor: Vendor) => void;
}

const issueFor = (vendor: Vendor): string => {
  const status = String(vendor.status ?? "").toLowerCase();
  if (status.includes("incomplete")) return "Vendor profile or required documents are incomplete.";
  if (status.includes("review")) return "Vendor registration is awaiting review.";
  return "Vendor registration is pending action.";
};

const actionFor = (vendor: Vendor): string =>
  String(vendor.status ?? "").toLowerCase().includes("incomplete")
    ? "Complete and verify the vendor profile and required documents."
    : "Review the vendor record and complete the outstanding approval step.";

export const VendorAttentionSheet = ({
  open,
  onOpenChange,
  vendors,
  onOpenVendor,
}: Props) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
      <SheetHeader className="text-left">
        <Button
          type="button"
          variant="ghost"
          className="w-fit px-0"
          onClick={() => onOpenChange(false)}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Chairman Dashboard
        </Button>
        <SheetTitle>Vendor records awaiting action</SheetTitle>
        <SheetDescription>
          {vendors.length} vendor record{vendors.length === 1 ? "" : "s"} match the dashboard alert.
        </SheetDescription>
      </SheetHeader>

      <div className="mt-4 space-y-3 pb-8">
        {vendors.map((vendor) => (
          <div key={vendor.id} className="space-y-3 rounded-lg border p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{vendor.name || "Unnamed vendor"}</p>
                <p className="text-xs text-muted-foreground">
                  Responsible personnel: {vendor.contactPerson || vendor.email || "Not recorded"}
                </p>
              </div>
              <Badge variant="outline">{vendor.status || "Unknown"}</Badge>
            </div>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Outstanding issue</dt>
                <dd>{issueFor(vendor)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Required action</dt>
                <dd>{actionFor(vendor)}</dd>
              </div>
            </dl>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenVendor(vendor)}>
              View vendor details
            </Button>
          </div>
        ))}
      </div>
    </SheetContent>
  </Sheet>
);
