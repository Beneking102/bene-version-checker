import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, getClientIp } from '@/lib/rateLimit'
import { scanPackage }                 from '@/lib/osv'
import { getRegistryInfo, getRegistryUrl } from '@/lib/registry'
import { ECOSYSTEMS }                  from '@/lib/types'
import { normalizeVersion }            from '@/lib/detect'

// Guard against NaN (e.g. RATE_LIMIT_MAX=abc) and non-positive values.
// A NaN limit would cause timestamps.length >= NaN → always false → rate limiter never fires.
const RATE_LIMIT  = Math.max(1,    parseInt(process.env.RATE_LIMIT_MAX       ?? '30',    10) || 30)
const RATE_WINDOW = Math.max(1000, parseInt(process.env.RATE_LIMIT_WINDOW_MS ?? '60000', 10) || 60000)

// Characters that must never appear in a sanitized package name or version.
// Applied AFTER normalization so that raw range operators (^, ~, >, <, =) are
// already stripped before we check for truly dangerous characters.
const UNSAFE = /[\x00\r\n;&|`$\\"]/

// Maximum body size guard (belt-and-suspenders on top of Next.js default)
const MAX_NAME_LEN    = 200
const MAX_VERSION_LEN = 100

export async function POST(req: NextRequest) {

  // ── 1. Rate limiting ───────────────────────────────────────────────────────
  const ip = getClientIp(req)
  const { allowed, remaining, resetAt } = checkRateLimit(ip, RATE_LIMIT, RATE_WINDOW)

  if (!allowed) {
    return NextResponse.json(
      { error: 'Too many requests — please wait before trying again.', code: 'RATE_LIMITED' },
      {
        status: 429,
        headers: {
          'X-RateLimit-Remaining': '0',
          'Retry-After': String(Math.ceil((resetAt - Date.now()) / 1000)),
        },
      },
    )
  }

  // Helper: error response that always includes the remaining request count,
  // so clients can track budget even on bad-input responses.
  const err = (status: number, error: string, code: string) =>
    NextResponse.json(
      { error, code },
      { status, headers: { 'X-RateLimit-Remaining': String(remaining) } },
    )

  // ── 2. Parse body ──────────────────────────────────────────────────────────
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return err(400, 'Request body is not valid JSON.', 'INVALID_JSON')
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return err(400, 'Request body must be a JSON object.', 'INVALID_BODY')
  }

  const { name, version, ecosystem } = body as Record<string, unknown>

  // ── 3. Field presence checks ───────────────────────────────────────────────
  if (typeof name !== 'string' || !name.trim()) {
    return err(422, 'Package name is required.', 'MISSING_NAME')
  }
  if (typeof version !== 'string' || !version.trim()) {
    return err(422, 'Version is required.', 'MISSING_VERSION')
  }
  if (typeof ecosystem !== 'string' || !(ECOSYSTEMS as readonly string[]).includes(ecosystem)) {
    return err(422, 'Invalid or unsupported ecosystem.', 'INVALID_ECOSYSTEM')
  }

  // ── 4. Length limits (checked on raw input before any normalization) ───────
  if (name.length > MAX_NAME_LEN) {
    return err(422, `Package name too long (max ${MAX_NAME_LEN} chars).`, 'NAME_TOO_LONG')
  }
  if (version.length > MAX_VERSION_LEN) {
    return err(422, `Version too long (max ${MAX_VERSION_LEN} chars).`, 'VERSION_TOO_LONG')
  }

  const rawName    = name.trim()
  const rawVersion = version.trim()

  // ── 5. Normalize version (strip ^, ~=, >=, v-prefix etc.) ─────────────────
  // Normalization happens BEFORE the unsafe-char check so that range operators
  // like >, <, = that appear in raw user input are already gone.
  const cleanVersion = normalizeVersion(rawVersion, ecosystem)

  if (!cleanVersion) {
    return err(422, 'Could not parse a valid version from the input.', 'INVALID_VERSION')
  }

  // ── 6. Safety checks on sanitized values ──────────────────────────────────
  if (UNSAFE.test(rawName) || UNSAFE.test(cleanVersion)) {
    return err(422, 'Input contains characters that are not allowed in package identifiers.', 'INVALID_CHARS')
  }

  // ── 7. Query OSV + registry in parallel ───────────────────────────────────
  try {
    const [vulns, registry] = await Promise.all([
      scanPackage(rawName, cleanVersion, ecosystem),
      getRegistryInfo(ecosystem, rawName, cleanVersion),
    ])

    // ── Build human-readable warning ─────────────────────────────────────
    // Priority: version-not-found > package-not-found > (no warning)
    let warning: string | undefined
    if (registry.versionExists === false) {
      warning =
        `Version "${cleanVersion}" was not found in the ${ecosystem} registry. ` +
        `Check for typos — the package exists but this exact version may not.`
    } else if (registry.latest === null && vulns.length === 0) {
      warning =
        'No data found in registry or vulnerability database — ' +
        'double-check the package name and ecosystem.'
    }

    return NextResponse.json(
      {
        name:            rawName,
        version:         cleanVersion,
        // Include the original input if it was normalized so the UI can show both
        ...(cleanVersion !== rawVersion && { originalVersion: rawVersion }),
        ecosystem,
        latest:          registry.latest,
        releaseDate:     registry.releaseDate,
        registryUrl:     getRegistryUrl(ecosystem, rawName, cleanVersion) ?? undefined,
        ...(registry.versionExists !== null && { versionExists: registry.versionExists }),
        vulns,
        warning,
      },
      {
        headers: {
          'Cache-Control':         'no-store',
          'X-RateLimit-Remaining': String(remaining),
        },
      },
    )
  } catch (e) {
    console.error('[/api/inspect]', e)
    return NextResponse.json(
      {
        error: 'Failed to fetch vulnerability data. The upstream database may be temporarily unavailable.',
        code:  'UPSTREAM_ERROR',
      },
      { status: 502 },
    )
  }
}

export async function GET() {
  return NextResponse.json(
    { error: 'Method not allowed — use POST.', code: 'METHOD_NOT_ALLOWED' },
    { status: 405 },
  )
}
