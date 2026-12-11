/**
 * Proposal cover page: the GREEN artwork (logo, solar photos, ISO badges, Clean Energy Council)
 * from /proposal/cover-bg.jpg, with this tender's text drawn on the right.
 * The cover is rendered to an image so it looks identical on screen, in Word and when printed.
 */
import { useEffect, useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ProposalCover } from "@/services/ai-tenders";

const BG_URL = "/proposal/cover-bg.jpg";
const BASE_W = 799; // layout below is in the artwork's own pixels (799 x 1130)
const BASE_H = 1130;
const SCALE = 2; // render at 2x for sharp print and Word output
const RIGHT = 783; // right edge of the text column
const FONT = "Poppins, Manrope, Arial, sans-serif";

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load the cover artwork"));
    img.src = src;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\n/)) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** Largest font size (from `sizes`) at which `text` fits in `maxLines` lines of `maxWidth`. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number, sizes: number[]) {
  for (const size of sizes) {
    ctx.font = `600 ${size}px ${FONT}`;
    const lines = wrap(ctx, text, maxWidth);
    if (lines.length <= maxLines) return { size, lines };
  }
  const size = sizes[sizes.length - 1]!;
  ctx.font = `600 ${size}px ${FONT}`;
  const lines = wrap(ctx, text, maxWidth).slice(0, maxLines);
  lines[maxLines - 1] = `${lines[maxLines - 1]}…`;
  return { size, lines };
}

/** Draws the cover and returns it as a JPEG data URL. */
export async function renderCover(cover: ProposalCover): Promise<string> {
  await Promise.all([
    document.fonts?.load(`600 30px Poppins`).catch(() => undefined),
    document.fonts?.load(`700 30px Manrope`).catch(() => undefined),
  ]);
  const bg = await loadImage(BG_URL);
  const canvas = document.createElement("canvas");
  canvas.width = BASE_W * SCALE;
  canvas.height = BASE_H * SCALE;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(SCALE, SCALE);
  ctx.drawImage(bg, 0, 0, BASE_W, BASE_H);
  ctx.fillStyle = "#111111";
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";

  const put = (text: string, y: number, size = 30) => {
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.fillText(text, RIGHT, y);
  };
  // fixed one-liners shrink to fit their space
  const putFit = (text: string, y: number, maxWidth: number, size = 30) => {
    const f = fit(ctx, text, maxWidth, 1, [size, 26, 22, 18]);
    put(f.lines[0] ?? "", y, f.size);
  };

  put("Response for", 163);
  if (cover.reference) putFit(cover.reference, 250, 460);

  // title: up to 4 lines (shrinking the font) in the white area right of the photos
  let y = 325;
  if (cover.title) {
    const t = fit(ctx, cover.title, 500, 4, [30, 26, 22, 19]);
    const lh = Math.round(t.size * 1.8);
    t.lines.forEach((line, i) => put(line, y + i * lh, t.size));
    y += (t.lines.length - 1) * lh;
  }
  if (cover.proposal_type) putFit(cover.proposal_type, (y += 62), 480);
  if (cover.presented_to) {
    put("Presented To:", (y += 62));
    // below y≈650 the second photo reaches x≈450: keep the agency narrow
    const a = fit(ctx, cover.presented_to, 320, 2, [30, 26, 22, 18]);
    a.lines.forEach((line, i) => put(line, y + 42 + i * Math.round(a.size * 1.3), a.size));
  }

  put("Proposed By:", 825);
  if (cover.proposed_by) putFit(cover.proposed_by, 878, 300);

  return canvas.toDataURL("image/jpeg", 0.92);
}

/** Page 1 of the proposal as shown above the editor, with an "Edit cover" button. */
export function ProposalCoverPage({
  cover,
  onChange,
}: {
  cover: ProposalCover;
  onChange: (cover: ProposalCover) => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let alive = true;
    renderCover(cover)
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
    };
  }, [cover]);

  return (
    <div className="group relative mx-auto mb-6 w-full max-w-[816px] overflow-hidden rounded-sm bg-white shadow-md">
      <div className="aspect-[799/1130] w-full">
        {src ? (
          <img src={src} alt="Proposal cover page" className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-sm text-neutral-500">
            Loading cover…
          </div>
        )}
      </div>
      <Button
        size="sm"
        variant="secondary"
        className="absolute left-3 top-3 gap-1.5 shadow"
        onClick={() => setEditing(true)}
      >
        <Pencil className="size-3.5" /> Edit cover
      </Button>
      {editing && (
        <CoverDialog
          cover={cover}
          onClose={() => setEditing(false)}
          onSave={(c) => {
            onChange(c);
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}

function CoverDialog({
  cover,
  onClose,
  onSave,
}: {
  cover: ProposalCover;
  onClose: () => void;
  onSave: (c: ProposalCover) => void;
}) {
  const [draft, setDraft] = useState(cover);
  const field = (key: keyof ProposalCover, label: string, multiline = false) => (
    <div className="space-y-1">
      <Label htmlFor={`cover-${key}`}>{label}</Label>
      {multiline ? (
        <Textarea
          id={`cover-${key}`}
          value={draft[key]}
          rows={3}
          onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
        />
      ) : (
        <Input
          id={`cover-${key}`}
          value={draft[key]}
          onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
        />
      )}
    </div>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cover page</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {field("reference", "Response for (tender reference)")}
          {field("title", "Tender title", true)}
          {field("proposal_type", "Proposal type (e.g. Technical Proposal, Financial Proposal)")}
          {field("presented_to", "Presented to")}
          {field("proposed_by", "Proposed by")}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onSave(draft)}>Apply</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
