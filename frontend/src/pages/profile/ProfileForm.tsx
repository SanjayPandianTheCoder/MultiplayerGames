import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { updateProfile } from '../../api/auth'
import { showError } from '../../api/client'
import { Field } from '../../components/common/Field'
import { AVATARS } from '../../config/constants'
import { LIMITS } from '../../config/timing'
import { profileSchema, type ProfileValues } from '../../features/auth/schemas'
import { useAuth } from '../../stores/auth'
import type { User } from '../../types'

interface AvatarPickerProps {
  value: string
  onChange: (value: string) => void
}

function AvatarPicker({ value, onChange }: Readonly<AvatarPickerProps>) {
  return (
    <fieldset className="avatarPicker">
      <legend>Avatar</legend>
      {AVATARS.map((avatar) => (
        <button
          type="button"
          key={avatar}
          aria-label={`Avatar ${avatar}`}
          aria-pressed={value === avatar}
          className={value === avatar ? 'selected' : ''}
          onClick={() => onChange(avatar)}
        >
          {avatar}
        </button>
      ))}
    </fieldset>
  )
}

export function ProfileForm({ user }: Readonly<{ user: User }>) {
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name, country: user.country, bio: user.bio, avatar: user.avatar },
  })
  const { errors, isSubmitting, isDirty } = form.formState
  const submit = form.handleSubmit(async (values) => {
    try {
      const updated = await updateProfile(values)
      useAuth.setState({ user: updated })
      form.reset(values)
      toast.success('Profile saved')
    } catch (error) {
      showError(error)
    }
  })
  return (
    <form className="panel form stacked" onSubmit={submit} noValidate aria-label="Edit profile">
      <h2>Profile</h2>
      <Controller
        name="avatar"
        control={form.control}
        render={({ field }) => <AvatarPicker value={field.value} onChange={field.onChange} />}
      />
      <Field
        label="Display name"
        maxLength={LIMITS.nameMax}
        error={errors.name?.message}
        {...form.register('name')}
      />
      <Field
        label="Country"
        maxLength={LIMITS.countryLength}
        error={errors.country?.message}
        {...form.register('country')}
      />
      <div className="field">
        <label htmlFor="bio">Bio</label>
        <textarea id="bio" rows={3} maxLength={LIMITS.bioLength} {...form.register('bio')} />
      </div>
      <button className="primary" disabled={isSubmitting || !isDirty}>
        Save profile
      </button>
    </form>
  )
}
