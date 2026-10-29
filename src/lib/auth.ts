import { redirect } from '@tanstack/react-router'
import { api } from './api'
import { getStoredSession } from './session'
import type { UserProfile } from '@/mocks/contracts'

export async function requireAuthentication(locationHref: string) {
  if (!getStoredSession()) {
    throw redirect({
      to: '/login',
      search: { redirect: locationHref },
    })
  }

  try {
    await api.get<{ user: UserProfile }>('/auth/session')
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
      throw redirect({
        to: '/login',
        search: { redirect: locationHref },
      })
    }
    throw error
  }
}
