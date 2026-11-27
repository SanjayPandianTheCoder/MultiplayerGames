import { ENDPOINTS } from '../config/api'
import type { AuthResponse, User } from '../types'
import { api, authenticate, signOutLocally } from './client'

export interface Credentials {
  email: string
  password: string
}

export interface RegistrationRequest {
  username: string
  email: string
  password: string
}

export interface ProfileUpdate {
  name: string
  bio: string
  country: string
  avatar: string
}

export async function signIn(credentials: Credentials): Promise<void> {
  const { data } = await api.post<AuthResponse>(ENDPOINTS.authLogin, credentials)
  await authenticate(data)
}

export async function register(request: RegistrationRequest): Promise<void> {
  const { data } = await api.post<AuthResponse>(ENDPOINTS.authRegister, request)
  await authenticate(data)
}

export async function signOut(): Promise<void> {
  try {
    await api.post(ENDPOINTS.authLogout)
  } finally {
    signOutLocally()
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  await api.post(ENDPOINTS.authForgot, { email })
}

export async function resetPassword(token: string, password: string): Promise<void> {
  await api.post(ENDPOINTS.authReset, { token, password })
}

export async function changePassword(current: string, next: string): Promise<void> {
  await api.post(ENDPOINTS.myPassword, { current, next })
}

export async function updateProfile(update: ProfileUpdate): Promise<User> {
  await api.patch(ENDPOINTS.me, update)
  const { data } = await api.get<User>(ENDPOINTS.me)
  return data
}
