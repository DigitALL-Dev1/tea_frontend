// Step 6 (Check) and Step 7 (Review) on the proposal editor page.
// Step 6 checks the SAVED proposal: requirement coverage, unsupported claims, company documents
// (expired / missing / too old) and the signature & stamp checklist.
// Step 7: the preparer (Kowsalya) reviews in the editor, then sends it to Technical review (S09);
// a reviewer who did not prepare it approves or returns it from the Approvals page.
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  getProposalCheck,
  getProposalReview,
  startProposalCheck,
  submitForTechnicalReview,
  tickSignature,
  withdrawFromReview,
  type CompanyDocument,
  type ProposalCheckState,
  type ProposalReview,
  type SignatureItem,
} from "@/services/ai-tenders";
import { cn } from "@/lib/utils";

const when = (s: string | null | undefined) => (s ? new Date(s.replace(" ", "T") + "Z").toLocaleString() : "");

export const reviewKey = (id: number) => ["ai-tenders", id, "review"];
const checkKey = (id: number) => ["ai-tenders", id, "proposal-check"];

export function useProposalReview(aiTenderId: number, enabled = true) {
  return useQuery({ queryKey: reviewKey(aiTenderId), queryFn: () => getProposalReview(aiTenderId), enabled });
}

/** Blocking problems found by the check, for the "send to review" confirmation. */
function blockers(c: ProposalCheckState | undefined): string[] {
  if (!c?.check) return ["The proposal hasn't been checked (Step 6)."];
  const out: string[] = [];
  if (c.outdated) out.push("The proposal changed since the last check.");
  const missing = c.check.coverage.filter((x) => x.status === "missing" && x.obligation === "mandatory").length;
  if (missing) out.push(`${missing} mandatory requirement${missing === 1 ? " is" : "s are"} not answered.`);
  if (c.check.unsupported_claims.length) out.push(`${c.check.unsupported_claims.length} unsupported claims.`);
  const bad = c.check.company_documents.filter((d) => DOC_PROBLEM.has(d.status)).length;
  if (bad) out.push(`${bad} company documents missing, expired or too old.`);
  const open = c.check.signature_checklist.filter((i) => !c.signature_done.includes(i.key)).length;
  if (open) out.push(`${open} signatures / stamps not ticked yet.`);
  return out;
}

export function ProposalReviewPanel({
  aiTenderId,
  dirty,
  saveFirst,
}: {
  aiTenderId: number;
  dirty: boolean;
  /** saves the editor content (resolves when saved) */
  saveFirst: () => Promise<void>;
}) {
  const qc = useQueryClient();
  const { data: check } = useQuery({
    queryKey: checkKey(aiTenderId),
    queryFn: () => getProposalCheck(aiTenderId),
    refetchInterval: (q) => (q.state.data?.status === "running" ? 5000 : false),
  });
  const { data: review } = useProposalReview(aiTenderId);

  const run = useMutation({
    mutationFn: async () => {
      if (dirty) await saveFirst();
      return startProposalCheck(aiTenderId);
    },
    onSuccess: (res) => qc.setQueryData(checkKey(aiTenderId), res),
    onError: (e: Error) => toast.error("Could not start the check", { description: e.message }),
  });
  const tick = useMutation({
    mutationFn: ({ key, done }: { key: string; done: boolean }) => tickSignature(aiTenderId, key, done),
    onSuccess: (res) => qc.setQueryData(checkKey(aiTenderId), res),
    onError: (e: Error) => toast.error(e.message),
  });
  const setReview = (r: ProposalReview) => qc.setQueryData(reviewKey(aiTenderId), r);
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const submit = useMutation({
    mutationFn: async () => {
      if (dirty) await saveFirst();
      return submitForTechnicalReview(aiTenderId, note);
    },
    onSuccess: (r) => {
      setReview(r);
      setConfirming(false);
      setNote("");
      toast.success("Sent to Technical review – the editor is locked until it comes back");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const withdraw = useMutation({
    mutationFn: () => withdrawFromReview(aiTenderId),
    onSuccess: (r) => {
      setReview(r);
      toast.success("Taken back – you can edit again");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const status = check?.status;
  const running = run.isPending || status === "running";
  const last = useRef(status);
  useEffect(() => {
    if (last.current === "running" && status === "done") toast.success("Proposal checked");
    if (last.current === "running" && status === "failed") toast.error("Check failed", { description: check?.error ?? undefined });
    last.current = status;
  }, [status, check]);

  const locked = review?.status === "technical_review";
  const problems = blockers(check);

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      {/* ---------- Step 7 status ---------- */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <ClipboardCheck className="size-4 text-primary" /> Check &amp; review
          </h3>
          <ReviewStatusLine review={review} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="gap-1.5" disabled={running || locked} onClick={() => run.mutate()}>
            {running ? <Loader2 className="size-4 animate-spin" /> : check?.check ? <RefreshCw className="size-4" /> : <ShieldCheck className="size-4" />}
            {running ? "Checking (2–3 min)…" : dirty ? "Save & check" : check?.check ? "Re-check" : "Check proposal"}
          </Button>
          {locked ? (
            <Button size="sm" variant="outline" className="gap-1.5" disabled={withdraw.isPending} onClick={() => withdraw.mutate()}>
              <Undo2 className="size-4" /> Take back to edit
            </Button>
          ) : (
            <Button size="sm" className="gap-1.5" disabled={submit.isPending} onClick={() => setConfirming(!confirming)}>
              <Send className="size-4" /> Send to Technical review (S09)
            </Button>
          )}
        </div>
      </div>

      {confirming && !locked && (
        <div className="space-y-2 rounded-md border border-primary/30 bg-primary/5 p-3 text-xs">
          <p className="font-medium">Your review is done and the proposal goes to Technical review. The editor is locked until it comes back.</p>
          {problems.length > 0 && (
            <div className="rounded bg-status-amber-soft px-2 py-1.5 text-status-amber">
              <p className="flex items-center gap-1 font-medium">
                <AlertTriangle className="size-3.5" /> Still open – the reviewer will see these:
              </p>
              <ul className="ml-4 list-disc">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note for the technical reviewer (optional): what to look at, known gaps…"
            className="min-h-16 text-xs"
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button size="sm" className="gap-1.5" disabled={submit.isPending} onClick={() => submit.mutate()}>
              {submit.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              {dirty ? "Save & send" : "Send"}
            </Button>
          </div>
        </div>
      )}

      {status === "failed" && check?.error && (
        <p className="rounded-md bg-status-red-soft px-3 py-2 text-xs text-status-red">Last check failed: {check.error}</p>
      )}

      {/* ---------- Step 6 results ---------- */}
      {check?.check ? (
        <CheckView
          check={check}
          onTick={locked ? undefined : (key, done) => tick.mutate({ key, done })}
        />
      ) : (
        !running && (
          <p className="text-xs text-muted-foreground">
            Step 6 checks the saved proposal: every requirement answered, no unsupported claims, no expired company
            documents, and the signature / stamp checklist.
          </p>
        )
      )}
    </div>
  );
}

function ReviewStatusLine({ review }: { review: ProposalReview | undefined }) {
  if (!review) return null;
  const base = "mt-1 flex flex-wrap items-center gap-1.5 text-xs";
  switch (review.status) {
    case "technical_review":
      return (
        <div className={base}>
          <span className="inline-flex items-center gap-1 rounded-full bg-status-blue-soft px-2 py-0.5 font-medium text-status-blue">
            <Lock className="size-3" /> With Technical review (S09)
          </span>
          <span className="text-muted-foreground">since {when(review.submitted_at)} – editing is locked</span>
        </div>
      );
    case "returned":
      return (
        <div className="mt-1 space-y-1 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-status-amber-soft px-2 py-0.5 font-medium text-status-amber">
            <Undo2 className="size-3" /> Returned by {review.reviewer ?? "the reviewer"} · {when(review.reviewed_at)}
          </span>
          {review.review_note && (
            <p className="whitespace-pre-wrap rounded border-l-2 border-status-amber bg-status-amber-soft/40 px-2 py-1">
              {review.review_note}
            </p>
          )}
        </div>
      );
    case "approved":
      return (
        <div className="mt-1 space-y-1 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-status-green-soft px-2 py-0.5 font-medium text-status-green">
            <CheckCircle2 className="size-3" /> Technical review approved by {review.reviewer ?? "the reviewer"} · {when(review.reviewed_at)}
          </span>
          {review.review_note && <p className="text-muted-foreground">{review.review_note}</p>}
          <p className="text-muted-foreground">Saving a change will need a new technical review.</p>
        </div>
      );
    default:
      return (
        <p className="mt-1 text-xs text-muted-foreground">
          Step 7 · Your review in the editor. When you're done, send it to Technical review.
        </p>
      );
  }
}

// ---------------------------------------------------------------- the four checks

const DOC_PROBLEM = new Set<CompanyDocument["status"]>(["missing", "expired", "expires_before_deadline", "too_old_for_tender"]);
const DOC_LABEL: Record<CompanyDocument["status"], string> = {
  missing: "Missing",
  expired: "Expired",
  expires_before_deadline: "Expires before deadline",
  too_old_for_tender: "Too old for this tender",
  valid: "Valid",
  no_expiry_shown: "No expiry shown",
};
const CLAIM_LABEL = { not_in_library: "Not in library", contradicts_library: "Contradicts library", overstated: "Overstated" };
const KIND_LABEL: Record<SignatureItem["kind"], string> = { signature: "Sign", stamp: "Stamp", initials: "Initial", witness: "Witness" };

export function CheckView({
  check,
  onTick,
}: {
  check: ProposalCheckState;
  /** undefined = read-only checklist */
  onTick?: ((key: string, done: boolean) => void) | undefined;
}) {
  const c = check.check!;
  const [onlyOpen, setOnlyOpen] = useState(true);
  const answered = c.coverage.filter((x) => x.status === "answered").length;
  const missingMandatory = c.coverage.filter((x) => x.status === "missing" && x.obligation === "mandatory").length;
  const docProblems = c.company_documents.filter((d) => DOC_PROBLEM.has(d.status));
  const signOpen = c.signature_checklist.filter((i) => !check.signature_done.includes(i.key)).length;
  const coverage = onlyOpen ? c.coverage.filter((x) => x.status !== "answered") : c.coverage;
  const docs = [...c.company_documents].sort((a, b) => Number(DOC_PROBLEM.has(b.status)) - Number(DOC_PROBLEM.has(a.status)));

  return (
    <div className="text-xs">
      <p className="mb-2 text-muted-foreground">
        Step 6 · Checked {when(check.checked_at)}
        {check.outdated && (
          <span className="ml-1 rounded bg-status-amber-soft px-1.5 py-0.5 text-status-amber">
            the proposal changed since – re-check
          </span>
        )}
      </p>
      <Tabs defaultValue="coverage">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="coverage" className="text-xs">
            Requirements {answered}/{c.coverage.length}
            {missingMandatory > 0 && <Dot n={missingMandatory} />}
          </TabsTrigger>
          <TabsTrigger value="claims" className="text-xs">
            Unsupported claims {c.unsupported_claims.length > 0 && <Dot n={c.unsupported_claims.length} />}
          </TabsTrigger>
          <TabsTrigger value="docs" className="text-xs">
            Company documents {docProblems.length > 0 && <Dot n={docProblems.length} />}
          </TabsTrigger>
          <TabsTrigger value="sign" className="text-xs">
            Signatures &amp; stamps {signOpen > 0 && <Dot n={signOpen} tone="amber" />}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="coverage">
          <label className="mb-1.5 flex items-center gap-1 text-muted-foreground">
            <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} /> only not fully answered
          </label>
          <Scroll>
            {coverage.length === 0 && <Empty>Every requirement is answered.</Empty>}
            {coverage.map((x) => (
              <Row key={x.id}>
                <span className="w-9 shrink-0 text-muted-foreground">{x.id}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{x.requirement}</p>
                  {x.where && <p className="text-muted-foreground">Answered in: {x.where}</p>}
                  {x.note && <p className="text-status-amber">{x.note}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5">
                  <Pill tone={x.status === "answered" ? "green" : x.status === "partly" ? "amber" : "red"}>
                    {x.status === "answered" ? "Answered" : x.status === "partly" ? "Partly" : "Missing"}
                  </Pill>
                  {x.obligation === "mandatory" && <span className="text-[10px] text-muted-foreground">mandatory</span>}
                </div>
              </Row>
            ))}
          </Scroll>
        </TabsContent>

        <TabsContent value="claims">
          <Scroll>
            {c.unsupported_claims.length === 0 && <Empty>Every claim about GREEN is backed by the library.</Empty>}
            {c.unsupported_claims.map((x, i) => (
              <Row key={i}>
                <div className="min-w-0 flex-1">
                  <p className="border-l-2 border-status-red/50 pl-1.5 italic">"{x.quote}"</p>
                  <p className="mt-0.5 text-muted-foreground">
                    {x.section && <span className="font-medium text-foreground">{x.section} · </span>}
                    {x.explanation}
                  </p>
                  {x.fix && <p className="text-status-green">Fix: {x.fix}</p>}
                </div>
                <Pill tone={x.problem === "contradicts_library" ? "red" : "amber"}>{CLAIM_LABEL[x.problem]}</Pill>
              </Row>
            ))}
          </Scroll>
        </TabsContent>

        <TabsContent value="docs">
          <Scroll>
            {docs.length === 0 && <Empty>No dated company documents found.</Empty>}
            {docs.map((d, i) => (
              <Row key={i}>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{d.document}</p>
                  <p className="text-muted-foreground">
                    {[
                      d.period_covered && `Covers ${d.period_covered}`,
                      d.issue_date && `issued ${d.issue_date}`,
                      d.expiry_date && `expires ${d.expiry_date}`,
                      d.library_ref,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {d.tender_requirement && <p className="text-muted-foreground">Tender asks: {d.tender_requirement}</p>}
                  {d.note && <p className={cn(DOC_PROBLEM.has(d.status) && "text-status-amber")}>{d.note}</p>}
                </div>
                <Pill tone={DOC_PROBLEM.has(d.status) ? (d.status === "too_old_for_tender" ? "amber" : "red") : d.status === "valid" ? "green" : "muted"}>
                  {DOC_LABEL[d.status]}
                </Pill>
              </Row>
            ))}
          </Scroll>
        </TabsContent>

        <TabsContent value="sign">
          <Scroll>
            {c.signature_checklist.length === 0 && <Empty>No signatures or stamps found in the forms or rules.</Empty>}
            {c.signature_checklist.map((i) => {
              const done = check.signature_done.includes(i.key);
              return (
                <Row key={i.key}>
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={done}
                    disabled={!onTick}
                    onChange={(e) => onTick?.(i.key, e.target.checked)}
                    aria-label={`${i.what} done`}
                  />
                  <div className={cn("min-w-0 flex-1", done && "text-muted-foreground line-through")}>
                    <p className="font-medium">{i.what}</p>
                    <p className="text-muted-foreground">
                      {i.where}
                      <span className="block break-all text-[10px]">{i.document} · {i.source}</span>
                    </p>
                  </div>
                  <Pill tone={i.kind === "stamp" ? "violet" : "blue"}>{KIND_LABEL[i.kind]}</Pill>
                </Row>
              );
            })}
          </Scroll>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Dot({ n, tone = "red" }: { n: number; tone?: "red" | "amber" }) {
  return (
    <span className={cn("ml-1 rounded-full px-1.5 text-[10px] font-bold text-white", tone === "red" ? "bg-status-red" : "bg-status-amber")}>
      {n}
    </span>
  );
}

function Pill({ tone, children }: { tone: "green" | "amber" | "red" | "blue" | "violet" | "muted"; children: React.ReactNode }) {
  const cls = {
    green: "bg-status-green-soft text-status-green",
    amber: "bg-status-amber-soft text-status-amber",
    red: "bg-status-red-soft text-status-red",
    blue: "bg-status-blue-soft text-status-blue",
    violet: "bg-status-violet-soft text-status-violet",
    muted: "bg-muted text-muted-foreground",
  }[tone];
  return <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium", cls)}>{children}</span>;
}

const Scroll = ({ children }: { children: React.ReactNode }) => (
  <div className="max-h-[28rem] divide-y overflow-auto rounded border">{children}</div>
);
const Row = ({ children }: { children: React.ReactNode }) => <div className="flex items-start gap-2 p-2">{children}</div>;
const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="flex items-center gap-1.5 p-3 text-status-green">
    <CheckCircle2 className="size-4" /> {children}
  </p>
);
