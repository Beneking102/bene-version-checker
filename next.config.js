/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV === 'development'

// All external API calls are now server-side (API route),
// so connect-src only needs 'self' — a much tighter policy than the old HTML.
const csp = [
  "default-src 'none'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "connect-src 'self'",
  "img-src 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

const nextConfig = {
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy',   value: csp },
          { key: 'X-Frame-Options',            value: 'DENY' },
          { key: 'X-Content-Type-Options',     value: 'nosniff' },
          { key: 'Referrer-Policy',            value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy',         value: 'camera=(), microphone=(), geolocation=()' },
          // 'preload' requires prior registration at https://hstspreload.org — omit until then.
          { key: 'Strict-Transport-Security',  value: 'max-age=63072000; includeSubDomains' },
        ],
      },
    ]
  },
  reactStrictMode: true,
}

module.exports = nextConfig
