// Server-side registry lookups — no CORS constraints here.
// All external traffic stays on the server; the browser only talks to /api/inspect.

import type { Ecosystem } from './types'

export interface RegistryInfo {
  latest:        string | null
  releaseDate:   string | null
  // true  = version confirmed to exist in this registry
  // false = version definitely does not exist (wrong version number)
  // null  = registry doesn't expose per-version existence (can't tell)
  versionExists: boolean | null
}

const TIMEOUT_MS = 8_000

async function get(url: string, headers?: Record<string, string>): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const r = await fetch(url, {
      headers,
      signal: controller.signal,
      next: { revalidate: 0 },  // no Next.js caching — always fresh
    })
    clearTimeout(timer)
    if (!r.ok) return null
    return r.json()
  } catch {
    clearTimeout(timer)
    return null
  }
}

// ── Per-ecosystem handlers ────────────────────────────────────────────────────

async function npm(name: string, version: string): Promise<RegistryInfo> {
  const d = await get(`https://registry.npmjs.org/${encodeURIComponent(name)}`) as Record<string, unknown> | null
  if (!d) return { latest: null, releaseDate: null, versionExists: null }
  const tags = d['dist-tags'] as Record<string, string> | undefined
  const time = d.time       as Record<string, string> | undefined
  const releaseDate = time?.[version] ?? null
  return {
    latest:        tags?.latest ?? null,
    releaseDate,
    // The 'time' map contains an entry for every published version.
    // If our version key isn't present, that version was never published.
    versionExists: time ? releaseDate !== null : null,
  }
}

async function pypi(name: string, version: string): Promise<RegistryInfo> {
  const d = await get(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`) as Record<string, unknown> | null
  if (!d) return { latest: null, releaseDate: null, versionExists: null }
  const info     = d.info     as Record<string, unknown>                                    | undefined
  const releases = d.releases as Record<string, Array<{ upload_time: string }>> | undefined
  const files    = releases?.[version] ?? []
  return {
    latest:        (info?.version as string) ?? null,
    releaseDate:   files[0]?.upload_time ?? null,
    // An empty array means the version exists but all files were deleted.
    // A missing key means the version was never released.
    versionExists: releases ? (version in releases) : null,
  }
}

async function maven(name: string): Promise<RegistryInfo> {
  const parts = name.split(':')
  const q     = parts.length >= 2 ? `g:${parts[0]}+AND+a:${parts[1]}` : `a:${name}`
  const d = await get(
    `https://search.maven.org/solrsearch/select?q=${q}&rows=1&wt=json`,
  ) as Record<string, unknown> | null
  if (!d) return { latest: null, releaseDate: null, versionExists: null }
  const docs = (d.response as Record<string, unknown> | undefined)?.docs as Array<Record<string, unknown>> | undefined
  // Maven Central search doesn't give per-version existence without querying artifacts directly.
  return { latest: (docs?.[0]?.latestVersion as string) ?? null, releaseDate: null, versionExists: null }
}

async function go(name: string, version: string): Promise<RegistryInfo> {
  const modPath = name.toLowerCase().split('/').map(encodeURIComponent).join('/')
  // Go module proxy canonical version format is v-prefixed (v1.2.3).
  // Add the prefix if the caller omitted it so the .info lookup succeeds.
  const goVersion = version.startsWith('v') ? version : `v${version}`

  // Fetch the latest info and the specific-version info in parallel.
  // proxy.golang.org/@v/{version}.info returns 404 (→ null) if the version doesn't exist.
  const [latestRaw, versionRaw] = await Promise.all([
    get(`https://proxy.golang.org/${modPath}/@latest`),
    get(`https://proxy.golang.org/${modPath}/@v/${encodeURIComponent(goVersion)}.info`),
  ])
  const latest  = latestRaw  as Record<string, unknown> | null
  const vInfo   = versionRaw as Record<string, unknown> | null

  return {
    latest:        (latest?.Version as string) ?? null,
    // Use the specific-version timestamp when available; fall back to latest's time.
    releaseDate:   (vInfo?.Time as string) ?? (latest?.Time as string) ?? null,
    versionExists: vInfo !== null,
  }
}

async function cratesio(name: string, version: string): Promise<RegistryInfo> {
  const d = await get(
    `https://crates.io/api/v1/crates/${encodeURIComponent(name)}`,
    { 'User-Agent': 'PackageInspector/1.0 (security research tool)' },
  ) as Record<string, unknown> | null
  if (!d) return { latest: null, releaseDate: null, versionExists: null }
  const crate    = d.crate    as Record<string, unknown>           | undefined
  const versions = d.versions as Array<Record<string, unknown>>   | undefined
  const vInfo    = versions?.find(v => v.num === version)
  return {
    latest:        (crate?.newest_version as string) ?? null,
    releaseDate:   (vInfo?.created_at     as string) ?? null,
    versionExists: versions ? vInfo !== undefined : null,
  }
}

async function rubygems(name: string, version: string): Promise<RegistryInfo> {
  // RubyGems has a direct version endpoint — use it to check existence.
  const [gemData, versionData] = await Promise.all([
    get(`https://rubygems.org/api/v1/gems/${encodeURIComponent(name)}.json`),
    get(`https://rubygems.org/api/v2/rubygems/${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}.json`),
  ])
  const gem = gemData as Record<string, unknown> | null
  return {
    latest:        (gem?.version as string) ?? null,
    releaseDate:   ((versionData as Record<string, unknown> | null)?.created_at as string) ?? null,
    versionExists: versionData !== null,
  }
}

async function nuget(name: string, version: string): Promise<RegistryInfo> {
  const d = await get(
    `https://api.nuget.org/v3-flatcontainer/${encodeURIComponent(name.toLowerCase())}/index.json`,
  ) as Record<string, unknown> | null
  if (!d) return { latest: null, releaseDate: null, versionExists: null }
  const versions = d.versions as string[] | undefined
  if (!versions?.length) return { latest: null, releaseDate: null, versionExists: false }
  // The flatcontainer list is upload-order, not semver-order, and can end with a pre-release.
  // Prefer the last stable version (no hyphen); fall back to last entry if only pre-releases exist.
  const stable = versions.filter(v => !v.includes('-'))
  // NuGet versions in the index are lowercase; compare case-insensitively.
  const exists = versions.some(v => v.toLowerCase() === version.toLowerCase())
  return {
    latest:        stable[stable.length - 1] ?? versions[versions.length - 1],
    releaseDate:   null,
    versionExists: exists,
  }
}

// Simple semver comparator: splits on '.' and compares segments numerically.
// Only used for stable version strings that have already had pre-release suffixes filtered out.
function semverDesc(a: string, b: string): number {
  const pa = a.split('.').map(s => parseInt(s, 10) || 0)
  const pb = b.split('.').map(s => parseInt(s, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pb[i] ?? 0) - (pa[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

async function packagist(name: string, version: string): Promise<RegistryInfo> {
  if (!name.includes('/')) return { latest: null, releaseDate: null, versionExists: null }
  const slash  = name.indexOf('/')
  const vendor = encodeURIComponent(name.slice(0, slash))
  const pkg    = encodeURIComponent(name.slice(slash + 1))
  const d = await get(`https://packagist.org/packages/${vendor}/${pkg}.json`) as Record<string, unknown> | null
  if (!d) return { latest: null, releaseDate: null, versionExists: null }
  const pack       = d.package as Record<string, unknown> | undefined
  const versionsMap = (pack?.versions as Record<string, unknown>) ?? {}
  const allVersions = Object.keys(versionsMap)
  // Stable: starts with a digit (excludes dev-* aliases) and has no pre-release hyphen segment
  const stable   = allVersions.filter(v => /^\d/.test(v) && !/-/.test(v)).sort(semverDesc)
  // Fall back to all numeric-start versions if no stable releases exist
  const fallback = allVersions.filter(v => /^\d/.test(v)).sort(semverDesc)
  // Packagist may prefix versions with 'v'; check both forms.
  const vNorm = version.replace(/^v/, '')
  const exists = allVersions.some(v => v === version || v === vNorm || v === `v${vNorm}`)
  return {
    latest:        stable[0] ?? fallback[0] ?? null,
    releaseDate:   null,
    versionExists: exists,
  }
}

// ── Registry page URL builder ─────────────────────────────────────────────────
// Returns a direct link to the queried version on its ecosystem's web UI.
// All inputs have already been validated by the API route before reaching here.

export function getRegistryUrl(ecosystem: string, name: string, version: string): string | null {
  switch (ecosystem) {
    case 'npm':
      // Scoped packages (@scope/name) keep the @ and inner slash as-is in the URL path.
      return `https://www.npmjs.com/package/${name}/v/${version}`

    case 'PyPI':
      return `https://pypi.org/project/${encodeURIComponent(name)}/${encodeURIComponent(version)}/`

    case 'Maven': {
      const colon = name.indexOf(':')
      if (colon < 0) return null
      const g = encodeURIComponent(name.slice(0, colon))
      const a = encodeURIComponent(name.slice(colon + 1))
      return `https://central.sonatype.com/artifact/${g}/${a}/${encodeURIComponent(version)}`
    }

    case 'Go':
      // Go module paths and semver tags are already URL-safe.
      return `https://pkg.go.dev/${name}@${version}`

    case 'crates.io':
      return `https://crates.io/crates/${encodeURIComponent(name)}/${encodeURIComponent(version)}`

    case 'RubyGems':
      return `https://rubygems.org/gems/${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}`

    case 'NuGet':
      return `https://www.nuget.org/packages/${encodeURIComponent(name)}/${encodeURIComponent(version)}`

    case 'Packagist': {
      const slash = name.indexOf('/')
      if (slash < 0) return null
      const vendor = encodeURIComponent(name.slice(0, slash))
      const pkg    = encodeURIComponent(name.slice(slash + 1))
      return `https://packagist.org/packages/${vendor}/${pkg}#${encodeURIComponent(version)}`
    }

    default:
      return null
  }
}

// ── Public entry point ────────────────────────────────────────────────────────

export async function getRegistryInfo(
  ecosystem: Ecosystem | string,
  name: string,
  version: string,
): Promise<RegistryInfo> {
  try {
    switch (ecosystem) {
      case 'npm':       return npm(name, version)
      case 'PyPI':      return pypi(name, version)
      case 'Maven':     return maven(name)
      case 'Go':        return go(name, version)
      case 'crates.io': return cratesio(name, version)
      case 'RubyGems':  return rubygems(name, version)
      case 'NuGet':     return nuget(name, version)
      case 'Packagist': return packagist(name, version)
      default:          return { latest: null, releaseDate: null, versionExists: null }
    }
  } catch {
    return { latest: null, releaseDate: null, versionExists: null }
  }
}
