import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { getApiErrorMessage } from '@/lib/form-errors'
import type { CartQuote, CartResponse } from '@/mocks/contracts'
import { useAuth } from '@/contexts/auth-context'

function cartError(error: unknown, fallback: string) {
  return getApiErrorMessage(error, fallback)
}

export function CartPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const cartKey = ['cart', user?.id ?? 'guest']
  const quoteKey = ['cart-quote', user?.id ?? 'guest']
  const [couponInput, setCouponInput] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState('')
  const [couponError, setCouponError] = useState('')
  const [cartErrorMessage, setCartErrorMessage] = useState('')
  const [liveUpdateMessage, setLiveUpdateMessage] = useState('')

  const cartQuery = useQuery({
    queryKey: cartKey,
    queryFn: async () => (await api.get<CartResponse>('/cart')).data,
  })

  const quoteQuery = useQuery({
    queryKey: [...quoteKey, appliedCoupon],
    queryFn: async () =>
      (await api.post<CartQuote>('/cart/quote', {
        couponCode: appliedCoupon || undefined,
      })).data,
  })

  const invalidateCart = () => {
    void queryClient.invalidateQueries({ queryKey: cartKey })
    void queryClient.invalidateQueries({ queryKey: quoteKey })
  }

  const updateQuantity = useMutation({
    mutationFn: async ({ nftId, quantity }: { nftId: string; quantity: number }) =>
      api.patch(`/cart/items/${nftId}`, { quantity }),
    onSuccess: () => {
      setCartErrorMessage('')
      invalidateCart()
    },
    onError: (error) => {
      setCartErrorMessage(cartError(error, 'Nao foi possivel atualizar a quantidade.'))
      invalidateCart()
    },
  })

  const removeItem = useMutation({
    mutationFn: async (nftId: string) => api.delete(`/cart/items/${nftId}`),
    onSuccess: () => {
      setCartErrorMessage('')
      invalidateCart()
    },
    onError: (error) => {
      setCartErrorMessage(cartError(error, 'Nao foi possivel remover esta obra.'))
    },
  })

  const applyCoupon = useMutation({
    mutationFn: async (couponCode: string) =>
      (await api.post<CartQuote>('/cart/quote', { couponCode })).data,
    onSuccess: (quote, couponCode) => {
      setCouponError('')
      setAppliedCoupon(quote.coupon?.code ?? '')
      setCouponInput(quote.coupon?.code ?? couponCode)
      queryClient.setQueryData([...quoteKey, quote.coupon?.code ?? ''], quote)
    },
    onError: (error) => {
      setCouponError(cartError(error, 'Nao foi possivel validar este cupom.'))
    },
  })

  useEffect(() => {
    const handleNftUpdated = (event: Event) => {
      const { nftId } = (event as CustomEvent<{ nftId: string }>).detail
      const nft = cartQuery.data?.items.find((item) => item.nftId === nftId)?.nft
      setLiveUpdateMessage(
        nft
          ? `Preco ou disponibilidade de ${nft.name} atualizado. O resumo foi recalculado.`
          : 'Preco ou disponibilidade de uma obra foi atualizado. O resumo foi recalculado.',
      )
    }
    window.addEventListener('nft:updated', handleNftUpdated)
    return () => window.removeEventListener('nft:updated', handleNftUpdated)
  }, [cartQuery.data])

  function applyEnteredCoupon() {
    const code = couponInput.trim().toUpperCase()
    if (!code) {
      setCouponError('Informe um codigo de cupom.')
      return
    }
    setCouponError('')
    applyCoupon.mutate(code)
  }

  function removeCoupon() {
    setAppliedCoupon('')
    setCouponInput('')
    setCouponError('')
    void queryClient.invalidateQueries({ queryKey: quoteKey })
  }

  if (cartQuery.isPending) {
    return (
      <div className="cart-page page-container" aria-busy="true">
        <div className="cart-page-heading">
          <span className="eyebrow">Sua colecao</span>
          <h1>Seu carrinho</h1>
        </div>
        <div className="cart-layout">
          <div className="cart-lines-skeleton">
            {Array.from({ length: 3 }, (_, index) => <div className="cart-line-skeleton skeleton-block" key={index} />)}
          </div>
          <CartSummarySkeleton />
        </div>
      </div>
    )
  }

  if (cartQuery.isError) {
    return (
      <section className="cart-state page-container" role="alert">
        <span className="eyebrow">Carrinho indisponivel</span>
        <h1>Nao foi possivel carregar suas obras.</h1>
        <p>{cartError(cartQuery.error, 'Confira sua conexao e tente novamente.')}</p>
        <button className="button" type="button" onClick={() => void cartQuery.refetch()}>
          Tentar novamente
        </button>
      </section>
    )
  }

  const cart = cartQuery.data
  const quote = quoteQuery.data
  const isMutating = updateQuantity.isPending || removeItem.isPending

  return (
    <div className="cart-page page-container">
      <div className="cart-page-heading">
        <div>
          <span className="eyebrow">Sua colecao</span>
          <h1>Seu carrinho</h1>
          <p>Revise suas obras antes de continuar.</p>
        </div>
        <Link className="cart-back-link" to="/"><ArrowLeft size={15} aria-hidden="true" /> Continuar explorando</Link>
      </div>

      {liveUpdateMessage && (
        <p className="cart-live-update" role="status">
          <span className="live-update-dot" aria-hidden="true" />
          {liveUpdateMessage}
        </p>
      )}
      {cartErrorMessage && <p className="cart-feedback cart-feedback-error" role="alert">{cartErrorMessage}</p>}

      {cart.items.length === 0 ? (
        <section className="cart-empty-state">
          <span className="cart-empty-icon"><ShoppingBag size={24} aria-hidden="true" /></span>
          <span className="eyebrow">Ainda sem obras</span>
          <h2>Seu carrinho esta esperando por uma descoberta.</h2>
          <p>Explore as colecoes e encontre uma obra que fale com voce.</p>
          <Link className="button" to="/">Explorar o catalogo <ArrowRight size={15} aria-hidden="true" /></Link>
        </section>
      ) : (
        <div className="cart-layout">
          <section className="cart-items-panel" aria-label="Itens do carrinho">
            <div className="cart-panel-heading">
              <div><span className="eyebrow">Obras selecionadas</span><h2>Seus itens</h2></div>
              <span className="cart-items-count">{cart.totalItems.toString().padStart(2, '0')} itens</span>
            </div>

            <div className="cart-items-list">
              {cart.items.map(({ nftId, quantity, nft }) => {
                const isUnavailable = quote?.items.find((item) => item.nftId === nftId)?.isAvailable === false
                const limit = Math.min(20, nft.availableSupply)
                return (
                  <article className="cart-item" key={nftId}>
                    <Link
                      className="cart-item-image"
                      to="/nft/$nftId"
                      params={{ nftId }}
                      aria-label={`Ver detalhes de ${nft.name}`}
                    >
                      <img src={nft.imageUrl} alt={`Obra digital ${nft.name}`} />
                    </Link>
                    <div className="cart-item-information">
                      <span className="cart-item-collection">{nft.collection}</span>
                      <h3><Link to="/nft/$nftId" params={{ nftId }}>{nft.name}</Link></h3>
                      <span className="cart-item-availability">
                        {nft.availableSupply > 0
                          ? `${nft.availableSupply} disponiveis`
                          : 'Edicao esgotada'}
                      </span>
                      {isUnavailable && (
                        <span className="cart-item-warning" role="status">
                          A quantidade no carrinho excede o estoque atual. Reduza para continuar.
                        </span>
                      )}
                      <div className="cart-item-controls">
                        <div className="cart-quantity-control" aria-label={`Quantidade de ${nft.name}`}>
                          <button
                            type="button"
                            aria-label={`Diminuir quantidade de ${nft.name}`}
                            disabled={quantity <= 1 || isMutating}
                            onClick={() => updateQuantity.mutate({ nftId, quantity: quantity - 1 })}
                          >
                            <Minus size={13} aria-hidden="true" />
                          </button>
                          <output aria-label={`Quantidade: ${quantity}`}>{quantity}</output>
                          <button
                            type="button"
                            aria-label={`Aumentar quantidade de ${nft.name}`}
                            disabled={quantity >= limit || isMutating}
                            onClick={() => updateQuantity.mutate({ nftId, quantity: quantity + 1 })}
                          >
                            <Plus size={13} aria-hidden="true" />
                          </button>
                        </div>
                        <button
                          className="cart-remove-button"
                          type="button"
                          disabled={isMutating}
                          onClick={() => removeItem.mutate(nftId)}
                        >
                          <Trash2 size={14} aria-hidden="true" /> Remover
                        </button>
                      </div>
                    </div>
                    <div className="cart-item-price">
                      <span>{nft.priceEth} ETH <small>/ unidade</small></span>
                      <strong>{quote?.items.find((item) => item.nftId === nftId)?.lineTotalEth ?? `${nft.priceEth}`} ETH</strong>
                    </div>
                  </article>
                )
              })}
            </div>
            <Link className="cart-continue-link" to="/"><ArrowLeft size={14} aria-hidden="true" /> Continuar comprando</Link>
          </section>

          <aside className="cart-summary-panel" aria-label="Resumo do pedido" aria-busy={quoteQuery.isPending}>
            <div className="cart-panel-heading">
              <div><span className="eyebrow">Sua selecao</span><h2>Resumo</h2></div>
              <span className="cart-summary-mark">N</span>
            </div>

            <div className="cart-coupon">
              <label htmlFor="cart-coupon-code">Cupom de desconto</label>
              {appliedCoupon ? (
                <div className="cart-applied-coupon" role="status">
                  <span><Check size={14} aria-hidden="true" /> {appliedCoupon}</span>
                  <button type="button" aria-label="Remover cupom" onClick={removeCoupon}><X size={15} /></button>
                </div>
              ) : (
                <div className="cart-coupon-input">
                  <Tag size={15} aria-hidden="true" />
                  <input
                    id="cart-coupon-code"
                    value={couponInput}
                    onChange={(event) => setCouponInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        applyEnteredCoupon()
                      }
                    }}
                    placeholder="Digite seu codigo"
                    autoComplete="off"
                  />
                  <button type="button" disabled={applyCoupon.isPending} onClick={applyEnteredCoupon}>
                    {applyCoupon.isPending ? '...' : 'Aplicar'}
                  </button>
                </div>
              )}
              {couponError && <p className="cart-feedback-error" role="alert">{couponError}</p>}
              {!appliedCoupon && <p className="cart-coupon-hint">Experimente ARTE10 ou FUTURO15.</p>}
            </div>

            {quoteQuery.isError ? (
              <div className="cart-quote-error" role="alert">
                <p>{cartError(quoteQuery.error, 'Nao foi possivel calcular o resumo.')}</p>
                <button type="button" onClick={() => void quoteQuery.refetch()}>Recalcular</button>
              </div>
            ) : quoteQuery.isPending || !quote ? (
              <div className="cart-summary-lines-skeleton"><CartSummarySkeleton /></div>
            ) : (
              <>
                <div className="cart-summary-lines" aria-live="polite">
                  <div><span>Subtotal ({quote.totalItems} itens)</span><strong>{quote.subtotalEth} ETH</strong></div>
                  <div className="cart-discount-row">
                    <span>Desconto{quote.coupon ? ` (${quote.coupon.discountPercent}%)` : ''}</span>
                    <strong>-{quote.discountEth} ETH</strong>
                  </div>
                  <div><span>Taxa de rede estimada</span><strong>{quote.networkFeeEth} ETH</strong></div>
                </div>
                {quote.issues.length > 0 && (
                  <ul className="cart-quote-issues" aria-label="Itens que precisam de ajuste">
                    {quote.issues.map((issue) => <li key={issue}>{issue}</li>)}
                  </ul>
                )}
                <div className="cart-total-row">
                  <span>Total estimado</span>
                  <strong>{quote.totalEth} <small>ETH</small></strong>
                </div>
                <p className="cart-summary-note">A cotacao final sera confirmada antes do pagamento.</p>
                <Link
                  className={`button cart-checkout-button ${!quote.canCheckout ? 'button-disabled' : ''}`}
                  to="/checkout"
                  search={{ coupon: appliedCoupon || undefined }}
                  aria-disabled={!quote.canCheckout}
                  onClick={(event) => {
                    if (!quote.canCheckout) event.preventDefault()
                  }}
                >
                  Continuar para pagamento <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  )
}

function CartSummarySkeleton() {
  return (
    <div className="cart-summary-skeleton" aria-hidden="true">
      <span className="skeleton-block" />
      <span className="skeleton-block" />
      <span className="skeleton-block" />
      <span className="skeleton-block cart-summary-skeleton-total" />
      <span className="skeleton-block cart-summary-skeleton-button" />
    </div>
  )
}
