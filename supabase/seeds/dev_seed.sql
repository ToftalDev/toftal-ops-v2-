-- ============================================================================
-- DEV SEED — Groupe Diaw · Odoo Finance
--
-- À exécuter dans le SQL Editor Supabase pour amorcer Phase 2 V0.
-- Idempotent : ON CONFLICT DO NOTHING sur tous les inserts (re-run safe).
--
-- Cible : user 876daabb-bc86-4ff8-9e44-ae38fcc0b910 (Ngoné, super_admin)
-- Référence date : 2026-05-29 (aujourd'hui)
-- ============================================================================

-- Variables logiques (PostgreSQL DO block)
do $$
declare
  v_user_id constant uuid := '876daabb-bc86-4ff8-9e44-ae38fcc0b910';

  v_project_id      constant uuid := '11111111-1111-1111-1111-000000000001';

  v_phase_diag      constant uuid := '11111111-1111-1111-1111-000000000101';
  v_phase_param     constant uuid := '11111111-1111-1111-1111-000000000102';
  v_phase_form      constant uuid := '11111111-1111-1111-1111-000000000103';
  v_phase_recette   constant uuid := '11111111-1111-1111-1111-000000000104';
  v_phase_golive    constant uuid := '11111111-1111-1111-1111-000000000105';

  v_task_1 constant uuid := '11111111-1111-1111-1111-000000000201';
  v_task_2 constant uuid := '11111111-1111-1111-1111-000000000202';
  v_task_3 constant uuid := '11111111-1111-1111-1111-000000000203';
  v_task_4 constant uuid := '11111111-1111-1111-1111-000000000204';
  v_task_5 constant uuid := '11111111-1111-1111-1111-000000000205';
  v_task_6 constant uuid := '11111111-1111-1111-1111-000000000206';

  v_today    constant date := date '2026-05-29';
  v_yesterday constant date := date '2026-05-28';
  v_in3days  constant date := date '2026-06-01';
begin

  -- ----------------------------------------------------------------------
  -- 1. Projet
  -- ----------------------------------------------------------------------
  insert into public.projects (
    id, name, type, mode, priority, client, status,
    start_date, end_date, budget, created_by
  )
  values (
    v_project_id,
    'Groupe Diaw',
    'erp_implementation',
    'classic',
    'strategic',
    'Odoo Finance',
    'active',
    date '2026-04-15',
    date '2026-08-31',
    18000000,
    v_user_id
  )
  on conflict (id) do nothing;

  -- ----------------------------------------------------------------------
  -- 2. Membre du projet (Ngoné en lead)
  -- ----------------------------------------------------------------------
  insert into public.project_members (project_id, user_id, role)
  values (v_project_id, v_user_id, 'lead')
  on conflict (project_id, user_id) do nothing;

  -- ----------------------------------------------------------------------
  -- 3. Phases (5) — Paramétrage active, Diagnostic terminée
  -- ----------------------------------------------------------------------
  insert into public.phases (id, project_id, name, "order", planned_start, planned_end, original_planned_end, actual_end, status)
  values
    (v_phase_diag,    v_project_id, 'diagnostic',  1, date '2026-04-15', date '2026-05-09', date '2026-05-09', date '2026-05-08', 'completed'),
    (v_phase_param,   v_project_id, 'parametrage', 2, date '2026-05-10', date '2026-06-13', date '2026-06-13', null,            'in_progress'),
    (v_phase_form,    v_project_id, 'formation',   3, date '2026-06-14', date '2026-07-04', date '2026-07-04', null,            'pending'),
    (v_phase_recette, v_project_id, 'recette',     4, date '2026-07-05', date '2026-07-26', date '2026-07-26', null,            'pending'),
    (v_phase_golive,  v_project_id, 'go_live',     5, date '2026-07-27', date '2026-08-09', date '2026-08-09', null,            'pending')
  on conflict (id) do nothing;

  -- ----------------------------------------------------------------------
  -- 4. Tâches (6) — toutes assignées à Ngoné sur la phase Paramétrage
  --    Répartition : 3 dues aujourd'hui · 2 dues hier · 1 dans 3 jours
  -- ----------------------------------------------------------------------
  insert into public.tasks (id, title, owner_id, assigned_to, project_id, phase_id, priority, status, due_date)
  values
    (v_task_1, 'Configurer le plan comptable',          v_user_id, v_user_id, v_project_id, v_phase_param, 'high',   'in_progress', v_today),
    (v_task_2, 'Paramétrer les journaux comptables',    v_user_id, v_user_id, v_project_id, v_phase_param, 'high',   'todo',        v_today),
    (v_task_3, 'Importer la balance d''ouverture',      v_user_id, v_user_id, v_project_id, v_phase_param, 'medium', 'todo',        v_today),
    (v_task_4, 'Valider la matrice TVA',                v_user_id, v_user_id, v_project_id, v_phase_param, 'high',   'todo',        v_yesterday),
    (v_task_5, 'Configurer les comptes bancaires',      v_user_id, v_user_id, v_project_id, v_phase_param, 'medium', 'blocked',     v_yesterday),
    (v_task_6, 'Préparer le module formation comptable', v_user_id, v_user_id, v_project_id, v_phase_form,  'low',    'todo',        v_in3days)
  on conflict (id) do nothing;

end $$;

-- ============================================================================
-- Vérification — exécute ces SELECT après le DO block pour confirmer
-- ============================================================================

select 'projects'        as table_name, count(*) from public.projects        where id = '11111111-1111-1111-1111-000000000001'
union all
select 'project_members' as table_name, count(*) from public.project_members where project_id = '11111111-1111-1111-1111-000000000001'
union all
select 'phases'          as table_name, count(*) from public.phases          where project_id = '11111111-1111-1111-1111-000000000001'
union all
select 'tasks'           as table_name, count(*) from public.tasks           where project_id = '11111111-1111-1111-1111-000000000001';

-- Attendu :
--   projects        | 1
--   project_members | 1
--   phases          | 5
--   tasks           | 6
