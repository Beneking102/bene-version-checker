// Turns an OSV record into what the report shows for one package version.

import { scoreV3, severityFromScore } from "./cvss.ts";
import type { Ecosystem } from "./ecosystems.ts";
import type { Cvss, Severity, VulnerabilityEntry } from "./types.ts";
import { compareVersions } from "./versions.ts";

export interface OsvEvent {
  introduced?: string;
  fixed?: string;
  last_affected?: string;
}

export interface OsvRecord {
  id: string;
  aliases?: string[];
  summary?: string;
  details?: string;
  published?: string;
  withdrawn?: string;
  severity?: Array<{ type: string; score: string }>;
  affected?: Array<{
    package?: { name?: string; ecosystem?: string };
    ranges?: Array<{ type?: string; events?: OsvEvent[] }>;
    database_specific?: { cwes?: Array<{ cweId?: string }> };
  }>;
  references?: Array<{ type?: string; url?: string }>;
  database_specific?: { severity?: string; cwe_ids?: string[] };
}

export const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"] as const satisfies readonly Severity[];

const MAX_DETAILS = 6000;
const MAX_REFERENCES = 6;
const EMBEDDED_MALWARE = "CWE-506";

/** GitHub writes MODERATE where CVSS says MEDIUM. */
const NAMED_LEVELS: Record<string, Severity> = {
  CRITICAL: "CRITICAL",
  HIGH: "HIGH",
  MODERATE: "MEDIUM",
  MEDIUM: "MEDIUM",
  LOW: "LOW",
};

export function highestSeverity(entries: VulnerabilityEntry[]): Severity | null {
  return SEVERITIES.find((level) => entries.some((entry) => entry.severity === level)) ?? null;
}

/** Names are compared the way the source does it: PyPI ignores case and the kind of separator. */
const plain = (name: string) => name.toLowerCase().replace(/[-_.]+/g, "-");

/**
 * The version that closes the gap for this installed version. An advisory can cover
 * several packages and several release lines, so only the range around the version counts.
 */
export function findFix(record: OsvRecord, ecosystem: Ecosystem, name: string, version: string): string | null {
  const compare = (other: string) => compareVersions(version, other, ecosystem);
  for (const affected of record.affected ?? []) {
    if (affected.package?.ecosystem !== ecosystem || plain(affected.package.name ?? "") !== plain(name)) continue;
    for (const range of affected.ranges ?? []) {
      if (range.type === "GIT") continue; // commits instead of versions
      let inside = false;
      for (const { introduced, fixed, last_affected: last } of range.events ?? []) {
        if (introduced !== undefined) inside = introduced === "0" || compare(introduced) >= 0;
        else if (fixed !== undefined && inside && compare(fixed) < 0) return fixed;
        else if (fixed !== undefined || (last !== undefined && compare(last) > 0)) inside = false;
      }
    }
  }
  return null;
}

function readCvss(record: OsvRecord): Cvss | null {
  const vectors = (record.severity ?? []).flatMap(({ score }) => {
    const version = /^CVSS:(\d\.\d)\//.exec(score)?.[1];
    return version ? [{ version, vector: score, score: scoreV3(score) }] : [];
  });
  return vectors.find((entry) => entry.score !== null) ?? vectors[0] ?? null;
}

function httpsOnly(url: string | undefined): string | null {
  try {
    return url && new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export function toEntry(record: OsvRecord, ecosystem: Ecosystem, name: string, version: string): VulnerabilityEntry {
  const cweIds = [
    ...new Set([
      ...(record.database_specific?.cwe_ids ?? []),
      ...(record.affected ?? []).flatMap((item) => (item.database_specific?.cwes ?? []).flatMap((cwe) => cwe.cweId ?? [])),
    ]),
  ];
  const malicious = record.id.startsWith("MAL-") || cweIds.includes(EMBEDDED_MALWARE);
  const cvss = readCvss(record);
  const named = NAMED_LEVELS[record.database_specific?.severity?.toUpperCase() ?? ""];
  const details = record.details ?? "";

  return {
    id: record.id,
    aliases: record.aliases ?? [],
    summary: (record.summary ?? (details.split("\n").find((line) => line.trim()) ?? "No description available").slice(0, 200)).replaceAll("`", ""),
    details: details.length > MAX_DETAILS ? `${details.slice(0, MAX_DETAILS)}…` : details,
    severity: malicious ? "CRITICAL" : (named ?? severityFromScore(cvss?.score ?? null)),
    malicious,
    cvss,
    cweIds,
    fixedIn: findFix(record, ecosystem, name, version),
    references: (record.references ?? []).flatMap((ref) => httpsOnly(ref.url) ?? []).slice(0, MAX_REFERENCES),
    publishedAt: record.published ?? null,
    incomplete: false,
  };
}

/** Used if the advisory text could not be loaded: the finding itself must not get lost. */
export function toIncompleteEntry(id: string): VulnerabilityEntry {
  const malicious = id.startsWith("MAL-");
  return {
    id,
    aliases: [],
    summary: "This advisory applies, but its details could not be loaded.",
    details: "",
    severity: malicious ? "CRITICAL" : "UNKNOWN",
    malicious,
    cvss: null,
    cweIds: [],
    fixedIn: null,
    references: [],
    publishedAt: null,
    incomplete: true,
  };
}

/** GitHub's texts are the most complete, reports about malware add only a flag. */
const SOURCES = ["GHSA", "GO", "RUSTSEC", "PYSEC"];
const sourceRank = ({ id }: VulnerabilityEntry) => {
  const index = SOURCES.indexOf(id.split("-")[0]!);
  return id.startsWith("MAL-") ? SOURCES.length + 1 : index < 0 ? SOURCES.length : index;
};

/** The same problem is often listed by several databases. They refer to each other or to the same CVE number. */
export function mergeAliases(entries: VulnerabilityEntry[]): VulnerabilityEntry[] {
  const kept: VulnerabilityEntry[] = [];
  const names = (entry: VulnerabilityEntry) => [entry.id, ...entry.aliases];
  for (const entry of [...entries].sort((a, b) => sourceRank(a) - sourceRank(b))) {
    const own = new Set(names(entry));
    const twin = kept.find((other) => names(other).some((id) => own.has(id)));
    if (!twin) {
      kept.push(entry);
      continue;
    }
    twin.aliases = [...new Set([...twin.aliases, ...own])].filter((id) => id !== twin.id);
    twin.fixedIn ??= entry.fixedIn;
    if (entry.malicious) {
      twin.malicious = true;
      twin.severity = "CRITICAL";
    } else if (twin.severity === "UNKNOWN") {
      twin.severity = entry.severity;
      twin.cvss ??= entry.cvss;
    }
  }
  const rank = (entry: VulnerabilityEntry) => SEVERITIES.indexOf(entry.severity);
  return kept.sort((a, b) => rank(a) - rank(b) || (b.cvss?.score ?? 0) - (a.cvss?.score ?? 0));
}
