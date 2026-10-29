import { expect, test, type Page } from '@playwright/test'

async function createAccountAndWallet(page: Page) {
  await page.goto('/signup')
  await page.getByLabel('Nome de exibicao').fill('Colecionador Visual')
  await page.getByLabel('E-mail').fill(`visual-${Date.now()}@example.test`)
  await page.getByLabel('Senha', { exact: true }).fill('VisualPass123')
  await page.getByLabel('Confirme a senha').fill('VisualPass123')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page).toHaveURL(/\/profile$/)

  await page.goto('/wallets')
  await page.getByLabel('Nome da carteira').fill('Carteira Visual')
  await page.getByLabel('Endereco publico').fill(`0x${'d'.repeat(40)}`)
  await page.getByRole('button', { name: 'Adicionar carteira' }).click()
  await expect(page.getByRole('status')).toContainText('Carteira Visual foi salva')
}

async function waitForVisualStability(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(Array.from(document.images, (image) => image.decode().catch(() => undefined)))
  })
}

test('mantem baselines visuais do catalogo, detalhe, carrinho e checkout', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.nft-card').first()).toBeVisible()
  await waitForVisualStability(page)
  await expect(page).toHaveScreenshot('catalog.png', {
    fullPage: true,
    animations: 'disabled',
  })

  await page.goto('/nft/reliquia-001')
  await expect(page.getByRole('heading', { name: 'Reliquia Solar #003' })).toBeVisible()
  await waitForVisualStability(page)
  await expect(page).toHaveScreenshot('nft-detail.png', {
    fullPage: true,
    animations: 'disabled',
  })

  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByRole('status')).toContainText('adicionada ao carrinho')
  await page.goto('/cart')
  await expect(page.getByRole('heading', { name: 'Reliquia Solar #003' })).toBeVisible()
  await waitForVisualStability(page)
  await expect(page).toHaveScreenshot('cart.png', {
    fullPage: true,
    animations: 'disabled',
  })

  await createAccountAndWallet(page)
  await page.goto('/cart')
  await page.getByRole('link', { name: 'Continuar para pagamento' }).click()
  await expect(page.getByRole('heading', { name: 'Confirme sua colecao.' })).toBeVisible()
  await waitForVisualStability(page)
  await expect(page).toHaveScreenshot('checkout.png', {
    fullPage: true,
    animations: 'disabled',
  })
})
