/**
 * Settings → Keywords / Countries / Agencies, stored in the backend.
 * The Tenders page (GET /api/v1/tenders) only shows notices matching these.
 */
import { useEffect, useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getSearchOptions,
  getSearchSettings,
  saveSearchSettings,
  type SearchSettings,
} from "@/services/search-settings";
import { cn } from "@/lib/utils";
import { AgencyPicker } from "./agency-picker";
import { CountryPicker } from "./country-picker";

const QUERY_KEY = ["search-settings"];
const EMPTY: SearchSettings = { keywords: [], countries: [], agencies: [] };

export function SearchSettingsSection() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: QUERY_KEY, queryFn: getSearchSettings });
  const { data: options } = useQuery({
    queryKey: ["search-settings", "options"],
    queryFn: getSearchOptions,
    staleTime: 60 * 60_000,
    retry: false,
  });
  const [draft, setDraft] = useState<SearchSettings>(EMPTY);

  useEffect(() => {
    if (data)
      setDraft({ keywords: data.keywords, countries: data.countries, agencies: data.agencies });
  }, [data]);

  const save = useMutation({
    mutationFn: () => saveSearchSettings(draft),
    onSuccess: (saved) => {
      qc.setQueryData(QUERY_KEY, saved);
      void qc.invalidateQueries({ queryKey: ["ungm"] }); // tender lists use these settings
      const bad = [...saved.unmatched_countries, ...saved.unmatched_agencies];
      if (bad.length) {
        toast.warning("Saved, but some names don't exist on UNGM", { description: bad.join(", ") });
      } else {
        toast.success("Search settings saved", { description: "The Tenders page now uses them." });
      }
    },
    onError: (e: Error) => toast.error("Could not save settings", { description: e.message }),
  });

  if (isLoading) {
    return (
      <div className="grid gap-5 lg:grid-cols-3">
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="rounded-lg border border-status-red/30 bg-card p-4 text-sm">
        Could not load search settings: {(error as Error | null)?.message ?? "no data"}
      </div>
    );
  }

  const saved = { keywords: data.keywords, countries: data.countries, agencies: data.agencies };
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);

  return (
    <section className="space-y-3" aria-labelledby="search-settings-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="search-settings-title" className="font-display text-lg font-bold">
            Tender search
          </h2>
          <p className="text-sm text-muted-foreground">
            The Tenders page only shows notices matching these. Leave a list empty to not filter by
            it.
            {data.updated_by_username && data.updated_at && (
              <>
                {" "}
                Last changed by {data.updated_by_username},{" "}
                {new Date(`${data.updated_at.replace(" ", "T")}Z`).toLocaleString()}.
              </>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            disabled={!dirty || save.isPending}
            onClick={() => setDraft(saved)}
          >
            Discard
          </Button>
          <Button
            disabled={!dirty || save.isPending}
            onClick={() => save.mutate()}
            className="gap-1.5"
          >
            {save.isPending && <Loader2 className="size-4 animate-spin" />}
            Save search settings
          </Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <ChipList
          title="Keywords"
          description="Tenders whose title contains any of these words."
          noun="keyword"
          values={draft.keywords}
          onChange={(keywords) => setDraft({ ...draft, keywords })}
        />
        <CountryPicker
          values={draft.countries}
          options={options?.countries}
          unmatched={dirty ? [] : data.unmatched_countries}
          onChange={(countries) => setDraft({ ...draft, countries })}
        />
        <AgencyPicker
          values={draft.agencies}
          options={options?.agencies}
          unmatched={dirty ? [] : data.unmatched_agencies}
          onChange={(agencies) => setDraft({ ...draft, agencies })}
        />
      </div>
    </section>
  );
}

function ChipList({
  title,
  description,
  noun,
  values,
  suggestions,
  unmatched = [],
  onChange,
}: {
  title: string;
  description: string;
  noun: string;
  values: string[];
  suggestions?: string[] | undefined;
  unmatched?: string[];
  onChange: (v: string[]) => void;
}) {
  const [input, setInput] = useState("");
  const listId = useId();
  const add = () => {
    const v = input.trim().replace(/\s+/g, " ");
    if (v && !values.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...values, v]);
    setInput("");
  };
  const isBad = (v: string) => unmatched.some((u) => u.toLowerCase() === v.toLowerCase());

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {values.length === 0 ? (
          <p className="text-xs text-muted-foreground">Any {noun} (no filter)</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {values.map((v) => (
              <li
                key={v}
                title={isBad(v) ? `UNGM has no ${noun} called "${v}"` : undefined}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground",
                  isBad(v) && "border-status-red/50 bg-status-red/10 text-status-red",
                )}
              >
                {isBad(v) && <AlertTriangle className="size-3" />}
                {v}
                <button
                  type="button"
                  onClick={() => onChange(values.filter((x) => x !== v))}
                  aria-label={`Remove ${v}`}
                  className="rounded-full hover:text-status-red"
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
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Add ${noun}`}
            aria-label={`Add to ${title}`}
            list={suggestions ? listId : undefined}
          />
          {suggestions && (
            <datalist id={listId}>
              {suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
          <Button
            type="submit"
            variant="outline"
            size="icon"
            disabled={!input.trim()}
            aria-label="Add"
          >
            <Plus />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
