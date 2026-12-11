/**
 * S05 – "Opt-in & Partners" tab on an approved tender.
 * 1. Opt-in: supplier email chat for the tender.
 * 2. Partner: AI finds local partners online, Gmail chat (with attachments) per partner –
 *    or "Partner not needed".
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  Circle,
  ExternalLink,
  Globe,
  Handshake,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  addTenderPartner,
  aiPartnerRecommendation,
  aiShortlist,
  draftEmail,
  getPartners,
  getStage,
  removeTenderPartner,
  updateStage,
  type StageState,
  type TenderPartner,
} from "@/services/partners";
import { SupplierChat } from "@/components/tea/supplier-chat";
import { EmailChat } from "@/components/tea/email-chat";
import { cn } from "@/lib/utils";

export const stageKey = (id: number) => ["optin-partners", id];

/** Run a stage mutation and put the returned state straight into the cache. */
function useStageMutation<A>(
  approvedId: number,
  fn: (a: A) => Promise<StageState>,
  success?: string | ((a: A) => string | undefined),
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (state, a) => {
      qc.setQueryData(stageKey(approvedId), state);
      void qc.invalidateQueries({ queryKey: ["partners"] });
      // CEO approval lists + Approvals badge
      void qc.invalidateQueries({ queryKey: ["optin-partners", "ceo-approvals"] });
      const msg = typeof success === "function" ? success(a) : success;
      if (msg) toast.success(msg);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function OptinPartnersTab({ approvedTenderId }: { approvedTenderId: number }) {
  const { data, isLoading, error } = useQuery({
    queryKey: stageKey(approvedTenderId),
    queryFn: () => getStage(approvedTenderId),
    // the partner web search runs in the background: check every 5 s until it finishes
    refetchInterval: (q) => (q.state.data?.stage.partner_search_status === "running" ? 5000 : false),
  });

  if (isLoading) return <Skeleton className="h-96" />;
  if (error || !data) {
    return (
      <div className="rounded-md border border-status-red/30 p-4 text-sm">
        Could not load this stage: {(error as Error | null)?.message}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <StageProgress s={data} />
      <div className="grid items-start gap-5 xl:grid-cols-2 [&>*]:min-w-0">
        <OptinSection s={data} />
        <PartnerSection s={data} />
      </div>
    </div>
  );
}

// ==================== Progress ====================

function StageProgress({ s }: { s: StageState }) {
  const partnerLabel =
    s.stage.partner_mode === "not_needed"
      ? "Partner not needed"
      : s.partner_done
        ? "Partner confirmed"
        : "Partner";
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-lg border p-3",
        s.complete ? "border-status-green/40 bg-status-green/5" : "bg-muted/30",
      )}
    >
      <Step done={s.optin_done} label="Opt-in" />
      <span className="h-px w-6 bg-border" />
      <Step done={s.partner_done} label={partnerLabel} />
      <span
        className={cn(
          "ml-auto rounded-full px-2.5 py-1 text-xs font-semibold",
          s.complete ? "bg-status-green text-white" : "bg-muted text-muted-foreground",
        )}
      >
        {s.complete ? "Stage complete" : "In progress"}
      </span>
    </div>
  );
}

function Step({ done, label }: { done: boolean; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-sm font-medium",
        done && "text-status-green",
      )}
    >
      {done ? (
        <CheckCircle2 className="size-4" />
      ) : (
        <Circle className="size-4 text-muted-foreground" />
      )}
      {label}
    </span>
  );
}

// ==================== 1. Opt-in ====================

function OptinSection({ s }: { s: StageState }) {
  const id = s.approved_tender_id;
  const st = s.stage;

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <header>
        <h3 className="flex items-center gap-2 font-display font-bold">
          <UserCheck className="size-4 text-primary" /> 1. Opt-in on the agency portal
        </h3>
        <p className="text-sm text-muted-foreground">
          Some portals (e.g. FAO) need you to click <b>Opt In</b> before you can bid. A person does
          it on the portal; the app tracks it.
        </p>
        {(s.tender_reference || s.tender_deadline) && (
          <p className="mt-1 text-xs text-muted-foreground">
            {[s.tender_reference, s.tender_deadline && `Deadline: ${s.tender_deadline}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        {st.optin_registration_note && (
          <p className="mt-1.5 flex items-start gap-1.5 rounded-md bg-status-yellow/10 p-2 text-xs text-status-yellow">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> AI found: {st.optin_registration_note}
          </p>
        )}
      </header>

      <SupplierChat approvedTenderId={id} />

      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <Ban className="mt-0.5 size-3.5 shrink-0" />
        The app never opts out. Opting out stops agency messages and needs a CEO decision.
      </p>
    </section>
  );
}

// ==================== 2. Partner ====================

function PartnerSection({ s }: { s: StageState }) {
  const id = s.approved_tender_id;
  const mode = s.stage.partner_mode;
  const [reason, setReason] = useState("");
  const [askReason, setAskReason] = useState(false);
  const [pick, setPick] = useState("");
  const anyConfirmed = s.partners.some((p) => p.confirmed);

  const qc = useQueryClient();
  const shortlist = useStageMutation(id, () => aiShortlist(id));
  const searchStatus = s.stage.partner_search_status;
  const searching = shortlist.isPending || searchStatus === "running";
  // tell the user when the background search finishes (only for a status change seen on this page)
  const lastStatus = useRef(searchStatus);
  useEffect(() => {
    if (lastStatus.current === "running" && searchStatus === "done") {
      toast.success("Partner search finished");
      void qc.invalidateQueries({ queryKey: ["partners"] });
    }
    if (lastStatus.current === "running" && searchStatus === "failed") {
      toast.error("Partner search failed", { description: s.stage.partner_search_error ?? undefined });
    }
    lastStatus.current = searchStatus;
  }, [searchStatus, s.stage.partner_search_error, qc]);
  const suggest = useStageMutation(id, () => aiPartnerRecommendation(id), "AI suggestion ready");
  const setMode = useStageMutation(id, (m: "undecided" | "not_needed") =>
    updateStage(id, {
      partner_mode: m,
      partner_not_needed_reason: m === "not_needed" ? reason : "",
    }),
  );
  const add = useStageMutation(
    id,
    (partnerId: number) => addTenderPartner(id, partnerId),
    "Partner added",
  );
  const { data: register } = useQuery({ queryKey: ["partners"], queryFn: getPartners });
  const available = (register ?? []).filter(
    (p) => !s.partners.some((tp) => tp.partner_id === p.id),
  );

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 font-display font-bold">
            <Handshake className="size-4 text-primary" /> 2. Partner (if the tender needs one)
          </h3>
          <p className="text-sm text-muted-foreground">
            Local partner or JV. No partner details go into the bid until the partner confirms in
            writing.
          </p>
        </div>
      </header>

      {mode === "undecided" && (
        <div className="rounded-md border border-dashed p-3 text-sm">
          {s.stage.partner_ai_suggestion ? (
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="flex items-start gap-1.5">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>
                  <span className="font-medium">
                    AI suggests:{" "}
                    {s.stage.partner_ai_suggestion === "needed"
                      ? "Partner needed"
                      : "Partner not needed"}
                  </span>{" "}
                  — {s.stage.partner_ai_reason}
                </span>
              </p>
              {s.stage.partner_ai_suggestion === "not_needed" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setReason(s.stage.partner_ai_reason ?? "");
                    setAskReason(true);
                  }}
                >
                  Use this reason
                </Button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">
                Not sure if this tender needs a partner?
              </span>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                disabled={suggest.isPending}
                onClick={() => suggest.mutate(undefined)}
              >
                {suggest.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Sparkles className="size-4" />
                )}
                AI: is a partner needed?
              </Button>
            </div>
          )}
        </div>
      )}

      {mode === "not_needed" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-status-green/30 bg-status-green/5 p-3 text-sm">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="size-4 text-status-green" />
            Partner not needed – bidding alone
            {s.stage.partner_not_needed_reason && <> ({s.stage.partner_not_needed_reason})</>}
          </span>
          <Button variant="ghost" size="sm" onClick={() => setMode.mutate("undecided")}>
            Undo
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              className="gap-1.5"
              disabled={searching}
              onClick={() => shortlist.mutate(undefined)}
            >
              {searching ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {searching ? "Searching the web (1–3 min)…" : "AI find partners online"}
            </Button>
            <Select
              value={pick}
              onValueChange={(v) => {
                setPick("");
                add.mutate(Number(v));
              }}
            >
              <SelectTrigger className="w-56" aria-label="Add from register">
                <SelectValue placeholder="Add from register…" />
              </SelectTrigger>
              <SelectContent>
                {available.length === 0 ? (
                  <div className="p-2 text-xs text-muted-foreground">
                    No more partners in the register
                  </div>
                ) : (
                  available.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.company}
                      {p.country ? ` · ${p.country}` : ""}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            {!anyConfirmed && (
              <Button variant="outline" onClick={() => setAskReason((v) => !v)}>
                Partner not needed
              </Button>
            )}
            <Button variant="link" asChild className="ml-auto px-0">
              <Link to="/partners">Manage partner register →</Link>
            </Button>
          </div>

          {askReason && (
            <div className="flex flex-wrap gap-2 rounded-md bg-muted/40 p-3">
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Why? e.g. We are registered in this country and bid alone"
                className="min-w-60 flex-1"
              />
              <Button
                onClick={() => {
                  setMode.mutate("not_needed");
                  setAskReason(false);
                }}
              >
                Confirm – bidding alone
              </Button>
            </div>
          )}

          {searchStatus === "failed" && s.stage.partner_search_error && (
            <p className="rounded-md bg-status-red-soft p-2 text-xs text-status-red">
              Last partner search failed: {s.stage.partner_search_error}
            </p>
          )}

          {s.stage.partner_search_summary && (
            <p className="flex items-start gap-1.5 rounded-md bg-primary/5 p-2 text-xs">
              <Search className="mt-0.5 size-3.5 shrink-0 text-primary" />
              {s.stage.partner_search_summary}
            </p>
          )}

          {s.partners.length === 0 ? (
            <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
              No partners on this tender yet. Let the AI find partners online, or add one from the register.
            </p>
          ) : (
            <ul className="space-y-3">
              {s.partners.map((p) => (
                <TenderPartnerCard key={p.id} s={s} p={p} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

const href = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

function ContactLine({ p }: { p: TenderPartner }) {
  if (!p.contact_name && !p.contact_email && !p.contact_phone && !p.website && !p.source_url) return null;
  const link = "inline-flex items-center gap-1 text-primary hover:underline";
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {p.contact_name && (
        <span className="inline-flex items-center gap-1">
          <UserCheck className="size-3" /> {p.contact_name}
        </span>
      )}
      {p.contact_email && (
        <a href={`mailto:${p.contact_email}`} className={cn(link, "break-all")}>
          <Mail className="size-3" /> {p.contact_email}
        </a>
      )}
      {p.contact_phone && (
        <a href={`tel:${p.contact_phone.replace(/[^\d+]/g, "")}`} className={link}>
          <Phone className="size-3" /> {p.contact_phone}
        </a>
      )}
      {p.website && (
        <a href={href(p.website)} target="_blank" rel="noreferrer" className={link}>
          <Globe className="size-3" /> Website
        </a>
      )}
      {p.source_url && p.source_url !== p.website && (
        <a href={href(p.source_url)} target="_blank" rel="noreferrer" className={link}>
          <ExternalLink className="size-3" /> Where found
        </a>
      )}
    </p>
  );
}

function PartnerChat({ s, p }: { s: StageState; p: TenderPartner }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  return (
    <div className="border-t">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium hover:bg-muted/40"
      >
        <Mail className="size-4 text-primary" /> Email chat
        <ChevronDown className={cn("ml-auto size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="px-3 pb-3">
          <EmailChat
            kind="partner"
            approvedTenderId={s.approved_tender_id}
            contactId={p.partner_id}
            contactName={p.company}
            contactEmail={p.contact_email}
            aiDraft={async () => {
              const state = await draftEmail(p.id);
              qc.setQueryData(stageKey(s.approved_tender_id), state);
              const tp = state.partners.find((x) => x.id === p.id);
              return { subject: tp?.email_subject ?? "", body: tp?.email_body ?? "" };
            }}
          />
        </div>
      )}
    </div>
  );
}

function TenderPartnerCard({ s, p }: { s: StageState; p: TenderPartner }) {
  const id = s.approved_tender_id;
  const remove = useStageMutation(id, () => removeTenderPartner(p.id), "Removed from this tender");

  return (
    <li className={cn("rounded-lg border bg-card", p.confirmed && "border-status-green/50")}>
      <div className="flex flex-wrap items-start gap-3 p-3">
        {p.ai_score !== null && (
          <span
            title="AI fit score"
            className={cn(
              "rounded-full px-2 py-0.5 text-sm font-bold tabular-nums",
              p.ai_score >= 70
                ? "bg-status-green/15 text-status-green"
                : p.ai_score >= 40
                  ? "bg-status-yellow/15 text-status-yellow"
                  : "bg-status-red/15 text-status-red",
            )}
          >
            {p.ai_score}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{p.company}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            {p.country && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3" /> {p.country}
              </span>
            )}
            {p.services && <span className="line-clamp-1">{p.services}</span>}
          </p>
          {p.ai_reason && (
            <p className="mt-1 flex items-start gap-1.5 text-sm">
              <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" /> {p.ai_reason}
            </p>
          )}
          <ContactLine p={p} />
        </div>
        {p.confirmed ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-status-green px-2.5 py-1 text-xs font-semibold text-white">
            <CheckCircle2 className="size-3.5" /> Confirmed in writing
          </span>
        ) : (
          <>
            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
              Not confirmed – don't use in bid
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove ${p.company}`}
              className="hover:text-status-red"
              disabled={remove.isPending}
              onClick={() => remove.mutate(undefined)}
            >
              <Trash2 className="size-4" />
            </Button>
          </>
        )}
      </div>

      <PartnerChat s={s} p={p} />
    </li>
  );
}
