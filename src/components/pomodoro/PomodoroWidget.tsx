import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type Status =
  | 'idle'
  | 'running'
  | 'paused'
  | 'finishedFocus'
  | 'finishedBreak'

type SessionType = 'focus' | 'shortBreak' | 'longBreak'

type Position = { x: number; y: number }

type AttachedTask = {
  id: string
  title: string
  project_id: string | null
} | null

type PomodoroState = {
  status: Status
  sessionType: SessionType
  durationSec: number // focus duration (configurée)
  remainingSec: number
  endTimestamp: number | null
  attached: AttachedTask
  position: Position | null // null = bottom-right par défaut
  minimized: boolean
  consecutiveFocus: number
  completedToday: number
  totalMinutesToday: number
  todayDate: string
  pendingSessionId: string | null // UUID — protège contre double-insert Supabase
}

type TaskOption = {
  id: string
  title: string
  project_id: string | null
  project_name: string | null
  status: string
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'toftal.pomodoro.state.v1'
const DEFAULT_FOCUS_MIN = 25
const SHORT_BREAK_MIN = 5
const LONG_BREAK_MIN = 15
const SESSIONS_BEFORE_LONG_BREAK = 4
const TICK_MS = 250

const WIDGET_WIDTH = 280
const WIDGET_HEIGHT = 220
const MIN_WIDTH = 64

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

function makeDefaultState(): PomodoroState {
  return {
    status: 'idle',
    sessionType: 'focus',
    durationSec: DEFAULT_FOCUS_MIN * 60,
    remainingSec: DEFAULT_FOCUS_MIN * 60,
    endTimestamp: null,
    attached: null,
    position: null,
    minimized: false,
    consecutiveFocus: 0,
    completedToday: 0,
    totalMinutesToday: 0,
    todayDate: todayISO(),
    pendingSessionId: null,
  }
}

function loadState(): PomodoroState {
  if (typeof window === 'undefined') return makeDefaultState()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return makeDefaultState()
    const parsed = JSON.parse(raw) as Partial<PomodoroState>
    const merged: PomodoroState = { ...makeDefaultState(), ...parsed }

    // Reset compteurs si on a changé de jour
    if (merged.todayDate !== todayISO()) {
      merged.todayDate = todayISO()
      merged.completedToday = 0
      merged.totalMinutesToday = 0
      merged.consecutiveFocus = 0
    }

    // Si le timer tournait, recalcule le remaining à partir du endTimestamp
    if (merged.status === 'running' && merged.endTimestamp !== null) {
      const remaining = Math.max(0, Math.ceil((merged.endTimestamp - Date.now()) / 1000))
      merged.remainingSec = remaining
      // Si le temps est écoulé pendant l'absence : on laisse status='running',
      // le premier tick déclenchera la transition normale (notif + insert).
    }
    return merged
  } catch {
    return makeDefaultState()
  }
}

function saveState(state: PomodoroState): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // quota / safari private mode → silent
  }
}

function formatMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function ensureNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return Promise.resolve(false)
  }
  if (Notification.permission === 'granted') return Promise.resolve(true)
  if (Notification.permission === 'denied') return Promise.resolve(false)
  return Notification.requestPermission().then((r) => r === 'granted')
}

function fireNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return
  if (Notification.permission !== 'granted') return
  try {
    new Notification(title, { body, icon: '/favicon.svg' })
  } catch {
    // ignore
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

function sessionLabel(t: SessionType): string {
  return t === 'focus' ? 'Focus' : t === 'shortBreak' ? 'Pause courte' : 'Pause longue'
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function PomodoroWidget() {
  const { user } = useAuth()
  const [state, setState] = useState<PomodoroState>(loadState)
  const [tasksList, setTasksList] = useState<TaskOption[]>([])
  const [attachOpen, setAttachOpen] = useState(false)
  const widgetRef = useRef<HTMLDivElement>(null)
  const stateRef = useRef(state)

  // Maintient stateRef à jour après chaque commit (lecture sûre dans les callbacks)
  useEffect(() => {
    stateRef.current = state
  })

  // -------------------------------------------------------------------------
  // Persistance — chaque changement de state
  // -------------------------------------------------------------------------
  useEffect(() => {
    saveState(state)
  }, [state])

  // Sauvegarde forcée toutes les secondes (filet de sécurité pour crash brutal)
  useEffect(() => {
    const id = window.setInterval(() => saveState(stateRef.current), 1000)
    return () => window.clearInterval(id)
  }, [])

  // -------------------------------------------------------------------------
  // Reset compteurs si on traverse minuit pendant que l'app tourne
  // -------------------------------------------------------------------------
  useEffect(() => {
    const id = window.setInterval(() => {
      const today = todayISO()
      if (stateRef.current.todayDate !== today) {
        setState((s) => ({
          ...s,
          todayDate: today,
          completedToday: 0,
          totalMinutesToday: 0,
          consecutiveFocus: 0,
        }))
      }
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])

  // -------------------------------------------------------------------------
  // Transition fin de timer — déclarés AVANT le tick effect qui les appelle
  // -------------------------------------------------------------------------
  const insertSessionIfPending = async (snapshot: PomodoroState): Promise<void> => {
    if (!user) return
    if (!snapshot.pendingSessionId) return // déjà inséré ou pas d'insert prévu
    const minutes = Math.max(1, Math.round(snapshot.durationSec / 60))
    try {
      const { error } = await supabase.from('pomodoro_sessions').insert({
        user_id: user.id,
        task_id: snapshot.attached?.id ?? null,
        project_id: snapshot.attached?.project_id ?? null,
        duration_minutes: minutes,
        completed_at: new Date().toISOString(),
      })
      if (error) return
      setState((s) =>
        s.pendingSessionId === snapshot.pendingSessionId
          ? { ...s, pendingSessionId: null }
          : s,
      )
    } catch {
      // silent
    }
  }

  const handleTimerHitZero = () => {
    const current = stateRef.current
    const finishedType = current.sessionType

    if (finishedType === 'focus') {
      void ensureNotificationPermission().then((ok) => {
        if (!ok) return
        const taskPart = current.attached ? ` · ${current.attached.title}` : ''
        fireNotification('Session Pomodoro terminée', `Focus${taskPart}`)
      })

      void insertSessionIfPending(current)

      const minutes = Math.max(1, Math.round(current.durationSec / 60))
      setState((s) => ({
        ...s,
        status: 'finishedFocus',
        remainingSec: 0,
        endTimestamp: null,
        consecutiveFocus: s.consecutiveFocus + 1,
        completedToday: s.completedToday + 1,
        totalMinutesToday: s.totalMinutesToday + minutes,
      }))
    } else {
      fireNotification('Pause terminée', 'Prêt pour la prochaine session focus.')
      setState((s) => ({
        ...s,
        status: 'finishedBreak',
        sessionType: 'focus',
        remainingSec: s.durationSec,
        endTimestamp: null,
      }))
    }
  }

  // -------------------------------------------------------------------------
  // Tick — quand running, décompte + déclenche fin
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (state.status !== 'running' || state.endTimestamp === null) return
    const endAt = state.endTimestamp

    const id = window.setInterval(() => {
      const now = Date.now()
      const remaining = Math.max(0, Math.ceil((endAt - now) / 1000))
      if (remaining <= 0) {
        window.clearInterval(id)
        handleTimerHitZero()
      } else {
        setState((s) => (s.remainingSec === remaining ? s : { ...s, remainingSec: remaining }))
      }
    }, TICK_MS)
    return () => window.clearInterval(id)
    // handleTimerHitZero lit stateRef — déps stables, pas besoin de le mettre en dep
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, state.endTimestamp])

  // -------------------------------------------------------------------------
  // Charger les tâches actives du user (pour le dropdown)
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!user) return
    let cancelled = false
    void (async () => {
      const res = await supabase
        .from('tasks')
        .select(
          'id, title, status, project_id, project:projects ( name )',
        )
        .eq('assigned_to', user.id)
        .in('status', ['todo', 'in_progress'])
        .is('deleted_at', null)
        .order('due_date', { ascending: true, nullsFirst: false })
        .limit(50)
      if (cancelled || res.error) return
      const list: TaskOption[] = ((res.data ?? []) as unknown as Array<{
        id: string
        title: string
        status: string
        project_id: string | null
        project: { name: string } | { name: string }[] | null
      }>).map((t) => {
        const proj = Array.isArray(t.project) ? t.project[0] : t.project
        return {
          id: t.id,
          title: t.title,
          status: t.status,
          project_id: t.project_id,
          project_name: proj?.name ?? null,
        }
      })
      setTasksList(list)
    })()
    return () => {
      cancelled = true
    }
  }, [user])

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------
  const handlePlay = async () => {
    await ensureNotificationPermission()
    setState((s) => {
      const remaining = s.remainingSec > 0 ? s.remainingSec : s.durationSec
      // Nouveau cycle focus : génère un pendingSessionId pour l'insert futur
      const pendingId =
        s.sessionType === 'focus' && s.status !== 'paused'
          ? crypto.randomUUID()
          : s.pendingSessionId
      return {
        ...s,
        status: 'running',
        remainingSec: remaining,
        endTimestamp: Date.now() + remaining * 1000,
        pendingSessionId: pendingId,
      }
    })
  }

  const handlePause = () => {
    setState((s) => ({
      ...s,
      status: 'paused',
      endTimestamp: null,
    }))
  }

  const handleReset = () => {
    setState((s) => {
      const base = s.sessionType === 'focus' ? s.durationSec : breakDuration(s.sessionType)
      return {
        ...s,
        status: 'idle',
        remainingSec: base,
        endTimestamp: null,
        // Reset consécutif si on coupe un focus en cours
        consecutiveFocus: s.status === 'running' && s.sessionType === 'focus' ? 0 : s.consecutiveFocus,
        pendingSessionId: null,
      }
    })
  }

  const handleSkipBreak = () => {
    setState((s) => ({
      ...s,
      status: 'idle',
      sessionType: 'focus',
      remainingSec: s.durationSec,
      endTimestamp: null,
    }))
  }

  const handleStartBreak = () => {
    setState((s) => {
      const isLong = s.consecutiveFocus > 0 && s.consecutiveFocus % SESSIONS_BEFORE_LONG_BREAK === 0
      const breakType: SessionType = isLong ? 'longBreak' : 'shortBreak'
      const dur = breakDuration(breakType)
      return {
        ...s,
        status: 'running',
        sessionType: breakType,
        remainingSec: dur,
        endTimestamp: Date.now() + dur * 1000,
      }
    })
  }

  const handleTaskDone = async () => {
    const current = stateRef.current
    if (current.attached?.id && user) {
      try {
        await supabase.from('tasks').update({ status: 'done' }).eq('id', current.attached.id)
      } catch {
        // silent
      }
    }
    handleStartBreak()
  }

  const handleTaskNotDone = () => {
    handleStartBreak()
  }

  const handleDurationChange = (rawMinutes: number) => {
    const minutes = clamp(Math.floor(rawMinutes), 1, 99)
    const sec = minutes * 60
    setState((s) => {
      // N'autorise la reconfiguration que si idle
      if (s.status !== 'idle') return s
      return {
        ...s,
        durationSec: sec,
        remainingSec: sec,
      }
    })
  }

  const handleAttachTask = (taskId: string) => {
    const t = tasksList.find((x) => x.id === taskId)
    if (!t) return
    setState((s) => ({
      ...s,
      attached: { id: t.id, title: t.title, project_id: t.project_id },
    }))
    setAttachOpen(false)
  }

  const handleDetachTask = () => {
    setState((s) => ({ ...s, attached: null }))
  }

  const handleToggleMinimize = () => {
    setState((s) => ({ ...s, minimized: !s.minimized }))
  }

  // -------------------------------------------------------------------------
  // Drag
  // -------------------------------------------------------------------------
  const handleDragMouseDown = (e: React.MouseEvent) => {
    if (!widgetRef.current) return
    const rect = widgetRef.current.getBoundingClientRect()
    const offsetX = e.clientX - rect.left
    const offsetY = e.clientY - rect.top
    const width = rect.width
    const height = rect.height
    e.preventDefault()

    const onMove = (ev: MouseEvent) => {
      const x = clamp(ev.clientX - offsetX, 4, window.innerWidth - width - 4)
      const y = clamp(ev.clientY - offsetY, 4, window.innerHeight - height - 4)
      setState((s) => ({ ...s, position: { x, y } }))
    }
    const onUp = () => {
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }

  // -------------------------------------------------------------------------
  // Derived
  // -------------------------------------------------------------------------
  const currentDuration =
    state.sessionType === 'focus' ? state.durationSec : breakDuration(state.sessionType)
  const progress = currentDuration > 0 ? 1 - state.remainingSec / currentDuration : 0
  const positionStyle: React.CSSProperties = state.position
    ? { top: state.position.y, left: state.position.x }
    : { bottom: 24, right: 24 }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  if (state.minimized) {
    return (
      <div
        ref={widgetRef}
        className="fixed z-30"
        style={positionStyle}
      >
        <button
          type="button"
          aria-label="Agrandir le widget Pomodoro"
          onClick={handleToggleMinimize}
          onMouseDown={handleDragMouseDown}
          className="relative flex size-14 cursor-grab items-center justify-center rounded-full border border-border bg-surface shadow-[0_4px_14px_rgba(0,0,0,0.08)] active:cursor-grabbing"
        >
          <Ring size={56} stroke={4} progress={progress} active={state.status === 'running'} />
          <span className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold tabular-nums text-text">
            {formatMMSS(state.remainingSec)}
          </span>
        </button>
      </div>
    )
  }

  return (
    <div
      ref={widgetRef}
      className="fixed z-30 w-[280px] select-none rounded-[14px] border border-border bg-surface shadow-[0_8px_24px_rgba(0,0,0,0.10)]"
      style={positionStyle}
    >
      <DragHeader
        onMouseDown={handleDragMouseDown}
        onMinimize={handleToggleMinimize}
        sessionType={state.sessionType}
      />

      <div className="flex flex-col items-center gap-3 px-5 pb-4 pt-2">
        <div className="relative flex size-32 items-center justify-center">
          <Ring size={128} stroke={6} progress={progress} active={state.status === 'running'} />
          <div className="absolute flex flex-col items-center">
            <span className="font-mono text-[26px] font-extrabold tabular-nums tracking-tight text-text">
              {formatMMSS(state.remainingSec)}
            </span>
            <span className="text-[10px] uppercase tracking-[0.07em] text-text-muted">
              {sessionLabel(state.sessionType)}
            </span>
          </div>
        </div>

        {state.sessionType === 'focus' && state.status === 'idle' && (
          <DurationEditor
            minutes={Math.round(state.durationSec / 60)}
            onChange={handleDurationChange}
          />
        )}

        <Controls
          status={state.status}
          sessionType={state.sessionType}
          onPlay={() => void handlePlay()}
          onPause={handlePause}
          onReset={handleReset}
          onSkipBreak={handleSkipBreak}
        />

        {state.status === 'finishedFocus' && (
          <FinishedPrompt
            taskTitle={state.attached?.title ?? null}
            onYes={() => void handleTaskDone()}
            onNo={handleTaskNotDone}
          />
        )}

        <TaskAttachRow
          attached={state.attached}
          tasks={tasksList}
          open={attachOpen}
          setOpen={setAttachOpen}
          onAttach={handleAttachTask}
          onDetach={handleDetachTask}
        />

        <TodayCounter
          sessions={state.completedToday}
          minutes={state.totalMinutesToday}
        />
      </div>
    </div>
  )
}

function breakDuration(type: SessionType): number {
  if (type === 'shortBreak') return SHORT_BREAK_MIN * 60
  if (type === 'longBreak') return LONG_BREAK_MIN * 60
  return 0
}

// ---------------------------------------------------------------------------
// Ring SVG
// ---------------------------------------------------------------------------

function Ring({
  size,
  stroke,
  progress,
  active,
}: {
  size: number
  stroke: number
  progress: number
  active: boolean
}) {
  const cx = size / 2
  const cy = size / 2
  const r = (size - stroke) / 2 - 1
  const c = 2 * Math.PI * r
  const offset = c * (1 - clamp(progress, 0, 1))
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      <circle cx={cx} cy={cy} r={r} stroke="#E4E6ED" strokeWidth={stroke} fill="none" />
      <circle
        cx={cx}
        cy={cy}
        r={r}
        stroke="#E8195A"
        strokeWidth={stroke}
        fill="none"
        strokeDasharray={c}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className={active ? 'transition-[stroke-dashoffset] duration-300 ease-linear' : ''}
      />
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Header (drag handle)
// ---------------------------------------------------------------------------

function DragHeader({
  onMouseDown,
  onMinimize,
  sessionType,
}: {
  onMouseDown: (e: React.MouseEvent) => void
  onMinimize: () => void
  sessionType: SessionType
}) {
  return (
    <div
      onMouseDown={onMouseDown}
      className="flex h-9 cursor-grab items-center justify-between rounded-t-[14px] border-b border-border bg-surface-2 px-3 active:cursor-grabbing"
    >
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.07em] text-text-muted">
        <DragDotsIcon />
        Pomodoro · {sessionLabel(sessionType)}
      </div>
      <button
        type="button"
        aria-label="Réduire"
        onClick={onMinimize}
        onMouseDown={(e) => e.stopPropagation()}
        className="rounded-md p-1 text-text-secondary hover:bg-border"
      >
        <MinimizeIcon />
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Duration editor
// ---------------------------------------------------------------------------

function DurationEditor({
  minutes,
  onChange,
}: {
  minutes: number
  onChange: (m: number) => void
}) {
  return (
    <label className="flex items-center gap-2 text-[11px] text-text-secondary">
      <span className="uppercase tracking-[0.07em] text-text-muted">Durée</span>
      <input
        type="number"
        min={1}
        max={99}
        value={minutes}
        onChange={(e) => {
          const v = Number.parseInt(e.target.value, 10)
          if (!Number.isNaN(v)) onChange(v)
        }}
        className="w-12 rounded-[8px] border border-border bg-surface px-2 py-1 text-center text-[12px] font-semibold text-text focus:border-accent focus:outline-none"
      />
      <span>min</span>
    </label>
  )
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

function Controls({
  status,
  sessionType,
  onPlay,
  onPause,
  onReset,
  onSkipBreak,
}: {
  status: Status
  sessionType: SessionType
  onPlay: () => void
  onPause: () => void
  onReset: () => void
  onSkipBreak: () => void
}) {
  if (status === 'finishedFocus') {
    return null // le FinishedPrompt s'occupe des actions
  }
  if (status === 'finishedBreak') {
    return (
      <div className="flex gap-2">
        <PrimaryBtn onClick={onPlay}>Démarrer focus</PrimaryBtn>
      </div>
    )
  }

  const isRunning = status === 'running'
  const isBreak = sessionType !== 'focus'

  return (
    <div className="flex items-center gap-2">
      {isRunning ? (
        <IconBtn label="Pause" onClick={onPause}>
          <PauseIcon />
        </IconBtn>
      ) : (
        <IconBtn label="Démarrer" onClick={onPlay} primary>
          <PlayIcon />
        </IconBtn>
      )}
      <IconBtn label="Réinitialiser" onClick={onReset}>
        <ResetIcon />
      </IconBtn>
      {isBreak && (
        <button
          type="button"
          onClick={onSkipBreak}
          className="rounded-[8px] px-3 py-1 text-[11px] font-semibold text-text-secondary hover:bg-surface-2"
        >
          Passer la pause
        </button>
      )}
    </div>
  )
}

function IconBtn({
  label,
  onClick,
  primary = false,
  children,
}: {
  label: string
  onClick: () => void
  primary?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={
        primary
          ? 'flex size-10 items-center justify-center rounded-full bg-accent text-white shadow-[0_4px_14px_rgba(232,25,90,0.3)] hover:opacity-90'
          : 'flex size-10 items-center justify-center rounded-full border border-border bg-surface text-text hover:bg-surface-2'
      }
    >
      {children}
    </button>
  )
}

function PrimaryBtn({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-[10px] bg-accent px-4 py-2 text-[12px] font-semibold text-white shadow-[0_4px_14px_rgba(232,25,90,0.3)] hover:opacity-90"
    >
      {children}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Finished focus prompt
// ---------------------------------------------------------------------------

function FinishedPrompt({
  taskTitle,
  onYes,
  onNo,
}: {
  taskTitle: string | null
  onYes: () => void
  onNo: () => void
}) {
  return (
    <div className="w-full rounded-[10px] border border-[#16A34A33] bg-[#EAF3DE] px-3 py-3 text-center">
      <div className="text-[12px] font-semibold text-success">Session terminée 🎯</div>
      {taskTitle ? (
        <div className="mt-1 truncate text-[11px] text-text-secondary">
          Tâche : <span className="font-semibold text-text">{taskTitle}</span>
        </div>
      ) : null}
      <div className="mt-1 text-[11px] text-text-secondary">Tâche terminée ?</div>
      <div className="mt-2 flex justify-center gap-2">
        <button
          type="button"
          onClick={onYes}
          className="rounded-[8px] bg-success px-3 py-1 text-[11px] font-semibold text-white hover:opacity-90"
        >
          Oui
        </button>
        <button
          type="button"
          onClick={onNo}
          className="rounded-[8px] border border-border bg-surface px-3 py-1 text-[11px] font-semibold text-text-secondary hover:bg-surface-2"
        >
          Pas encore
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Task attach row + popover
// ---------------------------------------------------------------------------

function TaskAttachRow({
  attached,
  tasks,
  open,
  setOpen,
  onAttach,
  onDetach,
}: {
  attached: AttachedTask
  tasks: TaskOption[]
  open: boolean
  setOpen: (b: boolean) => void
  onAttach: (id: string) => void
  onDetach: () => void
}) {
  return (
    <div className="w-full">
      {attached ? (
        <div className="flex items-center gap-2 rounded-[10px] bg-surface-2 px-3 py-2">
          <span className="size-2 shrink-0 rounded-full bg-accent" />
          <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-text">
            {attached.title}
          </span>
          <button
            type="button"
            onClick={onDetach}
            aria-label="Détacher la tâche"
            className="rounded p-1 text-text-muted hover:bg-border hover:text-text"
          >
            <SmallCloseIcon />
          </button>
        </div>
      ) : (
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpen(!open)}
            className="flex w-full items-center justify-center gap-1 rounded-[10px] border border-dashed border-border px-3 py-2 text-[12px] font-medium text-text-secondary hover:border-accent hover:text-accent"
          >
            + Rattacher à une tâche
          </button>
          {open && (
            <div className="absolute bottom-full left-0 right-0 mb-2 max-h-56 overflow-auto rounded-[10px] border border-border bg-surface p-1 shadow-[0_8px_24px_rgba(0,0,0,0.10)]">
              {tasks.length === 0 ? (
                <div className="px-3 py-2 text-[11px] text-text-muted">Aucune tâche active</div>
              ) : (
                tasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onAttach(t.id)}
                    className="block w-full rounded-[8px] px-2 py-1.5 text-left text-[12px] hover:bg-surface-2"
                  >
                    <div className="truncate font-medium text-text">{t.title}</div>
                    {t.project_name && (
                      <div className="truncate text-[10px] text-text-muted">{t.project_name}</div>
                    )}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Today counter
// ---------------------------------------------------------------------------

function TodayCounter({ sessions, minutes }: { sessions: number; minutes: number }) {
  return (
    <div className="flex w-full items-center justify-between border-t border-border pt-3 text-[11px] text-text-muted">
      <span>
        Aujourd'hui : <span className="font-semibold text-text">{sessions}</span> session
        {sessions > 1 ? 's' : ''}
      </span>
      <span>
        <span className="font-semibold text-text">{minutes}</span> min focus
      </span>
    </div>
  )
}

// Évite TS noUnusedLocals sur WIDGET_WIDTH / HEIGHT / MIN_WIDTH (réservés pour V1
// snap-to-edge — laissés en place pour ne pas perdre la décision dimensionnelle)
void WIDGET_WIDTH
void WIDGET_HEIGHT
void MIN_WIDTH

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4">
      <path d="M8 5v14l11-7z" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4">
      <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
    </svg>
  )
}

function ResetIcon() {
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
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  )
}

function MinimizeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-3.5"
    >
      <path d="M5 12h14" />
    </svg>
  )
}

function DragDotsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="size-3.5">
      <circle cx="9" cy="6" r="1.5" />
      <circle cx="15" cy="6" r="1.5" />
      <circle cx="9" cy="12" r="1.5" />
      <circle cx="15" cy="12" r="1.5" />
      <circle cx="9" cy="18" r="1.5" />
      <circle cx="15" cy="18" r="1.5" />
    </svg>
  )
}

function SmallCloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-3"
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  )
}
