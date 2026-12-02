/**
 * Gmail conversation with one supplier or partner on a tender: AI-drafted or hand-written first
 * email, follow-ups, and file attachments both ways. Polls the inbox for replies while mounted.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  FileText,
  Loader2,
  Mail,
  Paperclip,
  PenLine,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ATTACH_ACCEPT,
  MAX_ATTACH_BYTES,
  attachmentUrl,
  getThread,
  sendMail,
  syncReplies,
  type MailAttachment,
  type MailKind,
  type ThreadEmail,
} from "@/services/tender-mail";
import { cn } from "@/lib/utils";

const POLL_MS = 30_000;
const when = (s: string) => new Date(`${s.replace(" ", "T")}Z`).toLocaleString();
const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);

export interface AiDraft {
  subject: string;
  body: string;
  /** Shown above the draft, e.g. the products the AI picked. */
  extra?: ReactNode;
}

interface Draft {
  subject: string;
  body: string;
  extra?: ReactNode;
  files: File[];
}

export function EmailChat({
  kind,
  approvedTenderId,
  contactId,
  contactName,
  contactEmail,
  aiDraft,
}: {
  kind: MailKind;
  approvedTenderId: number;
  contactId: number;
  contactName: string;
  contactEmail: string | null;
  aiDraft?: () => Promise<AiDraft>;
}) {
  const qc = useQueryClient();
  const threadKey = ["tender-mail", kind, approvedTenderId, contactId];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [reply, setReply] = useState("");
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const bottom = useRef<HTMLDivElement>(null);

  const { data: thread = [], isLoading } = useQuery({
    queryKey: threadKey,
    queryFn: () => getThread(kind, approvedTenderId, contactId),
  });
  const hasSent = thread.some((m) => m.direction === "out");

  const sync = useMutation({
    mutationFn: () => syncReplies(kind, approvedTenderId, contactId),
    onSuccess: (t) => qc.setQueryData(threadKey, t),
  });
  useEffect(() => {
    if (!hasSent || !contactEmail) return;
    sync.mutate();
    const timer = setInterval(() => sync.mutate(), POLL_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasSent, contactEmail, kind, approvedTenderId, contactId]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [thread.length, draft === null]);

  const ai = useMutation({
    mutationFn: () => aiDraft!(),
    onSuccess: (d) => setDraft({ ...d, files: draft?.files ?? [] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const send = useMutation({
    mutationFn: (email: { subject: string; body: string; files: File[] }) =>
      sendMail(kind, approvedTenderId, contactId, email),
    onSuccess: (t) => {
      qc.setQueryData(threadKey, t);
      setDraft(null);
      setReply("");
      setReplyFiles([]);
      toast.success(`Email sent to ${contactEmail}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const lastSubject = [...thread].reverse().find((m) => m.subject)?.subject ?? "";
  const replySubject = /^re:/i.test(lastSubject) ? lastSubject : `Re: ${lastSubject}`;

  if (!contactEmail) {
    return (
      <p className="flex items-start gap-1.5 rounded-md bg-status-amber-soft p-2.5 text-xs text-status-amber">
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
        No email address for {contactName}. Add one on the Partners page to start a conversation.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Mail className="size-3.5" /> {contactName} · {contactEmail}
        {hasSent && (
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto h-7 gap-1.5 text-xs"
            disabled={sync.isPending}
            onClick={() => sync.mutate()}
          >
            <RefreshCw className={cn("size-3.5", sync.isPending && "animate-spin")} /> Check for replies
          </Button>
        )}
      </div>

      <div className="max-h-[28rem] space-y-3 overflow-y-auto rounded-md bg-muted/30 p-3">
        {isLoading ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        ) : (
          thread.length === 0 &&
          !draft && (
            <div className="flex flex-col items-center gap-2 py-4 text-center text-sm text-muted-foreground">
              No emails yet.
              <div className="flex flex-wrap justify-center gap-2">
                {aiDraft && (
                  <Button size="sm" className="gap-1.5" disabled={ai.isPending} onClick={() => ai.mutate()}>
                    {ai.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                    {ai.isPending ? "Writing email…" : "AI draft email"}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => setDraft({ subject: "", body: "", files: [] })}
                >
                  <PenLine className="size-4" /> Write it myself
                </Button>
              </div>
            </div>
          )
        )}

        {thread.map((m) => (
          <Bubble key={m.id} m={m} />
        ))}

        {draft && (
          <div className="ml-auto max-w-[95%] space-y-2 rounded-lg border border-dashed border-primary bg-background p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-primary">Draft – review before sending</p>
              {aiDraft && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 text-xs"
                  disabled={ai.isPending}
                  onClick={() => ai.mutate()}
                >
                  {ai.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                  {ai.isPending ? "Writing…" : "Redraft with AI"}
                </Button>
              )}
            </div>
            {draft.extra}
            <Input
              value={draft.subject}
              onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
              placeholder="Subject"
              aria-label="Email subject"
            />
            <Textarea
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              placeholder="Write your email…"
              rows={9}
              aria-label="Email body"
            />
            <FileChips files={draft.files} onRemove={(i) => setDraft({ ...draft, files: draft.files.filter((_, j) => j !== i) })} />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <AttachButton files={draft.files} onAdd={(fs) => setDraft({ ...draft, files: fs })} />
              <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => setDraft(null)}>
                <X className="size-4" /> Discard
              </Button>
              <Button
                size="sm"
                className="gap-1.5"
                disabled={send.isPending || !draft.subject.trim() || (!draft.body.trim() && !draft.files.length)}
                onClick={() => send.mutate({ subject: draft.subject, body: draft.body, files: draft.files })}
              >
                {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                Send email
              </Button>
            </div>
          </div>
        )}
        <div ref={bottom} />
      </div>

      {hasSent && (
        <div className="space-y-1.5">
          <FileChips files={replyFiles} onRemove={(i) => setReplyFiles(replyFiles.filter((_, j) => j !== i))} />
          <div className="flex items-end gap-2">
            <Textarea
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder={`Reply to ${contactName}…`}
              rows={2}
              className="flex-1"
              aria-label="Reply"
            />
            <AttachButton files={replyFiles} onAdd={setReplyFiles} iconOnly />
            <Button
              className="gap-1.5"
              disabled={send.isPending || (!reply.trim() && !replyFiles.length)}
              onClick={() => send.mutate({ subject: replySubject, body: reply, files: replyFiles })}
            >
              {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              Send
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function AttachButton({
  files,
  onAdd,
  iconOnly,
}: {
  files: File[];
  onAdd: (files: File[]) => void;
  iconOnly?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        accept={ATTACH_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const next = [...files, ...Array.from(e.target.files ?? [])];
          e.target.value = "";
          if (next.reduce((n, f) => n + f.size, 0) > MAX_ATTACH_BYTES) {
            toast.error("Attachments can be at most 20 MB in total");
            return;
          }
          onAdd(next);
        }}
      />
      <Button
        type="button"
        size={iconOnly ? "icon" : "sm"}
        variant="outline"
        className={cn(!iconOnly && "gap-1.5")}
        onClick={() => input.current?.click()}
        aria-label="Attach files"
        title="Attach documents or pictures"
      >
        <Paperclip className="size-4" />
        {!iconOnly && "Attach"}
      </Button>
    </>
  );
}

function FileChips({ files, onRemove }: { files: File[]; onRemove: (i: number) => void }) {
  if (!files.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {files.map((f, i) => (
        <li
          key={`${f.name}-${i}`}
          className="inline-flex max-w-full items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs"
        >
          <FileText className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">{f.name}</span>
          <span className="shrink-0 text-muted-foreground">{kb(f.size)}</span>
          <button
            type="button"
            className="shrink-0 text-muted-foreground hover:text-status-red"
            onClick={() => onRemove(i)}
            aria-label={`Remove ${f.name}`}
          >
            <X className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Attachment({ a, out }: { a: MailAttachment; out: boolean }) {
  const url = attachmentUrl(a);
  if (a.content_type.startsWith("image/")) {
    return (
      <a href={url} target="_blank" rel="noreferrer" className="block">
        <img src={url} alt={a.name} className="max-h-40 rounded-md border object-cover" />
      </a>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs",
        out ? "bg-primary-foreground/15 hover:bg-primary-foreground/25" : "border bg-muted/40 hover:bg-muted",
      )}
    >
      <FileText className="size-3.5 shrink-0" />
      <span className="truncate">{a.name}</span>
      <span className="shrink-0 opacity-70">{kb(a.size)}</span>
    </a>
  );
}

function Bubble({ m }: { m: ThreadEmail }) {
  const out = m.direction === "out";
  return (
    <div
      className={cn(
        "max-w-[88%] rounded-lg p-3 text-sm",
        out ? "ml-auto bg-primary text-primary-foreground" : "mr-auto border bg-background",
      )}
    >
      {m.subject && <p className="mb-1 text-xs font-semibold opacity-90">{m.subject}</p>}
      {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
      {m.attachments.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {m.attachments.map((a) => (
            <Attachment key={a.url} a={a} out={out} />
          ))}
        </div>
      )}
      <p className={cn("mt-1.5 text-[11px]", out ? "opacity-75" : "text-muted-foreground")}>
        {out ? "Sent" : `From ${m.from_addr}`} · {when(m.created_at)}
      </p>
    </div>
  );
}
