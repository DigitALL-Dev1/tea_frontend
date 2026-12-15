/**
 * Proposal outline (built in the background from the Tender Brief, which this UI never shows
 * directly): the buyer's own structure, with what each section needs from the GREEN knowledge base.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Brain, CheckCircle2, FilePlus2, Loader2, RefreshCw, Upload, Wand2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  analyseDocuments,
  draftOutlineSection,
  getDocumentsAnalysis,
  getProposalOutline,
  startProposalOutline,
  DOC_TYPE_LABEL,
  type DocType,
  type OutlineNeed,
  type ProposalOutline,
} from "@/services/ai-tenders";
import { getKnowledgeBaseItemHtml, uploadKnowledgeBaseItem } from "@/services/knowledge-base";
import { cn } from "@/lib/utils";

export function DocumentsInsight({
  aiTenderId,
  noticeDeadline,
  hasDocuments,
  confirmed = true,
  onInsert,
}: {
  aiTenderId: number;
  hasDocuments: boolean;
  /** Step 3 done: the file list is confirmed (the analysis needs it) */
  confirmed?: boolean;
  /** deadline on the UNGM notice, shown when the documents don't state one */
  noticeDeadline?: string | null | undefined;
  /** put HTML into the proposal editor (shown only when an editor is on the page) */
  onInsert?: ((html: string) => void) | undefined;
}) {
  const qc = useQueryClient();
  const key = ["ai-tenders", aiTenderId, "documents-analysis"];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => getDocumentsAnalysis(aiTenderId),
    // the Tender Brief runs in the background: check every 5 s until it finishes. Its content is
    // never shown here - only the outline it feeds is (Step 2, below).
    refetchInterval: (q) => (q.state.data?.status === "running" ? 5000 : false),
  });

  const retry = useMutation({
    mutationFn: () => analyseDocuments(aiTenderId),
    onSuccess: (res) => qc.setQueryData(key, res),
    onError: (e: Error) => toast.error("Could not start reading the documents", { description: e.message }),
  });

  const status = data?.status;
  const running = retry.isPending || status === "running";
  const lastStatus = useRef(status);
  useEffect(() => {
    if (lastStatus.current === "running" && status === "done") {
      if (data?.skipped.length) toast.warning("Not read by the AI", { description: data.skipped.join(", ") });
      // the server chains into the outline pipeline right away; pick up its "running" status
      void qc.invalidateQueries({ queryKey: ["ai-tenders", aiTenderId, "proposal-outline"] });
    }
    if (lastStatus.current === "running" && status === "failed") {
      toast.error("Could not read the documents", { description: data?.error ?? undefined });
    }
    lastStatus.current = status;
  }, [status, data, aiTenderId, qc]);

  const a = data?.analysis;

  return (
    <div className="mt-4 space-y-3 border-t pt-4">
      {hasDocuments && !confirmed && (
        <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
          Confirm the file list above to start building the proposal outline.
        </p>
      )}
      {confirmed && running && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" /> Reading the documents (1–2 min)…
        </p>
      )}
      {status === "failed" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-status-red-soft px-3 py-2 text-xs text-status-red">
          <span>Could not read the documents{data?.error ? `: ${data.error}` : ""}.</span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 text-xs"
            disabled={running}
            onClick={() => retry.mutate()}
          >
            <RefreshCw className="size-3.5" /> Retry
          </Button>
        </div>
      )}

      <ProposalOutlineSection aiTenderId={aiTenderId} hasBrief={!!a} onInsert={onInsert} />
    </div>
  );
}

/** Step 2 (separate pipeline): the proposal outline, built from the raw documents + the Tender Brief. */
function ProposalOutlineSection({
  aiTenderId,
  hasBrief,
  onInsert,
}: {
  aiTenderId: number;
  /** the Tender Brief (Step 1) is done; the outline needs it */
  hasBrief: boolean;
  onInsert?: ((html: string) => void) | undefined;
}) {
  const qc = useQueryClient();
  const key = ["ai-tenders", aiTenderId, "proposal-outline"];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => getProposalOutline(aiTenderId),
    // the outline runs in the background (it chains automatically after the Brief): check every 5 s
    refetchInterval: (q) => (q.state.data?.status === "running" ? 5000 : false),
  });

  const regenerate = useMutation({
    mutationFn: () => startProposalOutline(aiTenderId),
    onSuccess: (res) => qc.setQueryData(key, res),
    onError: (e: Error) => toast.error("Could not start the outline", { description: e.message }),
  });

  const status = data?.status;
  const running = regenerate.isPending || status === "running";
  const lastStatus = useRef(status);
  useEffect(() => {
    if (lastStatus.current === "running" && status === "done") toast.success("Proposal outline ready");
    if (lastStatus.current === "running" && status === "failed") {
      toast.error("Outline generation failed", { description: data?.error ?? undefined });
    }
    lastStatus.current = status;
  }, [status, data]);

  const o = data?.outline;
  const outdated = data?.outdated;

  if (!hasBrief && !o && !running) return null;

  return (
    <div className="space-y-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Proposal outline</h3>
          <p className="text-xs text-muted-foreground">
            Built from the Tender Brief above, in the buyer's own structure.
            {data?.generated_at &&
              ` Last built ${new Date(data.generated_at.replace(" ", "T") + "Z").toLocaleString()}.`}
          </p>
        </div>
        <Button
          size="sm"
          variant={o && !outdated ? "outline" : "default"}
          className="gap-1.5"
          disabled={!hasBrief || running}
          title={hasBrief ? undefined : "Run 'Analyse documents' first"}
          onClick={() => regenerate.mutate()}
        >
          {running ? (
            <Loader2 className="size-4 animate-spin" />
          ) : o ? (
            <RefreshCw className="size-4" />
          ) : (
            <Brain className="size-4" />
          )}
          {running ? "Building outline (1–2 min)…" : o ? "Re-generate" : "Generate outline"}
        </Button>
      </div>

      {status === "failed" && data?.error && (
        <p className="rounded-md bg-status-red-soft px-3 py-2 text-xs text-status-red">
          Last attempt failed: {data.error}
        </p>
      )}
      {outdated && (
        <p className="rounded-md bg-status-amber-soft px-3 py-2 text-xs text-status-amber">
          Documents were added or removed since this outline was built. Re-generate to include them.
        </p>
      )}

      {o && <OutlineView o={o} aiTenderId={aiTenderId} onInsert={onInsert} />}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-md border p-3 text-xs">
      <p className="mb-1.5 font-semibold">{title}</p>
      {children}
    </div>
  );
}

// ---------- HTML for the proposal editor ----------

const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const DOC_TYPE_STYLE: Record<DocType, string> = {
  instructions: "bg-status-blue-soft text-status-blue",
  form: "bg-status-violet-soft text-status-violet",
  specs: "bg-status-teal-soft text-status-teal",
  price_schedule: "bg-status-amber-soft text-status-amber",
  amendment: "bg-status-red-soft text-status-red",
  contract_terms: "bg-muted text-muted-foreground",
  other: "bg-muted text-muted-foreground",
};

/** Role of the file, from the AI analysis (Step 1). */
export function DocTypeBadge({ type }: { type: DocType }) {
  return (
    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", DOC_TYPE_STYLE[type])}>
      {DOC_TYPE_LABEL[type]}
    </span>
  );
}

// ---------- Step 2: proposal outline ----------

function needLabel(n: OutlineNeed): string {
  if (n.type === "CV") return `CV - ${n.role || "role not named"}`;
  return n.code || n.type.replace(/_/g, " ").toLowerCase();
}

function NeedBadge({
  n,
  aiTenderId,
  onInsert,
}: {
  n: OutlineNeed;
  aiTenderId: number;
  onInsert?: ((html: string) => void) | undefined;
}) {
  const qc = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);

  const upload = useMutation({
    mutationFn: (file: File) => uploadKnowledgeBaseItem({ type: n.type, role: n.role, code: n.code }, file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ai-tenders", aiTenderId, "proposal-outline"] });
      qc.invalidateQueries({ queryKey: ["knowledge-base"] });
      toast.success(`Added to the GREEN knowledge base: ${needLabel(n)}`);
    },
    onError: (e: Error) => toast.error("Could not upload", { description: e.message }),
  });

  const insert = useMutation({
    mutationFn: () => getKnowledgeBaseItemHtml(n.matched_item_id as number),
    onSuccess: (res) => onInsert?.(res.html),
    onError: (e: Error) =>
      toast.error("Can't add this to the proposal", {
        description: e.message.includes("No file")
          ? 'This item is part of the shared GREEN library text, not a separate file — use "Add standard annexes" to bring in the whole library.'
          : e.message,
      }),
  });

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground"
      title={n.found ? (n.matched_title ?? undefined) : "Not found in the GREEN knowledge base"}
    >
      {n.found ? <CheckCircle2 className="size-3" /> : <XCircle className="size-3" />}
      {needLabel(n)}
      {!n.found && (
        <>
          <input
            ref={fileInput}
            type="file"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) upload.mutate(file);
            }}
          />
          <button
            type="button"
            className="rounded-full hover:bg-foreground/10 disabled:opacity-50"
            title="Upload to close this gap in the GREEN knowledge base"
            disabled={upload.isPending}
            onClick={() => fileInput.current?.click()}
          >
            {upload.isPending ? <Loader2 className="size-3 animate-spin" /> : <Upload className="size-3" />}
          </button>
        </>
      )}
      {n.found && onInsert && n.matched_item_id != null && (
        <button
          type="button"
          className="rounded-full hover:bg-foreground/10 disabled:opacity-50"
          title="Add this to the proposal"
          disabled={insert.isPending}
          onClick={() => insert.mutate()}
        >
          {insert.isPending ? <Loader2 className="size-3 animate-spin" /> : <FilePlus2 className="size-3" />}
        </button>
      )}
    </span>
  );
}

/** Step 3: writes one section's body from the tender documents + its matched knowledge base items,
 *  citing the item behind every fact, and inserts it into the proposal editor. */
function DraftSectionButton({
  s,
  aiTenderId,
  onInsert,
}: {
  s: ProposalOutline["sections"][number];
  aiTenderId: number;
  onInsert: (html: string) => void;
}) {
  const qc = useQueryClient();
  const draft = useMutation({
    mutationFn: () =>
      draftOutlineSection(aiTenderId, {
        section: s.section,
        reason: s.reason,
        tor_refs: s.tor_refs,
        needs: s.needs.map((n) => ({ type: n.type, role: n.role, code: n.code })),
      }),
    onSuccess: (res) => {
      onInsert(`<h2>${esc(s.section)}</h2>${res.html}`);
      qc.invalidateQueries({ queryKey: ["ai-tenders", aiTenderId, "citations"] });
      toast.success(`Drafted "${s.section}"`, {
        description: res.citations.length ? `Cited: ${res.citations.map((c) => c.title).join(", ")}` : undefined,
      });
    },
    onError: (e: Error) => toast.error(`Could not draft "${s.section}"`, { description: e.message }),
  });

  return (
    <Button
      size="sm"
      variant="outline"
      className="h-6 shrink-0 gap-1 text-[11px]"
      disabled={draft.isPending}
      onClick={() => draft.mutate()}
    >
      {draft.isPending ? <Loader2 className="size-3 animate-spin" /> : <Wand2 className="size-3" />}
      {draft.isPending ? "Writing…" : "Draft"}
    </Button>
  );
}

function OutlineView({
  o,
  aiTenderId,
  onInsert,
}: {
  o: ProposalOutline;
  aiTenderId: number;
  onInsert?: ((html: string) => void) | undefined;
}) {
  return (
    <Section title="Step 2 · Proposal outline">
      {onInsert && o.sections.length > 0 && (
        <div className="mb-2 flex justify-end">
          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => onInsert(outlineToHtml(o))}>
            <FilePlus2 className="size-3.5" /> Use as proposal outline
          </Button>
        </div>
      )}
      <ol className="space-y-2">
        {o.sections.map((s, i) => (
          <li key={i}>
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium">{s.section}</p>
              {onInsert && <DraftSectionButton s={s} aiTenderId={aiTenderId} onInsert={onInsert} />}
            </div>
            {s.reason && <p className="text-muted-foreground">{s.reason}</p>}
            {s.tor_refs.length > 0 && (
              <p className="text-[11px] text-muted-foreground/80">ToR: {s.tor_refs.join(", ")}</p>
            )}
            {s.needs.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {s.needs.map((n, j) => (
                  <NeedBadge key={j} n={n} aiTenderId={aiTenderId} onInsert={onInsert} />
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>
    </Section>
  );
}

/** The proposal skeleton: the buyer's headings, with why each matters and what it needs. */
export function outlineToHtml(o: ProposalOutline): string {
  return o.sections
    .map((s) => {
      const guide = [
        s.reason,
        s.tor_refs.length ? `ToR: ${s.tor_refs.join(", ")}.` : "",
        s.needs.length ? `Needs: ${s.needs.map(needLabel).join(", ")}.` : "",
      ]
        .filter(Boolean)
        .join(" ");
      return `<h2>${esc(s.section)}</h2>` + (guide ? `<p><em>[${esc(guide)}]</em></p>` : "") + "<p></p>";
    })
    .join("");
}
