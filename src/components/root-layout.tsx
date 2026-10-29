import { Link, Outlet } from '@tanstack/react-router'
import { SiteHeader } from './site-header'

const currentYear = new Date().getFullYear()

export function RootLayout() {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Pular para o conteudo</a>
      <SiteHeader />
      <main id="main-content" className="main-content">
        <Outlet />
      </main>
      <footer className="site-footer">
        <LinkFooter />
        <span>© {currentYear} NFT Marketplace</span>
      </footer>
    </div>
  )
}

function LinkFooter() {
  return (
    <Link className="footer-brand" to="/" aria-label="NFT Marketplace inicio">
      <span className="brand-mark" aria-hidden="true">N</span>
      <span>NFT MARKETPLACE</span>
    </Link>
  )
}
