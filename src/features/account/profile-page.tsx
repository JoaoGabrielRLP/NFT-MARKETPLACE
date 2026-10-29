import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useAuth } from '@/contexts/auth-context'
import { api } from '@/lib/api'
import { getApiErrorMessage } from '@/lib/form-errors'
import type { UserProfile } from '@/mocks/contracts'

const profileSchema = z.object({
  displayName: z.string().trim().min(2, 'Use pelo menos 2 caracteres.').max(60),
  bio: z.string().max(280, 'A descricao aceita ate 280 caracteres.'),
  avatarUrl: z
    .string()
    .max(1_500_000, 'A imagem deve ter no maximo 1 MB.')
    .refine(
      (value) => !value || value.startsWith('data:image/') || z.string().url().safeParse(value).success,
      'Informe uma URL de imagem valida.',
    ),
})

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Informe sua senha atual.'),
    newPassword: z
      .string()
      .min(8, 'A nova senha deve ter pelo menos 8 caracteres.')
      .regex(/[A-Za-z]/, 'Inclua pelo menos uma letra.')
      .regex(/\d/, 'Inclua pelo menos um numero.'),
    confirmPassword: z.string().min(1, 'Confirme sua nova senha.'),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: 'As senhas nao conferem.',
    path: ['confirmPassword'],
  })

type ProfileValues = z.infer<typeof profileSchema>
type PasswordValues = z.infer<typeof passwordSchema>
type ProfileResponse = { profile: UserProfile }

function InlineError({ id, message }: { id: string; message?: string }) {
  return message ? <span className="field-error" id={id}>{message}</span> : null
}

export function ProfilePage() {
  const { user, updateUser } = useAuth()
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [profileFeedback, setProfileFeedback] = useState('')
  const [passwordFeedback, setPasswordFeedback] = useState('')

  const profileQuery = useQuery({
    queryKey: ['profile', user?.id],
    enabled: Boolean(user),
    queryFn: async () => (await api.get<ProfileResponse>('/profile')).data.profile,
  })

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { displayName: '', bio: '', avatarUrl: '' },
  })

  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  useEffect(() => {
    if (profileQuery.data) {
      profileForm.reset({
        displayName: profileQuery.data.displayName,
        bio: profileQuery.data.bio,
        avatarUrl: profileQuery.data.avatarUrl,
      })
    }
  }, [profileForm, profileQuery.data])

  const updateProfileMutation = useMutation({
    mutationFn: async (values: ProfileValues) =>
      (await api.patch<ProfileResponse>('/profile', values)).data.profile,
    onSuccess: (profile) => {
      queryClient.setQueryData(['profile', user?.id], profile)
      updateUser(profile)
      setProfileFeedback('Perfil atualizado com sucesso.')
    },
    onError: (error) => {
      profileForm.setError('root', {
        message: getApiErrorMessage(error, 'Nao foi possivel salvar seu perfil.'),
      })
    },
  })

  const updatePasswordMutation = useMutation({
    mutationFn: async ({ currentPassword, newPassword }: PasswordValues) =>
      api.post('/profile/password', { currentPassword, newPassword }),
    onSuccess: () => {
      passwordForm.reset()
      setPasswordFeedback('Senha alterada com sucesso.')
    },
    onError: (error) => {
      passwordForm.setError('root', {
        message: getApiErrorMessage(error, 'Nao foi possivel alterar sua senha.'),
      })
    },
  })

  async function handleAvatarSelection(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      profileForm.setError('avatarUrl', { message: 'Selecione um arquivo de imagem.' })
      return
    }
    if (file.size > 1_000_000) {
      profileForm.setError('avatarUrl', { message: 'A imagem deve ter no maximo 1 MB.' })
      return
    }

    const reader = new FileReader()
    reader.addEventListener('load', () => {
      if (typeof reader.result === 'string') {
        profileForm.setValue('avatarUrl', reader.result, { shouldDirty: true })
        profileForm.clearErrors('avatarUrl')
      } else {
        profileForm.setError('avatarUrl', { message: 'Nao foi possivel ler esta imagem.' })
      }
    })
    reader.addEventListener('error', () => {
      profileForm.setError('avatarUrl', { message: 'Nao foi possivel ler esta imagem.' })
    })
    reader.readAsDataURL(file)
  }

  if (profileQuery.isPending) {
    return <section className="account-page page-container" aria-busy="true"><div className="account-skeleton" /></section>
  }

  if (profileQuery.isError) {
    return (
      <section className="account-page page-container">
        <p className="form-alert" role="alert">
          {getApiErrorMessage(profileQuery.error, 'Nao foi possivel carregar seu perfil.')}
        </p>
        <button className="button button-outline" onClick={() => void profileQuery.refetch()}>Tentar novamente</button>
      </section>
    )
  }

  const avatarPreview = profileForm.watch('avatarUrl')

  return (
    <div className="account-page page-container">
      <div className="account-heading">
        <span className="eyebrow">Area do colecionador</span>
        <h1>Meu perfil</h1>
        <p>Cuide das informacoes que acompanham sua colecao.</p>
      </div>

      <div className="account-layout">
        <aside className="account-sidebar">
          <div className="account-sidebar-user">
            {avatarPreview ? (
              <img className="profile-avatar-large" src={avatarPreview} alt={`Avatar de ${profileQuery.data.displayName}`} />
            ) : (
              <span className="profile-avatar-large avatar-fallback" aria-hidden="true">
                {profileQuery.data.displayName.charAt(0).toUpperCase()}
              </span>
            )}
            <strong>{profileQuery.data.displayName}</strong>
            <span>{profileQuery.data.email}</span>
          </div>
          <nav className="account-sidebar-nav" aria-label="Navegacao da conta">
            <a className="account-side-link account-side-link-active" href="#dados-pessoais">Dados pessoais</a>
            <a className="account-side-link" href="#seguranca">Seguranca</a>
            <a className="account-side-link" href="/wallets">Carteiras</a>
          </nav>
          <p className="account-sidebar-note">Sua conta ajuda a manter suas colecoes e preferencias em um so lugar.</p>
        </aside>

        <div className="account-panels">
          <section className="account-panel" id="dados-pessoais" aria-labelledby="profile-title">
            <div className="panel-heading">
              <div><span className="eyebrow">Sua identidade</span><h2 id="profile-title">Dados pessoais</h2></div>
              <span className="panel-index">01</span>
            </div>
            <form
              className="account-form account-form-wide"
              onSubmit={profileForm.handleSubmit((values) => {
                setProfileFeedback('')
                updateProfileMutation.mutate(values)
              })}
              noValidate
            >
              <div className="avatar-edit-row">
                {avatarPreview ? (
                  <img className="profile-avatar-large" src={avatarPreview} alt="Pre-visualizacao do avatar" />
                ) : (
                  <span className="profile-avatar-large avatar-fallback" aria-hidden="true">
                    {profileQuery.data.displayName.charAt(0).toUpperCase()}
                  </span>
                )}
                <div>
                  <strong>Imagem de perfil</strong>
                  <p>JPG ou PNG. Tamanho maximo de 1 MB.</p>
                  <input
                    ref={fileInputRef}
                    className="visually-hidden"
                    type="file"
                    accept="image/*"
                    aria-label="Selecionar imagem de perfil"
                    onChange={(event) => void handleAvatarSelection(event.currentTarget.files?.[0])}
                  />
                  <button className="text-button" type="button" onClick={() => fileInputRef.current?.click()}>
                    Escolher imagem
                  </button>
                </div>
              </div>
              <InlineError id="profile-avatar-error" message={profileForm.formState.errors.avatarUrl?.message} />
              <label className="form-field">
                <span>Nome de exibicao</span>
                <input
                  autoComplete="nickname"
                  aria-invalid={Boolean(profileForm.formState.errors.displayName)}
                  aria-describedby={profileForm.formState.errors.displayName ? 'profile-name-error' : undefined}
                  {...profileForm.register('displayName')}
                />
                <InlineError id="profile-name-error" message={profileForm.formState.errors.displayName?.message} />
              </label>
              <label className="form-field">
                <span>E-mail</span>
                <input type="email" value={profileQuery.data.email} disabled />
                <small>O e-mail da conta nao pode ser alterado nesta etapa.</small>
              </label>
              <label className="form-field">
                <span>Sobre voce</span>
                <textarea
                  rows={4}
                  maxLength={280}
                  aria-invalid={Boolean(profileForm.formState.errors.bio)}
                  aria-describedby={profileForm.formState.errors.bio ? 'profile-bio-error' : undefined}
                  {...profileForm.register('bio')}
                />
                <InlineError id="profile-bio-error" message={profileForm.formState.errors.bio?.message} />
              </label>
              {profileForm.formState.errors.root?.message && (
                <p className="form-alert" role="alert">{profileForm.formState.errors.root.message}</p>
              )}
              {profileFeedback && <p className="form-success" role="status">{profileFeedback}</p>}
              <button className="button" type="submit" disabled={updateProfileMutation.isPending}>
                {updateProfileMutation.isPending ? 'Salvando…' : 'Salvar alteracoes'}
              </button>
            </form>
          </section>

          <section className="account-panel" id="seguranca" aria-labelledby="password-title">
            <div className="panel-heading">
              <div><span className="eyebrow">Proteja sua conta</span><h2 id="password-title">Alterar senha</h2></div>
              <span className="panel-index">02</span>
            </div>
            <form
              className="account-form account-form-wide"
              onSubmit={passwordForm.handleSubmit((values) => {
                setPasswordFeedback('')
                updatePasswordMutation.mutate(values)
              })}
              noValidate
            >
              <label className="form-field">
                <span>Senha atual</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  aria-invalid={Boolean(passwordForm.formState.errors.currentPassword)}
                  aria-describedby={passwordForm.formState.errors.currentPassword ? 'current-password-error' : undefined}
                  {...passwordForm.register('currentPassword')}
                />
                <InlineError id="current-password-error" message={passwordForm.formState.errors.currentPassword?.message} />
              </label>
              <div className="form-grid-two">
                <label className="form-field">
                  <span>Nova senha</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    aria-invalid={Boolean(passwordForm.formState.errors.newPassword)}
                    aria-describedby={passwordForm.formState.errors.newPassword ? 'new-password-error' : undefined}
                    {...passwordForm.register('newPassword')}
                  />
                  <InlineError id="new-password-error" message={passwordForm.formState.errors.newPassword?.message} />
                </label>
                <label className="form-field">
                  <span>Confirmar nova senha</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    aria-invalid={Boolean(passwordForm.formState.errors.confirmPassword)}
                    aria-describedby={passwordForm.formState.errors.confirmPassword ? 'confirm-password-error' : undefined}
                    {...passwordForm.register('confirmPassword')}
                  />
                  <InlineError id="confirm-password-error" message={passwordForm.formState.errors.confirmPassword?.message} />
                </label>
              </div>
              {passwordForm.formState.errors.root?.message && (
                <p className="form-alert" role="alert">{passwordForm.formState.errors.root.message}</p>
              )}
              {passwordFeedback && <p className="form-success" role="status">{passwordFeedback}</p>}
              <button className="button button-outline" type="submit" disabled={updatePasswordMutation.isPending}>
                {updatePasswordMutation.isPending ? 'Atualizando…' : 'Atualizar senha'}
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  )
}
