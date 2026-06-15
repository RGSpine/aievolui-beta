"use client";

import { ExternalLink, BookOpen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ClinicalChatCitation } from "@/app/actions/clinical-chat";

type ChatCitationsListProps = {
  citations: ClinicalChatCitation[];
};

function sourceLabel(source: ClinicalChatCitation["source"]): string {
  switch (source) {
    case "consensus":
      return "Consensus";
    case "pubmed":
      return "PubMed";
    default:
      return "Perplexity";
  }
}

function sourceBadgeClass(source: ClinicalChatCitation["source"]): string {
  switch (source) {
    case "pubmed":
      return "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-blue-200";
    case "consensus":
      return "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/60 dark:bg-violet-950/40 dark:text-violet-200";
    default:
      return "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800/60 dark:bg-teal-950/40 dark:text-teal-200";
  }
}

export function ChatCitationsList({ citations }: ChatCitationsListProps) {
  if (citations.length === 0) return null;

  return (
    <div className="mt-4 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 dark:border-slate-700/80 dark:bg-slate-950/50">
      <p className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
        <BookOpen className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden />
        Referências ({citations.length})
      </p>
      <ul className="space-y-2">
        {citations.map((c, idx) => (
          <li
            key={`${c.id}-${idx}`}
            className="rounded-lg border border-white bg-white p-3 shadow-sm dark:border-slate-700/60 dark:bg-slate-900/80"
          >
            <div className="flex flex-wrap items-start gap-2">
              <span className="flex h-6 min-w-[1.5rem] items-center justify-center rounded-md bg-emerald-100 px-1.5 font-mono text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <a
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-start gap-1.5 font-medium text-slate-900 hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-400"
                >
                  <span className="line-clamp-2 text-sm leading-snug group-hover:underline">
                    {c.title}
                  </span>
                  <ExternalLink
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-60 group-hover:opacity-100"
                    aria-hidden
                  />
                </a>
                {(c.authors || c.year || c.journal || c.studyType) && (
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {[
                      c.authors,
                      c.year ? String(c.year) : null,
                      c.journal,
                      c.studyType,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
                {c.snippet ? (
                  <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {c.snippet}
                  </p>
                ) : null}
              </div>
              <Badge
                variant="outline"
                className={cn("shrink-0 text-[10px] font-semibold", sourceBadgeClass(c.source))}
              >
                {sourceLabel(c.source)}
              </Badge>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
