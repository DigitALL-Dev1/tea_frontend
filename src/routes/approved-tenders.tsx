import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  ExternalLink,
  FileText,
  Hash,
  Handshake,
  Link2,
  Loader2,
  Mail,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Tag,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/tea/app-shell";
import { useRole } from "@/components/tea/role-context";
import {
  getApprovedTenders,
  refreshApprovedTender,
  type ApprovedTender,
} from "@/services/approved-tenders";
import { moveToAi } from "@/services/ai-tenders";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OptinPartnersTab } from "@/components/tea/optin-partners-tab";

export const Route = createFileRoute("/approved-tenders")({
  validateSearch: (s: Record<string, unknown>): { id?: number | undefined } => ({
    id: typeof s["id"] === "number" ? s["id"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Approved tenders | TEA – GREEN DigitALL" },
      {
        name: "description",
        content: "Tenders approved for bidding, with full UNGM notice details.",
      },
    ],
  }),
  component: ApprovedTendersPage,
});

const QUERY_KEY = ["approved-tenders"];
const AI_QUERY_KEY = ["ai-tenders"];
const SOON_DAYS = 3;

// ==================== Deadline helpers ====================

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Parses UNGM deadlines like "05-Dec-2026 00:00 (GMT 4.30)" into a UTC Date. */
function parseDeadline(s: string | null): Date | null {
  if (!s) return null;
  const m = s.match(
    /^(\d{1,2})-([A-Za-z]{3})-(\d{4})(?:\s+(\d{1,2}):(\d{2}))?(?:\s*\(GMT\s*([+-]?)(\d{1,2})(?:\.(\d{1,2}))?\))?/,
  );
  if (!m) return null;
  const month = MONTHS.indexOf(m[2]!.toLowerCase());
  if (month < 0) return null;
  const local = Date.UTC(Number(m[3]), month, Number(m[1]), Number(m[4] ?? 0), Number(m[5] ?? 0));
  const offsetMin = (Number(m[7] ?? 0) * 60 + Number(m[8] ?? 0)) * (m[6] === "-" ? -1 : 1);
  return new Date(local - offsetMin * 60_000);
}

type Bucket = "open" | "soon" | "closed";
type Tone = "green" | "yellow" | "red" | "muted";

interface DeadlineInfo {
  bucket: Bucket;
  label: string;
  tone: Tone;
  date: Date | null;
}

function deadlineInfo(t: ApprovedTender, now = Date.now()): DeadlineInfo {
  const date = parseDeadline(t.deadline);
  const statusExpired = t.notice_status?.toLowerCase() === "expired";
  if (!date) {
    return statusExpired
      ? { bucket: "closed", label: "Closed", tone: "muted", date }
      : { bucket: "open", label: "No deadline", tone: "muted", date };
  }
  const ms = date.getTime() - now;
  if (ms <= 0 || statusExpired) return { bucket: "closed", label: "Closed", tone: "muted", date };
  const hours = ms / 3_600_000;
  const days = Math.floor(hours / 24);
  if (hours < 24) return { bucket: "soon", label: `${Math.max(1, Math.floor(hours))}h left`, tone: "red", date };
  if (days <= SOON_DAYS) return { bucket: "soon", label: `${days}d left`, tone: "yellow", date };
  return { bucket: "open", label: `${days}d left`, tone: "green", date };
}

const TONE: Record<Tone, string> = {
  green: "bg-status-green/10 text-status-green ring-status-green/20",
  yellow: "bg-status-amber-soft text-status-amber ring-status-amber/25",
  red: "bg-status-red/10 text-status-red ring-status-red/20",
  muted: "bg-muted text-muted-foreground ring-border",
};

function Pill({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const fmtDate = (d: Date) =>
  d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

const AI_LABEL: Record<NonNullable<ApprovedTender["ai_status"]>, string> = {
  queued: "AI queued",
  processing: "AI processing",
  done: "AI done",
  error: "AI error",
};

// ==================== Page ====================

function ApprovedTendersPage() {
  const { username } = useRole();
  const { id } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data, isLoading, error } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: getApprovedTenders,
    enabled: username === "kowsalya",
  });

  const select = (next: number | undefined) => {
    void navigate({ search: { id: next } });
    window.scrollTo({ top: 0 });
  };

  if (username !== "kowsalya") {
    return (
      <div>
        <PageHeader title="Approved Tenders" />
        <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
          This module is available to Kowsalya.
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-10 w-full max-w-md" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <PageHeader title="Approved Tenders" />
        <div className="rounded-xl border border-status-red/30 bg-card p-8 text-center text-sm">
          Could not load approved tenders: {(error as Error).message}
        </div>
      </div>
    );
  }

  const tenders = data ?? [];
  const selected = id === undefined ? undefined : tenders.find((t) => t.id === id);

  if (selected) return <TenderDetail tender={selected} onBack={() => select(undefined)} />;
  return <TenderList tenders={tenders} onOpen={select} />;
}

// ==================== List view ====================

const FILTERS: { key: "all" | Bucket; label: string }[] = [
  { key: "all", label: "All" },
  { key: "open", label: "Open" },
  { key: "soon", label: "Closing soon" },
  { key: "closed", label: "Closed" },
];

function TenderList({ tenders, onOpen }: { tenders: ApprovedTender[]; onOpen: (id: number) => void }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | Bucket>("all");

  const rows = useMemo(() => {
    const now = Date.now();
    const order: Record<Bucket, number> = { soon: 0, open: 1, closed: 2 };
    return tenders
      .map((t) => ({ t, d: deadlineInfo(t, now) }))
      .sort(
        (a, b) =>
          order[a.d.bucket] - order[b.d.bucket] ||
          (a.d.bucket === "closed" ? -1 : 1) *
            ((a.d.date?.getTime() ?? Number.MAX_SAFE_INTEGER) -
              (b.d.date?.getTime() ?? Number.MAX_SAFE_INTEGER)),
      );
  }, [tenders]);

  const counts = useMemo(() => {
    const c = { all: rows.length, open: 0, soon: 0, closed: 0 };
    for (const r of rows) c[r.d.bucket]++;
    return c;
  }, [rows]);

  const q = query.trim().toLowerCase();
  const visible = rows.filter(
    ({ t, d }) =>
      (filter === "all" || d.bucket === filter) &&
      (!q ||
        [t.title, t.agency, t.countries, t.reference, t.tender_notice_id]
          .filter(Boolean)
          .some((v) => v!.toLowerCase().includes(q))),
  );

  return (
    <div>
      <PageHeader
        title="Approved Tenders"
        description={
          tenders.length
            ? `${tenders.length} tender${tenders.length === 1 ? "" : "s"} approved for bidding. Pick one to work on it.`
            : undefined
        }
      />

      {tenders.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-card p-12 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-muted">
            <BadgeCheck className="size-6 text-muted-foreground" />
          </span>
          <p className="mt-1 font-semibold">No approved tenders yet</p>
          <p className="text-sm text-muted-foreground">
            Tenders appear here once Bernard approves your bid request.
          </p>
        </div>
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label="Filter tenders">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.key}
                  onClick={() => setFilter(f.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                    filter === f.key
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {f.label}
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-xs tabular-nums",
                      filter === f.key ? "bg-primary/10 text-primary" : "bg-background/60",
                    )}
                  >
                    {counts[f.key]}
                  </span>
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title, agency, country…"
                className="pl-9"
                aria-label="Search tenders"
              />
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">
              No tenders match this filter.
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Approved tenders">
              {visible.map(({ t, d }) => (
                <li key={t.id}>
                  <TenderCard tender={t} deadline={d} onOpen={() => onOpen(t.id)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function TenderCard({
  tender: t,
  deadline: d,
  onOpen,
}: {
  tender: ApprovedTender;
  deadline: DeadlineInfo;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "group flex h-full w-full flex-col rounded-xl border bg-card p-4 text-left shadow-xs transition-all",
        "hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none",
        d.bucket === "closed" && "opacity-75",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-bold tracking-wide text-primary">
            {t.agency || "UNGM"}
          </span>
          {t.notice_type && (
            <span className="truncate text-xs text-muted-foreground">{t.notice_type}</span>
          )}
        </span>
        <Pill tone={d.tone} className="shrink-0">
          <CalendarClock className="size-3" /> {d.label}
        </Pill>
      </div>

      <h3 className="mt-3 line-clamp-2 font-semibold leading-snug group-hover:text-primary">
        {t.title || `UNGM Notice ${t.tender_notice_id}`}
      </h3>

      <dl className="mt-3 space-y-1.5 text-xs text-muted-foreground">
        {t.countries && (
          <div className="flex items-center gap-1.5">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">{t.countries}</span>
          </div>
        )}
        {d.date && (
          <div className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5 shrink-0" />
            Deadline {fmtDate(d.date)}
          </div>
        )}
        {t.reference && (
          <div className="flex items-center gap-1.5">
            <Hash className="size-3.5 shrink-0" />
            <span className="truncate font-mono">{t.reference}</span>
          </div>
        )}
      </dl>

      <div className="mt-auto flex items-center gap-2 border-t pt-3 text-xs">
        {t.fetch_status === "error" ? (
          <Pill tone="red">
            <AlertTriangle className="size-3" /> Details not loaded
          </Pill>
        ) : t.ai_status ? (
          <Pill tone={t.ai_status === "error" ? "red" : t.ai_status === "done" ? "green" : "yellow"}>
            <Sparkles className="size-3" /> {AI_LABEL[t.ai_status]}
          </Pill>
        ) : (
          <span className="text-muted-foreground">Not started</span>
        )}
        <span className="ml-auto inline-flex items-center gap-0.5 font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          Open <ChevronRight className="size-3.5" />
        </span>
      </div>
    </button>
  );
}

// ==================== Detail view ====================

function Fact({ icon, label, value, mono }: { icon: ReactNode; label: string; value: ReactNode; mono?: boolean }) {
  if (!value) return null;
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className={cn("mt-0.5 text-sm font-medium break-words", mono && "font-mono text-xs")}>{value}</dd>
      </div>
    </div>
  );
}

function Panel({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <span className="text-muted-foreground">{icon}</span> {title}
      </h3>
      {children}
    </section>
  );
}

function TenderDetail({ tender: t, onBack }: { tender: ApprovedTender; onBack: () => void }) {
  const qc = useQueryClient();
  const d = deadlineInfo(t);
  const refresh = useMutation({
    mutationFn: () => refreshApprovedTender(t.id),
    onSuccess: (updated) => {
      if (updated.fetch_status === "ok") toast.success("Tender details updated from UNGM");
      else
        toast.error("Could not fetch from UNGM", { description: updated.fetch_error ?? undefined });
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (e: Error) => toast.error("Refresh failed", { description: e.message }),
  });
  const moveAi = useMutation({
    mutationFn: () => moveToAi(t.id),
    onSuccess: () => {
      toast.success("Moved to AI for processing");
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      void qc.invalidateQueries({ queryKey: AI_QUERY_KEY });
    },
    onError: (e: Error) => toast.error("Could not move to AI", { description: e.message }),
  });

  const hasSidebar = Boolean(t.notes || t.contacts.length || t.links.length || t.unspsc_codes.length);

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" className="-ml-2 gap-1.5 text-muted-foreground" onClick={onBack}>
        <ArrowLeft className="size-4" /> All approved tenders
      </Button>

      <header className="rounded-xl border bg-card p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-bold tracking-wide text-primary">
                {t.agency || "UNGM"}
              </span>
              {t.notice_type && <span className="text-xs text-muted-foreground">{t.notice_type}</span>}
              <Pill tone={d.tone}>
                <CalendarClock className="size-3" /> {d.label}
              </Pill>
              {t.fetch_status === "error" && (
                <Pill tone="red">
                  <AlertTriangle className="size-3" /> Details not loaded
                </Pill>
              )}
            </div>
            <h2 className="font-display text-xl leading-snug font-bold sm:text-2xl">
              {t.title || `UNGM Notice ${t.tender_notice_id}`}
            </h2>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <ShieldCheck className="size-4 text-status-green" />
              Approved by {t.approved_by_full_name || t.approved_by_username}
              {t.approved_at && <> on {new Date(t.approved_at.replace(" ", "T")).toLocaleDateString()}</>}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            {t.ai_tender_id ? (
              <Button variant="secondary" asChild className="gap-1.5">
                <Link to="/ai-tenders">
                  <Sparkles className="size-4" /> {t.ai_status ? AI_LABEL[t.ai_status] : "In AI"}
                </Link>
              </Button>
            ) : (
              <Button
                className="gap-1.5"
                onClick={() => moveAi.mutate()}
                disabled={moveAi.isPending || t.fetch_status !== "ok"}
                title={t.fetch_status !== "ok" ? "Load tender details from UNGM first" : undefined}
              >
                {moveAi.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                Move to AI
              </Button>
            )}
            <Button variant="outline" asChild className="gap-1.5">
              <a href={t.url} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" /> UNGM
              </a>
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => refresh.mutate()}
              disabled={refresh.isPending}
              title="Refresh from UNGM"
              aria-label="Refresh from UNGM"
            >
              <RefreshCw className={cn("size-4", refresh.isPending && "animate-spin")} />
            </Button>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 border-t pt-5 sm:grid-cols-2 lg:grid-cols-3">
          <Fact
            icon={<CalendarClock className="size-4" />}
            label="Deadline"
            value={t.deadline}
          />
          <Fact icon={<CalendarDays className="size-4" />} label="Published" value={t.published} />
          <Fact icon={<MapPin className="size-4" />} label="Beneficiary countries" value={t.countries} />
          <Fact icon={<Hash className="size-4" />} label="Reference" value={t.reference} mono />
          <Fact icon={<FileText className="size-4" />} label="UNGM notice ID" value={t.tender_notice_id} mono />
          <Fact icon={<BadgeCheck className="size-4" />} label="Registration level" value={t.registration_level} />
        </dl>
      </header>

      <Tabs defaultValue="details">
        <TabsList>
          <TabsTrigger value="details" className="gap-1.5">
            <FileText className="size-4" /> Notice details
          </TabsTrigger>
          <TabsTrigger value="optin" className="gap-1.5">
            <Handshake className="size-4" /> Opt-in &amp; Partners
          </TabsTrigger>
        </TabsList>

        <TabsContent value="optin" className="mt-4">
          <div className="rounded-xl border bg-card p-4 sm:p-5">
            <OptinPartnersTab approvedTenderId={t.id} />
          </div>
        </TabsContent>

        <TabsContent value="details" className="mt-4 space-y-4">
          {t.fetch_status === "error" && (
            <div className="flex items-start gap-2 rounded-xl border border-status-red/30 bg-status-red/5 p-3 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-red" />
              Could not load details from UNGM: {t.fetch_error}
            </div>
          )}

          <div className={cn("grid gap-4", hasSidebar && "lg:grid-cols-[minmax(0,1fr)_320px]")}>
            <section className="rounded-xl border bg-card p-4 sm:p-5">
              <h3 className="mb-3 font-display font-bold">Description</h3>
              {t.description ? (
                <div className="max-h-[560px] overflow-y-auto text-sm leading-relaxed whitespace-pre-line text-foreground/90">
                  {t.description}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No description on this notice.</p>
              )}
            </section>

            {hasSidebar && (
              <aside className="space-y-4">
                {t.notes && (
                  <Panel title="Your note to Bernard" icon={<StickyNote className="size-4" />}>
                    <p className="text-sm">{t.notes}</p>
                  </Panel>
                )}

                {t.contacts.length > 0 && (
                  <Panel title="Contacts" icon={<Mail className="size-4" />}>
                    <ul className="space-y-3">
                      {t.contacts.map((c, i) => (
                        <li key={i} className="space-y-0.5 text-sm">
                          {Object.entries(c).map(([k, v]) =>
                            k.toLowerCase().includes("email") ? (
                              <a
                                key={k}
                                href={`mailto:${v}`}
                                className="flex items-center gap-1.5 break-all text-primary hover:underline"
                              >
                                <Mail className="size-3.5 shrink-0" /> {v}
                              </a>
                            ) : (
                              <div key={k}>
                                <span className="text-muted-foreground">{k}: </span>
                                <span className="font-medium">{v}</span>
                              </div>
                            ),
                          )}
                        </li>
                      ))}
                    </ul>
                  </Panel>
                )}

                {t.links.length > 0 && (
                  <Panel title="Links" icon={<Link2 className="size-4" />}>
                    <ul className="space-y-2">
                      {t.links.map((l) => (
                        <li key={l.url}>
                          <a
                            href={l.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-start gap-1.5 text-sm text-primary hover:underline"
                          >
                            <ExternalLink className="mt-0.5 size-3.5 shrink-0" />
                            <span className="break-all">{l.description || l.url}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </Panel>
                )}

                {t.unspsc_codes.length > 0 && (
                  <Panel title="UNSPSC codes" icon={<Tag className="size-4" />}>
                    <ul className="flex flex-wrap gap-1.5">
                      {t.unspsc_codes.map((code) => (
                        <li key={code} className="rounded-md bg-muted px-2 py-0.5 text-xs">
                          {code}
                        </li>
                      ))}
                    </ul>
                  </Panel>
                )}
              </aside>
            )}
          </div>

          {t.fetched_at && (
            <p className="text-right text-xs text-muted-foreground">
              Fetched from UNGM {new Date(t.fetched_at.replace(" ", "T") + "Z").toLocaleString()}
            </p>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
