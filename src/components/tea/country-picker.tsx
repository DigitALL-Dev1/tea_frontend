/**
 * Countries picker for Settings → Tender search: searchable multi-select dropdown with
 * the Pacific region first and the selection shown as chips.
 */
import { useState } from "react";
import { AlertTriangle, Check, ChevronsUpDown, Globe2, MapPin, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Countries GREEN DigitALL delivers in most, shown first (only those UNGM lists appear). */
const POPULAR = [
  "Papua New Guinea",
  "Fiji",
  "Solomon Islands",
  "Vanuatu",
  "Samoa",
  "Tonga",
  "Kiribati",
  "Tuvalu",
  "Nauru",
  "Timor-Leste",
  "Australia",
  "New Zealand",
];

const BADGE_COLORS = [
  "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
  "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200",
];
function badgeColor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return BADGE_COLORS[h % BADGE_COLORS.length];
}

/** "Papua New Guinea" → "PN", "Fiji" → "FI" */
function initials(name: string) {
  const words = name.replace(/[^A-Za-z ]/g, " ").split(/\s+/).filter(Boolean);
  const [a, b] = words;
  if (a && b) return (a.charAt(0) + b.charAt(0)).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export function CountryPicker({
  values,
  options,
  unmatched = [],
  onChange,
}: {
  values: string[];
  /** UNGM country names; undefined while loading or if UNGM is unreachable. */
  options: string[] | undefined;
  unmatched?: string[];
  onChange: (v: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const isSelected = (c: string) => values.some((v) => v.toLowerCase() === c.toLowerCase());
  const toggle = (c: string) =>
    onChange(
      isSelected(c) ? values.filter((v) => v.toLowerCase() !== c.toLowerCase()) : [...values, c],
    );
  const isBad = (v: string) => unmatched.some((u) => u.toLowerCase() === v.toLowerCase());

  const all = options ?? [];
  const popular = POPULAR.filter((p) => all.includes(p));
  const rest = all.filter((c) => !popular.includes(c));
  const typed = search.trim();
  const canAddTyped = !options && typed && !isSelected(typed);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          Countries
          {values.length > 0 && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
              {values.length} selected
            </span>
          )}
        </CardTitle>
        <CardDescription>Only tenders for these countries.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {values.length === 0 ? (
          <p className="text-xs text-muted-foreground">Any country (no filter)</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {values.map((v) => (
              <li
                key={v}
                title={isBad(v) ? `UNGM has no country called "${v}"` : v}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border bg-card py-0.5 pl-0.5 pr-2 text-xs font-medium shadow-sm",
                  isBad(v) && "border-status-red/50 bg-status-red/10 text-status-red",
                )}
              >
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full text-[9px] font-bold",
                    isBad(v) ? "bg-status-red/15" : badgeColor(v),
                  )}
                >
                  {isBad(v) ? <AlertTriangle className="size-3" /> : initials(v)}
                </span>
                <span className="max-w-[10rem] truncate">{v}</span>
                <button
                  type="button"
                  onClick={() => toggle(v)}
                  aria-label={`Remove ${v}`}
                  className="rounded-full text-muted-foreground hover:text-status-red"
                >
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {unmatched.length > 0 && (
          <p className="text-xs text-status-red">
            Not found on UNGM: {unmatched.join(", ")}. Tenders can't match these.
          </p>
        )}

        <Popover
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) setSearch("");
          }}
        >
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className="w-full justify-between font-normal text-muted-foreground"
            >
              <span className="flex items-center gap-2">
                <Globe2 className="size-4" />
                {options ? "Choose countries…" : "Add country…"}
              </span>
              <ChevronsUpDown className="size-4 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            className="w-(--radix-popover-trigger-width) min-w-[280px] p-0"
            align="start"
          >
            <Command>
              <CommandInput
                placeholder="Search countries…"
                value={search}
                onValueChange={setSearch}
              />
              <CommandList className="max-h-72">
                <CommandEmpty>
                  {canAddTyped ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 text-primary hover:underline"
                      onClick={() => {
                        toggle(typed);
                        setSearch("");
                      }}
                    >
                      <Plus className="size-3.5" /> Add “{typed}”
                    </button>
                  ) : options ? (
                    "No country found."
                  ) : (
                    "Country list unavailable – type a name to add it."
                  )}
                </CommandEmpty>
                {popular.length > 0 && (
                  <CommandGroup heading="Pacific & region">
                    {popular.map((c) => (
                      <CountryItem key={c} name={c} selected={isSelected(c)} onSelect={toggle} />
                    ))}
                  </CommandGroup>
                )}
                {popular.length > 0 && rest.length > 0 && <CommandSeparator />}
                {rest.length > 0 && (
                  <CommandGroup heading={`All countries (${all.length})`}>
                    {rest.map((c) => (
                      <CountryItem key={c} name={c} selected={isSelected(c)} onSelect={toggle} />
                    ))}
                  </CommandGroup>
                )}
              </CommandList>
              {values.length > 0 && (
                <div className="flex items-center justify-between border-t px-3 py-2 text-xs">
                  <span className="text-muted-foreground">{values.length} selected</span>
                  <button
                    type="button"
                    className="font-medium text-status-red hover:underline"
                    onClick={() => onChange([])}
                  >
                    Clear all
                  </button>
                </div>
              )}
            </Command>
          </PopoverContent>
        </Popover>
      </CardContent>
    </Card>
  );
}

function CountryItem({
  name,
  selected,
  onSelect,
}: {
  name: string;
  selected: boolean;
  onSelect: (name: string) => void;
}) {
  return (
    <CommandItem value={name} onSelect={() => onSelect(name)} className="gap-2.5 py-2">
      <span
        className={cn(
          "flex size-4 shrink-0 items-center justify-center rounded border",
          selected
            ? "border-primary bg-primary text-primary-foreground"
            : "border-muted-foreground/40",
        )}
        aria-hidden
      >
        {selected && <Check className="size-3" />}
      </span>
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
          badgeColor(name),
        )}
      >
        {initials(name)}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
      {selected && <MapPin className="size-3.5 text-primary" aria-hidden />}
    </CommandItem>
  );
}
