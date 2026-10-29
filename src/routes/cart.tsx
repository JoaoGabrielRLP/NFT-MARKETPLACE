import { createFileRoute } from '@tanstack/react-router'
import { CartPage } from '@/features/cart/cart-page'

export const Route = createFileRoute('/cart')({
  component: CartRoute,
})

function CartRoute() {
  return <CartPage />
}
