/**
 * The GREEN knowledge base: every CV, certificate, project reference, financial statement,
 * datasheet and org chart a person has uploaded through this app, used to check what the Step 2
 * proposal outline's "needs" are actually covered by. Nothing enters it automatically - every
 * item is a real file a person uploaded.
 */
import { getStoredAuth } from "./auth";
import { API_BASE_URL } from "./api-config";

const API_BASE = `${API_BASE_URL}/api/v1/knowledge-base`;

export interface KnowledgeBaseItem {
  id: number;
  type: string;
  role: string | null;
  code: string | null;
  company: string | null;
  title: string | null;
  annex_ref: string | null;
  summary: string | null;
  has_file: boolean;
}

export interface KnowledgeBaseState {
  items: KnowledgeBaseItem[];
}

async function request<T>(init?: RequestInit, path = ""): Promise<T> {
  const auth = getStoredAuth();
  if (!auth) throw new Error("Not authenticated");

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${auth.token}`,
    },
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(error.detail || "Request failed");
  }
  return (await response.json()) as T;
}

/** Like request(), but leaves Content-Type to the browser (needed for the upload's FormData body). */
async function authFetch<T>(path: string, init: RequestInit): Promise<T> {
  const auth = getStoredAuth();
  if (!auth) throw new Error("Not authenticated");
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${auth.token}` },
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(error.detail || "Request failed");
  }
  return (await response.json()) as T;
}

export function getKnowledgeBase(): Promise<KnowledgeBaseState> {
  return request<KnowledgeBaseState>(undefined, "");
}

/** Closes a gap an outline need found: uploads a file straight into the knowledge base (role for a
 *  CV, code for anything else), so this and every future outline sees it as covered. */
export function uploadKnowledgeBaseItem(
  item: { type: string; role?: string; code?: string; title?: string },
  file: File,
): Promise<KnowledgeBaseState> {
  const form = new FormData();
  form.append("type", item.type);
  form.append("role", item.role ?? "");
  form.append("code", item.code ?? "");
  form.append("title", item.title ?? "");
  form.append("file", file);
  return authFetch("/items", { method: "POST", body: form });
}

/** The item's file as HTML for the proposal editor (Word/PDF/CSV/TXT converted; a picture as an <img>). */
export function getKnowledgeBaseItemHtml(id: number): Promise<{ name: string; html: string }> {
  return request<{ name: string; html: string }>(undefined, `/items/${id}/html`);
}
