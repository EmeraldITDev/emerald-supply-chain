import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Paperclip, Plus, Trash2 } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { BackButton } from "@/components/navigation/BackButton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PendingButton } from "@/components/ui/PendingButton";
import { Button } from "@/components/ui/button";
import { MultiFileDropzone } from "@/components/attachments/MultiFileDropzone";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { queryKeys } from "@/lib/queryKeys";
import { rfqRequestApi } from "@/services/rfqRequestApi";
import { canCreateRfq } from "@/utils/procurementAccess";
import { getScmRole } from "@/utils/scmRole";
import { useRfqDetail, useRfqMeta } from "@/components/rfq/useRfq";
import { RfqLineItemsEditor } from "@/components/rfq/RfqLineItemsEditor";
import {
  emptyLine,
  newCustomField,
  newLineKey,
  validateLines,
  type CustomFieldDraft,
  type LineErrors,
  type RfqLineDraft,
} from "@/components/rfq/rfqLineDraft";
import { attachmentName, isoToLocalInput, localInputToIso } from "@/components/rfq/rfqFormat";
import type { RfqAttachment, RfqDetail, RfqInput } from "@/types/rfq-request";

interface HeaderState {
  title: string;
  description: string;
  contractType: string;
  deadline: string; // datetime-local
  paymentTerms: string;
  deliveryTerms: string;
  termsAndConditions: string;
  notes: string;
  incoterm: string;
  quoteValidityDays: string;
  requesterPhone: string;
  customFields: CustomFieldDraft[];
  lineCustomColumns: string[];
}

const NO_INCOTERM = "__none";

const emptyHeader: HeaderState = {
  title: "",
  description: "",
  contractType: "",
  deadline: "",
  paymentTerms: "",
  deliveryTerms: "",
  termsAndConditions: "",
  notes: "",
  incoterm: "",
  quoteValidityDays: "",
  requesterPhone: "",
  customFields: [],
  lineCustomColumns: [],
};

function fromDetail(d: RfqDetail): { header: HeaderState; lines: RfqLineDraft[] } {
  return {
    header: {
      title: d.title ?? "",
      description: d.description && d.description !== d.title ? d.description : "",
      contractType: d.contractType ?? "",
      deadline: isoToLocalInput(d.quotationDeadline),
      paymentTerms: d.paymentTerms ?? "",
      deliveryTerms: d.deliveryTerms ?? "",
      termsAndConditions: d.termsAndConditions ?? "",
      notes: d.notes ?? "",
      incoterm: d.incoterm ?? "",
      quoteValidityDays: d.quoteValidityDays != null ? String(d.quoteValidityDays) : "",
      requesterPhone: d.requesterPhone ?? "",
      customFields: (d.customFields ?? []).map((f) => ({ key: newLineKey(), label: f.label, value: f.value ?? "" })),
      lineCustomColumns: d.lineCustomColumns ?? [],
    },
    lines: d.lines.map((l) => ({
      key: newLineKey(),
      id: l.id,
      lineType: l.lineType,
      category: l.category,
      itemName: l.itemName,
      description: l.description ?? "",
      quantity: String(l.quantity),
      unit: l.unit,
      specifications: l.specifications ?? "",
      currency: l.currency,
      partNumber: l.partNumber ?? "",
      customValues: { ...(l.customValues ?? {}) },
    })),
  };
}

export default function RfqRequestForm() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const meta = useRfqMeta();
  const detail = useRfqDetail(id);

  const [header, setHeader] = useState<HeaderState>(emptyHeader);
  const [lines, setLines] = useState<RfqLineDraft[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [existingAttachments, setExistingAttachments] = useState<RfqAttachment[]>([]);
  const [headerErrors, setHeaderErrors] = useState<Record<string, string>>({});
  const [lineErrors, setLineErrors] = useState<LineErrors>({});
  const [saving, setSaving] = useState<"draft" | "submit" | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const defaultCurrency = meta.data?.defaultCurrency ?? "NGN";

  useEffect(() => {
    if (hydrated) return;
    if (isEdit) {
      if (detail.data) {
        const { header: h, lines: ls } = fromDetail(detail.data);
        setHeader(h);
        setLines(ls.length ? ls : [emptyLine(defaultCurrency)]);
        setExistingAttachments(detail.data.attachments ?? []);
        setHydrated(true);
      }
    } else if (meta.data) {
      setLines([emptyLine(defaultCurrency)]);
      // Standard Emerald RFQ terms, editable per RFQ.
      const defaultTerms = meta.data.defaultTermsAndConditions ?? "";
      setHeader((h) => ({ ...h, termsAndConditions: defaultTerms }));
      setHydrated(true);
    }
  }, [isEdit, detail.data, meta.data, defaultCurrency, hydrated]);

  const categories = meta.data?.categories ?? [];
  const currencies = meta.data?.currencies ?? ["NGN", "USD", "GBP", "EUR"];
  const contractTypes = meta.data?.contractTypes ?? [];
  const incoterms = meta.data?.incoterms ?? [];
  const maxCustomFields = meta.data?.limits?.customFields ?? 20;
  // PM / SCD / admin: their own RFQ is approved on submit (no separate review).
  const submitApproves = isEdit ? Boolean(detail.data?.permissions.submitApproves) : Boolean(meta.data?.access.isReviewer);

  const minDeadline = useMemo(() => isoToLocalInput(new Date(Date.now() + 60 * 60_000).toISOString()), []);

  if (user && !canCreateRfq(getScmRole(user), user) && meta.data?.access.canCreate !== true) {
    return <Navigate to="/rfq-requests" replace />;
  }
  if (isEdit && detail.data && !detail.data.permissions.canEdit) {
    return <Navigate to={`/rfq-requests/${encodeURIComponent(id as string)}`} replace />;
  }

  const set = (patch: Partial<HeaderState>) => setHeader((h) => ({ ...h, ...patch }));

  const validate = (): boolean => {
    const he: Record<string, string> = {};
    if (!header.title.trim()) he.title = "Title is required";
    if (!header.contractType) he.contractType = "Contract type is required";
    if (!header.deadline) he.deadline = "Quotation deadline is required";
    else if (new Date(header.deadline).getTime() <= Date.now()) he.deadline = "Deadline must be in the future";
    if (header.quoteValidityDays.trim()) {
      const days = Number(header.quoteValidityDays);
      if (!Number.isInteger(days) || days < 1 || days > 365) he.quoteValidityDays = "Whole number of days, 1–365";
    }
    header.customFields.forEach((f, i) => {
      if (!f.label.trim() && f.value.trim()) he[`customFields.${i}`] = "Give this field a label";
    });
    const le = validateLines(lines);
    setHeaderErrors(he);
    setLineErrors(le);
    if (Object.keys(he).length || Object.keys(le).length) {
      toast({ title: "Please fix the highlighted fields", variant: "destructive" });
      return false;
    }
    return true;
  };

  const payload = (): RfqInput => ({
    title: header.title.trim(),
    description: header.description.trim() || undefined,
    contractType: header.contractType,
    quotationDeadline: localInputToIso(header.deadline),
    paymentTerms: header.paymentTerms.trim() || undefined,
    deliveryTerms: header.deliveryTerms.trim() || undefined,
    termsAndConditions: header.termsAndConditions.trim() || undefined,
    notes: header.notes.trim() || undefined,
    incoterm: header.incoterm || undefined,
    quoteValidityDays: header.quoteValidityDays.trim() ? Number(header.quoteValidityDays) : undefined,
    requesterPhone: header.requesterPhone.trim() || undefined,
    customFields: header.customFields
      .filter((f) => f.label.trim())
      .map((f) => ({ label: f.label.trim(), value: f.value.trim() })),
    lineCustomColumns: header.lineCustomColumns,
    lines: lines.map((l) => ({
      id: l.id,
      lineType: l.lineType,
      category: l.category,
      itemName: l.itemName.trim(),
      description: l.description?.trim() || undefined,
      quantity: Number(l.quantity),
      unit: l.unit.trim(),
      specifications: l.specifications?.trim() || undefined,
      currency: l.currency,
      partNumber: l.partNumber?.trim() || undefined,
      customValues: Object.fromEntries(
        header.lineCustomColumns
          .map((c) => [c, (l.customValues?.[c] ?? "").trim()] as const)
          .filter(([, v]) => v !== ""),
      ),
    })),
  });

  const save = async (mode: "draft" | "submit") => {
    if (!validate()) return;
    setSaving(mode);
    try {
      const saved = isEdit ? await rfqRequestApi.update(id as string, payload()) : await rfqRequestApi.create(payload());
      if (!saved.success || !saved.data) {
        toast({ title: "Could not save RFQ", description: saved.error, variant: "destructive" });
        return;
      }
      let current = saved.data;

      if (files.length) {
        const up = await rfqRequestApi.uploadAttachments(current.id, files);
        if (up.success && up.data) {
          current = up.data;
          setFiles([]);
        } else {
          toast({ title: "RFQ saved, but attachments failed", description: up.error, variant: "destructive" });
        }
      }

      if (mode === "submit") {
        const sub = await rfqRequestApi.submit(current.id);
        if (!sub.success || !sub.data) {
          toast({ title: "Saved as draft, but submission failed", description: sub.error, variant: "destructive" });
          navigate(`/rfq-requests/${encodeURIComponent(current.id)}/edit`, { replace: true });
          return;
        }
        current = sub.data;
      }

      queryClient.setQueryData(queryKeys.rfqRequests.detail(current.id), current);
      void queryClient.invalidateQueries({ queryKey: [...queryKeys.rfqRequests.all, "list"] });
      toast({
        title: mode !== "submit" ? "Draft saved" : current.state === "approved" ? "RFQ approved" : "RFQ submitted for review",
        description:
          mode !== "submit"
            ? undefined
            : current.state === "approved"
              ? "Assign vendors to every line, then click “Email vendor(s)”."
              : "The Procurement Manager / Supply Chain Director will assign vendors and review it.",
      });
      navigate(`/rfq-requests/${encodeURIComponent(current.id)}`);
    } finally {
      setSaving(null);
    }
  };

  const removeExisting = async (att: RfqAttachment) => {
    if (!id || !att.id) return;
    const res = await rfqRequestApi.deleteAttachment(id, String(att.id));
    if (res.success && res.data) {
      setExistingAttachments(res.data.attachments ?? []);
    } else {
      toast({ title: "Could not remove attachment", description: res.error, variant: "destructive" });
    }
  };

  const loading = meta.isLoading || (isEdit && detail.isLoading) || !hydrated;
  const loadError = meta.error || (isEdit ? detail.error : null);

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-5xl">
        <div className="flex items-center gap-4">
          <BackButton fallbackTo="/rfq-requests" label="Back to RFQs" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{isEdit ? "Edit RFQ" : "New RFQ"}</h1>
          <p className="text-sm text-muted-foreground">
            {submitApproves
              ? "Add every item you need quoted. As procurement, your RFQ is approved when you submit it; you then assign vendors and email them."
              : "Add every item you need quoted. The Procurement Manager / Supply Chain Director assigns vendors during review."}
          </p>
        </div>

        {isEdit && detail.data?.state === "rejected" && detail.data.rejectionReason && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Returned for changes</AlertTitle>
            <AlertDescription>{detail.data.rejectionReason}</AlertDescription>
          </Alert>
        )}

        {loadError ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-destructive">{(loadError as Error).message}</CardContent>
          </Card>
        ) : loading ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">Loading…</CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>RFQ details</CardTitle>
                <CardDescription>Department: {user?.department || "—"}</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <div className="md:col-span-2 space-y-1">
                  <Label>Title *</Label>
                  <Input
                    value={header.title}
                    onChange={(e) => set({ title: e.target.value })}
                    placeholder="e.g. Turbine filtration spares — Q1"
                    className={headerErrors.title ? "border-destructive" : undefined}
                  />
                  {headerErrors.title && <p className="text-xs text-destructive">{headerErrors.title}</p>}
                </div>
                <div className="space-y-1">
                  <Label>Contract type *</Label>
                  <Select value={header.contractType || undefined} onValueChange={(v) => set({ contractType: v })}>
                    <SelectTrigger className={headerErrors.contractType ? "border-destructive" : undefined}>
                      <SelectValue placeholder="Select contract type" />
                    </SelectTrigger>
                    <SelectContent>
                      {contractTypes.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {headerErrors.contractType && <p className="text-xs text-destructive">{headerErrors.contractType}</p>}
                </div>
                <div className="space-y-1">
                  <Label>Quotation deadline *</Label>
                  <Input
                    type="datetime-local"
                    min={minDeadline}
                    value={header.deadline}
                    onChange={(e) => set({ deadline: e.target.value })}
                    className={headerErrors.deadline ? "border-destructive" : undefined}
                  />
                  {headerErrors.deadline ? (
                    <p className="text-xs text-destructive">{headerErrors.deadline}</p>
                  ) : (
                    <p className="text-xs text-muted-foreground">Vendors cannot submit through the portal after this time.</p>
                  )}
                </div>
                <div className="md:col-span-2 space-y-1">
                  <Label>Description</Label>
                  <Textarea rows={2} value={header.description} onChange={(e) => set({ description: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Payment terms</Label>
                  <Textarea rows={2} value={header.paymentTerms} onChange={(e) => set({ paymentTerms: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Delivery terms</Label>
                  <Textarea rows={2} value={header.deliveryTerms} onChange={(e) => set({ deliveryTerms: e.target.value })} />
                </div>
                <div className="md:col-span-2 space-y-1">
                  <Label>Terms &amp; conditions</Label>
                  <Textarea
                    rows={10}
                    value={header.termsAndConditions}
                    onChange={(e) => set({ termsAndConditions: e.target.value })}
                  />
                </div>
                <div className="md:col-span-2 space-y-1">
                  <Label>Notes</Label>
                  <Textarea rows={3} value={header.notes} onChange={(e) => set({ notes: e.target.value })} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>RFQ document</CardTitle>
                <CardDescription>Printed in the header of the RFQ PDF each vendor receives.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-1">
                    <Label>Incoterm</Label>
                    <Select
                      value={header.incoterm || NO_INCOTERM}
                      onValueChange={(v) => set({ incoterm: v === NO_INCOTERM ? "" : v })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Not specified" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_INCOTERM}>Not specified</SelectItem>
                        {incoterms.map((t) => (
                          <SelectItem key={t.value} value={t.value}>
                            {t.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Quote validity (days)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={365}
                      step={1}
                      inputMode="numeric"
                      placeholder="e.g. 70"
                      value={header.quoteValidityDays}
                      onChange={(e) => set({ quoteValidityDays: e.target.value })}
                      className={headerErrors.quoteValidityDays ? "border-destructive" : undefined}
                    />
                    {headerErrors.quoteValidityDays && <p className="text-xs text-destructive">{headerErrors.quoteValidityDays}</p>}
                  </div>
                  <div className="space-y-1">
                    <Label>Requester phone</Label>
                    <Input
                      type="tel"
                      placeholder="e.g. +234 809 456 1430"
                      value={header.requesterPhone}
                      onChange={(e) => set({ requesterPhone: e.target.value })}
                    />
                    <p className="text-xs text-muted-foreground">
                      Requester: {(isEdit ? detail.data?.requester?.name : user?.name) || "—"}
                      {(isEdit ? detail.data?.requester?.email : user?.email) ? ` (${isEdit ? detail.data?.requester?.email : user?.email})` : ""}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div>
                    <Label>Custom fields</Label>
                    <p className="text-xs text-muted-foreground">
                      Anything this request needs that isn&apos;t above, e.g. “Drawing No.” or “Delivery location”.
                    </p>
                  </div>
                  {header.customFields.map((f, i) => (
                    <div key={f.key} className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
                      <Input
                        placeholder="Field name"
                        value={f.label}
                        onChange={(e) =>
                          set({ customFields: header.customFields.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })
                        }
                        className={headerErrors[`customFields.${i}`] ? "border-destructive" : undefined}
                      />
                      <Input
                        placeholder="Value"
                        value={f.value}
                        onChange={(e) =>
                          set({ customFields: header.customFields.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Remove field"
                        onClick={() => set({ customFields: header.customFields.filter((_, j) => j !== i) })}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                      {headerErrors[`customFields.${i}`] && (
                        <p className="text-xs text-destructive md:col-span-3">{headerErrors[`customFields.${i}`]}</p>
                      )}
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={header.customFields.length >= maxCustomFields}
                    onClick={() => set({ customFields: [...header.customFields, newCustomField()] })}
                  >
                    <Plus className="mr-1 h-4 w-4" /> Add field
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Line items</CardTitle>
                <CardDescription>
                  Each line is a Material or Service with its own currency. Vendors quote in the line&apos;s currency.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <RfqLineItemsEditor
                  lines={lines}
                  onChange={setLines}
                  categories={categories}
                  currencies={currencies}
                  defaultCurrency={defaultCurrency}
                  errors={lineErrors}
                  columns={header.lineCustomColumns}
                  onColumnsChange={(cols) => set({ lineCustomColumns: cols })}
                  maxColumns={meta.data?.limits?.lineCustomColumns ?? 8}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Attachments</CardTitle>
                <CardDescription>Drawings, datasheets or scope documents (optional).</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {existingAttachments.length > 0 && (
                  <ul className="space-y-1">
                    {existingAttachments.map((a, idx) => (
                      <li key={String(a.id ?? idx)} className="flex items-center justify-between rounded border px-3 py-2 text-sm">
                        <span className="flex items-center gap-2 truncate">
                          <Paperclip className="h-4 w-4 shrink-0" />
                          {attachmentName(a)}
                        </span>
                        <Button variant="ghost" size="icon" onClick={() => removeExisting(a)} aria-label="Remove attachment">
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                <MultiFileDropzone files={files} onFilesChange={setFiles} disabled={saving !== null} />
              </CardContent>
            </Card>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={() => navigate(-1)} disabled={saving !== null}>
                Cancel
              </Button>
              <PendingButton
                variant="outline"
                isPending={saving === "draft"}
                pendingLabel="Saving…"
                disabled={saving !== null}
                onClick={() => save("draft")}
              >
                Save draft
              </PendingButton>
              <PendingButton
                isPending={saving === "submit"}
                pendingLabel="Submitting…"
                disabled={saving !== null}
                onClick={() => save("submit")}
              >
                {submitApproves
                  ? "Submit & approve"
                  : isEdit && detail.data?.state === "rejected"
                    ? "Resubmit for review"
                    : "Submit for review"}
              </PendingButton>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
