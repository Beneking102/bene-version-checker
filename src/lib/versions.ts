// Compares version numbers of eight package sources. The rules follow Semantic Versioning, PEP 440,
// Maven and RubyGems as far as they matter for the question "which release is newer?".

import type { Ecosystem } from "./ecosystems.ts";

/** Every suffix after the numbers marks a pre-release here. */
const STRICT = new Set<Ecosystem>(["npm", "crates.io", "Go", "NuGet"]);

/** Position relative to the release itself, which is 0. */
const WORDS: Record<string, number> = {
  dev: -6, alpha: -5, a: -5, beta: -4, b: -4, milestone: -3, m: -3, pre: -2, preview: -2, rc: -2, c: -2, cr: -2, snapshot: -1,
  final: 0, ga: 0, release: 0,
  post: 1, patch: 1, pl: 1, p: 1, sp: 1, rev: 1, r: 1,
};

interface Parts {
  numbers: number[];
  suffix: string[];
}

function parse(version: string): Parts {
  const [, numbers = "", suffix = ""] = /^v?(\d+(?:[.!]\d+)*)(.*)$/.exec(version.trim().toLowerCase().replace(/\+.*$/, "")) ?? [];
  return { numbers: numbers.split(/[.!]/).map(Number), suffix: suffix.match(/\d+|[a-z]+/g) ?? [] };
}

function rank(part: string | undefined, ecosystem: Ecosystem): number {
  if (part === undefined) return 0;
  if (STRICT.has(ecosystem)) return -1;
  if (/^\d/.test(part)) return 1;
  // Maven uses words such as "jre" for variants of a release, RubyGems treats every letter as a pre-release.
  return WORDS[part] ?? (ecosystem === "Maven" ? 1 : -2);
}

export function compareVersions(a: string, b: string, ecosystem: Ecosystem): number {
  const left = parse(a);
  const right = parse(b);
  for (let i = 0; i < Math.max(left.numbers.length, right.numbers.length); i++) {
    const difference = (left.numbers[i] ?? 0) - (right.numbers[i] ?? 0);
    if (difference !== 0) return difference;
  }
  for (let i = 0; i < Math.max(left.suffix.length, right.suffix.length); i++) {
    const x = left.suffix[i];
    const y = right.suffix[i];
    if (x === y) continue;
    if (i > 0 && (x === undefined || y === undefined)) return x === undefined ? -1 : 1;
    const difference = rank(x, ecosystem) - rank(y, ecosystem);
    if (difference !== 0) return difference;
    if (x === undefined || y === undefined) continue;
    const [m, n] = [Number(x), Number(y)];
    if (!Number.isNaN(m) && !Number.isNaN(n)) {
      if (m !== n) return m - n;
    } else if (!Number.isNaN(m) || !Number.isNaN(n)) return Number.isNaN(m) ? 1 : -1;
    else return x < y ? -1 : 1;
  }
  return 0;
}

export function isPrerelease(version: string, ecosystem: Ecosystem): boolean {
  const { suffix } = parse(version);
  // A development build can follow a finished release: 1.0.post1.dev2
  return rank(suffix[0], ecosystem) < 0 || (ecosystem === "PyPI" && suffix.includes("dev"));
}

/** Guava publishes every release as "-jre" and "-android". A suggestion must not switch between them. */
export function variant(version: string, ecosystem: Ecosystem): string {
  return ecosystem === "Maven" ? parse(version).suffix.filter((part) => /[a-z]/.test(part) && !(part in WORDS)).join("-") : "";
}

/** The release line a version belongs to, and whether leaving it usually breaks something. */
export function releaseLine(version: string): string {
  const [major = 0, minor = 0] = parse(version).numbers;
  return major === 0 ? `0.${minor}` : `${major}`;
}

export const majorOf = (version: string): number => parse(version).numbers[0] ?? 0;
