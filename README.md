# Toftal OPS / Master OPS

PWA de pilotage performance pour Toftal Technologies — interface équipe (Toftal OPS) + interface direction (Master OPS).

> **Confidentiel — Toftal Technologies**
> Stack : React 19 + Vite 8 + TypeScript strict + Tailwind v4 + Supabase + Claude

---

## Stack technique

| Couche | Outil |
|---|---|
| Build / dev | Vite 8 |
| UI | React 19 + TypeScript strict |
| Styling | Tailwind CSS v4 (plugin Vite) |
| Routing | react-router-dom v6 |
| Backend | Supabase (PostgreSQL + Auth + RLS + Edge Functions) |
| IA | Claude Haiku (saisies, suggestions) + Claude Sonnet (briefing, chat) |
| Déploiement | Vercel (frontend) + Supabase Cloud (backend) |

Référence complète : `docs/PRD.md`, `Toftal_OPS_UXUI_v1.1` (UX), `Toftal_OPS_MasterOPS_TRD_v0.1` (TRD).

---

## Prérequis

- Node.js ≥ 20
- npm ≥ 10
- (optionnel local) [Supabase CLI](https://supabase.com/docs/guides/cli) pour appliquer les migrations en local : `brew install supabase/tap/supabase`

---

## Installation

```bash
npm install
cp .env.example .env.local
# Renseigner VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY
```

### Variables d'environnement

| Clé | Usage | Obligatoire |
|---|---|---|
| `VITE_SUPABASE_URL` | URL projet Supabase | ✅ |
| `VITE_SUPABASE_ANON_KEY` | Clé publique anon Supabase | ✅ |
| `ANTHROPIC_API_KEY` | Claude API — **uniquement côté Edge Functions, jamais frontend** | V1+ |
| `VITE_SENTRY_DSN` | Sentry DSN frontend | Optionnel |

---

## Scripts

```bash
npm run dev       # Serveur Vite (http://localhost:5173)
npm run build     # Build production (tsc -b && vite build)
npm run preview   # Preview du build
npm run lint      # ESLint
```

### Quality gate (obligatoire avant chaque étape — règle TRD)

```bash
npx tsc --noEmit && npx eslint . --max-warnings 0 && npm run build
```

Zéro erreur TypeScript, zéro warning ESLint. Pas de merge sinon.

---

## Base de données Supabase

### Schéma
17 tables — voir TRD section 3. Source unique : `supabase/schema.sql` (lecture humaine). Migration versionnée : `supabase/migrations/0001_initial.sql`.

### Rôles (PRD §5)

| Rôle | Profil | Accès |
|---|---|---|
| `super_admin` | Ops Manager | Config complète + tous accès |
| `pilote` | Cofondateurs (CEO/COO) | Master OPS complet en **lecture seule** |
| `manager` | Chefs de projet ERP | Gestion projets + tâches |
| `contributor` | Consultants | Leurs projets, daily logs, tâches |

### Appliquer la migration en local

```bash
supabase init                          # première fois
supabase start                         # démarre Postgres local
supabase db reset                      # applique toutes les migrations supabase/migrations/
```

### Appliquer en cloud

```bash
supabase link --project-ref <ref>      # lier le projet distant
supabase db push                       # push des migrations vers le cloud
```

### Nouvelle migration

```bash
supabase migration new <nom>           # crée supabase/migrations/<timestamp>_<nom>.sql
```

---

## Arborescence

```
src/
  components/layout/   Sidebar, TopBar, AppLayout
  pages/               Accueil, Projets, Daily logs, Rapports
  router/              Configuration react-router
  lib/                 Client Supabase
  theme.ts             Design tokens (UXUI v1.1)
  index.css            Tailwind + Inter + variables @theme
supabase/
  schema.sql           Schéma humain (référence)
  migrations/          Migrations versionnées
docs/
  PRD.md               Product Requirements Document
```

---

## Design system

Source de vérité : `Toftal_OPS_UXUI_v1.1`. Tokens exposés dans `src/theme.ts`.

**Règle stricte** — `#E8195A` (rose Toftal) uniquement sur :
- Logo (point)
- Nav active
- CTA Daily log
- Texte badges En retard / Bloquée
- Dates en retard / liens Voir / tab active souligné

Tout le reste : palette noir / gris / blanc + sémantiques success/warning/info/danger.

---

## Déploiement

- **Frontend** : push sur `main` → déploiement Vercel automatique
- **Backend** : `supabase db push` pour les migrations, Edge Functions via `supabase functions deploy`

---

Document confidentiel — Toftal Technologies — Mai 2026
