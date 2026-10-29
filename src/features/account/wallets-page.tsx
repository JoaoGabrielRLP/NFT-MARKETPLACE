import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, PencilLine, Plus, WalletCards } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useAuth } from '@/contexts/auth-context'
import { api } from '@/lib/api'
import { getApiErrorMessage } from '@/lib/form-errors'
import type { Wallet } from '@/mocks/contracts'

const walletSchema = z.object({
  label: z.string().trim().min(2, 'Informe um nome com pelo menos 2 caracteres.').max(40),
  address: z
    .string()
    .trim()
    .regex(/^0x[a-fA-F0-9]{40}$/, 'Informe um endereco Ethereum valido (0x + 40 caracteres).'),
  network: z.enum(['Ethereum', 'Polygon', 'Base'], {
    error: 'Selecione uma rede.',
  }),
  isPrimary: z.boolean(),
})

type WalletValues = z.infer<typeof walletSchema>
type WalletsResponse = { items: Wallet[] }
type WalletResponse = { wallet: Wallet }

const networks = ['Ethereum', 'Polygon', 'Base'] as const
type WalletNetwork = (typeof networks)[number]

function isWalletNetwork(network: string): network is WalletNetwork {
  return networks.some((option) => option === network)
}

function InlineError({ id, message }: { id: string; message?: string }) {
  return message ? <span className="field-error" id={id}>{message}</span> : null
}

export function WalletsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [editingWalletId, setEditingWalletId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState('')

  const walletsQuery = useQuery({
    queryKey: ['wallets', user?.id],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<WalletsResponse>('/wallets')).data.items,
  })

  const form = useForm<WalletValues>({
    resolver: zodResolver(walletSchema),
    defaultValues: {
      label: '',
      address: '',
      network: 'Ethereum',
      isPrimary: false,
    },
  })

  const saveWalletMutation = useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: WalletValues }) => {
      if (id) {
        return (await api.patch<WalletResponse>(`/wallets/${id}`, values)).data.wallet
      }
      return (await api.post<WalletResponse>('/wallets', values)).data.wallet
    },
    onSuccess: async (wallet) => {
      await queryClient.invalidateQueries({ queryKey: ['wallets', user?.id] })
      setEditingWalletId(null)
      setFeedback(`${wallet.label} foi salva com sucesso.`)
      form.reset({ label: '', address: '', network: 'Ethereum', isPrimary: false })
    },
    onError: (error) => {
      form.setError('root', {
        message: getApiErrorMessage(error, 'Nao foi possivel salvar a carteira.'),
      })
    },
  })

  function editWallet(wallet: Wallet) {
    setFeedback('')
    form.clearErrors()
    setEditingWalletId(wallet.id)
    form.reset({
      label: wallet.label,
      address: wallet.address,
      network: isWalletNetwork(wallet.network)
        ? wallet.network
        : 'Ethereum',
      isPrimary: wallet.isPrimary,
    })
    document.getElementById('form-carteira')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    document.getElementById('wallet-label')?.focus()
  }

  function cancelEdit() {
    setEditingWalletId(null)
    form.clearErrors()
    form.reset({ label: '', address: '', network: 'Ethereum', isPrimary: false })
  }

  if (walletsQuery.isPending) {
    return <section className="account-page page-container" aria-busy="true"><div className="account-skeleton" /></section>
  }

  if (walletsQuery.isError) {
    return (
      <section className="account-page page-container">
        <p className="form-alert" role="alert">{getApiErrorMessage(walletsQuery.error, 'Nao foi possivel carregar suas carteiras.')}</p>
        <button className="button button-outline" onClick={() => void walletsQuery.refetch()}>Tentar novamente</button>
      </section>
    )
  }

  return (
    <div className="account-page page-container">
      <div className="account-heading">
        <span className="eyebrow">Area do colecionador</span>
        <h1>Minhas carteiras</h1>
        <p>Gerencie os enderecos que voce utiliza para suas colecoes.</p>
      </div>

      <div className="wallets-layout">
        <section className="account-panel wallet-list-panel" aria-labelledby="wallet-list-title">
          <div className="panel-heading">
            <div><span className="eyebrow">Seus enderecos</span><h2 id="wallet-list-title">Carteiras cadastradas</h2></div>
            <span className="panel-index">{String(walletsQuery.data.length).padStart(2, '0')}</span>
          </div>
          {walletsQuery.data.length ? (
            <ul className="wallet-list">
              {walletsQuery.data.map((wallet, index) => (
                <li className="wallet-card" key={wallet.id}>
                  <div className="wallet-card-icon"><WalletCards size={21} aria-hidden="true" /></div>
                  <div className="wallet-card-content">
                    <div className="wallet-card-title">
                      <strong>{wallet.label}</strong>
                      {wallet.isPrimary && <span className="wallet-primary"><Check size={12} aria-hidden="true" /> Principal</span>}
                    </div>
                    <span className="wallet-card-network">{wallet.network}</span>
                    <code>{wallet.address}</code>
                  </div>
                  <button className="icon-button wallet-edit-button" onClick={() => editWallet(wallet)} aria-label={`Editar carteira ${wallet.label}`}>
                    <PencilLine size={16} aria-hidden="true" />
                  </button>
                  <span className="wallet-card-index">{String(index + 1).padStart(2, '0')}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="wallet-empty">
              <span className="wallet-empty-icon"><WalletCards size={23} aria-hidden="true" /></span>
              <strong>Nenhuma carteira cadastrada</strong>
              <p>Adicione uma carteira para manter seus enderecos organizados.</p>
            </div>
          )}
        </section>

        <section className="account-panel wallet-form-panel" id="form-carteira" aria-labelledby="wallet-form-title">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">{editingWalletId ? 'Atualize seus dados' : 'Novo endereco'}</span>
              <h2 id="wallet-form-title">{editingWalletId ? 'Editar carteira' : 'Adicionar carteira'}</h2>
            </div>
            <span className="panel-index">{editingWalletId ? '02' : <Plus size={18} aria-hidden="true" />}</span>
          </div>
          <form
            className="account-form account-form-wide"
            onSubmit={form.handleSubmit((values) => {
              setFeedback('')
              saveWalletMutation.mutate({ id: editingWalletId ?? undefined, values })
            })}
            noValidate
          >
            <label className="form-field" htmlFor="wallet-label">
              <span>Nome da carteira</span>
              <input
                id="wallet-label"
                placeholder="Ex.: Minha carteira principal"
                aria-invalid={Boolean(form.formState.errors.label)}
                aria-describedby={form.formState.errors.label ? 'wallet-label-error' : undefined}
                {...form.register('label')}
              />
              <InlineError id="wallet-label-error" message={form.formState.errors.label?.message} />
            </label>
            <label className="form-field" htmlFor="wallet-address">
              <span>Endereco publico</span>
              <input
                id="wallet-address"
                autoComplete="off"
                spellCheck={false}
                placeholder="0x..."
                aria-invalid={Boolean(form.formState.errors.address)}
                aria-describedby={form.formState.errors.address ? 'wallet-address-error' : 'wallet-address-help'}
                {...form.register('address')}
              />
              <small id="wallet-address-help">Informe somente o endereco publico. Nunca compartilhe sua chave privada.</small>
              <InlineError id="wallet-address-error" message={form.formState.errors.address?.message} />
            </label>
            <label className="form-field" htmlFor="wallet-network">
              <span>Rede</span>
              <select
                id="wallet-network"
                aria-invalid={Boolean(form.formState.errors.network)}
                aria-describedby={form.formState.errors.network ? 'wallet-network-error' : undefined}
                {...form.register('network')}
              >
                {networks.map((network) => <option key={network} value={network}>{network}</option>)}
              </select>
              <InlineError id="wallet-network-error" message={form.formState.errors.network?.message} />
            </label>
            <label className="checkbox-field">
              <input type="checkbox" {...form.register('isPrimary')} />
              <span>Definir como carteira principal</span>
            </label>
            {form.formState.errors.root?.message && <p className="form-alert" role="alert">{form.formState.errors.root.message}</p>}
            {feedback && <p className="form-success" role="status">{feedback}</p>}
            <div className="form-actions">
              <button className="button" type="submit" disabled={saveWalletMutation.isPending}>
                {saveWalletMutation.isPending ? 'Salvando…' : editingWalletId ? 'Salvar carteira' : 'Adicionar carteira'}
              </button>
              {editingWalletId && <button className="button button-quiet" type="button" onClick={cancelEdit}>Cancelar</button>}
            </div>
          </form>
          <p className="wallet-security-note">A carteira e apenas registrada para sua conta. Nenhuma conexao Web3 e realizada nesta etapa.</p>
        </section>
      </div>
    </div>
  )
}
