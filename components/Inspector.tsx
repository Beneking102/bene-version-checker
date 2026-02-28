'use client'

import { useState, useEffect, useRef } from 'react'
import type { Ecosystem, InspectResult } from '@/lib/types'
import { ECOSYSTEMS }                    from '@/lib/types'
import { detectEcosystem, normalizeVersion, confidenceLabel } from '@/lib/detect'
import type { Detection }               from '@/lib/detect'
import { formatDateUS, formatDateEU }   from '@/lib/format'
import StatsGrid                        from './StatsGrid'
import CveList                          from './CveList'

// ── Plain-text report builder (used by the Copy button) ──────────────────────

function buildReport(r: InspectResult): string {
  const sep   = '─'.repeat(52)
  const lines: string[] = [
    'bene-version-checker — Package Security Report',
    `Generated:  ${new Date().toISOString()}`,
    '',
    `Package:    ${r.name}`,
    `Version:    ${r.version}${r.originalVersion ? ` (input: ${r.originalVersion})` : ''}`,
    `Ecosystem:  ${r.ecosystem}`,
  ]
  if (r.releaseDate) {
    lines.push(`Released:   ${formatDateUS(r.releaseDate)} · ${formatDateEU(r.releaseDate)}`)
  }
  if (r.latest) {
    lines.push(`Latest:     ${r.latest}${r.latest === r.version ? ' (current)' : ' ← update available'}`)
  }
  lines.push('', `CVEs Found: ${r.vulns.length}`)
  const top = r.vulns[0]
  if (top?.cvssScore !== null && top?.cvssScore !== undefined) {
    lines.push(`Highest:    ${top.cvssScore.toFixed(1)} (${top.severity})`)
  }
  if (r.vulns.length > 0) {
    for (const v of r.vulns) {
      lines.push('', sep, v.id, `Severity:   ${v.severity}`)
      if (v.cvssScore !== null) lines.push(`CVSS:       ${v.cvssScore.toFixed(1)}`)
      if (v.published)          lines.push(`Published:  ${formatDateUS(v.published)}`)
      lines.push(`Summary:    ${v.summary}`)
      if (v.affectedRanges.length > 0) {
        const rangeStr = v.affectedRanges
          .map(rng => [rng.introduced && `≥ ${rng.introduced}`, rng.fixed && `< ${rng.fixed}`].filter(Boolean).join(' '))
          .join(', ')
        lines.push(`Ranges:     ${rangeStr}`)
      }
      lines.push(`Link:       ${v.link}`)
    }
    lines.push(sep)
  }
  lines.push('', 'Data sources:', '  · OSV.dev (https://osv.dev)')
  if (r.registryUrl) {
    const label = REGISTRY_LABEL[r.ecosystem] ?? r.ecosystem
    lines.push(`  · ${label} (${r.registryUrl})`)
  }
  lines.push(
    '',
    'Note: OSV only reports publicly disclosed CVEs. Always verify manually,',
    '      check the package changelog and security advisories, and run your',
    '      dependency manager\'s own audit tools before making security decisions.',
  )
  return lines.join('\n')
}

// ── Registry homepage labels (for the Sources panel) ─────────────────────────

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

// ── Ecosystem display labels ──────────────────────────────────────────────────

const ECO_LABEL: Record<Ecosystem, string> = {
  npm:         'npm (JS/TS)',
  PyPI:        'PyPI (Python)',
  Maven:       'Maven (Java)',
  Go:          'Go',
  'crates.io': 'crates.io (Rust)',
  RubyGems:    'RubyGems (Ruby)',
  NuGet:       'NuGet (.NET)',
  Packagist:   'Packagist (PHP)',
}

// ── Config files hint per ecosystem ──────────────────────────────────────────

const ECO_HINT: Record<Ecosystem, string> = {
  npm:         '// Found in: package.json, package-lock.json, yarn.lock',
  PyPI:        '// Found in: requirements.txt, pyproject.toml, setup.py, Pipfile',
  Maven:       '// Found in: pom.xml  ·  format: groupId:artifactId',
  Go:          '// Found in: go.mod  ·  full module path e.g. github.com/gin-gonic/gin',
  'crates.io': '// Found in: Cargo.toml, Cargo.lock',
  RubyGems:    '// Found in: Gemfile, Gemfile.lock',
  NuGet:       '// Found in: .csproj, packages.config, .nuspec',
  Packagist:   '// Found in: composer.json, composer.lock  ·  format: vendor/package',
}

// ── Quick-fill examples (one per ecosystem) ───────────────────────────────────

const EXAMPLES: {
  label: string
  name: string
  version: string
  ecosystem: Ecosystem
}[] = [
  // Each example is a real package/version pair with known CVEs so the demo is meaningful.
  { label: 'lodash@4.17.20',            name: 'lodash',                          version: '4.17.20', ecosystem: 'npm'        },
  { label: 'Pillow 9.1.0',              name: 'Pillow',                          version: '9.1.0',   ecosystem: 'PyPI'       },
  { label: 'log4j-core 2.14.1',         name: 'org.apache.logging.log4j:log4j-core', version: '2.14.1', ecosystem: 'Maven'   },
  { label: 'gin v1.6.3',                name: 'github.com/gin-gonic/gin',        version: 'v1.6.3',  ecosystem: 'Go'         },
  { label: 'openssl-sys 0.9.71',        name: 'openssl-sys',                     version: '0.9.71',  ecosystem: 'crates.io'  },
  { label: 'rails 6.1.4',              name: 'rails',                           version: '6.1.4',   ecosystem: 'RubyGems'   },
  { label: 'Newtonsoft.Json 13.0.1',    name: 'Newtonsoft.Json',                 version: '13.0.1',  ecosystem: 'NuGet'      },
  { label: 'laravel/framework 9.0.0',   name: 'laravel/framework',               version: '9.0.0',   ecosystem: 'Packagist'  },
]

// ── Shared input style ────────────────────────────────────────────────────────

const INPUT_CLS =
  'bg-[#0a0c0f] border border-[#2a3344] text-[#e8edf5] font-mono text-sm ' +
  'px-3.5 py-3 outline-none transition-all w-full ' +
  'focus:border-[#00d4ff] focus:shadow-[0_0_0_1px_rgba(0,212,255,0.15)]'

// ── Detection confidence badge ────────────────────────────────────────────────

function DetectionBadge({ detection }: { detection: Detection }) {
  const label = confidenceLabel(detection.confidence)
  if (!label) return null

  const color =
    detection.confidence === 'high'   ? 'text-[#00d4ff] border-[#00d4ff]/30 bg-[#00d4ff]/5'
    : 'text-yellow-400 border-yellow-400/30 bg-yellow-400/5'

  return (
    <span
      className={`inline-flex items-center gap-1 font-mono text-[9px] px-2 py-0.5 border tracking-widest uppercase ${color}`}
      title={detection.reason}
    >
      ◆ {label}
    </span>
  )
}

// ── Version badge — plain or linked ──────────────────────────────────────────

function VersionBadge({
  version, className, href,
}: {
  version: string
  className: string
  href?: string
}) {
  const base = `font-mono text-[11px] px-2.5 py-1 border ${className}`
  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={`${base} hover:border-[#00d4ff]/60 hover:text-[#00d4ff] transition-colors`}
        title="View on registry"
      >
        {version} ↗
      </a>
    )
  }
  return <div className={base}>{version}</div>
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function Inspector() {
  const [pkgName,    setPkgName]    = useState('')
  const [pkgVersion, setPkgVersion] = useState('')
  const [ecosystem,  setEcosystem]  = useState<Ecosystem>('npm')
  const [detection,  setDetection]  = useState<Detection | null>(null)
  const [loading,    setLoading]    = useState(false)
  const [result,     setResult]     = useState<InspectResult | null>(null)
  const [error,      setError]      = useState<string | null>(null)
  const [copied,     setCopied]     = useState(false)

  // Tracks whether the user has manually overridden the ecosystem dropdown.
  // Resets whenever the package name is fully cleared.
  const manualOverride = useRef(false)

  // ── Auto-detect ecosystem from package name ─────────────────────────────
  useEffect(() => {
    const name = pkgName.trim()

    if (!name) {
      manualOverride.current = false
      setDetection(null)
      return
    }

    const d = detectEcosystem(name)
    setDetection(d)

    // Only auto-update the dropdown for high/medium confidence and only if
    // the user hasn't manually chosen a different ecosystem for this input.
    if (!manualOverride.current && (d.confidence === 'high' || d.confidence === 'medium')) {
      setEcosystem(d.ecosystem)
    }
  }, [pkgName])

  // ── Compute normalized version for display ──────────────────────────────
  const normalizedVersion = normalizeVersion(pkgVersion.trim(), ecosystem)
  const versionWasNormalized =
    pkgVersion.trim() !== '' &&
    normalizedVersion !== pkgVersion.trim()

  function handleEcosystemChange(eco: Ecosystem) {
    manualOverride.current = true
    setEcosystem(eco)
    setResult(null)
    setError(null)
  }

  // ── Smart paste: "name@version" or "name==version" → auto-split ────────
  // Triggered on paste into the name field only, so normal typing is unaffected.
  function handleNamePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData('text').trim()

    // Pattern: last @ not at position 0 (handles scoped npm like @babel/core@7.0.0)
    const lastAt = pasted.lastIndexOf('@')
    if (lastAt > 0) {
      const potentialVersion = pasted.slice(lastAt + 1)
      if (/^v?\d/.test(potentialVersion)) {
        e.preventDefault()
        setPkgName(pasted.slice(0, lastAt))
        setPkgVersion(potentialVersion)
        return
      }
    }

    // PyPI style: requests==2.28.0  or  Django>=4.0
    const eqMatch = pasted.match(/^([^\s=<>!~^]+)[=<>!~^]{1,3}([^\s,]+)$/)
    if (eqMatch) {
      const potentialVersion = eqMatch[2].replace(/^[~^><=!]+/, '')
      if (/^\d/.test(potentialVersion)) {
        e.preventDefault()
        setPkgName(eqMatch[1])
        setPkgVersion(potentialVersion)
      }
    }
  }

  // ── Quick-fill example ──────────────────────────────────────────────────
  function fillExample(ex: typeof EXAMPLES[number]) {
    manualOverride.current = true
    setPkgName(ex.name)
    setPkgVersion(ex.version)
    setEcosystem(ex.ecosystem)
    setResult(null)
    setError(null)
  }

  // ── Scan ────────────────────────────────────────────────────────────────
  async function scan() {
    if (loading) return
    const name    = pkgName.trim()
    const version = pkgVersion.trim()

    if (!name)    { setError('Enter a package name.');   return }
    if (!version) { setError('Enter a version number.'); return }

    setLoading(true)
    setError(null)
    setResult(null)

    try {
      const res  = await fetch('/api/inspect', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ name, version, ecosystem }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError((data as { error?: string }).error ?? 'An unknown error occurred.')
        return
      }
      setResult(data as InspectResult)
    } catch {
      setError('Network error — check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') scan()
  }

  async function copyReport() {
    if (!result) return
    try {
      await navigator.clipboard.writeText(buildReport(result))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard API not available (e.g. non-HTTPS dev env) — silently ignore
    }
  }

  const hint = ECO_HINT[ecosystem]

  return (
    <div>
      {/* ── Input card ────────────────────────────────────────────────── */}
      <div className="bg-[#111418] border border-[#1e2530] border-l-2 border-l-[#00d4ff]/40 p-7 mb-8">

        {/* Row 1: Name + Version + Scan */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px_auto] gap-3 items-end mb-4">

          {/* Package Name */}
          <div className="flex flex-col gap-1.5">
            <label className="font-mono text-[10px] text-[#00d4ff] tracking-[2px] uppercase">
              Package Name
            </label>
            <input
              type="text"
              value={pkgName}
              onChange={e => setPkgName(e.target.value)}
              onPaste={handleNamePaste}
              onKeyDown={onKeyDown}
              placeholder="lodash · org.springframework:spring-core · github.com/gin-gonic/gin"
              maxLength={200}
              autoComplete="off"
              spellCheck={false}
              className={INPUT_CLS}
            />
          </div>

          {/* Version */}
          <div className="flex flex-col gap-1.5">
            <label className="font-mono text-[10px] text-[#00d4ff] tracking-[2px] uppercase">
              Version
            </label>
            <input
              type="text"
              value={pkgVersion}
              onChange={e => setPkgVersion(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="1.0.0  or  ^1.0.0  or  ~=1.0"
              maxLength={100}
              autoComplete="off"
              spellCheck={false}
              className={INPUT_CLS}
            />
            {/* Normalization hint */}
            {versionWasNormalized && (
              <div className="font-mono text-[10px] text-[#6b7a94]">
                <span className="text-[#00d4ff]/60">→</span> querying: <span className="text-[#e8edf5]">{normalizedVersion}</span>
              </div>
            )}
          </div>

          {/* Scan button */}
          <button
            onClick={scan}
            disabled={loading}
            className="
              bg-[#00d4ff] text-black font-mono text-[13px] font-semibold
              px-7 py-3 tracking-widest uppercase whitespace-nowrap
              hover:bg-[#00eeff] hover:-translate-y-px active:translate-y-0
              disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none
              transition-all self-end
            "
          >
            {loading ? '·····' : '▶ Scan'}
          </button>
        </div>

        {/* Row 2: Ecosystem selector + detection badge */}
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <div className="flex flex-col gap-1.5">
            <label className="font-mono text-[10px] text-[#00d4ff] tracking-[2px] uppercase flex items-center gap-2">
              Ecosystem
              {detection && <DetectionBadge detection={detection} />}
            </label>
            <select
              value={ecosystem}
              onChange={e => handleEcosystemChange(e.target.value as Ecosystem)}
              className={`${INPUT_CLS} w-52 cursor-pointer appearance-none`}
            >
              {ECOSYSTEMS.map(eco => (
                <option key={eco} value={eco} className="bg-[#111]">
                  {ECO_LABEL[eco]}
                </option>
              ))}
            </select>
          </div>

          {/* Detection reason */}
          {detection && detection.confidence !== 'low' && (
            <div className="font-mono text-[10px] text-[#6b7a94] mt-5">
              {detection.reason}
            </div>
          )}
        </div>

        {/* Hint + quick examples */}
        <div className="font-mono text-[11px] text-[#6b7a94] mb-3">{hint}</div>

        {/* Examples row */}
        <div className="flex flex-wrap gap-2 items-center">
          <span className="font-mono text-[10px] text-[#4a5568] tracking-widest uppercase shrink-0">
            Examples:
          </span>
          {EXAMPLES.map(ex => (
            <button
              key={ex.label}
              onClick={() => fillExample(ex)}
              className="
                font-mono text-[10px] px-2.5 py-1
                border border-[#2a3344] text-[#6b7a94]
                hover:border-[#00d4ff]/50 hover:text-[#00d4ff] hover:bg-[#00d4ff]/5
                transition-colors
              "
              title={`${ex.name} · ${ex.version} · ${ex.ecosystem}`}
            >
              {ex.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Warning (package not found / ambiguous) ───────────────────── */}
      {result?.warning && (
        <div className="bg-yellow-500/5 border border-yellow-500/30 px-5 py-4 font-mono text-[12px] text-yellow-400 mb-4 flex items-start gap-3">
          <span className="shrink-0">⚠</span>
          <span>{result.warning}</span>
        </div>
      )}

      {/* ── Error ─────────────────────────────────────────────────────── */}
      {error && (
        <div className="bg-red-500/5 border border-red-500/30 px-5 py-4 font-mono text-[13px] text-red-400 mb-6">
          ✕ {error}
        </div>
      )}

      {/* ── Loading ───────────────────────────────────────────────────── */}
      {loading && (
        <div className="bg-[#111418] border border-[#1e2530] px-5 py-5 font-mono text-[12px] text-[#00d4ff] flex items-center gap-3 mb-6">
          <div className="w-4 h-4 border-2 border-[#2a3344] border-t-[#00d4ff] rounded-full animate-spin shrink-0" />
          <div>
            <div>Querying OSV vulnerability database&hellip;</div>
            <div className="text-[#6b7a94] text-[11px] mt-0.5">
              OSV aggregates NVD · GitHub Advisory DB · {ECO_LABEL[ecosystem]} advisory feeds · and more
            </div>
          </div>
        </div>
      )}

      {/* ── Results ───────────────────────────────────────────────────── */}
      {result && (
        <div className="animate-fade-up">

          {/* Package info bar */}
          <div className="bg-[#111418] border border-[#1e2530] px-5 py-4 flex items-center gap-4 flex-wrap mb-6">
            <div className="font-mono text-[16px] font-semibold text-[#e8edf5]">{result.name}</div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Show original → normalized if different */}
              {result.originalVersion ? (
                <>
                  <VersionBadge
                    version={result.originalVersion}
                    className="border-[#2a3344] text-[#6b7a94] line-through opacity-50"
                  />
                  <span className="text-[#6b7a94] font-mono text-[10px]">→</span>
                  <VersionBadge
                    version={result.version}
                    className="border-[#2a3344] text-[#6b7a94]"
                    href={result.registryUrl}
                  />
                </>
              ) : (
                <VersionBadge
                  version={result.version}
                  className="border-[#2a3344] text-[#6b7a94]"
                  href={result.registryUrl}
                />
              )}

              {/* Version-not-found pill — shown when the registry confirmed the version doesn't exist */}
              {result.versionExists === false && (
                <span className="font-mono text-[10px] px-2.5 py-1 border border-red-500/40 text-red-400 bg-red-500/5">
                  ✕ not in registry
                </span>
              )}

              {result.latest && (
                <VersionBadge
                  version={`latest: ${result.latest}`}
                  className={
                    result.latest === result.version
                      ? 'border-[#00e676]/40 text-[#00e676] bg-[#00e676]/5'
                      : 'border-orange-400/40 text-orange-400 bg-orange-400/5'
                  }
                />
              )}
            </div>

            <div className="ml-auto flex items-center gap-4 flex-wrap justify-end">
              <div className="font-mono text-[12px] text-[#6b7a94] text-right">
                <span className="text-[#e8edf5]">{result.ecosystem}</span>
                {result.releaseDate && (
                  <span className="ml-3">
                    · released{' '}
                    <span className="text-[#e8edf5]" title="US format">{formatDateUS(result.releaseDate)}</span>
                    <span className="text-[#4a5568] mx-1">·</span>
                    <span className="text-[#e8edf5]" title="EU format">{formatDateEU(result.releaseDate)}</span>
                  </span>
                )}
              </div>
              <button
                onClick={copyReport}
                className="
                  font-mono text-[10px] px-3 py-1.5
                  border border-[#2a3344] text-[#6b7a94]
                  hover:border-[#00d4ff]/50 hover:text-[#00d4ff] hover:bg-[#00d4ff]/5
                  transition-colors whitespace-nowrap
                "
                title="Copy plain-text report to clipboard"
              >
                {copied ? '✓ Copied' : '⎘ Copy report'}
              </button>
            </div>
          </div>

          <StatsGrid result={result} />
          <CveList   result={result} />

          {/* ── Data sources ──────────────────────────────────────── */}
          <div className="mt-8 pt-5 border-t border-[#1e2530]">
            <div className="font-mono text-[10px] text-[#4a5568] tracking-widest uppercase mb-3">
              {'// Data Sources'}
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <a
                href="https://osv.dev"
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-[11px] text-[#6b7a94] hover:text-[#00d4ff] transition-colors flex items-center gap-1.5"
              >
                <span className="text-[#00d4ff]/60">◆</span>
                OSV.dev — vulnerability data (NVD · GitHub Advisory DB · ecosystem feeds)
              </a>
              {result.registryUrl ? (
                <a
                  href={result.registryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[11px] text-[#6b7a94] hover:text-[#00d4ff] transition-colors flex items-center gap-1.5"
                >
                  <span className="text-[#00d4ff]/60">◆</span>
                  {REGISTRY_LABEL[result.ecosystem] ?? result.ecosystem} — registry &amp; release date
                </a>
              ) : (
                <span className="font-mono text-[11px] text-[#4a5568] flex items-center gap-1.5">
                  <span className="text-[#2a3344]">◆</span>
                  {REGISTRY_LABEL[result.ecosystem] ?? result.ecosystem} — registry &amp; release date
                </span>
              )}
            </div>
          </div>

          {/* ── Disclaimer ────────────────────────────────────────── */}
          <p className="font-mono text-[10px] text-[#4a5568] mt-4 leading-relaxed">
            Data is sourced from public databases and registries and may be incomplete or delayed.
            Always verify results manually and consult the package&apos;s own changelog, security advisories,
            and your dependency manager&apos;s audit tools before making security decisions.
          </p>
        </div>
      )}
    </div>
  )
}
