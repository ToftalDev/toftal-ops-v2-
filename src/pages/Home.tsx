import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { DailyLogModal } from '../components/daily-log/DailyLogModal'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type PhaseName = 'diagnostic' | 'parametrage' | 'formation' | 'recette' | 'go_live' | 'support'
type PhaseStatus = 'pending' | 'in_progress' | 'completed'
type TaskStatus = 'todo' | 'pending_validation' | 'in_progress' | 'blocked' | 'done'

type Phase = {
  id: string
  name: PhaseName
  status: PhaseStatus
  order: number
}

type ProjectRow = {
  id: string
  name: string
  client: string | null
  end_date: string | null
  phases: Phase[]
}

type PriorityTask = {
  id: string
  title: string
  due_date: string | null
  status: TaskStatus
  project: { id: string; name: string } | null
}

type Counts = { done: number; total: number }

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

const ERP_STAGES: PhaseName[] = ['diagnostic', 'parametrage', 'formation', 'recette', 'go_live']

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function todayISO(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function formatDateLong(d: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(d)
}

function firstNameOf(fullName: string | null | undefined, email: string | null | undefined): string {
  if (fullName && fullName.trim().length > 0) return fullName.trim().split(/\s+/)[0]
  if (email) return email.split('@')[0]
  return 'là'
}

function activePhaseLabel(phases: Phase[]): string | null {
  const sorted = [...phases].sort((a, b) => a.order - b.order)
  const inProgress = sorted.find((p) => p.status === 'in_progress')
  if (inProgress) return PHASE_LABEL[inProgress.name]
  const nextPending = sorted.find((p) => p.status === 'pending')
  if (nextPending) return PHASE_LABEL[nextPending.name]
  return null
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

function Home() {
  const { user, profile } = useAuth()

  const [projects, setProjects] = useState<ProjectRow[]>([])
  const [tasksByProject, setTasksByProject] = useState<Record<string, Counts>>({})
  const [tasksTodayCount, setTasksTodayCount] = useState(0)
  const [hasLoggedToday, setHasLoggedToday] = useState(false)
  const [priorityTasks, setPriorityTasks] = useState<PriorityTask[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (!user) return
    let cancelled = false

    const run = async () => {
      setLoading(true)
      setError(null)
      const today = todayISO()

      try {
        // 1. Projets actifs du user (inner join sur project_members)
        const projectsRes = await supabase
          .from('projects')
          .select(
            'id, name, client, end_date, phases ( id, name, status, "order" ), project_members!inner ( user_id )',
          )
          .eq('project_members.user_id', user.id)
          .eq('status', 'active')
          .is('deleted_at', null)
          .order('end_date', { ascending: true, nullsFirst: false })

        if (projectsRes.error) throw projectsRes.error
        const projectList = ((projectsRes.data ?? []) as unknown as ProjectRow[]).map((p) => ({
          id: p.id,
          name: p.name,
          client: p.client,
          end_date: p.end_date,
          phases: p.phases ?? [],
        }))

        if (cancelled) return
        setProjects(projectList)

        const projectIds = projectList.map((p) => p.id)

        // 2. Compteurs tâches par projet (pour % progression)
        const counts: Record<string, Counts> = {}
        for (const id of projectIds) counts[id] = { done: 0, total: 0 }

        if (projectIds.length > 0) {
          const tasksRes = await supabase
            .from('tasks')
            .select('project_id, status')
            .in('project_id', projectIds)
            .neq('status', 'pending_validation')
            .is('deleted_at', null)

          if (tasksRes.error) throw tasksRes.error
          for (const t of tasksRes.data ?? []) {
            const pid = t.project_id as string | null
            if (!pid || !counts[pid]) continue
            counts[pid].total += 1
            if (t.status === 'done') counts[pid].done += 1
          }
        }
        if (cancelled) return
        setTasksByProject(counts)

        // 3. Tâches du user dues aujourd'hui (non terminées)
        const todayCountRes = await supabase
          .from('tasks')
          .select('id', { count: 'exact', head: true })
          .eq('assigned_to', user.id)
          .eq('due_date', today)
          .neq('status', 'done')
          .neq('status', 'pending_validation')
          .is('deleted_at', null)

        if (todayCountRes.error) throw todayCountRes.error
        if (cancelled) return
        setTasksTodayCount(todayCountRes.count ?? 0)

        // 4. Daily log fait aujourd'hui ?
        const logRes = await supabase
          .from('daily_logs')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('log_date', today)
          .is('deleted_at', null)

        if (logRes.error) throw logRes.error
        if (cancelled) return
        setHasLoggedToday((logRes.count ?? 0) > 0)

        // 5. Tâches prioritaires : assignées au user, due <= aujourd'hui, non terminées
        const priorityRes = await supabase
          .from('tasks')
          .select('id, title, due_date, status, project:projects ( id, name )')
          .eq('assigned_to', user.id)
          .lte('due_date', today)
          .neq('status', 'done')
          .neq('status', 'pending_validation')
          .is('deleted_at', null)
          .order('due_date', { ascending: true })
          .limit(4)

        if (priorityRes.error) throw priorityRes.error
        const rawTasks = (priorityRes.data ?? []) as unknown as Array<{
          id: string
          title: string
          due_date: string | null
          status: TaskStatus
          project: { id: string; name: string } | { id: string; name: string }[] | null
        }>
        const normalized: PriorityTask[] = rawTasks.map((t) => ({
          id: t.id,
          title: t.title,
          due_date: t.due_date,
          status: t.status,
          project: Array.isArray(t.project) ? (t.project[0] ?? null) : t.project,
        }))
        if (cancelled) return
        setPriorityTasks(normalized)
      } catch (e) {
        if (cancelled) return
        const msg = e instanceof Error ? e.message : 'Erreur de chargement'
        setError(msg)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [user, refreshKey])

  const today = useMemo(() => todayISO(), [])
  const dateLabel = useMemo(() => formatDateLong(new Date()), [])
  const firstName = firstNameOf(profile?.full_name, profile?.email ?? user?.email)

  const lateProjects = useMemo(
    () => projects.filter((p) => p.end_date !== null && p.end_date < today),
    [projects, today],
  )
  const onTrackProjects = useMemo(
    () => projects.filter((p) => p.end_date === null || p.end_date >= today),
    [projects, today],
  )

  if (loading) return <HomeSkeleton />
  if (error) return <ErrorState message={error} />

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[65fr_35fr]">
      <div className="space-y-6">
        {projects.length === 0 && <OnboardingBanner firstName={firstName} />}

        <header>
          <h1 className="text-[28px] font-extrabold tracking-tight text-text">
            Bonjour, {firstName}
          </h1>
          <p className="mt-1 text-[12px] capitalize text-text-secondary">{dateLabel}</p>
        </header>

        <StatusLine
          lateCount={lateProjects.length}
          onTrackCount={onTrackProjects.length}
          hasLoggedToday={hasLoggedToday}
        />

        <div className="grid grid-cols-3 gap-3">
          <KpiCard label="Projets actifs" value={projects.length} />
          <KpiCard label="Tâches aujourd'hui" value={tasksTodayCount} />
          <KpiCard
            label="En retard"
            value={lateProjects.length}
            highlight={lateProjects.length > 0}
          />
        </div>

        <ProjectsHealth projects={projects} counts={tasksByProject} />

        <PriorityTasksTable tasks={priorityTasks} today={today} />
      </div>

      <aside className="space-y-4">
        <DailyLogSideCard done={hasLoggedToday} onClick={() => setModalOpen(true)} />
        <AlertsPlaceholder />
        <ActivityPlaceholder />
      </aside>

      {modalOpen && (
        <DailyLogModal
          onClose={() => setModalOpen(false)}
          onSuccess={() => setRefreshKey((k) => k + 1)}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

type StatusLineProps = {
  lateCount: number
  onTrackCount: number
  hasLoggedToday: boolean
}

function OnboardingBanner({ firstName }: { firstName: string }) {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-[14px] border border-[#D9770633] bg-[#FAEEDA] px-4 py-3"
    >
      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-warning text-white">
        <InfoIcon />
      </span>
      <div className="text-[13px] leading-relaxed text-text">
        <span className="font-semibold">Bienvenue sur Toftal OPS{firstName ? `, ${firstName}` : ''} 👋</span>
        <span className="block text-text-secondary">
          Tu es bien inscrit. L'Ops Manager va t'assigner à un projet très prochainement.
        </span>
      </div>
    </div>
  )
}

function InfoIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-3"
    >
      <path d="M12 8h.01M11 12h1v4h1" />
    </svg>
  )
}

function StatusLine({ lateCount, onTrackCount, hasLoggedToday }: StatusLineProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-text-secondary">
      {lateCount > 0 ? (
        <span className="flex items-center gap-1.5">
          <Dot color="accent" />
          {lateCount} projet{lateCount > 1 ? 's' : ''} en retard
        </span>
      ) : (
        <span className="flex items-center gap-1.5">
          <Dot color="success" />
          Aucun projet en retard
        </span>
      )}
      <span className="flex items-center gap-1.5">
        <Dot color={hasLoggedToday ? 'success' : 'warning'} />
        {hasLoggedToday ? 'Log fait' : 'Log non fait'}
      </span>
      {onTrackCount > 0 && (
        <span className="flex items-center gap-1.5">
          <Dot color="success" />
          {onTrackCount} en bonne voie
        </span>
      )}
    </div>
  )
}

type DotProps = { color: 'accent' | 'success' | 'warning' | 'info' | 'muted' }
function Dot({ color }: DotProps) {
  const cls =
    color === 'accent'
      ? 'bg-accent'
      : color === 'success'
        ? 'bg-success'
        : color === 'warning'
          ? 'bg-warning'
          : color === 'info'
            ? 'bg-info'
            : 'bg-text-muted'
  return <span className={`inline-block size-2 shrink-0 rounded-full ${cls}`} />
}

type KpiCardProps = { label: string; value: number; highlight?: boolean }
function KpiCard({ label, value, highlight = false }: KpiCardProps) {
  return (
    <div
      className={`rounded-[14px] border bg-surface px-5 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)] ${
        highlight ? 'border-[#E8195A30]' : 'border-border'
      }`}
    >
      <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-text-muted">
        {label}
      </div>
      <div
        className={`mt-2 text-[32px] font-extrabold leading-none ${
          highlight ? 'text-accent' : 'text-text'
        }`}
      >
        {value}
      </div>
    </div>
  )
}

type ProjectsHealthProps = { projects: ProjectRow[]; counts: Record<string, Counts> }
function ProjectsHealth({ projects, counts }: ProjectsHealthProps) {
  if (projects.length === 0) {
    return (
      <section className="rounded-[14px] border border-border bg-surface p-6 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
        <h2 className="text-[15px] font-semibold text-text">Santé des projets en cours</h2>
        <p className="mt-2 text-[13px] text-text-secondary">
          Aucun projet assigné. Demande à l'Ops Manager de te rattacher à un projet.
        </p>
      </section>
    )
  }

  const totals = projects.reduce(
    (acc, p) => {
      const c = counts[p.id] ?? { done: 0, total: 0 }
      acc.done += c.done
      acc.total += c.total
      return acc
    },
    { done: 0, total: 0 },
  )
  const avg = totals.total > 0 ? Math.round((totals.done / totals.total) * 100) : 0

  return (
    <section className="rounded-[14px] border border-border bg-surface px-6 py-5 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      <header className="mb-4 flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold text-text">Santé des projets en cours</h2>
        <span className="text-[12px] text-text-secondary">
          {avg}% progression moyenne · {projects.length} projet{projects.length > 1 ? 's' : ''} actif
          {projects.length > 1 ? 's' : ''}
        </span>
      </header>
      <div className="space-y-4">
        {projects.map((p) => (
          <ProjectHealthRow key={p.id} project={p} counts={counts[p.id]} />
        ))}
      </div>
    </section>
  )
}

type ProjectHealthRowProps = { project: ProjectRow; counts: Counts | undefined }
function ProjectHealthRow({ project, counts }: ProjectHealthRowProps) {
  const done = counts?.done ?? 0
  const total = counts?.total ?? 0
  const pct = total > 0 ? Math.round((done / total) * 100) : 0
  const phaseLabel = activePhaseLabel(project.phases)
  const isLate = project.end_date !== null && project.end_date < todayISO()

  return (
    <div className="flex items-center gap-4">
      <div className="size-9 shrink-0 rounded-full bg-[#7C3AED]/90" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <div className="truncate text-[13px] font-semibold text-text">{project.name}</div>
          {project.client && (
            <div className="truncate text-[12px] text-text-secondary">· {project.client}</div>
          )}
        </div>
        {phaseLabel && (
          <div className="mt-0.5 text-[11px] uppercase tracking-[0.07em] text-text-muted">
            {phaseLabel}
          </div>
        )}
        <div className="mt-2">
          <PhaseBar phases={project.phases} />
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <div className="text-[18px] font-extrabold text-text">{pct}%</div>
        <StatusBadge late={isLate} />
      </div>
    </div>
  )
}

function PhaseBar({ phases }: { phases: Phase[] }) {
  if (phases.length === 0) {
    return <div className="text-[11px] text-text-muted">Phases non définies</div>
  }
  return (
    <div className="flex gap-1">
      {ERP_STAGES.map((stage) => {
        const ph = phases.find((p) => p.name === stage)
        const status = ph?.status
        const bg =
          status === 'completed'
            ? 'bg-[#3A3A3A]'
            : status === 'in_progress'
              ? 'bg-accent'
              : 'bg-border'
        return (
          <div key={stage} className="flex-1">
            <div className={`h-1 rounded-sm ${bg}`} />
          </div>
        )
      })}
    </div>
  )
}

function StatusBadge({ late }: { late: boolean }) {
  if (late) {
    return (
      <span className="rounded-full bg-[#FBEAF0] px-2 py-0.5 text-[11px] font-semibold text-accent">
        En retard
      </span>
    )
  }
  return (
    <span className="rounded-full bg-[#FAEEDA] px-2 py-0.5 text-[11px] font-semibold text-warning">
      Dans les temps
    </span>
  )
}

function PriorityTasksTable({ tasks, today }: { tasks: PriorityTask[]; today: string }) {
  return (
    <section className="rounded-[14px] border border-border bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      <header className="flex items-center justify-between px-6 py-4">
        <h2 className="text-[15px] font-semibold text-text">Tâches prioritaires</h2>
        {tasks.length > 0 && (
          <span className="text-[12px] font-semibold text-accent">Voir tout</span>
        )}
      </header>
      {tasks.length === 0 ? (
        <div className="px-6 pb-6 text-[13px] text-text-secondary">
          Aucune tâche en retard ni due aujourd'hui. 🎯
        </div>
      ) : (
        <div className="divide-y divide-border">
          {tasks.map((t) => {
            const late = t.due_date !== null && t.due_date < today
            return (
              <div key={t.id} className="flex items-center gap-3 px-6 py-3">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 rounded border-border accent-success"
                  aria-label={`Marquer ${t.title} comme terminée`}
                  disabled
                />
                <span className="size-2 shrink-0 rounded-full bg-[#7C3AED]" />
                <div className="min-w-0 flex-1 truncate text-[13px] text-text">{t.title}</div>
                <div className="truncate text-[12px] text-text-secondary">
                  {t.project?.name ?? '—'}
                </div>
                <div
                  className={`shrink-0 text-[12px] tabular-nums ${
                    late ? 'font-semibold text-accent' : 'text-text-secondary'
                  }`}
                >
                  {t.due_date ?? '—'}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function DailyLogSideCard({ done, onClick }: { done: boolean; onClick: () => void }) {
  if (done) {
    return (
      <div className="rounded-[14px] border border-[#16A34A33] bg-[#EAF3DE] p-5">
        <div className="flex items-center gap-2 text-success">
          <CheckIcon />
          <span className="text-[13px] font-semibold">Daily log fait</span>
        </div>
        <p className="mt-2 text-[12px] text-text-secondary">
          Reviens demain pour ton prochain log.
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-[14px] bg-accent p-5 text-white shadow-[0_4px_14px_rgba(232,25,90,0.3)]">
      <div className="flex items-center gap-2 text-[13px] font-semibold">
        <ListIcon />
        Daily log
      </div>
      <div className="mt-1 text-[12px] text-white/70">
        {new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(new Date())} ·
        Non soumis
      </div>
      <button
        type="button"
        onClick={onClick}
        className="mt-4 rounded-[10px] bg-white px-3 py-2 text-[12px] font-semibold text-accent hover:opacity-90"
      >
        Commencer maintenant
      </button>
    </div>
  )
}

function AlertsPlaceholder() {
  return (
    <div className="rounded-[14px] border border-border bg-surface p-5 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      <h3 className="text-[13px] font-semibold text-text">Alertes</h3>
      <p className="mt-2 text-[12px] text-text-muted">Aucune alerte pour l'instant.</p>
    </div>
  )
}

function ActivityPlaceholder() {
  return (
    <div className="rounded-[14px] border border-border bg-surface p-5 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      <h3 className="text-[13px] font-semibold text-text">Activité récente</h3>
      <p className="mt-2 text-[12px] text-text-muted">Rien à signaler.</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Loading / Error states
// ---------------------------------------------------------------------------

function HomeSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[65fr_35fr]">
      <div className="space-y-6">
        <div className="h-9 w-64 animate-pulse rounded bg-surface-2" />
        <div className="h-4 w-80 animate-pulse rounded bg-surface-2" />
        <div className="grid grid-cols-3 gap-3">
          <div className="h-24 animate-pulse rounded-[14px] bg-surface-2" />
          <div className="h-24 animate-pulse rounded-[14px] bg-surface-2" />
          <div className="h-24 animate-pulse rounded-[14px] bg-surface-2" />
        </div>
        <div className="h-44 animate-pulse rounded-[14px] bg-surface-2" />
        <div className="h-14 animate-pulse rounded-[14px] bg-surface-2" />
        <div className="h-40 animate-pulse rounded-[14px] bg-surface-2" />
      </div>
      <div className="space-y-4">
        <div className="h-36 animate-pulse rounded-[14px] bg-surface-2" />
        <div className="h-28 animate-pulse rounded-[14px] bg-surface-2" />
        <div className="h-28 animate-pulse rounded-[14px] bg-surface-2" />
      </div>
    </div>
  )
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="rounded-[14px] border border-[#E8195A33] bg-[#FBEAF0] p-6">
      <h2 className="text-[15px] font-semibold text-accent">Impossible de charger l'accueil</h2>
      <p className="mt-2 text-[12px] text-text-secondary">{message}</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <path d="m5 12 5 5L20 7" />
    </svg>
  )
}

function ListIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <path d="M8 6h13M8 12h13M8 18h13" />
      <circle cx="4" cy="6" r="1" fill="currentColor" />
      <circle cx="4" cy="12" r="1" fill="currentColor" />
      <circle cx="4" cy="18" r="1" fill="currentColor" />
    </svg>
  )
}

export default Home
