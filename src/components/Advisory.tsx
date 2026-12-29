import { useId, useState } from "react";
import type { VulnerabilityEntry } from "@/lib/types";
import { AdvisoryText } from "./AdvisoryText";
import { Chevron } from "./Chevron";
import { SEVERITY } from "./severity";
import { External } from "./SiteFrame";

const advisoryUrl = (id: string) =>
  id.startsWith("GHSA-") ? `https://github.com/advisories/${id}` : `https://osv.dev/vulnerability/${encodeURIComponent(id)}`;

const formatDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export function Advisory({ entry }: { entry: VulnerabilityEntry }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const level = SEVERITY[entry.severity];
  const otherIds = entry.aliases.filter((alias) => alias.startsWith("CVE-"));

  return (
    <li className="rounded-2xl bg-ink/45">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen(!open)}
        className="flex w-full items-start gap-3 rounded-2xl px-4 py-3.5 text-left transition-colors hover:bg-sky/5"
      >
        <span className={`mt-2 size-2 shrink-0 rounded-full ${level.fill}`} />
        <span className="min-w-0 flex-1">
          <span className="block leading-snug break-words">{entry.summary}</span>
          <span className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-soft">
            <span className={level.text}>
              {entry.malicious ? "Malicious code" : level.label}
              {entry.cvss?.score != null && !entry.malicious && ` ${entry.cvss.score.toFixed(1)}`}
            </span>
            <span className="font-mono text-[0.8125rem]">{otherIds[0] ?? entry.id}</span>
            {(entry.fixedIn || entry.incomplete) && <span>{entry.fixedIn ? `Fixed in ${entry.fixedIn}` : "Details missing"}</span>}
          </span>
        </span>
        <Chevron open={open} className="mt-1" />
      </button>

      {open && (
        <div id={contentId} className="arrive space-y-5 px-4 pt-1 pb-5 text-[0.9375rem] sm:pl-9">
          {entry.details && <AdvisoryText text={entry.details} />}
          <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-[auto_1fr]">
            <dt className="text-soft">Advisory</dt>
            <dd className="flex flex-wrap gap-x-4 gap-y-1">
              <External href={advisoryUrl(entry.id)}>{entry.id}</External>
              {otherIds.map((id) => <span key={id}>{id}</span>)}
              {entry.publishedAt && <span className="text-soft">{formatDate(entry.publishedAt)}</span>}
            </dd>
            {entry.cvss && (
              <>
                <dt className="text-soft">CVSS {entry.cvss.version}</dt>
                <dd className="min-w-0">
                  <External href={`https://www.first.org/cvss/calculator/${entry.cvss.version}#${entry.cvss.vector}`} className="link font-mono text-[0.8125rem] break-all">
                    {entry.cvss.vector}
                  </External>
                </dd>
              </>
            )}
            {entry.cweIds.length > 0 && (
              <>
                <dt className="text-soft">Weakness</dt>
                <dd className="flex flex-wrap gap-x-4">
                  {entry.cweIds.map((id) => (
                    <External key={id} href={`https://cwe.mitre.org/data/definitions/${Number(id.slice(4))}.html`}>{id}</External>
                  ))}
                </dd>
              </>
            )}
            {entry.references.length > 0 && (
              <>
                <dt className="text-soft">Sources</dt>
                <dd className="min-w-0 space-y-1">
                  {entry.references.map((url) => (
                    <p key={url}><External href={url} className="link break-all">{url.replace("https://", "")}</External></p>
                  ))}
                </dd>
              </>
            )}
          </dl>
        </div>
      )}
    </li>
  );
}
