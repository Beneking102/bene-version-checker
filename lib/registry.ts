// Server-side registry lookups — no CORS constraints here.
// All external traffic stays on the server; the browser only talks to /api/inspect.

import type { Ecosystem } from './types'

export interface RegistryInfo {
  latest: string | null
  releaseDate: string | null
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
  if (!d) return { latest: null, releaseDate: null }
  const tags = d['dist-tags'] as Record<string, string> | undefined
  const time = d.time       as Record<string, string> | undefined
  return {
    latest:      tags?.latest        ?? null,
    releaseDate: time?.[version]     ?? null,
  }
}

async function pypi(name: string, version: string): Promise<RegistryInfo> {
  const d = await get(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`) as Record<string, unknown> | null
  if (!d) return { latest: null, releaseDate: null }
  const info     = d.info     as Record<string, unknown>                                    | undefined
  const releases = d.releases as Record<string, Array<{ upload_time: string }>> | undefined
  const files    = releases?.[version] ?? []
  return {
    latest:      (info?.version as string) ?? null,
    releaseDate: files[0]?.upload_time     ?? null,
  }
}

async function maven(name: string): Promise<RegistryInfo> {
  const parts = name.split(':')
  const q     = parts.length >= 2 ? `g:${parts[0]}+AND+a:${parts[1]}` : `a:${name}`
  const d = await get(
    `https://search.maven.org/solrsearch/select?q=${q}&rows=1&wt=json`,
  ) as Record<string, unknown> | null
  if (!d) return { latest: null, releaseDate: null }
  const docs = (d.response as Record<string, unknown> | undefined)?.docs as Array<Record<string, unknown>> | undefined
  return { latest: (docs?.[0]?.latestVersion as string) ?? null, releaseDate: null }
}

async function go(name: string): Promise<RegistryInfo> {
  const modPath = name.toLowerCase().split('/').map(encodeURIComponent).join('/')
  const d = await get(`https://proxy.golang.org/${modPath}/@latest`) as Record<string, unknown> | null
  if (!d) return { latest: null, releaseDate: null }
  return {
    latest:      (d.Version as string) ?? null,
    releaseDate: (d.Time    as string) ?? null,
  }
}

async function cratesio(name: string, version: string): Promise<RegistryInfo> {
  const d = await get(
    `https://crates.io/api/v1/crates/${encodeURIComponent(name)}`,
    { 'User-Agent': 'PackageInspector/1.0 (security research tool)' },
  ) as Record<string, unknown> | null
  if (!d) return { latest: null, releaseDate: null }
  const crate    = d.crate    as Record<string, unknown>               | undefined
  const versions = d.versions as Array<Record<string, unknown>> | undefined
  const vInfo    = versions?.find(v => v.num === version)
  return {
    latest:      (crate?.newest_version as string) ?? null,
    releaseDate: (vInfo?.created_at     as string) ?? null,
  }
}

async function rubygems(name: string): Promise<RegistryInfo> {
  const d = await get(`https://rubygems.org/api/v1/gems/${encodeURIComponent(name)}.json`) as Record<string, unknown> | null
  if (!d) return { latest: null, releaseDate: null }
  return { latest: (d.version as string) ?? null, releaseDate: null }
}

async function nuget(name: string): Promise<RegistryInfo> {
  const d = await get(
    `https://api.nuget.org/v3-flatcontainer/${encodeURIComponent(name.toLowerCase())}/index.json`,
  ) as Record<string, unknown> | null
  if (!d) return { latest: null, releaseDate: null }
  const versions = d.versions as string[] | undefined
  if (!versions?.length) return { latest: null, releaseDate: null }
  // The flatcontainer list is upload-order, not semver-order, and can end with a pre-release.
  // Prefer the last stable version (no hyphen); fall back to last entry if only pre-releases exist.
  const stable = versions.filter(v => !v.includes('-'))
  return { latest: stable[stable.length - 1] ?? versions[versions.length - 1], releaseDate: null }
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

async function packagist(name: string): Promise<RegistryInfo> {
  if (!name.includes('/')) return { latest: null, releaseDate: null }
  const slash  = name.indexOf('/')
  const vendor = encodeURIComponent(name.slice(0, slash))
  const pkg    = encodeURIComponent(name.slice(slash + 1))
  const d = await get(`https://packagist.org/packages/${vendor}/${pkg}.json`) as Record<string, unknown> | null
  if (!d) return { latest: null, releaseDate: null }
  const pack  = d.package as Record<string, unknown> | undefined
  const allVersions = Object.keys((pack?.versions as Record<string, unknown>) ?? {})
  // Stable: starts with a digit (excludes dev-* aliases) and has no pre-release hyphen segment
  const stable = allVersions.filter(v => /^\d/.test(v) && !/-/.test(v)).sort(semverDesc)
  // Fall back to all numeric-start versions if no stable releases exist
  const fallback = allVersions.filter(v => /^\d/.test(v)).sort(semverDesc)
  return { latest: stable[0] ?? fallback[0] ?? null, releaseDate: null }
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
      case 'Go':        return go(name)
      case 'crates.io': return cratesio(name, version)
      case 'RubyGems':  return rubygems(name)
      case 'NuGet':     return nuget(name)
      case 'Packagist': return packagist(name)
      default:          return { latest: null, releaseDate: null }
    }
  } catch {
    return { latest: null, releaseDate: null }
  }
}
