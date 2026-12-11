// Step 5 of turning tender documents into a proposal: the draft.
// Each outline section is written from the GREEN library with a source for every claim, and the
// agency's own Word / Excel / PDF forms are filled in place (prices, signatures, stamps left blank).
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FilePlus2, Loader2, PenLine, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  downloadFilledForm,
  getProposalDraft,
  startProposalDraft,
  type DraftSection,
  type FilledForm,
} from "@/services/ai-tenders";
import { cn } from "@/lib/utils";

export function ProposalDraft({
  aiTenderId,
  onInsert,
}: {
  aiTenderId: number;
  onInsert?: ((html: string) => void) | undefined;
}) {
  const qc = useQueryClient();
  const key = ["ai-tenders", aiTenderId, "proposal-draft"];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => getProposalDraft(aiTenderId),
    refetchInterval: (q) => (q.state.data?.status === "running" ? 5000 : false),
  });
  const start = useMutation({
    mutationFn: () => startProposalDraft(aiTenderId),
    onSuccess: (res) => qc.setQueryData(key, res),
    onError: (e: Error) => toast.error("Could not start the draft", { description: e.message }),
  });
  const [withSources, setWithSources] = useState(true);

  const status = data?.status;
  const running = start.isPending || status === "running";
  const lastStatus = useRef(status);
  useEffect(() => {
    if (lastStatus.current === "running" && status === "done") toast.success("Proposal draft ready");
    if (lastStatus.current === "running" && status === "failed")
      toast.error("Drafting failed", { description: data?.error ?? undefined });
    lastStatus.current = status;
  }, [status, data]);

  const d = data?.draft;
  const todo = d ? d.sections.reduce((n, s) => n + s.to_provide.length, 0) : 0;

  return (
    <div className="rounded-md border p-3 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">Step 5 · Draft</p>
          <p className="text-muted-foreground">
            Writes each outline section from the GREEN library (every claim with its source) and fills the agency's own
            forms in place. Prices, signatures and stamps are always left blank.
            {data?.drafted_at && ` Last drafted ${new Date(data.drafted_at.replace(" ", "T") + "Z").toLocaleString()}.`}
          </p>
        </div>
        <Button size="sm" variant={d ? "outline" : "default"} className="gap-1.5" disabled={running} onClick={() => start.mutate()}>
          {running ? <Loader2 className="size-4 animate-spin" /> : d ? <RefreshCw className="size-4" /> : <PenLine className="size-4" />}
          {running ? "Drafting (3–5 min)…" : d ? "Redraft" : "Draft proposal"}
        </Button>
      </div>

      {status === "failed" && data?.error && (
        <p className="mt-2 rounded-md bg-status-red-soft px-3 py-2 text-status-red">Last draft failed: {data.error}</p>
      )}

      {d && (
        <div className="mt-3 space-y-3">
          {d.forms.length > 0 && (
            <div>
              <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Agency forms filled in place
              </p>
              <ul className="space-y-1.5">
                {d.forms.map((f) => (
                  <FormRow key={f.document_id} f={f} aiTenderId={aiTenderId} />
                ))}
              </ul>
            </div>
          )}

          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {d.sections.length} sections drafted
                {todo > 0 && <span className="ml-1 normal-case text-status-amber">· {todo} items for the team to provide</span>}
              </p>
              {onInsert && (
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1 text-muted-foreground">
                    <input type="checkbox" checked={withSources} onChange={(e) => setWithSources(e.target.checked)} />
                    with sources
                  </label>
                  <Button size="sm" className="h-7 gap-1 text-xs" onClick={() => onInsert(draftToHtml(d.sections, withSources))}>
                    <FilePlus2 className="size-3.5" /> Put draft into editor
                  </Button>
                </div>
              )}
            </div>
            <div className="max-h-[36rem] space-y-3 overflow-auto rounded border p-2.5">
              {d.sections.map((s, i) => (
                <SectionPreview key={i} s={s} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FormRow({ f, aiTenderId }: { f: FilledForm; aiTenderId: number }) {
  const [open, setOpen] = useState(false);
  const ok = f.status === "filled";
  return (
    <li className="rounded border p-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="break-all font-medium">{f.name}</p>
          {ok ? (
            <p className="text-muted-foreground">
              <span className="text-status-green">{f.filled} filled</span>
              {f.needs_input.length > 0 && (
                <>
                  {" · "}
                  <button type="button" className="text-status-amber underline" onClick={() => setOpen(!open)}>
                    {f.needs_input.length} need your input
                  </button>
                </>
              )}
              {f.signature_blank > 0 && ` · ${f.signature_blank} signature/stamp left blank`}
              {f.price_blank > 0 && ` · ${f.price_blank} price fields left blank`}
            </p>
          ) : (
            <p className={cn(f.status === "failed" ? "text-status-red" : "text-muted-foreground")}>{f.message}</p>
          )}
        </div>
        {ok && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 text-xs"
            onClick={() => downloadFilledForm(aiTenderId, f).catch((e: Error) => toast.error(e.message))}
          >
            <Download className="size-3.5" /> Download filled form
          </Button>
        )}
      </div>
      {open && (
        <ul className="mt-1.5 space-y-0.5 border-t pt-1.5">
          {f.needs_input.map((n, i) => (
            <li key={i}>
              <span className="font-medium">{/^[_.…\s]+$/.test(n.field) ? "(next line)" : n.field}</span>{" "}
              <span className="text-muted-foreground">– {n.what}</span>
              {n.where && <span className="block text-[10px] text-muted-foreground/70">{n.where}</span>}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function SectionPreview({ s }: { s: DraftSection }) {
  return (
    <div className={cn(s.level === 2 && "ml-4")}>
      <p className={cn("font-semibold", s.level === 1 && "text-sm")}>
        {[s.number, s.heading].filter(Boolean).join(" ")}
      </p>
      <div className="mt-1 space-y-1">
        {s.blocks.map((b, i) => (
          <p key={i} className={cn(b.kind === "bullet" && "ml-3 before:mr-1 before:content-['•']")}>
            {b.text}
            {b.sources.length > 0 && (
              <span className="ml-1 text-[10px] text-primary/80">[{b.sources.join("; ")}]</span>
            )}
          </p>
        ))}
      </div>
      {s.to_provide.length > 0 && (
        <div className="mt-1.5 rounded bg-status-amber-soft/60 px-2 py-1">
          <p className="text-[10px] font-medium uppercase tracking-wide text-status-amber">To provide</p>
          <ul className="list-disc pl-4">
            {s.to_provide.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The draft as editor HTML: buyer's headings, text, bullet lists, optional [Source: …] notes and
 *  a [TO PROVIDE: …] note per section. */
export function draftToHtml(sections: DraftSection[], withSources: boolean): string {
  const src = (sources: string[]) => (withSources && sources.length ? ` [Source: ${esc(sources.join("; "))}]` : "");
  const intro = withSources
    ? "<p><em>[Draft: notes in square brackets are for the bid team. Check them and remove them before submission.]</em></p>"
    : "";
  return (
    intro +
    sections
      .map((s) => {
        const tag = s.level === 2 ? "h3" : "h2";
        let body = "";
        let list: string[] = [];
        const flush = () => {
          if (list.length) body += `<ul>${list.join("")}</ul>`;
          list = [];
        };
        for (const b of s.blocks) {
          if (b.kind === "bullet") list.push(`<li><p>${esc(b.text)}${src(b.sources)}</p></li>`);
          else {
            flush();
            body += `<p>${esc(b.text)}${src(b.sources)}</p>`;
          }
        }
        flush();
        if (s.to_provide.length)
          body += `<p><em>[TO PROVIDE: ${esc(s.to_provide.join(" • "))}]</em></p>`;
        return `<${tag}>${esc([s.number, s.heading].filter(Boolean).join(" "))}</${tag}>${body}`;
      })
      .join("")
  );
}
