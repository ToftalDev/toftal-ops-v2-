import { useAuth } from '../../hooks/useAuth'

function initialsOf(name: string | null | undefined, email: string | null | undefined): string {
  const source = (name?.trim() || email?.split('@')[0] || '').trim()
  if (!source) return '?'
  const parts = source.split(/[\s._-]+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return (parts[0][0] ?? '?').toUpperCase()
  return ((parts[0][0] ?? '') + (parts[parts.length - 1][0] ?? '')).toUpperCase()
}

function TopBar() {
  const { profile, user } = useAuth()
  const initials = initialsOf(profile?.full_name, profile?.email ?? user?.email)

  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-4 border-b border-border bg-surface px-6">
      <div className="flex flex-1 justify-center">
        <div className="relative w-full max-w-[420px]">
          <SearchIcon />
          <input
            type="text"
            placeholder="Rechercher un projet, une tâche..."
            className="w-full rounded-full bg-surface-2 py-2 pl-10 pr-4 text-[13px] text-text placeholder:text-text-muted focus:bg-surface focus:outline-none focus:ring-1 focus:ring-border"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          className="rounded-full p-2 text-text-secondary hover:bg-surface-2"
          aria-label="Notifications"
        >
          <BellIcon />
        </button>
        <div className="flex size-9 items-center justify-center rounded-full bg-[#7C3AED] text-[12px] font-semibold text-white">
          {initials}
        </div>
      </div>
    </header>
  )
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  )
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-5">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10 21a2 2 0 0 0 4 0" />
    </svg>
  )
}

export default TopBar
