import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PendingButton } from "@/components/ui/PendingButton";
import { useToast } from "@/hooks/use-toast";
import { rfqRequestApi } from "@/services/rfqRequestApi";
import type { RfqVendorRef } from "@/types/rfq-request";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the created (or matched existing) vendor. */
  onResolved: (vendor: RfqVendorRef) => void;
}

/**
 * External (unregistered) vendor: name + email required, phone optional.
 * Never onboarded — no portal account and no onboarding email. Duplicate
 * emails / names resolve to the existing vendor.
 */
export function ExternalVendorDialog({ open, onOpenChange, onResolved }: Props) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (open) {
      setName("");
      setEmail("");
      setPhone("");
      setErrors({});
    }
  }, [open]);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = "Vendor name is required";
    if (!EMAIL_RE.test(email.trim())) e.email = "A valid email is required";
    setErrors(e);
    if (Object.keys(e).length) return;

    setPending(true);
    try {
      const res = await rfqRequestApi.addExternalVendor({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
      });
      if (!res.success || !res.data) {
        toast({ title: "Could not add vendor", description: res.error, variant: "destructive" });
        return;
      }
      const { vendor, status } = res.data;
      if (status === "matched") {
        toast({
          title: `Existing vendor "${vendor.name}" will be used`,
          description: "A vendor with these details is already on file.",
        });
      } else {
        toast({ title: `${vendor.name} added as an unregistered vendor` });
      }
      onOpenChange(false);
      onResolved(vendor);
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add external vendor</DialogTitle>
          <DialogDescription>
            For suppliers not on the vendor portal. They are marked <strong>Unregistered</strong>, are not onboarded, and their
            quote is recorded offline by procurement.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Vendor name *</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} className={errors.name ? "border-destructive" : undefined} />
            {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
          </div>
          <div className="space-y-1">
            <Label>Email *</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={errors.email ? "border-destructive" : undefined}
            />
            {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
          </div>
          <div className="space-y-1">
            <Label>Phone</Label>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <PendingButton isPending={pending} onClick={submit}>
            Add vendor
          </PendingButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
