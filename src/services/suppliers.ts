/**
 * Dummy Suppliers API client. See tea_backend/api/suppliers.py.
 */
import { API_BASE_URL } from "./api-config";
import { getStoredAuth } from "./auth";

const SUPPLIERS = `${API_BASE_URL}/api/v1/suppliers`;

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

export interface Supplier {
  id: number;
  name: string;
  country: string;
  category: string;
  contact_email: string;
  rating: number;
}

export const getSuppliers = () => call<Supplier[]>(SUPPLIERS);

export interface SupplierEmailDraft {
  products: { name: string; quantity: string; specification: string }[];
  subject: string;
  body: string;
}

export const draftSupplierEmail = (approvedTenderId: number, supplierId: number) =>
  call<SupplierEmailDraft>(`${SUPPLIERS}/draft-email/${approvedTenderId}`, {
    method: "POST",
    body: JSON.stringify({ supplier_id: supplierId }),
  });
