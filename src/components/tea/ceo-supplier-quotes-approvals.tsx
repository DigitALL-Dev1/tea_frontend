/**
 * CEO approvals for S08 (Supplier Quotes): cost sheets Kowsalya built and sent for approval,
 * shown on Bernard's Approvals page. He can download the Excel, then approve or reject it.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileSpreadsheet, Loader2, Truck, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ceoDecision, downloadCostSheet, listCeoApprovals } from "@/services/supplier-quotes";

const KEY = ["supplier-quotes", "ceo-approvals"];

export function CeoSupplierQuotesApprovals() {
  const qc = useQueryClient();
  const { data, isError, error } = useQuery({
    queryKey: KEY,
    queryFn: listCeoApprovals,
    refetchInterval: 30_000,
  });

  const [notes, setNotes] = useState<Record<number, string>>({});

  const download = useMutation({
    mutationFn: (id: number) => downloadCostSheet(id, `tender_${id}_cost_sheet`),
    onError: (e: Error) => toast.error("Download failed", { description: e.message }),
  });

  const decide = useMutation({
    mutationFn: ({ id, approve }: { id: number; approve: boolean }) =>
      ceoDecision(id, approve, (notes[id] ?? "").trim()),
    onSuccess: (_s, { approve }) => {
      toast.success(approve ? "Cost sheet approved" : "Cost sheet rejected");
      void qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (e: Error) => toast.error("Could not save your decision", { description: e.message }),
  });

  const empty = !data || data.length === 0;

  return (
    <section className="mb-6 space-y-3">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold">
        <Truck className="size-5 text-primary" /> Supplier quotes - cost sheet approvals
        {!empty && data && (
          <span className="rounded-full bg-status-red px-2 text-xs font-bold text-white">
            {data.length}
          </span>
        )}
      </h2>
      {isError && (
        <p className="rounded-lg border border-status-red/30 bg-card p-4 text-sm">
          Could not load approvals: {(error as Error).message}
        </p>
      )}
      {empty && !isError && (
        <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          Nothing waiting. A tender's cost sheet appears here once Kowsalya sends it for your approval.
        </p>
      )}

      {data?.map((t) => (
        <div key={t.ai_tender_id} className="space-y-2 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-start gap-3">
            <FileSpreadsheet className="mt-0.5 size-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t.agency || "UNGM"} {t.reference ? `· ${t.reference}` : ""}
                {t.sent_by ? ` · sent by ${t.sent_by}` : ""}
              </p>
              <p className="font-medium leading-snug">{t.title || `Tender ${t.ai_tender_id}`}</p>
              <p className="text-xs text-muted-foreground">
                {t.deadline && <span>Deadline: {t.deadline} · </span>}
                Sent {new Date(t.sent_at.replace(" ", "T") + "Z").toLocaleString()}
              </p>
            </div>
            <Button
              variant="outline"
              className="shrink-0 gap-1.5"
              disabled={download.isPending}
              onClick={() => download.mutate(t.ai_tender_id)}
            >
              {download.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="size-4" />
              )}
              Download cost sheet
            </Button>
          </div>
          {t.note && <p className="rounded-md bg-muted/40 p-3 text-sm">{t.note}</p>}
          <Textarea
            placeholder="Note for Kowsalya (optional, e.g. why it was rejected)"
            value={notes[t.ai_tender_id] ?? ""}
            onChange={(e) => setNotes((n) => ({ ...n, [t.ai_tender_id]: e.target.value }))}
            className="min-h-16 text-xs"
          />
          <div className="flex gap-2">
            <Button
              className="gap-1.5"
              disabled={decide.isPending}
              onClick={() => decide.mutate({ id: t.ai_tender_id, approve: true })}
            >
              <CheckCircle2 className="size-4" /> Approve
            </Button>
            <Button
              variant="outline"
              className="gap-1.5"
              disabled={decide.isPending}
              onClick={() => decide.mutate({ id: t.ai_tender_id, approve: false })}
            >
              <XCircle className="size-4" /> Reject
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}
