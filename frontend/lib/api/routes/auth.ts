import { apiFetch } from "../http"
import type {
  AuthResponse,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  MeResponse,
  RegisterRequest,
  ResetPasswordRequest,
  UpdateProfileRequest,
  User,
} from "../types"

export const authApi = {
  login: (data: LoginRequest) =>
    apiFetch<AuthResponse>("/v1/auth/login", { method: "POST", body: data }),

  register: (data: RegisterRequest) =>
    apiFetch<AuthResponse>("/v1/auth/register", { method: "POST", body: data }),

  forgotPassword: (data: ForgotPasswordRequest) =>
    apiFetch<{ message: string }>("/v1/auth/forgot-password", {
      method: "POST",
      body: data,
    }),

  resetPassword: (data: ResetPasswordRequest) =>
    apiFetch<void>("/v1/auth/reset-password", { method: "POST", body: data }),

  me: () => apiFetch<MeResponse>("/v1/auth/me"),

  refresh: () => apiFetch<AuthResponse>("/v1/auth/refresh", { method: "POST" }),

  logout: () => apiFetch<void>("/v1/auth/logout", { method: "POST" }),

  changePassword: (data: ChangePasswordRequest) =>
    apiFetch<void>("/v1/auth/change-password", { method: "POST", body: data }),

  updateProfile: (data: UpdateProfileRequest) =>
    apiFetch<{ user: User }>("/v1/users/me", { method: "PATCH", body: data }),
}
