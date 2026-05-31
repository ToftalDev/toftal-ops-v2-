import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type PhaseName =
  | 'diagnostic'
  | 'parametrage'
  | 'formation'
  | 'recette'
  | 'go_live'
  | 'support'
type PhaseStatus = 'pending' | 'in_progress' | 'completed'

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
  phases: Phase[]
}

type TaskRow = {
  id: string
  title: string
  due_date: string | null
  status: string
}

type Props = {
  onClose: () => void
  onSuccess: () => void
}

// ---------------------------------------------------------------------------
// Constants & helpers
// ---------------------------------------------------------------------------

const PHASE_LABEL: Record<PhaseName, string> = {
  diagnostic: 'Diagnostic',
  parametrage: 'Paramétrage',
  formation: 'Formation',
  recette: 'Recette',
  go_live: 'Go-live',
  support: 'Support',
}

// Couleurs projet déterministes — même projet → même couleur partout
const PROJECT_COLORS = ['#E8195A', '#2563EB', '#16A34A', '#7C3AED', '#D97706', '#0EA5E9'] as const

function projectColor(id: string): string {
  let sum = 0
  for (let i = 0; i < id.length; i++) sum = (sum + id.charCodeAt(i)) % 1000
  return PROJECT_COLORS[sum % PROJECT_COLORS.length]
}

function todayISO(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function activePhaseLabel(phases: Phase[]): string | null {
  const sorted = [...phases].sort((a, b) => a.order - b.order)
  const inProgress = sorted.find((p) => p.status === 'in_progress')
  if (inProgress) return PHASE_LABEL[inProgress.name]
  const pending = sorted.find((p) => p.status === 'pending')
  if (pending) return PHASE_LABEL[pending.name]
  return null
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function DailyLogModal({ onClose, onSuccess }: Props) {
  const { user } = useAuth()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [projects, setProjects] = useState<ProjectRow[]>([])
  const [loadingProjects, setLoadingProjects] = useState(true)
  const [selectedProject, setSelectedProject] = useState<ProjectRow | null>(null)
  const [tasks, setTasks] = useState<TaskRow[]>([])
  const [loadingTasks, setLoadingTasks] = useState(false)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [blocker, setBlocker] = useState('')
  const [other, setOther] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<{ done: number; total: number }>({ done: 0, total: 0 })

  // Step 1 : charger projets actifs du user
  useEffect(() => {
    if (!user) return
    let cancelled = false
    const run = async () => {
      setLoadingProjects(true)
      const res = await supabase
        .from('projects')
        .select(
          'id, name, client, phases ( id, name, status, "order" ), project_members!inner ( user_id )',
        )
        .eq('project_members.user_id', user.id)
        .eq('status', 'active')
        .is('deleted_at', null)
        .order('name')

      if (cancelled) return
      if (res.error) {
        setError(res.error.message)
      } else {
        const list = ((res.data ?? []) as unknown as ProjectRow[]).map((p) => ({
          id: p.id,
          name: p.name,
          client: p.client,
          phases: p.phases ?? [],
        }))
        setProjects(list)
      }
      setLoadingProjects(false)
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [user])

  const loadTasks = async (projectId: string): Promise<boolean> => {
    if (!user) return false
    setLoadingTasks(true)
    setError(null)
    const today = todayISO()
    const res = await supabase
      .from('tasks')
      .select('id, title, due_date, status')
      .eq('assigned_to', user.id)
      .eq('project_id', projectId)
      .or(`due_date.lte.${today},due_date.is.null`)
      .neq('status', 'done')
      .neq('status', 'pending_validation')
      .is('deleted_at', null)
      .order('due_date', { ascending: true, nullsFirst: false })

    setLoadingTasks(false)
    if (res.error) {
      setError(res.error.message)
      return false
    }
    setTasks((res.data ?? []) as TaskRow[])
    setChecked(new Set())
    return true
  }

  const handleContinueFromStep1 = async () => {
    if (!selectedProject) return
    const ok = await loadTasks(selectedProject.id)
    if (ok) setStep(2)
  }

  const toggleTask = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleSubmit = async () => {
    if (!user || !selectedProject) return
    setSubmitting(true)
    setError(null)
    const today = todayISO()

    try {
      // 1. Upsert daily_log (un seul log par jour/projet/user — contrainte unique)
      const logRes = await supabase.from('daily_logs').upsert(
        {
          project_id: selectedProject.id,
          user_id: user.id,
          log_date: today,
          final_done: other.trim() || null,
          final_blocker: blocker.trim() || null,
        },
        { onConflict: 'project_id,user_id,log_date' },
      )
      if (logRes.error) throw logRes.error

      // 2. Marquer les tâches cochées comme done
      const checkedIds = Array.from(checked)
      if (checkedIds.length > 0) {
        const tasksRes = await supabase
          .from('tasks')
          .update({ status: 'done' })
          .in('id', checkedIds)
        if (tasksRes.error) throw tasksRes.error
      }

      setSummary({ done: checkedIds.length, total: tasks.length })
      setStep(3)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur lors de l'enregistrement")
    } finally {
      setSubmitting(false)
    }
  }

  const handleFinalClose = () => {
    onSuccess()
    onClose()
  }

  const handleBackdropClick = () => {
    if (submitting) return
    if (step === 3) {
      handleFinalClose()
    } else {
      onClose()
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-log-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={handleBackdropClick}
    >
      <div
        className="w-full max-w-lg rounded-[14px] border border-border bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 id="daily-log-title" className="text-[15px] font-semibold text-text">
            Daily log
          </h2>
          <Stepper current={step} />
        </header>

        <div className="min-h-[300px] px-6 py-5">
          {error && <ErrorBanner message={error} />}

          {step === 1 && (
            <Step1
              loading={loadingProjects}
              projects={projects}
              selectedId={selectedProject?.id ?? null}
              onSelect={setSelectedProject}
            />
          )}

          {step === 2 && selectedProject && (
            <Step2
              project={selectedProject}
              loading={loadingTasks}
              tasks={tasks}
              checked={checked}
              onToggle={toggleTask}
              blocker={blocker}
              setBlocker={setBlocker}
              other={other}
              setOther={setOther}
            />
          )}

          {step === 3 && selectedProject && (
            <Step3
              projectName={selectedProject.name}
              doneCount={summary.done}
              totalCount={summary.total}
            />
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-border px-6 py-4">
          {step === 1 && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="text-[13px] font-medium text-text-secondary hover:text-text"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleContinueFromStep1()}
                disabled={!selectedProject || loadingProjects}
                className="rounded-[10px] bg-accent px-5 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_rgba(232,25,90,0.3)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Continuer →
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <button
                type="button"
                onClick={() => setStep(1)}
                disabled={submitting}
                className="text-[13px] font-medium text-text-secondary hover:text-text disabled:opacity-50"
              >
                ← Retour
              </button>
              <button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={submitting || loadingTasks}
                className="rounded-[10px] bg-accent px-5 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_rgba(232,25,90,0.3)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting
                  ? 'Enregistrement…'
                  : `Enregistrer · ${checked.size}/${tasks.length}`}
              </button>
            </>
          )}

          {step === 3 && (
            <button
              type="button"
              onClick={handleFinalClose}
              className="ml-auto rounded-[10px] bg-accent px-5 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_rgba(232,25,90,0.3)] hover:opacity-90"
            >
              Fermer
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Stepper
// ---------------------------------------------------------------------------

function Stepper({ current }: { current: 1 | 2 | 3 }) {
  return (
    <div className="flex items-center gap-1.5" aria-label={`Étape ${current} sur 3`}>
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className={`size-2 rounded-full transition-colors ${
            n === current ? 'bg-accent' : n < current ? 'bg-text' : 'bg-border'
          }`}
        />
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Step 1 — Sélection projet
// ---------------------------------------------------------------------------

type Step1Props = {
  loading: boolean
  projects: ProjectRow[]
  selectedId: string | null
  onSelect: (p: ProjectRow) => void
}

function Step1({ loading, projects, selectedId, onSelect }: Step1Props) {
  if (loading) {
    return (
      <div className="space-y-2">
        <SkeletonRow />
        <SkeletonRow />
        <SkeletonRow />
      </div>
    )
  }

  if (projects.length === 0) {
    return (
      <div className="py-10 text-center text-[13px] text-text-secondary">
        Aucun projet actif assigné. Demande à l'Ops Manager de te rattacher à un projet.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-[12px] text-text-secondary">Sur quel projet veux-tu loguer ?</p>
      <div className="space-y-2">
        {projects.map((p) => {
          const isSelected = p.id === selectedId
          const phaseLabel = activePhaseLabel(p.phases)
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelect(p)}
              className={`flex w-full items-center gap-3 rounded-[10px] border px-4 py-3 text-left transition-colors ${
                isSelected
                  ? 'border-accent bg-[rgba(232,25,90,0.06)]'
                  : 'border-border bg-surface hover:bg-surface-2'
              }`}
            >
              <span
                className="size-9 shrink-0 rounded-full"
                style={{ backgroundColor: projectColor(p.id) }}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-text">
                  {p.name}
                </span>
                <span className="block truncate text-[11px] text-text-secondary">
                  {p.client ?? 'Projet interne'}
                  {phaseLabel ? ` · ${phaseLabel}` : ''}
                </span>
              </span>
              {isSelected && <CheckIcon />}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Step 2 — Revue tâches + blocage + autre
// ---------------------------------------------------------------------------

type Step2Props = {
  project: ProjectRow
  loading: boolean
  tasks: TaskRow[]
  checked: Set<string>
  onToggle: (id: string) => void
  blocker: string
  setBlocker: (s: string) => void
  other: string
  setOther: (s: string) => void
}

function Step2({
  project,
  loading,
  tasks,
  checked,
  onToggle,
  blocker,
  setBlocker,
  other,
  setOther,
}: Step2Props) {
  const today = todayISO()

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-3">
        <span
          className="size-8 shrink-0 rounded-full"
          style={{ backgroundColor: projectColor(project.id) }}
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold text-text">{project.name}</div>
          <div className="truncate text-[11px] text-text-secondary">
            {project.client ?? 'Projet interne'}
            {activePhaseLabel(project.phases)
              ? ` · ${activePhaseLabel(project.phases)}`
              : ''}
          </div>
        </div>
      </header>

      <section>
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.07em] text-text-muted">
          Tâches prévues
        </h3>
        {loading ? (
          <div className="space-y-2">
            <SkeletonRow />
            <SkeletonRow />
          </div>
        ) : tasks.length === 0 ? (
          <p className="rounded-[10px] bg-surface-2 px-3 py-3 text-[12px] text-text-secondary">
            Aucune tâche prévue aujourd'hui sur ce projet. Tu peux quand même loguer un
            blocage ou autre chose ci-dessous.
          </p>
        ) : (
          <ul className="space-y-1">
            {tasks.map((t) => {
              const isChecked = checked.has(t.id)
              const late = t.due_date !== null && t.due_date < today
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => onToggle(t.id)}
                    className={`flex w-full items-center gap-3 rounded-[10px] border px-3 py-2.5 text-left transition-colors ${
                      isChecked
                        ? 'border-[#16A34A33] bg-[#EAF3DE]'
                        : 'border-border bg-surface hover:bg-surface-2'
                    }`}
                  >
                    <span
                      className={`flex size-4 shrink-0 items-center justify-center rounded-full border ${
                        isChecked ? 'border-success bg-success' : 'border-border bg-surface'
                      }`}
                      aria-hidden="true"
                    >
                      {isChecked && <CheckIconSmall />}
                    </span>
                    <span
                      className={`min-w-0 flex-1 truncate text-[13px] ${
                        isChecked ? 'text-text-secondary line-through' : 'text-text'
                      }`}
                    >
                      {t.title}
                    </span>
                    {t.due_date && (
                      <span
                        className={`shrink-0 text-[11px] tabular-nums ${
                          late && !isChecked
                            ? 'font-semibold text-accent'
                            : 'text-text-muted'
                        }`}
                      >
                        {t.due_date}
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section>
        <label
          htmlFor="dl-blocker"
          className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.07em] text-text-muted"
        >
          Blocage ?
        </label>
        <textarea
          id="dl-blocker"
          value={blocker}
          onChange={(e) => setBlocker(e.target.value)}
          rows={2}
          placeholder="Optionnel — qu'est-ce qui bloque ?"
          className="w-full resize-none rounded-[10px] border border-border bg-surface-2 px-3 py-2 text-[13px] text-text placeholder:text-text-muted focus:border-accent focus:bg-surface focus:outline-none"
        />
      </section>

      <section>
        <label
          htmlFor="dl-other"
          className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.07em] text-text-muted"
        >
          Autre chose fait ?
        </label>
        <textarea
          id="dl-other"
          value={other}
          onChange={(e) => setOther(e.target.value)}
          rows={2}
          placeholder="Optionnel — contexte qualitatif"
          className="w-full resize-none rounded-[10px] border border-border bg-surface-2 px-3 py-2 text-[13px] text-text placeholder:text-text-muted focus:border-accent focus:bg-surface focus:outline-none"
        />
      </section>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Step 3 — Confirmation
// ---------------------------------------------------------------------------

function Step3({
  projectName,
  doneCount,
  totalCount,
}: {
  projectName: string
  doneCount: number
  totalCount: number
}) {
  return (
    <div className="flex flex-col items-center gap-4 py-8 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-[#EAF3DE] text-success">
        <CheckIconLarge />
      </span>
      <h3 className="text-[20px] font-extrabold text-text">Log enregistré</h3>
      <p className="text-[13px] text-text-secondary">
        {doneCount}/{totalCount} tâche{totalCount > 1 ? 's' : ''} sur{' '}
        <span className="font-semibold text-text">{projectName}</span>
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Atoms
// ---------------------------------------------------------------------------

function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="mb-4 rounded-[10px] bg-[#FBEAF0] px-3 py-2 text-[12px] font-medium text-accent"
    >
      {message}
    </div>
  )
}

function SkeletonRow() {
  return <div className="h-12 w-full animate-pulse rounded-[10px] bg-surface-2" />
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 text-accent"
    >
      <path d="m5 12 5 5L20 7" />
    </svg>
  )
}

function CheckIconSmall() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="white"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-3"
    >
      <path d="m5 12 5 5L20 7" />
    </svg>
  )
}

function CheckIconLarge() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-7"
    >
      <path d="m5 12 5 5L20 7" />
    </svg>
  )
}
