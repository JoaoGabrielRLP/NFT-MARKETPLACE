import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { requireAuthentication } from '@/lib/auth'
import { CheckoutPage } from '@/features/checkout/checkout-page'

export const Route = createFileRoute('/checkout')({
  beforeLoad: ({ location }) => requireAuthentication(location.href),
  validateSearch: z.object({
    coupon: z.string().optional(),
  }),
  component: CheckoutPage,
})
