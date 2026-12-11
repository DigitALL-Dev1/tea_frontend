// Step 7 · Technical review (S09) on the Approvals page: proposals sent by the person who prepared
// them, reviewed by someone else. The reviewer reads the proposal (read-only) with its Step 6 check,
// then approves it or returns it with comments.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, FileSearch, Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { PROPOSAL_DOC_CSS } from "@/components/tea/proposal-editor";
import { CheckView } from "@/components/tea/proposal-review";
import {
  decideTechnicalReview,
  getTechnicalReview,
  getTechnicalReviews,
  type CheckSummary,
} from "@/services/ai-tenders";

export const TECHNICAL_REVIEWS_KEY = ["ai-tenders", "technical-reviews"];
const when = (s: string | null | undefined) => (s ? new Date(s.replace(" ", "T") + "Z").toLocaleString() : "");

export function TechnicalReviews() {
  const { data, isError, error } = useQuery({
    queryKey: TECHNICAL_REVIEWS_KEY,
    queryFn: getTechnicalReviews,
    refetchInterval: 30_000,
  });
  const [open, setOpen] = useState<number | null>(null);

  return (
    <section className="mb-6 space-y-3">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold">
        <FileSearch className="size-5 text-primary" /> Technical review (S09)
        {!!data?.length && <span className="rounded-full bg-status-red px-2 text-xs font-bold text-white">{data.length}</span>}
      </h2>
      {isError && (
        <p className="rounded-lg border border-status-red/30 bg-card p-4 text-sm">
          Could not load technical reviews: {(error as Error).message}
        </p>
      )}
      {data && data.length === 0 && (
        <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          No proposals waiting. They appear here when Kowsalya finishes her review and sends one for technical review.
        </p>
      )}
      {data?.map((r) => (
        <div key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-card p-4">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold">{r.title || `AI tender ${r.id}`}</p>
            <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              {r.agency && <span className="font-medium text-foreground">{r.agency}</span>}
              {r.reference && <span className="font-mono">{r.reference}</span>}
              {r.deadline && <span>Deadline {r.deadline}</span>}
              <span>
                Sent by {r.prepared_by} · {when(r.submitted_at)}
              </span>
            </p>
            {r.submitted_note && <p className="whitespace-pre-wrap text-sm">"{r.submitted_note}"</p>}
            <CheckBadges c={r.check} />
          </div>
          <Button size="sm" className="gap-1.5" onClick={() => setOpen(r.id)}>
            <FileSearch className="size-4" /> Review
          </Button>
        </div>
      ))}
      {open !== null && <ReviewDialog id={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

function CheckBadges({ c }: { c: CheckSummary | null }) {
  if (!c)
    return (
      <p className="flex items-center gap-1 text-xs text-status-amber">
        <AlertTriangle className="size-3.5" /> Not checked (Step 6 wasn't run)
      </p>
    );
  const items = [
    c.missing_mandatory > 0 && `${c.missing_mandatory} mandatory requirements not answered`,
    c.partly > 0 && `${c.partly} partly answered`,
    c.unsupported_claims > 0 && `${c.unsupported_claims} unsupported claims`,
    c.document_problems > 0 && `${c.document_problems} company document problems`,
    c.outdated && "changed since the check",
  ].filter(Boolean) as string[];
  if (!items.length)
    return (
      <p className="flex items-center gap-1 text-xs text-status-green">
        <CheckCircle2 className="size-3.5" /> Check passed: all {c.requirements} requirements answered
      </p>
    );
  return (
    <p className="flex flex-wrap gap-1 text-xs">
      {items.map((t) => (
        <span key={t} className="rounded-full bg-status-amber-soft px-2 py-0.5 text-status-amber">
          {t}
        </span>
      ))}
    </p>
  );
}

function ReviewDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ["ai-tenders", "technical-review", id], queryFn: () => getTechnicalReview(id) });
  const [note, setNote] = useState("");
  const decide = useMutation({
    mutationFn: (decision: "approve" | "return") => decideTechnicalReview(id, decision, note),
    onSuccess: (_r, decision) => {
      toast.success(decision === "approve" ? "Technical review approved" : "Returned to Kowsalya with your comments");
      void qc.invalidateQueries({ queryKey: TECHNICAL_REVIEWS_KEY });
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // the proposal is HTML written by another user: show it in a sandboxed frame (no scripts run)
  const srcDoc = data
    ? `<!doctype html><html><head><meta charset="utf-8"><base href="${window.location.origin}/">` +
      `<style>body{margin:0;padding:32px 48px;background:#fff} ${PROPOSAL_DOC_CSS}</style></head><body>${data.proposal_html}</body></html>`
    : "";

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[92vh] max-w-[min(96vw,1400px)] flex-col gap-3">
        <DialogHeader>
          <DialogTitle className="line-clamp-1 pr-6">Technical review · {data?.title ?? "…"}</DialogTitle>
          {data && (
            <p className="text-xs text-muted-foreground">
              {data.agency} · {data.reference} · Deadline {data.deadline} · Prepared by {data.prepared_by}
            </p>
          )}
        </DialogHeader>
        {isLoading && <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />}
        {error && <p className="text-sm text-status-red">{(error as Error).message}</p>}
        {data && (
          <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[1fr_440px]">
            <iframe title="Proposal" sandbox="" srcDoc={srcDoc} className="h-full min-h-[50vh] w-full rounded border bg-white" />
            <div className="flex min-h-0 flex-col gap-3 overflow-auto">
              {data.review.submitted_note && (
                <p className="rounded bg-muted px-2 py-1.5 text-xs">
                  <span className="font-medium">Note from {data.prepared_by}:</span> {data.review.submitted_note}
                </p>
              )}
              {data.check.check ? (
                <CheckView check={data.check} />
              ) : (
                <p className="flex items-center gap-1 rounded bg-status-amber-soft px-2 py-1.5 text-xs text-status-amber">
                  <AlertTriangle className="size-3.5" /> The proposal wasn't checked (Step 6) before it was sent.
                </p>
              )}
              <div className="mt-auto space-y-2 border-t pt-3">
                <Textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Comments – required when returning: what must change"
                  className="min-h-20 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    className="gap-1.5"
                    disabled={decide.isPending || !note.trim()}
                    title={note.trim() ? undefined : "Write what must change first"}
                    onClick={() => decide.mutate("return")}
                  >
                    <Undo2 className="size-4" /> Return with comments
                  </Button>
                  <Button className="gap-1.5" disabled={decide.isPending} onClick={() => decide.mutate("approve")}>
                    {decide.isPending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                    Approve
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
