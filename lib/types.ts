export const ECOSYSTEMS = [
  'npm', 'PyPI', 'Maven', 'Go', 'crates.io', 'RubyGems', 'NuGet', 'Packagist',
] as const

export type Ecosystem = (typeof ECOSYSTEMS)[number]

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN'

// ── OSV API shapes (minimal — only fields we use) ────────────────────────────

export interface OsvSeverity {
  type: string
  score: string
}

export interface OsvVulnerability {
  id: string
  summary?: string
  details?: string
  published?: string
  severity?: OsvSeverity[]
  affected?: Array<{
    ranges?: Array<{
      type: string
      events: Array<{ introduced?: string; fixed?: string }>
    }>
  }>
  references?: Array<{ type: string; url: string }>
  database_specific?: Record<string, unknown>
}

// ── Our processed output ─────────────────────────────────────────────────────

export interface AffectedRange {
  introduced?: string
  fixed?: string
}

export interface VulnerabilityEntry {
  id: string
  summary: string
  cvssScore: number | null
  severity: Severity
  published: string | null
  link: string
  affectedRanges: AffectedRange[]
}

export interface InspectResult {
  name:             string
  version:          string         // normalized (range operators stripped)
  originalVersion?: string         // raw input if it differed from normalized
  ecosystem:        string
  latest:           string | null
  releaseDate:      string | null
  registryUrl?:     string         // direct link to this version on its registry
  versionExists?:   boolean        // false = version not found in registry
  vulns:            VulnerabilityEntry[]
  warning?:         string         // shown when package not found in registry
}

export interface InspectError {
  error: string
  code: string
}
