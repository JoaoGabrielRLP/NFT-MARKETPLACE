import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { AuthDialog } from '@/components/auth-dialog'

const authSearchSchema = z.object({
  redirect: z.string().optional(),
})

export const Route = createFileRoute('/signup')({
  validateSearch: authSearchSchema,
  component: SignupPage,
})

function SignupPage() {
  const { redirect } = Route.useSearch()
  return <AuthDialog mode="signup" redirectPath={redirect} />
}
