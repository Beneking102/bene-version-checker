// Ecosystem auto-detection and version normalization.
// Pure functions — safe to import in both client and server code.

import type { Ecosystem } from './types'

export type DetectionConfidence = 'high' | 'medium' | 'low'

export interface Detection {
  ecosystem:  Ecosystem
  confidence: DetectionConfidence
  reason:     string
}

// ── Known Go module hosts ─────────────────────────────────────────────────────
const GO_HOSTS = new Set([
  'github.com', 'gitlab.com', 'bitbucket.org',
  'golang.org', 'gopkg.in', 'k8s.io', 'go.uber.org',
  'cloud.google.com', 'google.golang.org',
  'go.opencensus.io', 'gocloud.dev',
  'sigs.k8s.io', 'go.etcd.io', 'go.opentelemetry.io',
  'go.mongodb.org', 'storj.io',
])

// ── Known NuGet namespace prefixes ───────────────────────────────────────────
const NUGET_PREFIXES = [
  'Microsoft.', 'System.', 'Azure.', 'Serilog.',
  'AutoMapper.', 'FluentValidation.', 'Newtonsoft.',
  'StackExchange.', 'NUnit.', 'xunit.', 'Moq.',
  'EntityFramework', 'AWSSDK.', 'RestSharp', 'Polly',
]

// ── Main detection function ───────────────────────────────────────────────────

export function detectEcosystem(rawName: string): Detection {
  const n = rawName.trim()
  if (!n) return { ecosystem: 'npm', confidence: 'low', reason: 'empty input' }

  // Maven: groupId:artifactId (colon present but not a URL scheme)
  if (n.includes(':') && !n.includes('://') && !n.startsWith(':') && !n.endsWith(':')) {
    return { ecosystem: 'Maven', confidence: 'high', reason: 'groupId:artifactId format' }
  }

  // npm scoped: @scope/package
  if (n.startsWith('@') && n.includes('/')) {
    return { ecosystem: 'npm', confidence: 'high', reason: 'scoped npm package (@scope/pkg)' }
  }

  // Go: URL-like module path (dots in first segment + at least one slash)
  if (n.includes('/')) {
    const parts = n.split('/')
    const host  = parts[0]
    if (GO_HOSTS.has(host)) {
      return { ecosystem: 'Go', confidence: 'high', reason: `Go module host: ${host}` }
    }
    if (/^[a-z0-9-]+\.[a-z]{2,6}$/.test(host)) {
      // Two-segment domain/pkg paths (e.g. acme.com/mypkg) are ambiguous —
      // could be a Go module or a Packagist vendor/package alias with a dot in the vendor name.
      // Three or more segments (github.com/user/repo) are unambiguously Go.
      const confidence: DetectionConfidence = parts.length >= 3 ? 'high' : 'medium'
      return { ecosystem: 'Go', confidence, reason: 'Go module URL pattern' }
    }
    // Packagist: vendor/package — exactly two segments, no dots in either part
    if (/^[a-z0-9_-]+\/[a-z0-9_-]+$/i.test(n)) {
      return { ecosystem: 'Packagist', confidence: 'medium', reason: 'vendor/package format' }
    }
  }

  // NuGet: known namespace prefixes (highest priority before PascalCase heuristic)
  if (NUGET_PREFIXES.some(p => n.startsWith(p))) {
    return { ecosystem: 'NuGet', confidence: 'high', reason: 'NuGet namespace prefix' }
  }

  // NuGet: multi-segment PascalCase.Dot name (e.g. Newtonsoft.Json.Bson)
  if (/^[A-Z][a-zA-Z0-9]*(\.[A-Z][a-zA-Z0-9]*)+$/.test(n)) {
    return { ecosystem: 'NuGet', confidence: 'medium', reason: 'PascalCase.Dot naming convention' }
  }

  // PyPI: explicit python- / python_ prefix or pure underscore naming (Python snake_case)
  if (/^python[-_]/i.test(n)) {
    return { ecosystem: 'PyPI', confidence: 'medium', reason: 'python- prefix' }
  }
  if (n.includes('_') && !n.includes('-') && n === n.toLowerCase()) {
    return { ecosystem: 'PyPI', confidence: 'medium', reason: 'snake_case naming (Python convention)' }
  }

  // Ambiguous — could be npm / PyPI / crates.io / RubyGems
  return { ecosystem: 'npm', confidence: 'low', reason: 'ambiguous name — defaulting to npm' }
}

// ── Version normalization ─────────────────────────────────────────────────────
// Strips semver range operators so the version string can be sent to OSV.
// Examples:
//   "^4.17.21"         → "4.17.21"   (npm)
//   "~=2.28.0"         → "2.28.0"    (PyPI)
//   ">=3.2.0,<4.0.0"   → "3.2.0"    (compound range → take lower bound)
//   "[1.0.0, 2.0.0)"   → "1.0.0"    (NuGet bracket range)
//   "v1.9.1"           → "1.9.1"    (non-Go)
//   "v1.9.1"           → "v1.9.1"   (Go — keeps the v prefix)

export function normalizeVersion(raw: string, ecosystem: Ecosystem | string): string {
  let v = raw.trim()
  if (!v) return v

  // NuGet bracket ranges: [1.0.0, 2.0.0) → lower bound; (,2.0.0] → upper bound
  if (/^[\[\(]/.test(v)) {
    const lowerMatch = v.match(/^[\[\(]([^,\]\)\s]+)/)
    if (lowerMatch) return lowerMatch[1].trim()
    // Open lower bound e.g. (,2.0.0] — take the upper bound instead
    const upperMatch = v.match(/,\s*([^,\]\)\s]+)[\]\)]/)
    if (upperMatch) return upperMatch[1].trim()
    return ''
  }

  // Strip all leading range/comparison operators: ~=, ~>, >=, <=, !=, ==, ^, ~, >, <, =
  v = v.replace(/^[~^><=!]+/, '').trim()

  // Compound range like "1.0.0,<2.0.0" or "1.0.0 <2.0.0" → take the first version token
  const commaOrSpace = v.search(/[,\s](?:[~^><=!]|\d)/)
  if (commaOrSpace !== -1) v = v.slice(0, commaOrSpace).trim()

  // Strip leading 'v' for all ecosystems except Go (which uses 'v1.2.3' as canonical)
  if (ecosystem !== 'Go') v = v.replace(/^v(?=\d)/, '')

  return v
}

// ── Human-readable confidence label ──────────────────────────────────────────

export function confidenceLabel(c: DetectionConfidence): string {
  if (c === 'high')   return 'auto-detected'
  if (c === 'medium') return 'likely'
  return ''
}
