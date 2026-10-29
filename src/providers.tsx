import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { AuthProvider } from '@/contexts/auth-context'
import { NftRealtimeSync } from '@/components/nft-realtime-sync'
import { queryClient } from '@/lib/queryClient'
import { router } from '@/router'

export function Providers() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <NftRealtimeSync />
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  )
}
