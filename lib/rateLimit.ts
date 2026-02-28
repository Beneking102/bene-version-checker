import { type NextRequest } from 'next/server'

interface RateLimitEntry {
  timestamps: number[]
}

const store = new Map<string, RateLimitEntry>()

// Purge expired entries every 5 minutes to prevent unbounded memory growth
setInterval(
  () => {
    const cutoff = Date.now() - 300_000
    for (const [key, entry] of store.entries()) {
      entry.timestamps = entry.timestamps.filter(t => t > cutoff)
      if (entry.timestamps.length === 0) store.delete(key)
    }
  },
  300_000,
)

export function checkRateLimit(
  identifier: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; remaining: number; resetAt: number } {
  const now         = Date.now()
  const windowStart = now - windowMs
  const entry       = store.get(identifier) ?? { timestamps: [] }

  entry.timestamps = entry.timestamps.filter(t => t > windowStart)

  if (entry.timestamps.length >= limit) {
    const oldest = entry.timestamps[0]
    return { allowed: false, remaining: 0, resetAt: oldest + windowMs }
  }

  entry.timestamps.push(now)
  store.set(identifier, entry)

  return {
    allowed:   true,
    remaining: limit - entry.timestamps.length,
    resetAt:   now + windowMs,
  }
}

export function getClientIp(req: NextRequest): string {
  // req.ip is set by the platform runtime (Vercel, Edge) and cannot be spoofed
  // by the client. It exists at runtime but is not yet in the Next.js typedefs.
  const platformIp = (req as NextRequest & { ip?: string }).ip
  return (
    platformIp ??
    // Cloudflare always rewrites this; safe to trust when CF is the ingress.
    req.headers.get('cf-connecting-ip') ??
    // x-forwarded-for and x-real-ip can be faked on self-hosted deployments
    // unless your reverse proxy explicitly strips/overwrites them.
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ??
    req.headers.get('x-real-ip') ??
    '127.0.0.1'
  )
}
