import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger"
import { Throttle } from "@nestjs/throttler"
import type { Request, Response } from "express"

import { CurrentUser, Public } from "../../common/decorators"
import type { AuthUser } from "../../common/types/auth-user"
import { AuthService } from "./auth.service"
import { PasswordResetService } from "./password-reset.service"
import { REFRESH_COOKIE } from "./auth.constants"
import { definirCookiesDeSessao, limparCookiesDeSessao } from "./cookies"
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from "./dto/auth.dto"

function metaDe(req: Request) {
  return {
    userAgent: req.headers["user-agent"],
    ip: req.ip,
  }
}

/** Limite de tentativas nas rotas sensíveis (configurável por env). */
const LIMITE_AUTH = Number(process.env.AUTH_THROTTLE_LIMIT ?? 10)

@ApiTags("auth")
@ApiBearerAuth()
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly reset: PasswordResetService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Throttle({ default: { limit: LIMITE_AUTH, ttl: 60_000 } })
  @Post("register")
  @HttpCode(201)
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const sessao = await this.auth.register(dto, metaDe(req))
    definirCookiesDeSessao(res, this.config, sessao)
    return { user: sessao.user, expiresIn: sessao.expiresIn }
  }

  @Public()
  @Throttle({ default: { limit: LIMITE_AUTH, ttl: 60_000 } })
  @Post("login")
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const sessao = await this.auth.login(dto, metaDe(req))
    definirCookiesDeSessao(res, this.config, sessao)
    return { user: sessao.user, expiresIn: sessao.expiresIn }
  }

  @Public()
  @Post("refresh")
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined
    const sessao = await this.auth.refresh(raw, metaDe(req))
    definirCookiesDeSessao(res, this.config, sessao)
    return { user: sessao.user, expiresIn: sessao.expiresIn }
  }

  @Public()
  @Post("logout")
  @HttpCode(204)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE] as string | undefined)
    limparCookiesDeSessao(res, this.config)
  }

  @Public()
  @Throttle({ default: { limit: LIMITE_AUTH, ttl: 60_000 } })
  @Post("forgot-password")
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.reset.solicitar(dto.email)
    return {
      message:
        "Se a conta existir, o link de recuperação foi impresso no console do backend",
    }
  }

  @Public()
  @Throttle({ default: { limit: LIMITE_AUTH, ttl: 60_000 } })
  @Post("reset-password")
  @HttpCode(204)
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    await this.reset.redefinir(dto)
  }

  @Get("me")
  async me(@CurrentUser() user: AuthUser) {
    const encontrado = await this.auth.me(user.id)
    return { user: encontrado }
  }

  @Post("change-password")
  @HttpCode(204)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
  ): Promise<void> {
    await this.auth.changePassword(user.id, dto)
  }
}
