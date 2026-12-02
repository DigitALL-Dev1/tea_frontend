/**
 * AI understanding of the tender documents (documents only, not the UNGM notice):
 * a structured analysis for the bid team, and a box to ask questions answered from the documents.
 */
import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Brain, Loader2, MessageSquareText, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  analyseDocuments,
  askDocuments,
  getDocumentsAnalysis,
  type DocumentsAnalysis,
  type DocumentsAnswer,
} from "@/services/ai-tenders";
import { cn } from "@/lib/utils";

export function DocumentsInsight({ aiTenderId, hasDocuments }: { aiTenderId: number; hasDocuments: boolean }) {
  const qc = useQueryClient();
  const key = ["ai-tenders", aiTenderId, "documents-analysis"];
  const { data } = useQuery({ queryKey: key, queryFn: () => getDocumentsAnalysis(aiTenderId) });

  const analyse = useMutation({
    mutationFn: () => analyseDocuments(aiTenderId),
    onSuccess: (res) => {
      qc.setQueryData(key, res);
      toast.success("Documents analysed");
      if (res.skipped?.length) toast.warning("Not read by the AI", { description: res.skipped.join(", ") });
    },
    onError: (e: Error) => toast.error("Analysis failed", { description: e.message }),
  });

  const a = data?.analysis;
  // the documents list changed: the stored analysis may no longer match
  const outdated = data?.outdated;

  return (
    <div className="mt-4 space-y-4 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Brain className="size-4 text-primary" /> AI understanding of the documents
          </h3>
          <p className="text-xs text-muted-foreground">
            Based only on the files above, not the UNGM notice text.
            {data?.analysed_at &&
              ` Last analysed ${new Date(data.analysed_at.replace(" ", "T") + "Z").toLocaleString()}.`}
          </p>
        </div>
        <Button
          size="sm"
          variant={a && !outdated ? "outline" : "default"}
          className="gap-1.5"
          disabled={!hasDocuments || analyse.isPending}
          onClick={() => analyse.mutate()}
        >
          {analyse.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : a ? (
            <RefreshCw className="size-4" />
          ) : (
            <Brain className="size-4" />
          )}
          {analyse.isPending ? "Reading documents (1–2 min)…" : a ? "Re-analyse" : "Analyse documents"}
        </Button>
      </div>

      {outdated && (
        <p className="rounded-md bg-status-amber-soft px-3 py-2 text-xs text-status-amber">
          Documents were added or removed since this analysis. Re-analyse to include them.
        </p>
      )}

      {a && <AnalysisView a={a} />}

      {hasDocuments && <AskBox aiTenderId={aiTenderId} />}
    </div>
  );
}

function AnalysisView({ a }: { a: DocumentsAnalysis }) {
  return (
    <div className="space-y-3 text-sm">
      {a.summary && <p className="leading-relaxed">{a.summary}</p>}
      {(a.buyer || a.procurement_type) && (
        <p className="text-xs text-muted-foreground">
          {[a.buyer, a.procurement_type].filter(Boolean).join(" · ")}
        </p>
      )}
      <div className="grid gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <Block title="Scope of work" items={a.scope_of_work} />
        <Block title="Eligibility requirements" items={a.eligibility_requirements} />
        {a.items_required.length > 0 && (
          <Section title="Items required">
            <ul className="space-y-1">
              {a.items_required.map((x, i) => (
                <li key={i}>
                  <span className="font-medium">{x.name}</span>
                  {x.quantity && <> · {x.quantity}</>}
                  {x.specification && <span className="text-muted-foreground"> · {x.specification}</span>}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {a.documents_to_submit.length > 0 && (
          <Section title="Documents to submit">
            <ul className="space-y-1">
              {a.documents_to_submit.map((x, i) => (
                <li key={i}>
                  <span className="font-medium">{x.name}</span>
                  {x.description && <span className="text-muted-foreground"> – {x.description}</span>}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {a.evaluation_criteria.length > 0 && (
          <Section title="Evaluation criteria">
            <ul className="space-y-1">
              {a.evaluation_criteria.map((x, i) => (
                <li key={i}>
                  {x.criterion}
                  {x.weight && <span className="font-medium"> · {x.weight}</span>}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {a.key_dates.length > 0 && (
          <Section title="Key dates">
            <ul className="space-y-1">
              {a.key_dates.map((x, i) => (
                <li key={i}>
                  <span className="font-medium">{x.date}</span> – {x.event}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {a.submission_instructions && (
          <Section title="How to submit">
            <p>{a.submission_instructions}</p>
          </Section>
        )}
        <Block title="Commercial terms" items={a.commercial_terms} />
        <Block title="Risks and red flags" items={a.risks_and_red_flags} tone="red" />
        <Block title="Questions to ask the buyer" items={a.clarification_questions} />
      </div>
    </div>
  );
}

function Section({ title, tone, children }: { title: string; tone?: "red" | undefined; children: ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-md border p-3 text-xs",
        tone === "red" && "border-status-red/30 bg-status-red-soft/50",
      )}
    >
      <p className={cn("mb-1.5 flex items-center gap-1 font-semibold", tone === "red" && "text-status-red")}>
        {tone === "red" && <AlertTriangle className="size-3.5" />} {title}
      </p>
      {children}
    </div>
  );
}

function Block({ title, items, tone }: { title: string; items: string[]; tone?: "red" }) {
  if (!items.length) return null;
  return (
    <Section title={title} tone={tone}>
      <ul className="list-disc space-y-1 pl-4">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </Section>
  );
}

function AskBox({ aiTenderId }: { aiTenderId: number }) {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<{ q: string; a: DocumentsAnswer }[]>([]);
  const ask = useMutation({
    mutationFn: (q: string) => askDocuments(aiTenderId, q),
    onSuccess: (a, q) => {
      setHistory((h) => [{ q, a }, ...h]);
      setQuestion("");
    },
    onError: (e: Error) => toast.error("Could not answer", { description: e.message }),
  });
  const submit = () => {
    const q = question.trim();
    if (q.length >= 3 && !ask.isPending) ask.mutate(q);
  };

  return (
    <div className="space-y-2">
      <p className="flex items-center gap-2 text-xs font-semibold">
        <MessageSquareText className="size-3.5 text-primary" /> Ask the documents
      </p>
      <div className="flex gap-2">
        <Textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="e.g. What experience do we need? Is a bid security required?"
          className="min-h-10 text-sm"
          rows={1}
        />
        <Button onClick={submit} disabled={ask.isPending || question.trim().length < 3} className="gap-1.5 self-end">
          {ask.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          Ask
        </Button>
      </div>
      {history.map(({ q, a }, i) => (
        <div key={i} className="space-y-1.5 rounded-md border p-3 text-sm">
          <p className="text-xs font-medium text-muted-foreground">{q}</p>
          <p className="whitespace-pre-line">{a.answer}</p>
          {!a.found_in_documents && (
            <p className="text-xs text-status-amber">Not stated directly in the documents.</p>
          )}
          {a.quotes.map((x, j) => (
            <blockquote key={j} className="border-l-2 pl-2 text-xs text-muted-foreground">
              "{x.quote}" <span className="not-italic">– {x.document}</span>
            </blockquote>
          ))}
        </div>
      ))}
    </div>
  );
}
