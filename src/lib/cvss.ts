// CVSS v3.0 / v3.1 base score, https://www.first.org/cvss/v3.1/specification-document

import type { Severity } from "./types.ts";

const WEIGHTS: Record<string, Record<string, number>> = {
  AV: { N: 0.85, A: 0.62, L: 0.55, P: 0.2 },
  AC: { L: 0.77, H: 0.44 },
  UI: { N: 0.85, R: 0.62 },
  C: { N: 0, L: 0.22, H: 0.56 },
  I: { N: 0, L: 0.22, H: 0.56 },
  A: { N: 0, L: 0.22, H: 0.56 },
};
const PRIVILEGES: Record<string, Record<string, number>> = {
  U: { N: 0.85, L: 0.62, H: 0.27 },
  C: { N: 0.85, L: 0.68, H: 0.5 },
};

function roundUp(value: number): number {
  const scaled = Math.round(value * 100_000);
  return scaled % 10_000 === 0 ? scaled / 100_000 : (Math.floor(scaled / 10_000) + 1) / 10;
}

/** Returns null if the vector is not a complete CVSS v3 base vector. */
export function scoreV3(vector: string): number | null {
  if (!/^CVSS:3\.[01]\//.test(vector)) return null;
  const metrics = new Map(vector.split("/").slice(1).map((part) => part.split(":") as [string, string]));

  const weight = (metric: string) => WEIGHTS[metric]?.[metrics.get(metric) ?? ""];
  const scope = metrics.get("S") ?? "";
  const [av, ac, ui, c, i, a] = ["AV", "AC", "UI", "C", "I", "A"].map(weight);
  const pr = PRIVILEGES[scope]?.[metrics.get("PR") ?? ""];
  if ([av, ac, ui, c, i, a, pr].some((value) => value === undefined)) return null;

  const base = 1 - (1 - c!) * (1 - i!) * (1 - a!);
  const changed = scope === "C";
  const impact = changed ? 7.52 * (base - 0.029) - 3.25 * (base - 0.02) ** 15 : 6.42 * base;
  if (impact <= 0) return 0;

  const exploitability = 8.22 * av! * ac! * pr! * ui!;
  return roundUp(Math.min((changed ? 1.08 : 1) * (impact + exploitability), 10));
}

export function severityFromScore(score: number | null): Severity {
  if (score === null || score <= 0) return "UNKNOWN";
  if (score >= 9) return "CRITICAL";
  if (score >= 7) return "HIGH";
  if (score >= 4) return "MEDIUM";
  return "LOW";
}
