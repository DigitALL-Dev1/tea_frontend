/**
 * Gmail chat with a tender's suppliers and partners. See tea_backend/api/tender_mail.py.
 */
import { API_BASE_URL } from "./api-config";
import { getStoredAuth } from "./auth";

const MAIL = `${API_BASE_URL}/api/v1/tender-mail`;

export type MailKind = "supplier" | "partner";

export interface MailAttachment {
  name: string;
  url: string;
  size: number;
  content_type: string;
}

export interface ThreadEmail {
  id: number;
  direction: "out" | "in";
  from_addr: string;
  to_addr: string;
  subject: string | null;
  body: string | null;
  attachments: MailAttachment[];
  created_at: string;
}

/** Extensions the backend accepts as attachments (keep in sync with ATTACH_EXT). */
export const ATTACH_ACCEPT =
  ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp,.zip";
export const MAX_ATTACH_BYTES = 20 * 1024 * 1024;

async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
  const auth = getStoredAuth();
  if (!auth) throw new Error("Not authenticated");
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${auth.token}` },
  });
  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ detail: `Request failed (${response.status})` }));
    throw new Error(
      typeof error.detail === "string" ? error.detail : `Request failed (${response.status})`,
    );
  }
  return (await response.json()) as T;
}

const base = (kind: MailKind, approvedTenderId: number, contactId: number) =>
  `${MAIL}/${kind}/${approvedTenderId}/${contactId}`;

export const getThread = (kind: MailKind, approvedTenderId: number, contactId: number) =>
  call<ThreadEmail[]>(base(kind, approvedTenderId, contactId));

export const sendMail = (
  kind: MailKind,
  approvedTenderId: number,
  contactId: number,
  email: { subject: string; body: string; files: File[] },
) => {
  const fd = new FormData();
  fd.append("subject", email.subject);
  fd.append("body", email.body);
  for (const f of email.files) fd.append("files", f);
  return call<ThreadEmail[]>(`${base(kind, approvedTenderId, contactId)}/send`, {
    method: "POST",
    body: fd,
  });
};

export const syncReplies = (kind: MailKind, approvedTenderId: number, contactId: number) =>
  call<ThreadEmail[]>(`${base(kind, approvedTenderId, contactId)}/sync`, { method: "POST" });

export const attachmentUrl = (a: MailAttachment) => `${API_BASE_URL}${a.url}`;
