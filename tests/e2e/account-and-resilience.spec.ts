import { expect, test, type Page } from '@playwright/test'

const scenarioStorageKey = 'nft-marketplace:mock-scenario'
const databaseStorageKey = 'nft-marketplace:mock-database:v1'
const sessionStorageKey = 'nft-marketplace:auth-session:v1'
const password = 'TestPass123'

async function createAccount(page: Page, displayName = 'Colecionador E2E') {
  const email = `e2e-${Date.now()}-${Math.random().toString(16).slice(2)}@example.test`

  await page.goto('/signup')
  await page.getByLabel('Nome de exibicao').fill(displayName)
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByLabel('Confirme a senha').fill(password)
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/profile$/)

  return { email, displayName }
}

async function createAccountAndWallet(page: Page) {
  await createAccount(page)
  await page.goto('/wallets')
  await page.getByLabel('Nome da carteira').fill('Carteira E2E')
  await page.getByLabel('Endereco publico').fill(`0x${'a'.repeat(40)}`)
  await page.getByRole('button', { name: 'Adicionar carteira' }).click()
  await expect(page.getByRole('status')).toContainText('Carteira E2E foi salva')
}

async function setScenario(page: Page, mode: string, latencyMs = 0) {
  const result = await page.evaluate(async ({ nextMode, nextLatency }) => {
    const response = await fetch('/api/__mock/scenario', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: nextMode, latencyMs: nextLatency }),
    })
    if (!response.ok) {
      throw new Error(`Nao foi possivel configurar o cenario de teste: ${response.status}`)
    }
    return response.json()
  }, { nextMode: mode, nextLatency: latencyMs })
  expect(result).toHaveProperty('scenario', { mode, latencyMs })
}

test('registra, expira e encerra uma sessao autenticada', async ({ page }) => {
  const account = await createAccount(page)
  await expect(page.getByRole('heading', { name: 'Meu perfil' })).toBeVisible()

  await page.evaluate(
    ({ databaseKey, sessionKey }) => {
      const session = JSON.parse(localStorage.getItem(sessionKey) ?? 'null') as {
        token: string
      }
      const database = JSON.parse(localStorage.getItem(databaseKey) ?? 'null') as {
        sessions: Array<{ token: string; expiresAt: string }>
      }
      const record = database.sessions.find((item) => item.token === session.token)
      if (!record) throw new Error('Sessao do teste nao encontrada no mock.')
      record.expiresAt = new Date(Date.now() - 60_000).toISOString()
      localStorage.setItem(databaseKey, JSON.stringify(database))
    },
    { databaseKey: databaseStorageKey, sessionKey: sessionStorageKey },
  )

  await page.reload()
  await expect(page).toHaveURL(/\/login/)
  await expect(page.getByRole('heading', { name: 'Entre na sua conta' })).toBeVisible()

  await page.getByLabel('E-mail').fill(account.email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/profile$/)

  const isMobile = test.info().project.name === 'mobile-chromium'
  const menuButton = page.locator('.mobile-menu-trigger')
  if (isMobile) {
    await menuButton.click()
    await expect(page.locator('.mobile-user-summary')).toContainText(account.displayName)
    await page.getByRole('button', { name: 'Sair da conta' }).click()
  } else {
    await expect(page.getByRole('button', { name: account.displayName })).toBeVisible()
    await page.getByRole('button', { name: account.displayName }).click()
    await page.getByRole('menuitem', { name: 'Sair da conta' }).click()
  }
  await expect(page).toHaveURL('/')
  await expect(page.evaluate((key) => localStorage.getItem(key), sessionStorageKey)).resolves.toBeNull()
  if (isMobile) {
    await menuButton.click()
    await expect(
      page.getByRole('navigation', { name: 'Navegacao mobile' }).getByRole('link', { name: 'Entrar' }),
    ).toBeVisible()
  } else {
    await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible()
  }
})

test('reverte falha ao salvar favorito e permite tentar novamente', async ({ page }) => {
  await createAccount(page)
  await page.goto('/')

  const card = page.locator('.nft-card').filter({ hasText: 'Artista #027' })
  const favoriteButton = card.getByRole('button', { name: 'Adicionar aos favoritos' })
  await expect(favoriteButton).toBeEnabled()
  await setScenario(page, 'http-5xx')
  await favoriteButton.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toContainText('Nao foi possivel atualizar seus favoritos')
  await expect(
    card.getByRole('button', { name: 'Adicionar aos favoritos' }),
  ).toHaveAttribute('aria-pressed', 'false')

  await setScenario(page, 'normal')
  await card.getByRole('button', { name: 'Adicionar aos favoritos' }).focus()
  await page.keyboard.press('Enter')
  await expect(card.getByRole('button', { name: 'Remover dos favoritos' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('atualiza perfil, avatar, senha e valida carteira', async ({ page }) => {
  await createAccount(page)

  await page.getByLabel('Selecionar imagem de perfil').setInputFiles({
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pXcAAAAASUVORK5CYII=',
      'base64',
    ),
  })
  await expect(page.getByAltText('Pre-visualizacao do avatar')).toBeVisible()
  await page.getByLabel('Nome de exibicao').fill('Colecionadora Atualizada')
  await page.getByLabel('Sobre voce').fill('Coleciono arte digital.')
  await page.getByRole('button', { name: 'Salvar alteracoes' }).click()
  await expect(page.getByRole('status')).toContainText('Perfil atualizado')

  await page.getByLabel('Senha atual').fill('senha-incorreta')
  await page.getByLabel('Nova senha', { exact: true }).fill('NewPass456')
  await page.getByLabel('Confirmar nova senha', { exact: true }).fill('NewPass456')
  await page.getByRole('button', { name: 'Atualizar senha' }).click()
  await expect(page.getByRole('alert')).toContainText('senha atual esta incorreta')

  await page.goto('/wallets')
  await page.getByRole('button', { name: 'Adicionar carteira' }).click()
  await expect(page.getByLabel('Nome da carteira')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByLabel('Endereco publico')).toHaveAttribute('aria-invalid', 'true')

  await page.getByLabel('Nome da carteira').fill('Carteira de teste')
  await page.getByLabel('Endereco publico').fill(`0x${'c'.repeat(40)}`)
  await page.getByRole('button', { name: 'Adicionar carteira' }).click()
  await expect(page.getByRole('status')).toContainText('Carteira de teste foi salva')
})

test('valida cupom, persiste carrinho apos refresh e login', async ({ page }) => {
  await page.goto('/nft/reliquia-001')
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByRole('status')).toContainText('adicionada ao carrinho')

  await page.goto('/cart')
  await expect(page.getByRole('heading', { name: 'Seu carrinho' })).toBeVisible()
  await page.getByLabel('Cupom de desconto').fill('INVALIDO')
  await page.getByRole('button', { name: 'Aplicar' }).click()
  await expect(page.getByRole('alert')).toContainText('cupom')

  await page.getByLabel('Cupom de desconto').fill('ARTE10')
  await page.getByRole('button', { name: 'Aplicar' }).click()
  await expect(
    page.getByRole('complementary', { name: 'Resumo do pedido' }).getByRole('status'),
  ).toContainText('ARTE10')
  await expect(page.getByText('Desconto (10%)')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Reliquia Solar #003' })).toBeVisible()

  await createAccount(page)
  await page.goto('/cart')
  await expect(page.getByRole('heading', { name: 'Reliquia Solar #003' })).toBeVisible()
})

test('mantem dialogo acessivel por teclado e mostra validacao de cadastro', async ({ page }) => {
  await page.goto('/login')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(page.getByLabel('E-mail')).toBeFocused()

  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Senha', { exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByLabel('Senha', { exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL('/')

  await page.goto('/signup')
  await page.getByLabel('Nome de exibicao').fill('Teste de foco')
  await page.getByLabel('E-mail').fill('valid-test@example.test')
  await page.getByLabel('Senha', { exact: true }).fill('short')
  await page.getByLabel('Confirme a senha').fill('different')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.locator('input[name="password"]')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator('input[name="confirmPassword"]')).toHaveAttribute('aria-invalid', 'true')
})

test('exibe skeleton durante latencia e recupera catalogo apos falha', async ({ page }) => {
  await page.addInitScript(
    ({ key }) => localStorage.setItem(key, JSON.stringify({ mode: 'latency', latencyMs: 900 })),
    { key: scenarioStorageKey },
  )
  await page.goto('/')
  await expect(page.locator('.nft-card-skeleton').first()).toBeVisible()
  await expect(page.locator('.nft-card').first()).toBeVisible()

  await setScenario(page, 'http-5xx')
  await page.getByPlaceholder('Obra, colecao ou descricao').fill('Artista')
  const failedCatalogResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      new URL(response.url()).pathname === '/api/nfts',
  )
  await page.getByRole('button', { name: 'Aplicar filtros' }).click()
  expect((await failedCatalogResponse).status()).toBe(503)
  await expect(page.getByRole('heading', { name: 'As obras nao estao disponiveis agora.' })).toBeVisible()

  await setScenario(page, 'normal')
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(page.locator('.nft-card').first()).toBeVisible()
})

test('impede pedidos duplicados quando o botao e acionado repetidamente', async ({ page }) => {
  await createAccountAndWallet(page)
  await page.goto('/nft/reliquia-001')
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByRole('status')).toContainText('adicionada ao carrinho')
  await page.goto('/cart')
  await expect(page.getByRole('heading', { name: 'Reliquia Solar #003' })).toBeVisible()
  await page.getByRole('link', { name: 'Continuar para pagamento' }).click()
  await expect(page.getByRole('heading', { name: 'Confirme sua colecao.' })).toBeVisible()
  await page.getByLabel('Nome completo').fill('Colecionador de Testes')
  await page.getByLabel('E-mail de confirmacao').fill('collector@example.test')
  await setScenario(page, 'latency', 900)

  let orderRequests = 0
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/orders')) {
      orderRequests += 1
    }
  })
  const submitButton = page.getByRole('button', { name: 'Confirmar pedido' })
  await submitButton.dblclick()
  await expect(page.getByRole('heading', { name: 'Seu pedido foi enviado.' })).toBeVisible()
  expect(orderRequests).toBe(1)
})
