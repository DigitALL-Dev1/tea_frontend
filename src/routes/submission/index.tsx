import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ClipboardCheck, TrendingDown, TrendingUp } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/tea/app-shell";
import { useRole } from "@/components/tea/role-context";
import { listSubmissions } from "@/services/submission";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/submission/")({
  head: () => ({
    meta: [
      { title: "Submission | TEA – GREEN DigitALL" },
      { name: "description", content: "Tenders moved to S09 Submission - win/loss and lessons learned." },
    ],
  }),
  component: SubmissionListPage,
});

function SubmissionListPage() {
  const { username } = useRole();
  const { data, isLoading, error } = useQuery({
    queryKey: ["submission"],
    queryFn: listSubmissions,
    enabled: username === "kowsalya",
  });

  if (username !== "kowsalya") {
    return (
      <div>
        <PageHeader title="Submission" />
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
        <PageHeader title="Submission" />
        <div className="rounded-lg border border-status-red/30 bg-card p-8 text-center text-sm">
          Could not load Submission: {(error as Error).message}
        </div>
      </div>
    );
  }

  const items = data ?? [];

  return (
    <div>
      <PageHeader title="Submission" description="Tenders moved to S09 - win/loss and lessons learned." />
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border bg-card p-10 text-center">
          <ClipboardCheck className="size-10 text-muted-foreground" />
          <p className="font-semibold">No tenders in Submission</p>
          <p className="text-sm text-muted-foreground">
            Open a tender in{" "}
            <Link to="/supplier-quotes" className="text-primary hover:underline">
              Supplier Quotes
            </Link>{" "}
            and click "Move to submission" once its cost sheet is approved.
          </p>
        </div>
      ) : (
        <ul className="divide-y rounded-lg border bg-card" aria-label="Submission tenders">
          {items.map((t) => (
            <li key={t.ai_tender_id}>
              <Link
                to="/submission/$aiTenderId"
                params={{ aiTenderId: String(t.ai_tender_id) }}
                className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50"
              >
                <ClipboardCheck className="size-4 shrink-0 text-primary" aria-hidden />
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
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
                    t.result === "win"
                      ? "bg-status-green/10 text-status-green"
                      : t.result === "loss"
                        ? "bg-status-red/10 text-status-red"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {t.result === "win" ? (
                    <span className="inline-flex items-center gap-1">
                      <TrendingUp className="size-3" /> Win
                    </span>
                  ) : t.result === "loss" ? (
                    <span className="inline-flex items-center gap-1">
                      <TrendingDown className="size-3" /> Loss
                    </span>
                  ) : (
                    "Awaiting result"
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
