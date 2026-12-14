import { useState } from "react";
import { ArrowDown, ArrowUp, Columns3, Copy, Plus, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import type { RfqLineType } from "@/types/rfq-request";
import { emptyLine, newLineKey, type LineErrors, type RfqLineDraft } from "./rfqLineDraft";

interface Props {
  lines: RfqLineDraft[];
  onChange: (lines: RfqLineDraft[]) => void;
  categories: string[];
  currencies: string[];
  defaultCurrency: string;
  errors?: LineErrors;
  disabled?: boolean;
  /** Extra columns the creator added to the item table (e.g. "Model", "Drawing No."). */
  columns: string[];
  onColumnsChange: (columns: string[]) => void;
  maxColumns?: number;
}

export function RfqLineItemsEditor({
  lines,
  onChange,
  categories,
  currencies,
  defaultCurrency,
  errors = {},
  disabled,
  columns,
  onColumnsChange,
  maxColumns = 8,
}: Props) {
  const [newColumn, setNewColumn] = useState("");
  const [columnError, setColumnError] = useState<string | null>(null);

  const addColumn = () => {
    const name = newColumn.trim();
    if (!name) return;
    if (columns.some((c) => c.toLowerCase() === name.toLowerCase())) {
      setColumnError("That column already exists");
      return;
    }
    if (columns.length >= maxColumns) {
      setColumnError(`Up to ${maxColumns} extra columns`);
      return;
    }
    onColumnsChange([...columns, name]);
    setNewColumn("");
    setColumnError(null);
  };
  const removeColumn = (name: string) => {
    onColumnsChange(columns.filter((c) => c !== name));
    onChange(
      lines.map((l) => {
        if (!l.customValues || !(name in l.customValues)) return l;
        const rest = { ...l.customValues };
        delete rest[name];
        return { ...l, customValues: rest };
      }),
    );
  };

  const update = (i: number, patch: Partial<RfqLineDraft>) =>
    onChange(lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const remove = (i: number) => onChange(lines.filter((_, idx) => idx !== i));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= lines.length) return;
    const next = [...lines];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const duplicate = (i: number) => {
    const copy = { ...lines[i], key: newLineKey(), id: undefined, customValues: { ...(lines[i].customValues ?? {}) } };
    onChange([...lines.slice(0, i + 1), copy, ...lines.slice(i + 1)]);
  };
  const add = () => {
    const last = lines[lines.length - 1];
    onChange([...lines, emptyLine(last?.currency || defaultCurrency, last?.lineType ?? "material")]);
  };

  const err = (i: number, f: string) => errors[`${i}.${f}`];

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-dashed p-3 space-y-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Columns3 className="h-4 w-4" /> Extra item columns
          <span className="font-normal text-muted-foreground">— optional fields every line needs (shown as columns on the vendor PDF)</span>
        </div>
        {columns.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {columns.map((c) => (
              <Badge key={c} variant="secondary" className="gap-1 pr-1">
                {c}
                <button
                  type="button"
                  className="rounded p-0.5 hover:bg-muted-foreground/20"
                  onClick={() => removeColumn(c)}
                  disabled={disabled}
                  aria-label={`Remove column ${c}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}
        <div className="flex max-w-md gap-2">
          <Input
            value={newColumn}
            disabled={disabled || columns.length >= maxColumns}
            placeholder="Column name, e.g. Model or Drawing No."
            onChange={(e) => {
              setNewColumn(e.target.value);
              setColumnError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addColumn();
              }
            }}
          />
          <Button type="button" variant="outline" onClick={addColumn} disabled={disabled || !newColumn.trim()}>
            <Plus className="mr-1 h-4 w-4" /> Add column
          </Button>
        </div>
        {columnError && <p className="text-xs text-destructive">{columnError}</p>}
      </div>

      {lines.map((line, i) => (
        <div key={line.key} className="rounded-lg border p-4 space-y-3 bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-muted-foreground">Line {i + 1}</span>
              <ToggleGroup
                type="single"
                size="sm"
                variant="outline"
                value={line.lineType}
                disabled={disabled}
                onValueChange={(v) => {
                  if (!v) return;
                  const type = v as RfqLineType;
                  const unit =
                    line.unit === "pcs" && type === "service" ? "job" : line.unit === "job" && type === "material" ? "pcs" : line.unit;
                  update(i, { lineType: type, unit });
                }}
              >
                <ToggleGroupItem value="material" aria-label="Material">
                  Material
                </ToggleGroupItem>
                <ToggleGroupItem value="service" aria-label="Service">
                  Service
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
            <div className="flex items-center gap-1">
              <Button type="button" variant="ghost" size="icon" disabled={disabled || i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={disabled || i === lines.length - 1}
                onClick={() => move(i, 1)}
                aria-label="Move down"
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button type="button" variant="ghost" size="icon" disabled={disabled} onClick={() => duplicate(i)} aria-label="Duplicate line">
                <Copy className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={disabled || lines.length === 1}
                onClick={() => remove(i)}
                aria-label="Remove line"
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-12">
            <div className="md:col-span-2 space-y-1">
              <Label>Item ref / Part no.</Label>
              <Input
                value={line.partNumber ?? ""}
                disabled={disabled}
                placeholder="e.g. 4404091127"
                onChange={(e) => update(i, { partNumber: e.target.value })}
              />
            </div>
            <div className="md:col-span-3 space-y-1">
              <Label>Item name (short text) *</Label>
              <Input
                value={line.itemName}
                disabled={disabled}
                placeholder={line.lineType === "service" ? "e.g. Filter house cleaning" : "e.g. Air intake filter CLASS G4"}
                onChange={(e) => update(i, { itemName: e.target.value })}
                className={cn(err(i, "itemName") && "border-destructive")}
              />
              {err(i, "itemName") && <p className="text-xs text-destructive">{err(i, "itemName")}</p>}
            </div>
            <div className="md:col-span-3 space-y-1">
              <Label>Category *</Label>
              <Select value={line.category || undefined} disabled={disabled} onValueChange={(v) => update(i, { category: v })}>
                <SelectTrigger className={cn(err(i, "category") && "border-destructive")}>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {err(i, "category") && <p className="text-xs text-destructive">{err(i, "category")}</p>}
            </div>
            <div className="md:col-span-1 space-y-1">
              <Label>Qty *</Label>
              <Input
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={line.quantity}
                disabled={disabled}
                onChange={(e) => update(i, { quantity: e.target.value })}
                className={cn(err(i, "quantity") && "border-destructive")}
              />
              {err(i, "quantity") && <p className="text-xs text-destructive">{err(i, "quantity")}</p>}
            </div>
            <div className="md:col-span-1 space-y-1">
              <Label>Unit *</Label>
              <Input
                value={line.unit}
                disabled={disabled}
                onChange={(e) => update(i, { unit: e.target.value })}
                className={cn(err(i, "unit") && "border-destructive")}
              />
            </div>
            <div className="md:col-span-2 space-y-1">
              <Label>Currency *</Label>
              <Select value={line.currency} disabled={disabled} onValueChange={(v) => update(i, { currency: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {currencies.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-6 space-y-1">
              <Label>Description (long text)</Label>
              <Textarea
                rows={2}
                value={line.description ?? ""}
                disabled={disabled}
                onChange={(e) => update(i, { description: e.target.value })}
              />
            </div>
            <div className="md:col-span-6 space-y-1">
              <Label>Specifications</Label>
              <Textarea
                rows={2}
                value={line.specifications ?? ""}
                disabled={disabled}
                placeholder="Standards, brand, dimensions, ratings…"
                onChange={(e) => update(i, { specifications: e.target.value })}
              />
            </div>
            {columns.map((c) => (
              <div key={c} className="md:col-span-3 space-y-1">
                <Label>{c}</Label>
                <Input
                  value={line.customValues?.[c] ?? ""}
                  disabled={disabled}
                  onChange={(e) => update(i, { customValues: { ...(line.customValues ?? {}), [c]: e.target.value } })}
                />
              </div>
            ))}
          </div>
        </div>
      ))}

      <Button type="button" variant="outline" onClick={add} disabled={disabled}>
        <Plus className="mr-2 h-4 w-4" /> Add line
      </Button>
    </div>
  );
}
