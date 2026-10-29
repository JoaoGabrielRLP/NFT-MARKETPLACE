import axios from 'axios'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import * as Dialog from '@radix-ui/react-dialog'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import heroImageUrl from '@/assets/hero.png'
import { getApiErrorCode, getApiErrorMessage } from '@/lib/form-errors'
import { useAuth } from '@/contexts/auth-context'

const signInSchema = z.object({
  email: z.string().trim().email('Informe um e-mail valido.'),
  password: z.string().min(1, 'Informe sua senha.'),
})

const signUpSchema = z
  .object({
    displayName: z.string().trim().min(2, 'Use pelo menos 2 caracteres.').max(60),
    email: z.string().trim().email('Informe um e-mail valido.'),
    password: z
      .string()
      .min(8, 'A senha deve ter pelo menos 8 caracteres.')
      .regex(/[A-Za-z]/, 'Inclua pelo menos uma letra.')
      .regex(/\d/, 'Inclua pelo menos um numero.'),
    confirmPassword: z.string().min(1, 'Confirme sua senha.'),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: 'As senhas nao conferem.',
    path: ['confirmPassword'],
  })

type SignInValues = z.infer<typeof signInSchema>
type SignUpValues = z.infer<typeof signUpSchema>

type AuthDialogProps = {
  mode: 'login' | 'signup'
  redirectPath?: string
}

function safeRedirectPath(path: string | undefined) {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return '/profile'
  const resolved = new URL(path, window.location.origin)
  return resolved.origin === window.location.origin
    ? `${resolved.pathname}${resolved.search}${resolved.hash}`
    : '/profile'
}

function AuthArtwork() {
  return (
    <aside className="auth-artwork">
      <img src={heroImageUrl} alt="" />
      <div className="auth-artwork-scrim" />
      <div className="auth-artwork-copy">
        <span className="eyebrow">Colecione o extraordinario</span>
        <p>Arte digital.<br /><em>Novos futuros.</em></p>
        <span className="auth-artwork-mark">NFT / MARKETPLACE</span>
      </div>
    </aside>
  )
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return <p className="field-error" id={id}>{message}</p>
}

function getAuthFailureMessage(error: unknown, fallback: string) {
  const apiMessage = getApiErrorMessage(error, '')
  if (apiMessage) return apiMessage

  if (axios.isAxiosError(error)) {
    if (error.response?.status === 404) {
      return 'Servico de cadastro nao encontrado. Inicie o projeto com npm run dev:mock ou confira a URL da API.'
    }
    if (!error.response) {
      return 'Nao foi possivel conectar ao servico. Verifique se o servidor esta ativo e tente novamente.'
    }
  }

  return fallback
}

export function AuthDialog({ mode, redirectPath }: AuthDialogProps) {
  const navigate = useNavigate()
  const { signIn, signUp } = useAuth()
  const isSignUp = mode === 'signup'
  const target = safeRedirectPath(redirectPath)

  const signInForm = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  })
  const signUpForm = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { displayName: '', email: '', password: '', confirmPassword: '' },
  })

  async function submitSignIn(values: SignInValues) {
    signInForm.clearErrors('root')
    try {
      await signIn(values.email, values.password)
      await navigate({ to: target })
    } catch (error) {
      const code = getApiErrorCode(error)
      const message = getAuthFailureMessage(error, 'Nao foi possivel entrar. Tente novamente.')
      if (code === 'INVALID_CREDENTIALS') {
        signInForm.setError('root', { message })
      } else {
        signInForm.setError('root', { message })
      }
    }
  }

  async function submitSignUp(values: SignUpValues) {
    signUpForm.clearErrors('root')
    try {
      await signUp(values.email, values.password, values.displayName)
      await navigate({ to: target })
    } catch (error) {
      const code = getApiErrorCode(error)
      const message = getAuthFailureMessage(error, 'Nao foi possivel criar sua conta. Tente novamente.')
      if (code === 'EMAIL_ALREADY_EXISTS') {
        signUpForm.setError('email', { message })
      } else {
        signUpForm.setError('root', { message })
      }
    }
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) void navigate({ to: '/' })
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay auth-overlay" />
        <Dialog.Content className="auth-dialog" aria-describedby="auth-dialog-description">
          <Dialog.Title className="sr-only">
            {isSignUp ? 'Criar uma conta' : 'Entrar na sua conta'}
          </Dialog.Title>
          <Dialog.Description id="auth-dialog-description" className="sr-only">
            {isSignUp
              ? 'Preencha seus dados para criar sua conta no NFT Marketplace.'
              : 'Informe seu e-mail e sua senha para entrar.'}
          </Dialog.Description>
          <AuthArtwork />
          <section className="auth-form-panel">
            <Dialog.Close asChild>
              <Link className="auth-close icon-button" to="/" aria-label="Fechar">
                <span aria-hidden="true">×</span>
              </Link>
            </Dialog.Close>
            <div className="auth-form-heading">
              <span className="eyebrow">{isSignUp ? 'Comece sua colecao' : 'Bem-vindo de volta'}</span>
              <h1>{isSignUp ? 'Crie sua conta' : 'Entre na sua conta'}</h1>
              <p>
                {isSignUp
                  ? 'Um espaco para colecionar arte com significado.'
                  : 'Acesse sua conta e continue sua jornada.'}
              </p>
            </div>

            {isSignUp ? (
              <form className="account-form" onSubmit={signUpForm.handleSubmit(submitSignUp)} noValidate>
                <label className="form-field">
                  <span>Nome de exibicao</span>
                  <input
                    autoComplete="name"
                    aria-invalid={Boolean(signUpForm.formState.errors.displayName)}
                    aria-describedby={signUpForm.formState.errors.displayName ? 'signup-name-error' : undefined}
                    {...signUpForm.register('displayName')}
                  />
                  <FieldError id="signup-name-error" message={signUpForm.formState.errors.displayName?.message} />
                </label>
                <label className="form-field">
                  <span>E-mail</span>
                  <input
                    type="email"
                    autoComplete="email"
                    aria-invalid={Boolean(signUpForm.formState.errors.email)}
                    aria-describedby={signUpForm.formState.errors.email ? 'signup-email-error' : undefined}
                    {...signUpForm.register('email')}
                  />
                  <FieldError id="signup-email-error" message={signUpForm.formState.errors.email?.message} />
                </label>
                <label className="form-field">
                  <span>Senha</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    aria-invalid={Boolean(signUpForm.formState.errors.password)}
                    aria-describedby={signUpForm.formState.errors.password ? 'signup-password-error' : undefined}
                    {...signUpForm.register('password')}
                  />
                  <FieldError id="signup-password-error" message={signUpForm.formState.errors.password?.message} />
                </label>
                <label className="form-field">
                  <span>Confirme a senha</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    aria-invalid={Boolean(signUpForm.formState.errors.confirmPassword)}
                    aria-describedby={signUpForm.formState.errors.confirmPassword ? 'signup-confirm-error' : undefined}
                    {...signUpForm.register('confirmPassword')}
                  />
                  <FieldError id="signup-confirm-error" message={signUpForm.formState.errors.confirmPassword?.message} />
                </label>
                {signUpForm.formState.errors.root?.message && (
                  <p className="form-alert" role="alert">{signUpForm.formState.errors.root.message}</p>
                )}
                <button className="button auth-submit" type="submit" disabled={signUpForm.formState.isSubmitting}>
                  {signUpForm.formState.isSubmitting ? 'Criando conta…' : 'Criar conta'}
                </button>
              </form>
            ) : (
              <form className="account-form" onSubmit={signInForm.handleSubmit(submitSignIn)} noValidate>
                <label className="form-field">
                  <span>E-mail</span>
                  <input
                    autoFocus
                    type="email"
                    autoComplete="email"
                    aria-invalid={Boolean(signInForm.formState.errors.email)}
                    aria-describedby={signInForm.formState.errors.email ? 'login-email-error' : undefined}
                    {...signInForm.register('email')}
                  />
                  <FieldError id="login-email-error" message={signInForm.formState.errors.email?.message} />
                </label>
                <label className="form-field">
                  <span>Senha</span>
                  <input
                    type="password"
                    autoComplete="current-password"
                    aria-invalid={Boolean(signInForm.formState.errors.password)}
                    aria-describedby={signInForm.formState.errors.password ? 'login-password-error' : undefined}
                    {...signInForm.register('password')}
                  />
                  <FieldError id="login-password-error" message={signInForm.formState.errors.password?.message} />
                </label>
                {signInForm.formState.errors.root?.message && (
                  <p className="form-alert" role="alert">{signInForm.formState.errors.root.message}</p>
                )}
                <button className="button auth-submit" type="submit" disabled={signInForm.formState.isSubmitting}>
                  {signInForm.formState.isSubmitting ? 'Entrando…' : 'Entrar'}
                </button>
              </form>
            )}

            <p className="auth-switch">
              {isSignUp ? 'Ja tem uma conta?' : 'Ainda nao tem uma conta?'}
              {' '}
              <Link
                to={isSignUp ? '/login' : '/signup'}
                search={{ redirect: target }}
              >
                {isSignUp ? 'Entrar' : 'Cadastre-se'}
              </Link>
            </p>
          </section>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
