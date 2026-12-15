import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/components/tea/role-context";
import { SupplierQuotesModule } from "@/components/tea/supplier-quotes-section";
import { getAiTender } from "@/services/ai-tenders";

export const Route = createFileRoute("/supplier-quotes/$aiTenderId")({
  head: () => ({
    meta: [{ title: "S08 Supplier Quotes | TEA – GREEN DigitALL" }],
  }),
  component: SupplierQuotesPage,
});

function SupplierQuotesPage() {
  const { aiTenderId } = Route.useParams();
  const id = Number(aiTenderId);
  const { username } = useRole();

  const { data, isLoading } = useQuery({
    queryKey: ["ai-tenders", id],
    queryFn: () => getAiTender(id),
    enabled: username === "kowsalya" && Number.isFinite(id),
    refetchOnWindowFocus: false,
  });

  if (username !== "kowsalya") {
    return (
      <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
        This module is available to Kowsalya.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Link
          to="/ai-tenders/$aiTenderId"
          params={{ aiTenderId }}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Back to proposal
        </Link>
        {isLoading ? (
          <Skeleton className="h-7 w-72" />
        ) : (
          <h1 className="line-clamp-2 font-display text-xl font-bold leading-snug sm:text-2xl">
            {data?.title || `UNGM Notice ${data?.tender_notice_id ?? id}`}
          </h1>
        )}
      </div>

      <SupplierQuotesModule aiTenderId={id} />
    </div>
  );
}
