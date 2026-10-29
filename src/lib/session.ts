import type { UserProfile } from '@/mocks/contracts'

const SESSION_STORAGE_KEY = 'nft-marketplace:auth-session:v1'

export type AuthSession = {
  token: string
  user: UserProfile
}

export function getStoredSession(): AuthSession | null {
  if (typeof localStorage === 'undefined') return null

  const rawSession = localStorage.getItem(SESSION_STORAGE_KEY)
  if (!rawSession) return null

  try {
    const parsed: unknown = JSON.parse(rawSession)
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'token' in parsed &&
      typeof parsed.token === 'string' &&
      parsed.token.length > 0 &&
      'user' in parsed &&
      typeof parsed.user === 'object' &&
      parsed.user !== null &&
      'id' in parsed.user &&
      typeof parsed.user.id === 'string' &&
      'email' in parsed.user &&
      typeof parsed.user.email === 'string' &&
      'displayName' in parsed.user &&
      typeof parsed.user.displayName === 'string'
    ) {
      return parsed as AuthSession
    }

    console.error('Stored authentication session has an invalid shape.')
    clearStoredSession()
    return null
  } catch (error) {
    console.error('Unable to parse the stored authentication session.', error)
    clearStoredSession()
    return null
  }
}

export function storeSession(session: AuthSession) {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  window.dispatchEvent(new CustomEvent('auth:changed'))
}

export function clearStoredSession() {
  localStorage.removeItem(SESSION_STORAGE_KEY)
  window.dispatchEvent(new CustomEvent('auth:changed'))
}

export function isAuthSessionStorageKey(key: string | null) {
  return key === SESSION_STORAGE_KEY
}
