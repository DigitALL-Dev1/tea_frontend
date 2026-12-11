/**
 * Tender documents step (AI processing): solicitation files pulled from the UNGM notice's
 * Documents tab, plus files the user uploads. Their text is extracted for the AI.
 */
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  FilePlus2,
  FolderOpen,
  Globe,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DocTypeBadge, DocumentsInsight } from "@/components/tea/documents-insight";
import { DocumentPreview } from "@/components/tea/document-preview";
import {
  DOC_ACCEPT,
  MAX_DOC_BYTES,
  deleteTenderDocument,
  downloadTenderDocument,
  fetchUngmDocuments,
  canAddToEditor,
  confirmDocuments,
  setDocumentIncluded,
  getDocumentHtml,
  getTenderDocuments,
  uploadTenderDocuments,
  type TenderDocument,
} from "@/services/ai-tenders";
import { cn } from "@/lib/utils";

function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function TenderDocuments({
  aiTenderId,
  noticeDeadline,
  onInsert,
}: {
  aiTenderId: number;
  /** deadline on the UNGM notice, shown when the documents don't state one */
  noticeDeadline?: string | null | undefined;
  /** put HTML into the proposal editor */
  onInsert?: ((html: string) => void) | undefined;
}) {
  const qc = useQueryClient();
  const key = ["ai-tenders", aiTenderId, "documents"];
  const inputRef = useRef<HTMLInputElement>(null);
  const autoFetched = useRef(false);
  const [dragging, setDragging] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: () => getTenderDocuments(aiTenderId),
  });
  const docCount = data?.documents.length;
  useEffect(() => {
    if (docCount !== undefined) {
      void qc.invalidateQueries({ queryKey: ["ai-tenders", aiTenderId, "documents-analysis"] });
    }
  }, [docCount, aiTenderId, qc]);

  const fetchUngm = useMutation({
    mutationFn: () => fetchUngmDocuments(aiTenderId),
    onSuccess: (res) => {
      qc.setQueryData(key, res);
      if (res.failed.length) {
        toast.warning("Some UNGM documents could not be downloaded", {
          description: res.failed.join(", "),
        });
      } else if (!autoFetched.current || res.added > 0) {
        toast.success(
          res.added > 0
            ? `${res.added} document${res.added === 1 ? "" : "s"} downloaded from UNGM`
            : "No new documents on UNGM",
        );
      }
    },
    onError: (e: Error) => toast.error("Could not get documents from UNGM", { description: e.message }),
  });

  // First visit: pull the UNGM documents automatically.
  useEffect(() => {
    if (data && !data.ungm_checked_at && !autoFetched.current) {
      autoFetched.current = true;
      fetchUngm.mutate();
    }
  }, [data, fetchUngm]);

  const upload = useMutation({
    mutationFn: (files: File[]) => uploadTenderDocuments(aiTenderId, files),
    onSuccess: (res, files) => {
      qc.setQueryData(key, res);
      toast.success(`${files.length} document${files.length === 1 ? "" : "s"} uploaded`);
    },
    onError: (e: Error) => toast.error("Upload failed", { description: e.message }),
  });

  const remove = useMutation({
    mutationFn: (doc: TenderDocument) => deleteTenderDocument(aiTenderId, doc.id),
    onSuccess: (res) => qc.setQueryData(key, res),
    onError: (e: Error) => toast.error("Could not delete", { description: e.message }),
  });

  // Step 3: tick Include / Skip, then confirm the list for the next steps
  const include = useMutation({
    mutationFn: ({ doc, included }: { doc: TenderDocument; included: boolean }) =>
      setDocumentIncluded(aiTenderId, doc.id, included),
    onSuccess: (res) => qc.setQueryData(key, res),
    onError: (e: Error) => toast.error("Could not change the file", { description: e.message }),
  });
  const confirm = useMutation({
    mutationFn: () => confirmDocuments(aiTenderId),
    onSuccess: (res) => {
      qc.setQueryData(key, res);
      // the server starts the Tender Brief pipeline right away; pick up its "running" status
      void qc.invalidateQueries({ queryKey: ["ai-tenders", aiTenderId, "documents-analysis"] });
      toast.success("File list confirmed – reading the documents…");
    },
    onError: (e: Error) => toast.error("Could not confirm the files", { description: e.message }),
  });

  const addFiles = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    const tooBig = files.filter((f) => f.size > MAX_DOC_BYTES);
    if (tooBig.length) {
      toast.error("Files must be 50 MB or smaller", { description: tooBig.map((f) => f.name).join(", ") });
      return;
    }
    upload.mutate(files);
  };

  const docs = data?.documents ?? [];
  const busy = fetchUngm.isPending || upload.isPending;

  // Put document contents into the proposal editor as they are (converted on the server, no AI).
  const [adding, setAdding] = useState<number | "all" | null>(null);
  const addToProposal = async (list: TenderDocument[], which: number | "all") => {
    if (!onInsert || adding !== null) return;
    setAdding(which);
    const parts: string[] = [];
    const failed: string[] = [];
    for (const d of list) {
      try {
        const res = await getDocumentHtml(aiTenderId, d.id);
        parts.push(`<h2>${escapeHtml(d.name)}</h2>${res.html}`);
      } catch (e) {
        failed.push(`${d.name}: ${(e as Error).message}`);
      }
    }
    setAdding(null);
    if (parts.length) onInsert(parts.join(""));
    if (failed.length) toast.error("Some documents could not be added", { description: failed.join("; ") });
  };
  const addable = docs.filter((d) => d.included && canAddToEditor(d.name));
  const includedCount = docs.filter((d) => d.included).length;
  const [previewing, setPreviewing] = useState<TenderDocument | null>(null);
  const confirmation = data?.confirmation;

  return (
    <section
      className={cn(
        "rounded-lg border bg-card p-4 transition-colors",
        dragging && "border-primary bg-primary/5",
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        addFiles(e.dataTransfer.files);
      }}
      aria-label="Tender documents"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-semibold">
            <FolderOpen className="size-4 text-primary" /> Tender documents
          </h2>
          <p className="text-xs text-muted-foreground">
            Files from the UNGM notice and your own uploads. The AI reads them when it writes the proposal.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {onInsert && addable.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={adding !== null}
              onClick={() => void addToProposal(addable, "all")}
              title="Insert the content of every document at the end of the proposal (no AI)"
            >
              {adding === "all" ? <Loader2 className="size-4 animate-spin" /> : <FilePlus2 className="size-4" />}
              Add all to proposal
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={busy}
            onClick={() => fetchUngm.mutate()}
          >
            {fetchUngm.isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            {fetchUngm.isPending ? "Checking UNGM…" : "Get from UNGM"}
          </Button>
          <Button size="sm" className="gap-1.5" disabled={busy} onClick={() => inputRef.current?.click()}>
            {upload.isPending ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
            Upload
          </Button>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={DOC_ACCEPT}
            className="hidden"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      <div className="mt-3">
        {isLoading ? (
          <p className="text-xs text-muted-foreground">Loading documents…</p>
        ) : docs.length === 0 ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center gap-1 rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground hover:bg-muted/40"
          >
            <Upload className="size-5" />
            {fetchUngm.isPending ? (
              "Looking for documents on the UNGM notice…"
            ) : data?.ungm_checked_at ? (
              <>
                <span className="font-medium text-foreground">
                  This UNGM notice has no documents attached.
                </span>
                <span className="text-xs">
                  Some agencies (e.g. UNICEF) share them only on their own e-submission portal after you
                  opt in. Download them there, then drop them here or click to upload.
                </span>
              </>
            ) : (
              "Drop files here or click to upload."
            )}
          </button>
        ) : (
          <>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 px-3 py-2 text-xs">
            <span>
              <span className="font-semibold">Step 3 · Confirm files</span>
              <span className="text-muted-foreground">
                {" "}
                – tick the files to use for the proposal; {includedCount} of {docs.length} included.
              </span>
            </span>
            {confirmation?.confirmed ? (
              <span className="inline-flex items-center gap-1 font-medium text-status-green">
                <CheckCircle2 className="size-3.5" /> Confirmed
                {confirmation.confirmed_by ? ` by ${confirmation.confirmed_by}` : ""}
              </span>
            ) : (
              <Button
                size="sm"
                className="h-7 gap-1.5"
                disabled={confirm.isPending || include.isPending || includedCount === 0}
                onClick={() => confirm.mutate()}
              >
                {confirm.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                {confirmation?.confirmed_at ? "Confirm changes" : `Confirm ${includedCount} file${includedCount === 1 ? "" : "s"}`}
              </Button>
            )}
          </div>
          <ul className="divide-y rounded-md border">
            {docs.map((d) => (
              <li key={d.id} className={cn("flex items-center gap-3 px-3 py-2", !d.included && "bg-muted/30")}>
                <Checkbox
                  checked={d.included}
                  disabled={include.isPending}
                  onCheckedChange={(v) => include.mutate({ doc: d, included: v === true })}
                  aria-label={`${d.included ? "Skip" : "Include"} ${d.name}`}
                  title={d.included ? "Included – untick to skip this file" : "Skipped – tick to include"}
                />
                <FileText className={cn("size-4 shrink-0 text-primary", !d.included && "opacity-40")} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-center gap-2 text-sm font-medium">
                    <span className={cn("truncate", !d.included && "text-muted-foreground line-through")} title={d.name}>
                      {d.name}
                    </span>
                    {d.doc_type && <DocTypeBadge type={d.doc_type} />}
                    {!d.included && <span className="text-xs font-normal text-muted-foreground">Skipped</span>}
                  </p>
                  {d.doc_summary && (
                    <p className="truncate text-xs text-muted-foreground" title={d.doc_summary}>
                      {d.doc_summary}
                    </p>
                  )}
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    {d.source === "ungm" ? (
                      <span className="inline-flex items-center gap-1">
                        <Globe className="size-3" /> UNGM
                      </span>
                    ) : (
                      <span>Uploaded{d.uploaded_by ? ` by ${d.uploaded_by}` : ""}</span>
                    )}
                    <span>{fmtSize(d.size)}</span>
                    <span className={d.has_text ? "text-status-green" : "text-status-amber"}>
                      {d.has_text ? "AI can read" : "AI can't read this file type"}
                    </span>
                  </p>
                </div>
                {onInsert && canAddToEditor(d.name) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 gap-1 px-2 text-xs"
                    disabled={adding !== null}
                    onClick={() => void addToProposal([d], d.id)}
                    title="Insert this document's content at the end of the proposal (no AI)"
                  >
                    {adding === d.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <FilePlus2 className="size-3.5" />
                    )}
                    Add to proposal
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={`Preview ${d.name}`}
                  title="Preview"
                  onClick={() => setPreviewing(d)}
                >
                  <Eye className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={`Download ${d.name}`}
                  onClick={() =>
                    downloadTenderDocument(aiTenderId, d).catch((e: Error) => toast.error(e.message))
                  }
                >
                  <Download className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 text-muted-foreground hover:text-status-red"
                  aria-label={`Delete ${d.name}`}
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm(`Delete "${d.name}"?`)) remove.mutate(d);
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
          </>
        )}
      </div>

      {previewing && (
        <DocumentPreview aiTenderId={aiTenderId} doc={previewing} onClose={() => setPreviewing(null)} />
      )}

      <DocumentsInsight aiTenderId={aiTenderId} noticeDeadline={noticeDeadline} onInsert={onInsert} hasDocuments={docs.some((d) => d.included && (d.has_text || /\.(pdf|png|jpe?g|webp)$/i.test(d.name)))} confirmed={confirmation?.confirmed ?? false} />
    </section>
  );
}

function escapeHtml(v: string) {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

