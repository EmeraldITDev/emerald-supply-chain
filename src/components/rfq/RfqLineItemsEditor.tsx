import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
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
}

export function RfqLineItemsEditor({ lines, onChange, categories, currencies, defaultCurrency, errors = {}, disabled }: Props) {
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
    const copy = { ...lines[i], key: newLineKey(), id: undefined };
    onChange([...lines.slice(0, i + 1), copy, ...lines.slice(i + 1)]);
  };
  const add = () => {
    const last = lines[lines.length - 1];
    onChange([...lines, emptyLine(last?.currency || defaultCurrency, last?.lineType ?? "material")]);
  };

  const err = (i: number, f: string) => errors[`${i}.${f}`];

  return (
    <div className="space-y-4">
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
            <div className="md:col-span-5 space-y-1">
              <Label>Item name *</Label>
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
              <Label>Description</Label>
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
                placeholder="Part numbers, standards, brand, dimensions…"
                onChange={(e) => update(i, { specifications: e.target.value })}
              />
            </div>
          </div>
        </div>
      ))}

      <Button type="button" variant="outline" onClick={add} disabled={disabled}>
        <Plus className="mr-2 h-4 w-4" /> Add line
      </Button>
    </div>
  );
}
