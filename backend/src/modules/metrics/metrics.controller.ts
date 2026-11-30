import { Controller, Get } from "@nestjs/common"
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger"

import { CurrentUser } from "../../common/decorators"
import type { AuthUser } from "../../common/types/auth-user"
import { MetricsService } from "./metrics.service"

@ApiTags("metrics")
@ApiBearerAuth()
@Controller("metrics")
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get("summary")
  summary(@CurrentUser() user: AuthUser) {
    return this.metrics.summary(user.id)
  }
}
