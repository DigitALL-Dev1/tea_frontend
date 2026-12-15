/**
 * S08 Supplier Quotes API client: upload the tender's own BOQ/specs and the supplier price lists
 * sent back for it, the AI matches each tender item to a supplier product, a person confirms or
 * changes each match, then the cost Excel is built for Finance.
 */
import { getStoredAuth } from "./auth";
import { API_BASE_URL } from "./api-config";

const API_BASE = `${API_BASE_URL}/api/v1/ai-tenders`;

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

/** Like request(), but leaves Content-Type to the browser (needed for FormData bodies). */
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

export interface TenderProductItem {
  id: number;
  name: string;
  quantity: number;
  unit: string;
  specification: string;
}

export interface PriceListSummary {
  id: number;
  supplier_name: string;
  name: string;
  size: number;
  uploaded_at: string;
  product_count: number;
  parse_status: "running" | "done" | "failed" | null;
  parse_error: string | null;
}

export interface CatalogProduct {
  id: number;
  price_list_id: number;
  supplier_name: string;
  price_list_name: string;
  price_list_date: string;
  product_name: string;
  spec: string;
  unit: string;
  unit_price: number;
  currency: string;
}

export type MatchVerdict = "exact" | "meets_spec" | "undersized" | "oversized" | "wrong_type" | "no_match";
export type MatchStatus = "ai_suggested" | "confirmed" | "changed" | "rfq";

export interface SupplierMatch {
  item_id: number;
  tender_item: TenderProductItem;
  verdict: MatchVerdict;
  reasoning: string;
  status: MatchStatus;
  supplier_name: string | null;
  price_list_id: number | null;
  price_list_name: string | null;
  price_list_date: string | null;
  product_name: string | null;
  spec: string | null;
  unit: string | null;
  unit_price: number | null;
  currency: string | null;
}

export interface CostLineAdj {
  type: "pct" | "flat";
  value: number;
}

export interface CostSheetParams {
  freight: CostLineAdj;
  taxes_duties: CostLineAdj;
  installation: CostLineAdj;
  contingency: CostLineAdj;
  fx_from: string;
  fx_to: string;
  fx_rate: number;
}

export interface CeoApproval {
  status: "pending" | "approved" | "rejected";
  sent_at: string;
  sent_by: string | null;
  note: string;
  decided_at: string | null;
  decided_by: string | null;
  decision_note: string | null;
}

export interface SupplierQuotesState {
  started: boolean;
  started_at: string | null;
  started_by: string | null;
  tender_products: {
    name: string | null;
    items: TenderProductItem[];
    status: "running" | "done" | "failed" | null;
    error: string | null;
  };
  price_lists: PriceListSummary[];
  catalog: CatalogProduct[];
  matches: SupplierMatch[];
  matches_status: "running" | "done" | "failed" | null;
  matches_error: string | null;
  matched_at: string | null;
  cost_sheet: { built_at: string | null; params: CostSheetParams | null; available: boolean };
  ceo_approval: CeoApproval | null;
}

/** "Move to S08 Supplier quotes": opens the module for this tender (safe to call again). */
export function startSupplierQuotes(id: number): Promise<SupplierQuotesState> {
  return request<SupplierQuotesState>({ method: "POST" }, `/${id}/supplier-quotes/start`);
}

export function getSupplierQuotes(id: number): Promise<SupplierQuotesState> {
  return request<SupplierQuotesState>(undefined, `/${id}/supplier-quotes`);
}

export interface SupplierQuotesListItem {
  ai_tender_id: number;
  title: string | null;
  agency: string | null;
  reference: string | null;
  deadline: string | null;
  started_at: string;
  price_list_count: number;
  matches_status: "running" | "done" | "failed" | null;
  cost_sheet_available: boolean;
  ceo_status: "pending" | "approved" | "rejected" | null;
}

/** Every tender this user has moved into S08 - for the "Supplier Quotes" nav item. */
export function listSupplierQuotes(): Promise<SupplierQuotesListItem[]> {
  return request<SupplierQuotesListItem[]>(undefined, "/supplier-quotes");
}

export function uploadTenderProducts(id: number, file: File): Promise<SupplierQuotesState> {
  const form = new FormData();
  form.append("file", file);
  return authFetch(`/${id}/supplier-quotes/tender-products`, { method: "POST", body: form });
}

export function uploadPriceList(id: number, supplierName: string, file: File): Promise<SupplierQuotesState> {
  const form = new FormData();
  form.append("supplier_name", supplierName);
  form.append("file", file);
  return authFetch(`/${id}/supplier-quotes/price-lists`, { method: "POST", body: form });
}

export function deletePriceList(id: number, priceListId: number): Promise<SupplierQuotesState> {
  return authFetch(`/${id}/supplier-quotes/price-lists/${priceListId}`, { method: "DELETE" });
}

/** The AI matches every tender item to the best product across the price lists uploaded so far. */
export function matchSupplierQuotes(id: number): Promise<SupplierQuotesState> {
  return request<SupplierQuotesState>({ method: "POST" }, `/${id}/supplier-quotes/match`);
}

export interface MatchUpdate {
  supplier_name?: string;
  product_name?: string;
  spec?: string;
  unit?: string;
  unit_price?: number;
  currency?: string;
  price_list_id?: number;
  price_list_name?: string;
  price_list_date?: string;
  rfq?: boolean;
  confirmed?: boolean;
}

export function updateMatch(id: number, itemId: number, update: MatchUpdate): Promise<SupplierQuotesState> {
  return request<SupplierQuotesState>(
    { method: "PUT", body: JSON.stringify(update) },
    `/${id}/supplier-quotes/matches/${itemId}`,
  );
}

export function buildCostSheet(id: number, params: CostSheetParams): Promise<SupplierQuotesState> {
  return request<SupplierQuotesState>(
    { method: "POST", body: JSON.stringify(params) },
    `/${id}/supplier-quotes/cost-sheet`,
  );
}

export async function downloadCostSheet(id: number, fileName: string): Promise<void> {
  const auth = getStoredAuth();
  if (!auth) throw new Error("Not authenticated");
  const res = await fetch(`${API_BASE}/${id}/supplier-quotes/cost-sheet/file`, {
    headers: { Authorization: `Bearer ${auth.token}` },
  });
  if (!res.ok) {
    let detail = `Download failed (${res.status})`;
    try {
      const body = (await res.json()) as { detail?: string };
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      /* not JSON */
    }
    throw new Error(detail);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: `${fileName}.xlsx` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function sendToCeoApproval(id: number, note: string): Promise<SupplierQuotesState> {
  return request<SupplierQuotesState>(
    { method: "POST", body: JSON.stringify({ note }) },
    `/${id}/supplier-quotes/send-to-ceo`,
  );
}

export interface CeoApprovalListItem {
  ai_tender_id: number;
  title: string | null;
  agency: string | null;
  reference: string | null;
  deadline: string | null;
  sent_at: string;
  sent_by: string | null;
  note: string;
}

/** For Bernard's Approvals page: S08 cost sheets waiting for his decision. */
export function listCeoApprovals(): Promise<CeoApprovalListItem[]> {
  return request<CeoApprovalListItem[]>(undefined, "/supplier-quotes/ceo-approvals");
}

export function ceoDecision(id: number, approve: boolean, note: string): Promise<SupplierQuotesState> {
  return request<SupplierQuotesState>(
    { method: "POST", body: JSON.stringify({ approve, note }) },
    `/${id}/supplier-quotes/ceo-decision`,
  );
}
