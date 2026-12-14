import { useMemo, useState } from "react";
import { CalendarClock, FileText, Mail, RotateCw, UserPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PendingButton } from "@/components/ui/PendingButton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { rfqRequestApi } from "@/services/rfqRequestApi";
import type { RfqDetail, RfqDispatch, RfqVendorRef } from "@/types/rfq-request";
import { UnregisteredBadge } from "./RfqBadges";
import { ExternalVendorDialog } from "./ExternalVendorDialog";
import { VendorLinePickerDialog } from "./VendorLinePickerDialog";
import { formatRfqDateTime, isoToLocalInput, localInputToIso } from "./rfqFormat";
import type { useRfqAction } from "./useRfq";

interface Props {
  rfq: RfqDetail;
  action: ReturnType<typeof useRfqAction>;
  /** Unsaved vendor changes on the Lines & vendors tab (approved RFQs). */
  hasUnsavedVendors?: boolean;
}

type VendorRow = RfqVendorRef & { lineIds: number[]; dispatch?: RfqDispatch };

function EmailStatus({ d }: { d?: RfqDispatch }) {
  if (!d) return <span className="text-xs text-muted-foreground">Not sent</span>;
  if (d.emailStatus === "sent")
    return (
      <span className="text-xs">
        <Badge variant="outline" className="border-emerald-400 text-emerald-700 dark:text-emerald-300">
          Sent{d.sendCount > 1 ? ` ×${d.sendCount}` : ""}
        </Badge>
        <span className="block text-muted-foreground">{formatRfqDateTime(d.lastSentAt ?? d.sentAt)}</span>
      </span>
    );
  if (d.emailStatus === "failed")
    return (
      <span className="text-xs">
        <Badge variant="destructive">Failed</Badge>
        {d.emailError && <span className="block max-w-[220px] truncate text-destructive" title={d.emailError}>{d.emailError}</span>}
      </span>
    );
  return <Badge variant="outline">Sending…</Badge>;
}

function Response({ d }: { d?: RfqDispatch }) {
  if (!d) return <span className="text-xs text-muted-foreground">—</span>;
  if (d.quoted) return <Badge className="bg-emerald-600 hover:bg-emerald-600">Quoted</Badge>;
  if (d.declinedAt)
    return (
      <span className="text-xs">
        <Badge variant="secondary">Declined</Badge>
        {d.declineReason && <span className="block max-w-[220px] truncate text-muted-foreground" title={d.declineReason}>{d.declineReason}</span>}
      </span>
    );
  if (d.viewedAt) return <span className="text-xs text-muted-foreground">Viewed {formatRfqDateTime(d.viewedAt)}</span>;
  return <span className="text-xs text-muted-foreground">Awaiting</span>;
}

/** "Email vendor(s)" + per-vendor email status, resend, add vendor after issue, deadline extension. */
export function VendorDispatchTable({ rfq, action, hasUnsavedVendors = false }: Props) {
  const { toast } = useToast();
  const [deadlineDialog, setDeadlineDialog] = useState<null | "issue" | "extend">(null);
  const [newDeadline, setNewDeadline] = useState("");
  const [extendReason, setExtendReason] = useState("");
  const [picker, setPicker] = useState<{ open: boolean; vendor?: RfqVendorRef | null }>({ open: false });
  const [externalOpen, setExternalOpen] = useState(false);
  const [pdfLoading, setPdfLoading] = useState<string | null>(null);

  const rows: VendorRow[] = useMemo(() => {
    const byVendor = new Map<string, VendorRow>();
    rfq.lines.forEach((l) =>
      (l.vendors ?? []).forEach((v) => {
        const row = byVendor.get(v.vendorId) ?? { ...v, lineIds: [] };
        row.lineIds.push(l.id);
        byVendor.set(v.vendorId, row);
      }),
    );
    rfq.dispatches.forEach((d) => {
      const row = byVendor.get(d.vendorId) ?? { ...d, lineIds: d.lineIds };
      byVendor.set(d.vendorId, { ...row, dispatch: d });
    });
    return Array.from(byVendor.values());
  }, [rfq.lines, rfq.dispatches]);

  const isIssued = ["issued", "award_pending_approval", "awarded", "po_created"].includes(rfq.state);
  const canIssue = rfq.permissions.canIssue;
  const canManage = rfq.permissions.canManageDispatch;
  const vendorCount = rows.length;
  const emailLabel = vendorCount === 1 ? "Email vendor" : `Email vendors (${vendorCount})`;
  const linesWithoutVendor = rfq.lines.filter((l) => !(l.vendors?.length));
  const emailBlockedReason =
    linesWithoutVendor.length > 0
      ? `Assign a vendor to every line first (${linesWithoutVendor.length} without a vendor).`
      : hasUnsavedVendors
        ? "Save your vendor changes on the Lines & vendors tab first."
        : null;

  const issue = (deadlineIso?: string) =>
    action.run(
      "issue",
      () => rfqRequestApi.issue(rfq.id, deadlineIso),
      (d) => {
        const n = d.dispatches.length;
        return `Sending the RFQ to ${n} vendor${n === 1 ? "" : "s"} — the Email column updates as each one goes out`;
      },
    );

  const onEmailClick = () => {
    if (rfq.deadlinePassed) {
      setNewDeadline("");
      setDeadlineDialog("issue");
      return;
    }
    void issue();
  };

  const openPdf = async (vendorId: string) => {
    setPdfLoading(vendorId);
    const res = await rfqRequestApi.openVendorPdf(rfq.id, vendorId);
    setPdfLoading(null);
    if (!res.success) toast({ title: "Could not open PDF", description: res.error, variant: "destructive" });
  };

  const lineLabel = (ids: number[]) =>
    ids
      .map((id) => rfq.lines.find((l) => l.id === id))
      .filter(Boolean)
      .map((l) => `#${l!.lineNo ?? ""} ${l!.itemName}`)
      .join(", ");

  const deadlineValid = newDeadline && new Date(newDeadline).getTime() > Date.now();

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-base">Vendors &amp; emails</CardTitle>
          <CardDescription>
            One email per vendor with a PDF listing only that vendor&apos;s lines. Deadline:{" "}
            <span className={rfq.deadlinePassed ? "text-destructive font-medium" : "font-medium"}>
              {formatRfqDateTime(rfq.quotationDeadline)}
            </span>
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          {canIssue && (
            <div className="flex flex-col items-end gap-1">
              <PendingButton
                isPending={action.pending === "issue"}
                disabled={vendorCount === 0 || emailBlockedReason !== null}
                onClick={onEmailClick}
              >
                <Mail className="mr-2 h-4 w-4" /> {emailLabel}
              </PendingButton>
              {emailBlockedReason && <p className="text-xs text-destructive">{emailBlockedReason}</p>}
            </div>
          )}
          {canManage && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={rfq.deadlinePassed}
                title={rfq.deadlinePassed ? "Extend the deadline before adding vendors" : undefined}
                onClick={() => setPicker({ open: true })}
              >
                <UserPlus className="mr-1 h-4 w-4" /> Add vendor
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setNewDeadline(isoToLocalInput(rfq.quotationDeadline));
                  setExtendReason("");
                  setDeadlineDialog("extend");
                }}
              >
                <CalendarClock className="mr-1 h-4 w-4" /> Extend deadline
              </Button>
            </>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No vendors assigned yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vendor</TableHead>
                  <TableHead>Lines</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Response</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.vendorId}>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1 font-medium">
                        {r.name} {r.isUnregistered && <UnregisteredBadge />}
                      </div>
                      {r.email && <div className="text-xs text-muted-foreground">{r.email}</div>}
                    </TableCell>
                    <TableCell className="max-w-[260px] text-xs text-muted-foreground">
                      <span title={lineLabel(r.lineIds)}>
                        {r.lineIds.length} line{r.lineIds.length === 1 ? "" : "s"}
                      </span>
                    </TableCell>
                    <TableCell>{isIssued ? <EmailStatus d={r.dispatch} /> : <span className="text-xs text-muted-foreground">Not sent</span>}</TableCell>
                    <TableCell>
                      <Response d={r.dispatch} />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {rfq.permissions.isReviewer && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={pdfLoading === r.vendorId}
                          onClick={() => openPdf(r.vendorId)}
                          title="Preview the PDF this vendor receives"
                        >
                          <FileText className="h-4 w-4" />
                        </Button>
                      )}
                      {canManage && r.dispatch && !r.dispatch.declinedAt && (
                        <PendingButton
                          variant="ghost"
                          size="sm"
                          isPending={action.pending === `resend-${r.vendorId}`}
                          onClick={() =>
                            action.run(`resend-${r.vendorId}`, () => rfqRequestApi.resend(rfq.id, r.vendorId), `Resending email to ${r.name}…`)
                          }
                        >
                          <RotateCw className="mr-1 h-3 w-3" /> Resend
                        </PendingButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Dialog open={deadlineDialog !== null} onOpenChange={(o) => !o && setDeadlineDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{deadlineDialog === "issue" ? "Set a new deadline" : "Extend quotation deadline"}</DialogTitle>
            <DialogDescription>
              {deadlineDialog === "issue"
                ? "The quotation deadline has passed. Set a new one before emailing the vendors."
                : "Vendors who have not declined are emailed the new deadline."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>New deadline *</Label>
              <Input
                type="datetime-local"
                value={newDeadline}
                min={isoToLocalInput(new Date().toISOString())}
                onChange={(e) => setNewDeadline(e.target.value)}
              />
            </div>
            {deadlineDialog === "extend" && (
              <div className="space-y-1">
                <Label>Reason *</Label>
                <Textarea rows={3} value={extendReason} onChange={(e) => setExtendReason(e.target.value)} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeadlineDialog(null)}>
              Cancel
            </Button>
            {deadlineDialog === "issue" ? (
              <PendingButton
                isPending={action.pending === "issue"}
                disabled={!deadlineValid}
                onClick={async () => {
                  const ok = await issue(localInputToIso(newDeadline));
                  if (ok) setDeadlineDialog(null);
                }}
              >
                <Mail className="mr-2 h-4 w-4" /> {emailLabel}
              </PendingButton>
            ) : (
              <PendingButton
                isPending={action.pending === "extend"}
                disabled={!deadlineValid || extendReason.trim().length < 3}
                onClick={async () => {
                  const ok = await action.run(
                    "extend",
                    () => rfqRequestApi.extendDeadline(rfq.id, localInputToIso(newDeadline), extendReason.trim()),
                    "Deadline extended — notifying vendors",
                  );
                  if (ok) setDeadlineDialog(null);
                }}
              >
                Extend deadline
              </PendingButton>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <VendorLinePickerDialog
        open={picker.open}
        onOpenChange={(open) => setPicker((p) => ({ ...p, open }))}
        lines={rfq.lines}
        vendor={picker.vendor}
        title="Add vendor after issue"
        description="Only this vendor is emailed, with a PDF of the lines you tick."
        confirmLabel="Add & email vendor"
        pending={action.pending === "add-vendor"}
        onAddExternal={() => {
          setPicker({ open: false });
          setExternalOpen(true);
        }}
        onConfirm={async (vendor, lineIds) => {
          const ok = await action.run(
            "add-vendor",
            () => rfqRequestApi.addVendors(rfq.id, [vendor.vendorId], lineIds),
            `${vendor.name} added — sending their email…`,
          );
          if (ok) setPicker({ open: false });
        }}
      />
      <ExternalVendorDialog open={externalOpen} onOpenChange={setExternalOpen} onResolved={(vendor) => setPicker({ open: true, vendor })} />
    </Card>
  );
}
