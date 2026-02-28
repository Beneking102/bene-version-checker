import type { OsvVulnerability, VulnerabilityEntry, Severity } from './types'
import { parseCvssScore, scoreToSeverity } from './cvss'

const OSV_QUERY  = 'https://api.osv.dev/v1/query'
const TIMEOUT_MS = 15_000

// Validate URL scheme — prevent javascript: / data: from OSV reference data
function safeUrl(url: string): string {
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '#'
    return url
  } catch {
    return '#'
  }
}

// Extract the highest CVSS score from an OSV vulnerability object
function extractScore(vuln: OsvVulnerability): number | null {
  let max = 0

  // Primary: parse CVSS vectors from severity array
  if (vuln.severity) {
    for (const s of vuln.severity) {
      const score = parseCvssScore(s.score)
      if (score > max) max = score
    }
  }

  // Fallback: pre-computed scores sometimes in database_specific
  if (max === 0 && vuln.database_specific) {
    const ds = vuln.database_specific
    if (typeof ds.cvss_v3 === 'number') {
      max = ds.cvss_v3
    } else if (typeof (ds.cvss as Record<string, unknown> | undefined)?.score === 'number') {
      max = (ds.cvss as Record<string, number>).score
    } else if (typeof ds.severity === 'string') {
      const sev = ds.severity.toUpperCase()
      if      (sev === 'CRITICAL') max = 9.5
      else if (sev === 'HIGH')     max = 8.0
      else if (sev === 'MEDIUM')   max = 5.0
      else if (sev === 'LOW')      max = 2.0
    }
  }

  return max > 0 ? max : null
}

function mapVuln(v: OsvVulnerability): VulnerabilityEntry {
  const score:    number | null = extractScore(v)
  const severity: Severity      = scoreToSeverity(score)
  const rawLink                 = v.references?.[0]?.url ?? `https://osv.dev/vulnerability/${v.id}`
  const affectedRanges: VulnerabilityEntry['affectedRanges'] = []

  // Collect ranges from all affected entries (a vuln may list multiple packages/modules).
  // Cap at 4 total to keep the UI readable.
  for (const affected of v.affected ?? []) {
    if (!affected.ranges) continue
    for (const r of affected.ranges) {
      const intro = r.events.find(e => e.introduced)?.introduced
      const fixed = r.events.find(e => e.fixed)?.fixed
      if (intro || fixed) {
        affectedRanges.push({ introduced: intro, fixed })
        if (affectedRanges.length >= 4) break
      }
    }
    if (affectedRanges.length >= 4) break
  }

  return {
    id:             v.id,
    summary:        v.summary ?? v.details?.slice(0, 120) ?? 'No description available',
    cvssScore:      score,
    severity,
    published:      v.published ?? null,
    link:           safeUrl(rawLink),
    affectedRanges,
  }
}

export async function scanPackage(
  name: string,
  version: string,
  ecosystem: string,
): Promise<VulnerabilityEntry[]> {
  const controller = new AbortController()
  const timer      = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const res = await fetch(OSV_QUERY, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ version, package: { name, ecosystem } }),
      signal:  controller.signal,
      next:    { revalidate: 0 },
    })
    clearTimeout(timer)

    if (!res.ok) throw new Error(`OSV API returned ${res.status}`)

    const data  = await res.json() as { vulns?: OsvVulnerability[] }
    const vulns = (data.vulns ?? []).map(mapVuln)

    // Sort by CVSS descending so highest risk is always first
    vulns.sort((a, b) => (b.cvssScore ?? 0) - (a.cvssScore ?? 0))
    return vulns
  } catch {
    clearTimeout(timer)
    throw new Error('Failed to query OSV vulnerability database')
  }
}
