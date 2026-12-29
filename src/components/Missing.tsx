import type { Lookup } from "@/lib/check";
import type { Ecosystem } from "@/lib/ecosystems";
import { Advisory } from "./Advisory";
import { PackageName } from "./PackageName";
import { plural } from "./severity";

type MissingLookup = Extract<Lookup, { found: false }>;

/** The source does not list the package. It may be a typo, another language or malware that has been deleted. */
export function Missing({ lookup, onEcosystem }: { lookup: MissingLookup; onEcosystem: (ecosystem: Ecosystem) => void }) {
  const { request, entries, elsewhere } = lookup;
  return (
    <section aria-label="Result" aria-live="polite" className="arrive pt-10">
      <h2 className="text-4xl font-semibold tracking-tight break-words sm:text-5xl"><PackageName name={request.name} /></h2>
      <p className="mt-4 max-w-2xl text-xl leading-relaxed">
        {entries.length > 0 ? (
          <span className="text-critical">
            {request.ecosystem} no longer lists this package, but there {entries.length === 1 ? "is" : "are"} {plural(entries.length, "report")} about it. Do not install it.
          </span>
        ) : (
          `${request.ecosystem} does not list this package. Check the spelling, capital letters count.`
        )}
      </p>
      {elsewhere.length > 0 && (
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <span className="text-soft">A package with this name exists on</span>
          {elsewhere.map((id) => (
            <button key={id} type="button" className="action action-quiet" onClick={() => onEcosystem(id)}>{id}</button>
          ))}
        </div>
      )}
      {entries.length > 0 && (
        <ul className="panel mt-8 space-y-2 rounded-3xl p-3 sm:p-4">{entries.map((entry) => <Advisory key={entry.id} entry={entry} />)}</ul>
      )}
    </section>
  );
}
