import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { changePassword } from '../../api/auth'
import { showError } from '../../api/client'
import { Field } from '../../components/common/Field'
import { changePasswordSchema, type ChangePasswordValues } from '../../features/auth/schemas'

export function ChangePasswordForm() {
  const form = useForm<ChangePasswordValues>({ resolver: zodResolver(changePasswordSchema) })
  const { errors, isSubmitting } = form.formState
  const submit = form.handleSubmit(async (values) => {
    try {
      await changePassword(values.current, values.next)
      form.reset()
      toast.success('Password changed')
    } catch (error) {
      showError(error)
    }
  })
  return (
    <form className="panel form stacked" onSubmit={submit} noValidate aria-label="Change password">
      <h2>Change password</h2>
      <Field
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.current?.message}
        {...form.register('current')}
      />
      <Field
        label="New password"
        type="password"
        autoComplete="new-password"
        error={errors.next?.message}
        {...form.register('next')}
      />
      <button disabled={isSubmitting}>Update password</button>
    </form>
  )
}
