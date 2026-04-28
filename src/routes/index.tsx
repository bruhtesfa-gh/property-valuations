import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calculator, Building2, Tag, Ruler, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const [counts, setCounts] = useState({ types: 0, prices: 0, rules: 0 });

  useEffect(() => {
    (async () => {
      const [t, p, r] = await Promise.all([
        supabase.from("property_types").select("*", { count: "exact", head: true }),
        supabase.from("base_prices").select("*", { count: "exact", head: true }),
        supabase.from("calculation_rules").select("*", { count: "exact", head: true }),
      ]);
      setCounts({ types: t.count ?? 0, prices: p.count ?? 0, rules: r.count ?? 0 });
    })();
  }, []);

  const stats = [
    { label: "Property Types", value: counts.types, icon: Building2, to: "/property-types" as const },
    { label: "Base Prices", value: counts.prices, icon: Tag, to: "/base-prices" as const },
    { label: "Calculation Rules", value: counts.rules, icon: Ruler, to: "/calculation-rules" as const },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Overview"
        description="Manage your valuation engine — property types, base prices, and rule sets."
      >
        <Button asChild>
          <Link to="/calculator">
            <Calculator className="size-4" /> Open Calculator
          </Link>
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-10">
        {stats.map((s) => (
          <Link key={s.label} to={s.to}>
            <Card className="hover:shadow-grid-md transition-shadow cursor-pointer h-full">
              <CardContent className="p-6 flex items-start justify-between">
                <div>
                  <div className="text-sm text-muted-foreground font-medium">{s.label}</div>
                  <div className="text-4xl font-serif font-semibold mt-2 tabular-nums">
                    {s.value}
                  </div>
                  <div className="text-xs text-primary mt-3 inline-flex items-center gap-1 font-medium">
                    Manage <ArrowRight className="size-3" />
                  </div>
                </div>
                <div className="size-11 rounded-md bg-secondary text-primary grid place-items-center">
                  <s.icon className="size-5" />
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif font-medium">How valuation works</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-foreground/80">
          <Step n={1} title="Property Type">
            Define whether it's residential or organizational, and flag diplomatic / commercial use.
          </Step>
          <Step n={2} title="Base Price">
            Set the price per transfer type (regular, auction, 3rd-party, loan) for each property type.
          </Step>
          <Step n={3} title="Calculation Rules">
            Provide an area range and a JSON rule (e.g. <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">{`{"50":0,"100":35,"160":65}`}</code>) — the calculator looks up the appropriate threshold and adds it to the base price.
          </Step>
        </CardContent>
      </Card>
    </AppShell>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      <div className="size-7 rounded-md border border-border bg-secondary text-primary grid place-items-center font-serif font-semibold text-sm shrink-0">
        {n}
      </div>
      <div>
        <div className="font-medium text-foreground">{title}</div>
        <div className="text-muted-foreground mt-0.5">{children}</div>
      </div>
    </div>
  );
}
