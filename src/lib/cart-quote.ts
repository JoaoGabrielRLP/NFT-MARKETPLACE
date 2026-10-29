import type { CartQuote } from '@/mocks/contracts'

export function getCartQuoteSignature(quote: CartQuote) {
  return JSON.stringify({
    items: quote.items.map(({ nftId, quantity, lineTotalEth, isAvailable, nft }) => ({
      nftId,
      quantity,
      unitPriceEth: nft.priceEth,
      availableSupply: nft.availableSupply,
      version: nft.version,
      lineTotalEth,
      isAvailable,
    })),
    subtotalEth: quote.subtotalEth,
    discountEth: quote.discountEth,
    networkFeeEth: quote.networkFeeEth,
    totalEth: quote.totalEth,
    coupon: quote.coupon,
    canCheckout: quote.canCheckout,
  })
}
