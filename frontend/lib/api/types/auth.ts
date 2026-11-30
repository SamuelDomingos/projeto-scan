export type UserRole = "MEMBER" | "ADMIN"

export type User = {
  id: string
  name: string | null
  email: string
  image: string | null
  role: UserRole
  active: boolean
  emailConfirmedAt: string | null
  createdAt: string
}

export type LoginRequest = {
  email: string
  password: string
}

export type RegisterRequest = {
  email: string
  password: string
  name?: string
}

export type ChangePasswordRequest = {
  currentPassword: string
  newPassword: string
}

export type ForgotPasswordRequest = {
  email: string
}

export type ResetPasswordRequest = {
  token: string
  password: string
}

export type AuthResponse = {
  user: User
  expiresIn: number
}

export type MeResponse = {
  user: User
}

export type UpdateProfileRequest = {
  name?: string
  image?: string
}
