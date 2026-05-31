import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'

type Mode = 'login' | 'signup'

function Login() {
  const { user, loading, signIn } = useAuth()
  const [mode, setMode] = useState<Mode>('login')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <div className="text-[13px] text-text-secondary">Chargement…</div>
      </div>
    )
  }

  if (user) {
    return <Navigate to="/" replace />
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    setSubmitting(true)

    if (mode === 'login') {
      const { error: signInError } = await signIn(email, password)
      if (signInError) {
        setError(signInError)
        setSubmitting(false)
      }
      // Success : AuthContext.onAuthStateChange met `user` à jour,
      // <Navigate> ci-dessus prend le relais.
      return
    }

    // Mode inscription
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim()
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    })

    if (signUpError) {
      setError(signUpError.message)
      setSubmitting(false)
      return
    }

    // Profil + rôle 'contributor' sont créés automatiquement par le trigger
    // handle_new_auth_user (migrations 0002 + 0005).

    if (!data.session) {
      // Email confirmation activée côté projet Supabase → user pas encore connecté
      setInfo(
        'Compte créé. Vérifie ta boîte mail pour confirmer ton adresse, puis reviens te connecter.',
      )
      setSubmitting(false)
      setMode('login')
      return
    }

    // Session présente : AuthContext détecte, <Navigate> ci-dessus redirige sur /
  }

  const switchMode = (next: Mode) => {
    setMode(next)
    setError(null)
    setInfo(null)
  }

  const isSignup = mode === 'signup'

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4">
      <div className="w-full max-w-[380px] rounded-[14px] border border-border bg-surface p-8 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
        <div className="mb-8 text-center text-[28px] font-extrabold tracking-tight text-text">
          toftal<span className="text-accent">.</span>
        </div>

        <h1 className="mb-1 text-center text-[15px] font-semibold text-text">
          {isSignup ? 'Créer un compte' : 'Connexion'}
        </h1>
        <p className="mb-6 text-center text-[13px] text-text-secondary">
          {isSignup
            ? 'Rejoins ton équipe sur Toftal OPS'
            : 'Toftal OPS — accès réservé à l\'équipe'}
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          {isSignup && (
            <>
              <Field
                id="firstName"
                label="Prénom"
                type="text"
                value={firstName}
                onChange={setFirstName}
                autoComplete="given-name"
                required
              />
              <Field
                id="lastName"
                label="Nom"
                type="text"
                value={lastName}
                onChange={setLastName}
                autoComplete="family-name"
                required
              />
            </>
          )}

          <Field
            id="email"
            label="Email"
            type="email"
            value={email}
            onChange={setEmail}
            autoComplete="email"
            placeholder="prenom.nom@toftal.studio"
            required
          />

          <Field
            id="password"
            label="Mot de passe"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            minLength={isSignup ? 6 : undefined}
            required
          />

          {error && (
            <div
              role="alert"
              className="rounded-[10px] bg-[#FBEAF0] px-3 py-2 text-[12px] font-medium text-accent"
            >
              {error}
            </div>
          )}

          {info && (
            <div
              role="status"
              className="rounded-[10px] bg-[#FAEEDA] px-3 py-2 text-[12px] font-medium text-warning"
            >
              {info}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center rounded-[10px] bg-accent py-2.5 text-[13px] font-semibold text-white shadow-[0_4px_14px_rgba(232,25,90,0.3)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? isSignup
                ? 'Création…'
                : 'Connexion…'
              : isSignup
                ? 'Créer mon compte'
                : 'Se connecter'}
          </button>
        </form>

        <div className="mt-6 text-center">
          {isSignup ? (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="text-[12px] text-text-secondary hover:text-text"
            >
              Déjà un compte ?{' '}
              <span className="font-semibold text-accent">Se connecter</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className="text-[12px] text-text-secondary hover:text-text"
            >
              Pas encore de compte ?{' '}
              <span className="font-semibold text-accent">S'inscrire</span>
            </button>
          )}
        </div>

        {!isSignup && (
          <p className="mt-3 text-center text-[11px] text-text-muted">
            Nouvel inscrit : tu seras rattaché à un projet par l'Ops Manager.
          </p>
        )}
      </div>
    </div>
  )
}

type FieldProps = {
  id: string
  label: string
  type: string
  value: string
  onChange: (v: string) => void
  autoComplete?: string
  placeholder?: string
  required?: boolean
  minLength?: number
}

function Field({
  id,
  label,
  type,
  value,
  onChange,
  autoComplete,
  placeholder,
  required,
  minLength,
}: FieldProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.07em] text-text-muted"
      >
        {label}
      </label>
      <input
        id={id}
        type={type}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-[10px] border border-border bg-surface-2 px-3.5 py-2.5 text-[13px] text-text placeholder:text-text-muted focus:border-accent focus:bg-surface focus:outline-none"
      />
    </div>
  )
}

export default Login
