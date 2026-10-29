export type UserProfile = {
  id: string
  email: string
  displayName: string
  bio: string
  avatarUrl: string
}

export type Nft = {
  id: string
  name: string
  collection: string
  category: string
  description: string
  imageUrl: string
  priceEth: string
  availableSupply: number
  editionSize: number
  createdAt: string
  popularity: number
  version: number
}

export type CartItem = {
  nftId: string
  quantity: number
}

export type Wallet = {
  id: string
  label: string
  address: string
  network: string
  isPrimary: boolean
}

export type OrderStatus = 'pending' | 'confirmed' | 'rejected'

export type OrderItem = {
  nftId: string
  name: string
  quantity: number
  unitPriceEth: string
}

export type Order = {
  id: string
  userId: string
  status: OrderStatus
  items: OrderItem[]
  totalEth: string
  version: number
  createdAt: string
}

export type NftUpdatedEvent = {
  nftId: string
  priceEth: string
  availableSupply: number
  version: number
}

export type OrderUpdatedEvent = {
  orderId: string
  status: OrderStatus
  version: number
}

export type ApiError = {
  error: {
    code: string
    message: string
    details?: Record<string, unknown>
  }
}

export type MockScenarioMode =
  | 'normal'
  | 'latency'
  | 'timeout'
  | 'offline'
  | 'http-4xx'
  | 'http-5xx'

export type MockScenario = {
  mode: MockScenarioMode
  latencyMs: number
}

export type PaginatedNfts = {
  items: Nft[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}
