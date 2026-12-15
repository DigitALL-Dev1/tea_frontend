// S08 Supplier Quotes: Kowsalya uploads the tender's own BOQ/specs and the supplier price lists
// sent back for it, the AI matches each tender item to a supplier product, she confirms or changes
// each match, then code builds the cost Excel (qty x unit price, freight, taxes, installation,
// contingency, FX rate shown, every line linked to its source) and sends it to the CEO for approval.
import { useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  FileSpreadsheet,
  HelpCircle,
  Loader2,
  Send,
  Table2,
  Trash2,
  Truck,
  Upload,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  buildCostSheet,
  deletePriceList,
  downloadCostSheet,
  getSupplierQuotes,
  matchSupplierQuotes,
  sendToCeoApproval,
  startSupplierQuotes,
  updateMatch,
  uploadPriceList,
  uploadTenderProducts,
  type CostLineAdj,
  type CostSheetParams,
  type MatchVerdict,
  type SupplierMatch,
  type SupplierQuotesState,
} from "@/services/supplier-quotes";
import { MoveToSubmissionButton } from "@/components/tea/submission-section";

const VERDICT_LABEL: Record<MatchVerdict, string> = {
  exact: "Exact match",
  meets_spec: "Meets spec",
  undersized: "Undersized",
  oversized: "Oversized",
  wrong_type: "Wrong type",
  no_match: "No match",
};

function VerdictBadge({ verdict }: { verdict: MatchVerdict }) {
  const ok = verdict === "exact" || verdict === "meets_spec";
  const Icon = ok ? CheckCircle2 : verdict === "no_match" ? HelpCircle : AlertTriangle;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
      <Icon className="size-3" /> {VERDICT_LABEL[verdict]}
    </span>
  );
}

function money(n: number | null, currency: string | null) {
  if (n == null) return "—";
  return `${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}${currency ? " " + currency : ""}`;
}

export function SupplierQuotesSection({ aiTenderId }: { aiTenderId: number }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const KEY = ["ai-tenders", aiTenderId, "supplier-quotes"];
  const { data } = useQuery({
    queryKey: KEY,
    queryFn: () => getSupplierQuotes(aiTenderId),
    refetchOnWindowFocus: false,
  });

  const goToModule = () =>
    navigate({ to: "/supplier-quotes/$aiTenderId", params: { aiTenderId: String(aiTenderId) } });

  const start = useMutation({
    mutationFn: () => startSupplierQuotes(aiTenderId),
    onSuccess: (s) => {
      qc.setQueryData(KEY, s);
      goToModule();
    },
    onError: (e: Error) => toast.error("Could not open S08 Supplier quotes", { description: e.message }),
  });

  if (!data) return null;

  if (!data.started) {
    return (
      <Button variant="outline" className="gap-1.5" disabled={start.isPending} onClick={() => start.mutate()}>
        {start.isPending ? <Loader2 className="size-4 animate-spin" /> : <Truck className="size-4" />}
        Move to S08 Supplier quotes
      </Button>
    );
  }

  return (
    <Button variant="outline" asChild className="gap-1.5">
      <Link to="/supplier-quotes/$aiTenderId" params={{ aiTenderId: String(aiTenderId) }}>
        <Truck className="size-4" /> Open S08 Supplier Quotes
      </Link>
    </Button>
  );
}

export function SupplierQuotesModule({ aiTenderId }: { aiTenderId: number }) {
  const qc = useQueryClient();
  const queryKey = ["ai-tenders", aiTenderId, "supplier-quotes"];
  const { data } = useQuery({
    queryKey,
    queryFn: () => getSupplierQuotes(aiTenderId),
    refetchOnWindowFocus: false,
  });
  const set = (s: SupplierQuotesState) => qc.setQueryData(queryKey, s);
  const onError = (label: string) => (e: Error) => toast.error(label, { description: e.message });

  const tpInput = useRef<HTMLInputElement>(null);
  const uploadTp = useMutation({
    mutationFn: (file: File) => uploadTenderProducts(aiTenderId, file),
    onSuccess: set,
    onError: onError("Could not upload the BOQ/specs"),
  });

  const [supplierName, setSupplierName] = useState("");
  const plInput = useRef<HTMLInputElement>(null);
  const uploadPl = useMutation({
    mutationFn: (file: File) => uploadPriceList(aiTenderId, supplierName.trim(), file),
    onSuccess: (s) => {
      set(s);
      setSupplierName("");
    },
    onError: onError("Could not upload the price list"),
  });

  const removePl = useMutation({
    mutationFn: (plId: number) => deletePriceList(aiTenderId, plId),
    onSuccess: set,
    onError: onError("Could not remove the price list"),
  });

  const match = useMutation({
    mutationFn: () => matchSupplierQuotes(aiTenderId),
    onSuccess: set,
    onError: onError("Matching failed"),
  });

  if (!data) return null;

  const hasParsedPriceList = data.price_lists.some((p) => p.parse_status === "done");
  const canMatch = data.tender_products.status === "done" && hasParsedPriceList;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Truck className="size-4" /> S08 Supplier Quotes
        </CardTitle>
        <CardDescription>
          Match the tender's own bill of quantities to supplier price lists, confirm each match, then
          build the cost Excel for Finance - no margin, no selling price yet.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 text-sm">
        {/* 1. Inputs */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 rounded-md border p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Tender products (BOQ / specs)
            </p>
            <input
              ref={tpInput}
              type="file"
              accept=".xlsx,.xlsm,.xls,.pdf,.docx"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) uploadTp.mutate(file);
              }}
            />
            {data.tender_products.name && (
              <p className="flex items-center gap-1.5 text-xs">
                <FileSpreadsheet className="size-3.5 shrink-0" />
                <span className="truncate">{data.tender_products.name}</span>
                {data.tender_products.status === "done" && (
                  <span className="text-muted-foreground">({data.tender_products.items.length} items)</span>
                )}
              </p>
            )}
            {data.tender_products.status === "failed" && (
              <p className="text-xs text-status-red">{data.tender_products.error}</p>
            )}
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              disabled={uploadTp.isPending}
              onClick={() => tpInput.current?.click()}
            >
              {uploadTp.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
              {data.tender_products.name ? "Replace file" : "Upload file"}
            </Button>
          </div>

          <div className="space-y-2 rounded-md border p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Supplier price lists
            </p>
            {data.price_lists.length > 0 && (
              <ul className="space-y-1">
                {data.price_lists.map((p) => (
                  <li key={p.id} className="flex items-center gap-1.5 text-xs">
                    <FileSpreadsheet className="size-3.5 shrink-0" />
                    <span className="truncate font-medium">{p.supplier_name}</span>
                    <span className="truncate text-muted-foreground">{p.name}</span>
                    {p.parse_status === "done" && (
                      <span className="shrink-0 text-muted-foreground">({p.product_count})</span>
                    )}
                    {p.parse_status === "running" && <Loader2 className="size-3 shrink-0 animate-spin" />}
                    {p.parse_status === "failed" && (
                      <span className="shrink-0 text-status-red" title={p.parse_error ?? undefined}>
                        failed
                      </span>
                    )}
                    <button
                      type="button"
                      className="ml-auto shrink-0 rounded-full p-0.5 hover:bg-foreground/10"
                      title="Remove"
                      onClick={() => removePl.mutate(p.id)}
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center gap-1.5">
              <Input
                placeholder="Supplier name"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                className="h-8 text-xs"
              />
              <input
                ref={plInput}
                type="file"
                accept=".xlsx,.xlsm,.xls,.pdf,.docx"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) uploadPl.mutate(file);
                }}
              />
              <Button
                size="sm"
                variant="outline"
                className="shrink-0 gap-1.5"
                disabled={uploadPl.isPending || !supplierName.trim()}
                onClick={() => plInput.current?.click()}
              >
                {uploadPl.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                Upload
              </Button>
            </div>
          </div>
        </div>

        {/* 2 + 3. Match + review */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Button size="sm" className="gap-1.5" disabled={!canMatch || match.isPending} onClick={() => match.mutate()}>
              {match.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Table2 className="size-3.5" />}
              {data.matches.length ? "Re-run matching" : "Run matching"}
            </Button>
            {!canMatch && (
              <span className="text-xs text-muted-foreground">
                Upload the BOQ/specs and at least one price list first.
              </span>
            )}
            {data.matches_status === "failed" && <span className="text-xs text-status-red">{data.matches_error}</span>}
          </div>

          {data.matches.length > 0 && (
            <MatchTable aiTenderId={aiTenderId} data={data} onUpdated={set} />
          )}
        </div>

        {/* 4. Cost sheet */}
        {data.matches.length > 0 && <CostSheetBuilder aiTenderId={aiTenderId} data={data} onBuilt={set} />}

        {/* 5. Send to CEO for approval */}
        {data.cost_sheet.available && <SendToCeoBox aiTenderId={aiTenderId} data={data} onUpdated={set} />}

        {/* 6. Move to submission, once the CEO has approved */}
        {data.cost_sheet.available && (
          <MoveToSubmissionButton aiTenderId={aiTenderId} ceoApproved={data.ceo_approval?.status === "approved"} />
        )}
      </CardContent>
    </Card>
  );
}

function MatchTable({
  aiTenderId,
  data,
  onUpdated,
}: {
  aiTenderId: number;
  data: SupplierQuotesState;
  onUpdated: (s: SupplierQuotesState) => void;
}) {
  const confirm = useMutation({
    mutationFn: (itemId: number) => updateMatch(aiTenderId, itemId, { confirmed: true }),
    onSuccess: onUpdated,
    onError: (e: Error) => toast.error("Could not confirm", { description: e.message }),
  });
  const rfq = useMutation({
    mutationFn: (itemId: number) => updateMatch(aiTenderId, itemId, { rfq: true }),
    onSuccess: onUpdated,
    onError: (e: Error) => toast.error("Could not mark as RFQ", { description: e.message }),
  });
  const change = useMutation({
    mutationFn: ({ itemId, catalogId }: { itemId: number; catalogId: number }) => {
      const c = data.catalog.find((c) => c.id === catalogId);
      if (!c) throw new Error("Product not found");
      return updateMatch(aiTenderId, itemId, {
        supplier_name: c.supplier_name,
        product_name: c.product_name,
        spec: c.spec,
        unit: c.unit,
        unit_price: c.unit_price,
        currency: c.currency,
        price_list_id: c.price_list_id,
        price_list_name: c.price_list_name,
        price_list_date: c.price_list_date,
      });
    },
    onSuccess: onUpdated,
    onError: (e: Error) => toast.error("Could not change the match", { description: e.message }),
  });

  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Tender item</TableHead>
            <TableHead>Supplier match</TableHead>
            <TableHead>Match</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.matches.map((m: SupplierMatch) => (
            <TableRow key={m.item_id}>
              <TableCell className="align-top">
                <p className="font-medium">
                  {m.tender_item.name} × {m.tender_item.quantity} {m.tender_item.unit}
                </p>
                <p className="text-xs text-muted-foreground">{m.tender_item.specification}</p>
              </TableCell>
              <TableCell className="align-top">
                {m.supplier_name ? (
                  <>
                    <p>
                      {m.supplier_name} — {m.product_name}{" "}
                      <span className="text-muted-foreground">{money(m.unit_price, m.currency)}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">{m.spec}</p>
                  </>
                ) : (
                  <span className="text-muted-foreground">No match{m.status === "rfq" ? " – sent as RFQ" : ""}</span>
                )}
                <p className="mt-0.5 text-xs italic text-muted-foreground">{m.reasoning}</p>
              </TableCell>
              <TableCell className="align-top">
                <VerdictBadge verdict={m.verdict} />
                {m.status !== "ai_suggested" && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {m.status === "confirmed" ? "Confirmed" : m.status === "changed" ? "Changed" : "Marked RFQ"}
                  </p>
                )}
              </TableCell>
              <TableCell className="align-top">
                <div className="flex flex-col items-end gap-1.5">
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      disabled={confirm.isPending || !m.supplier_name}
                      onClick={() => confirm.mutate(m.item_id)}
                    >
                      Confirm
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      disabled={rfq.isPending || m.status === "rfq"}
                      onClick={() => rfq.mutate(m.item_id)}
                    >
                      RFQ
                    </Button>
                  </div>
                  <Select
                    onValueChange={(v) => change.mutate({ itemId: m.item_id, catalogId: Number(v) })}
                  >
                    <SelectTrigger className="h-7 w-44 text-xs">
                      <SelectValue placeholder="Change match…" />
                    </SelectTrigger>
                    <SelectContent>
                      {data.catalog.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.supplier_name} — {c.product_name} ({money(c.unit_price, c.currency)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const DEFAULT_ADJ: CostLineAdj = { type: "pct", value: 0 };

function CostSheetBuilder({
  aiTenderId,
  data,
  onBuilt,
}: {
  aiTenderId: number;
  data: SupplierQuotesState;
  onBuilt: (s: SupplierQuotesState) => void;
}) {
  const saved = data.cost_sheet.params;
  const [freight, setFreight] = useState<CostLineAdj>(saved?.freight ?? DEFAULT_ADJ);
  const [taxes, setTaxes] = useState<CostLineAdj>(saved?.taxes_duties ?? DEFAULT_ADJ);
  const [installation, setInstallation] = useState<CostLineAdj>(saved?.installation ?? { type: "flat", value: 0 });
  const [contingency, setContingency] = useState<CostLineAdj>(saved?.contingency ?? DEFAULT_ADJ);
  const [fxFrom, setFxFrom] = useState(saved?.fx_from ?? "");
  const [fxTo, setFxTo] = useState(saved?.fx_to ?? "");
  const [fxRate, setFxRate] = useState(saved?.fx_rate ?? 1);

  const build = useMutation({
    mutationFn: () => {
      const params: CostSheetParams = {
        freight, taxes_duties: taxes, installation, contingency,
        fx_from: fxFrom.trim(), fx_to: fxTo.trim(), fx_rate: fxRate || 1,
      };
      return buildCostSheet(aiTenderId, params);
    },
    onSuccess: (s) => {
      onBuilt(s);
      toast.success("Cost sheet built");
    },
    onError: (e: Error) => toast.error("Could not build the cost sheet", { description: e.message }),
  });

  const download = useMutation({
    mutationFn: () => downloadCostSheet(aiTenderId, `tender_${aiTenderId}_cost_sheet`),
    onError: (e: Error) => toast.error("Download failed", { description: e.message }),
  });

  const AdjRow = ({
    label,
    value,
    onChange,
  }: {
    label: string;
    value: CostLineAdj;
    onChange: (v: CostLineAdj) => void;
  }) => (
    <div className="flex items-center gap-2">
      <Label className="w-28 shrink-0 text-xs">{label}</Label>
      <Select value={value.type} onValueChange={(t) => onChange({ ...value, type: t as "pct" | "flat" })}>
        <SelectTrigger className="h-8 w-20 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="pct">%</SelectItem>
          <SelectItem value="flat">flat</SelectItem>
        </SelectContent>
      </Select>
      <Input
        type="number"
        className="h-8 w-28 text-xs"
        value={value.value}
        onChange={(e) => onChange({ ...value, value: Number(e.target.value) })}
      />
    </div>
  );

  return (
    <div className="space-y-3 rounded-md border p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Cost sheet - no margin, no selling price
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <AdjRow label="Freight" value={freight} onChange={setFreight} />
        <AdjRow label="Taxes & duties" value={taxes} onChange={setTaxes} />
        <AdjRow label="Installation" value={installation} onChange={setInstallation} />
        <AdjRow label="Contingency" value={contingency} onChange={setContingency} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Label className="text-xs">FX rate</Label>
        <Input placeholder="USD" className="h-8 w-16 text-xs" value={fxFrom} onChange={(e) => setFxFrom(e.target.value)} />
        <ChevronRight className="size-3.5 text-muted-foreground" />
        <Input placeholder="PGK" className="h-8 w-16 text-xs" value={fxTo} onChange={(e) => setFxTo(e.target.value)} />
        <span className="text-xs text-muted-foreground">rate</span>
        <Input
          type="number"
          step="0.0001"
          className="h-8 w-24 text-xs"
          value={fxRate}
          onChange={(e) => setFxRate(Number(e.target.value))}
        />
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" className="gap-1.5" disabled={build.isPending} onClick={() => build.mutate()}>
          {build.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <FileSpreadsheet className="size-3.5" />}
          Build cost Excel
        </Button>
        {data.cost_sheet.available && (
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            disabled={download.isPending}
            onClick={() => download.mutate()}
          >
            {download.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <FileSpreadsheet className="size-3.5" />}
            Download
          </Button>
        )}
        {data.cost_sheet.built_at && (
          <span className="text-xs text-muted-foreground">
            Built {new Date(data.cost_sheet.built_at.replace(" ", "T") + "Z").toLocaleString()}
          </span>
        )}
      </div>
    </div>
  );
}

function SendToCeoBox({
  aiTenderId,
  data,
  onUpdated,
}: {
  aiTenderId: number;
  data: SupplierQuotesState;
  onUpdated: (s: SupplierQuotesState) => void;
}) {
  const [note, setNote] = useState("");
  const send = useMutation({
    mutationFn: () => sendToCeoApproval(aiTenderId, note.trim()),
    onSuccess: (s) => {
      onUpdated(s);
      setNote("");
      toast.success("Sent to the CEO for approval");
    },
    onError: (e: Error) => toast.error("Could not send for approval", { description: e.message }),
  });

  const approval = data.ceo_approval;

  if (approval?.status === "pending") {
    return (
      <div className="space-y-1 rounded-md border p-3 text-xs">
        <p className="flex items-center gap-1.5 font-medium">
          <Send className="size-3.5" /> Waiting for the CEO's approval
          <span className="font-normal text-muted-foreground">
            · sent {new Date(approval.sent_at.replace(" ", "T") + "Z").toLocaleString()}
          </span>
        </p>
        {approval.note && <p className="text-muted-foreground">{approval.note}</p>}
      </div>
    );
  }

  if (approval?.status === "approved") {
    return (
      <div className="space-y-1 rounded-md border p-3 text-xs">
        <p className="flex items-center gap-1.5 font-medium">
          <CheckCircle2 className="size-3.5 text-status-green" /> Approved by {approval.decided_by}
          <span className="font-normal text-muted-foreground">
            · {new Date((approval.decided_at ?? approval.sent_at).replace(" ", "T") + "Z").toLocaleString()}
          </span>
        </p>
        {approval.decision_note && <p className="text-muted-foreground">{approval.decision_note}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-md border p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Send to CEO for approval
      </p>
      {approval?.status === "rejected" && (
        <p className="flex items-start gap-1.5 text-xs text-status-red">
          <XCircle className="mt-0.5 size-3.5 shrink-0" />
          Rejected by {approval.decided_by}
          {approval.decision_note ? `: ${approval.decision_note}` : ""} - make changes and resend.
        </p>
      )}
      <Textarea
        placeholder="Notes for the CEO (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="min-h-16 text-xs"
      />
      <Button size="sm" className="gap-1.5" disabled={send.isPending} onClick={() => send.mutate()}>
        {send.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
        {approval?.status === "rejected" ? "Resend to CEO approval" : "Send to CEO approval"}
      </Button>
    </div>
  );
}
