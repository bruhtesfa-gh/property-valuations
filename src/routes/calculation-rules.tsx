import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/calculation-rules")({
  component: CalculationRulesPage,
});

type BP = {
  id: string;
  price: number;
  currency: string;
  type_of_transfer: string;
  property_types:
    | { type: string; is_diplomatic: boolean; is_commercial: boolean }
    | null;
};

type Row = {
  id: string;
  base_price_id: string;
  min_area: number;
  max_area: number;
  calculation_rule: Record<string, number>;
  base_prices: BP | null;
};

function CalculationRulesPage() {
  const [items, setItems] = useState<Row[]>([]);
  const [bps, setBps] = useState<BP[]>([]);
  const [open, setOpen] = useState(false);
  const [basePriceId, setBasePriceId] = useState("");
  const [minArea, setMinArea] = useState("");
  const [maxArea, setMaxArea] = useState("");
  const [pairs, setPairs] = useState<{ k: string; v: string }[]>([{ k: "50", v: "0" }]);
  const [loading, setLoading] = useState(false);

  async function load() {
    const [cr, bp] = await Promise.all([
      supabase
        .from("calculation_rules")
        .select("*, base_prices(id, price, currency, type_of_transfer, property_types(type, is_diplomatic, is_commercial))")
        .order("created_at", { ascending: false }),
      supabase
        .from("base_prices")
        .select("id, price, currency, type_of_transfer, property_types(type, is_diplomatic, is_commercial)"),
    ]);
    if (cr.error) toast.error(cr.error.message);
    else setItems(cr.data as unknown as Row[]);
    if (bp.data) setBps(bp.data as unknown as BP[]);
  }

  useEffect(() => { load(); }, []);

  async function submit() {
    if (!basePriceId) return toast.error("Select a base price");
    const min = parseInt(minArea, 10);
    const max = parseInt(maxArea, 10);
    if (!isFinite(min) || !isFinite(max) || min < 0 || max < min)
      return toast.error("Enter a valid area range");
    const rule: Record<string, number> = {};
    for (const p of pairs) {
      if (!p.k.trim()) continue;
      const k = parseInt(p.k, 10);
      const v = parseFloat(p.v);
      if (!isFinite(k) || !isFinite(v)) return toast.error(`Invalid rule entry: ${p.k} → ${p.v}`);
      rule[String(k)] = v;
    }
    if (Object.keys(rule).length === 0) return toast.error("Add at least one rule entry");

    setLoading(true);
    const { error } = await supabase.from("calculation_rules").insert({
      base_price_id: basePriceId,
      min_area: min,
      max_area: max,
      calculation_rule: rule,
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Calculation rule created");
    setOpen(false);
    setBasePriceId(""); setMinArea(""); setMaxArea("");
    setPairs([{ k: "50", v: "0" }]);
    load();
  }

  async function remove(id: string) {
    const { error } = await supabase.from("calculation_rules").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    load();
  }

  return (
    <AppShell>
      <PageHeader title="Calculation Rules" description="Map area thresholds to additive values per base price.">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="size-4" /> New Rule</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle className="font-serif">New Calculation Rule</DialogTitle></DialogHeader>
            <div className="space-y-4 py-2 max-h-[70vh] overflow-y-auto pr-1">
              <div className="space-y-2">
                <Label>Base Price</Label>
                <Select value={basePriceId} onValueChange={setBasePriceId}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {bps.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.property_types?.type} · {b.type_of_transfer} · {b.price} {b.currency}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {basePriceId && (() => {
                  const sel = bps.find((b) => b.id === basePriceId);
                  if (!sel) return null;
                  const pt = sel.property_types;
                  return (
                    <div className="rounded-md border bg-muted/40 p-3 space-y-2 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Property Type</span>
                        <Badge variant="secondary">{pt?.type ?? "—"}</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Diplomatic</span>
                        <Badge variant={pt?.is_diplomatic ? "default" : "outline"}>
                          {pt?.is_diplomatic ? "Yes" : "No"}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Commercial</span>
                        <Badge variant={pt?.is_commercial ? "default" : "outline"}>
                          {pt?.is_commercial ? "Yes" : "No"}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Transfer</span>
                        <span className="font-mono text-xs">{sel.type_of_transfer}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Price</span>
                        <span className="tabular-nums font-medium">{sel.price.toLocaleString()} {sel.currency}</span>
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Min Area (sqm)</Label>
                  <Input type="number" value={minArea} onChange={(e) => setMinArea(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Max Area (sqm)</Label>
                  <Input type="number" value={maxArea} onChange={(e) => setMaxArea(e.target.value)} />
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Calculation Rule (threshold → value)</Label>
                  <Button
                    variant="outline" size="sm" type="button"
                    onClick={() => setPairs([...pairs, { k: "", v: "" }])}
                  >
                    <Plus className="size-3" /> Add
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Each entry maps an area threshold (sqm) to a value added to the base price.
                </p>
                <div className="space-y-2">
                  {pairs.map((p, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input
                        placeholder="threshold (e.g. 50)"
                        value={p.k}
                        onChange={(e) => {
                          const np = [...pairs]; np[i] = { ...np[i], k: e.target.value }; setPairs(np);
                        }}
                      />
                      <span className="text-muted-foreground">→</span>
                      <Input
                        placeholder="value (e.g. 35)"
                        value={p.v}
                        onChange={(e) => {
                          const np = [...pairs]; np[i] = { ...np[i], v: e.target.value }; setPairs(np);
                        }}
                      />
                      <Button
                        variant="ghost" size="icon" type="button"
                        onClick={() => setPairs(pairs.filter((_, j) => j !== i))}
                        disabled={pairs.length === 1}
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={submit} disabled={loading}>Create</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Base Price</TableHead>
                <TableHead>Area Range</TableHead>
                <TableHead>Rule</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-12">
                    No rules yet.
                  </TableCell>
                </TableRow>
              )}
              {items.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="text-sm">
                    {r.base_prices?.property_types?.type} · {r.base_prices?.type_of_transfer}
                    <div className="text-xs text-muted-foreground">
                      {r.base_prices?.price} {r.base_prices?.currency}
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-sm">
                    {r.min_area} – {r.max_area} sqm
                  </TableCell>
                  <TableCell>
                    <code className="font-mono text-xs bg-muted px-2 py-1 rounded">
                      {JSON.stringify(r.calculation_rule)}
                    </code>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => remove(r.id)}>
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </AppShell>
  );
}
