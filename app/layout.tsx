import type { Metadata } from 'next'
import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google'
import './globals.css'

const mono = IBM_Plex_Mono({
  subsets:  ['latin'],
  weight:   ['400', '500', '600'],
  variable: '--font-mono',
  display:  'swap',
})

const sans = IBM_Plex_Sans({
  subsets:  ['latin'],
  weight:   ['300', '400', '600'],
  variable: '--font-sans',
  display:  'swap',
})

export const metadata: Metadata = {
  title:       'bene-version-checker | CVE & Package Audit',
  description:
    'Paste any package name and version — from npm, PyPI, Maven, Go, Rust, Ruby, .NET or PHP — ' +
    'and instantly see its CVEs, CVSS scores, age, and latest release. ' +
    'Ecosystem auto-detected. Powered by OSV.dev. No login, no tracking, no data stored.',
  authors:  [{ name: 'Benedikt Pankratz' }],
  keywords: ['CVE', 'vulnerability', 'package', 'security', 'OSV', 'npm', 'PyPI', 'Maven', 'Go', 'audit', 'CVSS', 'bene'],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${mono.variable} ${sans.variable}`}>
      <body className="bg-[#0a0c0f] text-[#e8edf5] font-sans min-h-screen overflow-x-hidden antialiased">
        {children}
      </body>
    </html>
  )
}
