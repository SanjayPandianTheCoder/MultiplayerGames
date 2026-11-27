import { z } from 'zod'
import { LIMITS } from '../../config/timing'

const USERNAME_PATTERN = /^\w{3,24}$/
const MAX_EMAIL = 254

const password = z
  .string()
  .min(LIMITS.passwordMin, `Use at least ${LIMITS.passwordMin} characters.`)
  .max(LIMITS.passwordMax, `Use at most ${LIMITS.passwordMax} characters.`)

export const signInSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email or username.').max(MAX_EMAIL),
  password: z.string().min(1, 'Enter your password.'),
})

export const registerSchema = z.object({
  username: z.string().regex(USERNAME_PATTERN, 'Use 3–24 letters, numbers or underscores.'),
  email: z.string().trim().email('Enter a valid email address.').max(MAX_EMAIL),
  password,
})

export const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
})

export const resetSchema = z.object({ password })

export const changePasswordSchema = z.object({
  current: z.string().min(1, 'Enter your current password.'),
  next: password,
})

export const profileSchema = z.object({
  name: z.string().trim().min(LIMITS.nameMin, 'Use at least 2 characters.').max(LIMITS.nameMax),
  country: z.string().max(LIMITS.countryLength),
  bio: z.string().max(LIMITS.bioLength),
  avatar: z.string().max(LIMITS.avatarLength),
})

export type SignInValues = z.infer<typeof signInSchema>
export type RegisterValues = z.infer<typeof registerSchema>
export type ForgotValues = z.infer<typeof forgotSchema>
export type ResetValues = z.infer<typeof resetSchema>
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>
export type ProfileValues = z.infer<typeof profileSchema>
