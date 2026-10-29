import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { AuthDialog } from '@/components/auth-dialog'

const authSearchSchema = z.object({
  redirect: z.string().optional(),
})

export const Route = createFileRoute('/login')({
  validateSearch: authSearchSchema,
  component: LoginPage,
})

function LoginPage() {
  const { redirect } = Route.useSearch()
  return <AuthDialog mode="login" redirectPath={redirect} />
}
