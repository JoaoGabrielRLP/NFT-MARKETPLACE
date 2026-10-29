import { http, HttpResponse } from 'msw'
import type {
  ApiError,
  CartQuote,
  CartItem,
  CreateOrderRequest,
  MockScenario,
  Nft,
  NftUpdatedEvent,
  Order,
  OrderStatus,
  OrderUpdatedEvent,
  PaginatedNfts,
  UserProfile,
  Wallet,
} from './contracts'
import {
  getDatabase,
  getGuestId,
  getUserByEmail,
  getUserRecord,
  resetDatabase,
  saveDatabase,
} from './database'
import { clearMockScenario, getMockScenario, setMockScenario, withMockScenario } from './scenario'
import { broadcastMockEvent } from './socket'
import { getCartQuoteSignature } from '@/lib/cart-quote'

type JsonBody<T> = { data: T } | { response: Response }

function errorResponse(
  status: number,
  code: string,
  message: string,
  details?: Record<string, unknown>,
) {
  const body: ApiError = {
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  }
  return HttpResponse.json(body, { status })
}

async function readJson<T>(request: Request): Promise<JsonBody<T>> {
  try {
    const body: unknown = await request.json()
    if (!isRecord(body)) {
      return {
        response: errorResponse(400, 'INVALID_BODY', 'O corpo da requisicao deve ser um objeto JSON.'),
      }
    }
    return { data: body as T }
  } catch {
    return {
      response: errorResponse(400, 'INVALID_JSON', 'O corpo da requisicao nao e um JSON valido.'),
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function activeUserId(request: Request) {
  const authorization = request.headers.get('authorization')
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return null

  const database = getDatabase()
  const session = database.sessions.find((item) => item.token === token)
  if (!session) return null
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    database.sessions = database.sessions.filter((item) => item.token !== token)
    saveDatabase()
    return null
  }

  return getUserRecord(session.userId) ? session.userId : null
}

function requireUser(request: Request) {
  const userId = activeUserId(request)
  return userId
    ? { userId }
    : {
        response: errorResponse(401, 'SESSION_REQUIRED', 'E necessario entrar na conta.'),
      }
}

async function hashPassword(password: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password))
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

function newId(prefix: string) {
  return `${prefix}_${crypto.randomUUID()}`
}

function parseEth(value: string) {
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(value)) return null
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole) * 10n ** 18n + BigInt(fraction.padEnd(18, '0'))
}

function formatEth(wei: bigint) {
  const whole = wei / 10n ** 18n
  const fraction = (wei % 10n ** 18n).toString().padStart(18, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole.toString()
}

function mergeGuestCart(userId: string) {
  const database = getDatabase()
  const guestItems = database.cartsByUser[getGuestId()] ?? []
  if (guestItems.length === 0) return 0

  const userItems = (database.cartsByUser[userId] ??= [])
  for (const guestItem of guestItems) {
    const existing = userItems.find((item) => item.nftId === guestItem.nftId)
    if (existing) existing.quantity += guestItem.quantity
    else userItems.push({ ...guestItem })
  }
  database.cartsByUser[getGuestId()] = []
  saveDatabase()
  return guestItems.length
}

function createCartQuote(request: Request, couponCode?: string): CartQuote | Response {
  const database = getDatabase()
  const userId = activeUserId(request)
  const cartUserId = userId ?? getGuestId()
  const entries = (database.cartsByUser[cartUserId] ?? [])
    .map((item) => ({
      ...item,
      nft: database.nfts.find((nft) => nft.id === item.nftId),
    }))
    .filter((item): item is typeof item & { nft: Nft } => Boolean(item.nft))

  const normalizedCoupon = couponCode?.trim().toUpperCase()
  const couponDefinitions: Record<string, { discountPercent: number; expiresAt: string }> = {
    ARTE10: { discountPercent: 10, expiresAt: '2099-12-31T23:59:59.000Z' },
    FUTURO15: { discountPercent: 15, expiresAt: '2099-12-31T23:59:59.000Z' },
    EXPIRADO: { discountPercent: 10, expiresAt: '2000-01-01T00:00:00.000Z' },
  }
  const couponDefinition = normalizedCoupon ? couponDefinitions[normalizedCoupon] : undefined
  if (normalizedCoupon && !couponDefinition) {
    return errorResponse(400, 'COUPON_INVALID', 'Este cupom nao e valido.')
  }
  if (couponDefinition && new Date(couponDefinition.expiresAt).getTime() <= Date.now()) {
    return errorResponse(400, 'COUPON_EXPIRED', 'Este cupom expirou.')
  }

  let subtotalWei = 0n
  let totalItems = 0
  const issues: string[] = []
  const items = entries.map((entry) => {
    const lineTotalWei = parseEth(entry.nft.priceEth)! * BigInt(entry.quantity)
    subtotalWei += lineTotalWei
    totalItems += entry.quantity
    const isAvailable = entry.quantity <= entry.nft.availableSupply && entry.quantity <= 20
    if (entry.quantity > entry.nft.availableSupply) {
      issues.push(`${entry.nft.name}: apenas ${entry.nft.availableSupply} unidades estao disponiveis.`)
    }
    if (entry.quantity > 20) {
      issues.push(`${entry.nft.name}: reduza a quantidade para no maximo 20 unidades.`)
    }
    return {
      ...entry,
      lineTotalEth: formatEth(lineTotalWei),
      isAvailable,
    }
  })

  const discountWei = couponDefinition
    ? (subtotalWei * BigInt(couponDefinition.discountPercent)) / 100n
    : 0n
  const discountedSubtotalWei = subtotalWei - discountWei
  const networkFeeWei = items.length > 0 ? parseEth('0.005')! : 0n
  const coupon = couponDefinition && normalizedCoupon
    ? { code: normalizedCoupon, discountPercent: couponDefinition.discountPercent }
    : null

  return {
    items,
    totalItems,
    subtotalEth: formatEth(subtotalWei),
    discountEth: formatEth(discountWei),
    networkFeeEth: formatEth(networkFeeWei),
    totalEth: formatEth(discountedSubtotalWei + networkFeeWei),
    coupon,
    canCheckout: items.length > 0 && issues.length === 0,
    issues,
  }
}

function filterAndSortNfts(url: URL): PaginatedNfts | Response {
  const database = getDatabase()
  const page = Number(url.searchParams.get('page') ?? 1)
  const pageSize = Number(url.searchParams.get('pageSize') ?? 12)
  if (!Number.isInteger(page) || page < 1) {
    return errorResponse(400, 'INVALID_PAGE', 'page deve ser um inteiro positivo.')
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    return errorResponse(400, 'INVALID_PAGE_SIZE', 'pageSize deve estar entre 1 e 50.')
  }

  const query = (url.searchParams.get('q') ?? url.searchParams.get('search') ?? '')
    .trim()
    .toLocaleLowerCase()
  const collection = url.searchParams.get('collection')?.toLocaleLowerCase()
  const category = url.searchParams.get('category')?.toLocaleLowerCase()
  const availableOnly = url.searchParams.get('available') === 'true'
  const minPriceText = url.searchParams.get('minPrice')
  const maxPriceText = url.searchParams.get('maxPrice')
  const minPrice = minPriceText ? parseEth(minPriceText) : null
  const maxPrice = maxPriceText ? parseEth(maxPriceText) : null
  if ((minPriceText && minPrice === null) || (maxPriceText && maxPrice === null)) {
    return errorResponse(400, 'INVALID_PRICE_FILTER', 'Os filtros de preco devem ser ETH decimais validos.')
  }

  const sort = url.searchParams.get('sort') ?? 'newest'
  const comparePrices = (left: Nft, right: Nft) => {
    const leftPrice = parseEth(left.priceEth)!
    const rightPrice = parseEth(right.priceEth)!
    return leftPrice < rightPrice ? -1 : leftPrice > rightPrice ? 1 : 0
  }
  const sorters: Record<string, (left: Nft, right: Nft) => number> = {
    newest: (left, right) => right.createdAt.localeCompare(left.createdAt),
    'price-asc': comparePrices,
    'price-desc': (left, right) => comparePrices(right, left),
    popular: (left, right) => right.popularity - left.popularity,
    'name-asc': (left, right) => left.name.localeCompare(right.name),
  }
  if (!sorters[sort]) {
    return errorResponse(400, 'INVALID_SORT', 'Ordenacao nao suportada.', {
      supported: Object.keys(sorters),
    })
  }

  const filtered = database.nfts
    .filter((nft) => {
      const matchesQuery =
        !query ||
        `${nft.name} ${nft.collection} ${nft.description}`.toLocaleLowerCase().includes(query)
      const matchesCollection = !collection || nft.collection.toLocaleLowerCase() === collection
      const matchesCategory = !category || nft.category.toLocaleLowerCase() === category
      const price = parseEth(nft.priceEth)!
      const matchesMin = minPrice === null || price >= minPrice
      const matchesMax = maxPrice === null || price <= maxPrice
      const matchesAvailability = !availableOnly || nft.availableSupply > 0
      return (
        matchesQuery &&
        matchesCollection &&
        matchesCategory &&
        matchesMin &&
        matchesMax &&
        matchesAvailability
      )
    })
    .sort(sorters[sort])

  const total = filtered.length
  const offset = (page - 1) * pageSize
  return {
    items: filtered.slice(offset, offset + pageSize),
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
  }
}

function userCarts(userId: string) {
  const database = getDatabase()
  database.cartsByUser[userId] ??= []
  return database.cartsByUser[userId]
}

function validCartItem(item: unknown): item is CartItem {
  return (
    isRecord(item) &&
    typeof item.nftId === 'string' &&
    Number.isInteger(item.quantity) &&
    Number(item.quantity) > 0 &&
    Number(item.quantity) <= 20
  )
}

function validCartQuote(value: unknown): value is CartQuote {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    typeof value.totalItems === 'number' &&
    typeof value.subtotalEth === 'string' &&
    parseEth(value.subtotalEth) !== null &&
    typeof value.discountEth === 'string' &&
    parseEth(value.discountEth) !== null &&
    typeof value.networkFeeEth === 'string' &&
    parseEth(value.networkFeeEth) !== null &&
    typeof value.totalEth === 'string' &&
    parseEth(value.totalEth) !== null &&
    (value.coupon === null ||
      (isRecord(value.coupon) &&
        typeof value.coupon.code === 'string' &&
        typeof value.coupon.discountPercent === 'number')) &&
    value.items.every((item) =>
      isRecord(item) &&
      typeof item.nftId === 'string' &&
      Number.isInteger(item.quantity) &&
      typeof item.lineTotalEth === 'string' &&
      typeof item.isAvailable === 'boolean' &&
      isRecord(item.nft) &&
      typeof item.nft.priceEth === 'string' &&
      typeof item.nft.availableSupply === 'number' &&
      typeof item.nft.version === 'number',
    )
  )
}

function validCreateOrderRequest(value: unknown): value is CreateOrderRequest {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.length > 0 &&
    value.items.every(validCartItem) &&
    (value.couponCode === undefined || typeof value.couponCode === 'string') &&
    isRecord(value.collector) &&
    typeof value.collector.name === 'string' &&
    value.collector.name.trim().length >= 2 &&
    value.collector.name.trim().length <= 80 &&
    typeof value.collector.email === 'string' &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.collector.email) &&
    typeof value.walletId === 'string' &&
    value.walletId.length > 0 &&
    typeof value.network === 'string' &&
    value.network.length > 0 &&
    validCartQuote(value.expectedQuote)
  )
}

function validWalletInput(value: unknown): value is Omit<Wallet, 'id'> {
  return (
    isRecord(value) &&
    typeof value.label === 'string' &&
    value.label.trim().length > 0 &&
    typeof value.address === 'string' &&
    /^0x[a-fA-F0-9]{40}$/.test(value.address) &&
    typeof value.network === 'string' &&
    value.network.trim().length > 0 &&
    typeof value.isPrimary === 'boolean'
  )
}

const apiHandlers = [
  http.get('/api/health', ({ request }) =>
    withMockScenario(request, async () =>
      HttpResponse.json({ status: 'ok', source: 'msw', timestamp: new Date().toISOString() }),
    ),
  ),

  http.post('/api/auth/register', async ({ request }) =>
    withMockScenario(request, async () => {
      const result = await readJson<{ email: string; password: string; displayName: string }>(
        request,
      )
      if ('response' in result) return result.response
      const { email, password, displayName } = result.data
      if (
        typeof email !== 'string' ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        typeof password !== 'string' ||
        password.length < 8 ||
        typeof displayName !== 'string' ||
        displayName.trim().length < 2
      ) {
        return errorResponse(400, 'VALIDATION_ERROR', 'Revise os dados de cadastro.')
      }
      if (getUserByEmail(email)) {
        return errorResponse(409, 'EMAIL_ALREADY_EXISTS', 'Este e-mail ja esta cadastrado.')
      }

      const userId = newId('user')
      const profile: UserProfile = {
        id: userId,
        email: email.trim().toLowerCase(),
        displayName: displayName.trim(),
        bio: '',
        avatarUrl: '',
      }
      getDatabase().users.push({ profile, passwordHash: await hashPassword(password) })
      getDatabase().sessions.push({
        token: crypto.randomUUID(),
        userId,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000).toISOString(),
      })
      mergeGuestCart(userId)
      saveDatabase()
      const session = getDatabase().sessions.at(-1)!
      return HttpResponse.json({ user: profile, token: session.token }, { status: 201 })
    }),
  ),

  http.post('/api/auth/login', async ({ request }) =>
    withMockScenario(request, async () => {
      const result = await readJson<{ email: string; password: string }>(request)
      if ('response' in result) return result.response
      if (typeof result.data.email !== 'string' || typeof result.data.password !== 'string') {
        return errorResponse(400, 'VALIDATION_ERROR', 'Informe e-mail e senha.')
      }
      const user = getUserByEmail(result.data.email)
      if (!user || user.passwordHash !== (await hashPassword(result.data.password))) {
        return errorResponse(401, 'INVALID_CREDENTIALS', 'E-mail ou senha incorretos.')
      }
      const token = crypto.randomUUID()
      getDatabase().sessions.push({
        token,
        userId: user.profile.id,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000).toISOString(),
      })
      mergeGuestCart(user.profile.id)
      saveDatabase()
      return HttpResponse.json({ user: user.profile, token })
    }),
  ),

  http.get('/api/auth/session', ({ request }) =>
    withMockScenario(request, async () => {
      const userId = activeUserId(request)
      if (!userId) return errorResponse(401, 'SESSION_INVALID', 'A sessao nao e valida.')
      const user = getUserRecord(userId)
      return HttpResponse.json({ user: user!.profile })
    }),
  ),

  http.post('/api/auth/logout', ({ request }) =>
    withMockScenario(request, async () => {
      const authorization = request.headers.get('authorization')
      const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
      if (token) {
        const database = getDatabase()
        database.sessions = database.sessions.filter((session) => session.token !== token)
        saveDatabase()
      }
      return new HttpResponse(null, { status: 204 })
    }),
  ),

  http.get('/api/nfts', ({ request }) =>
    withMockScenario(request, async () => {
      const result = filterAndSortNfts(new URL(request.url))
      return result instanceof Response
        ? result
        : HttpResponse.json(result satisfies PaginatedNfts)
    }),
  ),

  http.get('/api/nfts/:nftId', ({ params, request }) =>
    withMockScenario(request, async () => {
      const nft = getDatabase().nfts.find((item) => item.id === params.nftId)
      return nft
        ? HttpResponse.json(nft)
        : errorResponse(404, 'NFT_NOT_FOUND', 'NFT nao encontrado.')
    }),
  ),

  http.get('/api/favorites', ({ request }) =>
    withMockScenario(request, async () => {
      const { userId, response } = requireUser(request)
      if (response) return response
      const ids = getDatabase().favoritesByUser[userId] ?? []
      return HttpResponse.json({ ids })
    }),
  ),

  http.post('/api/favorites/:nftId', ({ params, request }) =>
    withMockScenario(request, async () => {
      const { userId, response } = requireUser(request)
      if (response) return response
      const nftId = String(params.nftId)
      if (!getDatabase().nfts.some((nft) => nft.id === nftId)) {
        return errorResponse(404, 'NFT_NOT_FOUND', 'NFT nao encontrado.')
      }
      const favorites = (getDatabase().favoritesByUser[userId] ??= [])
      if (!favorites.includes(nftId)) favorites.push(nftId)
      saveDatabase()
      return HttpResponse.json({ ids: favorites })
    }),
  ),

  http.delete('/api/favorites/:nftId', ({ params, request }) =>
    withMockScenario(request, async () => {
      const { userId, response } = requireUser(request)
      if (response) return response
      const favorites = (getDatabase().favoritesByUser[userId] ??= [])
      getDatabase().favoritesByUser[userId] = favorites.filter(
        (id) => id !== String(params.nftId),
      )
      saveDatabase()
      return HttpResponse.json({ ids: getDatabase().favoritesByUser[userId] })
    }),
  ),

  http.get('/api/cart', ({ request }) =>
    withMockScenario(request, async () => {
      const userId = activeUserId(request) ?? getGuestId()
      const items = userCarts(userId)
        .map((item) => ({
          ...item,
          nft: getDatabase().nfts.find((nft) => nft.id === item.nftId),
        }))
        .filter((item) => item.nft)
      return HttpResponse.json({
        items,
        totalItems: items.reduce((total, item) => total + item.quantity, 0),
      })
    }),
  ),

  http.post('/api/cart/quote', async ({ request }) =>
    withMockScenario(request, async () => {
      const result = await readJson<{ couponCode?: string }>(request)
      if ('response' in result) return result.response
      if (
        result.data.couponCode !== undefined &&
        typeof result.data.couponCode !== 'string'
      ) {
        return errorResponse(400, 'INVALID_COUPON', 'O codigo do cupom e invalido.')
      }
      const quote = createCartQuote(request, result.data.couponCode)
      return quote instanceof Response ? quote : HttpResponse.json(quote)
    }),
  ),

  http.post('/api/cart/items', async ({ request }) =>
    withMockScenario(request, async () => {
      const result = await readJson<CartItem>(request)
      if ('response' in result) return result.response
      if (!validCartItem(result.data)) {
        return errorResponse(400, 'INVALID_CART_ITEM', 'Informe um NFT e uma quantidade valida.')
      }
      const nft = getDatabase().nfts.find((item) => item.id === result.data.nftId)
      if (!nft) return errorResponse(404, 'NFT_NOT_FOUND', 'NFT nao encontrado.')
      const userId = activeUserId(request) ?? getGuestId()
      const items = userCarts(userId)
      const existing = items.find((item) => item.nftId === nft.id)
      const nextQuantity = (existing?.quantity ?? 0) + result.data.quantity
      if (nextQuantity > 20) {
        return errorResponse(400, 'QUANTITY_LIMIT_EXCEEDED', 'O limite por NFT e 20 unidades.')
      }
      if (nft.availableSupply < nextQuantity) {
        return errorResponse(409, 'INSUFFICIENT_SUPPLY', 'Quantidade indisponivel.', {
          availableSupply: nft.availableSupply,
        })
      }
      if (existing) existing.quantity = nextQuantity
      else items.push({ ...result.data })
      saveDatabase()
      return HttpResponse.json({ items }, { status: 201 })
    }),
  ),

  http.patch('/api/cart/items/:nftId', async ({ params, request }) =>
    withMockScenario(request, async () => {
      const result = await readJson<{ quantity: number }>(request)
      if ('response' in result) return result.response
      if (!Number.isInteger(result.data.quantity) || result.data.quantity < 1) {
        return errorResponse(400, 'INVALID_QUANTITY', 'quantity deve ser um inteiro positivo.')
      }
      const nft = getDatabase().nfts.find((item) => item.id === params.nftId)
      if (!nft) return errorResponse(404, 'NFT_NOT_FOUND', 'NFT nao encontrado.')
      if (result.data.quantity > nft.availableSupply) {
        return errorResponse(409, 'INSUFFICIENT_SUPPLY', 'Quantidade indisponivel.')
      }
      const userId = activeUserId(request) ?? getGuestId()
      const item = userCarts(userId).find((cartItem) => cartItem.nftId === params.nftId)
      if (!item) return errorResponse(404, 'CART_ITEM_NOT_FOUND', 'Item nao encontrado no carrinho.')
      item.quantity = result.data.quantity
      saveDatabase()
      return HttpResponse.json({ items: userCarts(userId) })
    }),
  ),

  http.delete('/api/cart/items/:nftId', ({ params, request }) =>
    withMockScenario(request, async () => {
      const userId = activeUserId(request) ?? getGuestId()
      getDatabase().cartsByUser[userId] = userCarts(userId).filter(
        (item) => item.nftId !== params.nftId,
      )
      saveDatabase()
      return HttpResponse.json({ items: getDatabase().cartsByUser[userId] })
    }),
  ),

  http.get('/api/profile', ({ request }) =>
    withMockScenario(request, async () => {
      const { userId, response } = requireUser(request)
      if (response) return response
      return HttpResponse.json({ profile: getUserRecord(userId)!.profile })
    }),
  ),

  http.patch('/api/profile', async ({ request }) =>
    withMockScenario(request, async () => {
      const { userId, response } = requireUser(request)
      if (response) return response
      const result = await readJson<Partial<Pick<UserProfile, 'displayName' | 'bio' | 'avatarUrl'>>>(
        request,
      )
      if ('response' in result) return result.response
      const { displayName, bio, avatarUrl } = result.data
      if (
        (displayName !== undefined &&
          (typeof displayName !== 'string' || displayName.trim().length < 2)) ||
        (bio !== undefined && typeof bio !== 'string') ||
        (avatarUrl !== undefined && typeof avatarUrl !== 'string')
      ) {
        return errorResponse(400, 'VALIDATION_ERROR', 'Os dados de perfil sao invalidos.')
      }
      const profile = getUserRecord(userId)!.profile
      if (displayName !== undefined) profile.displayName = displayName.trim()
      if (bio !== undefined) profile.bio = bio
      if (avatarUrl !== undefined) profile.avatarUrl = avatarUrl
      saveDatabase()
      return HttpResponse.json({ profile })
    }),
  ),

  http.post('/api/profile/password', async ({ request }) =>
    withMockScenario(request, async () => {
      const { userId, response } = requireUser(request)
      if (response) return response
      const result = await readJson<{ currentPassword: string; newPassword: string }>(request)
      if ('response' in result) return result.response
      if (
        typeof result.data.currentPassword !== 'string' ||
        typeof result.data.newPassword !== 'string' ||
        result.data.newPassword.length < 8
      ) {
        return errorResponse(400, 'VALIDATION_ERROR', 'A nova senha deve ter ao menos 8 caracteres.')
      }
      const user = getUserRecord(userId)!
      if (user.passwordHash !== (await hashPassword(result.data.currentPassword))) {
        return errorResponse(400, 'CURRENT_PASSWORD_INVALID', 'A senha atual esta incorreta.')
      }
      user.passwordHash = await hashPassword(result.data.newPassword)
      saveDatabase()
      return new HttpResponse(null, { status: 204 })
    }),
  ),

  http.get('/api/wallets', ({ request }) =>
    withMockScenario(request, async () => {
      const { userId, response } = requireUser(request)
      if (response) return response
      return HttpResponse.json({ items: getDatabase().walletsByUser[userId] ?? [] })
    }),
  ),

  http.post('/api/wallets', async ({ request }) =>
    withMockScenario(request, async () => {
      const { userId, response } = requireUser(request)
      if (response) return response
      const result = await readJson<Omit<Wallet, 'id'>>(request)
      if ('response' in result) return result.response
      if (!validWalletInput(result.data)) {
        return errorResponse(400, 'VALIDATION_ERROR', 'Os dados da carteira sao invalidos.')
      }
      const wallets = (getDatabase().walletsByUser[userId] ??= [])
      if (wallets.some((wallet) => wallet.address.toLowerCase() === result.data.address.toLowerCase())) {
        return errorResponse(409, 'WALLET_ALREADY_EXISTS', 'Esta carteira ja esta cadastrada.')
      }
      const wallet: Wallet = { ...result.data, id: newId('wallet') }
      if (wallet.isPrimary) {
        for (const existing of wallets) existing.isPrimary = false
      }
      wallets.push(wallet)
      if (wallets.length === 1) wallet.isPrimary = true
      saveDatabase()
      return HttpResponse.json({ wallet }, { status: 201 })
    }),
  ),

  http.patch('/api/wallets/:walletId', async ({ params, request }) =>
    withMockScenario(request, async () => {
      const { userId, response } = requireUser(request)
      if (response) return response
      const result = await readJson<Partial<Omit<Wallet, 'id'>>>(request)
      if ('response' in result) return result.response
      const wallets = (getDatabase().walletsByUser[userId] ??= [])
      const wallet = wallets.find((item) => item.id === params.walletId)
      if (!wallet) return errorResponse(404, 'WALLET_NOT_FOUND', 'Carteira nao encontrada.')
      const updated = { ...wallet, ...result.data }
      if (!validWalletInput(updated)) {
        return errorResponse(400, 'VALIDATION_ERROR', 'Os dados da carteira sao invalidos.')
      }
      if (updated.isPrimary) {
        for (const item of wallets) item.isPrimary = item.id === wallet.id
      }
      Object.assign(wallet, updated)
      saveDatabase()
      return HttpResponse.json({ wallet })
    }),
  ),

  http.get('/api/orders', ({ request }) =>
    withMockScenario(request, async () => {
      const { userId, response } = requireUser(request)
      if (response) return response
      return HttpResponse.json({
        items: getDatabase().orders.filter((order) => order.userId === userId),
      })
    }),
  ),

  http.get('/api/orders/by-idempotency/:idempotencyKey', ({ params, request }) =>
    withMockScenario(request, async () => {
      const { userId, response } = requireUser(request)
      if (response) return response
      const record = getDatabase().idempotencyRecords[`${userId}:${params.idempotencyKey}`]
      const order = record
        ? getDatabase().orders.find((item) => item.id === record.orderId && item.userId === userId)
        : undefined
      return order
        ? HttpResponse.json({ order })
        : errorResponse(404, 'ORDER_NOT_FOUND', 'Nenhum pedido foi encontrado para esta transacao.')
    }),
  ),

  http.get('/api/orders/:orderId', ({ params, request }) =>
    withMockScenario(request, async () => {
      const { userId, response } = requireUser(request)
      if (response) return response
      const order = getDatabase().orders.find(
        (item) => item.id === params.orderId && item.userId === userId,
      )
      return order ? HttpResponse.json({ order }) : errorResponse(404, 'ORDER_NOT_FOUND', 'Pedido nao encontrado.')
    }),
  ),

  http.post('/api/orders', async ({ request }) =>
    withMockScenario(request, async () => {
      const { userId, response } = requireUser(request)
      if (response) return response
      const result = await readJson<CreateOrderRequest>(request)
      if ('response' in result) return result.response
      if (!validCreateOrderRequest(result.data)) {
        return errorResponse(400, 'VALIDATION_ERROR', 'Os dados do pedido sao invalidos.')
      }
      const idempotencyKey = request.headers.get('idempotency-key')
      if (!idempotencyKey || idempotencyKey.length > 200) {
        return errorResponse(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Informe Idempotency-Key.')
      }
      const payloadHash = await hashPassword(JSON.stringify(result.data))
      const scopedIdempotencyKey = `${userId}:${idempotencyKey}`
      const previous = getDatabase().idempotencyRecords[scopedIdempotencyKey]
      if (previous) {
        if (previous.payloadHash !== payloadHash) {
          return errorResponse(409, 'IDEMPOTENCY_KEY_REUSED', 'A chave ja foi usada com outro conteudo.')
        }
        const existingOrder = getDatabase().orders.find((order) => order.id === previous.orderId)
        return existingOrder
          ? HttpResponse.json({ order: existingOrder })
          : errorResponse(409, 'ORDER_STATE_INVALID', 'O pedido idempotente nao esta disponivel.')
      }

      const expectedWallet = (getDatabase().walletsByUser[userId] ?? [])
        .find((wallet) => wallet.id === result.data.walletId)
      if (!expectedWallet || expectedWallet.network !== result.data.network) {
        return errorResponse(400, 'WALLET_INVALID', 'Selecione uma carteira valida para a rede escolhida.')
      }

      const currentQuote = createCartQuote(request, result.data.couponCode)
      if (currentQuote instanceof Response) return currentQuote
      if (!currentQuote.canCheckout) {
        return errorResponse(409, 'CART_NOT_CHECKOUT_READY', 'A disponibilidade do carrinho mudou.', {
          quote: currentQuote,
        })
      }

      const currentCart = userCarts(userId)
      const sameCart =
        currentCart.length === result.data.items.length &&
        currentCart.every((item, index) =>
          item.nftId === result.data.items[index].nftId &&
          item.quantity === result.data.items[index].quantity,
        )
      if (
        !sameCart ||
        getCartQuoteSignature(currentQuote) !== getCartQuoteSignature(result.data.expectedQuote)
      ) {
        return errorResponse(409, 'QUOTE_CHANGED', 'Preco ou disponibilidade mudou. Revise os valores antes de confirmar.', {
          quote: currentQuote,
        })
      }

      const items = currentQuote.items.map(({ nft, quantity }) => ({
        nftId: nft.id,
        name: nft.name,
        quantity,
        unitPriceEth: nft.priceEth,
      }))
      const order: Order = {
        id: newId('order'),
        userId,
        idempotencyKey,
        collector: {
          name: result.data.collector.name.trim(),
          email: result.data.collector.email.trim().toLowerCase(),
        },
        wallet: {
          id: expectedWallet.id,
          label: expectedWallet.label,
          address: expectedWallet.address,
          network: expectedWallet.network,
        },
        status: 'pending',
        items,
        subtotalEth: currentQuote.subtotalEth,
        discountEth: currentQuote.discountEth,
        networkFeeEth: currentQuote.networkFeeEth,
        coupon: currentQuote.coupon,
        totalEth: currentQuote.totalEth,
        version: 1,
        createdAt: new Date().toISOString(),
      }
      getDatabase().orders.push(order)
      getDatabase().idempotencyRecords[scopedIdempotencyKey] = {
        payloadHash,
        orderId: order.id,
      }
      saveDatabase()
      return HttpResponse.json({ order }, { status: 201 })
    }),
  ),

  http.post('/api/__mock/events/nft.updated', async ({ request }) =>
    withMockScenario(request, async () => {
      const result = await readJson<{
        nftId: string
        priceEth?: string
        availableSupply?: number
      }>(request)
      if ('response' in result) return result.response
      const { nftId, priceEth, availableSupply } = result.data
      const nft = getDatabase().nfts.find((item) => item.id === nftId)
      if (!nft) return errorResponse(404, 'NFT_NOT_FOUND', 'NFT nao encontrado.')
      if (priceEth !== undefined && parseEth(priceEth) === null) {
        return errorResponse(400, 'INVALID_PRICE', 'priceEth deve ser um valor decimal valido.')
      }
      if (
        availableSupply !== undefined &&
        (!Number.isInteger(availableSupply) || availableSupply < 0 || availableSupply > nft.editionSize)
      ) {
        return errorResponse(400, 'INVALID_SUPPLY', 'availableSupply esta fora dos limites da edicao.')
      }
      if (priceEth !== undefined) nft.priceEth = priceEth
      if (availableSupply !== undefined) nft.availableSupply = availableSupply
      nft.version += 1
      saveDatabase()
      const event: NftUpdatedEvent = {
        nftId: nft.id,
        priceEth: nft.priceEth,
        availableSupply: nft.availableSupply,
        version: nft.version,
      }
      broadcastMockEvent('nft.updated', event)
      return HttpResponse.json({ nft, event })
    }),
  ),

  http.post('/api/__mock/events/order.updated', async ({ request }) =>
    withMockScenario(request, async () => {
      const result = await readJson<{ orderId: string; status: OrderStatus }>(request)
      if ('response' in result) return result.response
      const { orderId, status } = result.data
      if (!['pending', 'confirmed', 'rejected'].includes(status)) {
        return errorResponse(400, 'INVALID_ORDER_STATUS', 'Estado de pedido invalido.')
      }
      const order = getDatabase().orders.find((item) => item.id === orderId)
      if (!order) return errorResponse(404, 'ORDER_NOT_FOUND', 'Pedido nao encontrado.')
      if (order.status !== 'pending' && order.status !== status) {
        return errorResponse(409, 'ORDER_ALREADY_FINAL', 'O pedido ja possui um estado final.')
      }
      order.status = status
      order.version += 1
      if (status === 'confirmed') {
        getDatabase().cartsByUser[order.userId] = []
      }
      saveDatabase()
      const event: OrderUpdatedEvent = {
        orderId: order.id,
        status,
        version: order.version,
      }
      broadcastMockEvent('order.updated', event)
      return HttpResponse.json({ order, event })
    }),
  ),

  http.get('/api/__mock/scenario', () =>
    HttpResponse.json({ scenario: getMockScenario() }),
  ),

  http.put('/api/__mock/scenario', async ({ request }) => {
    const result = await readJson<MockScenario>(request)
    if ('response' in result) return result.response
    try {
      setMockScenario(result.data)
    } catch (error) {
      return errorResponse(400, 'INVALID_MOCK_SCENARIO', String(error))
    }
    return HttpResponse.json({ scenario: getMockScenario() })
  }),

  http.delete('/api/__mock/scenario', () => {
    clearMockScenario()
    return HttpResponse.json({ scenario: getMockScenario() })
  }),

  http.post('/api/__mock/reset', () => {
    const database = resetDatabase()
    return HttpResponse.json({
      status: 'reset',
      nftCount: database.nfts.length,
    })
  }),
]

export const handlers = [...apiHandlers]
