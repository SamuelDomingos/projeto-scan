import { BullModule } from "@nestjs/bullmq"
import { Module, type MiddlewareConsumer, type NestModule } from "@nestjs/common"
import { ConfigModule, ConfigService } from "@nestjs/config"
import { APP_FILTER, APP_GUARD } from "@nestjs/core"
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler"

import { ApiExceptionFilter } from "./common/filters/api-exception.filter"
import { AccessTokenGuard } from "./common/guards/access-token.guard"
import { CsrfGuard } from "./common/guards/csrf.guard"
import { RolesGuard } from "./common/guards/roles.guard"
import { CsrfMiddleware } from "./common/middleware/csrf.middleware"
import { parseRedisUrl } from "./common/utils/redis-url.util"
import configuration from "./config/configuration"
import { envValidationSchema } from "./config/env.validation"
import { AuthModule } from "./modules/auth/auth.module"
import { DomainsModule } from "./modules/domains/domains.module"
import { HealthModule } from "./modules/health/health.module"
import { LeaksModule } from "./modules/leaks/leaks.module"
import { MetricsModule } from "./modules/metrics/metrics.module"
import { PrismaModule } from "./modules/prisma/prisma.module"
import { RealtimeModule } from "./modules/realtime/realtime.module"
import { RedisModule } from "./modules/redis/redis.module"
import { ReportModule } from "./modules/report/report.module"
import { ScansModule } from "./modules/scans/scans.module"
import { UsersModule } from "./modules/users/users.module"

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [configuration],
      validationSchema: envValidationSchema,
      validationOptions: { abortEarly: false },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: Number(process.env.GLOBAL_THROTTLE_LIMIT ?? 120),
      },
    ]),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          ...parseRedisUrl(config.getOrThrow<string>("redisUrl")),
          maxRetriesPerRequest: null,
        },
      }),
    }),
    PrismaModule,
    RedisModule,
    RealtimeModule,
    HealthModule,
    UsersModule,
    AuthModule,
    DomainsModule,
    ScansModule,
    MetricsModule,
    ReportModule,
    LeaksModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AccessTokenGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CsrfMiddleware).forRoutes("{*path}")
  }
}
