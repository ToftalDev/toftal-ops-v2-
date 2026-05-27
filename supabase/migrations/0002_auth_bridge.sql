-- ============================================================================
-- 0002_auth_bridge — Pont auth.users ↔ public.users
--
-- Au INSERT sur auth.users (création d'un compte Supabase Auth),
-- crée automatiquement le profil correspondant dans public.users.
--
-- Le rôle dans user_roles reste MANUEL — un Super Admin doit l'assigner
-- explicitement (cf docs/SETUP.md §4).
-- ============================================================================

-- Fonction trigger : insère le profil applicatif à partir de l'auth user
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, full_name)
  values (
    new.id,
    new.email,
    -- full_name depuis raw_user_meta_data si fourni, sinon préfixe email
    coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- Trigger sur auth.users
-- AFTER INSERT : si la création du profil échoue, on n'annule pas l'auth user
-- (la robustesse prime ; un super_admin peut compléter le profil à la main)
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ============================================================================
-- Notes
-- - Le rôle (super_admin / pilote / manager / contributor) doit être inséré
--   manuellement dans user_roles après création.
-- - full_name peut être renseigné à la création via raw_user_meta_data
--   (ex : { "full_name": "Pape Serigne Gueye" }), sinon fallback préfixe email.
-- - Un Super Admin peut mettre à jour full_name dans public.users après coup.
-- ============================================================================
