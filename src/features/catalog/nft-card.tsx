import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Sparkles } from 'lucide-react'
import type { Nft } from '@/mocks/contracts'
import { FavoriteButton } from './favorite-button'

export function NftCard({ nft }: { nft: Nft }) {
  return (
    <article className="nft-card">
      <div className="nft-card-art">
        <Link
          className="nft-card-image-link"
          to="/nft/$nftId"
          params={{ nftId: nft.id }}
          aria-label={`Ver detalhes de ${nft.name}`}
        >
          <img
            src={nft.imageUrl}
            alt={`Obra digital ${nft.name}`}
            loading="lazy"
            decoding="async"
          />
        </Link>
        <span className="nft-card-category">
          <Sparkles size={12} aria-hidden="true" />
          {nft.category}
        </span>
        <FavoriteButton nftId={nft.id} className="nft-card-favorite" />
        {nft.availableSupply === 0 && (
          <span className="nft-sold-out">Edicao esgotada</span>
        )}
      </div>
      <div className="nft-card-content">
        <span className="nft-card-collection">{nft.collection}</span>
        <h2>
          <Link to="/nft/$nftId" params={{ nftId: nft.id }}>{nft.name}</Link>
        </h2>
        <div className="nft-card-footer">
          <span className="nft-price-label">Preco atual</span>
          <strong>{nft.priceEth} ETH</strong>
        </div>
        <div className="nft-card-bottom">
          <span>{nft.availableSupply} de {nft.editionSize} disponiveis</span>
          <Link
            className="nft-card-details"
            to="/nft/$nftId"
            params={{ nftId: nft.id }}
            aria-label={`Abrir ${nft.name}`}
          >
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  )
}

export function NftCardSkeleton() {
  return (
    <article className="nft-card nft-card-skeleton" aria-hidden="true">
      <div className="skeleton-block nft-skeleton-image" />
      <div className="nft-skeleton-content">
        <span className="skeleton-block nft-skeleton-line nft-skeleton-short" />
        <span className="skeleton-block nft-skeleton-line nft-skeleton-title" />
        <span className="skeleton-block nft-skeleton-line nft-skeleton-price" />
      </div>
    </article>
  )
}
