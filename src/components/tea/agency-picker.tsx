/**
 * Agencies picker for Settings → Tender search: searchable multi-select dropdown with
 * full agency names, popular agencies first, and the selection shown as chips.
 */
import { useState } from "react";
import { AlertTriangle, Building2, Check, ChevronsUpDown, Plus, X } from "lucide-react";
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

/** Agencies GREEN DigitALL bids with most, shown first. */
const POPULAR = [
  "UNDP",
  "UNICEF",
  "UNOPS",
  "WHO",
  "FAO",
  "UNFPA",
  "IOM",
  "UNHCR",
  "WFP",
  "UN-Women",
];

/** Full names for UNGM agency codes. Codes not listed here show without a name. */
const AGENCY_NAMES: Record<string, string> = {
  ADB: "Asian Development Bank",
  AFDB: "African Development Bank",
  CEB: "Council of Europe Development Bank",
  COE: "Council of Europe",
  CTBTO: "Comprehensive Nuclear-Test-Ban Treaty Organization",
  ECLAC: "Economic Commission for Latin America and the Caribbean",
  ESCAP: "Economic and Social Commission for Asia and the Pacific",
  ESCWA: "Economic and Social Commission for Western Asia",
  FAO: "Food and Agriculture Organization",
  "Gavi Alliance": "Gavi, the Vaccine Alliance",
  "Global Fund": "Global Fund to Fight AIDS, Tuberculosis and Malaria",
  IAEA: "International Atomic Energy Agency",
  IBRD: "International Bank for Reconstruction and Development",
  ICAO: "International Civil Aviation Organization",
  ICC: "International Criminal Court",
  ICGEB: "International Centre for Genetic Engineering and Biotechnology",
  ICJ: "International Court of Justice",
  ICMPD: "International Centre for Migration Policy Development",
  ICSID: "International Centre for Settlement of Investment Disputes",
  ICTP: "International Centre for Theoretical Physics",
  IDB: "Inter-American Development Bank",
  IDLO: "International Development Law Organization",
  IFAD: "International Fund for Agricultural Development",
  IFC: "International Finance Corporation",
  ILO: "International Labour Organization",
  IMF: "International Monetary Fund",
  IMO: "International Maritime Organization",
  INTERPOL: "International Criminal Police Organization",
  IOM: "International Organization for Migration",
  IRENA: "International Renewable Energy Agency",
  ISA: "International Seabed Authority",
  "ISA - Solar": "International Solar Alliance",
  ITC: "International Trade Centre",
  "ITC-ILO": "International Training Centre of the ILO",
  ITLOS: "International Tribunal for the Law of the Sea",
  ITU: "International Telecommunication Union",
  OHCHR: "Office of the UN High Commissioner for Human Rights",
  OPCW: "Organisation for the Prohibition of Chemical Weapons",
  OSCE: "Organization for Security and Co-operation in Europe",
  PAHO: "Pan American Health Organization",
  "UN-Habitat": "UN Human Settlements Programme",
  "UN-Women": "UN Entity for Gender Equality and the Empowerment of Women",
  UNAIDS: "Joint UN Programme on HIV/AIDS",
  UNCCD: "UN Convention to Combat Desertification",
  UNCDF: "UN Capital Development Fund",
  UNCTAD: "UN Conference on Trade and Development",
  UNDP: "UN Development Programme",
  UNECA: "UN Economic Commission for Africa",
  UNECE: "UN Economic Commission for Europe",
  UNEP: "UN Environment Programme",
  UNESCO: "UN Educational, Scientific and Cultural Organization",
  UNFCCC: "UN Framework Convention on Climate Change",
  UNFPA: "UN Population Fund",
  UNHCR: "UN Refugee Agency",
  UNICC: "UN International Computing Centre",
  UNICEF: "UN Children's Fund",
  UNIDO: "UN Industrial Development Organization",
  UNITAR: "UN Institute for Training and Research",
  UNODC: "UN Office on Drugs and Crime",
  UNOG: "UN Office at Geneva",
  UNON: "UN Office at Nairobi",
  UNOPS: "UN Office for Project Services",
  UNOV: "UN Office at Vienna",
  UNRWA: "UN Relief and Works Agency for Palestine Refugees",
  UNSSC: "UN System Staff College",
  UNU: "UN University",
  UNV: "UN Volunteers",
  UNWTO: "UN World Tourism Organization",
  UPU: "Universal Postal Union",
  WBG: "World Bank Group",
  WFP: "World Food Programme",
  WHO: "World Health Organization",
  WIPO: "World Intellectual Property Organization",
  WMO: "World Meteorological Organization",
  WTO: "World Trade Organization",
};

const nameOf = (code: string) => AGENCY_NAMES[code];

/** Stable colour per agency for the chip badge. */
const BADGE_COLORS = [
  "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
  "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200",
];
function badgeColor(code: string) {
  let h = 0;
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return BADGE_COLORS[h % BADGE_COLORS.length];
}

export function AgencyPicker({
  values,
  options,
  unmatched = [],
  onChange,
}: {
  values: string[];
  /** UNGM agency codes; undefined while loading or if UNGM is unreachable. */
  options: string[] | undefined;
  unmatched?: string[];
  onChange: (v: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const isSelected = (code: string) => values.some((v) => v.toLowerCase() === code.toLowerCase());
  const toggle = (code: string) =>
    onChange(
      isSelected(code)
        ? values.filter((v) => v.toLowerCase() !== code.toLowerCase())
        : [...values, code],
    );
  const isBad = (v: string) => unmatched.some((u) => u.toLowerCase() === v.toLowerCase());

  const all = options ?? [];
  const popular = POPULAR.filter((p) => all.includes(p));
  const rest = all.filter((a) => !POPULAR.includes(a));
  const typed = search.trim();
  // If the UNGM list couldn't load, still allow adding a typed code
  const canAddTyped = !options && typed && !isSelected(typed);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          Agencies
          {values.length > 0 && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
              {values.length} selected
            </span>
          )}
        </CardTitle>
        <CardDescription>Only tenders from these UN agencies.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {values.length === 0 ? (
          <p className="text-xs text-muted-foreground">Any agency (no filter)</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {values.map((v) => (
              <li
                key={v}
                title={isBad(v) ? `UNGM has no agency called "${v}"` : nameOf(v)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border bg-card py-0.5 pl-0.5 pr-2 text-xs font-medium shadow-sm",
                  isBad(v) && "border-status-red/50 bg-status-red/10 text-status-red",
                )}
              >
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                    isBad(v) ? "bg-status-red/15" : badgeColor(v),
                  )}
                >
                  {isBad(v) ? <AlertTriangle className="size-3" /> : v}
                </span>
                {isBad(v) ? (
                  v
                ) : (
                  <span className="max-w-[9rem] truncate text-muted-foreground">
                    {nameOf(v) ?? v}
                  </span>
                )}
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

        <div className="flex gap-2">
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
                className="flex-1 justify-between font-normal text-muted-foreground"
              >
                <span className="flex items-center gap-2">
                  <Building2 className="size-4" />
                  {options ? "Choose agencies…" : "Add agency…"}
                </span>
                <ChevronsUpDown className="size-4 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              className="w-(--radix-popover-trigger-width) min-w-[300px] p-0"
              align="start"
            >
              <Command
                filter={(value, query) => {
                  const q = query.toLowerCase();
                  return value.toLowerCase().includes(q) ||
                    (nameOf(value) ?? "").toLowerCase().includes(q)
                    ? 1
                    : 0;
                }}
              >
                <CommandInput
                  placeholder="Search by code or name…"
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
                      "No agency found."
                    ) : (
                      "Agency list unavailable – type a code to add it."
                    )}
                  </CommandEmpty>
                  {popular.length > 0 && (
                    <CommandGroup heading="Popular">
                      {popular.map((code) => (
                        <AgencyItem
                          key={code}
                          code={code}
                          selected={isSelected(code)}
                          onSelect={toggle}
                        />
                      ))}
                    </CommandGroup>
                  )}
                  {popular.length > 0 && rest.length > 0 && <CommandSeparator />}
                  {rest.length > 0 && (
                    <CommandGroup heading={`All agencies (${all.length})`}>
                      {rest.map((code) => (
                        <AgencyItem
                          key={code}
                          code={code}
                          selected={isSelected(code)}
                          onSelect={toggle}
                        />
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
        </div>
      </CardContent>
    </Card>
  );
}

function AgencyItem({
  code,
  selected,
  onSelect,
}: {
  code: string;
  selected: boolean;
  onSelect: (code: string) => void;
}) {
  return (
    <CommandItem value={code} onSelect={() => onSelect(code)} className="gap-2.5 py-2">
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
          "w-[4.5rem] shrink-0 truncate rounded px-1.5 py-0.5 text-center text-[11px] font-bold",
          badgeColor(code),
        )}
      >
        {code}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
        {nameOf(code) ?? ""}
      </span>
    </CommandItem>
  );
}
