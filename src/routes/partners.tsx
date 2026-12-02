import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Briefcase,
  FileText,
  Globe,
  Handshake,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PageHeader } from "@/components/tea/app-shell";
import { useRole } from "@/components/tea/role-context";
import {
  createPartner,
  deletePartner,
  getPartners,
  updatePartner,
  type Partner,
  type PartnerInput,
} from "@/services/partners";

export const Route = createFileRoute("/partners")({
  head: () => ({
    meta: [
      { title: "Partners | TEA – GREEN DigitALL" },
      { name: "description", content: "Register of local and JV partners for tenders." },
    ],
  }),
  component: PartnersPage,
});

export const PARTNERS_KEY = ["partners"];

const EMPTY: PartnerInput = {
  company: "",
  country: null,
  services: null,
  contact_name: null,
  contact_email: null,
  contact_phone: null,
  website: null,
  documents: null,
  past_work: null,
  notes: null,
};

function PartnersPage() {
  const { username } = useRole();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Partner | "new" | null>(null);
  const [deleting, setDeleting] = useState<Partner | null>(null);
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: PARTNERS_KEY,
    queryFn: getPartners,
    enabled: username === "kowsalya",
  });

  const remove = useMutation({
    mutationFn: (id: number) => deletePartner(id),
    onSuccess: () => {
      toast.success("Partner deleted");
      void qc.invalidateQueries({ queryKey: PARTNERS_KEY });
    },
    onError: (e: Error) => toast.error("Could not delete", { description: e.message }),
  });

  if (username !== "kowsalya") {
    return (
      <div>
        <PageHeader title="Partners" />
        <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
          This module is available to Kowsalya.
        </div>
      </div>
    );
  }

  const needle = q.trim().toLowerCase();
  const partners = (data ?? []).filter(
    (p) =>
      !needle ||
      [p.company, p.country, p.services, p.past_work].some((v) =>
        v?.toLowerCase().includes(needle),
      ),
  );

  return (
    <div>
      <PageHeader
        title="Partners"
        description="Local and JV partners. The AI shortlists from this register for each tender."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search company, country, services…"
            className="pl-8"
            aria-label="Search partners"
          />
        </div>
        <Button className="gap-1.5" onClick={() => setEditing("new")}>
          <Plus className="size-4" /> Add partner
        </Button>
      </div>

      {isLoading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : error ? (
        <div className="rounded-lg border border-status-red/30 bg-card p-6 text-sm">
          Could not load partners: {(error as Error).message}
        </div>
      ) : partners.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border bg-card p-10 text-center">
          <Handshake className="size-10 text-muted-foreground" />
          <p className="font-semibold">{needle ? "No partners match" : "No partners yet"}</p>
          {!needle && (
            <p className="text-sm text-muted-foreground">
              Add the partners you work with, so the AI can suggest them for tenders.
            </p>
          )}
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {partners.map((p) => (
            <li key={p.id} className="flex flex-col rounded-lg border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display font-bold leading-snug">{p.company}</p>
                  {p.country && (
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="size-3" /> {p.country}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Edit"
                    onClick={() => setEditing(p)}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Delete"
                    onClick={() => setDeleting(p)}
                    className="hover:text-status-red"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
              {p.services && <InfoLine icon={Briefcase} text={p.services} />}
              {p.past_work && <InfoLine icon={Handshake} text={p.past_work} />}
              {p.documents && <InfoLine icon={FileText} text={p.documents} />}
              <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1 border-t pt-2 text-xs text-muted-foreground">
                {p.contact_name && (
                  <span className="inline-flex items-center gap-1">
                    <User className="size-3" /> {p.contact_name}
                  </span>
                )}
                {p.contact_email && (
                  <a
                    href={`mailto:${p.contact_email}`}
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    <Mail className="size-3" /> {p.contact_email}
                  </a>
                )}
                {p.contact_phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="size-3" /> {p.contact_phone}
                  </span>
                )}
                {p.website && (
                  <a
                    href={p.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    <Globe className="size-3" /> Website
                  </a>
                )}
                {p.tender_count > 0 && (
                  <span className="ml-auto font-medium text-foreground">
                    On {p.tender_count} tender{p.tender_count > 1 ? "s" : ""}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <PartnerDialog
          partner={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}

      <AlertDialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.company}?</AlertDialogTitle>
            <AlertDialogDescription>
              It is removed from the register and from any tender shortlists. Partners confirmed on
              a tender can't be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-status-red text-white hover:bg-status-red/90"
              onClick={() => deleting && remove.mutate(deleting.id)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function InfoLine({ icon: Icon, text }: { icon: typeof Briefcase; text: string }) {
  return (
    <p className="mt-2 flex items-start gap-1.5 text-sm">
      <Icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
      <span className="line-clamp-3">{text}</span>
    </p>
  );
}

function PartnerDialog({ partner, onClose }: { partner: Partner | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<PartnerInput>(() => {
    if (!partner) return EMPTY;
    const { id: _id, created_at: _c, updated_at: _u, tender_count: _t, ...rest } = partner;
    return rest;
  });
  const set = (k: keyof PartnerInput) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value || (k === "company" ? "" : null) });

  const save = useMutation({
    mutationFn: () => (partner ? updatePartner(partner.id, form) : createPartner(form)),
    onSuccess: () => {
      toast.success(partner ? "Partner updated" : "Partner added");
      void qc.invalidateQueries({ queryKey: PARTNERS_KEY });
      onClose();
    },
    onError: (e: Error) => toast.error("Could not save", { description: e.message }),
  });

  const text = (k: keyof PartnerInput, label: string, placeholder?: string, type = "text") => (
    <div className="space-y-1.5">
      <Label htmlFor={`p-${k}`}>{label}</Label>
      <Input
        id={`p-${k}`}
        type={type}
        value={form[k] ?? ""}
        onChange={set(k)}
        placeholder={placeholder}
      />
    </div>
  );
  const area = (k: keyof PartnerInput, label: string, placeholder: string) => (
    <div className="space-y-1.5 sm:col-span-2">
      <Label htmlFor={`p-${k}`}>{label}</Label>
      <Textarea
        id={`p-${k}`}
        rows={2}
        value={form[k] ?? ""}
        onChange={set(k)}
        placeholder={placeholder}
      />
    </div>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{partner ? `Edit ${partner.company}` : "Add partner"}</DialogTitle>
          <DialogDescription>
            The more you fill in (country, services, past work), the better the AI shortlist.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          {text("company", "Company *", "e.g. SunGrid Zimbabwe Ltd")}
          {text("country", "Country", "e.g. Zimbabwe")}
          {area("services", "Services", "e.g. Solar PV installation, mini-grids, battery storage")}
          {text("contact_name", "Contact person")}
          {text("contact_email", "Contact email", undefined, "email")}
          {text("contact_phone", "Phone")}
          {text("website", "Website", "https://")}
          {area("past_work", "Past work together", "e.g. 200 kW solar for UNDP in Harare, 2024")}
          {area(
            "documents",
            "Documents on file",
            "e.g. Registration cert (valid to 2027), EPRA licence, CVs",
          )}
          {area("notes", "Notes", "Anything else worth knowing")}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!form.company.trim() || save.isPending}
              className="gap-1.5"
            >
              {save.isPending && <Loader2 className="size-4 animate-spin" />}
              {partner ? "Save changes" : "Add partner"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
