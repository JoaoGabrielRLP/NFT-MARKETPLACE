import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import {
  clearStoredSession,
  getStoredSession,
  isAuthSessionStorageKey,
  storeSession,
  type AuthSession,
} from '@/lib/session'
import type { UserProfile } from '@/mocks/contracts'

type AuthContextValue = {
  user: UserProfile | null
  isLoading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string, displayName: string) => Promise<void>
  signOut: () => Promise<void>
  updateUser: (user: UserProfile) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

type AuthProviderProps = {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<UserProfile | null>(() => getStoredSession()?.user ?? null)
  const [isLoading, setIsLoading] = useState(() => Boolean(getStoredSession()))

  const refreshSession = useCallback(async () => {
    const storedSession = getStoredSession()
    if (!storedSession) return

    try {
      const { data } = await api.get<{ user: UserProfile }>('/auth/session')
      setUser(data.user)
      if (data.user.id !== storedSession.user.id) {
        storeSession({ ...storedSession, user: data.user })
      }
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'response' in error &&
        typeof error.response === 'object' &&
        error.response !== null &&
        'status' in error.response &&
        error.response.status === 401
      ) {
        clearStoredSession()
        queryClient.clear()
        setUser(null)
        return
      }
      console.error('Unable to verify the current user session.', error)
    } finally {
      setIsLoading(false)
    }
  }, [queryClient])

  useEffect(() => {
    void refreshSession()

    const onAuthChanged = () => {
      queryClient.clear()
      void refreshSession()
    }
    const onSessionExpired = () => {
      queryClient.clear()
      setUser(null)
      setIsLoading(false)
    }
    const onStorage = (event: StorageEvent) => {
      if (isAuthSessionStorageKey(event.key)) onAuthChanged()
    }

    window.addEventListener('auth:changed', onAuthChanged)
    window.addEventListener('auth:expired', onSessionExpired)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('auth:changed', onAuthChanged)
      window.removeEventListener('auth:expired', onSessionExpired)
      window.removeEventListener('storage', onStorage)
    }
  }, [queryClient, refreshSession])

  const acceptSession = useCallback(
    (session: AuthSession) => {
      queryClient.clear()
      storeSession(session)
      setUser(session.user)
      setIsLoading(false)
    },
    [queryClient],
  )

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { data } = await api.post<AuthSession>('/auth/login', { email, password })
      acceptSession(data)
    },
    [acceptSession],
  )

  const signUp = useCallback(
    async (email: string, password: string, displayName: string) => {
      const { data } = await api.post<AuthSession>('/auth/register', {
        email,
        password,
        displayName,
      })
      acceptSession(data)
    },
    [acceptSession],
  )

  const signOut = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      queryClient.clear()
      clearStoredSession()
      setUser(null)
    }
  }, [queryClient])

  const updateUser = useCallback(
    (nextUser: UserProfile) => {
      const session = getStoredSession()
      if (session) storeSession({ ...session, user: nextUser })
      setUser(nextUser)
    },
    [],
  )

  const value = useMemo(
    () => ({ user, isLoading, signIn, signUp, signOut, updateUser }),
    [user, isLoading, signIn, signUp, signOut, updateUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider.')
  return context
}
