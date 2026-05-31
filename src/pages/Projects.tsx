import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type TaskStatus = 'todo' | 'pending_validation' | 'in_progress' | 'blocked' | 'done'
type PhaseName =
  | 'diagnostic'
  | 'parametrage'
  | 'formation'
  | 'recette'
  | 'go_live'
  | 'support'

type TaskRow = {
  id: string
  title: string
  status: TaskStatus
  due_date: string | null
  project: { id: string; name: string } | null
  phase: { id: string; name: PhaseName } | null
  assignee: { id: string; full_name: string | null; email: string } | null
}

type Mode = 'all' | 'mine'
type StatusFilter = 'all' | 'todo' | 'in_progress' | 'blocked' | 'done'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PHASE_LABEL: Record<PhaseName, string> = {
  diagnostic: 'Diagnostic',
  parametrage: 'Paramétrage',
  formation: 'Formation',
  recette: 'Recette',
  go_live: 'Go-live',
  support: 'Support',
}

const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'À faire',
  pending_validation: 'En attente validation',
  in_progress: 'En cours',
  blocked: 'Bloquée',
  done: 'Terminée',
}

const STATUS_BADGE: Record<TaskStatus, { bg: string; text: string }> = {
  todo: { bg: '#F0F0F5', text: '#6B7080' },
  pending_validation: { bg: '#FAEEDA', text: '#D97706' },
  in_progress: { bg: '#EAF0FB', text: '#2563EB' },
  blocked: { bg: '#FBEAF0', text: '#E8195A' },
  done: { bg: '#EAF3DE', text: '#16A34A' },
}

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'todo', label: 'À faire' },
  { value: 'in_progress', label: 'En cours' },
  { value: 'blocked', label: 'Bloquée' },
  { value: 'done', label: 'Terminée' },
]

const PROJECT_COLORS = ['#E8195A', '#2563EB', '#16A34A', '#7C3AED', '#D97706', '#0EA5E9'] as const

function projectColor(id: string): string {
  let sum = 0
  for (let i = 0; i < id.length; i++) sum = (sum + id.charCodeAt(i)) % 1000
  return PROJECT_COLORS[sum % PROJECT_COLORS.length]
}

function initialsOf(name: string | null | undefined, email: string | null | undefined): string {
  const source = (name?.trim() || email?.split('@')[0] || '').trim()
  if (!source) return '?'
  const parts = source.split(/[\s._-]+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return (parts[0][0] ?? '?').toUpperCase()
  return ((parts[0][0] ?? '') + (parts[parts.length - 1][0] ?? '')).toUpperCase()
}

function todayISO(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

function Projects() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const selectedProjectId = searchParams.get('project')

  const [mode, setMode] = useState<Mode>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [tasks, setTasks] = useState<TaskRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [openTask, setOpenTask] = useState<TaskRow | null>(null)
  const [userProjectIds, setUserProjectIds] = useState<string[]>([])

  // Charge la liste des projets du user (utilisée pour scoper la query tasks)
  useEffect(() => {
    if (!user) return
    let cancelled = false
    void (async () => {
      const res = await supabase
        .from('project_members')
        .select('project_id')
        .eq('user_id', user.id)
      if (cancelled) return
      if (res.error) {
        setError(res.error.message)
        return
      }
      setUserProjectIds((res.data ?? []).map((r) => r.project_id as string))
    })()
    return () => {
      cancelled = true
    }
  }, [user])

  // Fetch tasks à chaque changement de filtre
  useEffect(() => {
    if (!user) return
    let cancelled = false

    void (async () => {
      // Court-circuit : pas de projets → on attend (la liste n'est pas encore chargée)
      // ou le user n'a aucun projet → l'empty state s'affiche à partir d'un tableau vide
      if (userProjectIds.length === 0) {
        if (cancelled) return
        setTasks([])
        setLoading(false)
        return
      }

      let query = supabase
        .from('tasks')
        .select(
          'id, title, status, due_date, project:projects ( id, name ), phase:phases ( id, name ), assignee:users!assigned_to ( id, full_name, email )',
        )
        .in('project_id', userProjectIds)
        .is('deleted_at', null)
        .neq('status', 'pending_validation')
        .order('due_date', { ascending: true, nullsFirst: false })

      if (mode === 'mine') query = query.eq('assigned_to', user.id)
      if (selectedProjectId) query = query.eq('project_id', selectedProjectId)
      if (statusFilter !== 'all') query = query.eq('status', statusFilter)

      const res = await query
      if (cancelled) return
      if (res.error) {
        setError(res.error.message)
        setLoading(false)
        return
      }

      const normalized: TaskRow[] = ((res.data ?? []) as unknown as TaskRow[]).map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        due_date: t.due_date,
        project: Array.isArray(t.project) ? (t.project[0] ?? null) : t.project,
        phase: Array.isArray(t.phase) ? (t.phase[0] ?? null) : t.phase,
        assignee: Array.isArray(t.assignee) ? (t.assignee[0] ?? null) : t.assignee,
      }))
      setTasks(normalized)
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [user, userProjectIds, mode, statusFilter, selectedProjectId])

  const today = useMemo(() => todayISO(), [])

  return (
    <div className="space-y-6">
      <Header
        mode={mode}
        setMode={setMode}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
      />

      {error && (
        <div
          role="alert"
          className="rounded-[10px] bg-[#FBEAF0] px-3 py-2 text-[12px] font-medium text-accent"
        >
          {error}
        </div>
      )}

      {loading ? (
        <TableSkeleton />
      ) : tasks.length === 0 ? (
        <EmptyState
          hasProjects={userProjectIds.length > 0}
          isFiltered={mode === 'mine' || statusFilter !== 'all' || selectedProjectId !== null}
        />
      ) : (
        <TaskTable tasks={tasks} today={today} onRowClick={setOpenTask} />
      )}

      {openTask && <TaskDrawerPlaceholder task={openTask} onClose={() => setOpenTask(null)} />}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------

type HeaderProps = {
  mode: Mode
  setMode: (m: Mode) => void
  statusFilter: StatusFilter
  setStatusFilter: (s: StatusFilter) => void
}

function Header({ mode, setMode, statusFilter, setStatusFilter }: HeaderProps) {
  return (
    <header className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-extrabold tracking-tight text-text">Projets</h1>
          <Tabs />
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-[10px] border border-border bg-surface p-0.5 text-[12px]">
            <ModeBtn active={mode === 'all'} onClick={() => setMode('all')}>
              Tous
            </ModeBtn>
            <ModeBtn active={mode === 'mine'} onClick={() => setMode('mine')}>
              Mes tâches
            </ModeBtn>
          </div>
          <button
            type="button"
            className="rounded-[10px] border border-accent bg-surface px-3 py-1.5 text-[12px] font-semibold text-accent hover:bg-[rgba(232,25,90,0.06)]"
          >
            + Nouvelle tâche
          </button>
          <button
            type="button"
            className="rounded-[10px] border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-text-secondary hover:bg-surface-2"
          >
            Filtrer
          </button>
        </div>
      </div>

      <StatusFilterBar value={statusFilter} onChange={setStatusFilter} />
    </header>
  )
}

function Tabs() {
  const tabs = ['Liste', 'Kanban', 'Calendrier', 'Roadmap'] as const
  return (
    <div className="mt-3 flex items-center gap-6 border-b border-border">
      {tabs.map((tab) => {
        const isActive = tab === 'Liste'
        return (
          <button
            key={tab}
            type="button"
            disabled={!isActive}
            className={`-mb-px border-b-2 px-1 pb-2 text-[13px] font-semibold transition-colors ${
              isActive
                ? 'border-accent text-accent'
                : 'border-transparent text-text-muted hover:text-text-secondary disabled:cursor-not-allowed'
            }`}
          >
            {tab}
          </button>
        )
      })}
    </div>
  )
}

function ModeBtn({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-[8px] px-3 py-1 font-medium transition-colors ${
        active ? 'bg-text text-white' : 'text-text-secondary hover:text-text'
      }`}
    >
      {children}
    </button>
  )
}

function StatusFilterBar({
  value,
  onChange,
}: {
  value: StatusFilter
  onChange: (s: StatusFilter) => void
}) {
  return (
    <div className="flex items-center gap-2 text-[12px]">
      <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-text-muted">
        Statut
      </span>
      <div className="flex gap-1">
        {STATUS_FILTERS.map((s) => {
          const isActive = s.value === value
          return (
            <button
              key={s.value}
              type="button"
              onClick={() => onChange(s.value)}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                isActive
                  ? 'bg-text text-white'
                  : 'bg-surface-2 text-text-secondary hover:bg-border'
              }`}
            >
              {s.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------

function TaskTable({
  tasks,
  today,
  onRowClick,
}: {
  tasks: TaskRow[]
  today: string
  onRowClick: (t: TaskRow) => void
}) {
  return (
    <div className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      <table className="w-full table-auto text-left text-[13px]">
        <thead>
          <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-[0.07em] text-text-muted">
            <th className="w-10 py-3 pl-5"></th>
            <th className="py-3 pr-3">Tâche</th>
            <th className="py-3 pr-3">Projet</th>
            <th className="py-3 pr-3">Phase</th>
            <th className="py-3 pr-3">Assigné</th>
            <th className="py-3 pr-3">Deadline</th>
            <th className="py-3 pr-5">Statut</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((t) => (
            <TaskRowView key={t.id} task={t} today={today} onClick={() => onRowClick(t)} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TaskRowView({
  task,
  today,
  onClick,
}: {
  task: TaskRow
  today: string
  onClick: () => void
}) {
  const isLate = task.due_date !== null && task.due_date < today
  const isToday = task.due_date === today
  const badge = STATUS_BADGE[task.status]

  return (
    <tr
      onClick={onClick}
      className="cursor-pointer border-b border-border last:border-b-0 hover:bg-[#F7F8FA]"
    >
      <td className="py-3 pl-5">
        <input
          type="checkbox"
          aria-label={`Sélectionner ${task.title}`}
          onClick={(e) => e.stopPropagation()}
          className="size-4 cursor-pointer rounded border-border accent-text"
        />
      </td>
      <td className="py-3 pr-3">
        <div className="truncate font-semibold text-text">{task.title}</div>
        {task.project && (
          <div className="truncate text-[11px] text-text-muted">{task.project.name}</div>
        )}
      </td>
      <td className="py-3 pr-3">
        {task.project ? (
          <div className="flex items-center gap-2">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: projectColor(task.project.id) }}
            />
            <span className="truncate text-text">{task.project.name}</span>
          </div>
        ) : (
          <span className="text-text-muted">—</span>
        )}
      </td>
      <td className="py-3 pr-3">
        {task.phase ? (
          <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-text-secondary">
            {PHASE_LABEL[task.phase.name]}
          </span>
        ) : (
          <span className="text-text-muted">—</span>
        )}
      </td>
      <td className="py-3 pr-3">
        {task.assignee ? (
          <div
            className="flex size-7 items-center justify-center rounded-full bg-[#7C3AED] text-[10px] font-semibold text-white"
            title={task.assignee.full_name ?? task.assignee.email}
          >
            {initialsOf(task.assignee.full_name, task.assignee.email)}
          </div>
        ) : (
          <span className="text-text-muted">—</span>
        )}
      </td>
      <td className="py-3 pr-3 tabular-nums">
        {task.due_date ? (
          <span
            className={
              isLate
                ? 'font-semibold text-accent'
                : isToday
                  ? 'font-semibold text-text'
                  : 'text-text-secondary'
            }
          >
            {task.due_date}
          </span>
        ) : (
          <span className="text-text-muted">—</span>
        )}
      </td>
      <td className="py-3 pr-5">
        <span
          className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
          style={{ backgroundColor: badge.bg, color: badge.text }}
        >
          {STATUS_LABEL[task.status]}
        </span>
      </td>
    </tr>
  )
}

// ---------------------------------------------------------------------------
// Empty / loading / drawer / pomodoro
// ---------------------------------------------------------------------------

function EmptyState({
  hasProjects,
  isFiltered,
}: {
  hasProjects: boolean
  isFiltered: boolean
}) {
  return (
    <div className="rounded-[14px] border border-border bg-surface p-10 text-center shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      {!hasProjects ? (
        <>
          <h2 className="text-[15px] font-semibold text-text">Aucun projet</h2>
          <p className="mt-2 text-[13px] text-text-secondary">
            Demande à l'Ops Manager de te rattacher à un projet.
          </p>
        </>
      ) : isFiltered ? (
        <>
          <h2 className="text-[15px] font-semibold text-text">Aucune tâche avec ce filtre</h2>
          <p className="mt-2 text-[13px] text-text-secondary">
            Essaie un autre statut ou repasse en mode « Tous ».
          </p>
        </>
      ) : (
        <>
          <h2 className="text-[15px] font-semibold text-text">Aucune tâche pour l'instant</h2>
          <p className="mt-2 text-[13px] text-text-secondary">
            Crée une tâche depuis « + Nouvelle tâche » en haut à droite.
          </p>
        </>
      )}
    </div>
  )
}

function TableSkeleton() {
  return (
    <div className="space-y-2">
      <div className="h-10 w-full animate-pulse rounded-[10px] bg-surface-2" />
      <div className="h-12 w-full animate-pulse rounded-[10px] bg-surface-2" />
      <div className="h-12 w-full animate-pulse rounded-[10px] bg-surface-2" />
      <div className="h-12 w-full animate-pulse rounded-[10px] bg-surface-2" />
      <div className="h-12 w-full animate-pulse rounded-[10px] bg-surface-2" />
    </div>
  )
}

function TaskDrawerPlaceholder({ task, onClose }: { task: TaskRow; onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-drawer-title"
      className="fixed inset-0 z-40 bg-black/30"
      onClick={onClose}
    >
      <aside
        className="absolute right-0 top-0 flex h-full w-[380px] flex-col border-l border-border bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between border-b border-border px-5 py-4">
          <h2 id="task-drawer-title" className="pr-4 text-[16px] font-semibold text-text">
            {task.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="-mr-2 -mt-1 rounded-md p-1 text-text-secondary hover:bg-surface-2"
          >
            <CloseIcon />
          </button>
        </header>
        <div className="flex-1 space-y-4 px-5 py-4 text-[13px]">
          <DrawerField label="Projet" value={task.project?.name ?? '—'} />
          <DrawerField
            label="Phase"
            value={task.phase ? PHASE_LABEL[task.phase.name] : '—'}
          />
          <DrawerField
            label="Assigné"
            value={task.assignee?.full_name ?? task.assignee?.email ?? '—'}
          />
          <DrawerField label="Deadline" value={task.due_date ?? '—'} />
          <DrawerField label="Statut" value={STATUS_LABEL[task.status]} />
        </div>
        <footer className="border-t border-border bg-surface-2 px-5 py-3 text-[11px] text-text-muted">
          Drawer complet (édition inline · sous-tâches · activité) arrive à la prochaine étape.
        </footer>
      </aside>
    </div>
  )
}

function DrawerField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-text-muted">
        {label}
      </div>
      <div className="mt-1 text-text">{value}</div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  )
}

export default Projects
