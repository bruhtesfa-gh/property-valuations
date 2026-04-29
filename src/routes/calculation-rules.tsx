import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Plus, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatAreaLimit, INFINITE_AREA, isInfiniteArea } from "@/lib/property-price";

export const Route = createFileRoute("/calculation-rules")({
  component: CalculationRulesPage,
});

type BP = {
  id: string;
  price: number;
  currency: string;
  type_of_transfer: string;
  property_types: { type: string; is_diplomatic: boolean; is_commercial: boolean } | null;
};

type Row = {
  id: string;
  base_price_id: string;
  min_area: number;
  max_area: number;
  calculation_rule: Record<string, number>;
  base_prices: BP | null;
};

type FormErrors = Partial<Record<"basePriceId" | "minArea" | "maxArea" | "pairs", string>>;
type RulePairInput = { k: string; v: string; infinite?: boolean };

const calculationRuleSchema = z
  .object({
    basePriceId: z.string().min(1, "Select a base price."),
    minArea: z
      .number({ invalid_type_error: "Min Area is required." })
      .finite()
      .min(0, "Min Area must be greater than or equal to 0."),
    maxArea: z.number({ invalid_type_error: "Max Area is required." }).finite(),
    pairs: z
      .array(
        z.object({
          threshold: z
            .number({ invalid_type_error: "Threshold is required." })
            .finite()
            .positive("Threshold must be greater than 0."),
          discountRate: z
            .number({ invalid_type_error: "Discount rate is required." })
            .finite()
            .min(0, "Discount rates must be between 0 and 1.")
            .max(1, "Discount rates must be between 0 and 1."),
        }),
      )
      .min(1, "Add at least one rule entry."),
  })
  .superRefine((value, ctx) => {
    if (value.maxArea < value.minArea) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maxArea"],
        message: "Max Area must be greater than minArea.",
      });
    }

    value.pairs.forEach((pair, index) => {
      if (!isInfiniteArea(value.maxArea) && pair.threshold > value.maxArea) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pairs"],
          message: "Thresholds in calculationRule must not exceed maxArea.",
        });
      }

      if (isInfiniteArea(pair.threshold) && index !== value.pairs.length - 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pairs"],
          message: "Above previous can only be used on the last tier.",
        });
      }
    });

    const infinitePairs = value.pairs.filter((pair) => isInfiniteArea(pair.threshold));
    if (infinitePairs.length > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pairs"],
        message: "Only one Above previous tier is allowed.",
      });
    }
  });

function CalculationRulesPage() {
  const [items, setItems] = useState<Row[]>([]);
  const [bps, setBps] = useState<BP[]>([]);
  const [open, setOpen] = useState(false);
  const [basePriceId, setBasePriceId] = useState("");
  const [minArea, setMinArea] = useState("");
  const [maxArea, setMaxArea] = useState("");
  const [maxAreaUnlimited, setMaxAreaUnlimited] = useState(false);
  const [pairs, setPairs] = useState<RulePairInput[]>([{ k: "50", v: "0" }]);
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);

  async function load() {
    const [cr, bp] = await Promise.all([
      supabase
        .from("calculation_rules")
        .select(
          "*, base_prices(id, price, currency, type_of_transfer, property_types(type, is_diplomatic, is_commercial))",
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("base_prices")
        .select(
          "id, price, currency, type_of_transfer, property_types(type, is_diplomatic, is_commercial)",
        ),
    ]);
    if (cr.error) toast.error(cr.error.message);
    else setItems(cr.data as unknown as Row[]);
    if (bp.data) setBps(bp.data as unknown as BP[]);
  }

  useEffect(() => {
    load();
  }, []);

  async function submit() {
    setFormErrors({});
    const parsed = calculationRuleSchema.safeParse({
      basePriceId,
      minArea: Number(minArea),
      maxArea: maxAreaUnlimited ? INFINITE_AREA : Number(maxArea),
      pairs: pairs
        .filter((p) => p.infinite || p.k.trim() || p.v.trim())
        .map((p) => ({
          threshold: p.infinite ? INFINITE_AREA : Number(p.k),
          discountRate: Number(p.v),
        })),
    });

    if (!parsed.success) {
      const errors: FormErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FormErrors | undefined;
        if (key && !errors[key]) errors[key] = issue.message;
      }
      setFormErrors(errors);
      toast.error(parsed.error.issues[0]?.message ?? "Enter valid calculation rule details.");
      return;
    }

    const rule: Record<string, number> = {};
    for (const pair of parsed.data.pairs) {
      rule[String(pair.threshold)] = pair.discountRate;
    }

    setLoading(true);
    const { error } = await supabase.from("calculation_rules").insert({
      base_price_id: parsed.data.basePriceId,
      min_area: parsed.data.minArea,
      max_area: parsed.data.maxArea,
      calculation_rule: rule,
    });
    setLoading(false);
    if (error) return toast.error(error.message);

    toast.success("Calculation rule created");
    setOpen(false);
    setBasePriceId("");
    setMinArea("");
    setMaxArea("");
    setMaxAreaUnlimited(false);
    setFormErrors({});
    setPairs([{ k: "50", v: "0" }]);
    load();
  }

  async function remove(id: string) {
    const { error } = await supabase.from("calculation_rules").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    load();
  }

  function formatCalculationRule(rule: Record<string, number>): string {
    return JSON.stringify(
      Object.fromEntries(
        Object.entries(rule).map(([limit, discountRate]) => [
          isInfiniteArea(Number(limit)) ? "above previous" : limit,
          discountRate,
        ]),
      ),
    );
  }

  return (
    <AppShell>
      <PageHeader
        title="Calculation Rules"
        description="Map area thresholds to marginal discount rates per base price."
      >
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="size-4" /> New Rule
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-serif">New Calculation Rule</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2 max-h-[70vh] overflow-y-auto pr-1">
              <div className="space-y-2">
                <Label>Base Price</Label>
                <Select value={basePriceId} onValueChange={setBasePriceId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select..." />
                  </SelectTrigger>
                  <SelectContent>
                    {bps.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.property_types?.type} - {b.type_of_transfer} - {b.price} {b.currency}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {formErrors.basePriceId && (
                  <p className="text-xs text-destructive">{formErrors.basePriceId}</p>
                )}
                {basePriceId &&
                  (() => {
                    const sel = bps.find((b) => b.id === basePriceId);
                    if (!sel) return null;
                    const pt = sel.property_types;
                    return (
                      <div className="rounded-md border bg-muted/40 p-3 space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Property Type</span>
                          <Badge variant="secondary">{pt?.type ?? "-"}</Badge>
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
                          <span className="tabular-nums font-medium">
                            {sel.price.toLocaleString()} {sel.currency}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Min Area (sqm)</Label>
                  <Input
                    type="number"
                    value={minArea}
                    onChange={(e) => setMinArea(e.target.value)}
                  />
                  {formErrors.minArea && (
                    <p className="text-xs text-destructive">{formErrors.minArea}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label>Max Area (sqm)</Label>
                  <Input
                    type="number"
                    value={maxArea}
                    onChange={(e) => setMaxArea(e.target.value)}
                    disabled={maxAreaUnlimited}
                    placeholder={maxAreaUnlimited ? "Unlimited" : undefined}
                  />
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Checkbox
                      checked={maxAreaUnlimited}
                      onCheckedChange={(checked) => {
                        const np = [...pairs];
                        np[pairs.length - 1] = {
                          ...np[pairs.length - 1],
                          infinite: checked === true,
                          k: checked === true ? "" : np[pairs.length - 1].k,
                        };
                        setPairs(np);
                        setMaxAreaUnlimited(checked === true);
                      }}
                    />
                    Unlimited
                  </label>
                  {formErrors.maxArea && (
                    <p className="text-xs text-destructive">{formErrors.maxArea}</p>
                  )}
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Calculation Rule (upper limit - discount rate)</Label>
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    onClick={() =>
                      setPairs(
                        maxAreaUnlimited
                          ? [
                              ...pairs.slice(0, pairs.length - 1),
                              { k: "", v: "" },
                              pairs[pairs.length - 1],
                            ]
                          : [...pairs, { k: "", v: "" }],
                      )
                    }
                  >
                    <Plus className="size-3" /> Add
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Each entry maps an upper-limit area (sqm) to a discount rate from 0 to 1. Use
                  Above previous for the final open-ended tier.
                </p>
                {formErrors.pairs && <p className="text-xs text-destructive">{formErrors.pairs}</p>}
                <div className="space-y-2">
                  {pairs.map((p, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input
                        placeholder="upper limit (e.g. 60)"
                        value={p.k}
                        disabled={p.infinite || (i === pairs.length - 1 && maxAreaUnlimited)}
                        onChange={(e) => {
                          const np = [...pairs];
                          np[i] = { ...np[i], k: e.target.value };
                          setPairs(np);
                        }}
                      />
                      <span className="text-muted-foreground">-</span>
                      <Input
                        placeholder="discount (e.g. 0.75)"
                        value={p.v}
                        onChange={(e) => {
                          const np = [...pairs];
                          np[i] = { ...np[i], v: e.target.value };
                          setPairs(np);
                        }}
                      />
                      {i === pairs.length - 1 && maxAreaUnlimited && (
                        <label className="flex items-center gap-2 text-xs text-muted-foreground whitespace-nowrap">
                          <Checkbox
                            checked={maxAreaUnlimited}
                            onCheckedChange={(checked) => {
                              const np = [...pairs];
                              np[i] = {
                                ...np[i],
                                infinite: checked === true,
                                k: checked === true ? "" : np[i].k,
                              };
                              setPairs(np);
                              if (checked === true) setMaxAreaUnlimited(true);
                            }}
                          />
                          Above previous
                        </label>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        type="button"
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
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button onClick={submit} disabled={loading}>
                Create
              </Button>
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
                    {r.base_prices?.property_types?.type} - {r.base_prices?.type_of_transfer}
                    <div className="text-xs text-muted-foreground">
                      {r.base_prices?.price} {r.base_prices?.currency}
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-sm">
                    {r.min_area} - {formatAreaLimit(r.max_area)} sqm
                  </TableCell>
                  <TableCell>
                    <code className="font-mono text-xs bg-muted px-2 py-1 rounded">
                      {formatCalculationRule(r.calculation_rule)}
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
