import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { resetPassword } from '../../api/auth'
import { showError } from '../../api/client'
import { Field } from '../../components/common/Field'
import { PageHeading } from '../../components/common/PageHeading'
import { ErrorState } from '../../components/common/States'
import { ROUTES } from '../../config/routes'
import { resetSchema, type ResetValues } from './schemas'

/** The reset token arrives in the URL fragment so it is never sent to servers in a Referer or log. */
export default function ResetPasswordPage() {
  const navigate = useNavigate()
  const token = window.location.hash.slice(1)
  const form = useForm<ResetValues>({ resolver: zodResolver(resetSchema) })
  const { errors, isSubmitting } = form.formState
  const submit = form.handleSubmit(async (values) => {
    try {
      await resetPassword(token, values.password)
      toast.success('Password updated. Sign in with your new password.')
      navigate(ROUTES.login, { replace: true })
    } catch (error) {
      showError(error)
    }
  })
  if (!token) {
    return <ErrorState message="This reset link is incomplete. Request a new one from the sign-in page." />
  }
  return (
    <>
      <PageHeading label="PLAYER ACCOUNT" title="Reset password" />
      <form className="panel form stacked narrowPanel" onSubmit={submit} noValidate>
        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          {...form.register('password')}
        />
        <button className="primary" disabled={isSubmitting}>
          Update password
        </button>
      </form>
    </>
  )
}
