// Shared formatting utilities — safe to import in both client and server code.

export function formatDate(date: string | null): string {
  if (!date) return '—'
  const d = new Date(date)
  if (isNaN(d.getTime())) return '—'
  return d.toISOString().slice(0, 10)
}
