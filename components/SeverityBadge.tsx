import type { Severity } from '@/lib/types'

const CONFIG: Record<Severity, { color: string; dot: string }> = {
  CRITICAL: { color: 'text-red-500   border-red-500/30   bg-red-500/5',    dot: 'bg-red-500'    },
  HIGH:     { color: 'text-red-400   border-red-400/30   bg-red-400/5',    dot: 'bg-red-400'    },
  MEDIUM:   { color: 'text-orange-400 border-orange-400/30 bg-orange-400/5', dot: 'bg-orange-400' },
  LOW:      { color: 'text-yellow-400 border-yellow-400/30 bg-yellow-400/5', dot: 'bg-yellow-400' },
  UNKNOWN:  { color: 'text-[#6b7a94] border-[#2a3344] bg-transparent',     dot: 'bg-[#6b7a94]'  },
}

interface Props {
  severity: Severity
  size?: 'sm' | 'md'
}

export default function SeverityBadge({ severity, size = 'sm' }: Props) {
  const { color, dot } = CONFIG[severity] ?? CONFIG.UNKNOWN
  const pad = size === 'md' ? 'px-3 py-1 text-[11px]' : 'px-2 py-0.5 text-[9px]'

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono font-semibold border tracking-widest uppercase ${color} ${pad}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      {severity}
    </span>
  )
}
