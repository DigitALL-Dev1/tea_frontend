/**
 * Preview of a tender document: PDFs and pictures in the browser's own viewer, Word / Excel /
 * CSV / TXT converted to HTML on the server (no AI). The HTML comes from an uploaded file, so it
 * is shown in a sandboxed frame where no scripts run.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PROPOSAL_DOC_CSS } from "@/components/tea/proposal-editor";
import {
  downloadTenderDocument,
  getDocumentHtml,
  previewKind,
  tenderDocumentUrl,
  type TenderDocument,
} from "@/services/ai-tenders";

export function DocumentPreview({
  aiTenderId,
  doc,
  onClose,
}: {
  aiTenderId: number;
  doc: TenderDocument;
  onClose: () => void;
}) {
  const kind = previewKind(doc.name);

  // PDF / picture: the stored file as a blob URL (the file endpoint needs the auth header)
  const [url, setUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  useEffect(() => {
    if (kind !== "pdf" && kind !== "image") return;
    let alive = true;
    let made: string | null = null;
    tenderDocumentUrl(aiTenderId, doc)
      .then((u) => {
        made = u;
        if (alive) setUrl(u);
        else URL.revokeObjectURL(u);
      })
      .catch((e: Error) => alive && setFileError(e.message));
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [aiTenderId, doc, kind]);

  // Word / Excel / CSV / TXT: converted on the server
  const html = useQuery({
    queryKey: ["ai-tenders", aiTenderId, "documents", doc.id, "html"],
    queryFn: () => getDocumentHtml(aiTenderId, doc.id),
    enabled: kind === "html",
    staleTime: Infinity,
    retry: false,
  });

  const srcDoc = html.data
    ? `<!doctype html><html><head><meta charset="utf-8">` +
      `<style>body{margin:0;padding:32px 48px;background:#fff} ${PROPOSAL_DOC_CSS}</style></head>` +
      `<body>${html.data.html}</body></html>`
    : "";

  const error = fileError ?? (html.error as Error | null)?.message ?? null;
  const loading = kind === "html" ? html.isLoading : (kind === "pdf" || kind === "image") && !url && !error;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[92vh] max-w-[min(96vw,1100px)] flex-col gap-3">
        <DialogHeader className="flex-row items-center justify-between gap-3 space-y-0 pr-8">
          <DialogTitle className="truncate text-base" title={doc.name}>
            {doc.name}
          </DialogTitle>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 gap-1.5"
            onClick={() => downloadTenderDocument(aiTenderId, doc).catch((e: Error) => toast.error(e.message))}
          >
            <Download className="size-4" /> Download
          </Button>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-hidden rounded border bg-muted/40">
          {kind === null ? (
            <Message>
              This file type can't be previewed in the browser. Download it to open it.
            </Message>
          ) : error ? (
            <Message tone="red">{error}</Message>
          ) : loading ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : kind === "pdf" && url ? (
            <iframe title={doc.name} src={url} className="size-full bg-white" />
          ) : kind === "image" && url ? (
            <div className="flex size-full items-center justify-center overflow-auto p-4">
              <img src={url} alt={doc.name} className="max-h-full max-w-full object-contain" />
            </div>
          ) : kind === "html" ? (
            <iframe title={doc.name} sandbox="" srcDoc={srcDoc} className="size-full bg-white" />
          ) : null}
        </div>
        {kind === "html" && html.data && (
          <p className="text-xs text-muted-foreground">
            Text, headings and tables shown as converted for the editor – download the file to see its exact layout.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Message({ children, tone }: { children: React.ReactNode; tone?: "red" }) {
  return (
    <div className="flex h-full items-center justify-center p-6 text-center">
      <p className={tone === "red" ? "text-sm text-status-red" : "text-sm text-muted-foreground"}>{children}</p>
    </div>
  );
}
