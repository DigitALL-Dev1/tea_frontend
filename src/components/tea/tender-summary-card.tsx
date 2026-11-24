/**
 * AI tender summary shown to Bernard on each bid request (generated when Kowsalya sends it).
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Loader2,
  MapPin,
  PackageCheck,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  regenerateBidRequestSummary,
  type SummaryStatus,
  type TenderSummary,
} from "@/services/bid-requests";

export function TenderSummaryCard({
  bidRequestId,
  summary,
  status,
  error,
}: {
  bidRequestId: number;
  summary: TenderSummary | null;
  status: SummaryStatus;
  error: string | null;
}) {
  const qc = useQueryClient();
  const regenerate = useMutation({
    mutationFn: () => regenerateBidRequestSummary(bidRequestId),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["bid-requests", "pending"] }),
    onError: (e: Error) => toast.error("Could not regenerate summary", { description: e.message }),
  });

  const retryButton = (label: string) => (
    <Button
      variant="ghost"
      size="sm"
      className="h-7 gap-1.5 text-xs"
      disabled={regenerate.isPending}
      onClick={() => regenerate.mutate()}
    >
      <RefreshCw className={regenerate.isPending ? "size-3.5 animate-spin" : "size-3.5"} />
      {label}
    </Button>
  );

  return (
    <section className="mt-4 overflow-hidden rounded-lg border border-primary/20 bg-primary/[0.03]">
      <header className="flex items-center justify-between gap-2 border-b border-primary/15 px-4 py-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-primary">
          <Sparkles className="size-4" />
          AI Tender Summary
        </div>
        {status === "ready" && retryButton("Regenerate")}
      </header>

      <div className="p-4">
        {status === "pending" ? (
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Reading the UNGM notice and writing the summary…
            </p>
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : status === "failed" ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="flex items-start gap-2 text-status-red">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {error || "The summary could not be generated."}
            </span>
            {retryButton("Try again")}
          </div>
        ) : status === "ready" && summary ? (
          <SummaryBody s={summary} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            No summary for this request yet.
            {retryButton("Generate summary")}
          </div>
        )}
      </div>
    </section>
  );
}

function SummaryBody({ s }: { s: TenderSummary }) {
  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-1">
        <p className="font-semibold">{s.title}</p>
        {s.location && (
          <p className="flex items-center gap-1.5 text-muted-foreground">
            <MapPin className="size-3.5" />
            {s.location}
          </p>
        )}
        {s.scope && (
          <p className="pt-1 leading-relaxed">
            <span className="font-medium">Scope: </span>
            {s.scope}
          </p>
        )}
      </div>

      {s.key_details.length > 0 && (
        <div>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Key details
          </h4>
          <dl className="grid gap-x-4 gap-y-1.5 rounded-md border bg-card p-3 sm:grid-cols-[minmax(0,14rem)_1fr]">
            {s.key_details.map((d, i) => (
              <div key={i} className="contents">
                <dt className="text-muted-foreground">{d.label}</dt>
                <dd className="font-medium">{d.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <BulletList
          title="Key eligibility requirements"
          icon={<ClipboardList className="size-3.5" />}
          items={s.eligibility}
        />
        <BulletList
          title="Key deliverables"
          icon={<PackageCheck className="size-3.5" />}
          items={s.deliverables}
        />
      </div>
    </div>
  );
}

function BulletList({
  title,
  icon,
  items,
}: {
  title: string;
  icon: React.ReactNode;
  items: string[];
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {icon}
        {title}
      </h4>
      <ul className="space-y-1">
        {items.map((item, i) => (
          <li key={i} className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-status-green" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
