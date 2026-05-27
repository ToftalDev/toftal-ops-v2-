import { NavLink } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import type { UserRole } from '../../contexts/AuthContext'

const ROLE_LABEL: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  pilote: 'Pilote',
  manager: 'Manager',
  contributor: 'Contributeur',
}

function initialsOf(name: string | null | undefined, email: string | null | undefined): string {
  const source = (name?.trim() || email?.split('@')[0] || '').trim()
  if (!source) return '?'
  const parts = source.split(/[\s._-]+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return (parts[0][0] ?? '?').toUpperCase()
  return ((parts[0][0] ?? '') + (parts[parts.length - 1][0] ?? '')).toUpperCase()
}

function displayNameOf(name: string | null | undefined, email: string | null | undefined): string {
  if (name && name.trim().length > 0) return name.trim()
  if (email) return email.split('@')[0]
  return 'Utilisateur'
}

const navItems = [
  { to: '/', label: 'Accueil', icon: HomeIcon },
  { to: '/projets', label: 'Projets', icon: FolderIcon },
  { to: '/daily-logs', label: 'Daily logs', icon: ListIcon },
  { to: '/rapports', label: 'Rapports', icon: ChartIcon },
] as const

function Sidebar() {
  const { profile, role, user } = useAuth()
  const email = profile?.email ?? user?.email ?? null
  const displayName = displayNameOf(profile?.full_name, email)
  const initials = initialsOf(profile?.full_name, email)
  const roleLabel = role ? ROLE_LABEL[role] : '—'

  return (
    <aside className="sticky top-0 flex h-screen w-[220px] shrink-0 flex-col border-r border-border bg-surface">
      <div className="flex h-14 items-center px-6 text-[20px] font-extrabold tracking-tight text-text">
        toftal<span className="text-accent">.</span>
      </div>

      <nav className="flex-1 space-y-1 px-3 pt-2">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              [
                'flex items-center gap-3 rounded-[10px] px-3 py-2 text-[13px] transition-colors',
                isActive
                  ? 'bg-[rgba(232,25,90,0.07)] font-semibold text-accent'
                  : 'text-text-secondary hover:bg-surface-2',
              ].join(' ')
            }
          >
            {({ isActive }) => (
              <>
                <Icon className={isActive ? 'text-accent' : 'text-text-secondary'} />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="px-3 pb-3">
        <button
          type="button"
          className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-accent px-4 py-2.5 text-[13px] font-semibold text-white shadow-[0_4px_14px_rgba(232,25,90,0.3)] transition-opacity hover:opacity-90"
        >
          <PlusIcon />
          Daily log
        </button>
      </div>

      <div className="border-t border-border px-3 py-3">
        <div className="flex items-center gap-3 px-2 py-1">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#7C3AED] text-[12px] font-semibold text-white">
            {initials}
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[13px] font-semibold text-text">
              {displayName}
            </span>
            <span className="truncate text-[11px] text-text-muted">{roleLabel}</span>
          </div>
        </div>
      </div>
    </aside>
  )
}

type IconProps = { className?: string }

function HomeIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={`size-4 ${className ?? ''}`}>
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9" />
    </svg>
  )
}

function FolderIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={`size-4 ${className ?? ''}`}>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
    </svg>
  )
}

function ListIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={`size-4 ${className ?? ''}`}>
      <path d="M8 6h13M8 12h13M8 18h13" />
      <circle cx="4" cy="6" r="1" fill="currentColor" />
      <circle cx="4" cy="12" r="1" fill="currentColor" />
      <circle cx="4" cy="18" r="1" fill="currentColor" />
    </svg>
  )
}

function ChartIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={`size-4 ${className ?? ''}`}>
      <path d="M3 3v18h18" />
      <path d="M7 15v-4M12 15V9M17 15v-7" />
    </svg>
  )
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export default Sidebar
