/**
 * S05 Opt-in & Partners API client.
 * - Partner register:      /api/v1/partners
 * - Per-tender stage:      /api/v1/optin-partners/{approvedTenderId}
 * See tea_backend/api/optin_partners.py.
 */
import { API_BASE_URL } from "./api-config";
import { getStoredAuth } from "./auth";

const PARTNERS = `${API_BASE_URL}/api/v1/partners`;
const STAGE = `${API_BASE_URL}/api/v1/optin-partners`;

async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
  const auth = getStoredAuth();
  if (!auth) throw new Error("Not authenticated");
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${auth.token}`,
    },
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

/** Like `call`, but for multipart/form-data (file uploads) – no JSON Content-Type header. */
async function callForm<T>(url: string, formData: FormData): Promise<T> {
  const auth = getStoredAuth();
  if (!auth) throw new Error("Not authenticated");
  const response = await fetch(url, {
    method: "POST",
    body: formData,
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

/** Turns a relative `/uploads/...` path returned by the backend into a fetchable URL. */
export const fileUrl = (path: string) => `${API_BASE_URL}${path}`;

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

// ==================== Partner register ====================

export interface PartnerInput {
  company: string;
  country: string | null;
  services: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  website: string | null;
  documents: string | null;
  past_work: string | null;
  notes: string | null;
}

export interface Partner extends PartnerInput {
  id: number;
  created_at: string;
  updated_at: string;
  tender_count: number;
}

export const getPartners = () => call<Partner[]>(PARTNERS);
export const createPartner = (p: PartnerInput) => call<Partner>(PARTNERS, json("POST", p));
export const updatePartner = (id: number, p: PartnerInput) =>
  call<Partner>(`${PARTNERS}/${id}`, json("PUT", p));
export const deletePartner = (id: number) =>
  call<{ deleted: number }>(`${PARTNERS}/${id}`, json("DELETE"));

// ==================== Opt-in & Partners stage ====================

export type OptinStatus = "not_started" | "pending_ceo" | "opted_in";
export type PartnerMode = "undecided" | "needed" | "not_needed";
export type EmailStatus = "none" | "draft" | "pending_ceo" | "approved" | "sent";

export interface ChecklistItem {
  name: string;
  status: "missing" | "valid" | "expired";
  expiry: string;
  issuer: string;
  name_correct: boolean;
  signed: boolean;
  translation: "not_needed" | "needed" | "done";
}

export interface TenderPartner {
  id: number;
  partner_id: number;
  company: string;
  country: string | null;
  services: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  website: string | null;
  source_url: string | null;
  ai_score: number | null;
  ai_reason: string | null;
  email_subject: string | null;
  email_body: string | null;
  email_status: EmailStatus;
  email_approved_by: string | null;
  email_approved_at: string | null;
  email_sent_at: string | null;
  checklist: ChecklistItem[];
  confirmed: boolean;
  confirmation_note: string | null;
  confirmation_file_path: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
}

export interface StageState {
  approved_tender_id: number;
  stage: {
    optin_status: OptinStatus;
    portal_url: string | null;
    optin_requested_at: string | null;
    optin_approved_by: string | null;
    optin_approved_at: string | null;
    opted_in_by: string | null;
    opted_in_at: string | null;
    opted_in_screenshot_path: string | null;
    optin_registration_note: string | null;
    partner_mode: PartnerMode;
    partner_not_needed_reason: string | null;
    partner_ai_suggestion: "needed" | "not_needed" | null;
    partner_ai_reason: string | null;
    partner_search_summary: string | null;
    /** background web search: null (never run) | running | done | failed */
    partner_search_status: "running" | "done" | "failed" | null;
    partner_search_error: string | null;
  };
  partners: TenderPartner[];
  is_ceo: boolean;
  optin_done: boolean;
  partner_done: boolean;
  complete: boolean;
  tender_url: string;
  tender_deadline: string | null;
  tender_reference: string | null;
}

export const getStage = (id: number) => call<StageState>(`${STAGE}/${id}`);
export const updateStage = (
  id: number,
  body: Partial<{
    portal_url: string;
    partner_mode: PartnerMode;
    partner_not_needed_reason: string;
  }>,
) => call<StageState>(`${STAGE}/${id}`, json("PUT", body));
export const optinAction = (id: number, action: "request_approval" | "approve" | "mark_opted_in") =>
  call<StageState>(`${STAGE}/${id}/optin/${action}`, json("POST"));
export const uploadOptinScreenshot = (id: number, file: File) => {
  const fd = new FormData();
  fd.append("file", file);
  return callForm<StageState>(`${STAGE}/${id}/optin/screenshot`, fd);
};
export const addTenderPartner = (id: number, partnerId: number) =>
  call<StageState>(`${STAGE}/${id}/partners`, json("POST", { partner_id: partnerId }));
/** Starts the partner web search in the background; poll getStage until it isn't "running". */
export const aiShortlist = (id: number) =>
  call<StageState>(`${STAGE}/${id}/shortlist`, json("POST"));
export const aiPartnerRecommendation = (id: number) =>
  call<StageState>(`${STAGE}/${id}/partner-recommendation`, json("POST"));

export const draftEmail = (tpId: number) =>
  call<StageState>(`${STAGE}/tender-partners/${tpId}/draft-email`, json("POST"));
export const updateTenderPartner = (
  tpId: number,
  body: Partial<{ email_subject: string; email_body: string; checklist: ChecklistItem[] }>,
) => call<StageState>(`${STAGE}/tender-partners/${tpId}`, json("PATCH", body));
export const emailAction = (tpId: number, action: "request_approval" | "approve" | "mark_sent") =>
  call<StageState>(`${STAGE}/tender-partners/${tpId}/email/${action}`, json("POST"));
export const confirmPartner = (tpId: number, confirmationNote: string, file?: File | null) => {
  const fd = new FormData();
  fd.append("confirmation_note", confirmationNote);
  if (file) fd.append("file", file);
  return callForm<StageState>(`${STAGE}/tender-partners/${tpId}/confirm`, fd);
};
export const removeTenderPartner = (tpId: number) =>
  call<StageState>(`${STAGE}/tender-partners/${tpId}`, json("DELETE"));

export interface CeoApprovals {
  optins: {
    approved_tender_id: number;
    title: string | null;
    agency: string | null;
    tender_notice_id: string;
    reference: string | null;
    deadline: string | null;
    portal_url: string | null;
    optin_registration_note: string | null;
    optin_requested_at: string | null;
    requested_by: string;
  }[];
  emails: {
    tender_partner_id: number;
    email_subject: string | null;
    email_body: string | null;
    approved_tender_id: number;
    title: string | null;
    agency: string | null;
    company: string;
    country: string | null;
    contact_email: string | null;
  }[];
}

export const getCeoApprovals = () => call<CeoApprovals>(`${STAGE}/approvals/pending`);
