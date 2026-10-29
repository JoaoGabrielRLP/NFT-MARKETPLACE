import { createFileRoute } from '@tanstack/react-router'
import { NftDetailPage } from '@/features/catalog/nft-detail-page'

export const Route = createFileRoute('/nft/$nftId')({
  component: NftDetailRoute,
})

function NftDetailRoute() {
  const { nftId } = Route.useParams()
  return <NftDetailPage key={nftId} nftId={nftId} />
}
