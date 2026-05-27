import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

function Login() {
  const { user, loading, signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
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
    setSubmitting(true)
    const { error: signInError } = await signIn(email, password)
    if (signInError) {
      setError(signInError)
      setSubmitting(false)
    }
    // En cas de succès, AuthContext.onAuthStateChange met à jour `user`
    // et le `<Navigate>` ci-dessus prend le relais au prochain render.
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4">
      <div className="w-full max-w-[380px] rounded-[14px] border border-border bg-surface p-8 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
        <div className="mb-8 text-center text-[28px] font-extrabold tracking-tight text-text">
          toftal<span className="text-accent">.</span>
        </div>

        <h1 className="mb-1 text-center text-[15px] font-semibold text-text">
          Connexion
        </h1>
        <p className="mb-6 text-center text-[13px] text-text-secondary">
          Toftal OPS — accès réservé à l'équipe
        </p>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.07em] text-text-muted"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="prenom.nom@toftal.studio"
              className="w-full rounded-[10px] border border-border bg-surface-2 px-3.5 py-2.5 text-[13px] text-text placeholder:text-text-muted focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.07em] text-text-muted"
            >
              Mot de passe
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-[10px] border border-border bg-surface-2 px-3.5 py-2.5 text-[13px] text-text focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[10px] bg-[#FBEAF0] px-3 py-2 text-[12px] font-medium text-accent"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center rounded-[10px] bg-accent py-2.5 text-[13px] font-semibold text-white shadow-[0_4px_14px_rgba(232,25,90,0.3)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>

        <p className="mt-6 text-center text-[11px] text-text-muted">
          Compte créé par l'Ops Manager — pas d'inscription publique.
        </p>
      </div>
    </div>
  )
}

export default Login
