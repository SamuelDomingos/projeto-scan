import { Module } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { JwtModule } from "@nestjs/jwt"
import { PassportModule } from "@nestjs/passport"

import { UsersModule } from "../users/users.module"
import { AuthController } from "./auth.controller"
import { AuthService } from "./auth.service"
import { emSegundos } from "./cookies"
import { PasswordResetService } from "./password-reset.service"
import { JwtStrategy } from "./strategies/jwt.strategy"
import { TokenService } from "./token.service"

@Module({
  imports: [
    UsersModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>("auth.accessSecret"),
        signOptions: {
          expiresIn: emSegundos(config.getOrThrow<string>("auth.accessTtl")),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, TokenService, PasswordResetService, JwtStrategy],
  exports: [AuthService, TokenService],
})
export class AuthModule {}
