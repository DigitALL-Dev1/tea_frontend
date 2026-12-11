/**
 * Proposal outline (built in the background from the Tender Brief, which this UI never shows
 * directly): the buyer's own structure, ready for Kowsalya to approve or edit.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Brain, CheckCircle2, FilePlus2, Loader2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  analyseDocuments,
  approveProposalOutline,
  editProposalOutline,
  getDocumentsAnalysis,
  getProposalOutline,
  startProposalOutline,
  DOC_TYPE_LABEL,
  type DocType,
  type TenderRequirement,
  type ProposalOutline,
} from "@/services/ai-tenders";
import { cn } from "@/lib/utils";

type OutlineSection = ProposalOutline["sections"][number];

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

      <ProposalOutlineSection
        aiTenderId={aiTenderId}
        hasBrief={!!a}
        reqs={a?.requirements}
        onInsert={onInsert}
      />
    </div>
  );
}

/** Step 2 (separate pipeline): the proposal outline, built from the raw documents + the Tender Brief. */
function ProposalOutlineSection({
  aiTenderId,
  hasBrief,
  reqs,
  onInsert,
}: {
  aiTenderId: number;
  /** the Tender Brief (Step 1) is done; the outline needs it */
  hasBrief: boolean;
  reqs: TenderRequirement[] | undefined;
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
    onSuccess: (res) => {
      qc.setQueryData(key, res);
      setEditing(false);
    },
    onError: (e: Error) => toast.error("Could not start the outline", { description: e.message }),
  });

  const approve = useMutation({
    mutationFn: () => approveProposalOutline(aiTenderId),
    onSuccess: (res) => {
      qc.setQueryData(key, res);
      toast.success("Outline approved");
    },
    onError: (e: Error) => toast.error("Could not approve the outline", { description: e.message }),
  });

  const saveEdit = useMutation({
    mutationFn: (sections: OutlineSection[]) => editProposalOutline(aiTenderId, sections),
    onSuccess: (res) => {
      qc.setQueryData(key, res);
      setEditing(false);
      toast.success("Outline updated – approve it again before drafting");
    },
    onError: (e: Error) => toast.error("Could not save the outline", { description: e.message }),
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
  const approved = !!data?.approved_at;

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<OutlineSection[]>([]);
  const startEditing = () => {
    setDraft((o?.sections ?? []).map((s) => ({ ...s })));
    setEditing(true);
  };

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
        {!editing && (
          <div className="flex flex-wrap gap-2">
            {o &&
              (approved ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-status-green">
                  <CheckCircle2 className="size-3.5" /> Approved{data?.approved_by ? ` by ${data.approved_by}` : ""}
                </span>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1.5 text-xs"
                  disabled={running || approve.isPending || outdated}
                  title={outdated ? "Re-generate the outline first" : undefined}
                  onClick={() => approve.mutate()}
                >
                  {approve.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="size-3.5" />
                  )}
                  Approve outline
                </Button>
              ))}
            {o && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 text-xs"
                disabled={running}
                onClick={startEditing}
              >
                <Pencil className="size-3.5" /> Edit
              </Button>
            )}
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
        )}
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

      {editing ? (
        <OutlineEditor
          sections={draft}
          onChange={setDraft}
          onCancel={() => setEditing(false)}
          onSave={() => saveEdit.mutate(draft)}
          saving={saveEdit.isPending}
        />
      ) : (
        o && <OutlineView o={o} reqs={reqs} onInsert={onInsert} />
      )}
    </div>
  );
}

/** Lets Kowsalya add, remove or tweak sections before approving the outline. */
function OutlineEditor({
  sections,
  onChange,
  onCancel,
  onSave,
  saving,
}: {
  sections: OutlineSection[];
  onChange: (sections: OutlineSection[]) => void;
  onCancel: () => void;
  onSave: () => void;
  saving: boolean;
}) {
  const update = (i: number, patch: Partial<OutlineSection>) =>
    onChange(sections.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
  const remove = (i: number) => onChange(sections.filter((_, idx) => idx !== i));
  const add = () =>
    onChange([
      ...sections,
      {
        number: "",
        heading: "New section",
        level: 1,
        from_buyer: false,
        what_to_include: "",
        page_limit: "",
        source: "",
        proposal_parts: [],
      },
    ]);

  return (
    <Section title="Edit outline">
      <div className="space-y-2">
        {sections.map((s, i) => (
          <div key={i} className="space-y-1.5 rounded border p-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                className="w-14 rounded border px-1.5 py-1 text-xs"
                value={s.number}
                placeholder="#"
                onChange={(e) => update(i, { number: e.target.value })}
              />
              <input
                className="min-w-[10rem] flex-1 rounded border px-1.5 py-1 text-xs font-medium"
                value={s.heading}
                placeholder="Heading"
                onChange={(e) => update(i, { heading: e.target.value })}
              />
              <select
                className="rounded border px-1.5 py-1 text-xs"
                value={s.level}
                onChange={(e) => update(i, { level: Number(e.target.value) === 2 ? 2 : 1 })}
              >
                <option value={1}>H1</option>
                <option value={2}>H2</option>
              </select>
              <input
                className="w-24 rounded border px-1.5 py-1 text-xs"
                value={s.page_limit}
                placeholder="Page limit"
                onChange={(e) => update(i, { page_limit: e.target.value })}
              />
              <Button
                variant="ghost"
                size="icon"
                className="size-7 shrink-0 text-muted-foreground hover:text-status-red"
                aria-label="Remove section"
                onClick={() => remove(i)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
            <textarea
              className="w-full rounded border px-1.5 py-1 text-xs"
              rows={2}
              placeholder="What to include in this section"
              value={s.what_to_include}
              onChange={(e) => update(i, { what_to_include: e.target.value })}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between">
        <Button variant="outline" size="sm" className="h-7 gap-1 text-xs" onClick={add}>
          <Plus className="size-3.5" /> Add section
        </Button>
        <div className="flex gap-1.5">
          <Button variant="ghost" size="sm" className="h-7 text-xs" disabled={saving} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            size="sm"
            className="h-7 gap-1 text-xs"
            disabled={saving || sections.length === 0}
            onClick={onSave}
          >
            {saving && <Loader2 className="size-3.5 animate-spin" />} Save
          </Button>
        </div>
      </div>
    </Section>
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

const STRUCTURE_LABEL: Record<ProposalOutline["structure_source"], string> = {
  buyer_specified: "Buyer's own structure",
  partly_specified: "Buyer's headings + added sections",
  not_specified: "No structure prescribed – follows the evaluation criteria",
};

function Src({ source }: { source: string }) {
  if (!source) return null;
  return <span className="block text-[11px] text-muted-foreground/80">Source: {source}</span>;
}

/** Requirement numbers (R1, R2…) answered in each section: each requirement goes to the first
 *  section whose kinds of content include its proposal part. */
function requirementsBySection(o: ProposalOutline, reqs: TenderRequirement[] | undefined): string[][] {
  const out = o.sections.map(() => [] as string[]);
  (reqs ?? []).forEach((r, i) => {
    const s = o.sections.findIndex((sec) => sec.proposal_parts.includes(r.proposal_part));
    if (s >= 0) out[s]!.push(`R${i + 1}`);
  });
  return out;
}

function OutlineView({
  o,
  reqs,
  onInsert,
}: {
  o: ProposalOutline;
  reqs: TenderRequirement[] | undefined;
  onInsert?: ((html: string) => void) | undefined;
}) {
  const bySection = requirementsBySection(o, reqs);
  return (
    <Section title="Step 2 · Proposal outline">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div>
          <span
            className={cn(
              "inline-block rounded-full px-2 py-0.5 text-[11px] font-medium",
              o.structure_source === "buyer_specified"
                ? "bg-status-green-soft text-status-green"
                : "bg-status-amber-soft text-status-amber",
            )}
          >
            {STRUCTURE_LABEL[o.structure_source]}
          </span>
          <Src source={o.structure_source_ref} />
        </div>
        {onInsert && o.sections.length > 0 && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 text-xs"
            onClick={() => onInsert(outlineToHtml(o, reqs))}
          >
            <FilePlus2 className="size-3.5" /> Use as proposal outline
          </Button>
        )}
      </div>
      <ol className="space-y-1.5">
        {o.sections.map((s, i) => (
          <li key={i} className={cn(s.level === 2 && "ml-5")}>
            <p className="font-medium">
              {s.number && <span className="mr-1 text-muted-foreground">{s.number}</span>}
              {s.heading}
              {!s.from_buyer && (
                <span className="ml-1.5 rounded bg-muted px-1 py-px text-[10px] font-normal text-muted-foreground">
                  added
                </span>
              )}
              {s.page_limit && (
                <span className="ml-1.5 rounded bg-status-amber-soft px-1 py-px text-[10px] font-normal text-status-amber">
                  {s.page_limit}
                </span>
              )}
            </p>
            {s.what_to_include && <p className="text-muted-foreground">{s.what_to_include}</p>}
            {bySection[i]!.length > 0 && (
              <p className="text-[11px] text-muted-foreground/80">Answers {bySection[i]!.join(", ")}</p>
            )}
          </li>
        ))}
      </ol>
    </Section>
  );
}

/** The proposal skeleton: the buyer's headings, with guidance and the requirements to answer. */
export function outlineToHtml(o: ProposalOutline, reqs?: TenderRequirement[]): string {
  const bySection = requirementsBySection(o, reqs);
  return o.sections
    .map((s, i) => {
      const tag = s.level === 2 ? "h3" : "h2";
      const heading = [s.number, s.heading].filter(Boolean).join(" ");
      const guide = [
        s.what_to_include,
        s.page_limit && `Limit: ${s.page_limit}.`,
        bySection[i]!.length ? `Answers ${bySection[i]!.join(", ")}.` : "",
      ]
        .filter(Boolean)
        .join(" ");
      return `<${tag}>${esc(heading)}</${tag}>` + (guide ? `<p><em>[${esc(guide)}]</em></p>` : "") + "<p></p>";
    })
    .join("");
}
