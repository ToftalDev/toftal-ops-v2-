-- ============================================================================
-- 0005_default_contributor_role
--
-- Étend handle_new_auth_user pour insérer automatiquement le rôle
-- 'contributor' par défaut dans user_roles à la création d'un compte auth.
--
-- Avant : profil auto, rôle manuel via Table Editor (Dashboard).
-- Après : profil + rôle contributor auto. Le Super Admin peut promouvoir
--         (pilote / manager / super_admin) ultérieurement via Table Editor.
--
-- Les utilisateurs existants (Ngoné super_admin) ne sont PAS affectés —
-- le trigger ne fire que sur les INSERT futurs dans auth.users.
-- ============================================================================

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- 1. Profil applicatif
  insert into public.users (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do nothing;

  -- 2. Rôle par défaut : contributor (idempotent)
  insert into public.user_roles (user_id, role)
  values (new.id, 'contributor')
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;
