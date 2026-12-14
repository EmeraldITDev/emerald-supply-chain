import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AlertTriangle, Ban, Paperclip, Pencil, Send } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { BackButton } from "@/components/navigation/BackButton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PendingButton } from "@/components/ui/PendingButton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { rfqRequestApi } from "@/services/rfqRequestApi";
import { useRfqAction, useRfqDetail, useRfqMeta } from "@/components/rfq/useRfq";
import { RfqStateBadge } from "@/components/rfq/RfqBadges";
import { VendorAssignmentPanel } from "@/components/rfq/VendorAssignmentPanel";
import { ReviewActions } from "@/components/rfq/ReviewActions";
import { VendorDispatchTable } from "@/components/rfq/VendorDispatchTable";
import { QuotationMatrix } from "@/components/rfq/QuotationMatrix";
import { AwardPanel } from "@/components/rfq/AwardPanel";
import { RevisionHistory } from "@/components/rfq/RevisionHistory";
import { ReasonDialog } from "@/components/rfq/ReasonDialog";
import { attachmentName, attachmentUrl, formatRfqDateTime } from "@/components/rfq/rfqFormat";
import type { RfqDetail, RfqState } from "@/types/rfq-request";

type WorkspaceTab = "overview" | "vendors" | "quotes" | "award" | "history";

const SENT_STATES: RfqState[] = ["issued", "award_pending_approval", "awarded", "po_created"];

function defaultTab(rfq: RfqDetail): WorkspaceTab {
  const state = rfq.state;
  // Approved without vendors on every line (e.g. a reviewer's own RFQ): assign first.
  if (state === "approved") return rfq.lines.every((l) => l.vendors?.length) ? "vendors" : "overview";
  if (state === "issued") return "quotes";
  if (state === "award_pending_approval" || state === "awarded" || state === "po_created") return "award";
  return "overview";
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-sm whitespace-pre-wrap">{children || "—"}</div>
    </div>
  );
}

export default function RfqRequestWorkspace() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data: rfq, isLoading, error } = useRfqDetail(id);
  const meta = useRfqMeta();
  const action = useRfqAction(id);
  const [vendorsDirty, setVendorsDirty] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const tab = (params.get("tab") as WorkspaceTab | null) ?? (rfq ? defaultTab(rfq) : "overview");
  const setTab = (t: string) => setParams({ tab: t }, { replace: true });

  // When the state moves on (approve → issue → award), follow it unless the user picked a tab.
  const [lastState, setLastState] = useState<RfqState | null>(null);
  useEffect(() => {
    if (!rfq) return;
    if (lastState && lastState !== rfq.state) setParams({ tab: defaultTab(rfq) }, { replace: true });
    setLastState(rfq.state);
  }, [rfq, lastState, setParams]);

  if (isLoading) {
    return (
      <DashboardLayout>
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">Loading…</CardContent>
        </Card>
      </DashboardLayout>
    );
  }

  if (error || !rfq) {
    return (
      <DashboardLayout>
        <div className="space-y-4">
          <BackButton fallbackTo="/rfq-requests" label="Back to RFQs" />
          <Card>
            <CardContent className="py-12 text-center text-sm text-destructive">{(error as Error)?.message || "RFQ not found"}</CardContent>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  const p = rfq.permissions;
  const sent = SENT_STATES.includes(rfq.state);
  const contractLabel = meta.data?.contractTypes.find((c) => c.value === rfq.contractType)?.label ?? rfq.contractType;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <BackButton fallbackTo="/rfq-requests" label="Back to RFQs" />

        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">{rfq.title}</h1>
              <RfqStateBadge state={rfq.state} />
            </div>
            <p className="text-sm text-muted-foreground">
              {rfq.formattedId} · v{rfq.version} · {rfq.department || "—"} · {contractLabel || "—"} · by {rfq.createdBy?.name ?? "—"}
            </p>
            <p className="text-sm">
              Quotation deadline:{" "}
              <span className={rfq.deadlinePassed ? "font-medium text-destructive" : "font-medium"}>
                {formatRfqDateTime(rfq.quotationDeadline)}
                {rfq.deadlinePassed ? " (passed)" : ""}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {p.canEdit && (
              <Button variant="outline" onClick={() => navigate(`/rfq-requests/${encodeURIComponent(rfq.id)}/edit`)}>
                <Pencil className="mr-2 h-4 w-4" /> Edit
              </Button>
            )}
            {p.canSubmit && (
              <PendingButton
                isPending={action.pending === "submit"}
                onClick={() =>
                  action.run("submit", () => rfqRequestApi.submit(rfq.id), (d) =>
                    d.state === "approved" ? "RFQ approved — assign vendors, then email them" : "RFQ submitted for review",
                  )
                }
              >
                <Send className="mr-2 h-4 w-4" />{" "}
                {p.submitApproves ? "Submit & approve" : rfq.state === "rejected" ? "Resubmit" : "Submit for review"}
              </PendingButton>
            )}
            {p.canCancel && (
              <Button variant="ghost" className="text-destructive" onClick={() => setCancelOpen(true)}>
                <Ban className="mr-2 h-4 w-4" /> Cancel RFQ
              </Button>
            )}
          </div>
        </div>

        {rfq.state === "rejected" && rfq.rejectionReason && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Returned for changes</AlertTitle>
            <AlertDescription>{rfq.rejectionReason}</AlertDescription>
          </Alert>
        )}
        {rfq.state === "cancelled" && (
          <Alert>
            <Ban className="h-4 w-4" />
            <AlertTitle>Cancelled {rfq.cancelledAt ? formatRfqDateTime(rfq.cancelledAt) : ""}</AlertTitle>
            {rfq.cancellationReason && <AlertDescription>{rfq.cancellationReason}</AlertDescription>}
          </Alert>
        )}
        {rfq.state === "approved" && p.canIssue && (
          <Alert className="border-sky-300 bg-sky-50/60 dark:bg-sky-950/20">
            <Send className="h-4 w-4" />
            {rfq.lines.every((l) => l.vendors?.length) ? (
              <>
                <AlertTitle>Approved — ready to send</AlertTitle>
                <AlertDescription>
                  Open <button className="underline" onClick={() => setTab("vendors")}>Vendors &amp; emails</button> and click
                  “Email vendor{rfq.lines.flatMap((l) => l.vendors ?? []).length === 1 ? "" : "s"}”.
                </AlertDescription>
              </>
            ) : (
              <>
                <AlertTitle>Approved — assign vendors</AlertTitle>
                <AlertDescription>
                  On <button className="underline" onClick={() => setTab("overview")}>Lines &amp; vendors</button>, assign at
                  least one vendor to every line and save. Then email them from Vendors &amp; emails.
                </AlertDescription>
              </>
            )}
          </Alert>
        )}

        <ReviewActions rfq={rfq} action={action} hasUnsavedVendors={vendorsDirty} />

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="overview">Lines &amp; vendors</TabsTrigger>
            {(rfq.state === "approved" || sent) && <TabsTrigger value="vendors">Vendors &amp; emails</TabsTrigger>}
            {sent && <TabsTrigger value="quotes">Quotations ({rfq.quotations.length})</TabsTrigger>}
            {sent && <TabsTrigger value="award">Award</TabsTrigger>}
            <TabsTrigger value="history">Details &amp; history</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-4">
            <VendorAssignmentPanel rfq={rfq} action={action} onDirtyChange={setVendorsDirty} />
          </TabsContent>

          <TabsContent value="vendors" className="mt-4">
            <VendorDispatchTable rfq={rfq} action={action} hasUnsavedVendors={vendorsDirty} />
          </TabsContent>

          <TabsContent value="quotes" className="mt-4">
            <QuotationMatrix rfq={rfq} action={action} />
          </TabsContent>

          <TabsContent value="award" className="mt-4">
            <AwardPanel rfq={rfq} action={action} />
            {rfq.state === "issued" && !p.canAward && (
              <p className="text-sm text-muted-foreground">Awaiting quotations and award by procurement.</p>
            )}
          </TabsContent>

          <TabsContent value="history" className="mt-4 space-y-4">
            <DetailsCard rfq={rfq} />
            <RevisionHistory revisions={rfq.revisions} />
          </TabsContent>
        </Tabs>
      </div>

      <ReasonDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel RFQ"
        description={sent ? "Vendors are not notified automatically." : undefined}
        confirmLabel="Cancel RFQ"
        destructive
        required={!(p.isCreator && ["draft", "rejected", "pending_review"].includes(rfq.state))}
        pending={action.pending === "cancel"}
        onConfirm={async (reason) => {
          const ok = await action.run("cancel", () => rfqRequestApi.cancel(rfq.id, reason || undefined), "RFQ cancelled");
          if (ok) setCancelOpen(false);
        }}
      />
    </DashboardLayout>
  );
}

function DetailsCard({ rfq }: { rfq: RfqDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Details</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        <Field label="Description">{rfq.description !== rfq.title ? rfq.description : null}</Field>
        <Field label="Requester">
          {[rfq.requester?.name, rfq.requester?.email, rfq.requester?.phone].filter(Boolean).join("\n") || null}
        </Field>
        <Field label="Incoterm · Quote validity">
          {[rfq.incoterm, rfq.quoteValidityDays ? `${rfq.quoteValidityDays} days validity` : null].filter(Boolean).join(" · ") ||
            null}
        </Field>
        {(rfq.customFields ?? []).map((f, i) => (
          <Field key={`${f.label}-${i}`} label={f.label}>
            {f.value || null}
          </Field>
        ))}
        {(rfq.lineCustomColumns ?? []).length > 0 && (
          <Field label="Extra item columns">{rfq.lineCustomColumns.join(", ")}</Field>
        )}
        <Field label="Payment terms">{rfq.paymentTerms}</Field>
        <Field label="Delivery terms">{rfq.deliveryTerms}</Field>
        <Field label="Terms & conditions">{rfq.termsAndConditions}</Field>
        <Field label="Notes">{rfq.notes}</Field>
        <Field label="Timeline">
          {[
            rfq.submittedAt && `Submitted ${formatRfqDateTime(rfq.submittedAt)}`,
            rfq.approvedAt && `Approved ${formatRfqDateTime(rfq.approvedAt)}`,
            rfq.issuedAt && `Sent ${formatRfqDateTime(rfq.issuedAt)}`,
            rfq.awardSubmittedAt && `Award submitted ${formatRfqDateTime(rfq.awardSubmittedAt)}`,
            rfq.awardApprovedAt && `Award approved ${formatRfqDateTime(rfq.awardApprovedAt)}`,
          ]
            .filter(Boolean)
            .join("\n") || null}
        </Field>
        <div className="md:col-span-2">
          <div className="text-xs text-muted-foreground">Attachments</div>
          {rfq.attachments.length === 0 ? (
            <div className="text-sm">—</div>
          ) : (
            <ul className="mt-1 space-y-1">
              {rfq.attachments.map((a, i) => (
                <li key={String(a.id ?? i)}>
                  <a
                    href={attachmentUrl(a)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-primary underline"
                  >
                    <Paperclip className="h-3 w-3" /> {attachmentName(a)}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
