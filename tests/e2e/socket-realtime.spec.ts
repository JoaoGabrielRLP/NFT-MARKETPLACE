import { expect, test, type Page } from '@playwright/test'

async function observeRealtimeEvents(page: Page) {
  await page.addInitScript(() => {
    window.addEventListener('nft:realtime-status', (event) => {
      const { connected } = (event as CustomEvent<{ connected: boolean }>).detail
      document.documentElement.dataset.socketConnected = String(connected)
    })
    window.addEventListener('nft:updated', () => {
      document.documentElement.dataset.socketNftEvent = 'received'
    })
    window.addEventListener('order:updated', () => {
      document.documentElement.dataset.socketOrderEvent = 'received'
    })
  })
}

async function createAccountAndWallet(page: Page) {
  await page.goto('/signup')
  await page.getByLabel('Nome de exibicao').fill('Socket E2E')
  await page.getByLabel('E-mail').fill(`socket-${Date.now()}@example.test`)
  await page.getByLabel('Senha', { exact: true }).fill('TestPass123')
  await page.getByLabel('Confirme a senha').fill('TestPass123')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/profile$/)

  await page.goto('/wallets')
  await page.getByLabel('Nome da carteira').fill('Carteira Socket')
  await page.getByLabel('Endereco publico').fill(`0x${'b'.repeat(40)}`)
  await page.getByRole('button', { name: 'Adicionar carteira' }).click()
  await expect(page.getByRole('status')).toContainText('Carteira Socket foi salva')
}

async function addReliquiaToCart(page: Page) {
  await page.goto('/nft/reliquia-001')
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByRole('status')).toContainText('adicionada ao carrinho')
}

async function triggerOrderConfirmation(page: Page) {
  const result = await page.evaluate(async () => {
    const raw = localStorage.getItem('nft-marketplace:auth-session:v1')
    if (!raw) throw new Error('Sessao nao encontrada para o teste de Socket.IO.')
    const session = JSON.parse(raw) as { token: string }
    const ordersResponse = await fetch('/api/orders', {
      headers: { authorization: `Bearer ${session.token}` },
    })
    if (!ordersResponse.ok) throw new Error(`Consulta de pedidos falhou: ${ordersResponse.status}`)
    const { items } = await ordersResponse.json() as { items: Array<{ id: string }> }
    const order = items[0]
    if (!order) throw new Error('O pedido pendente nao foi encontrado.')

    const response = await fetch('/api/__mock/events/order.updated', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${session.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ orderId: order.id, status: 'confirmed' }),
    })
    if (!response.ok) throw new Error(`Confirmacao falhou: ${response.status}`)
    return response.json()
  })

  expect(result).toHaveProperty('order.status', 'confirmed')
}

test('recebe nft.updated pelo socket.io e atualiza o catalogo', async ({ page }) => {
  await observeRealtimeEvents(page)
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-socket-connected', 'true', {
    timeout: 10_000,
  })

  const nftCard = page.locator('.nft-card').filter({ hasText: 'Artista #027' })
  await expect(nftCard).toContainText('0.50 ETH')

  const response = await page.evaluate(async () => {
    const result = await fetch('/api/__mock/events/nft.updated', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        nftId: 'macaco-004',
        priceEth: '0.527',
        availableSupply: 3,
      }),
    })
    if (!result.ok) throw new Error(`Atualizacao da NFT falhou: ${result.status}`)
    return result.json()
  })

  expect(response).toHaveProperty('event.version', 2)
  await expect(page.locator('html')).toHaveAttribute('data-socket-nft-event', 'received')
  await expect(nftCard).toContainText('0.527 ETH')
  await expect(nftCard).toContainText('3 de 12 disponiveis')
})

test('recebe order.updated pelo socket.io e atualiza o recibo', async ({ page }) => {
  await observeRealtimeEvents(page)
  await createAccountAndWallet(page)
  await addReliquiaToCart(page)
  await page.goto('/cart')
  await page.getByRole('link', { name: 'Continuar para pagamento' }).click()
  await expect(page.getByRole('heading', { name: 'Confirme sua colecao.' })).toBeVisible()
  await page.getByLabel('Nome completo').fill('Colecionador Socket')
  await page.getByLabel('E-mail de confirmacao').fill('socket@example.test')
  await page.getByRole('button', { name: 'Confirmar pedido' }).click()
  await expect(page.getByRole('heading', { name: 'Seu pedido foi enviado.' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-socket-connected', 'true', {
    timeout: 10_000,
  })

  await triggerOrderConfirmation(page)

  await expect(page.locator('html')).toHaveAttribute('data-socket-order-event', 'received', {
    timeout: 2_000,
  })
  await expect(page.getByText('Pedido confirmado', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Carrinho, 0 itens' })).toBeVisible()
})
