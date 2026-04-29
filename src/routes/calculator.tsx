import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Calculator, CheckCircle2, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { calculatePropertyPrice, formatAreaLimit, isInfiniteArea, type PropertyPriceBreakdownItem } from "@/lib/property-price";

export const Route = createFileRoute("/calculator")({
  component: CalculatorPage,
});

type Transfer = "REGULAR" | "AUCTION" | "THIRD_PARTY" | "LOAN";
type PT = { id: string; type: string; is_diplomatic: boolean; is_commercial: boolean };
type CalculationRule = {
  id: string;
  min_area: number;
  max_area: number;
  calculation_rule: Record<string, number>;
};

type Step = { label: string; detail: string };
type Result = {
  totalPrice: number;
  currency: string;
  basePrice: number;
  steps: Step[];
  breakdown: PropertyPriceBreakdownItem[];
};

const TRANSFERS: Transfer[] = ["REGULAR", "AUCTION", "THIRD_PARTY", "LOAN"];

function CalculatorPage() {
  const [types, setTypes] = useState<PT[]>([]);
  const [propertyTypeId, setPropertyTypeId] = useState("");
  const [transfer, setTransfer] = useState<Transfer>("REGULAR");
  const [area, setArea] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.from("property_types").select("*").then(({ data }) => {
      if (data) setTypes(data as PT[]);
    });
  }, []);

  async function calculate() {
    setError(null);
    setResult(null);
    if (!propertyTypeId) return setError("Select a property type.");
    const a = parseFloat(area);
    if (!Number.isFinite(a) || a <= 0) return setError("Enter a valid area in sqm.");

    setLoading(true);
    try {
      const pt = types.find((t) => t.id === propertyTypeId);
      const steps: Step[] = [
        { label: "Property type selected", detail: `${pt?.type}${pt?.is_diplomatic ? " - Diplomatic" : ""}${pt?.is_commercial ? " - Commercial" : ""}` },
        { label: "Transfer type", detail: transfer.replace("_", " ") },
        { label: "Area", detail: `${a} sqm` },
      ];

      const { data: bp, error: bpErr } = await supabase
        .from("base_prices")
        .select("*")
        .eq("property_type_id", propertyTypeId)
        .eq("type_of_transfer", transfer)
        .maybeSingle();
      if (bpErr) throw bpErr;
      if (!bp) throw new Error("No base price defined for this property type and transfer type.");
      steps.push({
        label: "Base price found",
        detail: `${bp.price.toLocaleString()} ${bp.currency} per sqm`,
      });

      const { data: rules, error: rErr } = await supabase
        .from("calculation_rules")
        .select("*")
        .eq("base_price_id", bp.id)
        .order("min_area", { ascending: false });
      if (rErr) throw rErr;
      if (!rules || rules.length === 0) {
        throw new Error("No calculation rules are defined for this base price.");
      }

      const typedRules = rules as unknown as CalculationRule[];
      const lowestMinArea = Math.min(...typedRules.map((r) => r.min_area));
      if (a < lowestMinArea) {
        throw new Error(`Input area is below the defined minArea of ${lowestMinArea} sqm.`);
      }

      const rule = typedRules.find((r) => (
        a >= r.min_area && (isInfiniteArea(r.max_area) || a <= r.max_area)
      ));

      if (!rule) {
        throw new Error(`No calculation rule covers area ${a} sqm. Add an Unlimited max area rule to support larger properties.`);
      }

      steps.push({
        label: "Matching rule",
        detail: `Range ${rule.min_area}-${formatAreaLimit(rule.max_area)} sqm`,
      });

      const priceResult = calculatePropertyPrice(
        a,
        bp.price,
        rule.calculation_rule,
        { minArea: rule.min_area, maxArea: rule.max_area },
      );

      setResult({
        totalPrice: priceResult.totalPrice,
        currency: bp.currency,
        basePrice: bp.price,
        steps,
        breakdown: priceResult.breakdown,
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Calculation failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Valuation Calculator"
        description="Compute property value from type, area, and transfer type."
      />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="font-serif font-medium">Property Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label>Property Type</Label>
              <Select value={propertyTypeId} onValueChange={setPropertyTypeId}>
                <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                <SelectContent>
                  {types.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.type}
                      {t.is_diplomatic && " - Diplomatic"}
                      {t.is_commercial && " - Commercial"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
                  </div>
                );
              })()}
            </div>
            <div className="space-y-2">
              <Label>Type of Transfer</Label>
              <Select value={transfer} onValueChange={(v) => setTransfer(v as Transfer)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TRANSFERS.map((t) => (
                    <SelectItem key={t} value={t}>{t.replace("_", " ")}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Area (sqm)</Label>
              <Input
                type="number"
                step="0.01"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g. 120"
              />
            </div>
            <Button onClick={calculate} disabled={loading} className="w-full" size="lg">
              <Calculator className="size-4" />
              {loading ? "Calculating..." : "Calculate Value"}
            </Button>
            {error && (
              <div className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-md p-3">
                <AlertCircle className="size-4 mt-0.5 shrink-0" />
                {error}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="lg:col-span-3 space-y-6">
          <Card className={result ? "border-primary/30" : ""}>
            <CardContent className="p-8 text-center">
              <div className="text-sm uppercase tracking-wider text-muted-foreground font-medium">
                Calculated Value
              </div>
              {result ? (
                <>
                  <div className="text-6xl font-serif font-semibold text-primary mt-3 tabular-nums">
                    {result.totalPrice.toLocaleString()}
                  </div>
                  <div className="text-lg text-muted-foreground mt-1 font-medium">
                    {result.currency}
                  </div>
                </>
              ) : (
                <div className="text-5xl font-serif font-semibold text-muted-foreground/40 mt-3">
                  -
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif font-medium text-lg">Calculation Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              {result ? (
                <ol className="space-y-4">
                  {result.steps.map((s, i) => (
                    <li key={i} className="flex gap-3">
                      <div className="size-7 rounded-md bg-primary/10 text-primary grid place-items-center font-serif font-semibold text-sm shrink-0">
                        {i + 1}
                      </div>
                      <div>
                        <div className="font-medium text-sm">{s.label}</div>
                        <div className="text-sm text-muted-foreground">{s.detail}</div>
                      </div>
                    </li>
                  ))}
                  <li className="flex gap-3">
                    <div className="size-7 rounded-md bg-primary/10 text-primary grid place-items-center font-serif font-semibold text-sm shrink-0">
                      {result.steps.length + 1}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm">Tier breakdown</div>
                      <div className="mt-2 overflow-x-auto rounded-md border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Range</TableHead>
                              <TableHead className="text-right">Base price</TableHead>
                              <TableHead className="text-right">Discount</TableHead>
                              <TableHead className="text-right">Area</TableHead>
                              <TableHead className="text-right">Price</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {result.breakdown.map((segment) => (
                              <TableRow key={segment.tier}>
                                <TableCell className="font-mono text-xs">{segment.tier}</TableCell>
                                <TableCell className="text-right tabular-nums">{segment.basePrice.toLocaleString()}</TableCell>
                                <TableCell className="text-right tabular-nums">{segment.discountRate}</TableCell>
                                <TableCell className="text-right tabular-nums">{segment.area.toLocaleString()}</TableCell>
                                <TableCell className="text-right tabular-nums">{segment.price.toLocaleString()} {result.currency}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  </li>
                  <li className="flex gap-3 pt-2 border-t border-border mt-4">
                    <div className="size-7 rounded-md bg-success text-success-foreground grid place-items-center shrink-0">
                      <CheckCircle2 className="size-4" />
                    </div>
                    <div>
                      <div className="font-medium text-sm">Result</div>
                      <div className="text-sm text-muted-foreground tabular-nums">
                        {result.totalPrice.toLocaleString()} {result.currency}
                      </div>
                    </div>
                  </li>
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  Run a calculation to see a step-by-step breakdown.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
