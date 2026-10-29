import axios from 'axios'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ArrowUpRight, Check, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/lib/api'
import type { Nft } from '@/mocks/contracts'
import { getApiErrorMessage } from '@/lib/form-errors'
import { FavoriteButton } from './favorite-button'
import { NftCard, NftCardSkeleton } from './nft-card'

function isNotFound(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 404
}

export function NftDetailPage({ nftId }: { nftId: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [quantity, setQuantity] = useState(1)
  const [cartFeedback, setCartFeedback] = useState('')
  const nftQuery = useQuery({
    queryKey: ['nfts', 'detail', nftId],
    queryFn: async () => (await api.get<Nft>(`/nfts/${nftId}`)).data,
    retry: (failureCount, error) => !isNotFound(error) && failureCount < 2,
  })
  const addToCart = useMutation({
    mutationFn: async () => api.post('/cart/items', { nftId, quantity }),
    onSuccess: () => {
      setCartFeedback(`${quantity} unidade${quantity === 1 ? '' : 's'} adicionada${quantity === 1 ? '' : 's'} ao carrinho.`)
      void queryClient.invalidateQueries({ queryKey: ['cart'] })
      void queryClient.invalidateQueries({ queryKey: ['cart-quote'] })
    },
    onError: (error) => {
      setCartFeedback(getApiErrorMessage(error, 'Nao foi possivel adicionar esta obra ao carrinho.'))
    },
  })

  if (nftQuery.isPending) {
    return (
      <div className="nft-detail-page page-container" aria-busy="true">
        <div className="detail-back-skeleton skeleton-block" />
        <div className="detail-skeleton-layout">
          <div className="skeleton-block detail-skeleton-image" />
          <div className="detail-skeleton-copy">
            <span className="skeleton-block nft-skeleton-line nft-skeleton-short" />
            <span className="skeleton-block detail-skeleton-title" />
            <span className="skeleton-block detail-skeleton-line" />
            <span className="skeleton-block detail-skeleton-line" />
            <span className="skeleton-block detail-skeleton-price" />
          </div>
        </div>
      </div>
    )
  }

  if (nftQuery.isError) {
    if (isNotFound(nftQuery.error)) {
      return (
        <section className="catalog-state detail-not-found page-container">
          <span className="eyebrow">Obra nao encontrada</span>
          <h1>Esta peca nao esta mais por aqui.</h1>
          <p>O endereco pode estar incorreto ou a obra nao faz parte do catalogo.</p>
          <Link className="button" to="/">Voltar ao catalogo</Link>
        </section>
      )
    }

    return (
      <section className="catalog-state detail-not-found page-container" role="alert">
        <span className="eyebrow">Erro ao carregar</span>
        <h1>Nao foi possivel abrir esta obra.</h1>
        <p>{getApiErrorMessage(nftQuery.error, 'Confira sua conexao e tente novamente.')}</p>
        <button className="button" type="button" onClick={() => void nftQuery.refetch()}>
          Tentar novamente
        </button>
      </section>
    )
  }

  const nft = nftQuery.data
  return (
    <div className="nft-detail-page page-container">
      <Link className="detail-back-link" to="/">
        <ArrowLeft size={16} aria-hidden="true" /> Voltar ao catalogo
      </Link>
      <div className="nft-detail-layout">
        <div className="nft-detail-art">
          <img src={nft.imageUrl} alt={`Obra digital ${nft.name}`} fetchPriority="high" />
          <span className="detail-art-index">NFT / {nft.id.slice(-3).toUpperCase()}</span>
        </div>

        <section className="nft-detail-information" aria-labelledby="nft-detail-title">
          <div className="detail-eyebrow-row">
            <span className="eyebrow"><Sparkles size={14} aria-hidden="true" /> {nft.category}</span>
            <FavoriteButton nftId={nft.id} label />
          </div>
          <Link
            className="detail-collection-link"
            to="/"
            search={{ collection: nft.collection }}
          >
            {nft.collection} <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
          <h1 id="nft-detail-title">{nft.name}</h1>
          <p className="nft-detail-description">{nft.description}</p>

          <div className="nft-detail-price-panel">
            <span>Preco atual</span>
            <strong>{nft.priceEth} <small>ETH</small></strong>
            <span className={nft.availableSupply > 0 ? 'detail-availability' : 'detail-availability detail-sold-out'}>
              {nft.availableSupply > 0 ? (
                <><Check size={14} aria-hidden="true" /> Disponivel para colecionar</>
              ) : 'Edicao esgotada'}
            </span>
          </div>

          <div className="nft-detail-stats">
            <div><span>Edicao</span><strong>{nft.editionSize} pecas</strong></div>
            <div><span>Disponiveis</span><strong>{nft.availableSupply} de {nft.editionSize}</strong></div>
            <div><span>Categoria</span><strong>{nft.category}</strong></div>
            <div><span>Colecao</span><strong>{nft.collection}</strong></div>
          </div>

          <div className="detail-note">
            <span className="detail-note-mark">N</span>
            <p>Uma obra digital da colecao <strong>{nft.collection}</strong>. Conheca cada detalhe antes de adicionar a sua colecao.</p>
          </div>
          {nft.availableSupply > 0 ? (
            <div className="detail-cart-actions">
              <label className="detail-quantity-field">
                <span>Quantidade</span>
                <span className="cart-quantity-control">
                  <button
                    type="button"
                    aria-label="Diminuir quantidade"
                    disabled={quantity <= 1 || addToCart.isPending}
                    onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                  >
                    <span aria-hidden="true">−</span>
                  </button>
                  <input
                    aria-label="Quantidade"
                    type="number"
                    min={1}
                    max={Math.min(20, nft.availableSupply)}
                    value={quantity}
                    onChange={(event) => {
                      const next = Number(event.target.value)
                      if (Number.isInteger(next)) {
                        setQuantity(Math.max(1, Math.min(20, nft.availableSupply, next)))
                      }
                    }}
                  />
                  <button
                    type="button"
                    aria-label="Aumentar quantidade"
                    disabled={quantity >= Math.min(20, nft.availableSupply) || addToCart.isPending}
                    onClick={() => setQuantity((current) => Math.min(20, nft.availableSupply, current + 1))}
                  >
                    <span aria-hidden="true">+</span>
                  </button>
                </span>
              </label>
              <button
                className="button detail-add-cart-button"
                type="button"
                disabled={addToCart.isPending}
                onClick={() => {
                  setCartFeedback('')
                  addToCart.mutate()
                }}
              >
                {addToCart.isPending ? 'Adicionando...' : 'Adicionar ao carrinho'}
                <ArrowUpRight size={16} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <p className="detail-stock-alert" role="status">Esta edicao esta esgotada e nao pode ser adicionada.</p>
          )}
          {cartFeedback && (
            <p
              className={`detail-cart-feedback ${addToCart.isError ? 'detail-cart-feedback-error' : ''}`}
              role={addToCart.isError ? 'alert' : 'status'}
            >
              {cartFeedback}
              {!addToCart.isError && <Link to="/cart">Ver carrinho <ArrowUpRight size={13} /></Link>}
            </p>
          )}
          <button
            className="detail-back-button"
            type="button"
            onClick={() => void navigate({ to: '/', search: { collection: nft.collection } })}
          >
            Explorar esta colecao <ArrowUpRight size={16} aria-hidden="true" />
          </button>
        </section>
      </div>

      <RelatedNfts currentNft={nft} />
    </div>
  )
}

function RelatedNfts({ currentNft }: { currentNft: Nft }) {
  const relatedQuery = useQuery({
    queryKey: ['nfts', 'related', currentNft.collection],
    queryFn: async () =>
      (
        await api.get<{ items: Nft[] }>('/nfts', {
          params: { collection: currentNft.collection, page: 1, pageSize: 4, sort: 'popular' },
        })
      ).data.items.filter((nft) => nft.id !== currentNft.id),
  })

  return (
    <section className="related-nfts" aria-labelledby="related-nfts-title">
      <div className="related-nfts-heading">
        <div><span className="eyebrow">Continue explorando</span><h2 id="related-nfts-title">Da mesma colecao</h2></div>
        <Link to="/" search={{ collection: currentNft.collection }}>Ver colecao <ArrowUpRight size={15} aria-hidden="true" /></Link>
      </div>
      {relatedQuery.isError ? (
        <p className="related-nfts-message" role="status">Nao foi possivel carregar outras obras desta colecao.</p>
      ) : relatedQuery.isPending ? (
        <div className="nft-grid related-nfts-grid">{Array.from({ length: 3 }, (_, index) => <NftCardSkeleton key={index} />)}</div>
      ) : relatedQuery.data.length === 0 ? (
        <p className="related-nfts-message">Nao ha outras obras desta colecao no momento.</p>
      ) : (
        <div className="nft-grid related-nfts-grid">
          {relatedQuery.data.map((nft) => <NftCard key={nft.id} nft={nft} />)}
        </div>
      )}
    </section>
  )
}
