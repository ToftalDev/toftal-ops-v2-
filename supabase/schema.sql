-- ============================================================================
-- Toftal OPS / Master OPS — Schema PostgreSQL (Supabase)
-- Source : TRD v0.1 — section 3 (Schéma de Base de Données)
-- Normes : UUID v4 PostgreSQL · created_at/updated_at via triggers · soft delete
--          · RLS activé · index sur colonnes de filtrage · audit via triggers
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Extensions
-- ----------------------------------------------------------------------------
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Enums
-- ----------------------------------------------------------------------------
-- Rôles (PRD §5 matrice définitive) :
--   super_admin : Ops Manager — config complète + tous les accès
--   pilote      : Cofondateurs (CEO/COO) — Master OPS complet en lecture, pas de config
--   manager     : Chefs de projet ERP — gestion projets et tâches
--   contributor : Consultants — leurs projets, daily logs, tâches
create type user_role as enum ('super_admin', 'pilote', 'manager', 'contributor');

create type project_type as enum ('erp_implementation', 'product');
create type project_mode as enum ('classic', 'scrum');
create type project_priority as enum ('strategic', 'standard', 'low');
create type project_status as enum ('active', 'on_hold', 'completed', 'cancelled');
create type project_member_role as enum ('lead', 'member');

create type phase_name as enum ('diagnostic', 'parametrage', 'formation', 'recette', 'go_live', 'support');
create type phase_status as enum ('pending', 'in_progress', 'completed');

create type sprint_status as enum ('planned', 'active', 'completed');

create type task_category as enum ('feature', 'bug', 'decision', 'milestone');
create type task_priority as enum ('high', 'medium', 'low');
-- UXUI v1.1 §3.3 + UX rule 5.2 : tâche créée par consultant → 'pending_validation'
-- Manager approuve → 'todo'. La tâche en pending_validation ne compte pas dans les métriques.
create type task_status as enum ('todo', 'pending_validation', 'in_progress', 'blocked', 'done');

create type alert_type as enum ('missing_update', 'milestone_overdue', 'sprint_at_risk', 'task_blocked');
create type alert_severity as enum ('orange', 'red');

create type briefing_status as enum ('generated', 'failed', 'retrying');

create type okr_quarter as enum ('Q1', 'Q2', 'Q3', 'Q4');
create type okr_status as enum ('active', 'achieved', 'missed');

create type kpi_axis as enum ('projects', 'finance', 'marketing', 'team', 'product');
create type kpi_chart_type as enum ('bar', 'line', 'gauge', 'counter');
create type kpi_formula_type as enum ('manual', 'computed');
create type kpi_frequency as enum ('daily', 'weekly', 'monthly');

create type notification_type as enum ('daily_log_reminder', 'alert_created', 'briefing_ready', 'system');

create type audit_action as enum ('insert', 'update', 'delete');

-- ----------------------------------------------------------------------------
-- Fonction utilitaire — updated_at automatique
-- ----------------------------------------------------------------------------
create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- ============================================================================
-- 1. users — Utilisateurs de la plateforme
-- ============================================================================
create table users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  full_name text not null,
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger users_updated_at
  before update on users
  for each row execute function set_updated_at();

-- ============================================================================
-- 2. user_roles — Rôles assignés par utilisateur (many-to-many)
-- ============================================================================
create table user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  role user_role not null,
  granted_by uuid references users(id),
  granted_at timestamptz not null default now(),
  unique (user_id, role)
);

create index user_roles_user_id_idx on user_roles(user_id);

-- ============================================================================
-- 3. projects — Tous les projets Toftal (ERP clients + Toftal App)
-- ============================================================================
create table projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type project_type not null,
  mode project_mode not null,
  priority project_priority not null default 'standard',
  client text,
  status project_status not null default 'active',
  start_date date,
  end_date date,
  budget numeric(14, 2),
  links jsonb not null default '[]'::jsonb,
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index projects_status_idx on projects(status);
create index projects_priority_idx on projects(priority);
create index projects_type_idx on projects(type);
create index projects_deleted_at_idx on projects(deleted_at);

create trigger projects_updated_at
  before update on projects
  for each row execute function set_updated_at();

-- ============================================================================
-- 4. project_members — Assignation membres aux projets
-- ============================================================================
create table project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role project_member_role not null default 'member',
  assigned_at timestamptz not null default now(),
  unique (project_id, user_id)
);

create index project_members_project_id_idx on project_members(project_id);
create index project_members_user_id_idx on project_members(user_id);

-- ============================================================================
-- 5. phases — Étapes des projets ERP (mode Classique)
-- ============================================================================
create table phases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name phase_name not null,
  "order" integer not null,
  planned_start date,
  planned_end date,
  original_planned_end date,  -- jamais modifié — mesure le glissement
  actual_end date,
  status phase_status not null default 'pending',
  links jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index phases_project_id_idx on phases(project_id);

create trigger phases_updated_at
  before update on phases
  for each row execute function set_updated_at();

-- ============================================================================
-- 6. sprints — Cycles itératifs (mode Scrum Toftal App)
-- ============================================================================
create table sprints (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  goal text,
  start_date date not null,
  end_date date not null,
  status sprint_status not null default 'planned',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sprints_project_id_idx on sprints(project_id);

create trigger sprints_updated_at
  before update on sprints
  for each row execute function set_updated_at();

-- ============================================================================
-- 7. tasks — Toutes les tâches (projet + personnelles)
-- ============================================================================
create table tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  owner_id uuid not null references users(id),
  -- UX rule 5.2 : pas de tâche orpheline
  assigned_to uuid not null references users(id),
  project_id uuid references projects(id) on delete cascade,
  phase_id uuid references phases(id) on delete set null,
  sprint_id uuid references sprints(id) on delete set null,
  category task_category,
  priority task_priority not null default 'medium',
  status task_status not null default 'todo',
  due_date date,
  links jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index tasks_project_id_idx on tasks(project_id);
create index tasks_owner_id_idx on tasks(owner_id);
create index tasks_assigned_to_idx on tasks(assigned_to);
create index tasks_status_idx on tasks(status);
create index tasks_deleted_at_idx on tasks(deleted_at);

create trigger tasks_updated_at
  before update on tasks
  for each row execute function set_updated_at();

-- ============================================================================
-- 8. daily_logs — Saisies quotidiennes des contributeurs
-- ============================================================================
create table daily_logs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  log_date date not null,
  raw_input text,
  structured_done text,
  structured_next text,
  structured_blocker text,
  final_done text,
  final_next text,
  final_blocker text,
  ai_suggested_task text,
  ai_suggestion_accepted boolean,
  links jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- UX rule 5.1 : un seul log par jour par projet par utilisateur
  unique (project_id, user_id, log_date)
);

create index daily_logs_project_id_idx on daily_logs(project_id);
create index daily_logs_user_id_idx on daily_logs(user_id);
create index daily_logs_log_date_idx on daily_logs(log_date);

create trigger daily_logs_updated_at
  before update on daily_logs
  for each row execute function set_updated_at();

-- ============================================================================
-- 9. alerts — Alertes générées automatiquement par check-alerts
-- ============================================================================
create table alerts (
  id uuid primary key default gen_random_uuid(),
  type alert_type not null,
  severity alert_severity not null,
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid references users(id) on delete set null,
  message text not null,
  is_seen boolean not null default false,
  is_resolved boolean not null default false,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index alerts_project_id_idx on alerts(project_id);
create index alerts_severity_idx on alerts(severity);
create index alerts_is_resolved_idx on alerts(is_resolved);

-- Contrainte : une seule alerte active par (type, project_id, user_id)
-- coalesce sur user_id pour gérer les alertes globales (user_id null)
create unique index alerts_active_unique_idx
  on alerts (type, project_id, coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where is_resolved = false;

-- ============================================================================
-- 10. briefings — Briefings IA quotidiens générés par Claude
-- ============================================================================
create table briefings (
  id uuid primary key default gen_random_uuid(),
  date date unique not null,
  content text,
  status briefing_status not null default 'retrying',
  retry_count integer not null default 0,
  generated_at timestamptz,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 11. okrs — Objectifs trimestriels (direction)
-- ============================================================================
create table okrs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  quarter okr_quarter not null,
  year integer not null,
  status okr_status not null default 'active',
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger okrs_updated_at
  before update on okrs
  for each row execute function set_updated_at();

-- ============================================================================
-- 12. key_results — Résultats clés liés aux OKRs
-- ============================================================================
create table key_results (
  id uuid primary key default gen_random_uuid(),
  okr_id uuid not null references okrs(id) on delete cascade,
  title text not null,
  target_value numeric(14, 2) not null,
  current_value numeric(14, 2) not null default 0,
  unit text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index key_results_okr_id_idx on key_results(okr_id);

create trigger key_results_updated_at
  before update on key_results
  for each row execute function set_updated_at();

-- ============================================================================
-- 13. key_result_projects — Liaison Key Results ↔ Projets (composite PK)
-- ============================================================================
create table key_result_projects (
  key_result_id uuid not null references key_results(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  primary key (key_result_id, project_id)
);

-- ============================================================================
-- 14. kpis — KPIs configurables par le Super Admin
-- ============================================================================
create table kpis (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  axis kpi_axis not null,
  chart_type kpi_chart_type not null,
  formula_type kpi_formula_type not null default 'manual',
  frequency kpi_frequency not null,
  threshold_orange numeric(14, 2),
  threshold_red numeric(14, 2),
  unit text,
  is_active boolean not null default true,
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Contrainte TRD : threshold_red > threshold_orange (si les deux définis)
  constraint kpis_threshold_order_chk
    check (threshold_red is null or threshold_orange is null or threshold_red > threshold_orange)
);

create trigger kpis_updated_at
  before update on kpis
  for each row execute function set_updated_at();

-- ============================================================================
-- 15. kpi_values — Valeurs historiques des KPIs par période
-- ============================================================================
create table kpi_values (
  id uuid primary key default gen_random_uuid(),
  kpi_id uuid not null references kpis(id) on delete cascade,
  value numeric(14, 2) not null,
  period text not null,  -- ex: 2026-W21 (hebdo) ou 2026-05 (mensuel)
  recorded_by uuid references users(id),
  recorded_at timestamptz not null default now(),
  unique (kpi_id, period)
);

create index kpi_values_kpi_id_idx on kpi_values(kpi_id);
create index kpi_values_period_idx on kpi_values(period);

-- ============================================================================
-- 16. notifications — Notifications et rappels par utilisateur
-- ============================================================================
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  type notification_type not null,
  content text not null,
  is_read boolean not null default false,
  sent_at timestamptz not null default now()
);

create index notifications_user_id_idx on notifications(user_id);
create index notifications_is_read_idx on notifications(is_read);

-- ============================================================================
-- 17. audit_logs — Historique des modifications importantes
-- ============================================================================
create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id),
  table_name text not null,
  record_id uuid not null,
  action audit_action not null,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_table_record_idx on audit_logs(table_name, record_id);
create index audit_logs_user_id_idx on audit_logs(user_id);

-- ----------------------------------------------------------------------------
-- Trigger audit générique — à attacher manuellement aux tables sensibles
-- ----------------------------------------------------------------------------
create or replace function audit_trigger()
returns trigger as $$
declare
  v_user uuid;
begin
  -- auth.uid() est null hors contexte Supabase auth (ex : Edge Function)
  begin
    v_user := auth.uid();
  exception when others then
    v_user := null;
  end;

  if tg_op = 'INSERT' then
    insert into audit_logs(user_id, table_name, record_id, action, new_values)
      values (v_user, tg_table_name, new.id, 'insert', to_jsonb(new));
    return new;
  elsif tg_op = 'UPDATE' then
    insert into audit_logs(user_id, table_name, record_id, action, old_values, new_values)
      values (v_user, tg_table_name, new.id, 'update', to_jsonb(old), to_jsonb(new));
    return new;
  elsif tg_op = 'DELETE' then
    insert into audit_logs(user_id, table_name, record_id, action, old_values)
      values (v_user, tg_table_name, old.id, 'delete', to_jsonb(old));
    return old;
  end if;
  return null;
end;
$$ language plpgsql security definer;

-- Attacher l'audit aux tables sensibles
create trigger audit_projects
  after insert or update or delete on projects
  for each row execute function audit_trigger();

create trigger audit_tasks
  after insert or update or delete on tasks
  for each row execute function audit_trigger();

create trigger audit_user_roles
  after insert or update or delete on user_roles
  for each row execute function audit_trigger();

create trigger audit_kpis
  after insert or update or delete on kpis
  for each row execute function audit_trigger();

create trigger audit_okrs
  after insert or update or delete on okrs
  for each row execute function audit_trigger();

-- ============================================================================
-- Row Level Security — politiques par table (TRD section 4)
-- ============================================================================

alter table users enable row level security;
alter table user_roles enable row level security;
alter table projects enable row level security;
alter table project_members enable row level security;
alter table phases enable row level security;
alter table sprints enable row level security;
alter table tasks enable row level security;
alter table daily_logs enable row level security;
alter table alerts enable row level security;
alter table briefings enable row level security;
alter table okrs enable row level security;
alter table key_results enable row level security;
alter table key_result_projects enable row level security;
alter table kpis enable row level security;
alter table kpi_values enable row level security;
alter table notifications enable row level security;
alter table audit_logs enable row level security;

-- Helper : l'utilisateur courant est-il Super Admin ?
create or replace function is_super_admin()
returns boolean as $$
  select exists (
    select 1 from user_roles
    where user_id = auth.uid() and role = 'super_admin'
  );
$$ language sql stable security definer;

-- Helper : l'utilisateur courant est-il Pilote (cofondateur) ?
-- Pilote = lecture seule Master OPS complet. Aucun droit d'écriture.
create or replace function is_pilote()
returns boolean as $$
  select exists (
    select 1 from user_roles
    where user_id = auth.uid() and role = 'pilote'
  );
$$ language sql stable security definer;

-- Helper : peut lire Master OPS complet (Super Admin OU Pilote) ?
create or replace function is_master_reader()
returns boolean as $$
  select is_super_admin() or is_pilote();
$$ language sql stable security definer;

-- Helper : l'utilisateur courant peut-il gérer projets/tâches (écriture) ?
-- Super Admin + Manager uniquement. Le Pilote est en lecture seule.
create or replace function is_manager()
returns boolean as $$
  select exists (
    select 1 from user_roles
    where user_id = auth.uid() and role in ('super_admin', 'manager')
  );
$$ language sql stable security definer;

-- Helper : l'utilisateur courant est-il membre du projet ?
create or replace function is_project_member(p_project_id uuid)
returns boolean as $$
  select exists (
    select 1 from project_members
    where project_id = p_project_id and user_id = auth.uid()
  );
$$ language sql stable security definer;

-- users — chacun voit son profil, master readers voient tous les users (annuaire équipe)
create policy users_select on users for select
  using (id = auth.uid() or is_master_reader() or is_manager());
create policy users_update on users for update
  using (id = auth.uid() or is_super_admin());
create policy users_insert on users for insert
  with check (is_super_admin());

-- user_roles — super admin uniquement
create policy user_roles_all on user_roles for all
  using (is_super_admin())
  with check (is_super_admin());

-- projects — Pilote/Super Admin voient tout (Master OPS), Manager voit ses projets, Contributeur ses projets
create policy projects_select on projects for select
  using (
    is_master_reader()
    or is_project_member(id)
  );
create policy projects_modify on projects for all
  using (is_manager())
  with check (is_manager());

-- project_members — Pilote/Super Admin voient tout, chacun voit ses appartenances, manager voit son périmètre
create policy project_members_select on project_members for select
  using (
    is_master_reader()
    or user_id = auth.uid()
    or (is_manager() and is_project_member(project_id))
  );
create policy project_members_modify on project_members for all
  using (is_manager())
  with check (is_manager());

-- phases / sprints — Pilote/Super Admin voient tout, sinon membres du projet
create policy phases_select on phases for select
  using (is_master_reader() or is_project_member(project_id));
create policy phases_modify on phases for all
  using (is_manager())
  with check (is_manager());

create policy sprints_select on sprints for select
  using (is_master_reader() or is_project_member(project_id));
create policy sprints_modify on sprints for all
  using (is_manager())
  with check (is_manager());

-- tasks — Pilote/Super Admin voient tout, contributeur voit ses tâches + tâches projet de ses projets
create policy tasks_select on tasks for select
  using (
    is_master_reader()
    or owner_id = auth.uid()
    or assigned_to = auth.uid()
    or (project_id is not null and is_project_member(project_id))
  );
create policy tasks_insert on tasks for insert
  with check (
    owner_id = auth.uid()
    and (project_id is null or is_project_member(project_id) or is_manager())
  );
create policy tasks_update on tasks for update
  using (
    is_super_admin()
    or owner_id = auth.uid()
    or assigned_to = auth.uid()
    or (project_id is not null and is_manager())
  );
create policy tasks_delete on tasks for delete
  using (is_super_admin() or owner_id = auth.uid() or is_manager());

-- daily_logs — Pilote/Super Admin voient tout (Master OPS Opérationnel),
-- contributeur ses logs, manager logs de ses projets
create policy daily_logs_select on daily_logs for select
  using (
    is_master_reader()
    or user_id = auth.uid()
    or (is_manager() and is_project_member(project_id))
  );
create policy daily_logs_insert on daily_logs for insert
  with check (user_id = auth.uid() and is_project_member(project_id));
create policy daily_logs_update on daily_logs for update
  using (user_id = auth.uid() or is_super_admin());
create policy daily_logs_delete on daily_logs for delete
  using (user_id = auth.uid() or is_super_admin());

-- alerts — Pilote/Super Admin voient tout (Master OPS Alertes), managers voient celles de leurs projets
create policy alerts_select on alerts for select
  using (
    is_master_reader()
    or (is_manager() and is_project_member(project_id))
  );
-- Le Pilote est lecture seule — pas inclus dans modify
create policy alerts_modify on alerts for all
  using (is_super_admin() or is_manager())
  with check (is_super_admin() or is_manager());

-- briefings — Super Admin + Pilote (cible principale du briefing IA matinal)
create policy briefings_select on briefings for select
  using (is_master_reader());
-- Écriture : super_admin uniquement (Edge Function utilise service_role qui bypass RLS)
create policy briefings_modify on briefings for all
  using (is_super_admin())
  with check (is_super_admin());

-- okrs / key_results — lecture pour tous authentifiés, écriture super admin
create policy okrs_select on okrs for select using (auth.uid() is not null);
create policy okrs_modify on okrs for all using (is_super_admin()) with check (is_super_admin());

create policy key_results_select on key_results for select using (auth.uid() is not null);
create policy key_results_modify on key_results for all
  using (is_super_admin()) with check (is_super_admin());

create policy key_result_projects_select on key_result_projects for select
  using (auth.uid() is not null);
create policy key_result_projects_modify on key_result_projects for all
  using (is_super_admin()) with check (is_super_admin());

-- kpis / kpi_values — lecture pour tous rôles, écriture super admin
create policy kpis_select on kpis for select using (auth.uid() is not null);
create policy kpis_modify on kpis for all
  using (is_super_admin()) with check (is_super_admin());

create policy kpi_values_select on kpi_values for select using (auth.uid() is not null);
create policy kpi_values_modify on kpi_values for all
  using (is_super_admin() or is_manager())
  with check (is_super_admin() or is_manager());

-- notifications — chacun ses notifications
create policy notifications_select on notifications for select
  using (user_id = auth.uid() or is_super_admin());
create policy notifications_update on notifications for update
  using (user_id = auth.uid());
create policy notifications_insert on notifications for insert
  with check (is_super_admin() or is_manager());

-- audit_logs — super admins uniquement
create policy audit_logs_select on audit_logs for select using (is_super_admin());
-- pas d'insert/update direct : alimenté par le trigger en security definer

-- ============================================================================
-- Fin du schéma — 17 tables, RLS active, audit attaché aux tables sensibles
-- ============================================================================
