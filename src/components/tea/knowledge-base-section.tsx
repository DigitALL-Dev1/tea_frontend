// The GREEN knowledge base: every CV, certificate, project reference, financial statement,
// datasheet and org chart a person has uploaded (closing a gap Step 2's outline found). Nothing
// enters it automatically - it only ever holds what was actually uploaded through this app.
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getKnowledgeBase, type KnowledgeBaseItem } from "@/services/knowledge-base";

const KEY = ["knowledge-base"];

const TYPE_LABEL: Record<string, string> = {
  CV: "CVs",
  CERTIFICATE: "Certificates",
  PROJECT_REFERENCE: "Project references",
  FINANCIAL_STATEMENT: "Financial statements",
  DATASHEET: "Datasheets",
  ORG_CHART: "Org charts",
  OTHER: "Other",
};

export function KnowledgeBaseSection() {
  const { data } = useQuery({ queryKey: KEY, queryFn: getKnowledgeBase });

  const items = data?.items ?? [];
  const byType = items.reduce<Record<string, KnowledgeBaseItem[]>>((acc, it) => {
    (acc[it.type] ??= []).push(it);
    return acc;
  }, {});

  return (
    <Card>
      <CardHeader className="space-y-0">
        <CardTitle className="text-base">GREEN knowledge base</CardTitle>
        <CardDescription>
          What's been uploaded so far (CVs, certificates, project references, financials…), so the
          proposal outline can check what each section needs against it. Add to it from an
          outline's gaps, on a tender's page.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {items.length === 0 && (
          <p className="text-muted-foreground">Nothing uploaded yet – every outline need will show as missing until it is.</p>
        )}
        {items.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(byType).map(([type, list]) => (
              <div key={type} className="rounded-md border p-3">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {TYPE_LABEL[type] ?? type} <span className="font-normal">({list.length})</span>
                </p>
                <ul className="space-y-0.5 text-xs">
                  {list.map((it) => (
                    <li key={it.id} className="truncate" title={it.summary ?? undefined}>
                      {it.title ?? it.role ?? it.code ?? `#${it.id}`}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
