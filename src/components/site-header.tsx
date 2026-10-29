import { useEffect, useState } from 'react'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import * as Dialog from '@radix-ui/react-dialog'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  ArrowUpRight,
  ChevronDown,
  Menu,
  ShoppingBag,
  UserRound,
  WalletCards,
  X,
} from 'lucide-react'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/auth-context'

type CartResponse = {
  totalItems: number
}

const navigation = [
  { label: 'Início', to: '/' as const },
  { label: 'Explorar', to: '/' as const },
]

function Avatar({ name, imageUrl }: { name: string; imageUrl?: string }) {
  if (imageUrl) {
    return <img className="avatar" src={imageUrl} alt="" />
  }
  return (
    <span className="avatar avatar-fallback" aria-hidden="true">
      {name.trim().charAt(0).toUpperCase() || 'C'}
    </span>
  )
}

export function SiteHeader() {
  const { user, isLoading, signOut } = useAuth()
  const navigate = useNavigate()
  const currentHref = useRouterState({ select: (state) => state.location.href })
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  const { data: cart } = useQuery({
    queryKey: ['cart', user?.id ?? 'guest'],
    queryFn: async () => (await api.get<CartResponse>('/cart')).data,
  })

  useEffect(() => {
    const handleExpiredSession = () => {
      void navigate({
        to: '/login',
        search: { redirect: currentHref },
      })
    }
    window.addEventListener('auth:expired', handleExpiredSession)
    return () => window.removeEventListener('auth:expired', handleExpiredSession)
  }, [currentHref, navigate])

  async function handleSignOut() {
    setLogoutError('')
    try {
      await signOut()
      await navigate({ to: '/' })
    } catch {
      setLogoutError('A sessao foi encerrada neste dispositivo, mas a API nao respondeu.')
    }
  }

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link className="brand" to="/" aria-label="NFT Marketplace, inicio">
          <span className="brand-mark" aria-hidden="true">N</span>
          <span>NFT<span className="brand-light">MARKET</span></span>
        </Link>

        <nav className="desktop-nav" aria-label="Navegacao principal">
          {navigation.map((item, index) => (
            <Link
              className={index === 0 ? 'nav-link nav-link-active' : 'nav-link'}
              key={item.label}
              to={item.to}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <Link className="header-cart" to="/cart" aria-label={`Carrinho, ${cart?.totalItems ?? 0} itens`}>
            <ShoppingBag size={18} strokeWidth={1.7} aria-hidden="true" />
            <span className="cart-label">Carrinho</span>
            <span className="cart-count" aria-hidden="true">{cart?.totalItems ?? 0}</span>
          </Link>

          {!isLoading && user ? (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger className="user-menu-trigger">
                <Avatar name={user.displayName} imageUrl={user.avatarUrl} />
                <span className="user-menu-name">{user.displayName}</span>
                <ChevronDown size={14} aria-hidden="true" />
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content className="user-menu-content" align="end" sideOffset={10}>
                  <div className="user-menu-heading">
                    <span className="eyebrow">Conta conectada</span>
                    <span className="user-menu-email">{user.email}</span>
                  </div>
                  <DropdownMenu.Separator className="menu-separator" />
                  <DropdownMenu.Item asChild>
                    <Link className="user-menu-item" to="/profile">
                      <UserRound size={16} aria-hidden="true" /> Meu perfil
                    </Link>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item asChild>
                    <Link className="user-menu-item" to="/wallets">
                      <WalletCards size={16} aria-hidden="true" /> Carteiras
                    </Link>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item className="user-menu-item" onSelect={() => void handleSignOut()}>
                    Sair da conta <ArrowUpRight size={15} aria-hidden="true" />
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          ) : !isLoading ? (
            <Link className="button button-small header-login" to="/login">
              Entrar <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          ) : (
            <span className="header-session-loading" aria-label="Carregando sessao" />
          )}

          <Dialog.Root open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <Dialog.Trigger className="icon-button mobile-menu-trigger" aria-label="Abrir menu">
              <Menu size={21} />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="dialog-overlay mobile-menu-overlay" />
              <Dialog.Content className="mobile-menu-panel" aria-describedby={undefined}>
                <div className="mobile-menu-top">
                  <Dialog.Title className="brand">
                    <span className="brand-mark" aria-hidden="true">N</span>
                    <span>NFT<span className="brand-light">MARKET</span></span>
                  </Dialog.Title>
                  <Dialog.Close className="icon-button" aria-label="Fechar menu">
                    <X size={20} />
                  </Dialog.Close>
                </div>
                {user && (
                  <div className="mobile-user-summary">
                    <Avatar name={user.displayName} imageUrl={user.avatarUrl} />
                    <div><strong>{user.displayName}</strong><span>{user.email}</span></div>
                  </div>
                )}
                <nav className="mobile-nav" aria-label="Navegacao mobile">
                  {navigation.map((item) => (
                    <Link
                      className="mobile-nav-link"
                      key={item.label}
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {item.label}<ArrowUpRight size={16} aria-hidden="true" />
                    </Link>
                  ))}
                  <Link className="mobile-nav-link" to="/cart" onClick={() => setMobileMenuOpen(false)}>
                    Carrinho <span className="mobile-cart-count">{cart?.totalItems ?? 0}</span>
                  </Link>
                  {user ? (
                    <>
                      <Link className="mobile-nav-link" to="/profile" onClick={() => setMobileMenuOpen(false)}>Meu perfil</Link>
                      <Link className="mobile-nav-link" to="/wallets" onClick={() => setMobileMenuOpen(false)}>Carteiras</Link>
                      <button className="mobile-nav-link mobile-signout" onClick={() => { setMobileMenuOpen(false); void handleSignOut() }}>Sair da conta</button>
                    </>
                  ) : (
                    <>
                      <Link className="mobile-nav-link" to="/login" onClick={() => setMobileMenuOpen(false)}>Entrar</Link>
                      <Link className="mobile-nav-link" to="/signup" onClick={() => setMobileMenuOpen(false)}>Criar conta</Link>
                    </>
                  )}
                </nav>
                <Dialog.Description className="mobile-menu-note">
                  Arte digital, colecionada com intencao.
                </Dialog.Description>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </div>
      {logoutError && <p className="sr-only" role="status">{logoutError}</p>}
    </header>
  )
}
