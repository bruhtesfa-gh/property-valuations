import { Link, useRouterState } from "@tanstack/react-router";
import { Calculator, Building2, Tag, Ruler, LayoutDashboard } from "lucide-react";
import { cn } from "@/lib/utils";

const nav = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/calculator", label: "Valuation Calculator", icon: Calculator },
  { to: "/property-types", label: "Property Types", icon: Building2 },
  { to: "/base-prices", label: "Base Prices", icon: Tag },
  { to: "/calculation-rules", label: "Calculation Rules", icon: Ruler },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="min-h-dvh flex">
      <aside className="w-64 shrink-0 border-r border-border bg-card/70 backdrop-blur-sm flex flex-col sticky top-0 h-dvh">
        <div className="p-6 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-md bg-primary text-primary-foreground grid place-items-center font-serif font-bold text-lg shadow-grid-sm">
              PV
            </div>
            <div>
              <div className="font-serif font-semibold leading-tight">Apex Valuations</div>
              <div className="text-xs text-muted-foreground">Pricing System</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {nav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-grid-sm"
                    : "text-foreground/75 hover:bg-secondary hover:text-foreground"
                )}
              >
                <Icon className="size-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-border text-xs text-muted-foreground font-mono">
          v1.0 · Concrete Grid
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-8 max-w-[1400px]">{children}</main>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 mb-8 pb-6 border-b border-border">
      <div>
        <h1 className="text-3xl font-serif font-medium">{title}</h1>
        {description && <p className="text-muted-foreground mt-1.5 text-sm">{description}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}
