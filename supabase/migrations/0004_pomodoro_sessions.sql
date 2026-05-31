-- ============================================================================
-- 0004_pomodoro_sessions — Sessions Pomodoro complétées
--
-- Alimente les analytics Master OPS V2 (temps focus par projet, par tâche,
-- par consultant). Chaque session focus terminée (timer arrivé à zéro)
-- crée une ligne ici.
--
-- task_id et project_id sont nullable : une session peut être "libre"
-- (préparation réunion, rapport, etc.) sans tâche rattachée.
-- ============================================================================

create table public.pomodoro_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  task_id uuid references tasks(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  duration_minutes integer not null
    check (duration_minutes > 0 and duration_minutes <= 240),
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Index pour analytics : "sessions du user X sur la période N"
create index pomodoro_sessions_user_completed_idx
  on pomodoro_sessions(user_id, completed_at desc);

-- Index pour drill-down par tâche / projet (Master OPS V2)
create index pomodoro_sessions_task_idx
  on pomodoro_sessions(task_id)
  where task_id is not null;

create index pomodoro_sessions_project_idx
  on pomodoro_sessions(project_id)
  where project_id is not null;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table pomodoro_sessions enable row level security;

-- SELECT : chacun voit ses propres sessions ;
--         Pilote / Super Admin voient tout (Master OPS analytics).
create policy pomodoro_sessions_select on pomodoro_sessions for select
  using (user_id = auth.uid() or is_master_reader());

-- INSERT : chacun pour soi uniquement.
create policy pomodoro_sessions_insert on pomodoro_sessions for insert
  with check (user_id = auth.uid());

-- UPDATE : propriétaire (rectification de durée) + super_admin.
create policy pomodoro_sessions_update on pomodoro_sessions for update
  using (user_id = auth.uid() or is_super_admin())
  with check (user_id = auth.uid() or is_super_admin());

-- DELETE : propriétaire (annulation accidentelle) + super_admin.
create policy pomodoro_sessions_delete on pomodoro_sessions for delete
  using (user_id = auth.uid() or is_super_admin());
