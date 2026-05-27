import { createContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export type UserRole = 'super_admin' | 'pilote' | 'manager' | 'contributor'

export type UserProfile = {
  id: string
  email: string
  full_name: string
  avatar_url: string | null
}

export type AuthContextValue = {
  user: User | null
  profile: UserProfile | null
  role: UserRole | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
}

// Hiérarchie des rôles — si un user a plusieurs rôles, on prend le plus élevé.
// En pratique V1 : un seul rôle par user (matrice PRD §5).
const ROLE_RANK: Record<UserRole, number> = {
  super_admin: 4,
  pilote: 3,
  manager: 2,
  contributor: 1,
}

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [role, setRole] = useState<UserRole | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true

    const loadProfileAndRole = async (userId: string) => {
      const [profileRes, rolesRes] = await Promise.all([
        supabase
          .from('users')
          .select('id, email, full_name, avatar_url')
          .eq('id', userId)
          .maybeSingle(),
        supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', userId),
      ])

      if (!mounted) return

      setProfile((profileRes.data as UserProfile | null) ?? null)

      const rows = (rolesRes.data ?? []) as { role: UserRole }[]
      const highest =
        rows.length === 0
          ? null
          : rows.reduce<UserRole>(
              (acc, row) => (ROLE_RANK[row.role] > ROLE_RANK[acc] ? row.role : acc),
              rows[0].role,
            )
      setRole(highest)
    }

    // onAuthStateChange émet INITIAL_SESSION immédiatement à la souscription,
    // ce qui couvre à la fois le démarrage et les changements ultérieurs.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mounted) return

      setUser(session?.user ?? null)

      if (session?.user) {
        await loadProfileAndRole(session.user.id)
      } else {
        setProfile(null)
        setRole(null)
      }

      if (mounted) setLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  const signIn = async (
    email: string,
    password: string,
  ): Promise<{ error: string | null }> => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error?.message ?? null }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider value={{ user, profile, role, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}
