import Inspector from '@/components/Inspector'

export default function Home() {
  return (
    <main className="relative z-10 max-w-[900px] mx-auto px-6 py-10 pb-20">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <header className="flex items-center gap-4 mb-12 pb-6 border-b border-[#1e2530]">
        <div className="w-10 h-10 border-2 border-[#00d4ff] flex items-center justify-center font-mono text-lg text-[#00d4ff] shrink-0 select-none">
          ⬡
        </div>
        <div>
          <h1 className="font-mono text-xl font-semibold tracking-tight">bene-version-checker</h1>
          <p className="text-xs text-[#6b7a94] mt-0.5 font-mono">
            CVE lookup · version audit · 8 ecosystems · auto-detected
          </p>
        </div>
        <div className="ml-auto font-mono text-[10px] text-[#00d4ff] border border-[#0099bb] px-2.5 py-1 bg-[rgba(0,212,255,0.05)] tracking-[1px] uppercase">
          OSV · Free API
        </div>
      </header>

      {/* ── Main tool ──────────────────────────────────────────────────── */}
      <Inspector />

      {/* ── Footer ─────────────────────────────────────────────────────── */}
      <footer className="mt-16 pt-6 border-t border-[#1e2530] flex flex-wrap items-center gap-5 text-[11px] font-mono text-[#6b7a94]">
        <span>&copy; {new Date().getFullYear()} Benedikt Pankratz</span>
        <a
          href="https://github.com/Beneking102/bene-version-checker"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-[#00d4ff] transition-colors"
        >
          GitHub
        </a>
        <a
          href="https://osv.dev"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-[#00d4ff] transition-colors"
        >
          Powered by OSV.dev
        </a>
        <span className="ml-auto">No login · No tracking · No data stored</span>
      </footer>

    </main>
  )
}
