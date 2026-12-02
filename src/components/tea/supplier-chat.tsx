/**
 * Supplier email chat: pick a supplier → AI drafts an RFQ email from tender + supplier data →
 * send it (with attachments) from our Gmail → supplier replies show up here.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmailChat } from "@/components/tea/email-chat";
import { draftSupplierEmail, getSuppliers } from "@/services/suppliers";

export function SupplierChat({ approvedTenderId }: { approvedTenderId: number }) {
  const [supplierId, setSupplierId] = useState("");
  const { data: suppliers } = useQuery({ queryKey: ["suppliers"], queryFn: getSuppliers });
  const supplier = suppliers?.find((x) => x.id === Number(supplierId));

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">Supplier</span>
        <Select value={supplierId} onValueChange={setSupplierId}>
          <SelectTrigger className="w-64" aria-label="Select supplier">
            <SelectValue placeholder="Select supplier…" />
          </SelectTrigger>
          <SelectContent>
            {(suppliers ?? []).length === 0 ? (
              <div className="p-2 text-xs text-muted-foreground">No suppliers found</div>
            ) : (
              (suppliers ?? []).map((x) => (
                <SelectItem key={x.id} value={String(x.id)}>
                  {x.name}
                  {x.country ? ` · ${x.country}` : ""}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>

      {supplier && (
        <EmailChat
          key={supplier.id}
          kind="supplier"
          approvedTenderId={approvedTenderId}
          contactId={supplier.id}
          contactName={supplier.name}
          contactEmail={supplier.contact_email}
          aiDraft={async () => {
            const d = await draftSupplierEmail(approvedTenderId, supplier.id);
            return {
              subject: d.subject,
              body: d.body,
              extra: d.products.length > 0 && (
                <ul className="space-y-0.5 rounded-md bg-muted/40 p-2 text-xs">
                  {d.products.map((p, i) => (
                    <li key={i}>
                      <span className="font-medium">{p.name}</span>
                      {p.quantity && <> · {p.quantity}</>}
                      {p.specification && (
                        <span className="text-muted-foreground"> · {p.specification}</span>
                      )}
                    </li>
                  ))}
                </ul>
              ),
            };
          }}
        />
      )}
    </div>
  );
}
