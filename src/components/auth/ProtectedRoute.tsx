import { Navigate, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../../hooks/useAuth'

type Props = {
  children: ReactNode
}

export function ProtectedRoute({ children }: Props) {
  const { user, role, loading, signOut } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <div className="text-[13px] text-text-secondary">Chargement…</div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (!role) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bg px-6">
        <div className="text-[28px] font-extrabold text-text">
          Accès non autorisé
        </div>
        <p className="max-w-md text-center text-[13px] text-text-secondary">
          Ton compte existe mais aucun rôle ne t'a été assigné. Demande à
          l'Ops Manager d'ajouter ton accès dans <code className="rounded bg-surface-2 px-1.5 py-0.5 text-[12px]">user_roles</code>.
        </p>
        <button
          type="button"
          onClick={() => {
            void signOut()
          }}
          className="rounded-[10px] border border-border bg-surface px-4 py-2 text-[13px] font-semibold text-text hover:bg-surface-2"
        >
          Se déconnecter
        </button>
      </div>
    )
  }

  return <>{children}</>
}
