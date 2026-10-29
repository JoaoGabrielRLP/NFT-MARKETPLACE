import heroImageUrl from '../assets/hero.png'
import type {
  CartItem,
  Nft,
  Order,
  UserProfile,
  Wallet,
} from './contracts'

const STORAGE_KEY = 'nft-marketplace:mock-database:v1'
const GUEST_ID = 'guest'

type UserRecord = {
  profile: UserProfile
  passwordHash: string
}

type SessionRecord = {
  token: string
  userId: string
  expiresAt: string
}

export type MockDatabase = {
  nfts: Nft[]
  users: UserRecord[]
  sessions: SessionRecord[]
  favoritesByUser: Record<string, string[]>
  cartsByUser: Record<string, CartItem[]>
  orders: Order[]
  idempotencyRecords: Record<string, { payloadHash: string; orderId: string }>
  walletsByUser: Record<string, Wallet[]>
}

const seedNfts: Nft[] = [
  {
    id: 'macaco-001',
    name: 'Futuro Dourado #001',
    collection: 'Futuro Dourado',
    category: 'Arte',
    description: 'Um colecionavel digital de uma serie inspirada no futuro.',
    imageUrl: heroImageUrl,
    priceEth: '0.42',
    availableSupply: 8,
    editionSize: 25,
    createdAt: '2026-01-15T12:00:00.000Z',
    popularity: 98,
    version: 1,
  },
  {
    id: 'macaco-002',
    name: 'Explorador #014',
    collection: 'Futuro Dourado',
    category: 'Arte',
    description: 'Uma edicao limitada da colecao Futuro Dourado.',
    imageUrl: heroImageUrl,
    priceEth: '0.18',
    availableSupply: 12,
    editionSize: 40,
    createdAt: '2026-02-02T12:00:00.000Z',
    popularity: 82,
    version: 1,
  },
  {
    id: 'macaco-003',
    name: 'Guardiao #008',
    collection: 'Futuro Dourado',
    category: 'Colecionaveis',
    description: 'Uma peca digital da serie de guardioes.',
    imageUrl: heroImageUrl,
    priceEth: '0.73',
    availableSupply: 3,
    editionSize: 10,
    createdAt: '2026-03-10T12:00:00.000Z',
    popularity: 91,
    version: 1,
  },
  {
    id: 'pixel-001',
    name: 'Cidade de Cobre #021',
    collection: 'Cidades Imaginarias',
    category: 'Arte',
    description: 'Uma paisagem urbana em uma cidade imaginaria.',
    imageUrl: heroImageUrl,
    priceEth: '0.095',
    availableSupply: 20,
    editionSize: 50,
    createdAt: '2026-04-04T12:00:00.000Z',
    popularity: 77,
    version: 1,
  },
  {
    id: 'pixel-002',
    name: 'Jardim Noturno #006',
    collection: 'Cidades Imaginarias',
    category: 'Arte',
    description: 'Uma composicao digital em tons noturnos.',
    imageUrl: heroImageUrl,
    priceEth: '0.125',
    availableSupply: 0,
    editionSize: 12,
    createdAt: '2026-05-01T12:00:00.000Z',
    popularity: 69,
    version: 1,
  },
  {
    id: 'reliquia-001',
    name: 'Reliquia Solar #003',
    collection: 'Reliquias',
    category: 'Colecionaveis',
    description: 'Uma reliquia digital de uma colecao limitada.',
    imageUrl: heroImageUrl,
    priceEth: '1.05',
    availableSupply: 2,
    editionSize: 5,
    createdAt: '2026-05-14T12:00:00.000Z',
    popularity: 95,
    version: 1,
  },
  {
    id: 'reliquia-002',
    name: 'Mascara de Bronze #012',
    collection: 'Reliquias',
    category: 'Colecionaveis',
    description: 'Artefato de bronze em formato digital.',
    imageUrl: heroImageUrl,
    priceEth: '0.56',
    availableSupply: 6,
    editionSize: 15,
    createdAt: '2026-06-08T12:00:00.000Z',
    popularity: 73,
    version: 1,
  },
  {
    id: 'flora-001',
    name: 'Flor de Outono #019',
    collection: 'Botanica Digital',
    category: 'Arte',
    description: 'Uma flor digital de uma serie sazonal.',
    imageUrl: heroImageUrl,
    priceEth: '0.034',
    availableSupply: 32,
    editionSize: 100,
    createdAt: '2026-06-21T12:00:00.000Z',
    popularity: 61,
    version: 1,
  },
  {
    id: 'flora-002',
    name: 'Folhagem Lunar #004',
    collection: 'Botanica Digital',
    category: 'Arte',
    description: 'Uma peca colecionavel de Botanica Digital.',
    imageUrl: heroImageUrl,
    priceEth: '0.21',
    availableSupply: 9,
    editionSize: 20,
    createdAt: '2026-07-12T12:00:00.000Z',
    popularity: 70,
    version: 1,
  },
  {
    id: 'orbita-001',
    name: 'Orbita #032',
    collection: 'Fronteira Espacial',
    category: 'Arte',
    description: 'Uma visao artistica de uma orbita distante.',
    imageUrl: heroImageUrl,
    priceEth: '0.88',
    availableSupply: 1,
    editionSize: 8,
    createdAt: '2026-08-03T12:00:00.000Z',
    popularity: 88,
    version: 1,
  },
  {
    id: 'orbita-002',
    name: 'Poeira Estelar #011',
    collection: 'Fronteira Espacial',
    category: 'Colecionaveis',
    description: 'Um fragmento digital de uma serie espacial.',
    imageUrl: heroImageUrl,
    priceEth: '0.305',
    availableSupply: 14,
    editionSize: 30,
    createdAt: '2026-09-10T12:00:00.000Z',
    popularity: 79,
    version: 1,
  },
  {
    id: 'macaco-004',
    name: 'Artista #027',
    collection: 'Futuro Dourado',
    category: 'Arte',
    description: 'Um artista da colecao Futuro Dourado.',
    imageUrl: heroImageUrl,
    priceEth: '0.50',
    availableSupply: 4,
    editionSize: 12,
    createdAt: '2026-10-01T12:00:00.000Z',
    popularity: 85,
    version: 1,
  },
]

function createSeedDatabase(): MockDatabase {
  return {
    nfts: structuredClone(seedNfts),
    users: [],
    sessions: [],
    favoritesByUser: { [GUEST_ID]: [] },
    cartsByUser: { [GUEST_ID]: [] },
    orders: [],
    idempotencyRecords: {},
    walletsByUser: {},
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isMockDatabase(value: unknown): value is MockDatabase {
  return (
    isRecord(value) &&
    Array.isArray(value.nfts) &&
    Array.isArray(value.users) &&
    Array.isArray(value.sessions) &&
    isRecord(value.favoritesByUser) &&
    isRecord(value.cartsByUser) &&
    Array.isArray(value.orders) &&
    isRecord(value.idempotencyRecords) &&
    isRecord(value.walletsByUser)
  )
}

function readDatabase(): MockDatabase {
  if (typeof localStorage === 'undefined') return createSeedDatabase()

  const stored = localStorage.getItem(STORAGE_KEY)
  if (!stored) {
    const seed = createSeedDatabase()
    writeDatabase(seed)
    return seed
  }

  try {
    const parsed: unknown = JSON.parse(stored)
    if (isMockDatabase(parsed)) return parsed
  } catch (error) {
    console.error('Unable to read persisted mock database; resetting it.', error)
  }

  const seed = createSeedDatabase()
  writeDatabase(seed)
  return seed
}

function writeDatabase(database: MockDatabase) {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(database))
  }
}

let database = readDatabase()

export function getDatabase() {
  return database
}

export function saveDatabase() {
  writeDatabase(database)
}

export function resetDatabase() {
  database = createSeedDatabase()
  writeDatabase(database)
  return database
}

export function getGuestId() {
  return GUEST_ID
}

export function getUserRecord(userId: string) {
  return database.users.find(({ profile }) => profile.id === userId)
}

export function getUserByEmail(email: string) {
  return database.users.find(
    ({ profile }) => profile.email.toLowerCase() === email.toLowerCase(),
  )
}
