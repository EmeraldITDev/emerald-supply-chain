import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { RfqLine } from "@/types/rfq-request";
import type { QuoteDraft, QuoteLineDraft } from "./quoteDraft";
import { formatRfqMoney, lineTypeLabel } from "./rfqFormat";

interface Props {
  lines: RfqLine[];
  draft: QuoteDraft;
  onChange: (draft: QuoteDraft) => void;
  disabled?: boolean;
}

/** Per line: unit price (line currency), VAT %, lead time, remarks — or "Not quoting". */
export function QuoteLinesEditor({ lines, draft, onChange, disabled }: Props) {
  const set = (id: number, patch: Partial<QuoteLineDraft>) => onChange({ ...draft, [id]: { ...draft[id], ...patch } });

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-[200px]">Item</TableHead>
            <TableHead className="w-24">Quoting</TableHead>
            <TableHead className="min-w-[130px]">Unit price</TableHead>
            <TableHead className="w-24">VAT %</TableHead>
            <TableHead className="w-28">Lead time (days)</TableHead>
            <TableHead className="min-w-[160px]">Remarks</TableHead>
            <TableHead className="text-right min-w-[130px]">Total (incl. VAT)</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((l, idx) => {
            const d = draft[l.id];
            if (!d) return null;
            const price = Number(d.unitPrice);
            const vat = Number(d.vatRate || 0);
            const total = !d.notQuoting && d.unitPrice !== "" && !Number.isNaN(price) ? price * l.quantity * (1 + (Number.isNaN(vat) ? 0 : vat) / 100) : null;
            const off = disabled || d.notQuoting;
            return (
              <TableRow key={l.id} className={d.notQuoting ? "opacity-60" : undefined}>
                <TableCell>
                  <div className="font-medium">
                    {l.lineNo ?? idx + 1}. {l.itemName}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {l.partNumber ? `Part no. ${l.partNumber} · ` : ""}
                    {lineTypeLabel(l.lineType)} · {l.quantity} {l.unit} · <span className="font-medium">{l.currency}</span>
                  </div>
                  {l.description && <div className="text-xs text-muted-foreground">{l.description}</div>}
                  {l.specifications && <div className="text-xs text-muted-foreground">Specs: {l.specifications}</div>}
                  {Object.entries(l.customValues ?? {}).length > 0 && (
                    <div className="text-xs text-muted-foreground">
                      {Object.entries(l.customValues ?? {})
                        .map(([k, v]) => `${k}: ${v}`)
                        .join(" · ")}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  <Switch
                    checked={!d.notQuoting}
                    disabled={disabled}
                    onCheckedChange={(on) => set(l.id, { notQuoting: !on })}
                    aria-label={d.notQuoting ? "Not quoting" : "Quoting"}
                  />
                  <div className="text-[10px] text-muted-foreground">{d.notQuoting ? "Not quoting" : "Quoting"}</div>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-muted-foreground">{l.currency}</span>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={d.unitPrice}
                      disabled={off}
                      onChange={(e) => set(l.id, { unitPrice: e.target.value })}
                    />
                  </div>
                </TableCell>
                <TableCell>
                  <Input type="number" min={0} max={100} step="0.1" placeholder="0" value={d.vatRate} disabled={off} onChange={(e) => set(l.id, { vatRate: e.target.value })} />
                </TableCell>
                <TableCell>
                  <Input type="number" min={0} step={1} value={d.leadTimeDays} disabled={off} onChange={(e) => set(l.id, { leadTimeDays: e.target.value })} />
                </TableCell>
                <TableCell>
                  <Input value={d.remarks} disabled={off} onChange={(e) => set(l.id, { remarks: e.target.value })} />
                </TableCell>
                <TableCell className="text-right font-medium whitespace-nowrap">{total === null ? "—" : formatRfqMoney(total, l.currency)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
