import { useRef, useState } from "react";
import { toast } from "sonner";
import { Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  quickbooksApi,
  type QuickBooksWorkbookImport,
  type QuickBooksWorkbookRow,
} from "@/services/api";

type RowView = "errors" | "ready" | "all";

const ROWS_SHOWN = 200;

const ACTION_LABELS: Record<string, string> = {
  MATCH: "Match",
  IMPORT_NEW: "Import new",
  EXCLUDE: "Exclude",
};

const RESULT_LABELS: Record<string, string> = {
  matched: "Linked",
  imported: "Imported",
  excluded: "Excluded",
  already_linked: "Already linked",
  skipped: "Skipped",
  conflict: "Conflict",
  failed: "Failed",
};

function statusBadge(row: QuickBooksWorkbookRow) {
  if (row.result) {
    const ok = row.result === "matched" || row.result === "imported" || row.result === "excluded" || row.result === "already_linked";
    return <Badge variant={ok ? "default" : "destructive"}>{RESULT_LABELS[row.result] ?? row.result}</Badge>;
  }
  if (row.status === "error") return <Badge variant="destructive">Error</Badge>;
  if (row.status === "no_change") return <Badge variant="secondary">No change</Badge>;
  return <Badge variant="outline">Ready</Badge>;
}

/**
 * Export unlinked QuickBooks suppliers next to the SCM supplier list, let
 * finance decide per row in Excel, then upload, preview and apply the file.
 */
export function SupplierMatchingWorkbook({
  filter,
  search,
  onApplied,
}: {
  filter: string;
  search: string;
  onApplied: () => Promise<void> | void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [downloading, setDownloading] = useState<"xlsx" | "csv" | null>(null);
  const [uploading, setUploading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [batch, setBatch] = useState<QuickBooksWorkbookImport | null>(null);
  const [view, setView] = useState<RowView>("errors");
  const busy = downloading !== null || uploading || applying;

  const download = async (format: "xlsx" | "csv") => {
    setDownloading(format);
    const response = await quickbooksApi.downloadSupplierWorkbook({ format, filter, search: search.trim() || undefined });
    setDownloading(null);
    if (!response.success) toast.error(response.error ?? "Could not download the workbook.");
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    const response = await quickbooksApi.uploadSupplierWorkbook(file);
    setUploading(false);
    if (fileInput.current) fileInput.current.value = "";
    if (!response.success || !response.data) {
      toast.error(response.error ?? "Could not read the uploaded file.");
      return;
    }
    setBatch(response.data);
    setView(response.data.summary.errors > 0 ? "errors" : "ready");
    toast.success(`Checked ${response.data.summary.actionable} rows. Nothing has been saved yet.`);
  };

  const apply = async () => {
    if (!batch || batch.progress.remaining === 0) return;
    // Count what is still pending, not the totals: a previous apply may have stopped part-way.
    const pending = batch.rows.filter((row) => row.status === "ready" && !row.result);
    const count = (action: string) => pending.filter((row) => row.action === action).length;
    const [MATCH, IMPORT_NEW, EXCLUDE] = [count("MATCH"), count("IMPORT_NEW"), count("EXCLUDE")];
    if (!window.confirm(
      `Apply ${batch.progress.remaining} ready rows?\n\n`
      + `${MATCH} matches are approved immediately, ${IMPORT_NEW} new pending suppliers are created and ${EXCLUDE} suppliers are excluded.`
      + (batch.summary.errors > 0 ? `\n\n${batch.summary.errors} rows with errors are left out.` : ""),
    )) return;

    setApplying(true);
    let current = batch;
    try {
      while (current.progress.remaining > 0) {
        const response = await quickbooksApi.applySupplierWorkbookImport(current.id);
        if (!response.success || !response.data) {
          toast.error(`${response.error ?? "Applying stopped."} Choose Apply again to continue with the remaining rows.`);
          break;
        }
        const madeProgress = response.data.progress.remaining < current.progress.remaining;
        current = response.data;
        setBatch(current);
        if (!madeProgress) break;
      }
      if (current.progress.remaining === 0) {
        const failed = (current.progress.results.failed ?? 0) + (current.progress.results.conflict ?? 0) + (current.progress.results.skipped ?? 0);
        setView("all");
        if (failed > 0) toast.warning(`Finished. ${failed} rows could not be applied; see the Result column.`);
        else toast.success("All ready rows were applied.");
      }
    } finally {
      setApplying(false);
      await onApplied();
    }
  };

  const rows = (batch?.rows ?? []).filter((row) => {
    if (view === "errors") return row.status === "error" || row.result === "failed" || row.result === "conflict" || row.result === "skipped";
    if (view === "ready") return row.status === "ready";
    return true;
  });
  const progressPercent = batch && batch.progress.total > 0 ? Math.round((batch.progress.applied / batch.progress.total) * 100) : 0;

  return (
    <div className="space-y-3 rounded-lg border border-dashed p-4">
      <div className="flex items-start gap-3">
        <FileSpreadsheet className="mt-0.5 h-5 w-5 text-muted-foreground" />
        <div>
          <h4 className="text-sm font-medium">Match in a spreadsheet</h4>
          <p className="text-sm text-muted-foreground">
            Download every QuickBooks supplier that is not linked yet, next to the full SCM supplier list. Fill in the yellow
            columns (Action, SCM vendor code, Reason) and upload the file. You will see a preview first; nothing is saved until you apply it.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => void download("xlsx")} disabled={busy}>
          {downloading === "xlsx" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
          Download workbook (.xlsx)
        </Button>
        <Button variant="ghost" onClick={() => void download("csv")} disabled={busy}>
          {downloading === "csv" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          CSV
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".xlsx,.csv"
          className="hidden"
          onChange={(event) => void upload(event.target.files?.[0])}
        />
        <Button onClick={() => fileInput.current?.click()} disabled={busy}>
          {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
          Upload filled workbook
        </Button>
        {filter !== "all" || search.trim() ? (
          <span className="text-xs text-muted-foreground">The download uses the current filter and search.</span>
        ) : null}
      </div>

      {batch && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{batch.file_name}</span>
            <Badge variant="outline">{batch.summary.ready} ready</Badge>
            <Badge variant="secondary">{batch.summary.no_change} no change</Badge>
            <Badge variant={batch.summary.errors > 0 ? "destructive" : "outline"}>{batch.summary.errors} errors</Badge>
            <span className="text-xs text-muted-foreground">
              {batch.summary.ready_by_action.MATCH ?? 0} match · {batch.summary.ready_by_action.IMPORT_NEW ?? 0} import · {batch.summary.ready_by_action.EXCLUDE ?? 0} exclude · {batch.summary.skipped} rows without an action skipped
            </span>
          </div>

          {batch.summary.errors > 0 && batch.status === "previewed" && (
            <Alert variant="destructive">
              <AlertTitle>{batch.summary.errors} rows have errors and will be left out</AlertTitle>
              <AlertDescription>
                You can apply the ready rows now and fix the others in the file later; rows that are already applied drop out of the next download.
              </AlertDescription>
            </Alert>
          )}

          {batch.progress.total > 0 && (
            <div className="space-y-1">
              <Progress value={progressPercent} />
              <div className="text-xs text-muted-foreground">
                {batch.progress.applied} of {batch.progress.total} ready rows applied
                {batch.status === "applied" && batch.applied_at ? " · finished" : ""}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void apply()} disabled={busy || batch.progress.remaining === 0}>
              {applying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {batch.progress.remaining === 0 ? "Nothing left to apply" : `Apply ${batch.progress.remaining} ready rows`}
            </Button>
            <div className="ml-auto flex gap-1">
              {(["errors", "ready", "all"] as const).map((option) => (
                <Button key={option} size="sm" variant={view === option ? "secondary" : "ghost"} onClick={() => setView(option)}>
                  {option === "errors" ? "Problems" : option === "ready" ? "Ready" : "All rows"}
                </Button>
              ))}
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Row</TableHead>
                <TableHead>QuickBooks supplier</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>SCM supplier</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow><TableCell colSpan={6}>No rows in this view.</TableCell></TableRow>
              ) : rows.slice(0, ROWS_SHOWN).map((row) => (
                <TableRow key={`${row.row_number}-${row.quickbooks_vendor_id}-${row.currency}`}>
                  <TableCell className="text-xs text-muted-foreground">{row.row_number}</TableCell>
                  <TableCell>
                    <div>{row.quickbooks_name || "—"}</div>
                    <div className="text-xs text-muted-foreground">{row.quickbooks_vendor_id} · {row.currency}</div>
                  </TableCell>
                  <TableCell>{ACTION_LABELS[row.action] ?? row.action}</TableCell>
                  <TableCell>
                    {row.action === "MATCH" ? (
                      <>
                        <div>{row.vendor_name || "—"}</div>
                        <div className="text-xs text-muted-foreground">{row.scm_vendor_code || "—"}</div>
                      </>
                    ) : row.action === "EXCLUDE" ? (
                      <span className="text-xs text-muted-foreground">{row.notes || "—"}</span>
                    ) : "—"}
                  </TableCell>
                  <TableCell>{statusBadge(row)}</TableCell>
                  <TableCell className="max-w-md text-xs">
                    {row.result_message && <div>{row.result_message}</div>}
                    {row.errors.map((message) => <div key={message} className="text-destructive">{message}</div>)}
                    {row.warnings.map((message) => <div key={message} className="text-muted-foreground">{message}</div>)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {rows.length > ROWS_SHOWN && (
            <div className="text-xs text-muted-foreground">Showing the first {ROWS_SHOWN} of {rows.length} rows in this view.</div>
          )}
        </div>
      )}
    </div>
  );
}
