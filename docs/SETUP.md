# Setup Supabase — Toftal OPS

Guide pas-à-pas pour brancher l'app sur un projet Supabase et lancer le dev en local.
Temps estimé : 15 min.

---

## Prérequis

- Node.js ≥ 20, npm ≥ 10
- Un compte Supabase ([supabase.com](https://supabase.com), free tier suffit)
- **Recommandé** : Supabase CLI pour les migrations versionnées
  ```bash
  brew install supabase/tap/supabase
  supabase --version   # ≥ 1.150
  ```

---

## 1. Créer le projet Supabase

1. Connecte-toi sur [supabase.com](https://supabase.com) → **New project**
2. Renseigne :
   - **Name** : `toftal-ops` (ou autre)
   - **Database password** : génère un mot de passe fort, **stocke-le immédiatement** dans un gestionnaire (1Password, Bitwarden) — il sert pour le CLI et la prod
   - **Region** : `Europe (Paris) — eu-west-3` (le plus proche de Dakar avec latence ≤ 80 ms)
   - **Pricing plan** : Free
3. Attends 1 à 2 min que le projet soit provisionné

---

## 2. Récupérer les clés

Dans le dashboard → **Project Settings** → **API** :

| Valeur | Destination |
|---|---|
| **Project URL** (`https://<ref>.supabase.co`) | `.env.local` → `VITE_SUPABASE_URL` |
| **anon public** | `.env.local` → `VITE_SUPABASE_ANON_KEY` |
| **service_role** | **NE JAMAIS** mettre dans le frontend. Réservé aux Edge Functions, à stocker côté Supabase secrets uniquement |

Récupère aussi la **Project ref** (la chaîne dans l'URL, ex : `abcdefghijklmnop`).

---

## 3. Exécuter la migration

> Le schéma crée 17 tables avec RLS activée. Choisis une des deux options.

### Option A — Supabase CLI (recommandé)

```bash
supabase login                          # ouvre le navigateur pour OAuth
supabase link --project-ref <REF>       # lie le dossier au projet distant
supabase db push                        # pousse supabase/migrations/0001_initial.sql
```

### Option B — Dashboard SQL Editor (fallback rapide)

1. Ouvre **SQL Editor** → **New query**
2. Copie tout le contenu de `supabase/migrations/0001_initial.sql`
3. Colle puis clique **Run**
4. Vérifie qu'il n'y a aucune erreur

### Vérification

Dans **Table Editor**, tu dois voir **17 tables** :
```
users · user_roles · projects · project_members · phases · sprints ·
tasks · daily_logs · alerts · briefings · okrs · key_results ·
key_result_projects · kpis · kpi_values · notifications · audit_logs
```

Et dans **Database** → **Functions**, ces helpers RLS + le pont auth :
```
is_super_admin · is_pilote · is_master_reader · is_manager ·
is_project_member · set_updated_at · audit_trigger ·
handle_new_auth_user
```

Dans **Database** → **Triggers**, tu dois voir `on_auth_user_created` sur la table `auth.users` (migration `0002_auth_bridge.sql`).

---

## 4. Bootstrapper le premier Super Admin

> ⚠️ **Étape critique.** Avec la RLS activée, aucun utilisateur ne peut rien lire/écrire tant qu'il n'a pas de rôle dans `user_roles`.
> Depuis la migration `0002_auth_bridge.sql`, le **profil** (`public.users`) est créé automatiquement par trigger.
> **Seul le rôle reste manuel.**

### a. Créer le compte Auth

Dashboard → **Authentication** → **Users** → **Add user** → **Create new user**

- **Email** : ton email pro Toftal (ex : `contact@toftal.studio`)
- **Password** : mot de passe fort
- ✅ **Auto Confirm User** (sinon il faudra cliquer un lien de validation)

→ Le trigger `on_auth_user_created` insère immédiatement la ligne dans `public.users` avec `full_name = préfixe email` (par défaut).
Tu peux le vérifier dans **Table Editor → users**.

> 💡 Pour pré-renseigner `full_name`, créer l'utilisateur via SQL avec `raw_user_meta_data` :
> ```sql
> -- Optionnel : alternative à l'UI pour fixer le nom
> -- Note : nécessite la clé service_role, à exécuter via SQL Editor (admin)
> -- select auth.create_user(...) — non disponible en SQL public,
> -- préfère l'UI puis update : update public.users set full_name = '...' where id = '<UID>';
> ```

Une fois créé, **copie l'UID** de l'utilisateur (colonne `id`, format UUID).

### b. Assigner le rôle manuellement

Deux options équivalentes.

**Option UI (la plus simple)** — Dashboard → **Table Editor** → **`user_roles`** → **Insert row** :

| Champ | Valeur |
|---|---|
| `user_id` | l'UID copié à l'étape **a** |
| `role` | `super_admin` |
| `granted_at` | (laisser le défaut `now()`) |
| `granted_by` | (vide pour le tout premier — sinon l'UID de l'admin qui accorde) |

→ **Save**. C'est tout.

**Option SQL** — dans **SQL Editor** :

```sql
insert into public.user_roles (user_id, role)
values ('<UID>', 'super_admin');
```

Tu peux maintenant te connecter avec cet email/mot de passe une fois l'auth flow câblé (prochaine étape Phase 1).

### c. Comptes additionnels (Pilote, Manager, Contributor)

Pour chaque utilisateur réel :

1. Crée le compte dans **Authentication → Users → Add user** (le profil est auto-créé par le trigger)
2. Va dans **Table Editor → `user_roles` → Insert row** et insère le rôle :
   - `pilote` — Cofondateurs (CEO, COO)
   - `manager` — Chefs de projet ERP
   - `contributor` — Consultants
3. Optionnel : édite la ligne dans **Table Editor → `users`** pour corriger `full_name`

---

## 5. Configurer `.env.local`

À la racine du projet :

```bash
cp .env.example .env.local
```

Édite `.env.local` :

```bash
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIs...
```

> Le préfixe `VITE_` est **obligatoire** pour que Vite expose la variable au frontend.
> `.env.local` est gitignoré — ne le commit jamais.

---

## 6. Lancer en local

```bash
npm install      # si pas déjà fait
npm run dev
```

Ouvre [http://localhost:5173](http://localhost:5173). Tu dois voir :
- La sidebar `toftal.` à gauche (220px, point rose)
- La top bar avec search + cloche + avatar
- Le titre **Accueil** au centre

Si tu vois `Missing Supabase env vars` dans la console : tes variables ne sont pas chargées — relance `npm run dev` après avoir édité `.env.local`.

---

## 7. Quality gate (avant chaque commit)

```bash
npx tsc --noEmit && npx eslint . --max-warnings 0 && npm run build
```

Zéro erreur TS, zéro warning ESLint — règle non négociable (TRD §1).

---

## Troubleshooting

| Symptôme | Cause probable | Fix |
|---|---|---|
| `type "user_role" already exists` lors du push | Migration déjà appliquée partiellement | Dashboard → **Database** → **Schema** → drop manuellement, puis re-push |
| `Missing Supabase env vars` au démarrage | `.env.local` absent ou clés vides | Vérifier le fichier, relancer `npm run dev` |
| Auth user créé mais l'app retourne `[]` partout | Pas de ligne dans `public.users` ou `user_roles` | Refaire l'étape 4.b |
| `permission denied for table users` | Tu requêtes avec la clé service_role en frontend | Utiliser **anon key** uniquement côté client |
| Migration échoue sur `auth.uid()` | RLS helpers tournent hors contexte | Normal hors session — testable seulement après login |

---

## Prochaines étapes

Phase 1 — suite :
- Câbler l'auth flow (login Supabase + récupération du rôle)
- Bloquer les routes selon le rôle
- Bouton logout
