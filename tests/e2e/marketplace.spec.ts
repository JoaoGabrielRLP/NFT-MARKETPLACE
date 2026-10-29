import { expect, test, type Page } from '@playwright/test'

const scenarioStorageKey = 'nft-marketplace:mock-scenario'
const password = 'TestPass123'

async function createAccountAndWallet(page: Page) {
  const email = `e2e-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`

  await page.goto('/signup')
  await page.getByLabel('Nome de exibicao').fill('Colecionador E2E')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByLabel('Confirme a senha').fill(password)
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/profile$/)

  await page.goto('/wallets')
  await page.getByLabel('Nome da carteira').fill('Carteira E2E')
  await page.getByLabel('Endereco publico').fill(`0x${'a'.repeat(40)}`)
  await page.getByRole('button', { name: 'Adicionar carteira' }).click()
  await expect(page.getByRole('status')).toContainText('Carteira E2E foi salva')
}

async function addReliquiaToCart(page: Page) {
  await page.goto('/nft/reliquia-001')
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByRole('status')).toContainText('adicionada ao carrinho')
}

async function openCheckout(page: Page) {
  await page.goto('/cart')
  await page.getByRole('link', { name: 'Continuar para pagamento' }).click()
  await expect(page.getByRole('heading', { name: 'Confirme sua colecao.' })).toBeVisible()
}

async function submitCheckout(page: Page) {
  await page.getByLabel('Nome completo').fill('Colecionador de Testes')
  await page.getByLabel('E-mail de confirmacao').fill('collector@example.com')
  await page.getByRole('button', { name: 'Confirmar pedido' }).click()
}

test('combina colecao, categoria, disponibilidade e faixa de preco na URL', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Colecao').selectOption({ label: 'Reliquias' })
  await page.getByLabel('Colecionaveis', { exact: true }).check()
  await page.getByLabel('Apenas disponiveis').check()
  await page.getByLabel('Preco minimo em ETH').fill('0.5')
  await page.getByLabel('Preco maximo em ETH').fill('1.1')
  await page.getByRole('button', { name: 'Aplicar filtros' }).click()

  await expect(page).toHaveURL(/collection=Reliquias/)
  const url = new URL(page.url())
  expect(url.searchParams.get('category')).toBe('Colecionaveis')
  expect(url.searchParams.get('available')).toBe('true')
  expect(JSON.parse(url.searchParams.get('minPrice') ?? 'null')).toBe('0.5')
  expect(JSON.parse(url.searchParams.get('maxPrice') ?? 'null')).toBe('1.1')
  await expect(page.locator('.nft-card h2')).toHaveCount(2)
  const nftNames = await page.locator('.nft-card h2').allTextContents()
  expect(nftNames.sort()).toEqual(['Mascara de Bronze #012', 'Reliquia Solar #003'].sort())
})

test('ordena o catalogo, pagina e restaura a pagina anterior pelo historico', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Ordenar obras').selectOption('price-asc')
  await expect(page).toHaveURL(/sort=price-asc/)
  await expect(page.locator('.nft-card:not(.nft-card-skeleton)').first()).toBeVisible()

  const prices = await page.locator('.nft-card strong').allTextContents()
  const firstPrice = Number.parseFloat(prices[0])
  const lastPrice = Number.parseFloat(prices.at(-1) ?? '')
  expect(firstPrice).toBeLessThanOrEqual(lastPrice)

  await page.getByRole('button', { name: 'Pagina 2' }).click()
  await expect(page).toHaveURL(/page=2/)
  const pageTwoFirstNft = await page.locator('.nft-card h2').first().textContent()

  await page.goBack()
  await expect(page).not.toHaveURL(/page=2/)
  await expect(page.getByRole('button', { name: 'Pagina 1' })).toHaveAttribute('aria-current', 'page')
  await page.goForward()
  await expect(page).toHaveURL(/page=2/)
  await expect(page.locator('.nft-card h2').first()).toHaveText(pageTwoFirstNft ?? '')
})

test('abre detalhe por URL direta e exibe estado para NFT inexistente', async ({ page }) => {
  await page.goto('/nft/reliquia-001')
  await expect(page.getByRole('heading', { name: 'Reliquia Solar #003' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Reliquia Solar #003' })).toBeVisible()

  await page.goto('/nft/nft-inexistente')
  await expect(page.getByRole('heading', { name: 'Esta peca nao esta mais por aqui.' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Voltar ao catalogo' })).toBeVisible()
})

test('adiciona, altera e remove uma obra do carrinho', async ({ page }) => {
  await addReliquiaToCart(page)
  await expect(page.getByRole('link', { name: 'Carrinho, 1 itens' })).toBeVisible()
  await page.goto('/cart')
  await expect(page.getByRole('heading', { name: 'Seu carrinho' })).toBeVisible()

  await page.getByRole('button', { name: 'Aumentar quantidade de Reliquia Solar #003' }).click()
  await expect(
    page.getByRole('status', { name: 'Quantidade: 2' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Remover' }).click()
  await expect(
    page.getByRole('heading', { name: 'Seu carrinho esta esperando por uma descoberta.' }),
  ).toBeVisible()
  await expect(page.getByRole('link', { name: 'Carrinho, 0 itens' })).toBeVisible()
})

test('conclui uma compra e atualiza o carrinho quando o pedido confirma', async ({ page }) => {
  await createAccountAndWallet(page)
  await addReliquiaToCart(page)
  await openCheckout(page)
  await submitCheckout(page)
  await expect(page.getByRole('heading', { name: 'Seu pedido foi enviado.' })).toBeVisible()

  const eventResult = await page.evaluate(async () => {
    const session = JSON.parse(localStorage.getItem('nft-marketplace:auth-session:v1') ?? 'null')
    if (!session?.token) throw new Error('Sessao E2E ausente.')
    const ordersResponse = await fetch('/api/orders', {
      headers: { authorization: `Bearer ${session.token}` },
    })
    if (!ordersResponse.ok) throw new Error(`Falha ao consultar pedidos: ${ordersResponse.status}`)
    const orders = await ordersResponse.json()
    const order = orders.items[0]
    if (!order?.id) throw new Error('Pedido criado nao apareceu na listagem da API.')
    const response = await fetch('/api/__mock/events/order.updated', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${session.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ orderId: order.id, status: 'confirmed' }),
    })
    const body = await response.text()
    return { status: response.status, body: JSON.parse(body) }
  })

  expect(eventResult.status).toBe(200)
  expect(eventResult.body).toHaveProperty('order.status', 'confirmed')
  await expect(page.getByText('Pedido confirmado', { exact: true })).toBeVisible({ timeout: 10_000 })
  await expect(page.getByRole('link', { name: 'Carrinho, 0 itens' })).toBeVisible()
})

test('recupera tentativa apos erro de pagamento e reusa a chave idempotente', async ({ page }) => {
  await createAccountAndWallet(page)
  await addReliquiaToCart(page)
  await openCheckout(page)
  await page.getByLabel('Nome completo').fill('Colecionador de Testes')
  await page.getByLabel('E-mail de confirmacao').fill('collector@example.com')

  await page.evaluate((key) => {
    localStorage.setItem(key, JSON.stringify({ mode: 'latency', latencyMs: 1200 }))
  }, scenarioStorageKey)
  const quoteRequest = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url().endsWith('/api/cart/quote'),
  )
  await page.getByRole('button', { name: 'Confirmar pedido' }).click()
  await quoteRequest
  await page.evaluate((key) => {
    localStorage.setItem(key, JSON.stringify({ mode: 'http-5xx', latencyMs: 0 }))
  }, scenarioStorageKey)

  const failedOrderResponse = await page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.url().endsWith('/api/orders'),
  )
  expect(failedOrderResponse.status()).toBe(503)
  await expect(page.getByRole('heading', { name: 'Vamos recuperar seu pagamento.' })).toBeVisible()

  const idempotencyKey = await page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('nft-marketplace:auth-session:v1') ?? 'null')
    const attemptKey = `nft-marketplace:checkout-attempt:${session.user.id}`
    const attempt = JSON.parse(localStorage.getItem(attemptKey) ?? 'null')
    if (!attempt?.idempotencyKey) throw new Error('Tentativa E2E nao foi persistida.')
    return attempt.idempotencyKey as string
  })

  await page.evaluate((key) => {
    localStorage.setItem(key, JSON.stringify({ mode: 'normal', latencyMs: 0 }))
  }, scenarioStorageKey)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Vamos recuperar seu pagamento.' })).toBeVisible()

  const retryRequest = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url().endsWith('/api/orders'),
  )
  await page.getByRole('button', { name: 'Tentar novamente com a mesma chave' }).click()
  const request = await retryRequest
  expect(request.headers()['idempotency-key']).toBe(idempotencyKey)
  await expect(page.getByRole('heading', { name: 'Seu pedido foi enviado.' })).toBeVisible()

  const replayResult = await page.evaluate(async () => {
    const session = JSON.parse(localStorage.getItem('nft-marketplace:auth-session:v1') ?? 'null')
    const attemptKey = `nft-marketplace:checkout-attempt:${session.user.id}`
    const attempt = JSON.parse(localStorage.getItem(attemptKey) ?? 'null')
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${session.token}`,
        'content-type': 'application/json',
        'idempotency-key': attempt.idempotencyKey,
      },
      body: JSON.stringify(attempt.payload),
    })
    if (!response.ok) throw new Error(`Falha no replay idempotente: ${response.status}`)
    return response.json()
  })
  expect(replayResult.order.idempotencyKey).toBe(idempotencyKey)
  const receiptOrderId = await page.locator('.order-receipt-card-heading code').innerText()
  expect(replayResult.order.id.toLocaleLowerCase()).toBe(receiptOrderId.toLocaleLowerCase())

  const matchingOrders = await page.evaluate(async (key) => {
    const session = JSON.parse(localStorage.getItem('nft-marketplace:auth-session:v1') ?? 'null')
    const response = await fetch('/api/orders', {
      headers: { authorization: `Bearer ${session.token}` },
    })
    if (!response.ok) throw new Error(`Falha ao conferir pedidos: ${response.status}`)
    const result = await response.json()
    return result.items.filter((order: { idempotencyKey: string }) => order.idempotencyKey === key).length
  }, idempotencyKey)
  expect(matchingOrders).toBe(1)
})
