import type { InspectResult, VulnerabilityEntry } from '@/lib/types'
import SeverityBadge from './SeverityBadge'
import { formatDate } from '@/lib/format'

function scoreColor(score: number | null): string {
  if (score === null) return 'text-[#6b7a94]'
  if (score >= 9.0)   return 'text-red-500'
  if (score >= 7.0)   return 'text-red-400'
  if (score >= 4.0)   return 'text-orange-400'
  return 'text-yellow-400'
}

function leftBorder(severity: VulnerabilityEntry['severity']): string {
  return severity === 'CRITICAL' ? 'border-l-red-600'
    : severity === 'HIGH'        ? 'border-l-red-400'
    : severity === 'MEDIUM'      ? 'border-l-orange-400'
    : severity === 'LOW'         ? 'border-l-yellow-400'
    :                              'border-l-[#2a3344]'
}

function CveItem({ vuln }: { vuln: VulnerabilityEntry }) {
  return (
    <a
      href={vuln.link}
      target="_blank"
      rel="noopener noreferrer"
      className={`
        bg-[#111418] border border-[#1e2530] border-l-[3px] ${leftBorder(vuln.severity)}
        p-4 grid grid-cols-[140px_70px_1fr] md:grid-cols-[140px_70px_1fr_auto] gap-4 items-start
        hover:bg-[#181c22] hover:border-[#2a3344] transition-colors no-underline text-inherit
        animate-fade-up
      `}
    >
      {/* ID + severity badge + affected ranges */}
      <div>
        <div className="font-mono text-[13px] font-semibold text-[#e8edf5]">{vuln.id}</div>
        <div className="mt-1.5">
          <SeverityBadge severity={vuln.severity} />
        </div>
        {vuln.affectedRanges.map((r, i) => (
          <div key={i} className="mt-1">
            <span className="font-mono text-[10px] px-2 py-0.5 bg-[rgba(0,212,255,0.05)] border border-[rgba(0,212,255,0.15)] text-[#0099bb]">
              {r.introduced && `≥ ${r.introduced}`}{r.fixed && ` < ${r.fixed}`}
            </span>
          </div>
        ))}
      </div>

      {/* CVSS score */}
      <div>
        <div className={`font-mono text-[18px] font-semibold leading-none ${scoreColor(vuln.cvssScore)}`}>
          {vuln.cvssScore !== null && vuln.cvssScore > 0 ? vuln.cvssScore.toFixed(1) : '—'}
        </div>
        <div className="font-mono text-[9px] tracking-widest uppercase text-[#6b7a94] mt-0.5">CVSS</div>
      </div>

      {/* Summary */}
      <div className="text-[13px] text-[#6b7a94] leading-relaxed">
        {vuln.summary.length > 160 ? `${vuln.summary.slice(0, 160)}…` : vuln.summary}
      </div>

      {/* Published date (hidden on mobile) */}
      <div className="hidden md:block font-mono text-[11px] text-[#6b7a94] text-right whitespace-nowrap">
        {formatDate(vuln.published)}
      </div>
    </a>
  )
}

export default function CveList({ result }: { result: InspectResult }) {
  const { vulns, name, version } = result
  const topVuln = vulns[0] ?? null

  return (
    <div>
      {/* ── Top CVE banner ── */}
      {topVuln && topVuln.cvssScore !== null && topVuln.cvssScore > 0 && (
        <div className="bg-red-950/20 border border-red-500/30 p-4 mb-4 flex items-center gap-4">
          <div className="min-w-0">
            <div className="font-mono text-[10px] text-red-400 tracking-widest uppercase">
              ▲ Highest severity vulnerability
            </div>
            <div className="font-mono text-[15px] font-semibold text-red-300 mt-0.5">
              {topVuln.id}
            </div>
            <div className="font-mono text-[12px] text-[#6b7a94] mt-1 truncate">
              {topVuln.summary.slice(0, 90)}{topVuln.summary.length > 90 ? '…' : ''}
            </div>
          </div>
          <div className="font-mono text-[28px] font-semibold text-red-500 ml-auto shrink-0">
            {topVuln.cvssScore.toFixed(1)}
          </div>
        </div>
      )}

      {/* ── Section header ── */}
      <div className="flex items-center justify-between mb-3">
        <div className="font-mono text-[11px] tracking-widest uppercase text-[#6b7a94]">
          {'// CVE Vulnerabilities'}
        </div>
        <div className="font-mono text-[11px] px-2.5 py-0.5 border border-[#2a3344] text-[#e8edf5]">
          {vulns.length} found
        </div>
      </div>

      {/* ── List ── */}
      {vulns.length === 0 ? (
        <div className="bg-[#111418] border border-[#1e2530] p-8 text-center font-mono">
          <div className="text-[14px] text-[#00e676]">
            ✓ No known vulnerabilities for {name}@{version}
          </div>
          <p className="text-[12px] text-[#6b7a94] mt-1.5">
            Source: OSV.dev — Google&apos;s Open Source Vulnerability database
          </p>
          <p className="text-[11px] text-[#4a5568] mt-2 max-w-sm mx-auto leading-relaxed">
            OSV only reports publicly disclosed CVEs. Always verify manually and review the package&apos;s own changelog and security advisories.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {vulns.map(v => <CveItem key={v.id} vuln={v} />)}
        </div>
      )}
    </div>
  )
}
