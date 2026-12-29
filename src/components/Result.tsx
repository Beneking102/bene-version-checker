import { useEffect, useRef, useState } from "react";
import { highestSeverity } from "@/lib/advisory";
import { findRelease, inGroups, loadAdvisories, loadEntries, suggest, type Advisories, type Lookup } from "@/lib/check";
import { age, formatDate } from "@/lib/dates";
import { ECOSYSTEMS } from "@/lib/ecosystems";
import type { VulnerabilityEntry } from "@/lib/types";
import { compareVersions } from "@/lib/versions";
import { Advisory } from "./Advisory";
import { Chevron } from "./Chevron";
import { CopyCommand } from "./CopyCommand";
import { plural, SEVERITY } from "./severity";
import { PackageName } from "./PackageName";
import { External } from "./SiteFrame";
import { Timeline } from "./Timeline";

type Loaded = { version: string; entries: VulnerabilityEntry[] };

interface Props {
  lookup: Extract<Lookup, { found: true }>;
  version: string;
  onSelect: (version: string) => void;
}

export function Result({ lookup, version, onSelect }: Props) {
  const { history } = lookup;
  const [advisories, setAdvisories] = useState(lookup.advisories);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { ecosystem, name, latest } = history;
  const info = ECOSYSTEMS[ecosystem];
  const release = findRelease(history, version);
  const refs = advisories.get(version);
  const complete = history.shown.every((item) => advisories.has(item.version));
  const entries = loaded?.version === version ? loaded.entries : null;
  const worst = entries && highestSeverity(entries);
  const suggestion = refs?.length && complete ? suggest(history, advisories, version) : null;
  const newer = history.shown.filter((other) => compareVersions(other.version, version, ecosystem) > 0).length;

  useEffect(() => heading.current?.focus({ preventScroll: true }), [name]);

  // All releases for the time line, in small groups that appear as soon as they are there.
  useEffect(() => {
    const controller = new AbortController();
    const add = (more: Advisories) => setAdvisories((known) => new Map([...more, ...known]));
    for (const group of inGroups(history)) {
      loadAdvisories(history, group, controller.signal).then(add, () => controller.signal.aborted || setFailed(true));
    }
    return () => controller.abort();
  }, [history, attempt]);

  // The chosen version: pre-releases are not part of the groups above.
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      if (refs) return setLoaded({ version, entries: await loadEntries(history, version, refs, signal) });
      const more = await loadAdvisories(history, [version], signal);
      setAdvisories((known) => new Map([...more, ...known]));
    };
    load().catch(() => signal.aborted || setFailed(true));
    return () => controller.abort();
  }, [history, version, refs, attempt]);

  return (
    <section aria-label="Result" className="arrive space-y-6 pt-10">
      <div className="grid items-start gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="min-w-0">
          <h2 ref={heading} tabIndex={-1} className={`font-semibold tracking-tight break-words outline-none ${name.length > 24 ? "text-3xl sm:text-4xl" : "text-4xl sm:text-5xl"}`}>
            <PackageName name={name} /> <span className="whitespace-nowrap text-sky">{version}</span>
          </h2>
          <p className="mt-4 text-xl leading-snug" aria-live="polite">
            {!refs ? (
              failed ? <span className="text-high">This version could not be looked up.</span> : <span className="waiting">Looking it up</span>
            ) : refs.length === 0 ? (
              "No known vulnerabilities."
            ) : !entries ? (
              <span className="waiting">Known vulnerabilities, loading the details</span>
            ) : (
              <span className={worst ? SEVERITY[worst].text : ""}>
                {entries.some((entry) => entry.malicious)
                  ? "This version contains malicious code. Remove it and treat every password and key on the affected machine as stolen."
                  : `${plural(entries.length, "known vulnerability", "known vulnerabilities")}, highest rating: ${SEVERITY[worst ?? "UNKNOWN"].label.toLowerCase()}.`}
              </span>
            )}
          </p>
          <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-soft">
            <dt>Released</dt>
            <dd className="text-text">
              {release?.publishedAt ? `${formatDate(release.publishedAt)}, ${age(release.publishedAt)}` : release ? "Date unknown" : "Not listed, so it was never published or has been removed"}
            </dd>
            <dt>Latest</dt>
            <dd className="text-text">
              {latest === version ? "You are looking at it" : <>{latest}{newer > 0 && <span className="text-soft">, {plural(newer, "newer release")}</span>}</>}
            </dd>
            {release?.deprecated !== undefined && (
              <>
                <dt>Deprecated</dt>
                <dd className="text-medium break-words">{release.deprecated || "The maintainers advise against using it"}</dd>
              </>
            )}
            <dt>Source</dt>
            <dd><External href={info.page(name, version)}>{ecosystem}</External></dd>
          </dl>
        </div>

        <div className="panel min-w-0 rounded-3xl p-5 sm:p-6">
          <label htmlFor="version" className="block font-semibold">Look at another version</label>
          <div className="relative mt-3">
          <select id="version" value={version} onChange={(event) => onSelect(event.target.value)} className="field w-full appearance-none truncate pr-11">
            {!release && <option value={version}>{version}</option>}
            {history.releases.toReversed().map((item) => {
              const refs = advisories.get(item.version);
              return (
                <option key={item.version} value={item.version}>
                  {item.version}
                  {refs && (refs.length > 0 ? " (vulnerable)" : " (none known)")}
                </option>
              );
            })}
          </select>
          <Chevron open={false} className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2" />
          </div>
          {suggestion ? (
            <div className="mt-6">
              <p className="leading-relaxed">
                Closest newer release without a known vulnerability:{" "}
                <button type="button" onClick={() => onSelect(suggestion.version)} className="link -my-2.5 inline-block min-w-11 py-2.5 font-semibold">{suggestion.version}</button>
                {suggestion.breaking && <span className="text-soft">. It leaves your release line, so expect changes in your code.</span>}
              </p>
              <div className="mt-4"><CopyCommand command={info.install(name, suggestion.version)} /></div>
            </div>
          ) : failed ? null : !refs?.length ? null : complete ? (
            <p className="mt-6 leading-relaxed text-soft">There is no newer release without a known vulnerability.</p>
          ) : (
            <p className="waiting mt-6 leading-relaxed text-soft">Looking for a release without a known vulnerability</p>
          )}
        </div>
      </div>

      <div className="panel rounded-3xl p-5 sm:p-7">
        <h3 className="text-xl font-semibold">All releases</h3>
        <p className="mt-1.5 mb-6 text-soft">Every point is a release. Select one to look at it.</p>
        <Timeline history={history} advisories={advisories} version={version} onSelect={onSelect} />
        {failed && (
          <div role="alert" className="mt-6 flex flex-wrap items-center gap-4">
            <p className="text-high">Some releases could not be looked up. They are grey, and there is no suggestion.</p>
            <button
              type="button"
              className="action action-quiet"
              onClick={() => {
                setFailed(false);
                setAttempt(attempt + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}
      </div>

      {refs && refs.length > 0 && (
        <div className="panel rounded-3xl p-3 sm:p-4">
          <h3 className="px-3 pt-3 pb-4 text-xl font-semibold">Known vulnerabilities in {version}</h3>
          {entries ? (
            <ul className="space-y-2">{entries.map((entry) => <Advisory key={`${version} ${entry.id}`} entry={entry} />)}</ul>
          ) : (
            <p className="waiting px-3 pb-4 text-soft">Loading</p>
          )}
        </div>
      )}

      <p className="max-w-3xl leading-relaxed text-soft">
        This covers {name} itself, not the packages it depends on.
        {ecosystem === "npm" && <> For a whole npm project, use the <External href="https://github.com/Beneking102/bene-npm-scanner">npm scanner</External>.</>}
      </p>
    </section>
  );
}
