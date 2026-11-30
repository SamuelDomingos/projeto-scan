import { Module } from "@nestjs/common"

import { PrismaModule } from "../prisma/prisma.module"
import { LeaksController } from "./leaks.controller"
import { LeaksService } from "./leaks.service"

@Module({
  imports: [PrismaModule],
  controllers: [LeaksController],
  providers: [LeaksService],
  exports: [LeaksService],
})
export class LeaksModule {}
