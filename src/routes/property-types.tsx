import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/property-types")({
  component: PropertyTypesPage,
});

type PT = {
  id: string;
  type: "RESIDENTIAL" | "ORGANIZATIONAL";
  is_diplomatic: boolean;
  is_commercial: boolean;
  created_at: string;
};

function PropertyTypesPage() {
  const [items, setItems] = useState<PT[]>([]);
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"RESIDENTIAL" | "ORGANIZATIONAL">("RESIDENTIAL");
  const [isDiplomatic, setIsDiplomatic] = useState(false);
  const [isCommercial, setIsCommercial] = useState(false);
  const [loading, setLoading] = useState(false);

  const commercialBlocked = type === "RESIDENTIAL" && isCommercial;

  async function load() {
    const { data, error } = await supabase
      .from("property_types")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    else setItems(data as PT[]);
  }

  useEffect(() => {
    load();
  }, []);

  async function submit() {
    if (commercialBlocked) {
      toast.error("Residential properties cannot be marked commercial.");
      return;
    }
    setLoading(true);
    const { error } = await supabase
      .from("property_types")
      .insert({ type, is_diplomatic: isDiplomatic, is_commercial: isCommercial });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Property type created");
    setOpen(false);
    setType("RESIDENTIAL");
    setIsDiplomatic(false);
    setIsCommercial(false);
    load();
  }

  async function remove(id: string) {
    const { error } = await supabase.from("property_types").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    load();
  }

  return (
    <AppShell>
      <PageHeader title="Property Types" description="Categorize properties for pricing.">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="size-4" /> New Property Type
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="font-serif">New Property Type</DialogTitle>
            </DialogHeader>
            <div className="space-y-5 py-2">
              <div className="space-y-2">
                <Label>Type</Label>
                <Select value={type} onValueChange={(v) => setType(v as PT["type"])}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="RESIDENTIAL">Residential</SelectItem>
                    <SelectItem value="ORGANIZATIONAL">Organizational</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between rounded-md border border-border p-3">
                <div>
                  <Label className="font-medium">Diplomatic</Label>
                  <p className="text-xs text-muted-foreground mt-0.5">Diplomatic-use property</p>
                </div>
                <Switch checked={isDiplomatic} onCheckedChange={setIsDiplomatic} />
              </div>
              <div className="flex items-center justify-between rounded-md border border-border p-3">
                <div>
                  <Label className="font-medium">Commercial</Label>
                  <p className="text-xs text-muted-foreground mt-0.5">Used for commercial purpose</p>
                </div>
                <Switch
                  checked={isCommercial}
                  onCheckedChange={setIsCommercial}
                  disabled={type === "RESIDENTIAL"}
                />
              </div>
              {commercialBlocked && (
                <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-md p-3">
                  <AlertTriangle className="size-4 mt-0.5 shrink-0" />
                  Residential properties cannot be marked commercial.
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={submit} disabled={loading || commercialBlocked}>Create</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Type</TableHead>
                <TableHead>Diplomatic</TableHead>
                <TableHead>Commercial</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-12">
                    No property types yet. Create one to get started.
                  </TableCell>
                </TableRow>
              )}
              {items.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <Badge variant={p.type === "RESIDENTIAL" ? "secondary" : "default"}>
                      {p.type}
                    </Badge>
                  </TableCell>
                  <TableCell>{p.is_diplomatic ? "Yes" : "—"}</TableCell>
                  <TableCell>{p.is_commercial ? "Yes" : "—"}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {new Date(p.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => remove(p.id)}>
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
