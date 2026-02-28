'use client'

import { useState, useEffect, useRef } from 'react'
import type { Ecosystem, InspectResult } from '@/lib/types'
import { ECOSYSTEMS }                    from '@/lib/types'
import { detectEcosystem, normalizeVersion, confidenceLabel } from '@/lib/detect'
import type { Detection }               from '@/lib/detect'
import StatsGrid                        from './StatsGrid'
import CveList                          from './CveList'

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

// ── Component ─────────────────────────────────────────────────────────────────

export default function Inspector() {
  const [pkgName,    setPkgName]    = useState('')
  const [pkgVersion, setPkgVersion] = useState('')
  const [ecosystem,  setEcosystem]  = useState<Ecosystem>('npm')
  const [detection,  setDetection]  = useState<Detection | null>(null)
  const [loading,    setLoading]    = useState(false)
  const [result,     setResult]     = useState<InspectResult | null>(null)
  const [error,      setError]      = useState<string | null>(null)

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
        <div className="flex flex-wrap items-center gap-3">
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

          {/* Detection reason tooltip */}
          {detection && detection.confidence !== 'low' && (
            <div className="font-mono text-[10px] text-[#6b7a94] mt-5">
              {detection.reason}
            </div>
          )}
        </div>

        {/* Hint */}
        <div className="mt-3 font-mono text-[11px] text-[#6b7a94]">{hint}</div>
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
            <div className="text-[#6b7a94] text-[11px] mt-0.5">and {ECO_LABEL[ecosystem]} registry</div>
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
                  <div className="font-mono text-[11px] px-2.5 py-1 border border-[#2a3344] text-[#6b7a94] line-through opacity-50">
                    {result.originalVersion}
                  </div>
                  <span className="text-[#6b7a94] font-mono text-[10px]">→</span>
                  <div className="font-mono text-[11px] px-2.5 py-1 border border-[#2a3344] text-[#6b7a94]">
                    {result.version}
                  </div>
                </>
              ) : (
                <div className="font-mono text-[11px] px-2.5 py-1 border border-[#2a3344] text-[#6b7a94]">
                  {result.version}
                </div>
              )}

              {result.latest && (
                <div className={`font-mono text-[11px] px-2.5 py-1 border ${
                  result.latest === result.version
                    ? 'border-[#00e676]/40 text-[#00e676] bg-[#00e676]/5'
                    : 'border-orange-400/40 text-orange-400 bg-orange-400/5'
                }`}>
                  latest: {result.latest}
                </div>
              )}
            </div>

            <div className="font-mono text-[12px] text-[#6b7a94] ml-auto">
              <span className="text-[#e8edf5]">{result.ecosystem}</span>
              {result.releaseDate && (
                <span className="ml-3">· released <span className="text-[#e8edf5]">{result.releaseDate.slice(0, 10)}</span></span>
              )}
            </div>
          </div>

          <StatsGrid result={result} />
          <CveList   result={result} />
        </div>
      )}
    </div>
  )
}
