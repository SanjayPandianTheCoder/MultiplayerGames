import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { requestPasswordReset, register as registerAccount, signIn } from '../../api/auth'
import { showError } from '../../api/client'
import { Field } from '../../components/common/Field'
import {
  forgotSchema,
  registerSchema,
  signInSchema,
  type ForgotValues,
  type RegisterValues,
  type SignInValues,
} from './schemas'

interface DoneProps {
  onDone: () => void
}

export function SignInForm({ onDone }: Readonly<DoneProps>) {
  const form = useForm<SignInValues>({ resolver: zodResolver(signInSchema) })
  const { errors, isSubmitting } = form.formState
  const submit = form.handleSubmit(async (values) => {
    try {
      await signIn(values)
      onDone()
    } catch (error) {
      showError(error)
    }
  })
  return (
    <form className="form stacked" onSubmit={submit} noValidate>
      <Field
        label="Email or username"
        autoComplete="username"
        error={errors.email?.message}
        {...form.register('email')}
      />
      <Field
        label="Password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...form.register('password')}
      />
      <button className="primary" disabled={isSubmitting}>
        Sign in
      </button>
    </form>
  )
}

export function RegisterForm({ onDone }: Readonly<DoneProps>) {
  const form = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) })
  const { errors, isSubmitting } = form.formState
  const submit = form.handleSubmit(async (values) => {
    try {
      await registerAccount(values)
      onDone()
    } catch (error) {
      showError(error)
    }
  })
  return (
    <form className="form stacked" onSubmit={submit} noValidate>
      <Field
        label="Username"
        autoComplete="username"
        error={errors.username?.message}
        {...form.register('username')}
      />
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...form.register('email')}
      />
      <Field
        label="Password"
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
        {...form.register('password')}
      />
      <button className="primary" disabled={isSubmitting}>
        Create account
      </button>
    </form>
  )
}

export function ForgotForm() {
  const form = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema) })
  const { errors, isSubmitting } = form.formState
  const submit = form.handleSubmit(async (values) => {
    try {
      await requestPasswordReset(values.email)
      toast.success('If that account exists, a reset link is on its way.')
      form.reset()
    } catch (error) {
      showError(error)
    }
  })
  return (
    <form className="form stacked" onSubmit={submit} noValidate>
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...form.register('email')}
      />
      <button className="primary" disabled={isSubmitting}>
        Send reset link
      </button>
    </form>
  )
}
