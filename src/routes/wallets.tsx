import { createFileRoute } from '@tanstack/react-router'
import { requireAuthentication } from '@/lib/auth'
import { WalletsPage } from '@/features/account/wallets-page'

export const Route = createFileRoute('/wallets')({
  beforeLoad: ({ location }) => requireAuthentication(location.href),
  component: WalletsPage,
})
