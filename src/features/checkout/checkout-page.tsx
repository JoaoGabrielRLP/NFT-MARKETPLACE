import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearch } from '@tanstack/react-router'
import axios from 'axios'
import { ArrowLeft, ArrowRight, Check, Clock3, Copy, ExternalLink, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useAuth } from '@/contexts/auth-context'
import { api } from '@/lib/api'
import { getCartQuoteSignature } from '@/lib/cart-quote'
import { getApiErrorMessage } from '@/lib/form-errors'
import type { CartQuote, CartResponse, CreateOrderRequest, Order, Wallet } from '@/mocks/contracts'

type OrderResponse = { order: Order }
type ProfileResponse = { profile: { displayName: string; email: string } }
type WalletsResponse = { items: Wallet[] }

const checkoutSchema = z.object({
  collectorName: z.string().trim().min(2, 'Informe seu nome completo.').max(80),
  collectorEmail: z.string().trim().email('Informe um e-mail valido.'),
  walletId: z.string().min(1, 'Selecione uma carteira.'),
  network: z.string().min(1, 'Selecione uma rede.'),
})

type CheckoutValues = z.infer<typeof checkoutSchema>

type CheckoutAttempt = {
  idempotencyKey: string
  userId: string
  payload: CreateOrderRequest
  orderId?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isCartQuote(value: unknown): value is CartQuote {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    typeof value.totalItems === 'number' &&
    typeof value.subtotalEth === 'string' &&
    typeof value.discountEth === 'string' &&
    typeof value.networkFeeEth === 'string' &&
    typeof value.totalEth === 'string' &&
    Array.isArray(value.issues) &&
    typeof value.canCheckout === 'boolean' &&
    (value.coupon === null || isRecord(value.coupon))
  )
}

function isCheckoutAttempt(value: unknown, userId: string): value is CheckoutAttempt {
  if (!isRecord(value) || value.userId !== userId || typeof value.idempotencyKey !== 'string') {
    return false
  }
  const payload = value.payload
  return (
    isRecord(payload) &&
    Array.isArray(payload.items) &&
    isRecord(payload.collector) &&
    typeof payload.walletId === 'string' &&
    typeof payload.network === 'string' &&
    isCartQuote(payload.expectedQuote)
  )
}

function attemptStorageKey(userId: string) {
  return `nft-marketplace:checkout-attempt:${userId}`
}

function readAttempt(userId: string): CheckoutAttempt | null {
  const raw = localStorage.getItem(attemptStorageKey(userId))
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (isCheckoutAttempt(parsed, userId)) return parsed
    console.error('Stored checkout attempt has an invalid shape.')
  } catch (error) {
    console.error('Unable to parse the stored checkout attempt.', error)
  }
  localStorage.removeItem(attemptStorageKey(userId))
  return null
}

function writeAttempt(attempt: CheckoutAttempt) {
  localStorage.setItem(attemptStorageKey(attempt.userId), JSON.stringify(attempt))
}

function readQuoteFromError(error: unknown): CartQuote | null {
  if (!axios.isAxiosError(error) || !isRecord(error.response?.data)) return null
  const apiError = error.response.data.error
  if (!isRecord(apiError) || !isRecord(apiError.details)) return null
  return isCartQuote(apiError.details.quote) ? apiError.details.quote : null
}

function quoteChangedError(error: unknown) {
  return (
    axios.isAxiosError(error) &&
    error.response?.status === 409 &&
    ['QUOTE_CHANGED', 'CART_NOT_CHECKOUT_READY'].includes(
      String((error.response.data as { error?: { code?: string } })?.error?.code),
    )
  )
}

function InlineError({ id, message }: { id: string; message?: string }) {
  return message ? <span className="field-error" id={id}>{message}</span> : null
}

export function CheckoutPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const { coupon: couponCode } = useSearch({ from: '/checkout' })
  const quoteKey = ['checkout-quote', user?.id ?? '', couponCode ?? '']
  const [attempt, setAttempt] = useState<CheckoutAttempt | null>(null)
  const [attemptReady, setAttemptReady] = useState(false)
  const [attemptError, setAttemptError] = useState('')
  const [checkoutError, setCheckoutError] = useState('')
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null)
  const [requiresReview, setRequiresReview] = useState(false)
  const [isRevalidating, setIsRevalidating] = useState(false)
  const [copied, setCopied] = useState(false)
  const acceptedQuoteSignature = useRef<string | null>(null)
  const submissionLock = useRef(false)

  const form = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: { collectorName: '', collectorEmail: '', walletId: '', network: '' },
  })

  const profileQuery = useQuery({
    queryKey: ['checkout-profile', user?.id],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<ProfileResponse>('/profile')).data.profile,
  })
  const walletsQuery = useQuery({
    queryKey: ['wallets', user?.id],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<WalletsResponse>('/wallets')).data.items,
  })
  const cartQuery = useQuery({
    queryKey: ['cart', user?.id ?? 'guest'],
    queryFn: async () => (await api.get<CartResponse>('/cart')).data,
  })
  const quoteQuery = useQuery({
    queryKey: quoteKey,
    enabled: Boolean(cartQuery.data),
    queryFn: async () =>
      (await api.post<CartQuote>('/cart/quote', { couponCode: couponCode || undefined })).data,
  })

  useEffect(() => {
    if (!user?.id) return
    setAttemptReady(false)
    setAttemptError('')
    try {
      setAttempt(readAttempt(user.id))
    } catch (error) {
      console.error('Unable to restore the checkout attempt.', error)
      setAttemptError('Nao foi possivel ler a transacao salva neste navegador.')
      setAttempt(null)
    } finally {
      setAttemptReady(true)
    }
  }, [user?.id])

  useEffect(() => {
    if (!profileQuery.data || form.formState.isDirty) return
    form.setValue('collectorName', profileQuery.data.displayName)
    form.setValue('collectorEmail', profileQuery.data.email)
  }, [form, form.formState.isDirty, profileQuery.data])

  useEffect(() => {
    if (form.getValues('walletId') || !walletsQuery.data?.length) return
    const primaryWallet = walletsQuery.data.find((wallet) => wallet.isPrimary) ?? walletsQuery.data[0]
    form.setValue('walletId', primaryWallet.id)
    form.setValue('network', primaryWallet.network)
  }, [form, walletsQuery.data])

  useEffect(() => {
    const quote = quoteQuery.data
    if (!quote) return
    const signature = getCartQuoteSignature(quote)
    if (acceptedQuoteSignature.current === null) {
      acceptedQuoteSignature.current = signature
      return
    }
    if (acceptedQuoteSignature.current !== signature) {
      setRequiresReview(true)
      setCheckoutError('O preco ou a disponibilidade mudou. Revise e confirme os valores atualizados.')
    }
  }, [quoteQuery.data])

  useEffect(() => {
    const handleOrderUpdated = (event: Event) => {
      const { orderId, status, version } =
        (event as CustomEvent<{ orderId: string; status: Order['status']; version: number }>).detail
      setCreatedOrder((current) =>
        current?.id === orderId && version > current.version
          ? { ...current, status, version }
          : current,
      )
      void queryClient.invalidateQueries({ queryKey: ['order', orderId] })
      void queryClient.invalidateQueries({ queryKey: ['order-recovery'] })
    }
    window.addEventListener('order:updated', handleOrderUpdated)
    return () => window.removeEventListener('order:updated', handleOrderUpdated)
  }, [queryClient])

  const recoveryQuery = useQuery({
    queryKey: ['order-recovery', user?.id, attempt?.idempotencyKey],
    enabled: Boolean(user && attemptReady && attempt),
    queryFn: async () => {
      try {
        return (await api.get<OrderResponse>(
          `/orders/by-idempotency/${encodeURIComponent(attempt!.idempotencyKey)}`,
        )).data
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) return null
        throw error
      }
    },
    retry: false,
  })

  const recoveredOrder = recoveryQuery.data?.order ?? null
  const initialOrder = createdOrder ?? recoveredOrder

  const orderQuery = useQuery({
    queryKey: ['order', initialOrder?.id],
    enabled: Boolean(initialOrder && initialOrder.status === 'pending'),
    queryFn: async () =>
      (await api.get<OrderResponse>(`/orders/${initialOrder!.id}`)).data,
    refetchInterval: 3000,
    retry: 1,
  })

  const polledOrder = orderQuery.data?.order
  const activeOrder =
    polledOrder && (!initialOrder || polledOrder.version > initialOrder.version)
      ? polledOrder
      : initialOrder

  useEffect(() => {
    if (activeOrder?.status === 'confirmed') {
      void queryClient.invalidateQueries({ queryKey: ['cart', user?.id ?? 'guest'] })
      void queryClient.invalidateQueries({
        queryKey: ['checkout-quote', user?.id ?? '', couponCode ?? ''],
      })
    }
  }, [activeOrder?.id, activeOrder?.status, couponCode, queryClient, user?.id])

  const orderMutation = useMutation({
    mutationFn: async (currentAttempt: CheckoutAttempt) =>
      (await api.post<OrderResponse>('/orders', currentAttempt.payload, {
        headers: { 'Idempotency-Key': currentAttempt.idempotencyKey },
      })).data,
    onSuccess: async ({ order }, currentAttempt) => {
      const savedAttempt = { ...currentAttempt, orderId: order.id }
      setCreatedOrder(order)
      queryClient.setQueryData(['order', order.id], { order })
      try {
        writeAttempt(savedAttempt)
        setAttempt(savedAttempt)
      } catch (error) {
        console.error('Unable to update the saved checkout attempt.', error)
        setAttemptError('O pedido foi criado, mas nao foi possivel atualizar o recibo salvo neste navegador.')
      }
      await queryClient.invalidateQueries({ queryKey: ['cart'] })
      await queryClient.invalidateQueries({ queryKey: quoteKey })
    },
    onError: (error) => {
      setCheckoutError(getApiErrorMessage(error, 'Nao foi possivel iniciar o pagamento.'))
      if (quoteChangedError(error)) {
        const latestQuote = readQuoteFromError(error)
        if (latestQuote) queryClient.setQueryData(quoteKey, latestQuote)
        if (user) localStorage.removeItem(attemptStorageKey(user.id))
        setAttempt(null)
        acceptedQuoteSignature.current = null
        setRequiresReview(true)
      } else {
        void queryClient.invalidateQueries({ queryKey: ['order-recovery'] })
      }
    },
  })

  const networks = useMemo(
    () => [...new Set((walletsQuery.data ?? []).map((wallet) => wallet.network))],
    [walletsQuery.data],
  )

  function selectNetwork(network: string) {
    form.setValue('network', network, { shouldValidate: true, shouldDirty: true })
    const matchingWallet = walletsQuery.data?.find((wallet) => wallet.network === network)
    if (matchingWallet) {
      form.setValue('walletId', matchingWallet.id, { shouldValidate: true, shouldDirty: true })
    }
  }

  function acceptUpdatedQuote() {
    if (!quoteQuery.data) return
    acceptedQuoteSignature.current = getCartQuoteSignature(quoteQuery.data)
    setRequiresReview(false)
    setCheckoutError('')
  }

  async function submitCheckout(values: CheckoutValues) {
    if (submissionLock.current) return
    if (!user || !cartQuery.data || !quoteQuery.data) return
    if (requiresReview) {
      setCheckoutError('Confirme os valores atualizados antes de continuar.')
      return
    }
    const selectedWallet = walletsQuery.data?.find((wallet) => wallet.id === values.walletId)
    if (!selectedWallet || selectedWallet.network !== values.network) {
      setCheckoutError('A carteira selecionada nao corresponde a rede escolhida.')
      return
    }

    submissionLock.current = true
    setIsRevalidating(true)
    setCheckoutError('')
    try {
      const latestQuote = (await api.post<CartQuote>('/cart/quote', {
        couponCode: couponCode || undefined,
      })).data
      queryClient.setQueryData(quoteKey, latestQuote)
      if (!latestQuote.canCheckout) {
        setRequiresReview(true)
        setCheckoutError(latestQuote.issues.join(' '))
        return
      }
      if (
        acceptedQuoteSignature.current !== null &&
        getCartQuoteSignature(latestQuote) !== acceptedQuoteSignature.current
      ) {
        setRequiresReview(true)
        setCheckoutError('O preco ou a disponibilidade mudou. Revise e confirme os valores atualizados.')
        return
      }

      const payload: CreateOrderRequest = {
        items: latestQuote.items.map(({ nftId, quantity }) => ({ nftId, quantity })),
        couponCode: latestQuote.coupon?.code,
        collector: {
          name: values.collectorName.trim(),
          email: values.collectorEmail.trim().toLowerCase(),
        },
        walletId: selectedWallet.id,
        network: values.network,
        expectedQuote: latestQuote,
      }
      const nextAttempt: CheckoutAttempt = {
        idempotencyKey: crypto.randomUUID(),
        userId: user.id,
        payload,
      }
      writeAttempt(nextAttempt)
      setAttempt(nextAttempt)
      setAttemptReady(true)
      await orderMutation.mutateAsync(nextAttempt)
    } catch (error) {
      if (!orderMutation.isError) {
        setCheckoutError(getApiErrorMessage(error, 'Nao foi possivel revalidar o carrinho. Tente novamente.'))
      }
    } finally {
      submissionLock.current = false
      setIsRevalidating(false)
    }
  }

  function retrySavedAttempt() {
    if (attempt && !submissionLock.current) {
      submissionLock.current = true
      setCheckoutError('')
      orderMutation.mutate(attempt, {
        onSettled: () => {
          submissionLock.current = false
        },
      })
    }
  }

  function clearSavedAttempt() {
    if (user) localStorage.removeItem(attemptStorageKey(user.id))
    setAttempt(null)
    setCreatedOrder(null)
    setAttemptError('')
    queryClient.removeQueries({ queryKey: ['order-recovery', user?.id] })
  }

  async function copyWalletAddress() {
    if (!activeOrder) return
    try {
      await navigator.clipboard.writeText(activeOrder.wallet.address)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch (error) {
      console.error('Unable to copy the wallet address.', error)
      setCheckoutError('Nao foi possivel copiar o endereco da carteira.')
    }
  }

  if (
    profileQuery.isPending ||
    walletsQuery.isPending ||
    cartQuery.isPending ||
    !attemptReady ||
    (attempt && recoveryQuery.isPending)
  ) {
    return <CheckoutLoading />
  }

  if (profileQuery.isError || walletsQuery.isError || cartQuery.isError) {
    const error = profileQuery.error ?? walletsQuery.error ?? cartQuery.error
    return (
      <section className="checkout-state page-container" role="alert">
        <span className="eyebrow">Pagamento indisponivel</span>
        <h1>Nao foi possivel preparar o checkout.</h1>
        <p>{getApiErrorMessage(error, 'Confira sua conexao e tente novamente.')}</p>
        <button className="button" type="button" onClick={() => {
          void profileQuery.refetch()
          void walletsQuery.refetch()
          void cartQuery.refetch()
        }}>Tentar novamente</button>
      </section>
    )
  }

  if (activeOrder) {
    return (
      <OrderReceipt
        order={activeOrder}
        onCopy={() => void copyWalletAddress()}
        copied={copied}
        onBackToCart={clearSavedAttempt}
      />
    )
  }

  if (attempt) {
    return (
      <section className="checkout-recovery page-container">
        <span className="checkout-recovery-icon"><Clock3 size={22} aria-hidden="true" /></span>
        <span className="eyebrow">Transacao em verificacao</span>
        <h1>Vamos recuperar seu pagamento.</h1>
        <p>Uma tentativa anterior foi salva com a mesma chave de idempotencia. Verifique o status antes de iniciar outra transacao.</p>
        {attemptError && <p className="form-alert" role="alert">{attemptError}</p>}
        {recoveryQuery.isError && (
          <p className="form-alert" role="alert">
            {getApiErrorMessage(recoveryQuery.error, 'Nao foi possivel consultar a transacao agora.')}
          </p>
        )}
        {orderMutation.isError && <p className="form-alert" role="alert">{checkoutError}</p>}
        <div className="checkout-recovery-actions">
          <button className="button" type="button" onClick={() => void recoveryQuery.refetch()}>
            Verificar status
          </button>
          <button
            className="button button-outline"
            type="button"
            disabled={orderMutation.isPending || recoveryQuery.isFetching}
            onClick={retrySavedAttempt}
          >
            {orderMutation.isPending ? 'Verificando...' : 'Tentar novamente com a mesma chave'}
          </button>
        </div>
      </section>
    )
  }

  const quote = quoteQuery.data
  if (!cartQuery.data.items.length || !quote) {
    if (quoteQuery.isError) {
      return (
        <section className="checkout-state page-container" role="alert">
          <span className="eyebrow">Resumo indisponivel</span>
          <h1>Nao foi possivel revalidar seus valores.</h1>
          <p>{getApiErrorMessage(quoteQuery.error, 'Tente novamente antes de continuar.')}</p>
          <button className="button" type="button" onClick={() => void quoteQuery.refetch()}>Revalidar valores</button>
        </section>
      )
    }
    return (
      <section className="checkout-state page-container">
        <span className="eyebrow">Seu carrinho esta vazio</span>
        <h1>Adicione uma obra antes de pagar.</h1>
        <p>Escolha uma NFT para iniciar seu pedido.</p>
        <Link className="button" to="/cart">Voltar ao carrinho <ArrowLeft size={15} aria-hidden="true" /></Link>
      </section>
    )
  }

  const isPending = orderMutation.isPending || quoteQuery.isFetching || isRevalidating
  const selectedWalletId = form.watch('walletId')
  const selectedNetwork = form.watch('network')

  return (
    <div className="checkout-page page-container">
      <div className="checkout-heading">
        <Link className="checkout-back-link" to="/cart"><ArrowLeft size={14} aria-hidden="true" /> Voltar ao carrinho</Link>
        <span className="eyebrow">Quase sua</span>
        <h1>Confirme sua colecao.</h1>
        <p>Confira seus dados, carteira e total antes de enviar o pedido.</p>
      </div>

      {attemptError && <p className="form-alert" role="alert">{attemptError}</p>}
      {quoteQuery.isError && (
        <div className="checkout-alert" role="alert">
          <p>{getApiErrorMessage(quoteQuery.error, 'Nao foi possivel carregar os valores atuais.')}</p>
          <button className="button button-outline" type="button" onClick={() => void quoteQuery.refetch()}>Revalidar valores</button>
        </div>
      )}
      {checkoutError && <p className="checkout-alert" role="alert">{checkoutError}</p>}
      {requiresReview && (
        <div className="checkout-price-change" role="alert">
          <strong>Os valores ou o estoque mudaram.</strong>
          <span>Revise o resumo atualizado e confirme para liberar o pagamento.</span>
          <button className="button button-outline" type="button" onClick={acceptUpdatedQuote}>Confirmar novos valores</button>
        </div>
      )}

      <form className="checkout-layout" onSubmit={form.handleSubmit(submitCheckout)} noValidate>
        <div className="checkout-form-column">
          <section className="checkout-panel" aria-labelledby="checkout-collector-title">
            <div className="checkout-panel-heading">
              <span className="eyebrow">01 / Colecionador</span>
              <h2 id="checkout-collector-title">Seus dados</h2>
            </div>
            <div className="checkout-form-grid">
              <label className="form-field" htmlFor="checkout-name">
                <span>Nome completo</span>
                <input
                  id="checkout-name"
                  autoComplete="name"
                  aria-invalid={Boolean(form.formState.errors.collectorName)}
                  aria-describedby={form.formState.errors.collectorName ? 'checkout-name-error' : undefined}
                  {...form.register('collectorName')}
                />
                <InlineError id="checkout-name-error" message={form.formState.errors.collectorName?.message} />
              </label>
              <label className="form-field" htmlFor="checkout-email">
                <span>E-mail de confirmacao</span>
                <input
                  id="checkout-email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={Boolean(form.formState.errors.collectorEmail)}
                  aria-describedby={form.formState.errors.collectorEmail ? 'checkout-email-error' : undefined}
                  {...form.register('collectorEmail')}
                />
                <InlineError id="checkout-email-error" message={form.formState.errors.collectorEmail?.message} />
              </label>
            </div>
          </section>

          <section className="checkout-panel" aria-labelledby="checkout-wallet-title">
            <div className="checkout-panel-heading">
              <span className="eyebrow">02 / Pagamento simulado</span>
              <h2 id="checkout-wallet-title">Carteira e rede</h2>
            </div>
            {walletsQuery.data.length === 0 ? (
              <div className="checkout-no-wallet">
                <p>Cadastre uma carteira publica antes de continuar. Nenhuma conexao Web3 sera realizada.</p>
                <Link className="button button-outline" to="/wallets">Gerenciar carteiras <ExternalLink size={14} aria-hidden="true" /></Link>
              </div>
            ) : (
              <div className="checkout-form-grid">
                <label className="form-field" htmlFor="checkout-wallet">
                  <span>Carteira</span>
                  <select
                    id="checkout-wallet"
                    aria-invalid={Boolean(form.formState.errors.walletId)}
                    aria-describedby={form.formState.errors.walletId ? 'checkout-wallet-error' : undefined}
                    {...form.register('walletId', {
                      onChange: (event) => {
                        const wallet = walletsQuery.data.find((item) => item.id === event.target.value)
                        if (wallet) form.setValue('network', wallet.network, { shouldValidate: true })
                      },
                    })}
                  >
                    <option value="">Selecione uma carteira</option>
                    {walletsQuery.data.map((wallet) => (
                      <option key={wallet.id} value={wallet.id}>{wallet.label} · {wallet.address.slice(0, 7)}…{wallet.address.slice(-4)}</option>
                    ))}
                  </select>
                  <InlineError id="checkout-wallet-error" message={form.formState.errors.walletId?.message} />
                </label>
                <label className="form-field" htmlFor="checkout-network">
                  <span>Rede</span>
                  <select
                    id="checkout-network"
                    aria-invalid={Boolean(form.formState.errors.network)}
                    aria-describedby={form.formState.errors.network ? 'checkout-network-error' : undefined}
                    {...form.register('network', { onChange: (event) => selectNetwork(event.target.value) })}
                  >
                    <option value="">Selecione uma rede</option>
                    {networks.map((network) => <option key={network} value={network}>{network}</option>)}
                  </select>
                  <InlineError id="checkout-network-error" message={form.formState.errors.network?.message} />
                </label>
                {selectedWalletId && (
                  <p className="checkout-wallet-note">
                    {walletsQuery.data.find((wallet) => wallet.id === selectedWalletId)?.address}
                    {selectedNetwork ? ` · ${selectedNetwork}` : ''}
                  </p>
                )}
              </div>
            )}
          </section>

          <div className="checkout-security-note">
            <ShieldCheck size={17} aria-hidden="true" />
            <span>Simulacao local: nao conectamos a carteira nem solicitamos chaves privadas.</span>
          </div>
        </div>

        <aside className="checkout-summary" aria-label="Resumo da compra" aria-busy={isPending}>
          <div className="checkout-panel-heading">
            <span className="eyebrow">Sua selecao</span>
            <h2>Resumo do pedido</h2>
          </div>
          <ul className="checkout-order-items">
            {quote.items.map((item) => (
              <li key={item.nftId}>
                <img src={item.nft.imageUrl} alt="" />
                <span><strong>{item.nft.name}</strong><small>{item.quantity} × {item.nft.priceEth} ETH</small></span>
                <strong>{item.lineTotalEth} ETH</strong>
              </li>
            ))}
          </ul>
          <div className="checkout-totals">
            <div><span>Subtotal</span><strong>{quote.subtotalEth} ETH</strong></div>
            {quote.coupon && <div><span>Desconto ({quote.coupon.discountPercent}%)</span><strong>-{quote.discountEth} ETH</strong></div>}
            <div><span>Taxa de rede estimada</span><strong>{quote.networkFeeEth} ETH</strong></div>
            <div className="checkout-total"><span>Total</span><strong>{quote.totalEth} ETH</strong></div>
          </div>
          <button
            className="button checkout-submit-button"
            type="submit"
            disabled={isPending || !quote.canCheckout || walletsQuery.data.length === 0 || requiresReview}
          >
            {isPending ? 'Revalidando...' : 'Confirmar pedido'} <ArrowRight size={15} aria-hidden="true" />
          </button>
          <p className="checkout-summary-note">O preco e a disponibilidade serao conferidos novamente ao confirmar.</p>
        </aside>
      </form>
    </div>
  )
}

function CheckoutLoading() {
  return (
    <div className="checkout-page page-container" aria-busy="true">
      <div className="checkout-heading"><span className="eyebrow">Preparando pagamento</span><h1>Confirme sua colecao.</h1></div>
      <div className="checkout-loading-grid">
        <div className="checkout-loading-panel skeleton-block" />
        <div className="checkout-loading-panel skeleton-block" />
      </div>
    </div>
  )
}

function OrderReceipt({
  order,
  onCopy,
  copied,
  onBackToCart,
}: {
  order: Order
  onCopy: () => void
  copied: boolean
  onBackToCart: () => void
}) {
  const isConfirmed = order.status === 'confirmed'
  const isRejected = order.status === 'rejected'
  return (
    <section className="order-receipt page-container" aria-live="polite">
      <span className={`order-receipt-icon ${isConfirmed ? 'is-confirmed' : isRejected ? 'is-rejected' : ''}`}>
        {isConfirmed ? <Check size={25} aria-hidden="true" /> : <Clock3 size={24} aria-hidden="true" />}
      </span>
      <span className="eyebrow">{isConfirmed ? 'Pedido confirmado' : isRejected ? 'Pagamento nao aprovado' : 'Aguardando confirmacao'}</span>
      <h1>{isConfirmed ? 'Sua colecao esta a caminho.' : isRejected ? 'Nao foi possivel concluir o pedido.' : 'Seu pedido foi enviado.'}</h1>
      <p className="order-receipt-copy">
        {isConfirmed
          ? `Enviamos os detalhes para ${order.collector.email}.`
          : isRejected
            ? 'Seus itens continuam no carrinho. Voce pode revisar os dados e tentar novamente.'
            : 'A confirmacao da rede esta em andamento. Esta pagina atualiza o status automaticamente.'}
      </p>
      <div className="order-receipt-card">
        <div className="order-receipt-card-heading"><span>Recibo</span><code>{order.id}</code></div>
        <div className="order-receipt-lines">
          {order.items.map((item) => (
            <div key={item.nftId}>
              <span>{item.name} <small>× {item.quantity}</small></span>
              <strong>{item.unitPriceEth} ETH</strong>
            </div>
          ))}
          <div><span>Subtotal</span><strong>{order.subtotalEth} ETH</strong></div>
          {order.coupon && <div><span>Desconto ({order.coupon.discountPercent}%)</span><strong>-{order.discountEth} ETH</strong></div>}
          <div><span>Taxa de rede estimada</span><strong>{order.networkFeeEth} ETH</strong></div>
          <div className="order-receipt-total"><span>Total do pedido</span><strong>{order.totalEth} ETH</strong></div>
        </div>
        <div className="order-receipt-wallet">
          <span>{order.wallet.label} · {order.wallet.network}</span>
          <code>{order.wallet.address}</code>
          <button className="icon-button" type="button" onClick={onCopy} aria-label="Copiar endereco da carteira">
            {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {isRejected ? (
        <button className="button" type="button" onClick={onBackToCart}>Voltar ao carrinho <ArrowLeft size={15} aria-hidden="true" /></button>
      ) : (
        <Link className="button" to="/">{isConfirmed ? 'Continuar explorando' : 'Voltar ao marketplace'} <ArrowRight size={15} aria-hidden="true" /></Link>
      )}
    </section>
  )
}
