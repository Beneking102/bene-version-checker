// The check itself: which releases exist, which of them have known vulnerabilities, and what to use instead.

import { mergeAliases, toEntry, toIncompleteEntry } from "./advisory.ts";
import { type Ecosystem } from "./ecosystems.ts";
import type { Request } from "./input.ts";
import { findAdvisories, loadRecords, loadRecordsOfPackage, type AdvisoryRef } from "./osv.ts";
import { findElsewhere, loadPackage } from "./registry.ts";
import type { Package, Release, VulnerabilityEntry } from "./types.ts";
import { compareVersions, isPrerelease, releaseLine, variant } from "./versions.ts";

/** More releases than this are not needed to see the picture, and every one of them is looked up. */
const MAX_RELEASES = 3000;
/** OSV.dev needs much longer for few large requests than for many small ones. */
const RELEASES_PER_REQUEST = 100;

/** Advisories per version. A version that is missing here has not been looked up yet. */
export type Advisories = ReadonlyMap<string, AdvisoryRef[]>;

export interface History extends Package {
  ecosystem: Ecosystem;
  /** Finished releases, oldest first. If a package has none, its pre-releases. */
  shown: Release[];
}

export type Lookup =
  | { found: true; history: History; version: string; advisories: Advisories }
  | { found: false; request: Request; entries: VulnerabilityEntry[]; elsewhere: Ecosystem[] };

/** The spelling of the source: 3.2.0 and v3.2 are both the release 3.2. */
export function findRelease({ releases, ecosystem }: Pick<History, "releases" | "ecosystem">, version: string): Release | undefined {
  return (
    releases.find((release) => release.version === version) ??
    releases.find((release) => compareVersions(release.version, version, ecosystem) === 0)
  );
}

/** Go modules are written with capitals now and then, and the advisories do not always agree. */
function spellings(ecosystem: Ecosystem, name: string): string[] {
  return ecosystem === "Go" ? [...new Set([name, name.toLowerCase()])] : [name];
}

/** Throws if one of the versions could not be looked up. */
export async function loadAdvisories({ ecosystem, name }: History, versions: string[], signal?: AbortSignal): Promise<Advisories> {
  const coordinates = spellings(ecosystem, name).flatMap((name) => versions.map((version) => ({ ecosystem, name, version })));
  const advisories = new Map<string, AdvisoryRef[]>();
  (await findAdvisories(coordinates, signal)).forEach((refs, index) => {
    const version = versions[index % versions.length]!;
    const all = [...(advisories.get(version) ?? []), ...refs];
    advisories.set(version, [...new Map(all.map((ref) => [ref.id, ref])).values()]);
  });
  return advisories;
}

/** The releases in small groups, so that the picture fills up step by step. */
export function inGroups({ shown }: History): string[][] {
  const versions = shown.map((release) => release.version);
  return Array.from({ length: Math.ceil(versions.length / RELEASES_PER_REQUEST) }, (_, i) =>
    versions.slice(i * RELEASES_PER_REQUEST, (i + 1) * RELEASES_PER_REQUEST),
  );
}

/** Finds the package and checks the wanted version. The other releases follow with loadAdvisories. */
export async function lookUp(request: Request, signal?: AbortSignal): Promise<Lookup> {
  const { ecosystem, name } = request;
  const found = await loadPackage(ecosystem, name, signal);

  if (!found) {
    // Malware is usually deleted from the source, but its reports remain.
    const [records, elsewhere] = await Promise.all([
      loadRecordsOfPackage(ecosystem, name, signal),
      findElsewhere(name, ecosystem, signal),
    ]);
    const entries = mergeAliases(records.map((record) => toEntry(record, ecosystem, name, request.version ?? "0")));
    return { found: false, request, entries, elsewhere };
  }

  const finished = found.releases.filter((release) => !isPrerelease(release.version, ecosystem));
  const shown = (finished.length > 0 ? finished : found.releases).slice(-MAX_RELEASES);
  const version = request.version
    ? (findRelease({ releases: found.releases, ecosystem }, request.version)?.version ?? request.version)
    : found.latest!;

  const history = { ...found, ecosystem, shown };
  return { found: true, version, history, advisories: await loadAdvisories(history, [version], signal) };
}

export async function loadEntries({ ecosystem, name }: History, version: string, refs: AdvisoryRef[], signal?: AbortSignal): Promise<VulnerabilityEntry[]> {
  const records = await loadRecords(refs, signal);
  return mergeAliases(
    refs.flatMap(({ id }) => {
      const record = records.get(id);
      if (!record) return [toIncompleteEntry(id)];
      return record.withdrawn ? [] : [toEntry(record, ecosystem, name, version)];
    }),
  );
}

export interface Suggestion {
  version: string;
  /** Leaves the current major version (or minor version below 1.0). */
  breaking: boolean;
}

/** The closest newer release without a known vulnerability. */
export function suggest({ shown, ecosystem }: History, advisories: Advisories, version: string): Suggestion | null {
  const next = shown.find(
    (release) =>
      release.deprecated === undefined &&
      advisories.get(release.version)?.length === 0 &&
      variant(release.version, ecosystem) === variant(version, ecosystem) &&
      compareVersions(release.version, version, ecosystem) > 0,
  );
  return next ? { version: next.version, breaking: releaseLine(next.version) !== releaseLine(version) } : null;
}
