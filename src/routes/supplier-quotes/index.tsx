import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, CheckCircle2, FileSpreadsheet, Send, Truck, XCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/tea/app-shell";
import { useRole } from "@/components/tea/role-context";
import { listSupplierQuotes } from "@/services/supplier-quotes";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/supplier-quotes/")({
  head: () => ({
    meta: [
      { title: "Supplier Quotes | TEA – GREEN DigitALL" },
      { name: "description", content: "Tenders moved to S08 Supplier Quotes." },
    ],
  }),
  component: SupplierQuotesListPage,
});

function SupplierQuotesListPage() {
  const { username } = useRole();
  const { data, isLoading, error } = useQuery({
    queryKey: ["supplier-quotes"],
    queryFn: listSupplierQuotes,
    enabled: username === "kowsalya",
  });

  if (username !== "kowsalya") {
    return (
      <div>
        <PageHeader title="Supplier Quotes" />
        <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
          This module is available to Kowsalya.
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <PageHeader title="Supplier Quotes" />
        <div className="rounded-lg border border-status-red/30 bg-card p-8 text-center text-sm">
          Could not load Supplier Quotes: {(error as Error).message}
        </div>
      </div>
    );
  }

  const items = data ?? [];

  return (
    <div>
      <PageHeader title="Supplier Quotes" description="Tenders moved to S08 for supplier matching and the cost sheet." />
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border bg-card p-10 text-center">
          <Truck className="size-10 text-muted-foreground" />
          <p className="font-semibold">No tenders in Supplier Quotes</p>
          <p className="text-sm text-muted-foreground">
            Open a tender in{" "}
            <Link to="/ai-tenders" className="text-primary hover:underline">
              AI Processing
            </Link>{" "}
            and click "Move to S08 Supplier quotes".
          </p>
        </div>
      ) : (
        <ul className="divide-y rounded-lg border bg-card" aria-label="Supplier quotes tenders">
          {items.map((t) => (
            <li key={t.ai_tender_id}>
              <Link
                to="/supplier-quotes/$aiTenderId"
                params={{ aiTenderId: String(t.ai_tender_id) }}
                className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50"
              >
                <Truck className="size-4 shrink-0 text-primary" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-medium leading-snug">
                    {t.title || `Tender ${t.ai_tender_id}`}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {t.agency && <span>{t.agency}</span>}
                    {t.reference && <span className="font-mono">{t.reference}</span>}
                    {t.deadline && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="size-3" /> {t.deadline}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <FileSpreadsheet className="size-3" /> {t.price_list_count} price list
                      {t.price_list_count === 1 ? "" : "s"}
                    </span>
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
                    t.ceo_status === "approved"
                      ? "bg-status-green/10 text-status-green"
                      : t.ceo_status === "rejected"
                        ? "bg-status-red/10 text-status-red"
                        : t.ceo_status === "pending"
                          ? "bg-status-yellow/10 text-status-yellow"
                          : t.cost_sheet_available
                            ? "bg-primary/10 text-primary"
                            : "bg-muted text-muted-foreground",
                  )}
                >
                  {t.ceo_status === "approved" ? (
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="size-3" /> Approved
                    </span>
                  ) : t.ceo_status === "rejected" ? (
                    <span className="inline-flex items-center gap-1">
                      <XCircle className="size-3" /> Rejected
                    </span>
                  ) : t.ceo_status === "pending" ? (
                    <span className="inline-flex items-center gap-1">
                      <Send className="size-3" /> Sent to CEO
                    </span>
                  ) : t.cost_sheet_available ? (
                    "Cost sheet built"
                  ) : t.matches_status === "done" ? (
                    "Matched"
                  ) : (
                    "In progress"
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
