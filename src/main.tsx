import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { Providers } from './providers'

async function bootstrap() {
  if (import.meta.env.VITE_ENABLE_MOCKS === 'true') {
    const { startMockWorker } = await import('./mocks/browser')
    await startMockWorker()
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Providers />
    </StrictMode>,
  )
}

bootstrap().catch((error: unknown) => {
  console.error('Unable to start the NFT Marketplace application.', error)
  const root = document.getElementById('root')
  if (root) {
    root.textContent = 'Nao foi possivel inicializar a aplicacao. Verifique o console.'
  }
})
