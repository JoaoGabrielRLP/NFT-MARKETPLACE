import { createFileRoute } from '@tanstack/react-router'
import { requireAuthentication } from '@/lib/auth'
import { ProfilePage } from '@/features/account/profile-page'

export const Route = createFileRoute('/profile')({
  beforeLoad: ({ location }) => requireAuthentication(location.href),
  component: ProfilePage,
})
