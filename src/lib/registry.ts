// Release lists from https://docs.deps.dev/api/v3/ and, for PHP, from https://packagist.org/apidoc

import { ECOSYSTEM_IDS, ECOSYSTEMS, type Ecosystem } from "./ecosystems.ts";
import { requestJson } from "./request.ts";
import type { Package, Release } from "./types.ts";
import { compareVersions, isPrerelease } from "./versions.ts";

interface DepsDevPackage {
  versions?: Array<{
    versionKey: { version: string };
    publishedAt?: string;
    isDefault?: boolean;
    isDeprecated?: boolean;
    deprecatedReason?: string;
  }>;
}

interface PackagistPackage {
  package?: { abandoned?: boolean | string; versions?: Record<string, { time?: string }> };
}

/** Go lists every commit that was ever used as a version, for example v0.0.0-20140617234234-15216a0883d1. */
const GO_COMMIT = /-(?:0\.|[\w.]+\.)?\d{14}-[0-9a-f]{12}/;

const depsDevUrl = (system: string, name: string) => `https://api.deps.dev/v3/systems/${system}/packages/${encodeURIComponent(name)}`;

async function fromDepsDev(system: string, name: string, signal?: AbortSignal): Promise<{ releases: Release[]; latest?: string } | null> {
  const data = await requestJson<DepsDevPackage>(depsDevUrl(system, name), signal);
  if (!data) return null;
  const versions = (data.versions ?? []).filter(({ versionKey }) => !GO_COMMIT.test(versionKey.version));
  return {
    releases: versions.map((item) => ({
      version: item.versionKey.version,
      publishedAt: item.publishedAt ?? null,
      ...(item.isDeprecated ? { deprecated: item.deprecatedReason ?? "" } : {}),
    })),
    latest: versions.find((item) => item.isDefault)?.versionKey.version,
  };
}

async function fromPackagist(name: string, signal?: AbortSignal): Promise<{ releases: Release[]; latest?: string } | null> {
  const data = await requestJson<PackagistPackage>(`https://packagist.org/packages/${name}.json`, signal);
  if (!data?.package) return null;
  const { abandoned, versions = {} } = data.package;
  const deprecated = abandoned ? { deprecated: typeof abandoned === "string" ? `Use ${abandoned} instead` : "" } : {};
  return {
    // Branches such as "dev-master" and "11.x-dev" are not releases.
    releases: Object.entries(versions).flatMap(([version, { time }]) =>
      /^v?\d/.test(version) && !/dev$/.test(version) ? [{ version, publishedAt: time ?? null, ...deprecated }] : [],
    ),
  };
}

/** Null if the source does not list the package. */
export async function loadPackage(ecosystem: Ecosystem, name: string, signal?: AbortSignal): Promise<Package | null> {
  const system = ECOSYSTEMS[ecosystem].depsDev;
  const found = await (system ? fromDepsDev(system, name, signal) : fromPackagist(name, signal));
  if (!found || found.releases.length === 0) return null;
  const releases = found.releases.sort((a, b) => compareVersions(a.version, b.version, ecosystem));
  const newest = releases.findLast(({ version }) => !isPrerelease(version, ecosystem)) ?? releases.at(-1)!;
  // Maven sometimes names a beta as its default.
  const latest = found.latest && !isPrerelease(found.latest, ecosystem) ? found.latest : newest.version;
  return { name, releases, latest };
}

/** Other sources that have a package with this name, asked only if the chosen one does not. */
export async function findElsewhere(name: string, except: Ecosystem, signal?: AbortSignal): Promise<Ecosystem[]> {
  const candidates = ECOSYSTEM_IDS.filter((id) => id !== except && ECOSYSTEMS[id].depsDev && ECOSYSTEMS[id].validName.test(name));
  const hits = await Promise.all(
    candidates.map((id) => requestJson<DepsDevPackage>(depsDevUrl(ECOSYSTEMS[id].depsDev!, name), signal, { attempts: 1 }).catch(() => null)),
  );
  return candidates.filter((_, index) => (hits[index]?.versions?.length ?? 0) > 0);
}
