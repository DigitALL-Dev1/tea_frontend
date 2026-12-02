/**
 * CEO approvals for S05 (Opt-in & Partners): opt-ins and partner intro emails waiting for
 * the CEO, shown on Bernard's Approvals page. Nothing is opted in or sent by the app itself.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ExternalLink,
  Handshake,
  Loader2,
  Mail,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { emailAction, getCeoApprovals, optinAction } from "@/services/partners";

const KEY = ["optin-partners", "ceo-approvals"];

export function CeoStageApprovals() {
  const qc = useQueryClient();
  const { data, isError, error } = useQuery({
    queryKey: KEY,
    queryFn: getCeoApprovals,
    refetchInterval: 30_000,
  });

  const done = (msg: string) => {
    toast.success(msg);
    void qc.invalidateQueries({ queryKey: ["optin-partners"] });
  };
  const approveOptin = useMutation({
    mutationFn: (id: number) => optinAction(id, "approve"),
    onSuccess: () => done("Opt-in approved"),
    onError: (e: Error) => toast.error(e.message),
  });
  const approveEmail = useMutation({
    mutationFn: (id: number) => emailAction(id, "approve"),
    onSuccess: () => done("Email approved – Kowsalya can now send it"),
    onError: (e: Error) => toast.error(e.message),
  });

  const empty = !data || (data.optins.length === 0 && data.emails.length === 0);

  return (
    <section className="mb-6 space-y-3">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold">
        <Handshake className="size-5 text-primary" /> Opt-in &amp; partner approvals
        {!empty && data && (
          <span className="rounded-full bg-status-red px-2 text-xs font-bold text-white">
            {data.optins.length + data.emails.length}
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
          Nothing waiting. Opt-in requests and partner intro emails appear here when Kowsalya sends
          them for CEO approval.
        </p>
      )}

      {data?.optins.map((o) => (
        <div
          key={`o${o.approved_tender_id}`}
          className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4"
        >
          <UserCheck className="size-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Opt-in request · {o.agency || "UNGM"} · from {o.requested_by}
            </p>
            <p className="font-medium leading-snug">
              {o.reference || o.title || `UNGM Notice ${o.tender_notice_id}`}
            </p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {o.deadline && <span>Deadline: {o.deadline}</span>}
              {o.portal_url ? (
                <a
                  href={o.portal_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  <ExternalLink className="size-3" /> AI-found portal link
                </a>
              ) : (
                <span>No portal link found – ask Kowsalya to add one</span>
              )}
            </p>
            {o.optin_registration_note && (
              <p className="mt-1 flex items-start gap-1.5 text-sm">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-status-yellow" />
                {o.optin_registration_note}
              </p>
            )}
          </div>
          <Button
            className="gap-1.5"
            disabled={approveOptin.isPending}
            onClick={() => approveOptin.mutate(o.approved_tender_id)}
          >
            {approveOptin.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ShieldCheck className="size-4" />
            )}
            Approve opt-in
          </Button>
        </div>
      ))}

      {data?.emails.map((e) => (
        <div key={`e${e.tender_partner_id}`} className="space-y-2 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-start gap-3">
            <Mail className="mt-0.5 size-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Partner intro email · to {e.company}
                {e.country ? ` (${e.country})` : ""} {e.contact_email ? `· ${e.contact_email}` : ""}
              </p>
              <p className="font-medium leading-snug">{e.title}</p>
            </div>
            <Button
              className="gap-1.5"
              disabled={approveEmail.isPending}
              onClick={() => approveEmail.mutate(e.tender_partner_id)}
            >
              {approveEmail.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ShieldCheck className="size-4" />
              )}
              Approve email
            </Button>
          </div>
          <div className="rounded-md bg-muted/40 p-3 text-sm">
            <p className="font-semibold">{e.email_subject}</p>
            <p className="mt-1 whitespace-pre-line">{e.email_body}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
