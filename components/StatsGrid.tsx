import type { InspectResult } from '@/lib/types'
import { formatDateUS, formatDateEU } from '@/lib/format'

// Registry display labels — used for the "source" link on the Version Age card.
const REGISTRY_LABEL: Record<string, string> = {
  npm:         'npmjs.com',
  PyPI:        'pypi.org',
  Maven:       'search.maven.org',
  Go:          'pkg.go.dev',
  'crates.io': 'crates.io',
  RubyGems:    'rubygems.org',
  NuGet:       'nuget.org',
  Packagist:   'packagist.org',
}

function ageString(date: string): string {
  const d    = new Date(date)
  if (isNaN(d.getTime())) return 'Unknown'
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000)
  if (days < 30)  return `${days}d ago`
  if (days < 365) return `${Math.floor(days / 30)}mo ago`
  return `${(days / 365).toFixed(1)}y ago`
}

type Accent = 'cyan' | 'red' | 'orange' | 'green' | 'muted'

const TOP_BAR: Record<Accent, string> = {
  cyan:   'bg-[#00d4ff]',
  red:    'bg-red-500',
  orange: 'bg-orange-400',
  green:  'bg-[#00e676]',
  muted:  'bg-[#2a3344]',
}

const VAL_COLOR: Record<Accent, string> = {
  cyan:   'text-[#00d4ff]',
  red:    'text-red-500',
  orange: 'text-orange-400',
  green:  'text-[#00e676]',
  muted:  'text-[#6b7a94]',
}

function StatCard({
  label, value, subUS, subEU, sourceHref, sourceLabel, sub, accent,
}: {
  label:        string
  value:        string
  accent:       Accent
  sub?:         string        // plain sub line (non-date cards)
  subUS?:       string        // US date format: MM/DD/YYYY
  subEU?:       string        // EU date format: DD.MM.YYYY
  sourceHref?:  string        // link to the source registry page
  sourceLabel?: string        // label shown for the source link
}) {
  return (
    <div className="bg-[#111418] border border-[#1e2530] p-5 relative overflow-hidden">
      <div className={`absolute top-0 left-0 right-0 h-0.5 ${TOP_BAR[accent]}`} />
      <div className="font-mono text-[10px] text-[#6b7a94] tracking-widest uppercase mb-2">{label}</div>
      <div className={`font-mono text-[22px] font-semibold leading-none ${VAL_COLOR[accent]}`}>{value}</div>

      {/* Plain sub (non-date cards) */}
      {sub && (
        <div className="font-mono text-[11px] text-[#6b7a94] mt-1">{sub}</div>
      )}

      {/* Dual date formats */}
      {subUS && (
        <div className="font-mono text-[11px] text-[#6b7a94] mt-1 flex items-center gap-2">
          <span title="US format (MM/DD/YYYY)">{subUS}</span>
          <span className="text-[#2a3344]">·</span>
          <span title="EU format (DD.MM.YYYY)">{subEU}</span>
        </div>
      )}

      {/* Source link */}
      {sourceHref && sourceLabel && (
        <a
          href={sourceHref}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-[10px] text-[#4a5568] hover:text-[#00d4ff] transition-colors mt-1.5 inline-flex items-center gap-1"
        >
          ↗ {sourceLabel}
        </a>
      )}
    </div>
  )
}

export default function StatsGrid({ result }: { result: InspectResult }) {
  const { latest, releaseDate, vulns, version, ecosystem, registryUrl } = result
  const isLatest = latest !== null && latest === version
  const maxScore = vulns.length > 0 ? vulns[0].cvssScore : null

  // Age accent
  let ageAccent: Accent = 'muted'
  if (releaseDate) {
    const years = (Date.now() - new Date(releaseDate).getTime()) / (1000 * 60 * 60 * 24 * 365)
    ageAccent   = years > 5 ? 'red' : years > 3 ? 'orange' : years > 1 ? 'cyan' : 'green'
  }

  // CVSS accent
  let cvssAccent: Accent = 'muted'
  if (maxScore !== null) {
    cvssAccent = maxScore >= 7.0 ? 'red' : maxScore >= 4.0 ? 'orange' : 'green'
  }

  const registryLabel = REGISTRY_LABEL[ecosystem] ?? ecosystem

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
      <StatCard
        label="Version Age"
        value={releaseDate ? ageString(releaseDate) : '?'}
        subUS={releaseDate ? formatDateUS(releaseDate) : undefined}
        subEU={releaseDate ? formatDateEU(releaseDate) : undefined}
        sub={releaseDate ? undefined : 'No date data'}
        sourceHref={releaseDate ? registryUrl : undefined}
        sourceLabel={releaseDate ? registryLabel : undefined}
        accent={ageAccent}
      />
      <StatCard
        label="CVEs Found"
        value={String(vulns.length)}
        sub={vulns.length === 0 ? 'No known vulns' : 'Known vulnerabilities'}
        accent={vulns.length > 0 ? 'red' : 'green'}
      />
      <StatCard
        label="Highest CVSS"
        value={maxScore !== null ? maxScore.toFixed(1) : '—'}
        sub={maxScore !== null ? (vulns[0]?.severity ?? 'UNKNOWN') : 'No score data'}
        accent={cvssAccent}
      />
      <StatCard
        label="Latest Version"
        value={latest ?? '?'}
        sub={isLatest ? '✓ You are current' : latest ? '⚠ Update available' : 'Registry unavailable'}
        accent={isLatest ? 'green' : latest ? 'orange' : 'muted'}
      />
    </div>
  )
}
