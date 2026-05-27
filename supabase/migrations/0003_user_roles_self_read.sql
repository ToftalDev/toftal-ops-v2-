-- ============================================================================
-- 0003_user_roles_self_read — Autoriser la lecture de ses propres rôles
--
-- Contexte : la migration 0001 limitait toutes les opérations sur user_roles
-- aux super_admin uniquement. Conséquence : un Pilote / Manager / Contributor
-- ne pouvait pas lire son propre rôle après login → useAuth recevait role=null
-- et ProtectedRoute renvoyait vers "Accès non autorisé".
--
-- Fix : split de la policy unique en :
--   - SELECT : chacun lit ses propres rôles (+ super_admin lit tout)
--   - INSERT/UPDATE/DELETE : super_admin uniquement (inchangé)
-- ============================================================================

drop policy if exists user_roles_all on user_roles;

create policy user_roles_self_select on user_roles for select
  using (user_id = auth.uid() or is_super_admin());

create policy user_roles_admin_insert on user_roles for insert
  with check (is_super_admin());

create policy user_roles_admin_update on user_roles for update
  using (is_super_admin())
  with check (is_super_admin());

create policy user_roles_admin_delete on user_roles for delete
  using (is_super_admin());
