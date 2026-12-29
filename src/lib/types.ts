export type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "UNKNOWN";

export interface Cvss {
  version: string;
  vector: string;
  /** Null for CVSS 4.0, whose score needs the official lookup tables. */
  score: number | null;
}

export interface VulnerabilityEntry {
  id: string;
  aliases: string[];
  summary: string;
  details: string;
  severity: Severity;
  malicious: boolean;
  cvss: Cvss | null;
  cweIds: string[];
  fixedIn: string | null;
  references: string[];
  publishedAt: string | null;
  /** The advisory applies, but its text could not be loaded. */
  incomplete: boolean;
}

export interface Release {
  version: string;
  /** Missing for some old or unlisted releases. */
  publishedAt: string | null;
  /** Reason given by the maintainers, or an empty text. Undefined if the release is not deprecated. */
  deprecated?: string;
}

export interface Package {
  name: string;
  /** Oldest version first. */
  releases: Release[];
  latest: string | null;
}
