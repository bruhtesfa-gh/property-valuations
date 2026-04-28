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
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/base-prices")({
  component: BasePricesPage,
});

type Transfer = "REGULAR" | "AUCTION" | "THIRD_PARTY" | "LOAN";
type Currency = "ETB" | "USD";

type Row = {
  id: string;
  property_type_id: string;
  type_of_transfer: Transfer;
  price: number;
  currency: Currency;
  property_types: { type: string } | null;
};

type PT = { id: string; type: string; is_diplomatic: boolean; is_commercial: boolean; created_at?: string };

const TRANSFERS: Transfer[] = ["REGULAR", "AUCTION", "THIRD_PARTY", "LOAN"];

function BasePricesPage() {
  const [items, setItems] = useState<Row[]>([]);
  const [types, setTypes] = useState<PT[]>([]);
  const [open, setOpen] = useState(false);
  const [propertyTypeId, setPropertyTypeId] = useState("");
  const [transfer, setTransfer] = useState<Transfer>("REGULAR");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState<Currency>("ETB");
  const [loading, setLoading] = useState(false);

  async function load() {
    const [bp, pt] = await Promise.all([
      supabase
        .from("base_prices")
        .select("*, property_types(type)")
        .order("created_at", { ascending: false }),
      supabase.from("property_types").select("id, type, is_diplomatic, is_commercial, created_at"),
    ]);
    if (bp.error) toast.error(bp.error.message);
    else setItems(bp.data as unknown as Row[]);
    if (pt.data) setTypes(pt.data as PT[]);
  }

  useEffect(() => { load(); }, []);

  async function submit() {
    if (!propertyTypeId) return toast.error("Select a property type");
    const p = parseFloat(price);
    if (!isFinite(p) || p < 0) return toast.error("Enter a valid price");
    setLoading(true);
    const { error } = await supabase.from("base_prices").insert({
      property_type_id: propertyTypeId,
      type_of_transfer: transfer,
      price: p,
      currency,
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Base price created");
    setOpen(false);
    setPropertyTypeId(""); setTransfer("REGULAR"); setPrice(""); setCurrency("ETB");
    load();
  }

  async function remove(id: string) {
    const { error } = await supabase.from("base_prices").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    load();
  }

  return (
    <AppShell>
      <PageHeader title="Base Prices" description="Set base price by property type and transfer type.">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="size-4" /> New Base Price</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle className="font-serif">New Base Price</DialogTitle></DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Property Type</Label>
                <Select value={propertyTypeId} onValueChange={setPropertyTypeId}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {types.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.type} · {t.id.slice(0, 8)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {types.length === 0 && (
                  <p className="text-xs text-muted-foreground">Create a property type first.</p>
                )}
                {propertyTypeId && (() => {
                  const sel = types.find((t) => t.id === propertyTypeId);
                  if (!sel) return null;
                  return (
                    <div className="rounded-md border bg-muted/40 p-3 space-y-2 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Type</span>
                        <Badge variant="secondary">{sel.type}</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Diplomatic</span>
                        <Badge variant={sel.is_diplomatic ? "default" : "outline"}>
                          {sel.is_diplomatic ? "Yes" : "No"}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Commercial</span>
                        <Badge variant={sel.is_commercial ? "default" : "outline"}>
                          {sel.is_commercial ? "Yes" : "No"}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">ID</span>
                        <code className="font-mono text-xs">{sel.id.slice(0, 8)}</code>
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div className="space-y-2">
                <Label>Type of Transfer</Label>
                <Select value={transfer} onValueChange={(v) => setTransfer(v as Transfer)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TRANSFERS.map((t) => <SelectItem key={t} value={t}>{t.replace("_", " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Price</Label>
                  <Input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00" />
                </div>
                <div className="space-y-2">
                  <Label>Currency</Label>
                  <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ETB">ETB</SelectItem>
                      <SelectItem value="USD">USD</SelectItem>
                    </SelectContent>
                  </Select>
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
                <TableHead>Property Type</TableHead>
                <TableHead>Transfer</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead>Currency</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-12">
                    No base prices yet.
                  </TableCell>
                </TableRow>
              )}
              {items.map((b) => (
                <TableRow key={b.id}>
                  <TableCell>
                    <Badge variant="secondary">{b.property_types?.type ?? "—"}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-sm">{b.type_of_transfer.replace("_", " ")}</TableCell>
                  <TableCell className="text-right tabular-nums font-medium">
                    {b.price.toLocaleString()}
                  </TableCell>
                  <TableCell>{b.currency}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => remove(b.id)}>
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
