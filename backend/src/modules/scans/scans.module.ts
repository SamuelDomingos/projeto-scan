import { BullModule } from "@nestjs/bullmq"
import { Module } from "@nestjs/common"

import { PrismaModule } from "../prisma/prisma.module"
import { RedisModule } from "../redis/redis.module"
import { AnalysisModule } from "../analysis/analysis.module"

import { ScansController } from "./scans.controller"
import { ScansService } from "./scans.service"
import { FILA_SCANS } from "./scans.constants"

@Module({
  imports: [
    BullModule.registerQueue({ name: FILA_SCANS }),
    PrismaModule,
    RedisModule,
    AnalysisModule,
  ],
  controllers: [ScansController],
  providers: [ScansService],
  exports: [ScansService],
})
export class ScansModule {}
